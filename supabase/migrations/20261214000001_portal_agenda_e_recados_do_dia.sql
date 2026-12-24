-- AGENDA DO CLIENTE NO LINK DE APROVAÇÃO (Gabriela, 14/12/2026): o cliente vê a
-- semana ou o mês em colunas por dia, comenta no DIA (não só no post), faz
-- pedidos, e enxerga o que não saiu na data.
-- A RLS de posts não muda: o link público lê só pelas funções daqui, com o
-- mesmo portão das outras (token ativo, validade, módulo e período).

create table if not exists public.portal_recados_dia (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null,
  external_client_id uuid not null references public.external_clients(id) on delete cascade,
  dia date not null,
  autor text not null check (autor in ('cliente', 'equipe')),
  tipo text not null default 'comentario' check (tipo in ('comentario', 'pedido')),
  texto text not null check (char_length(btrim(texto)) between 1 and 1000),
  resolvido_em timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists portal_recados_dia_cliente_dia on public.portal_recados_dia (external_client_id, dia);

alter table public.portal_recados_dia enable row level security;
revoke all on public.portal_recados_dia from anon;

-- O exists em external_clients respeita a RLS de lá: colaborador com cliente
-- restrito só enxerga recado dos clientes dele.
drop policy if exists portal_recados_dia_select on public.portal_recados_dia;
create policy portal_recados_dia_select on public.portal_recados_dia for select to authenticated
  using (public.member_can(manager_id, 'cria_post')
         and exists (select 1 from public.external_clients ec where ec.id = external_client_id and ec.manager_id = portal_recados_dia.manager_id));
drop policy if exists portal_recados_dia_insert on public.portal_recados_dia;
create policy portal_recados_dia_insert on public.portal_recados_dia for insert to authenticated
  with check (autor = 'equipe' and public.member_can(manager_id, 'cria_post')
         and exists (select 1 from public.external_clients ec where ec.id = external_client_id and ec.manager_id = portal_recados_dia.manager_id));
drop policy if exists portal_recados_dia_update on public.portal_recados_dia;
create policy portal_recados_dia_update on public.portal_recados_dia for update to authenticated
  using (public.member_can(manager_id, 'cria_post')
         and exists (select 1 from public.external_clients ec where ec.id = external_client_id and ec.manager_id = portal_recados_dia.manager_id))
  with check (public.member_can(manager_id, 'cria_post')
         and exists (select 1 from public.external_clients ec where ec.id = external_client_id and ec.manager_id = portal_recados_dia.manager_id));
-- A equipe só marca como resolvido; o que o cliente escreveu não se reescreve.
revoke insert, update, delete, truncate on public.portal_recados_dia from authenticated;
grant select on public.portal_recados_dia to authenticated;
grant insert (manager_id, external_client_id, dia, autor, tipo, texto) on public.portal_recados_dia to authenticated;
grant update (resolvido_em) on public.portal_recados_dia to authenticated;

-- Tudo que tem data no link, com horário. Post em produção vai sem título nem
-- mídia: o cliente sabe que tem algo no dia, não vê rascunho.
-- "Não saiu" só aparece se a social mídia ligar (portal_settings.show_missed):
-- muito post sai na mão e ninguém marca como postado, e o cliente leria um
-- atraso que não existiu.
create or replace function public.agenda_by_token(_token text)
 returns table(post_id uuid, title text, format text, scheduled_date date, scheduled_time text,
               estado text, nao_saiu boolean, cover_url text, media jsonb)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with tok as (
    select t.manager_id, t.external_client_id, t.period_start, t.period_end,
           coalesce(ec.portal_settings ->> 'show_missed', 'false') = 'true' as mostra_falha
    from public.approval_tokens t
    join public.external_clients ec on ec.id = t.external_client_id
    where t.token = _token and t.active = true
      and (t.expires_at is null or t.expires_at > now())
      and public.has_module('aprovapost_externo', t.manager_id)
  )
  select case when v.producao then null else p.id end,
         case when v.producao then null else p.title end,
         p.format, p.scheduled_date, left(p.scheduled_time, 5),
         case when p.approval_status = 'postado' or p.publish_status = 'publicado' then 'publicado'
              when v.producao then 'em_producao'
              else p.approval_status end,
         tok.mostra_falha
           and p.scheduled_date < (now() at time zone 'America/Sao_Paulo')::date
           and coalesce(p.approval_status, '') <> 'postado'
           and coalesce(p.publish_status, '') <> 'publicado',
         case when v.producao then null else nullif(btrim(p.cover_url), '') end,
         case when v.producao then '[]'::jsonb else coalesce((
           select jsonb_agg(x.m) from (
             select jsonb_build_object(
               'provider', m.provider, 'thumbnail_url', m.thumbnail_url, 'view_url', m.view_url,
               'download_url', m.download_url, 'bunny_video_id', m.bunny_video_id,
               'file_type', m.file_type, 'file_name', m.file_name) as m
             from public.external_media_refs m
             where m.post_id = p.id and not m.substituida
             order by m.position asc nulls last, m.created_at asc limit 1) x
         ), '[]'::jsonb) end
  from tok
  join public.posts p on p.external_client_id = tok.external_client_id and p.user_id = tok.manager_id
  cross join lateral (select coalesce(p.approval_status, 'em_producao') = 'em_producao'
                             and coalesce(p.publish_status, '') <> 'publicado' as producao) v
  where p.deleted_at is null
    and coalesce(p.is_draft, false) = false
    and p.scheduled_date is not null
    and coalesce(p.approval_status, 'em_producao') in ('em_producao', 'pendente', 'ajuste_solicitado', 'aprovado', 'postado')
    and (tok.period_start is null or tok.period_end is null
         or p.scheduled_date between tok.period_start and tok.period_end)
  order by p.scheduled_date, p.scheduled_time nulls last, p.created_at;
$function$;

create or replace function public.recados_dia_by_token(_token text)
 returns table(id uuid, dia date, autor text, tipo text, texto text, resolvido boolean, created_at timestamptz)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select r.id, r.dia, r.autor, r.tipo, r.texto, r.resolvido_em is not null, r.created_at
  from public.approval_tokens t
  join public.portal_recados_dia r on r.external_client_id = t.external_client_id and r.manager_id = t.manager_id
  where t.token = _token and t.active = true
    and (t.expires_at is null or t.expires_at > now())
    and public.has_module('aprovapost_externo', t.manager_id)
    and (t.period_start is null or t.period_end is null or r.dia between t.period_start and t.period_end)
  order by r.created_at;
$function$;

create or replace function public.enviar_recado_dia_by_token(_token text, _dia date, _texto text, _tipo text default 'comentario')
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_manager uuid; v_client uuid; v_ini date; v_fim date; v_nome text; v_crm uuid;
  v_texto text := left(btrim(coalesce(_texto, '')), 1000);
  v_tipo text := case when _tipo = 'pedido' then 'pedido' else 'comentario' end;
begin
  if v_texto = '' then raise exception 'recado_vazio'; end if;
  select t.manager_id, t.external_client_id, t.period_start, t.period_end,
         coalesce(nullif(btrim(ec.name), ''), 'Cliente'), ec.crm_client_id
    into v_manager, v_client, v_ini, v_fim, v_nome, v_crm
  from public.approval_tokens t
  join public.external_clients ec on ec.id = t.external_client_id
  where t.token = _token and t.active = true
    and (t.expires_at is null or t.expires_at > now())
    and public.has_module('aprovapost_externo', t.manager_id);
  if v_manager is null then raise exception 'invalid_token'; end if;
  if _dia is null or _dia < current_date - 366 or _dia > current_date + 366
     or (v_ini is not null and v_fim is not null and _dia not between v_ini and v_fim) then
    raise exception 'fora do periodo';
  end if;
  -- O link é público: sem teto, um robô enchia o banco e o sino da social mídia.
  if (select count(*) from public.portal_recados_dia r
       where r.external_client_id = v_client and r.autor = 'cliente'
         and r.created_at > now() - interval '1 day') >= 40 then
    raise exception 'limite_do_dia';
  end if;

  insert into public.portal_recados_dia (manager_id, external_client_id, dia, autor, tipo, texto)
  values (v_manager, v_client, _dia, 'cliente', v_tipo, v_texto);

  insert into public.notifications (user_id, type, title, description, link)
  values (v_manager, 'comentario_cliente',
          v_nome || case when v_tipo = 'pedido' then ' fez um pedido pro dia ' else ' comentou no dia ' end || to_char(_dia, 'DD/MM'),
          left(v_texto, 180),
          case when v_crm is not null then '/socialmidia/clientes/' || v_crm::text || '/stories?dia=' || _dia::text
               else '/socialmidia/aprovacoes' end);
  return true;
end; $function$;

revoke all on function public.agenda_by_token(text) from public;
revoke all on function public.recados_dia_by_token(text) from public;
revoke all on function public.enviar_recado_dia_by_token(text, date, text, text) from public;
grant execute on function public.agenda_by_token(text) to anon, authenticated;
grant execute on function public.recados_dia_by_token(text) to anon, authenticated;
grant execute on function public.enviar_recado_dia_by_token(text, date, text, text) to anon, authenticated;
