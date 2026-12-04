-- TENDÊNCIAS POR REDE (Walter, 04/12/2026, mockup aprovado).
-- O robô passa a pesquisar Instagram, TikTok e LinkedIn separados e cada
-- tendência vem "mastigada": por que agora, passos no nicho, 3 ganchos,
-- roteiro, esforço e até quando vale. A força (subindo, pico, saindo) sai da
-- comparação com a leva anterior, e o resumo "o que mudou" fica em trend_resumos.
-- Colunas novas são todas opcionais: quem já lê content_trends segue igual.

alter table public.content_trends
  add column if not exists platform text not null default 'instagram',
  add column if not exists forca text,
  add column if not exists por_que text,
  add column if not exists passos jsonb,
  add column if not exists ganchos jsonb,
  add column if not exists roteiro text,
  add column if not exists esforco text,
  add column if not exists esforco_tempo text,
  add column if not exists vale_ate text,
  add column if not exists serve_pra text,
  add column if not exists fontes jsonb;

create index if not exists content_trends_platform_idx on public.content_trends (platform);

alter table public.story_trends
  add column if not exists forca text,
  add column if not exists esforco text,
  add column if not exists esforco_tempo text,
  add column if not exists fontes jsonb;

-- Resumo da semana por rede (instagram, tiktok, linkedin, stories).
create table if not exists public.trend_resumos (
  platform text primary key,
  itens jsonb not null default '[]'::jsonb,
  fontes jsonb,
  atualizado_em timestamptz not null default now()
);

alter table public.trend_resumos enable row level security;

drop policy if exists trend_resumos_read on public.trend_resumos;
create policy trend_resumos_read on public.trend_resumos
  for select to authenticated using (true);

drop policy if exists admin_write_trend_resumos on public.trend_resumos;
create policy admin_write_trend_resumos on public.trend_resumos
  for all to authenticated using (is_admin()) with check (is_admin());
