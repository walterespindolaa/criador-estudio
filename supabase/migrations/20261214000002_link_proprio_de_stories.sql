-- LINK PRÓPRIO PROS STORIES (Walter, 14/12/2026)
-- "não fique aqui no link principal, eu preciso que gere um outro link com essa
-- agenda de stories, em relação aos posts já tá tudo OK, e não misturar o link
-- do Stories com o link de publicação".
--
-- Cada link passa a ter um escopo. A separação mora no banco e não só na tela:
-- o link de posts não lista, não conta e não aprova story, e o de stories não
-- lista nem aprova post de feed. Link que já existe continua sendo de posts.
-- A RLS de posts não muda: o acesso segue só por RPC security definer.

alter table public.approval_tokens add column if not exists escopo text not null default 'posts';
alter table public.approval_tokens drop constraint if exists approval_tokens_escopo_check;
alter table public.approval_tokens add constraint approval_tokens_escopo_check check (escopo in ('posts', 'stories'));

-- Um lugar só decide o que é story: "story" e "stories", maiúscula ou não.
create or replace function public.formato_no_escopo(_format text, _escopo text)
returns boolean language sql immutable set search_path to 'public'
as $function$
  select (lower(btrim(coalesce(_format, ''))) in ('story', 'stories')) = (_escopo = 'stories');
$function$;

-- De que tipo é este link. Aberto na página errada, a tela manda pra certa.
create or replace function public.escopo_by_token(_token text)
returns text language sql stable security definer set search_path to 'public'
as $function$
  select t.escopo from public.approval_tokens t
  where t.token = _token and t.active = true
    and (t.expires_at is null or t.expires_at > now())
  limit 1;
$function$;
revoke all on function public.escopo_by_token(text) from public;
grant execute on function public.escopo_by_token(text) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.token_allows_post(_token text, _post_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.approval_tokens t
    join public.posts p
      on p.external_client_id = t.external_client_id
     and p.user_id = t.manager_id
    where t.token = _token
      and t.active = true
      and (t.expires_at is null or t.expires_at > now())
      and public.has_module('aprovapost_externo', t.manager_id)
      and p.id = _post_id
      and public.formato_no_escopo(p.format, t.escopo)
      and (
        t.period_start is null or t.period_end is null
        or (p.scheduled_date is not null
            and p.scheduled_date >= t.period_start
            and p.scheduled_date <= t.period_end)
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.list_posts_by_token(_token text)
 RETURNS TABLE(post_id uuid, title text, platform text, format text, caption text, hook text, script text, content_blocks jsonb, approval_mode text, approval_stages jsonb, approval_status text, scheduled_date date, media jsonb, last_comment text, last_comment_role text, drive_folder_url text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with tok as (
    select t.manager_id, t.external_client_id, t.period_start, t.period_end, t.escopo
    from public.approval_tokens t
    where t.token = _token and t.active = true
      and (t.expires_at is null or t.expires_at > now())
      and public.has_module('aprovapost_externo', t.manager_id)
  )
  select p.id, p.title, p.platform, p.format,
         p.caption, p.hook, p.script, p.content_blocks,
         coalesce(p.approval_mode,'fast'), p.approval_stages,
         coalesce(p.approval_status,'pendente'),
         p.scheduled_date,
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'provider', m.provider, 'thumbnail_url', m.thumbnail_url,
             'view_url', m.view_url, 'download_url', m.download_url,
             'bunny_video_id', m.bunny_video_id, 'file_type', m.file_type,
             'file_name', m.file_name, 'position', m.position
           ) order by m.position asc nulls last, m.created_at asc)
           from public.external_media_refs m
           where m.post_id = p.id and not m.substituida
         ), '[]'::jsonb),
         c.content, c.author_role,
         p.drive_folder_url
  from tok
  join public.posts p on p.external_client_id = tok.external_client_id and p.user_id = tok.manager_id
  left join lateral (
    select content, author_role from public.post_approval_comments
    where post_id = p.id and canal = 'cliente' order by created_at desc limit 1
  ) c on true
  where p.approval_status in ('pendente','ajuste_solicitado','aprovado')
    and public.formato_no_escopo(p.format, tok.escopo)
    and (
      tok.period_start is null or tok.period_end is null
      or (p.scheduled_date is not null
          and p.scheduled_date >= tok.period_start
          and p.scheduled_date <= tok.period_end)
    )
  order by (coalesce(p.approval_status,'pendente') = 'ajuste_solicitado') desc,
           (coalesce(p.approval_status,'pendente') = 'pendente') desc,
           p.scheduled_date asc nulls last, p.created_at asc;
