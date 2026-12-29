-- Walter, 29/12/2026 (pente fino do leitor de PDF do Brandbook).
-- A cota de IA era cobrada ANTES da leitura e nunca voltava: arquivo que o
-- modelo não conseguiu ler, tempo esgotado ou resposta vazia custavam 1 geração
-- sem entregar nada. Esta função devolve 1 geração do mês corrente da conta.
-- Só a edge function (service_role) chama, depois de uma leitura que falhou.
-- Nunca deixa o contador negativo e não cria linha se a conta não tem uso.
create or replace function public.estornar_ai_quota(_user uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $f$
declare _used int;
begin
  update public.ai_rate_limit
     set call_count = greatest(call_count - 1, 0)
   where user_id = _user
     and window_start = date_trunc('month', now())
  returning call_count into _used;
  return coalesce(_used, 0);
end;
$f$;

revoke all on function public.estornar_ai_quota(uuid) from public, anon, authenticated;
grant execute on function public.estornar_ai_quota(uuid) to service_role;
