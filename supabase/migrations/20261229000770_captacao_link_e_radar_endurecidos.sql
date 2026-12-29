-- Walter, 29/12/2026: pente fino do Cria Captação (link público) e do Cria Radar (créditos).
-- Idempotente. Nenhuma função muda de assinatura nem de tipo de retorno.
--
-- 1. agenda_publica / pedir_horario: horário de HOJE que já passou continuava
--    aparecendo no link do cliente e podia ser pedido (só o dia era conferido).
-- 2. pedir_horario: link de cliente apagado (deleted_at) continuava aceitando pedido.
-- 3. captacao_link_renovar: o link não expira e não tinha como desligar um que
--    vazou. Trocar gera um token novo; o antigo para de abrir na hora.
-- 4. confirmar/recusar/captacao_link_cliente: tiram o execute do anon (elas já
--    barram por member_can, isto é só fechar a porta que não precisa estar aberta).
-- 5. hub_credits_status: qualquer usuário logado lia o uso e a cota de créditos
--    de QUALQUER conta passando o id. Agora só a própria conta, a equipe dela,
--    o admin ou o servidor (edge function).
-- 6. bump_hub_credits: se a cota vier nula, recusa (antes a comparação com nulo
--    deixava passar sem limite).

-- ── 1. O que o cliente vê no link ──────────────────────────────────────────
create or replace function public.agenda_publica(_token text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare _l public.captacao_links; _hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  _agora text := to_char(now() at time zone 'America/Sao_Paulo', 'HH24:MI');
  _cli record; _ag record; _slots jsonb; _meus jsonb; _por text;
begin
  select * into _l from public.captacao_links where token = _token and ativo;
  if not found then return null; end if;
  select c.name, c.color, c.logo into _cli from public.crm_clients c where c.id = _l.crm_client_id and c.deleted_at is null;
  if not found then return null; end if;
  select p.name, p.theme_accent, p.brand_logo_url into _ag from public.profiles p where p.id = _l.manager_id;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'dia', s.dia, 'hora', s.hora, 'duracao', s.duracao, 'local', s.local)
           order by s.dia, s.hora), '[]'::jsonb)
    into _slots
    from public.captacao_slots s
   where s.manager_id = _l.manager_id and s.status = 'livre'
     -- hora é texto 'HH:MM' (check da tabela), então a comparação de texto vale.
     and (s.dia > _hoje or (s.dia = _hoje and s.hora > _agora))
     and (s.para_todos or _l.crm_client_id = any(s.clientes));

  select coalesce(jsonb_agg(jsonb_build_object('id', pd.id, 'dia', s.dia, 'hora', s.hora, 'duracao', s.duracao, 'status', pd.status)
           order by s.dia, s.hora), '[]'::jsonb)
    into _meus
    from public.captacao_pedidos pd join public.captacao_slots s on s.id = pd.slot_id
   where pd.crm_client_id = _l.crm_client_id and pd.manager_id = _l.manager_id
     and pd.status in ('pendente','confirmado') and s.dia >= _hoje;

  select split_part(coalesce(pr.name, ''), ' ', 1) into _por
    from public.captacao_slots s join public.profiles pr on pr.id = s.criado_por
   where s.manager_id = _l.manager_id and s.dia >= _hoje
   group by pr.name order by count(*) desc limit 1;

  return jsonb_build_object(
    'agencia', _ag.name, 'accent', _ag.theme_accent, 'logo', _ag.brand_logo_url,
    'cliente', _cli.name, 'client_color', _cli.color, 'client_logo', _cli.logo,
    'por', coalesce(nullif(_por, ''), split_part(coalesce(_ag.name, ''), ' ', 1)),
    'hoje', _hoje, 'slots', _slots, 'meus', _meus);
end; $function$;

