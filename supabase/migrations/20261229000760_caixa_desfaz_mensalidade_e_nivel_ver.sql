-- Cria Caixa, pente fino (Walter, 29/12/2026). Duas travas no banco.
--
-- 1) Lançamento de mensalidade apagado devolve a mensalidade pra "pendente".
--    A FK fin_monthly.fin_record_id é ON DELETE SET NULL: apagar o lançamento
--    (pela lista, pela ficha do cliente, por qualquer tela) deixava a
--    mensalidade como "pago" sem lançamento nenhum. O dinheiro saía do
--    recebido e também não voltava pro a receber. A tela do Caixa já desfaz
--    pelo caminho certo; este gatilho cobre as outras portas.
--    "Pular" continua valendo: ele apaga o lançamento e em seguida grava
--    "pulado" por cima.
--
-- 2) Equipe com nível "ver" no cria_caixa não grava.
--    As políticas *_team conferem só se a pessoa tem o módulo, não o nível.
--    Política RESTRITIVA: só barra quem está marcado como "ver"; dona e
--    demais níveis seguem como estão. Não mexe em SELECT.

create or replace function public.fin_monthly_volta_pendente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.fin_monthly
     set status = 'pendente', paid_at = null, fin_record_id = null
   where fin_record_id = old.id
     and status = 'pago';
  return old;
end;
$$;

revoke all on function public.fin_monthly_volta_pendente() from public, anon, authenticated;

drop trigger if exists trg_fin_monthly_volta_pendente on public.fin_records;
create trigger trg_fin_monthly_volta_pendente
  before delete on public.fin_records
  for each row execute function public.fin_monthly_volta_pendente();

-- fin_records
drop policy if exists caixa_ver_nao_insere on public.fin_records;
create policy caixa_ver_nao_insere on public.fin_records as restrictive for insert to authenticated
  with check (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver');
drop policy if exists caixa_ver_nao_altera on public.fin_records;
create policy caixa_ver_nao_altera on public.fin_records as restrictive for update to authenticated
  using (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver')
  with check (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver');
drop policy if exists caixa_ver_nao_apaga on public.fin_records;
create policy caixa_ver_nao_apaga on public.fin_records as restrictive for delete to authenticated
  using (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver');

-- fin_recurring
drop policy if exists caixa_ver_nao_insere on public.fin_recurring;
create policy caixa_ver_nao_insere on public.fin_recurring as restrictive for insert to authenticated
  with check (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver');
drop policy if exists caixa_ver_nao_altera on public.fin_recurring;
create policy caixa_ver_nao_altera on public.fin_recurring as restrictive for update to authenticated
  using (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver')
  with check (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver');
drop policy if exists caixa_ver_nao_apaga on public.fin_recurring;
create policy caixa_ver_nao_apaga on public.fin_recurring as restrictive for delete to authenticated
  using (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver');

-- fin_monthly
drop policy if exists caixa_ver_nao_insere on public.fin_monthly;
create policy caixa_ver_nao_insere on public.fin_monthly as restrictive for insert to authenticated
  with check (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver');
drop policy if exists caixa_ver_nao_altera on public.fin_monthly;
create policy caixa_ver_nao_altera on public.fin_monthly as restrictive for update to authenticated
  using (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver')
  with check (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver');
drop policy if exists caixa_ver_nao_apaga on public.fin_monthly;
create policy caixa_ver_nao_apaga on public.fin_monthly as restrictive for delete to authenticated
  using (manager_id = auth.uid() or public.member_nivel(manager_id, 'cria_caixa') is distinct from 'ver');
