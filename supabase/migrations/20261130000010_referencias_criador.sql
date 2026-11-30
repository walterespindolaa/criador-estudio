-- MINHAS REFERÊNCIAS E ANÁLISE POR LINK (Walter, 30/11/2026: "Aprovo, constrói").
-- Mockup: https://claude.ai/artifact/2UJopufYmLZL5d1MRj9Fpn
--
-- Regra de custo: busca paga só quando a pessoa toca, uma busca serve pra
-- todo mundo (cache compartilhado por perfil e por link) e toda chamada paga
-- passa pela edge `referencias`, que confere plano e limite e debita aqui.
-- Idempotente: pode rodar de novo.

-- ── 1. Os perfis que a pessoa usa de referência (por conta) ─────────────────
create table if not exists public.creator_refs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  network text not null check (network in ('instagram','youtube','tiktok')),
  handle text not null,
  display_name text,
  avatar_url text,
  -- tom | formato | estetica | nicho | quero (faz o que eu quero fazer)
  motivos text[] not null default '{}',
  note text,
  -- 'ativo' na lista; 'ignorado' = sugestão vinda dos salvos que a pessoa recusou
  status text not null default 'ativo' check (status in ('ativo','ignorado')),
  -- "Virar ideia": resposta da IA guardada, presa à busca que a gerou
  ideias jsonb,
  ideias_base timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, network, handle)
);
create index if not exists creator_refs_user_idx on public.creator_refs (user_id);

alter table public.creator_refs enable row level security;
drop policy if exists creator_refs_dono on public.creator_refs;
create policy creator_refs_dono on public.creator_refs for all
  using (auth.uid() = user_id or public.is_account_manager(user_id) or public.is_account_member(user_id) or public.is_perfil_proprio(user_id))
  with check (auth.uid() = user_id or public.is_account_manager(user_id) or public.is_account_member(user_id) or public.is_perfil_proprio(user_id));

-- ── 2. Cache COMPARTILHADO do "O que bombou" (mesmo @ na mesma rede) ───────
-- RLS ligada e sem política: só a edge (service role) lê e escreve.
create table if not exists public.ref_profile_cache (
  network text not null,
  handle text not null,
  display_name text,
  avatar_url text,
  followers bigint,
  metrica text,              -- 'views' ou 'engajamento' (conta feita em código)
  media numeric,
  posts jsonb not null default '[]',
  fetched_at timestamptz,
  fetching_since timestamptz, -- trava contra duas buscas pagas ao mesmo tempo
  error text,
  cost_usd numeric not null default 0,
  primary key (network, handle)
);
alter table public.ref_profile_cache enable row level security;

-- ── 3. Cache COMPARTILHADO da análise por link ─────────────────────────────
-- O mesmo link analisado uma vez serve pra todos. Só a "sua versão" é por
-- pessoa, e ela mora no post salvo (saved_refs.analise).
create table if not exists public.ref_link_cache (
  url_key text primary key,
  network text not null,
  author text,
  caption text,
  thumb text,
  media_type text,
  stats jsonb,
  rapida jsonb,
  rapida_at timestamptz,
  audio jsonb,
  audio_at timestamptz,
  audio_run_id text,
  audio_since timestamptz,
  profunda jsonb,
  profunda_at timestamptz,
  profunda_va_id uuid,
  profunda_since timestamptz,
  cost_usd numeric not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.ref_link_cache enable row level security;
-- Quem debitou o áudio/profunda em andamento: se falhar, o crédito volta pra ela.
alter table public.ref_link_cache add column if not exists audio_conta uuid;
alter table public.ref_link_cache add column if not exists profunda_conta uuid;

-- ── 4. O que a pessoa leu de cada post salvo ───────────────────────────────
alter table public.saved_refs add column if not exists analise jsonb;

-- ── 5. Contador do mês por conta (bombou 10, áudio, profunda 5) ────────────
create table if not exists public.ref_uso_mensal (
  user_id uuid not null references auth.users(id) on delete cascade,
  mes text not null,   -- 'AAAA-MM' (horário de Brasília)
  tipo text not null check (tipo in ('bombou','audio','profunda')),
  n int not null default 0,
  primary key (user_id, mes, tipo)
);
alter table public.ref_uso_mensal enable row level security;
drop policy if exists ref_uso_ver on public.ref_uso_mensal;
create policy ref_uso_ver on public.ref_uso_mensal for select
  using (auth.uid() = user_id or public.is_account_manager(user_id) or public.is_account_member(user_id) or public.is_perfil_proprio(user_id));

-- Debita 1 do mês. Estourou: erro 'limite_mes' e nada muda (atômico).
create or replace function public.ref_uso_debitar(_conta uuid, _tipo text, _limite int)
returns int language plpgsql security definer set search_path = public as $$
declare _mes text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM'); _n int;
begin
  insert into ref_uso_mensal (user_id, mes, tipo, n) values (_conta, _mes, _tipo, 0)
  on conflict (user_id, mes, tipo) do nothing;
  update ref_uso_mensal set n = n + 1
   where user_id = _conta and mes = _mes and tipo = _tipo and n < _limite
  returning n into _n;
  if _n is null then raise exception 'limite_mes'; end if;
  return _n;
end $$;

-- Devolve 1 quando a busca paga não chegou a acontecer.
create or replace function public.ref_uso_devolver(_conta uuid, _tipo text)
returns void language sql security definer set search_path = public as $$
  update ref_uso_mensal set n = greatest(n - 1, 0)
   where user_id = _conta and mes = to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM') and tipo = _tipo;
$$;

revoke all on function public.ref_uso_debitar(uuid, text, int) from public, anon, authenticated;
revoke all on function public.ref_uso_devolver(uuid, text) from public, anon, authenticated;
grant execute on function public.ref_uso_debitar(uuid, text, int) to service_role;
grant execute on function public.ref_uso_devolver(uuid, text) to service_role;

-- ── 6. Registro de custo de cada chamada paga ──────────────────────────────
create table if not exists public.ref_custos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,        -- quem tocou
  conta_id uuid,       -- conta ativa
  tipo text not null,  -- bombou_ig | bombou_yt | link_ig | audio | profunda
  alvo text,
  cost_usd numeric,
  created_at timestamptz not null default now()
);
create index if not exists ref_custos_data_idx on public.ref_custos (created_at desc);
alter table public.ref_custos enable row level security;
