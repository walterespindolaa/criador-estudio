-- Walter, 31/12/2026: colaborador com a permissão "Cria Caixa" abria o Caixa
-- vazio. Conferido em produção com a conta de uma colaboradora que tem o módulo:
-- 0 de 68 lançamentos e 0 de 8 mensalidades visíveis.
--
-- Causa: em fin_records e fin_monthly a policy RESTRITIVA colab_escopo conferia
-- o módulo 'financeiro_inexistente', um código que não existe em
-- manager_member_permissions. Restritiva que nunca passa barra todo mundo que
-- não é a dona, mesmo com a policy fin_*_team (cria_caixa) liberando.
--
-- Correção: a mesma policy, com a chave real do módulo: 'cria_caixa' (é a que a
-- tela de Equipe grava e a que fin_*_team, caixa_do_time e caixa_ver_nao_*
-- já usam). Nada mais muda:
--   * quem não tem cria_caixa continua sem ler nada (a permissiva fin_*_team
--     exige o módulo e vínculo ATIVO);
--   * quem tem o módulo só em alguns clientes vê só os lançamentos deles
--     (can_client confere o escopo; lançamento sem cliente fica pra quem tem
--     "todos os clientes");
--   * nível "ver" continua sem gravar (caixa_ver_nao_insere/altera/apaga, 000760);
--   * o financeiro pessoal da dona continua fechado (fin_records_team só libera
--     context = 'pj').
-- Não toca em posts.

drop policy if exists colab_escopo on public.fin_records;
create policy colab_escopo on public.fin_records as restrictive for all to authenticated
  using (public.can_client(manager_id, crm_client_id, 'cria_caixa'))
  with check (public.can_client(manager_id, crm_client_id, 'cria_caixa'));

drop policy if exists colab_escopo on public.fin_monthly;
create policy colab_escopo on public.fin_monthly as restrictive for all to authenticated
  using (public.can_client(manager_id, crm_client_id, 'cria_caixa'))
  with check (public.can_client(manager_id, crm_client_id, 'cria_caixa'));
