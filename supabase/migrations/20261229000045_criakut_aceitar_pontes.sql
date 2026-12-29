-- Walter, 29/12/2026: dois defeitos nas pontes do "aceitar", a partir da
-- função que está no ar.
-- PONTE 2 (criadora contrata social mídia): se a social mídia estava no limite
--   de clientes do plano, o gatilho crm_clients_guard_limite estourava
--   "limite_clientes_atingido" e o aceite INTEIRO voltava atrás, com erro cru na
--   tela. Agora a ponte roda num bloco à parte: no limite, o negócio fecha do
--   mesmo jeito como "só conversa" e a social mídia recebe o aviso pra liberar
--   uma vaga e cadastrar a cliente.
-- PONTE 1 (gestão contrata prestador): com vínculo antigo desativado em
--   manager_members, o "on conflict do nothing" não fazia nada e a conversa
--   dizia "ligados no Cria Parceiros" sem estarem. Agora reativa (status volta
--   pra 'ativo'). O papel não é mexido: quem cuida dele é o gatilho
--   trava_papel_parceiro, que só dispara em insert ou troca de papel. Não há
--   limite de assentos de parceiro no banco (conferido em 29/12/2026).
create or replace function public.criakut_aceitar(_proposta uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  _eu uuid := public.criakut_porta('acao', 20);
  _p criakut_propostas; _ct criakut_perfis; _cd criakut_perfis;
  _tipo_conta text; _email text; _f text; _ponte text := 'conversa'; _outro uuid; _o record;
  _carteira_cheia boolean := false;
begin
  select * into _p from criakut_propostas where id = _proposta for update;
  if not found or _eu not in (_p.contratante_id, _p.contratado_id) then raise exception 'Proposta não encontrada.'; end if;
  if _p.status <> 'aberta' then raise exception 'Essa proposta não está mais em negociação.'; end if;
  if _p.ultima_acao_por = _eu then raise exception 'Quem aceita é a outra pessoa.'; end if;
  select * into _ct from criakut_perfis where user_id = _p.contratante_id;
  select * into _cd from criakut_perfis where user_id = _p.contratado_id;
  select account_type into _tipo_conta from profiles where id = _p.contratante_id;
  -- Quem faz mais de uma coisa: vale a função do pedido, se for uma das dela; senão a principal.
  _f := coalesce((select d.funcao from criakut_pedidos d where d.id = _p.pedido_id
                  and (d.funcao = _cd.funcao or d.funcao = any(_cd.outras_funcoes))), _cd.funcao);
  update criakut_propostas set status = 'fechada', fechado_em = now(), ultima_acao_por = _eu, atualizado_em = now() where id = _proposta;
  -- PONTE 1: conta de gestão contrata prestador = vínculo no Cria Parceiros (vínculo desativado volta a valer).
  if _f in ('designer','editor_video','filmmaker','copy') and _tipo_conta = 'manager' then
    select email into _email from auth.users where id = _p.contratado_id;
    insert into manager_members (manager_id, member_id, name, email, status, role)
    values (_p.contratante_id, _p.contratado_id, _cd.nome, _email, 'ativo', _f)
    on conflict (manager_id, member_id) do update set status = 'ativo'
      where manager_members.status is distinct from 'ativo';
    _ponte := 'parceiros';
  -- PONTE 2: criadora contrata social mídia = entra como cliente na carteira dela (sem acesso à conta da criadora).
  elsif _f in ('social_media','agencia') and _ct.funcao = 'criadora' then
    select email into _email from auth.users where id = _p.contratante_id;
    _ponte := 'carteira';
    begin
      if not exists (select 1 from crm_clients where manager_id = _p.contratado_id and (lower(email) = lower(_email) or notes ilike '%criakut/' || _ct.slug || '%')) then
        insert into crm_clients (manager_id, name, email, instagram, notes)
        values (_p.contratado_id, _ct.nome, _email, _ct.instagram,
                'Chegou pelo Criakut em ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') || ' (página criakut/' || _ct.slug || '). Combinado: '
                || public.criakut_preco(_p.valor_centavos, _p.unidade) || '.');
      end if;
    exception when check_violation then
      -- Só o limite do plano vira "só conversa"; qualquer outra trava continua sendo erro.
      if sqlerrm not like 'limite_clientes_atingido%' then raise; end if;
      _ponte := 'conversa';
      _carteira_cheia := true;
    end;
  end if;
  update criakut_propostas set ponte = _ponte where id = _proposta;
  if _p.pedido_id is not null then
    update criakut_pedidos set status = 'fechado' where id = _p.pedido_id;
    for _o in select id, contratado_id from criakut_propostas where pedido_id = _p.pedido_id and status = 'aberta' and id <> _proposta loop
      update criakut_propostas set status = 'recusada', atualizado_em = now() where id = _o.id;
      perform public.criakut_msg_sistema(_o.id, 'Esse trabalho foi fechado com outra pessoa. Obrigado pela proposta!');
      perform public.criakut_avisar(_o.contratado_id, 'Trabalho fechado com outra pessoa', left(_p.titulo, 120), _o.id);
    end loop;
  end if;
  perform public.criakut_msg_sistema(_proposta, case _ponte
    when 'parceiros' then 'Fechado! Vocês agora estão ligados no Cria Parceiros: as peças vão por "Enviar para" no Cria Post, com prazo, entrega e cachê no Caixa. Esta conversa continua aberta pros combinados.'
    when 'carteira' then 'Fechado! ' || _ct.nome || ' entrou como cliente na carteira de ' || _cd.nome || '. Os combinados e as entregas podem seguir por aqui.'
    else 'Fechado! O trabalho segue por esta conversa: as entregas vão com arquivo, marcadas como entrega.' end);
  if _carteira_cheia then
    perform public.criakut_msg_sistema(_proposta, _cd.nome || ', sua carteira de clientes está cheia no plano atual, então ' || _ct.nome
      || ' ainda não entrou em Clientes. Libere uma vaga (ou aumente o plano) e cadastre por lá. O trabalho segue normal por esta conversa.');
    perform public.criakut_avisar(_p.contratado_id, 'Cliente novo fora da carteira',
      'Sua carteira está cheia. Libere uma vaga pra cadastrar ' || _ct.nome || '.', _proposta);
  end if;
  _outro := case when _eu = _p.contratante_id then _p.contratado_id else _p.contratante_id end;
  perform public.criakut_avisar(_outro, 'Proposta aceita!', left(_p.titulo, 120), _proposta);
  return jsonb_build_object('ponte', _ponte);
end $function$;
revoke all on function public.criakut_aceitar(uuid) from public, anon;
grant execute on function public.criakut_aceitar(uuid) to authenticated;
