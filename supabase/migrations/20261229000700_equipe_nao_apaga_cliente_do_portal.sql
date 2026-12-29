-- Walter, 29/12/2026 (pente fino da social mídia, segurança).
-- A policy external_clients_team era FOR ALL: qualquer colaborador com Cria Post
-- ou Cria Gestão conseguia dar DELETE direto no cliente do portal, e o cascade
-- levava junto posts, links de aprovação e cronogramas. A regra "só o dono
-- exclui" existia só dentro da RPC excluir_cliente_do_portal. Agora a equipe
-- lê, cria e edita; apagar fica com o dono (policy ec_delete_own, que continua).
-- A tela não usa delete direto nessa tabela, então nada muda pra quem trabalha.
drop policy if exists external_clients_team on public.external_clients;
drop policy if exists external_clients_team_sel on public.external_clients;
drop policy if exists external_clients_team_ins on public.external_clients;
drop policy if exists external_clients_team_upd on public.external_clients;

create policy external_clients_team_sel on public.external_clients
  for select to authenticated
  using (public.member_can(manager_id, 'cria_gestao') or public.member_can(manager_id, 'cria_post'));

create policy external_clients_team_ins on public.external_clients
  for insert to authenticated
  with check (public.member_can(manager_id, 'cria_gestao') or public.member_can(manager_id, 'cria_post'));

create policy external_clients_team_upd on public.external_clients
  for update to authenticated
  using (public.member_can(manager_id, 'cria_gestao') or public.member_can(manager_id, 'cria_post'))
  with check (public.member_can(manager_id, 'cria_gestao') or public.member_can(manager_id, 'cria_post'));
