-- Walter, 26/12/2026: contar quais figurinhas as pessoas copiam de verdade,
-- pra decidir o que desenhar a mais e se vale um editor de story completo.
-- Cada toque que copia grava uma linha. Quem usa só insere a própria linha;
-- leitura fica pro SQL Editor (sem select pro app).
create table if not exists public.figurinha_copias (
  id bigint generated always as identity primary key,
  figurinha_id text not null check (char_length(figurinha_id) between 1 and 80),
  editada boolean not null default false,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);

create index if not exists figurinha_copias_fig_idx on public.figurinha_copias (figurinha_id, criado_em desc);

alter table public.figurinha_copias enable row level security;

drop policy if exists "figurinha_copias_insere_a_propria" on public.figurinha_copias;
create policy "figurinha_copias_insere_a_propria" on public.figurinha_copias
  for insert to authenticated
  with check (user_id = auth.uid());

-- Consulta pro Walter no SQL Editor:
-- select figurinha_id, count(*) as copias, count(distinct user_id) as pessoas,
--        sum(editada::int) as com_texto_trocado
-- from public.figurinha_copias where criado_em > now() - interval '30 days'
-- group by 1 order by 2 desc;
