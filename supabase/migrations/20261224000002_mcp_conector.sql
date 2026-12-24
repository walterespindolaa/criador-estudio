-- Conector do Cria (servidor MCP), Walter, 24/12/2026.
-- Pedido: plugar o Cria no Claude, ChatGPT, Muse e outras IAs, com cada pessoa
-- entrando com a própria conta. O token que a IA recebe é um JWT do próprio
-- usuário (OAuth 2.1 do Supabase), então a RLS que já existe vale sozinha.
-- Nada aqui mexe na RLS de posts nem de outra tabela existente.
--
-- Três peças:
--   1. mcp_autorizacoes: o que a pessoa liberou pra cada IA na tela de
--      consentimento (o OAuth do Supabase não tem escopo próprio, então o
--      "pode salvar" do Cria mora aqui).
--   2. mcp_log: quem usou qual ferramenta, quando e se deu certo. Sem o
--      conteúdo da conversa.
--   3. mcp_acesso(): a regra de quem pode usar o conector e o quê, numa função
--      só. Decisão do Walter (24/12): liberado no teste de 7 dias e, depois,
--      a partir do Essencial (criador) ou de 1 módulo pago (social mídia);
--      cada ferramenta segue a trava da tela. Parceiro sempre liberado.

-- 1. O que a pessoa autorizou pra cada IA ---------------------------------
create table if not exists public.mcp_autorizacoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id text not null,              -- id do app OAuth (Claude, ChatGPT...) no Supabase
  client_nome text,
  pode_escrever boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  revogado_em timestamptz,
  unique (user_id, client_id)
);

alter table public.mcp_autorizacoes enable row level security;

drop policy if exists mcp_autorizacoes_dono on public.mcp_autorizacoes;
create policy mcp_autorizacoes_dono on public.mcp_autorizacoes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2. Registro de uso -------------------------------------------------------
create table if not exists public.mcp_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text,
  ferramenta text not null,
  ok boolean not null,
  erro text,
  criado_em timestamptz not null default now()
);

create index if not exists mcp_log_user_idx on public.mcp_log (user_id, criado_em desc);

alter table public.mcp_log enable row level security;

-- A pessoa só lê o próprio registro. Gravar é só pela função abaixo, que pega
-- o usuário e o app do próprio token (ninguém grava log em nome de outro).
drop policy if exists mcp_log_ler_proprio on public.mcp_log;
create policy mcp_log_ler_proprio on public.mcp_log
  for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.mcp_registrar(_ferramenta text, _ok boolean, _erro text default null)
returns void
language sql
security definer
set search_path to 'public'
as $$
  insert into public.mcp_log (user_id, client_id, ferramenta, ok, erro)
  select auth.uid(), auth.jwt() ->> 'client_id', left(_ferramenta, 80), _ok, left(_erro, 500)
  where auth.uid() is not null;
$$;

revoke all on function public.mcp_registrar(text, boolean, text) from public, anon;
grant execute on function public.mcp_registrar(text, boolean, text) to authenticated;

-- A IA desta chamada pode salvar? Lê o app do próprio token. Sem linha ou com
-- revogação, só leitura.
create or replace function public.mcp_pode_escrever()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce((
    select a.pode_escrever and a.revogado_em is null
    from public.mcp_autorizacoes a
    where a.user_id = auth.uid() and a.client_id = auth.jwt() ->> 'client_id'
  ), false);
$$;

revoke all on function public.mcp_pode_escrever() from public, anon;
grant execute on function public.mcp_pode_escrever() to authenticated;

-- 3. Quem pode usar o conector e o quê ----------------------------------------
-- Espelha a tela: plano do criador (com o Essencial, que a user_tier() não
-- conhece), módulos da agência por has_module (que já trata o teste de 7 dias
-- e deixa o Radar fora do teste) e permissão da equipe por manager_member_permissions.
create or replace function public.mcp_acesso()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  _uid uuid := auth.uid();
  _p record;
  _tier text;
  _agencias jsonb := '[]'::jsonb;
  _ag record;
  _mods text[];
  _perms text[];
  _cod text;
  _liberado boolean := false;
  -- módulo pago -> código de permissão da equipe (são nomes diferentes no banco)
  _mapa jsonb := '{"aprovapost_externo":"cria_post","crm":"cria_gestao","financeiro":"cria_caixa","cria_captacao":"cria_captacao","hub_cria":"hub_cria"}'::jsonb;
