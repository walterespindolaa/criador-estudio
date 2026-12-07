-- Walter, 07/12/2026: criadora com a página escondida via o cartão de venda do
-- Destaque (com os botões travados), porque o motivo 'escondida' vinha antes de
-- 'criadora'. Criadora não compra Destaque (o checkout recusa), então ela é
-- checada primeiro e o cartão some pra ela em qualquer estado.
create or replace function public.criakut_meu_destaque()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare _eu uuid := auth.uid(); _d criakut_destaques; _p criakut_perfis; _ligado boolean; _cartao boolean; _pix boolean;
begin
  if _eu is null then return null; end if;
  select * into _p from criakut_perfis where user_id = _eu;
  select * into _d from criakut_destaques where user_id = _eu;
  _ligado := coalesce((select valor = 'true'::jsonb from criakut_config where chave = 'destaque_ativo'), false);
  _cartao := coalesce(_d.status in ('active','trialing'), false);
  _pix := coalesce(_d.pix_ate > now(), false);
  return jsonb_build_object(
    'ativo', _cartao or _pix,
    'via', case when _cartao then 'cartao' when _pix then 'pix' end,
    'status', _d.status,
    'ate', case when _cartao then _d.ate else _d.pix_ate end,
    'pix_ate', _d.pix_ate,
    'desde', _d.criado_em,
    'a_venda', _ligado,
    'pode_comprar', _ligado and _p.user_id is not null and _p.publicado and _p.funcao <> 'criadora',
    'motivo', case when not _ligado then 'desligado' when _p.user_id is null then 'sem_pagina'
                   when _p.funcao = 'criadora' then 'criadora'
                   when not _p.publicado then 'escondida' else null end,
    'visitas_30d', (select count(distinct visitante_id) from criakut_visitas where visitado_id = _eu and dia > current_date - 30),
    'pedidos_30d', (select count(*) from criakut_propostas where contratado_id = _eu and criado_em > now() - interval '30 days'));
end $function$;
