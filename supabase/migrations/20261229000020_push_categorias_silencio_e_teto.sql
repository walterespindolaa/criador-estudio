-- PUSH: CATEGORIAS, SILÊNCIO DA NOITE E TETO DO DIA (Walter, 29/12/2026)
-- Revisão dos avisos antes de subir o app na App Store. Quatro consertos, todos
-- dentro das duas funções que o gatilho de push já consulta (notif_categoria e
-- quer_push). O sino não muda: tudo continua entrando nele; aqui só se decide
-- o que vira push no aparelho.
--
--   1. O interruptor "Produção com parceiros" não fazia nada. A categoria
--      `producao` nasceu em 14/09/2026 e foi sobrescrita depois: os tipos
--      demanda_* caíam em `clientes` ou `lembretes`, e demanda_prazo,
--      demanda_comentario, cache_aviso e cache_pago caíam em `avisos`.
--      Voltam todos pra `producao`.
--   2. Abrir o app mandava push pro próprio aparelho: o sino cria no cliente a
--      dica do dia e os lembretes de postar, e o gatilho mandava push deles.
--      Esses tipos ficam só no sino.
--   3. O silêncio das 22h às 7h descartava o "saiu agora" antes de chegar na
--      exceção dele. Post publicado, falha ou conferência de publicação e a
--      resposta do cliente (aprovou, pediu ajuste, comentou) passam do silêncio:
--      são avisos que só valem na hora. Segurar pra de manhã exigiria uma fila
--      nova; passar direto é o caminho menor.
--   4. O teto de 8 por dia cortava por ordem de chegada: num dia cheio, a
--      aprovação do cliente perdia a vaga pra lembrete. Aprovação, ajuste e
--      publicação ficam fora do teto, e a conta do teto ignora o que nem vira
--      push.
--
-- Idempotente: create or replace, mesma assinatura e mesmo retorno.
-- Não mexe em tabela nem em RLS.

create or replace function public.notif_categoria(_tipo text)
returns text
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select case _tipo
    when 'lead' then 'leads'
    when 'cria_post' then 'clientes'
    when 'comentario_cliente' then 'clientes'
    when 'cronograma' then 'clientes'
    when 'roteiro' then 'clientes'
    when 'material' then 'clientes'
    when 'cliente_atrasado' then 'clientes'
    when 'renovacao_cliente' then 'clientes'
    when 'aprovacao_pendente' then 'clientes'
    when 'resumo_dia' then 'lembretes'
    when 'lembrete_postar' then 'lembretes'
    when 'post_saiu' then 'lembretes'
    when 'meta_semana' then 'lembretes'
    when 'posts_pendentes' then 'lembretes'
    when 'story' then 'lembretes'
    when 'captacao_amanha' then 'lembretes'
    when 'aniversario_cliente' then 'lembretes'
    when 'prazo_amanha' then 'lembretes'
    -- Produção com parceiros (29/12/2026): tudo que é peça delegada e cachê.
    when 'demanda_nova' then 'producao'
    when 'demanda_ajuste' then 'producao'
    when 'demanda_entregue' then 'producao'
    when 'demanda_prazo' then 'producao'
    when 'demanda_comentario' then 'producao'
    when 'demanda_prazo_amanha' then 'producao'
    when 'demanda_atrasada' then 'producao'
    when 'demanda_aprovada' then 'producao'
    when 'demanda_cliente' then 'producao'
    when 'demanda_status' then 'producao'
    when 'demanda_urgente' then 'producao'
    when 'demanda_removida' then 'producao'
    when 'gravacao_escalado' then 'producao'
    when 'cache_aviso' then 'producao'
    when 'cache_pago' then 'producao'
    when 'resumo_semana_ig' then 'conquistas'
    when 'meta_batida' then 'conquistas'
    when 'dica_dia' then 'conquistas'
    when 'habito_semana' then 'conquistas'
    when 'post_publicado' then 'conquistas'
    when 'ideia_criada' then 'conquistas'
    when 'comissao_paga' then 'conquistas'
    when 'parceiro' then 'avisos'
    when 'volte' then 'avisos'
    when 'acesso_vencendo' then 'avisos'
    else 'avisos' end
$function$;

create or replace function public.quer_push(_user uuid, _tipo text)
returns boolean
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  _pref boolean;
  _hora int;
  _hoje int;
  -- Criados pelo sino quando a pessoa abre o app: ela já está olhando pra
  -- tela, push no mesmo aparelho é ruído. Ficam só no sino.
  _so_no_sino constant text[] := array['dica_dia', 'lembrete_postar', 'posts_pendentes'];
  -- Só valem na hora: passam do silêncio da noite.
  _na_hora constant text[] := array['lead', 'comentario_cliente', 'cria_post', 'post_saiu', 'publicacao_instagram'];
  -- Não disputam vaga no teto do dia: publicação e resposta de cliente.
  _fora_do_teto constant text[] := array['post_saiu', 'publicacao_instagram', 'cria_post', 'comentario_cliente',
                                         'cronograma', 'roteiro', 'material', 'demanda_ajuste'];
begin
  if _tipo = any(_so_no_sino) then return false; end if;

  -- Preferência por categoria (ausente = ligado).
  select (p.notification_prefs ->> public.notif_categoria(_tipo))::boolean into _pref
    from public.profiles p where p.id = _user;
  if coalesce(_pref, true) = false then return false; end if;

  -- Silêncio das 22h às 7h (Brasília). O sino continua recebendo tudo, só o
  -- push é segurado.
  _hora := extract(hour from (now() at time zone 'America/Sao_Paulo'))::int;
  if (_hora >= 22 or _hora < 7) and not (_tipo = any(_na_hora)) then
    return false;
  end if;

  if _tipo = any(_fora_do_teto) then return true; end if;

  -- Teto: 8 pushes por dia por pessoa. Conta só o que disputa o teto; a partir
  -- do 9º, só o sino recebe.
  select count(*) into _hoje
    from public.notifications n
   where n.user_id = _user
     and not (n.type = any(_so_no_sino))
     and not (n.type = any(_fora_do_teto))
     and n.created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  if _hoje > 8 then return false; end if;

  return true;
end $function$;

revoke all on function public.quer_push(uuid, text) from public, anon;
grant execute on function public.quer_push(uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';

-- Conferência depois de rodar:
--   select public.notif_categoria('demanda_nova');   -- producao
--   select public.notif_categoria('cache_aviso');    -- producao
--   select public.quer_push(auth.uid(), 'dica_dia'); -- false
