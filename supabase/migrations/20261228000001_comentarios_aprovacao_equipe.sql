-- Gabriela, 28/12/2026: "esse post teve ajuste, ai foi ajustado e enviado p
-- cliente mas nao aparece mais o historico ali" + "no card no celular tbm nao
-- ta aparecendo nenhum ajuste".
-- Causa: quem entra na conta pela EQUIPE (manager_members, com o módulo
-- cria_post) enxerga e edita os posts, mas a leitura de post_approval_comments
-- só liberava o dono e quem é gestor por account_members. O histórico e o
-- recado do card vêm dessa tabela, então sumiam pra social mídia da equipe.
-- Libera a leitura só pra quem tem cria_post (member_can). Parceiro
-- (designer/editor) não tem esse módulo e continua sem ver a conversa com o
-- cliente. A RLS de posts não é tocada.
drop policy if exists pac_select_equipe on public.post_approval_comments;
create policy pac_select_equipe on public.post_approval_comments
  for select to authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = post_approval_comments.post_id
        and public.member_can(p.user_id, 'cria_post')
    )
  );