$function$;

CREATE OR REPLACE FUNCTION public.capas_by_token(_token text)
 RETURNS TABLE(post_id uuid, cover_url text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with tok as (
    select t.manager_id, t.external_client_id, t.period_start, t.period_end, t.escopo
    from public.approval_tokens t
    where t.token = _token and t.active = true
      and (t.expires_at is null or t.expires_at > now())
      and public.has_module('aprovapost_externo', t.manager_id)
  )
  select p.id, p.cover_url
  from tok
  join public.posts p on p.external_client_id = tok.external_client_id and p.user_id = tok.manager_id
  where nullif(btrim(p.cover_url), '') is not null
    and p.approval_status in ('pendente', 'ajuste_solicitado', 'aprovado')
    and public.formato_no_escopo(p.format, tok.escopo)
    and (
      tok.period_start is null or tok.period_end is null
      or (p.scheduled_date is not null
          and p.scheduled_date >= tok.period_start
          and p.scheduled_date <= tok.period_end)
    );
$function$;

CREATE OR REPLACE FUNCTION public.agenda_producao_by_token(_token text)
 RETURNS TABLE(dia date, formato text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with tok as (
    select t.manager_id, t.external_client_id, t.period_start, t.period_end, t.escopo
    from public.approval_tokens t
    where t.token = _token and t.active = true
      and (t.expires_at is null or t.expires_at > now())
      and public.has_module('aprovapost_externo', t.manager_id)
  )
  select p.scheduled_date, p.format
  from tok
  join public.posts p on p.external_client_id = tok.external_client_id and p.user_id = tok.manager_id
  where p.approval_status = 'em_producao'
    and coalesce(p.is_draft, false) = false
    and p.deleted_at is null
    and p.scheduled_date is not null
    and public.formato_no_escopo(p.format, tok.escopo)
    and (
      tok.period_start is null or tok.period_end is null
      or (p.scheduled_date >= tok.period_start and p.scheduled_date <= tok.period_end)
    )
  order by p.scheduled_date;
$function$;

CREATE OR REPLACE FUNCTION public.list_post_comments_by_token(_token text)
 RETURNS TABLE(post_id uuid, author_kind text, content text, created_at timestamp with time zone, comment_id uuid, midia_indice integer, ancora_x numeric, ancora_y numeric, ancora_seg numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with tok as (
    select t.manager_id, t.external_client_id, t.escopo
    from public.approval_tokens t
    where t.token = _token
      and t.active = true
      and (t.expires_at is null or t.expires_at > now())
      and public.has_module('aprovapost_externo', t.manager_id)
  )
  select
    p.id,
    case when c.author_role in ('cliente_externo', 'cliente', 'cliente_externo_aprovacao')
         then 'cliente' else 'equipe' end,
    c.content,
    c.created_at,
    -- id do comentário: é o que permite ao cliente tirar o alfinete que ele
    -- mesmo pôs, antes de fechar a rodada.
    c.id,
    c.midia_indice, c.ancora_x, c.ancora_y, c.ancora_seg
  from tok
  join public.posts p
    on p.external_client_id = tok.external_client_id
   and p.user_id = tok.manager_id
  join public.post_approval_comments c on c.post_id = p.id
  where p.approval_status in ('pendente', 'ajuste_solicitado', 'aprovado')
    and public.formato_no_escopo(p.format, tok.escopo)
    -- O cliente só vê a conversa DELE (revisão 29/09: a do designer vazava).
    and c.canal = 'cliente'
  order by p.id, c.created_at asc;
$function$;

CREATE OR REPLACE FUNCTION public.agenda_by_token(_token text)
 RETURNS TABLE(post_id uuid, title text, format text, scheduled_date date, scheduled_time text, estado text, nao_saiu boolean, cover_url text, media jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with tok as (
    select t.manager_id, t.external_client_id, t.period_start, t.period_end,
           coalesce(ec.portal_settings ->> 'show_missed', 'false') = 'true' as mostra_falha
    from public.approval_tokens t
    join public.external_clients ec on ec.id = t.external_client_id
    where t.token = _token and t.active = true and t.escopo = 'stories'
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
    and public.formato_no_escopo(p.format, 'stories')
    and coalesce(p.approval_status, 'em_producao') in ('em_producao', 'pendente', 'ajuste_solicitado', 'aprovado', 'postado')
    and (tok.period_start is null or tok.period_end is null
         or p.scheduled_date between tok.period_start and tok.period_end)
  order by p.scheduled_date, p.scheduled_time nulls last, p.created_at;
$function$;

CREATE OR REPLACE FUNCTION public.recados_dia_by_token(_token text)
 RETURNS TABLE(id uuid, dia date, autor text, tipo text, texto text, resolvido boolean, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r.id, r.dia, r.autor, r.tipo, r.texto, r.resolvido_em is not null, r.created_at
  from public.approval_tokens t
  join public.portal_recados_dia r on r.external_client_id = t.external_client_id and r.manager_id = t.manager_id
  where t.token = _token and t.active = true and t.escopo = 'stories'
    and (t.expires_at is null or t.expires_at > now())
    and public.has_module('aprovapost_externo', t.manager_id)
    and (t.period_start is null or t.period_end is null or r.dia between t.period_start and t.period_end)
  order by r.created_at;
$function$;

CREATE OR REPLACE FUNCTION public.enviar_recado_dia_by_token(_token text, _dia date, _texto text, _tipo text DEFAULT 'comentario'::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  where t.token = _token and t.active = true and t.escopo = 'stories'
    and (t.expires_at is null or t.expires_at > now())
    and public.has_module('aprovapost_externo', t.manager_id);
  if v_manager is null then raise exception 'invalid_token'; end if;
  if _dia is null or _dia < current_date - 366 or _dia > current_date + 366
     or (v_ini is not null and v_fim is not null and _dia not between v_ini and v_fim) then
    raise exception 'fora do periodo';
  end if;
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

CREATE OR REPLACE FUNCTION public.link_previa(_tipo text, _token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  _conta uuid; _cliente text; _ini date; _fim date; _mes date; _n int;
  _r jsonb;
begin
  if _token is null or length(_token) < 4 or length(_token) > 200 then return null; end if;

  if _tipo in ('aprovar', 'stories', 'materiais') then
    select t.manager_id, ec.name, t.period_start, t.period_end
      into _conta, _cliente, _ini, _fim
      from public.approval_tokens t
      join public.external_clients ec on ec.id = t.external_client_id
     where t.token = _token and t.active = true
       and (t.expires_at is null or t.expires_at > now())
       and (_tipo = 'materiais' or t.escopo = case when _tipo = 'stories' then 'stories' else 'posts' end)
     limit 1;
    if _conta is null then return null; end if;
    if _tipo in ('aprovar', 'stories') then
      if not public.has_module('aprovapost_externo', _conta) then return null; end if;
      select count(*) into _n
        from public.approval_tokens t
        join public.posts p on p.external_client_id = t.external_client_id and p.user_id = t.manager_id
       where t.token = _token
         and p.approval_status = 'pendente'
         and p.deleted_at is null
         and public.formato_no_escopo(p.format, t.escopo)
         and coalesce(p.is_draft, false) = false
         and (t.period_start is null or t.period_end is null
              or (p.scheduled_date is not null and p.scheduled_date between t.period_start and t.period_end));
    end if;

  elsif _tipo = 'roteiros' then
    select s.manager_id, coalesce(nullif(s.client_name, ''), cc.name),
           case when s.month ~ '^\d{4}-\d{2}$' then to_date(s.month || '-01', 'YYYY-MM-DD') end
      into _conta, _cliente, _mes
      from public.script_approvals s
      left join public.crm_clients cc on cc.id = s.crm_client_id
     where s.token = _token limit 1;

  elsif _tipo = 'cronograma' then
    select c.manager_id, coalesce(nullif(c.client_label, ''), cc.name), c.mes_ref
      into _conta, _cliente, _mes
      from public.cronogramas c
      left join public.crm_clients cc on cc.id = c.crm_client_id
     where c.token = _token limit 1;

  elsif _tipo = 'agendar' then
    select l.manager_id, cc.name into _conta, _cliente
      from public.captacao_links l
      join public.crm_clients cc on cc.id = l.crm_client_id
     where l.token = _token and l.ativo = true limit 1;
    if _conta is not null then
      select min(s.dia) into _mes
        from public.captacao_slots s
        join public.captacao_links l on l.token = _token
       where s.manager_id = l.manager_id and s.status = 'livre'
         and s.dia >= (now() at time zone 'America/Sao_Paulo')::date
         and (s.para_todos or l.crm_client_id = any(s.clientes));
    end if;

  elsif _tipo = 'cadastro' then
    select i.manager_id, cc.name into _conta, _cliente
      from public.client_intakes i
      left join public.crm_clients cc on cc.id = i.crm_client_id
     where i.token = _token limit 1;

  elsif _tipo = 'acessos' then
    select k.manager_id, cc.name into _conta, _cliente
      from public.cofre_links k
      left join public.crm_clients cc on cc.id = k.crm_client_id
     where k.token = _token and k.revogado_em is null
       and (k.expires_at is null or k.expires_at > now()) limit 1;

  elsif _tipo = 'conectar' then
    select cc.manager_id, cc.name into _conta, _cliente
      from public.ig_convites g
      join public.crm_clients cc on cc.id = g.crm_client_id
     where g.token = _token and g.cancelado_em is null and g.usado_em is null
       and (g.expira_em is null or g.expira_em > now()) limit 1;

  elsif _tipo = 'proposta' then
    select c.user_id, c.brand into _conta, _cliente
      from public.collabs c
     where c.proposal_token = _token and c.proposal_status <> 'none' limit 1;

  elsif _tipo = 'indicacao' then
    select jsonb_build_object(
             'tipo', 'indicacao',
             'indicador', split_part(trim(p.full_name), ' ', 1),
             'desconto_pct', p.coupon_discount_pct,
             'meses', p.coupon_duration_months)
      into _r
      from public.partners p
     where upper(p.coupon_code) = upper(trim(_token)) and p.status = 'approved'
     limit 1;
    return _r;

  else
    return null;
  end if;

  if _conta is null then return null; end if;

  select jsonb_build_object(
           'tipo', _tipo,
           'conta_nome', nullif(trim(p.name), ''),
           'conta_logo', case when p.brand_logo_url ~ '^https://' then p.brand_logo_url end,
           'cliente', nullif(trim(_cliente), ''),
           'periodo_inicio', _ini,
           'periodo_fim', _fim,
           'mes', _mes,
           'contagem', _n)
    into _r
    from public.profiles p where p.id = _conta;
  return _r;
end;
$function$;

notify pgrst, 'reload schema';
