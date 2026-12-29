-- ═══════════════════════════════════════════════════════════════════════════
-- SEGURANÇA · PRESTADOR NÃO LÊ O POST PRÓPRIO DA AGÊNCIA (Walter, 29/12/2026)
-- Revisão 100% da visão do prestador: "ele pode ver algo do cliente ou da
-- social media além das demandas delegadas a ele?"
--
-- ACHADO (conferido em produção em 29/12/2026, só leitura):
-- a policy colab_escopo de posts usa can_client_ext(user_id, external_client_id).
-- Quando o post NÃO tem cliente externo (é o conteúdo da própria social mídia,
-- external_client_id nulo), a função liberava QUALQUER linha de manager_members
-- que não estivesse pausada, sem olhar o papel. Um designer ou editor vinculado
-- passava: lia, editava e apagava os posts próprios da social mídia, mesmo os
-- que nunca foram delegados a ele. Os dois designers testados passavam na
-- regra (2 e 3 posts expostos cada); is_team_member já barrava parceiro desde
-- 30/10/2026, esta porta tinha ficado de fora.
--
-- CORREÇÃO: a RLS de posts NÃO muda (regra do projeto). Muda só a função que a
-- policy já chama: no ramo sem cliente externo, papel de parceiro de produção
-- não conta como equipe. O prestador segue vendo as peças dele pelas RPCs
-- security definer (parceiro_minha_fila, parceiro_abrir_card...), que conferem
-- assignee_id e vínculo ativo. Social mídia da equipe e colaborador com
-- permissão por cliente continuam exatamente como estavam.
-- Idempotente.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.can_client_ext(_owner uuid, _external uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case
    when auth.uid() = _owner then true
    when _external is null then exists (
      select 1 from public.manager_members m
      where m.manager_id = _owner and m.member_id = auth.uid()
        and coalesce(m.status, 'ativo') <> 'pausado'
        and not public.eh_papel_parceiro(m.role))
    else public.can_client(
      _owner,
      (select ec.crm_client_id from public.external_clients ec where ec.id = _external),
      'cria_post')
  end
$$;
