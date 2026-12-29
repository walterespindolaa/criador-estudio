-- Walter, 29/12/2026: quatro funções do Criakut ainda aceitavam chamada de
-- visitante sem login (anon). Todas conferem auth.uid() por dentro, mas não há
-- motivo pra porta ficar aberta. criakut_portfolio_publico continua liberada
-- de propósito (é a vitrine pública das peças).
revoke execute on function public.criakut_portfolio_pedir(uuid[]) from public, anon;
revoke execute on function public.criakut_portfolio_tirar(uuid) from public, anon;
revoke execute on function public.criakut_minhas_pecas_cria() from public, anon;
revoke execute on function public.criakut_meu_convite() from public, anon;
grant execute on function public.criakut_portfolio_pedir(uuid[]) to authenticated;
grant execute on function public.criakut_portfolio_tirar(uuid) to authenticated;
grant execute on function public.criakut_minhas_pecas_cria() to authenticated;
grant execute on function public.criakut_meu_convite() to authenticated;
