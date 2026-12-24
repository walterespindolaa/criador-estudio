-- Walter, 10/12/2026: cartão recusado na renovação (status past_due) bloqueava
-- o envio de mídia no Cria Post com "modulo_inativo", enquanto a tela deixava a
-- pessoa entrar e editar. Decisão: enquanto o Stripe tenta cobrar de novo, o
-- módulo segue funcionando (a tela mostra o aviso de cartão recusado). Quando o
-- Stripe desiste, o webhook grava canceled e aí bloqueia.
create or replace function public.has_module(_code text, _user uuid default auth.uid())
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select exists (
    select 1 from public.module_entitlements
    where manager_id = _user and module_code = _code and status in ('active', 'past_due')
      and (current_period_end is null or current_period_end > now())
  )
  or (
    _code not in ('hub_cria', 'hub_extra')
    and exists (
      select 1 from public.profiles p
      where p.id = _user and p.account_type = 'manager'
        and p.trial_ends_at is not null and p.trial_ends_at > now()
    )
  );
$function$;