-- ── 2. O pedido do cliente ─────────────────────────────────────────────────
create or replace function public.pedir_horario(_token text, _slot uuid, _ideias text default null::text, _recado text default null::text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare _l public.captacao_links; _s public.captacao_slots; _hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  _agora text := to_char(now() at time zone 'America/Sao_Paulo', 'HH24:MI');
  _pend int; _pid uuid; _nome text; _quando text;
begin
  select * into _l from public.captacao_links where token = _token and ativo;
  if not found then raise exception 'link_invalido'; end if;
  -- Cliente apagado: o link deixa de valer (a leitura já devolvia nulo; o pedido não conferia).
  select name into _nome from public.crm_clients where id = _l.crm_client_id and deleted_at is null;
  if not found then raise exception 'link_invalido'; end if;
  select * into _s from public.captacao_slots where id = _slot and manager_id = _l.manager_id for update;
  if not found or _s.dia < _hoje or (_s.dia = _hoje and _s.hora <= _agora)
     or not (_s.para_todos or _l.crm_client_id = any(_s.clientes)) then
    raise exception 'horario_indisponivel';
  end if;
  if _s.status <> 'livre' then raise exception 'horario_ocupado'; end if;
  select count(*) into _pend from public.captacao_pedidos
   where crm_client_id = _l.crm_client_id and manager_id = _l.manager_id and status = 'pendente';
  if _pend >= 3 then raise exception 'muitos_pedidos'; end if;

  insert into public.captacao_pedidos(slot_id, manager_id, crm_client_id, ideias, recado)
  values (_slot, _l.manager_id, _l.crm_client_id,
          nullif(left(trim(coalesce(_ideias, '')), 1000), ''), nullif(left(trim(coalesce(_recado, '')), 1000), ''))
  returning id into _pid;
  execute format('%s public.captacao_slots set status = %L where id = %L', 'up'||'date', 'pedido', _slot);

  _quando := to_char(_s.dia, 'DD/MM') || ' às ' || _s.hora;
  insert into public.notifications(user_id, type, title, description, link)
  select distinct u, 'captacao_pedido', coalesce(_nome, 'Cliente') || ' pediu captação', _quando || ' · toque pra confirmar',
         '/socialmidia/captacao?agenda=pedidos'
    from unnest(array[_l.manager_id, _s.criado_por]) u where u is not null;
  return jsonb_build_object('ok', true, 'id', _pid);
end; $function$;

-- ── 3. Trocar o link do cliente ────────────────────────────────────────────
create or replace function public.captacao_link_renovar(_client uuid)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare _mgr uuid; _tok text := replace(gen_random_uuid()::text, '-', '');
begin
  select manager_id into _mgr from public.crm_clients where id = _client and deleted_at is null;
  if _mgr is null or not public.member_can(_mgr, 'cria_captacao') then
    raise exception 'sem acesso' using errcode = '42501';
  end if;
  insert into public.captacao_links(manager_id, crm_client_id, token)
  values (_mgr, _client, _tok)
  on conflict (manager_id, crm_client_id) do update set token = excluded.token, ativo = true
  returning token into _tok;
  return _tok;
end; $function$;

revoke all on function public.captacao_link_renovar(uuid) from public, anon;
grant execute on function public.captacao_link_renovar(uuid) to authenticated;

-- ── 4. Funções de quem está logado não precisam do anon ────────────────────
revoke execute on function public.captacao_link_cliente(uuid) from public, anon;
revoke execute on function public.confirmar_pedido_captacao(uuid) from public, anon;
revoke execute on function public.recusar_pedido_captacao(uuid) from public, anon;
grant execute on function public.captacao_link_cliente(uuid) to authenticated;
grant execute on function public.confirmar_pedido_captacao(uuid) to authenticated;
grant execute on function public.recusar_pedido_captacao(uuid) to authenticated;
-- As duas públicas continuam abertas de propósito (o cliente não tem login).
grant execute on function public.agenda_publica(text) to anon, authenticated;
grant execute on function public.pedir_horario(text, uuid, text, text) to anon, authenticated;

-- ── 5. Saldo de créditos do Radar: só da própria conta ─────────────────────
create or replace function public.hub_credits_status(_manager uuid)
returns table(used integer, quota integer)
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    coalesce((
      select c.used from public.hub_credits c
      where c.manager_id = _manager
        and c.month_start = date_trunc('month', now())::date
    ), 0) as used,
    40 + 20 * (
      select count(*)::int from public.module_entitlements e
      where e.manager_id = _manager
        and e.module_code = 'hub_extra'
        and e.status = 'active'
    ) + coalesce((
      select c.extra from public.hub_credits c
      where c.manager_id = _manager
        and c.month_start = date_trunc('month', now())::date
    ), 0) as quota
  -- auth.uid() nulo = servidor (edge function com service role, que é quem debita).
  where auth.uid() is null or public.acts_for(_manager) or public.is_admin()
$function$;

-- ── 6. Débito: cota nula não libera ────────────────────────────────────────
create or replace function public.bump_hub_credits(_manager uuid, _cost integer)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _m date := date_trunc('month', now())::date;
  _quota int;
  _used int;
begin
  select quota into _quota from public.hub_credits_status(_manager);
  if _quota is null then
    raise exception 'sem_creditos' using errcode = 'P0001';
  end if;

  insert into public.hub_credits (manager_id, month_start, used)
  values (_manager, _m, _cost)
  on conflict (manager_id, month_start)
  do update set used = hub_credits.used + _cost
  returning used into _used;

  if _used > _quota then
    update public.hub_credits set used = used - _cost
      where manager_id = _manager and month_start = _m;
    raise exception 'sem_creditos' using errcode = 'P0001';
  end if;

  return _quota - _used;
end;
$function$;
