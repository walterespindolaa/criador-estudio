-- ADMIN NOVO: SIMPLIFICADA E COMPLETA (Walter, 28/12/2026)
-- Pedido: "quero uma pagina muito melhor e mais completa, sem bugs e de visao
-- simplificada e detalhada na parte do admin".
--
-- 1) admin_contas: a lista de contas da vista Completa. Antes a lista lia
--    profiles direto, buscava só por nome e não sabia quem paga e quem é
--    cortesia (o Início chamava 17 cortesias de "assinaturas ativas", enquanto
--    o Stripe tinha 3). Agora cada conta sai com uma situação só (pagando,
--    cortesia, em_teste, teste_acabou, suspensa), o e-mail do auth pra busca e
--    o último uso. Os contadores dos filtros saem da mesma conta, então os
--    números batem entre si.
-- 2) admin_ia_uso: custo da Cria IA pela tabela ia_chamadas, a mesma do
--    Piloto. A tela "Custo das IAs" lia ai_rate_limit e mostrava 0.
-- 3) admin_estender_teste: o botão "+3 dias" que estava desligado no Piloto.
-- Tudo só-admin (is_admin()). Idempotente.

create or replace function public.admin_contas_base()
returns table (
  id uuid, nome text, email text, instagram text, avatar_url text, tipo text,
  plano text, situacao text, onboarding boolean, travou boolean, sumiu boolean,
  ultimo_uso timestamptz, criado_em timestamptz, trial_ends_at timestamptz,
  access_expires_at timestamptz, papel text
)
language sql stable security definer set search_path = public, auth as $$
  with base as (
    select p.id, p.name, u.email::text as email, p.instagram_handle, p.avatar_url,
      case when p.account_type = 'manager' then 'social_midia'
           when p.account_type = 'parceiro' then 'parceiro'
           else 'criador' end as tipo,
      coalesce(p.plan, 'free') as plano,
      coalesce(p.onboarding_completed, false) as onboarding,
      greatest(p.last_seen_at, (select max(t.dia)::timestamptz from public.uso_telas t where t.user_id = p.id)) as ultimo_uso,
      p.created_at, p.trial_ends_at, p.access_expires_at, coalesce(p.role, 'user') as papel,
      p.subscription_status,
      (p.stripe_subscription_id is not null and p.subscription_status in ('active', 'trialing'))
        or exists (select 1 from public.module_entitlements m
                   where m.manager_id = p.id and m.status = 'active' and m.stripe_subscription_id is not null) as pagando,
      (p.plan in ('essencial', 'pro', 'studio', 'agency') and p.subscription_status = 'active')
        or exists (select 1 from public.module_entitlements m
                   where m.manager_id = p.id and m.status = 'active' and m.stripe_subscription_id is null) as liberado
    from public.profiles p
    left join auth.users u on u.id = p.id
  )
  select b.id, b.name, b.email, b.instagram_handle, b.avatar_url, b.tipo, b.plano,
    case when b.subscription_status = 'suspended' then 'suspensa'
         when b.pagando then 'pagando'
         when b.liberado then 'cortesia'
         when b.trial_ends_at > now() then 'em_teste'
         else 'teste_acabou' end as situacao,
    b.onboarding,
    (not b.onboarding and not b.pagando and not b.liberado and b.created_at < now() - interval '1 day') as travou,
    ((b.pagando or b.liberado) and coalesce(b.ultimo_uso, b.created_at) < now() - interval '14 days') as sumiu,
    b.ultimo_uso, b.created_at, b.trial_ends_at, b.access_expires_at, b.papel
  from base b
  where public.is_admin();
$$;
revoke all on function public.admin_contas_base() from public, anon, authenticated;

