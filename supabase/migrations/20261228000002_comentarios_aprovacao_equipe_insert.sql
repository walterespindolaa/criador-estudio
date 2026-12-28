-- Gabriela, 28/12/2026: "esse post teve ajuste, ai foi ajustado e enviado p
-- cliente mas nao aparece mais o historico ali".
-- Segunda metade da causa (a primeira, a leitura, foi a 20261228000001): o
-- "Ajustado e reenviado pro cliente." que o Salvar e reenviar grava no
-- histórico era recusado pra quem entra pela EQUIPE. A regra de insert só
-- aceitava o dono e o gestor de account_members. Libera o insert pra quem tem
-- cria_post (member_can), sempre com author_id = quem está logado. Parceiro
-- (designer/editor) não tem cria_post e segue gravando só pelas RPCs dele.
-- A RLS de posts não é tocada.
drop policy if exists pac_insert_equipe on public.post_approval_comments;
create policy pac_insert_equipe on public.post_approval_comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.posts p
      where p.id = post_approval_comments.post_id
        and public.member_can(p.user_id, 'cria_post')
    )
  );
