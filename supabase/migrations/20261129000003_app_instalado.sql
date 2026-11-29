-- App na tela inicial (Walter, 29/11/2026: "teve alguem que adicionou como PWA
-- no celular?"). O app sabia que estava instalado, mas não guardava. Agora
-- guarda uma linha por conta: quando abriu instalado pela primeira vez, a
-- última vez e em que tipo de aparelho. Serve pra cruzar instalação com quem
-- volta. Não guarda modelo, navegador nem nada além disso.
-- Só o RPC escreve; ninguém lê pelo app (RLS ligada e nenhuma policy).

create table if not exists public.app_instalado (
  user_id uuid primary key references auth.users(id) on delete cascade,
  aparelho text not null check (aparelho in ('iphone', 'android', 'computador')),
  primeira_vez timestamptz not null default now(),
  ultima_vez timestamptz not null default now()
);

alter table public.app_instalado enable row level security;
revoke all on public.app_instalado from anon, authenticated;

create or replace function public.registrar_app_instalado(_aparelho text)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  if _aparelho not in ('iphone', 'android', 'computador') then return; end if;
  insert into public.app_instalado (user_id, aparelho)
  values (auth.uid(), _aparelho)
  on conflict (user_id) do update set ultima_vez = now(), aparelho = excluded.aparelho;
end $$;

revoke all on function public.registrar_app_instalado(text) from public, anon;
grant execute on function public.registrar_app_instalado(text) to authenticated;
