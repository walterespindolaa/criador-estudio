-- Walter, 29/12/2026, sobre quem aceita contrato do lado da agência:
-- "a dona e quem ela disponibilizar no acesso".
--
-- DEPENDE de 20261229000900. Rodar depois dela (e depois da 000910, tanto faz a
-- ordem entre as duas).
--
-- Como estava: o contrato de peça emitido pelo PRESTADOR tinha a dona da agência
-- como contraparte, e só a conta dela aceitava. A equipe com a chave "Gerenciar
-- produção com parceiros" já VIA o contrato (contrato_pode_ver), mas não aceitava.
--
-- Como fica: aceita (ou recusa) a dona e quem tem a permissão parceiros_producao
-- com nível de editar ou total. É a MESMA chave que já existe em Equipe >
-- Pessoas > Chaves de confiança: nenhum código de permissão novo, então a
-- restrição da migration 000750 (quais códigos a gestora pode conceder) não muda.
-- Papel de parceiro fica de fora (pode_gerir_parceiros já exclui), e quem emitiu
-- nunca aceita o próprio contrato. O aceite grava aceite_user_id com quem
-- aceitou de fato e a dona recebe o aviso "Contrato aceito".
--
-- As quatro funções abaixo são as da 000900, letra por letra, com a troca
-- apenas na regra de quem responde (geradas a partir do arquivo revisado).

create or replace function public.contrato_responde_pela_agencia(_c public.contratos_aceite)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    auth.uid() is not null
    and _c.tipo = 'prestador' and _c.origem = 'demanda' and _c.emissor_papel = 'contratado'
    and _c.manager_id is not null
    -- A contraparte é a própria agência (a dona), nunca uma pessoa de fora.
    and _c.contraparte_user_id = _c.manager_id
    and _c.dono_id <> auth.uid()
    and public.pode_gerir_parceiros(_c.manager_id)
    -- Acesso só de ver não assina pela agência.
    and coalesce(public.member_nivel(_c.manager_id, 'parceiros_producao'), 'total') <> 'ver',
  false)
$$;
revoke all on function public.contrato_responde_pela_agencia(public.contratos_aceite) from public, anon, authenticated;

