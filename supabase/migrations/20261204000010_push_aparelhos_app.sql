-- PUSH DO APP DE LOJA (Walter, 04/12/2026: "tem que atualizar internamente o push
-- para ficar igual ao PWA"). O PWA guarda a inscrição da web em push_subscriptions.
-- O app de loja não tem push da web: o iPhone entrega pelo APNs da Apple, com um
-- endereço (token) por aparelho. Esta tabela guarda esse token. O send-push manda
-- pros dois lados com o mesmo título, texto e link, então qualquer aviso do sino
-- chega igual no PWA e no app.
--
-- Fica sem efeito até a chave da Apple (APNS_*) entrar nos segredos da Supabase:
-- sem ela o send-push nem lê esta tabela.

create table if not exists public.push_aparelhos (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plataforma text not null check (plataforma in ('ios', 'android')),
  -- sandbox: app instalado pelo Xcode ou TestFlight de desenvolvimento.
  -- producao: TestFlight e App Store. O APNs tem um endereço pra cada.
  ambiente text not null default 'producao' check (ambiente in ('sandbox', 'producao')),
  criado_em timestamptz not null default now(),
  visto_em timestamptz not null default now()
);

create index if not exists push_aparelhos_user_idx on public.push_aparelhos (user_id);

alter table public.push_aparelhos enable row level security;

-- Ninguém lê nem grava direto: só pelas funções abaixo e pelo send-push (service_role).
revoke all on public.push_aparelhos from anon, authenticated;

-- Guarda o aparelho de quem está logado. Se o mesmo celular trocou de conta, o
-- token passa pra conta nova (senão a conta antiga seguiria recebendo os avisos).
create or replace function public.push_aparelho_registrar(_token text, _plataforma text, _ambiente text default 'producao')
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if auth.uid() is null then raise exception 'sem_login'; end if;
  if coalesce(btrim(_token), '') = '' or length(_token) > 400 then raise exception 'token_invalido'; end if;
  insert into public.push_aparelhos (token, user_id, plataforma, ambiente)
  values (btrim(_token), auth.uid(), _plataforma, coalesce(_ambiente, 'producao'))
  on conflict (token) do update
     set user_id = excluded.user_id,
         plataforma = excluded.plataforma,
         ambiente = excluded.ambiente,
         visto_em = now();
end $$;

-- Ao sair da conta ou desligar os avisos: o aparelho para de receber dessa conta.
create or replace function public.push_aparelho_remover(_token text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if auth.uid() is null then return; end if;
  delete from public.push_aparelhos where token = btrim(_token) and user_id = auth.uid();
end $$;

revoke all on function public.push_aparelho_registrar(text, text, text) from public, anon;
revoke all on function public.push_aparelho_remover(text) from public, anon;
grant execute on function public.push_aparelho_registrar(text, text, text) to authenticated;
grant execute on function public.push_aparelho_remover(text) to authenticated;
