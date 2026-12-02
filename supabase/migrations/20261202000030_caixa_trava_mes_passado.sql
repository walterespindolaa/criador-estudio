-- REAJUSTE NÃO MEXE EM MÊS PASSADO (Walter, 02/12/2026: "não perder o histórico
-- do mês passado que foi R$1.500 e que agora é R$2.500"). A sincronização
-- levava o valor atual do cliente pra qualquer mensalidade pendente, então um mês
-- atrasado mudava de valor depois do reajuste. Agora só mexe do mês atual
-- (fuso de São Paulo) em diante.
create or replace function public.fin_monthly_sincronizar(_rows jsonb)
returns integer language plpgsql security invoker set search_path = public as $$
declare _n integer;
begin
  update public.fin_monthly f
     set due_date = r.due_date,
         amount = r.amount
    from jsonb_to_recordset(coalesce(_rows, '[]'::jsonb))
         as r(crm_client_id uuid, month_ref date, due_date date, amount numeric)
   where f.crm_client_id = r.crm_client_id
     and f.month_ref = r.month_ref
     and f.month_ref >= date_trunc('month', now() at time zone 'America/Sao_Paulo')::date
     and f.status = 'pendente'
     and (f.due_date is distinct from r.due_date or f.amount is distinct from r.amount);
  get diagnostics _n = row_count;
  return _n;
end $$;
revoke all on function public.fin_monthly_sincronizar(jsonb) from public, anon;
grant execute on function public.fin_monthly_sincronizar(jsonb) to authenticated;