create or replace function public.contrato_ver(_token text default null, _id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  _eu uuid := auth.uid();
  _c public.contratos_aceite;
  _por_token boolean := false;
  _parte boolean;
  _status text;
  _mask text;
begin
  if _id is not null then
    select * into _c from public.contratos_aceite where id = _id;
    if not found or not public.contrato_pode_ver(_c) then return null; end if;
  elsif _token is not null and length(_token) = 64 then
    select * into _c from public.contratos_aceite where token = _token;
    if not found then return null; end if;
    _por_token := true;
    -- Contrato entre duas contas do Cria não abre por link: só logado.
    if _c.contraparte_user_id is not null and not public.contrato_pode_ver(_c) then
      return jsonb_build_object('status', 'precisa_entrar');
    end if;
    -- Rascunho e cancelado não mostram nada a quem só tem o link.
    if _c.status in ('rascunho', 'cancelado') and not public.contrato_pode_ver(_c) then
      return jsonb_build_object('status', 'indisponivel');
    end if;
  else
    return null;
  end if;

  _parte := _eu is not null and public.contrato_pode_ver(_c);
  _status := public.contrato_status_visivel(_c);

  -- Primeira abertura por quem NÃO emitiu marca como visto.
  if _c.status = 'enviado' and _status = 'enviado' and _c.dono_id is distinct from _eu
     and (_por_token or _c.contraparte_user_id = _eu or public.contrato_responde_pela_agencia(_c)) then
    update public.contratos_aceite set status = 'visto', visto_em = now() where id = _c.id and status = 'enviado';
    _status := 'visto'; _c.visto_em := now();
  end if;

  _mask := case when length(coalesce(_c.aceite_documento, '')) >= 4
    then repeat('*', length(_c.aceite_documento) - 2) || right(_c.aceite_documento, 2) end;

  return jsonb_build_object(
    'id', case when _parte then _c.id end,
    'tipo', _c.tipo, 'origem', _c.origem, 'titulo', _c.titulo, 'documento', _c.documento,
    'conteudo_hash', _c.conteudo_hash, 'status', _status, 'modelo', _c.modelo,
    'valor_centavos', _c.valor_centavos, 'prazo', _c.prazo,
    'rodadas_incluidas', _c.rodadas_incluidas, 'ajuste_extra_centavos', _c.ajuste_extra_centavos,
    'expira_em', _c.expira_em, 'enviado_em', _c.enviado_em, 'visto_em', _c.visto_em,
    'aceito_em', _c.aceito_em, 'recusado_em', _c.recusado_em, 'cancelado_em', _c.cancelado_em,
    'recusa_motivo', case when _parte then _c.recusa_motivo end,
    'emissor_papel', _c.emissor_papel, 'contraparte_nome', _c.contraparte_nome,
    'post_id', case when _parte then _c.post_id end,
    'proposta_id', case when _parte then _c.proposta_id end,
    'emissor', jsonb_build_object(
      'nome', _c.emissor_nome,
      'documento', case when _parte then _c.emissor_documento
                        when length(coalesce(_c.emissor_documento, '')) >= 4
                        then repeat('*', length(_c.emissor_documento) - 2) || right(_c.emissor_documento, 2) end,
      'ip', case when _parte then _c.emissor_ip end, 'em', _c.enviado_em),
    'aceite', case when _c.status = 'aceito' then jsonb_build_object(
      'nome', _c.aceite_nome,
      'documento', case when _parte then _c.aceite_documento else _mask end,
      'ip', case when _parte then _c.aceite_ip end,
      'agente', case when _parte then _c.aceite_agente end,
      'hash', _c.aceite_hash, 'em', _c.aceito_em) end,
    'eu_sou', case when _eu is not null and _c.dono_id = _eu then 'emissor'
                   when _eu is not null and _c.contraparte_user_id = _eu then 'contraparte'
                   when _parte then 'equipe' else 'publico' end,
    'posso_responder', _status in ('enviado', 'visto') and _c.dono_id is distinct from _eu
      and ((_c.contraparte_user_id is null and _por_token) or _c.contraparte_user_id = _eu
           or public.contrato_responde_pela_agencia(_c)),
    -- Pra tela dizer "você aceita em nome da agência".
    'respondo_pela_agencia', _c.contraparte_user_id is distinct from _eu and public.contrato_responde_pela_agencia(_c),
    'token', case when _eu is not null and _c.dono_id = _eu and _c.contraparte_user_id is null
                   and _c.status <> 'rascunho' then _c.token end
  );
end $$;

create or replace function public.contrato_responder(
  _token text default null, _id uuid default null, _aceita boolean default true,
  _nome text default null, _documento text default null, _motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  _eu uuid := auth.uid();
  _c public.contratos_aceite;
  _o jsonb := public.contrato_origem_do_pedido();
  _doc text := regexp_replace(coalesce(_documento, ''), '\D', '', 'g');
  _hash text;
  _rev int := 0;
  _link text;
begin
  perform public.contrato_barra_ia();
  if _id is not null and _eu is not null then
    select * into _c from public.contratos_aceite where id = _id for update;
  elsif _token is not null and length(_token) = 64 then
    select * into _c from public.contratos_aceite where token = _token for update;
  end if;
  if _c.id is null then raise exception 'Contrato não encontrado.' using errcode = '42501'; end if;

  -- QUEM responde: a contraparte. Com conta no Cria, só ela, logada. Sem conta,
  -- quem tem o link. Quem emitiu nunca aceita o próprio contrato.
  if _eu is not null and _c.dono_id = _eu then
    raise exception 'Quem aceita é a outra parte.' using errcode = '42501';
  end if;
  if _c.contraparte_user_id is not null then
    -- Walter, 29/12/2026: pela agência aceita "a dona e quem ela disponibilizar
    -- no acesso". Fora isso, só a própria conta que recebeu.
    if _eu is distinct from _c.contraparte_user_id and not public.contrato_responde_pela_agencia(_c) then
      raise exception 'Entre na conta que recebeu este contrato pra responder. Pela agência, aceita a dona ou quem ela liberou em Equipe > Pessoas.' using errcode = '42501';
    end if;
  elsif _token is null or _token <> _c.token then
    raise exception 'Contrato não encontrado.' using errcode = '42501';
  end if;

  if _c.status not in ('enviado', 'visto') then
    raise exception 'Este contrato não está mais aguardando resposta.';
  end if;
  if _c.expira_em is not null and _c.expira_em < now() then
    raise exception 'Este contrato expirou. Peça um novo envio.';
  end if;

  if not coalesce(_aceita, false) then
    update public.contratos_aceite set status = 'recusado', recusado_em = now(),
      recusa_motivo = nullif(left(btrim(coalesce(_motivo, '')), 600), ''),
      aceite_ip = _o->>'ip', aceite_agente = _o->>'agente', aceite_user_id = _eu
    where id = _c.id;
    insert into public.notifications (user_id, type, title, description, link)
    values (_c.dono_id, 'sistema', 'Contrato recusado', left(_c.contraparte_nome || ' recusou: ' || _c.titulo, 240),
            case when _c.proposta_id is not null then public.criakut_link(_c.dono_id, _c.proposta_id)
                 else '/socialmidia/combinados?c=' || _c.id::text end);
    return jsonb_build_object('status', 'recusado');
  end if;

  if length(btrim(coalesce(_nome, ''))) < 3 then raise exception 'Escreva seu nome completo pra aceitar.'; end if;
  if length(_doc) not in (11, 14) then raise exception 'Informe um CPF ou CNPJ válido pra aceitar.'; end if;

  -- O texto é carimbado DE NOVO na hora do aceite e tem que bater com o do envio.
  _hash := public.contrato_hash(public.contrato_texto(_c.documento));
  if _hash <> _c.conteudo_hash or _hash <> coalesce(_c.emissor_hash, '') or _c.conteudo_texto <> public.contrato_texto(_c.documento) then
    raise exception 'O conteúdo deste contrato não confere com o que foi enviado. O aceite foi bloqueado.';
  end if;

  if _c.post_id is not null then
    select coalesce(p.revisoes, 0) into _rev from public.posts p where p.id = _c.post_id;
  end if;

  update public.contratos_aceite set status = 'aceito', aceito_em = now(),
    aceite_nome = left(btrim(_nome), 160), aceite_documento = _doc,
    aceite_ip = _o->>'ip', aceite_agente = _o->>'agente', aceite_hash = _hash, aceite_user_id = _eu,
    revisoes_base = coalesce(_rev, 0)
  where id = _c.id;

  -- Contrato de cliente aceito fecha a linha do CRM (era marcado à mão).
  if _c.crm_contract_id is not null then
    update public.crm_contracts set status = 'fechado',
      closed_date = coalesce(closed_date, (now() at time zone 'America/Sao_Paulo')::date)
    where id = _c.crm_contract_id and status = 'enviado';
  end if;

  _link := case when _c.proposta_id is not null then public.criakut_link(_c.dono_id, _c.proposta_id)
                else '/socialmidia/combinados?c=' || _c.id::text end;
  insert into public.notifications (user_id, type, title, description, link)
  values (_c.dono_id, 'sistema', 'Contrato aceito', left(btrim(_nome) || ' aceitou: ' || _c.titulo, 240), _link);
  -- A dona da agência também fica sabendo quando quem emitiu foi alguém da equipe.
  if _c.manager_id is not null and _c.manager_id <> _c.dono_id and _c.manager_id is distinct from _eu then
    insert into public.notifications (user_id, type, title, description, link)
    values (_c.manager_id, 'sistema', 'Contrato aceito', left(btrim(_nome) || ' aceitou: ' || _c.titulo, 240),
            '/socialmidia/combinados?c=' || _c.id::text);
  end if;

  return jsonb_build_object('status', 'aceito', 'hash', _hash, 'em', now());
end $$;

create or replace function public.contratos_listar(
  _post uuid default null, _proposta uuid default null, _manager uuid default null, _tipo text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(l.linha order by l.criado_em desc), '[]'::jsonb)
  from (
    select c.criado_em, jsonb_build_object(
      'id', c.id, 'tipo', c.tipo, 'origem', c.origem, 'titulo', c.titulo, 'modelo', c.modelo,
      'status', public.contrato_status_visivel(c),
      'emissor_papel', c.emissor_papel, 'emissor_nome', c.emissor_nome, 'contraparte_nome', c.contraparte_nome,
      'valor_centavos', c.valor_centavos, 'prazo', c.prazo,
      'rodadas_incluidas', c.rodadas_incluidas, 'ajuste_extra_centavos', c.ajuste_extra_centavos,
      'criado_em', c.criado_em, 'enviado_em', c.enviado_em, 'aceito_em', c.aceito_em, 'expira_em', c.expira_em,
      'post_id', c.post_id, 'proposta_id', c.proposta_id, 'crm_contract_id', c.crm_contract_id,
      'crm_client_id', c.crm_client_id, 'conteudo_hash', c.conteudo_hash,
      'eu_sou', case when c.dono_id = auth.uid() then 'emissor'
                     when c.contraparte_user_id = auth.uid() then 'contraparte' else 'equipe' end,
      'posso_responder', (c.contraparte_user_id = auth.uid() or public.contrato_responde_pela_agencia(c))
                         and public.contrato_status_visivel(c) in ('enviado', 'visto'),
      'token', case when c.dono_id = auth.uid() and c.contraparte_user_id is null and c.status <> 'rascunho' then c.token end
    ) as linha
    from public.contratos_aceite c
    where public.contrato_pode_ver(c)
      and (_post is null or c.post_id = _post)
      and (_proposta is null or c.proposta_id = _proposta)
      and (_manager is null or c.manager_id = _manager)
      and (_tipo is null or c.tipo = _tipo)
    order by c.criado_em desc
    limit 300
  ) l
$$;

create or replace function public.contratos_das_pecas(_posts uuid[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'post_id', p.id, 'revisoes', coalesce(p.revisoes, 0),
    'cache', p.cache_parceiro, 'prazo', p.prazo_producao,
    'contrato', (
      select jsonb_build_object(
        'id', c.id, 'status', public.contrato_status_visivel(c), 'titulo', c.titulo,
        'rodadas_incluidas', c.rodadas_incluidas, 'ajuste_extra_centavos', c.ajuste_extra_centavos,
        'revisoes_base', c.revisoes_base, 'valor_centavos', c.valor_centavos, 'aceito_em', c.aceito_em,
        'eu_sou', case when c.dono_id = auth.uid() then 'emissor'
                       when c.contraparte_user_id = auth.uid() then 'contraparte' else 'equipe' end,
        'posso_responder', (c.contraparte_user_id = auth.uid() or public.contrato_responde_pela_agencia(c))
                           and public.contrato_status_visivel(c) in ('enviado', 'visto'))
      from public.contratos_aceite c
      where c.post_id = p.id and c.status in ('rascunho', 'enviado', 'visto', 'aceito')
        and public.contrato_pode_ver(c)
      -- Em aberto primeiro (é o que pede ação); senão o aceito mais novo.
      order by (c.status in ('enviado', 'visto')) desc, (c.status = 'rascunho') desc, c.aceito_em desc nulls last
      limit 1),
    'aceito', (
      select jsonb_build_object(
        'id', c.id, 'rodadas_incluidas', c.rodadas_incluidas, 'ajuste_extra_centavos', c.ajuste_extra_centavos,
        'revisoes_base', c.revisoes_base, 'aceito_em', c.aceito_em)
      from public.contratos_aceite c
      where c.post_id = p.id and c.status = 'aceito' and public.contrato_pode_ver(c)
      order by c.aceito_em desc limit 1)
  )), '[]'::jsonb)
  from public.posts p
  where p.id = any ((coalesce(_posts, '{}'::uuid[]))[1:300])
    and p.assignee_id is not null
    and (public.parceiro_tem_o_card(p.id) or public.pode_gerir_parceiros(coalesce(p.agencia_id, p.user_id)))
$$;

-- create or replace mantém as permissões, mas ficam repetidas pra migration
-- valer sozinha se as funções forem recriadas do zero.
revoke all on function public.contrato_ver(text, uuid) from public;
revoke all on function public.contrato_responder(text, uuid, boolean, text, text, text) from public;
revoke all on function public.contratos_listar(uuid, uuid, uuid, text) from public, anon;
revoke all on function public.contratos_das_pecas(uuid[]) from public, anon;
grant execute on function public.contrato_ver(text, uuid) to anon, authenticated;
grant execute on function public.contrato_responder(text, uuid, boolean, text, text, text) to anon, authenticated;
grant execute on function public.contratos_listar(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.contratos_das_pecas(uuid[]) to authenticated;
