-- Walter, 30/11/2026: "precisamos limitar o uso tambem no Pro pra nao colocarem
-- 50 perfis e gastarmos muito dinheiro com isso". Teto de perfis de referência
-- por conta, pelo plano (mesma regra do tierDaConta em referencias-regras.ts):
-- teste ativo ou Studio = 40, Pro = 15, Essencial ou sem plano = 5.
-- Conferido no insert, então vale pra tela, pra função e pra qualquer caminho.
create or replace function public.ref_limite_perfis(_conta uuid)
returns int
language sql stable security definer
set search_path to 'public'
as $$
  select case
    when p.role = 'admin' then 40
    when coalesce(p.subscription_status, '') in ('active','trialing','past_due','unpaid') and p.plan = 'studio' then 40
    when coalesce(p.subscription_status, '') in ('active','trialing','past_due','unpaid') and p.plan = 'pro' then 15
    when coalesce(p.subscription_status, '') in ('active','trialing','past_due','unpaid') and p.plan = 'essencial' then 5
    when p.trial_ends_at > now() then 40
    else 5
  end
  from public.profiles p where p.id = _conta;
$$;
revoke all on function public.ref_limite_perfis(uuid) from public, anon;
grant execute on function public.ref_limite_perfis(uuid) to service_role;

create or replace function public.ref_conferir_limite_perfis()
returns trigger
language plpgsql security definer
set search_path to 'public'
as $$
declare
  _limite int := coalesce(public.ref_limite_perfis(new.user_id), 5);
  _total int;
begin
  -- Recusar sugestão não conta, e o upsert de um perfil que já existe também
  -- passa por aqui (o Postgres roda o BEFORE INSERT antes do ON CONFLICT).
  if coalesce(new.status, 'ativo') <> 'ativo' then return new; end if;
  if exists (select 1 from public.creator_refs where user_id = new.user_id and network = new.network and handle = new.handle) then
    return new;
  end if;
  select count(*) into _total from public.creator_refs where user_id = new.user_id and coalesce(status, 'ativo') = 'ativo';
  if _total >= _limite then
    raise exception 'limite_perfis:%', _limite using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists ref_limite_perfis_trg on public.creator_refs;
create trigger ref_limite_perfis_trg
  before insert on public.creator_refs
  for each row execute function public.ref_conferir_limite_perfis();

-- O limite de outra conta revelaria o plano dela: só o trigger (dono) usa.
revoke execute on function public.ref_limite_perfis(uuid) from authenticated;
