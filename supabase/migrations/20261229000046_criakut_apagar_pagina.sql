-- Walter, 29/12/2026: dava pra apagar a CONTA, mas não só a página do Criakut.
-- Esta função apaga a página e o que pendura nela (serviços, portfólio, quem
-- segue, recados, visitas, comunidades, peças do Cria na vitrine) sem tocar na
-- conta. Fica o que é história de negócio com outra pessoa: propostas,
-- conversas e avaliações já feitas (o nome aparece como "Página apagada").
-- Recusa quando há negócio em andamento, Destaque no cartão ou suspensão
-- (senão apagar e recriar furava a suspensão). Bloqueios continuam valendo.
create or replace function public.criakut_apagar_pagina()
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare _eu uuid := auth.uid(); _p criakut_perfis;
begin
  if _eu is null then raise exception 'Entre de novo.'; end if;
  select * into _p from criakut_perfis where user_id = _eu for update;
  if not found then raise exception 'Você não tem página no Criakut.'; end if;
  if _p.suspensa_em is not null then
    raise exception 'Sua página está suspensa. Fale com contato@criasocialclub.com.br.';
  end if;
  if exists (select 1 from criakut_propostas c where _eu in (c.contratante_id, c.contratado_id) and c.status in ('aberta', 'fechada')) then
    raise exception 'Você tem proposta em andamento. Conclua, recuse ou retire antes de apagar a página.';
  end if;
  -- criakut_eh_destaque cobre também o Destaque pago por Pix (sem assinatura no cartão).
  if public.criakut_eh_destaque(_eu)
     or exists (select 1 from criakut_destaques d where d.user_id = _eu and d.status in ('active', 'trialing', 'past_due')) then
    raise exception 'Você tem Destaque ativo. Cancele (ou espere vencer) antes de apagar a página.';
  end if;
  -- Tópicos e respostas: apagado lógico, igual ao "apagar" de cada um, acertando o contador.
  update criakut_topicos set apagado_em = now() where autor_id = _eu and apagado_em is null;
  with r as (
    update criakut_respostas set apagado_em = now() where autor_id = _eu and apagado_em is null returning topico_id
  )
  update criakut_topicos t set respostas = greatest(t.respostas - x.n, 0)
    from (select topico_id, count(*)::int as n from r group by topico_id) x
   where t.id = x.topico_id;
  delete from criakut_recados where dono_id = _eu or autor_id = _eu;
  delete from criakut_seguir where seguidor = _eu;
  delete from criakut_visitas where visitante_id = _eu or visitado_id = _eu;
  delete from criakut_comunidade_membros where user_id = _eu;
  update criakut_pedidos set status = 'cancelado' where autor_id = _eu and status = 'aberto';
  delete from criakut_portfolio_cria where prestador_id = _eu;
  -- Serviços, portfólio e "quem me segue" caem em cascata com a página.
  delete from criakut_perfis where user_id = _eu;
end $function$;
revoke all on function public.criakut_apagar_pagina() from public, anon;
grant execute on function public.criakut_apagar_pagina() to authenticated;

-- Com a página podendo sumir, a lista de propostas e a conversa não podem
-- depender dela (o join escondia a negociação inteira de quem ficou).
create or replace function public.criakut_minhas_propostas()
returns table(id uuid, papel text, outro_nome text, outro_slug text, outro_foto text, titulo text, valor_centavos integer, unidade text, prazo date, status text, minha_vez boolean, ponte text, atualizado_em timestamp with time zone, ultima_msg text, parada boolean, ja_avaliei boolean)
language sql
stable
security definer
set search_path = public
as $function$
  select p.id,
         case when p.contratante_id = auth.uid() then 'contratante' else 'contratado' end,
         coalesce(o.nome, 'Página apagada'), o.slug, o.foto_url, p.titulo, p.valor_centavos, p.unidade, p.prazo, p.status,
         (p.status = 'aberta' and p.ultima_acao_por <> auth.uid()),
         p.ponte, p.atualizado_em,
         (select coalesce(m.texto, m.anexo_nome) from criakut_mensagens m where m.proposta_id = p.id order by m.criado_em desc limit 1),
         (p.status = 'fechada' and p.fechado_em < now() - interval '15 days' and not public.criakut_tem_entrega(p)),
         exists (select 1 from criakut_avaliacoes a where a.proposta_id = p.id and a.autor_id = auth.uid())
  from criakut_propostas p
  left join criakut_perfis o on o.user_id = case when p.contratante_id = auth.uid() then p.contratado_id else p.contratante_id end
  where auth.uid() in (p.contratante_id, p.contratado_id)
  order by p.atualizado_em desc
  limit 200;
$function$;
revoke all on function public.criakut_minhas_propostas() from public, anon;
grant execute on function public.criakut_minhas_propostas() to authenticated;

create or replace function public.criakut_conversa(_proposta uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
declare _eu uuid := auth.uid(); _p criakut_propostas; _o criakut_perfis;
begin
  select * into _p from criakut_propostas where id = _proposta;
  if not found or _eu is null or _eu not in (_p.contratante_id, _p.contratado_id) then return null; end if;
  select * into _o from criakut_perfis where user_id = case when _eu = _p.contratante_id then _p.contratado_id else _p.contratante_id end;
  return jsonb_build_object(
    'proposta', to_jsonb(_p) - 'contratante_id' - 'contratado_id' - 'ultima_acao_por',
    'papel', case when _eu = _p.contratante_id then 'contratante' else 'contratado' end,
    -- user_id da outra pessoa: o menu da conversa precisa dele pra "Denunciar página" (a busca já mostra esse id).
    'outro', jsonb_build_object('nome', coalesce(_o.nome, 'Página apagada'), 'slug', _o.slug, 'foto_url', _o.foto_url, 'funcao', _o.funcao, 'user_id', _o.user_id),
    'minha_vez', _p.status = 'aberta' and _p.ultima_acao_por <> _eu,
    'tem_entrega', public.criakut_tem_entrega(_p),
    'ja_avaliei', exists (select 1 from criakut_avaliacoes a where a.proposta_id = _p.id and a.autor_id = _eu),
    'mensagens', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'meu', m.autor_id = _eu, 'texto', m.texto, 'anexo_url', m.anexo_url,
                  'anexo_nome', m.anexo_nome, 'eh_entrega', m.eh_entrega, 'sistema', m.sistema, 'tem_contato', m.tem_contato, 'criado_em', m.criado_em)
                  order by m.criado_em) from criakut_mensagens m where m.proposta_id = _p.id), '[]'::jsonb));
end $function$;
revoke all on function public.criakut_conversa(uuid) from public, anon;
grant execute on function public.criakut_conversa(uuid) to authenticated;
