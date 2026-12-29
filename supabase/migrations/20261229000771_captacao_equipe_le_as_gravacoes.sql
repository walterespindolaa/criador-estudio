-- Walter, 29/12/2026: DECISÃO SUA, por isso vem em arquivo separado.
--
-- A tela do Cria Captação deixa entrar quem é da equipe e tem o módulo
-- 'cria_captacao' liberado (ModuleGate teamCode). Só que as gravações moram em
-- agenda_captures, e a política de equipe dessa tabela pede o módulo 'agenda'.
-- Resultado pra quem tem só 'cria_captacao': a tela abre vazia e marcar,
-- concluir ou mover gravação falha (a RLS devolve zero linhas).
--
-- Esta política libera as gravações também pra quem tem 'cria_captacao'.
-- Se a regra for "captação exige também o módulo Agenda", NÃO aplique este
-- arquivo: basta liberar o módulo Agenda junto, na tela de Equipe.
drop policy if exists "agenda_captures_team_captacao" on public.agenda_captures;
create policy "agenda_captures_team_captacao" on public.agenda_captures
  for all to authenticated
  using (public.member_can(manager_id, 'cria_captacao'))
  with check (public.member_can(manager_id, 'cria_captacao'));
