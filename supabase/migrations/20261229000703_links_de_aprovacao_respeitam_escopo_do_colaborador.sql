-- Walter, 29/12/2026 (pente fino da social mídia, segurança).
-- Colaborador restrito a alguns clientes ainda lia (e desligava) os links de
-- aprovação de TODOS os clientes da agência, porque approval_tokens só tinha a
-- regra do módulo. Com o link na mão, entrava no portal de qualquer cliente.
-- Mesma trava restritiva que external_clients e posts já têm (colab_escopo).
-- Hoje todo colaborador tem "todos os clientes", então nada muda na prática;
-- passa a valer quando alguém for restrito por cliente.
drop policy if exists colab_escopo on public.approval_tokens;
create policy colab_escopo on public.approval_tokens
  as restrictive for all to authenticated
  using (public.can_client_ext(manager_id, external_client_id))
  with check (public.can_client_ext(manager_id, external_client_id));
