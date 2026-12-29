-- Atalhos do menu (Walter, 29/12/2026: "a parte do você mais usa poderia ter a
-- opção da pessoa de adicionar/editar/ajustar a ordem").
-- Uma linha por pessoa e por perfil (criador ou social mídia), com a lista de
-- atalhos na ordem escolhida. Sem linha = automático (os mais usados, RPC
-- meus_modulos_mais_usados). Só a dona da linha lê e escreve.

create table if not exists public.menu_atalhos (
  user_id uuid not null references auth.users(id) on delete cascade,
  perfil text not null,
  itens jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, perfil)
);

alter table public.menu_atalhos drop constraint if exists menu_atalhos_perfil_valido;
alter table public.menu_atalhos add constraint menu_atalhos_perfil_valido
  check (perfil in ('criador', 'social'));

-- Lista curta de textos: até 8 atalhos e tamanho travado, pra ninguém usar a
-- coluna como depósito.
alter table public.menu_atalhos drop constraint if exists menu_atalhos_itens_validos;
alter table public.menu_atalhos add constraint menu_atalhos_itens_validos
  check (
    case when jsonb_typeof(itens) = 'array'
      then jsonb_array_length(itens) <= 8 and length(itens::text) <= 2000
      else false
    end
  );

alter table public.menu_atalhos enable row level security;

drop policy if exists menu_atalhos_ler on public.menu_atalhos;
create policy menu_atalhos_ler on public.menu_atalhos
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists menu_atalhos_criar on public.menu_atalhos;
create policy menu_atalhos_criar on public.menu_atalhos
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists menu_atalhos_mudar on public.menu_atalhos;
create policy menu_atalhos_mudar on public.menu_atalhos
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists menu_atalhos_apagar on public.menu_atalhos;
create policy menu_atalhos_apagar on public.menu_atalhos
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.menu_atalhos from public, anon;
grant select, insert, update, delete on public.menu_atalhos to authenticated;