begin
  if _uid is null then
    return jsonb_build_object('liberado', false, 'motivo', 'sem_login');
  end if;

  select id, name, role, account_type, plan, subscription_status, trial_ends_at, assinatura_teste_ate
    into _p from public.profiles where id = _uid;
  if not found then
    return jsonb_build_object('liberado', false, 'motivo', 'sem_perfil');
  end if;

  -- Plano do criador. past_due segue liberado, como no app.
  _tier := case
    when _p.role = 'admin' then 'studio'
    when _p.subscription_status in ('active', 'past_due', 'trialing')
         and _p.plan in ('essencial', 'pro', 'studio') then _p.plan
    when _p.subscription_status in ('active', 'past_due', 'trialing') and _p.plan = 'agency' then 'studio'
    when (_p.trial_ends_at is not null and _p.trial_ends_at > now())
      or (_p.assinatura_teste_ate is not null and _p.assinatura_teste_ate > now()) then 'teste'
    else 'none'
  end;

  -- Agência própria (social mídia dona da conta).
  if _p.account_type = 'manager' then
    _mods := '{}';
    foreach _cod in array array['aprovapost_externo','crm','financeiro','cria_captacao','hub_cria'] loop
      if public.has_module(_cod, _uid) then _mods := _mods || _cod; end if;
    end loop;
    _agencias := _agencias || jsonb_build_array(jsonb_build_object(
      'manager_id', _uid, 'nome', coalesce(_p.name, 'Minha conta'), 'papel', 'dona',
      'modulos', to_jsonb(_mods),
      -- dona tem todas as permissões dos módulos que tem
      'permissoes', (select coalesce(jsonb_agg(_mapa ->> m), '[]'::jsonb) from unnest(_mods) m)));
    if array_length(_mods, 1) > 0 then _liberado := true; end if;
  end if;

  -- Agências em que a pessoa é equipe ou parceira.
  for _ag in
    select m.id as row_id, m.manager_id, m.role, pr.name as nome
    from public.manager_members m
    left join public.profiles pr on pr.id = m.manager_id
    where m.member_id = _uid and coalesce(m.status, 'ativo') = 'ativo'
  loop
    if public.eh_papel_parceiro(_ag.role) then
      _agencias := _agencias || jsonb_build_array(jsonb_build_object(
        'manager_id', _ag.manager_id, 'nome', coalesce(_ag.nome, 'Agência'),
        'papel', 'parceiro', 'funcao', _ag.role));
      _liberado := true;  -- parceiro sempre liberado (trabalha pra agência que paga)
    else
      _mods := '{}';
      foreach _cod in array array['aprovapost_externo','crm','financeiro','cria_captacao','hub_cria'] loop
        if public.has_module(_cod, _ag.manager_id) then _mods := _mods || _cod; end if;
      end loop;
      select coalesce(array_agg(distinct p.module_code), '{}') into _perms
        from public.manager_member_permissions p where p.member_row_id = _ag.row_id;
      _agencias := _agencias || jsonb_build_array(jsonb_build_object(
        'manager_id', _ag.manager_id, 'nome', coalesce(_ag.nome, 'Agência'),
        'papel', 'equipe', 'modulos', to_jsonb(_mods), 'permissoes', to_jsonb(_perms)));
      if array_length(_mods, 1) > 0 then _liberado := true; end if;
    end if;
  end loop;

  if _p.account_type = 'parceiro' then _liberado := true; end if;
  if _tier <> 'none' then _liberado := true; end if;

  return jsonb_build_object(
    'liberado', _liberado,
    'user_id', _uid,
    'nome', _p.name,
    'tipo_conta', coalesce(_p.account_type, 'creator'),
    'tier', _tier,
    'agencias', _agencias,
    'pode_escrever', public.mcp_pode_escrever()
  );
end;
$$;

revoke all on function public.mcp_acesso() from public, anon;
grant execute on function public.mcp_acesso() to authenticated;