create or replace function public.admin_contas(
  _filtro text default 'todas', _tipo text default null, _busca text default null,
  _ordem text default 'recente', _limite int default 20, _offset int default 0
) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare
  r jsonb;
  b text := nullif(trim(coalesce(_busca, '')), '');
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  with c as (select * from public.admin_contas_base()),
  busca as (
    select * from c
    where (b is null or c.nome ilike '%' || b || '%' or c.email ilike '%' || b || '%'
           or c.instagram ilike '%' || replace(b, '@', '') || '%')
      and (_tipo is null or c.tipo = _tipo)
  ),
  filtrada as (
    select * from busca
    where case coalesce(_filtro, 'todas')
      when 'todas' then true
      when 'travou' then travou
      when 'sumiu' then sumiu
      else situacao = _filtro end
  )
  select jsonb_build_object(
    'total', (select count(*) from filtrada),
    'contagens', (select jsonb_build_object(
        'todas', count(*),
        'pagando', count(*) filter (where situacao = 'pagando'),
        'cortesia', count(*) filter (where situacao = 'cortesia'),
        'em_teste', count(*) filter (where situacao = 'em_teste'),
        'teste_acabou', count(*) filter (where situacao = 'teste_acabou'),
        'suspensa', count(*) filter (where situacao = 'suspensa'),
        'travou', count(*) filter (where travou),
        'sumiu', count(*) filter (where sumiu)) from busca),
    'tipos', (select jsonb_build_object(
        'criador', count(*) filter (where tipo = 'criador'),
        'social_midia', count(*) filter (where tipo = 'social_midia'),
        'parceiro', count(*) filter (where tipo = 'parceiro')) from c),
    'linhas', coalesce((select jsonb_agg(to_jsonb(x)) from (
        select * from filtrada
        order by
          case when _ordem = 'uso' then ultimo_uso end desc nulls last,
          case when _ordem = 'nome' then lower(nome) end asc,
          criado_em desc
        limit greatest(1, least(coalesce(_limite, 20), 200)) offset greatest(0, coalesce(_offset, 0))
      ) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_contas(text, text, text, text, int, int) from public, anon;
grant execute on function public.admin_contas(text, text, text, text, int, int) to authenticated;

create or replace function public.admin_ia_uso(_dias int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare desde timestamptz := now() - make_interval(days => greatest(1, least(coalesce(_dias, 30), 365)));
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'chamadas', (select count(*) from public.ia_chamadas where criado_em >= desde),
    'falhas', (select count(*) from public.ia_chamadas where criado_em >= desde and ok is false),
    'contas', (select count(distinct user_id) from public.ia_chamadas where criado_em >= desde),
    'custo_usd', (select coalesce(sum(custo_usd), 0) from public.ia_chamadas where criado_em >= desde),
    'top', coalesce((select jsonb_agg(x) from (
        select i.user_id as id, p.name as nome, p.plan as plano, count(*) as chamadas, coalesce(sum(i.custo_usd), 0) as custo_usd
        from public.ia_chamadas i left join public.profiles p on p.id = i.user_id
        where i.criado_em >= desde and i.user_id is not null
        group by i.user_id, p.name, p.plan order by count(*) desc limit 8) x), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_ia_uso(int) from public, anon;
grant execute on function public.admin_ia_uso(int) to authenticated;

-- +N dias de teste. Conta a partir de agora se o teste já acabou, ou soma ao
-- fim atual se ainda está rodando. Só mexe em quem não paga nem tem cortesia.
create or replace function public.admin_estender_teste(_ids uuid[], _dias int default 3)
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.profiles p
     set trial_ends_at = greatest(coalesce(p.trial_ends_at, now()), now()) + make_interval(days => greatest(1, least(coalesce(_dias, 3), 30))),
         plan = case when coalesce(p.plan, 'free') in ('free', 'trial') then 'trial' else p.plan end
   where p.id = any(_ids)
     and p.stripe_subscription_id is null
     and not (p.plan in ('essencial', 'pro', 'studio', 'agency') and p.subscription_status = 'active');
  get diagnostics n = row_count;
  insert into public.admin_actions (admin_id, target_user_id, action, detail)
    select auth.uid(), x, 'extend_trial', jsonb_build_object('dias', _dias) from unnest(_ids) x;
  return n;
end $$;
revoke all on function public.admin_estender_teste(uuid[], int) from public, anon;
grant execute on function public.admin_estender_teste(uuid[], int) to authenticated;
