-- Walter, 31/12/2026: a agência conseguia zerar posts.revisoes por chamada
-- direta (update na tabela pela API) e, com isso, fugir do ajuste extra do
-- contrato: o gatilho da cobrança conta as rodadas por esse número.
--
-- Trava: o contador só anda pelo caminho legítimo. Hoje existe UM só:
-- carimbar_entregue_em soma 1 quando a peça volta pra "ajuste" (pedido de
-- mudança). Conferido em produção em 31/12/2026: nenhuma função e nenhuma tela
-- escreve em posts.revisoes fora disso, e NENHUM fluxo reinicia o contador
-- (reabrir peça, trocar de parceiro e devolver pra fila só mexem em
-- producao_status; o contrato novo de um parceiro novo já desconta o que veio
-- antes por revisoes_base, gravado no aceite). Então não há reinício legítimo
-- pra preservar.
--
-- Como funciona: gatilho BEFORE que roda ANTES do carimbar_entregue_em (o nome
-- com "aa" garante a ordem). Se a gravação vem da API (papel authenticated ou
-- anon) e tenta mudar revisoes, o valor antigo é mantido, sem erro: telas que
-- salvam a peça inteira continuam salvando. Em seguida o carimbar soma 1 se for
-- um pedido de ajuste. Função security definer, robô e painel do banco rodam
-- com outro papel e passam: é por ali que um reinício futuro, se um dia
-- existir, deve ser feito (uma RPC que confere quem pede).
--
-- Peça nova pela API nasce com zero (duplicar uma peça não herda rodada).
--
-- Isto é GATILHO, não RLS: nenhuma policy de posts é criada, alterada ou removida.
-- A função NÃO é security definer de propósito: precisa enxergar o papel de
-- quem chamou (current_user), igual a posts_guard_parceiro.

create or replace function public.posts_trava_revisoes()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.revisoes := 0;
  elsif new.revisoes is distinct from old.revisoes then
    new.revisoes := old.revisoes;
  end if;
  return new;
end $$;
revoke all on function public.posts_trava_revisoes() from public, anon, authenticated;

drop trigger if exists trg_aa_posts_trava_revisoes on public.posts;
create trigger trg_aa_posts_trava_revisoes
  before insert or update on public.posts
  for each row execute function public.posts_trava_revisoes();
