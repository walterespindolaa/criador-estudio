-- TROCA DE CONTA NO PADRÃO DO INSTAGRAM (Walter, 29/12/2026: "a gabriela tem a
-- conta dela de social media e a conta de criadora de conteudo ... nao aparece
-- pra ela conseguir entrar na conta dela de criadora de conteudo").
-- A conta de criadora dela é OUTRO login, do qual a social mídia já é gestora
-- (account_members). Esta marca separa "essa conta é minha" dos clientes da
-- carteira, pra lista "Suas contas" não virar a carteira inteira.
-- Não mexe em RLS nenhuma: o acesso continua sendo o vínculo ativo que já existe.

alter table public.account_members
  add column if not exists conta_propria boolean not null default false;

-- Contas de criador que a pessoa marcou como suas (com o plano, pra pílula).
create or replace function public.minhas_contas_proprias()
returns table(owner_id uuid, name text, avatar_url text, niche text, instagram_handle text,
              plan text, subscription_status text, trial_ends_at timestamptz)
language sql stable security definer set search_path to 'public'
as $$
  select p.id, p.name, p.avatar_url, p.niche, p.instagram_handle,
         p.plan, p.subscription_status, p.trial_ends_at
    from public.account_members am
    join public.profiles p on p.id = am.owner_id
   where auth.uid() is not null
     and am.member_id = auth.uid()
     and am.status = 'active'
     and am.conta_propria
   order by p.name;
$$;

-- Liga ou desliga a marca. Só no vínculo ativo da própria pessoa.
create or replace function public.marcar_conta_propria(_owner uuid, _sim boolean)
returns boolean
language plpgsql security definer set search_path to 'public'
as $$
declare _n int;
begin
  if auth.uid() is null then raise exception 'sem sessão'; end if;
  update public.account_members
     set conta_propria = coalesce(_sim, false)
   where owner_id = _owner and member_id = auth.uid() and status = 'active';
  get diagnostics _n = row_count;
  return _n > 0;
end $$;

revoke all on function public.minhas_contas_proprias() from public, anon;
revoke all on function public.marcar_conta_propria(uuid, boolean) from public, anon;
grant execute on function public.minhas_contas_proprias() to authenticated;
grant execute on function public.marcar_conta_propria(uuid, boolean) to authenticated;

-- A conta de criadora da Gabriela foi ligada direto no banco em 29/12/2026
-- (update de conta_propria no vínculo dela), sem id aqui: o repositório é público.
