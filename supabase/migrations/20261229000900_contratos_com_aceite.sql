-- Walter, 29/12/2026: "preciso que valide tambem a parte de contratos de social
-- media e tal e como podemos adapta-los para os prestadores de servico".
--
-- O contrato da social mídia era só um PDF baixado e uma linha em crm_contracts:
-- sem link, sem aceite, sem prova. Esta migration cria o MOTOR ÚNICO de contrato
-- com aceite, usado pela social mídia (cliente da carteira) e pelo prestador
-- (designer, editor de vídeo, filmmaker) com a agência, com quem fechou proposta
-- no Criakut e com cliente próprio.
--
-- Regras de segurança:
--   * A tabela não tem policy nenhuma e não dá acesso direto a anon nem a
--     authenticated. Tudo passa por RPC security definer.
--   * Parceiro só cria contrato de uma peça se tiver vínculo ATIVO em
--     manager_members (parceiro_tem_o_card). A RLS de posts não é tocada.
--   * O link público é um token de 256 bits, com validade, e devolve só o
--     contrato dele: sem lista, sem busca, sem id.
--   * Depois de enviado, o conteúdo não muda mais (gatilho). Depois de aceito,
--     nada muda e a linha não pode ser apagada.
--   * O aceite grava nome, documento, IP, navegador, data e hora, e o SHA-256 do
--     texto, recalculado na hora do aceite.
--   * Token de IA (conector) não cria, não envia e não aceita contrato.

create table if not exists public.contratos_aceite (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  tipo text not null check (tipo in ('social_media', 'prestador')),
  origem text not null check (origem in ('cliente_crm', 'demanda', 'proposta', 'avulso')),
  -- Quem emitiu. Sem FK de propósito: se a conta for apagada, o contrato
  -- continua existindo como prova pra outra parte.
  dono_id uuid not null,
  -- Agência dona do contexto (escopo da equipe). Nulo em proposta e avulso.
  manager_id uuid,
  emissor_papel text not null check (emissor_papel in ('contratante', 'contratado')),
  -- Preenchido quando a outra parte tem conta no Cria: aí só ELA aceita, logada.
  contraparte_user_id uuid,
  contraparte_nome text not null,
  contraparte_email text,
  crm_contract_id uuid references public.crm_contracts(id) on delete set null,
  crm_client_id uuid,
  post_id uuid references public.posts(id) on delete set null,
  proposta_id uuid references public.criakut_propostas(id) on delete set null,
  modelo text not null,
  clausulas_editadas boolean not null default false,
  titulo text not null,
  documento jsonb not null,
  conteudo_texto text not null,
  conteudo_hash text not null,
  valor_centavos integer check (valor_centavos is null or valor_centavos >= 0),
  prazo date,
  rodadas_incluidas integer check (rodadas_incluidas is null or rodadas_incluidas between 0 and 20),
  ajuste_extra_centavos integer check (ajuste_extra_centavos is null or ajuste_extra_centavos >= 0),
  -- Revisões que a peça já tinha no aceite: não contam contra o combinado novo.
  revisoes_base integer not null default 0,
  status text not null default 'rascunho'
    check (status in ('rascunho', 'enviado', 'visto', 'aceito', 'recusado', 'cancelado')),
  expira_em timestamptz,
  enviado_em timestamptz,
  visto_em timestamptz,
  aceito_em timestamptz,
  recusado_em timestamptz,
  cancelado_em timestamptz,
  recusa_motivo text,
  emissor_nome text,
  emissor_documento text,
  emissor_ip text,
  emissor_agente text,
  emissor_hash text,
  aceite_nome text,
  aceite_documento text,
  aceite_ip text,
  aceite_agente text,
  aceite_hash text,
  aceite_user_id uuid,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_contratos_aceite_dono on public.contratos_aceite (dono_id, criado_em desc);
create index if not exists idx_contratos_aceite_contraparte on public.contratos_aceite (contraparte_user_id, criado_em desc) where contraparte_user_id is not null;
create index if not exists idx_contratos_aceite_manager on public.contratos_aceite (manager_id, criado_em desc) where manager_id is not null;
create index if not exists idx_contratos_aceite_post on public.contratos_aceite (post_id) where post_id is not null;
create index if not exists idx_contratos_aceite_proposta on public.contratos_aceite (proposta_id) where proposta_id is not null;
create index if not exists idx_contratos_aceite_crm on public.contratos_aceite (crm_contract_id) where crm_contract_id is not null;
-- Um contrato em aberto por peça e por proposta: dois rascunhos concorrentes do
-- mesmo trabalho só geram dúvida sobre qual vale.
create unique index if not exists uq_contratos_aceite_post_aberto on public.contratos_aceite (post_id)
  where post_id is not null and status in ('rascunho', 'enviado', 'visto');
create unique index if not exists uq_contratos_aceite_proposta_aberto on public.contratos_aceite (proposta_id)
  where proposta_id is not null and status in ('rascunho', 'enviado', 'visto');

alter table public.contratos_aceite enable row level security;
revoke all on public.contratos_aceite from anon, authenticated;

-- ───────────────────────── texto canônico e carimbo ─────────────────────────
-- Espelho de textoCanonico() em src/lib/contratoModelos.ts. Mudou aqui, muda lá.
create or replace function public.contrato_limpo(_s text)
returns text language sql immutable set search_path = public as $$
  select btrim(normalize(replace(replace(coalesce(_s, ''), E'\r\n', E'\n'), E'\r', E'\n'), NFC), E' \n\t')
$$;

create or replace function public.contrato_texto(_doc jsonb)
returns text language sql immutable set search_path = public as $$
  select
    public.contrato_limpo(_doc->>'titulo') || E'\n\n'
    || (select string_agg(
          upper(p.papel) || ': ' || public.contrato_limpo(_doc #>> array['partes', p.papel, 'nome'])
          || case when public.contrato_limpo(_doc #>> array['partes', p.papel, 'documento']) <> ''
                  then ' (' || public.contrato_limpo(_doc #>> array['partes', p.papel, 'documento']) || ')' else '' end
          || case when public.contrato_limpo(_doc #>> array['partes', p.papel, 'qualificacao']) <> ''
                  then ', ' || public.contrato_limpo(_doc #>> array['partes', p.papel, 'qualificacao']) else '' end
          || E'\n', '' order by p.ord)
        from (values (1, 'contratante'), (2, 'contratado')) as p(ord, papel))
    || coalesce((
        select string_agg(
          E'\n' || c.ord::text || '. ' || public.contrato_limpo(c.item->>'titulo')
          || E'\n' || public.contrato_limpo(c.item->>'texto'), '' order by c.ord)
        from jsonb_array_elements(case when jsonb_typeof(_doc->'clausulas') = 'array' then _doc->'clausulas' else '[]'::jsonb end)
             with ordinality as c(item, ord)), '')
$$;

create or replace function public.contrato_hash(_texto text)
returns text language sql immutable set search_path = public as $$
  select encode(extensions.digest(convert_to(_texto, 'UTF8'), 'sha256'), 'hex')
$$;

-- IP e navegador de quem chamou, lidos dos cabeçalhos que o PostgREST repassa.
-- cf-connecting-ip é o que a borda carimba; x-forwarded-for pode vir com lixo do
-- cliente na frente, por isso fica por último.
create or replace function public.contrato_origem_do_pedido()
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ip', left(coalesce(nullif(h->>'cf-connecting-ip', ''), nullif(h->>'x-real-ip', ''),
                        nullif(btrim(split_part(h->>'x-forwarded-for', ',', 1)), ''), ''), 100),
    'agente', left(coalesce(h->>'user-agent', ''), 300))
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb as h) s
$$;

-- ───────────────────────── gatilho de imutabilidade ─────────────────────────
create or replace function public.contratos_aceite_guarda()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    -- Contrato aceito é prova das duas partes: só sai por rotina de exclusão de
    -- conta que ligue esta chave de propósito (LGPD), nunca por tela.
    if old.status = 'aceito' and coalesce(current_setting('cria.apagar_contrato_aceito', true), '') <> 'sim' then
      raise exception 'Contrato aceito não pode ser apagado.' using errcode = '42501';
    end if;
    return old;
  end if;

  if old.status <> 'rascunho' then
    -- Revisão de segurança, 29/12/2026: enviado não volta a rascunho, senão o
    -- texto poderia ser trocado e reenviado com o mesmo link.
    if new.status = 'rascunho' then
      raise exception 'Contrato enviado não volta a ser rascunho. Cancele e emita outro.' using errcode = '42501';
    end if;
    if (new.documento, new.conteudo_texto, new.conteudo_hash, new.titulo, new.valor_centavos, new.prazo,
        new.rodadas_incluidas, new.ajuste_extra_centavos, new.token, new.dono_id, new.tipo, new.origem,
        new.emissor_papel, new.contraparte_user_id, new.contraparte_nome, new.modelo, new.clausulas_editadas,
        new.emissor_nome, new.emissor_documento, new.emissor_ip, new.emissor_agente, new.emissor_hash, new.enviado_em)
       is distinct from
       (old.documento, old.conteudo_texto, old.conteudo_hash, old.titulo, old.valor_centavos, old.prazo,
        old.rodadas_incluidas, old.ajuste_extra_centavos, old.token, old.dono_id, old.tipo, old.origem,
        old.emissor_papel, old.contraparte_user_id, old.contraparte_nome, old.modelo, old.clausulas_editadas,
        old.emissor_nome, old.emissor_documento, old.emissor_ip, old.emissor_agente, old.emissor_hash, old.enviado_em)
    then
      raise exception 'Contrato enviado não pode ser alterado. Cancele e emita outro.' using errcode = '42501';
    end if;
  end if;

  if old.status in ('aceito', 'recusado', 'cancelado') then
    -- Fim de linha. Só as referências (peça, proposta, linha do CRM) podem
    -- virar nulo quando o original é apagado.
    if (new.status, new.aceite_nome, new.aceite_documento, new.aceite_ip, new.aceite_agente, new.aceite_hash,
        new.aceite_user_id, new.aceito_em, new.recusado_em, new.cancelado_em, new.recusa_motivo, new.revisoes_base,
        new.expira_em, new.visto_em)
       is distinct from
       (old.status, old.aceite_nome, old.aceite_documento, old.aceite_ip, old.aceite_agente, old.aceite_hash,
        old.aceite_user_id, old.aceito_em, old.recusado_em, old.cancelado_em, old.recusa_motivo, old.revisoes_base,
        old.expira_em, old.visto_em)
    then
      raise exception 'Este contrato já foi encerrado e não muda mais.' using errcode = '42501';
    end if;
  end if;

  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists trg_contratos_aceite_guarda on public.contratos_aceite;
create trigger trg_contratos_aceite_guarda
  before update or delete on public.contratos_aceite
  for each row execute function public.contratos_aceite_guarda();

-- ───────────────────────── quem pode ver ─────────────────────────
-- Parte do contrato (emitiu ou é a contraparte logada) ou equipe da agência
-- dentro do escopo: contrato de cliente segue o escopo do Cria Gestão por
-- cliente; contrato de prestador segue quem gere parceiros (papel de parceiro
-- fica de fora, então um designer não lê o contrato de outro).
create or replace function public.contrato_pode_ver(_c public.contratos_aceite)
returns boolean language sql stable security definer set search_path = public as $$
  -- Revisão de segurança, 29/12/2026: o coalesce é a trava. Em contrato de link
  -- (contraparte_user_id nulo) a conta dava NULO em vez de falso, e "not nulo"
  -- não barra: qualquer conta logada abria o contrato de outra pessoa pelo id.
  select coalesce(auth.uid() is not null and (
    _c.dono_id = auth.uid()
    or (_c.contraparte_user_id = auth.uid() and _c.status <> 'rascunho')
    or (_c.manager_id is not null and _c.tipo = 'social_media'
        and public.can_client(_c.manager_id, _c.crm_client_id, 'cria_gestao'))
    or (_c.manager_id is not null and _c.tipo = 'prestador' and _c.status <> 'rascunho'
        and public.pode_gerir_parceiros(_c.manager_id))
  ), false)
$$;

create or replace function public.contrato_status_visivel(_c public.contratos_aceite)
returns text language sql stable set search_path = public as $$
  select case when _c.status in ('enviado', 'visto') and _c.expira_em is not null and _c.expira_em < now()
              then 'expirado' else _c.status end
$$;

-- Token de IA (conector) fica de fora de tudo que escreve, igual às tabelas.
create or replace function public.contrato_barra_ia()
returns void language plpgsql stable set search_path = public as $$
begin
  if (auth.jwt() ->> 'client_id') is not null then
    raise exception 'Contrato só pode ser criado, enviado ou aceito pela própria pessoa, não por conector de IA.' using errcode = '42501';
  end if;
end $$;

-- ───────────────────────── salvar rascunho ─────────────────────────
create or replace function public.contrato_salvar(_id uuid, _dados jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  _eu uuid := auth.uid();
  _c public.contratos_aceite;
  _origem text := coalesce(_dados->>'origem', '');
  _doc jsonb := _dados->'documento';
  _texto text;
  _tipo text; _papel text; _manager uuid; _contra uuid; _contra_nome text;
  _post uuid; _proposta uuid; _crm_client uuid; _crm_contract uuid;
  _dono_post uuid; _assignee uuid;
  _p public.criakut_propostas;
  _n int;
begin
  if _eu is null then raise exception 'Entre na sua conta pra criar o contrato.' using errcode = '42501'; end if;
  perform public.contrato_barra_ia();

  -- Revisão de segurança, 29/12/2026: "is distinct from" porque sem a chave o
  -- jsonb_typeof devolve nulo e a comparação com <> deixava passar contrato sem cláusula.
  if jsonb_typeof(_doc) is distinct from 'object' or jsonb_typeof(_doc->'clausulas') is distinct from 'array' then
    raise exception 'Contrato sem conteúdo.';
  end if;
  _n := jsonb_array_length(_doc->'clausulas');
  if _n < 1 or _n > 40 then raise exception 'O contrato precisa ter de 1 a 40 cláusulas.'; end if;
  if public.contrato_limpo(_doc->>'titulo') = '' then raise exception 'Dê um título ao contrato.'; end if;
  -- Só o que o motor conhece entra no documento guardado.
  _doc := jsonb_build_object(
    'titulo', _doc->'titulo', 'partes', coalesce(_doc->'partes', '{}'::jsonb), 'clausulas', _doc->'clausulas',
    'logo_url', _doc->'logo_url', 'local_data', _doc->'local_data');
  -- Revisão de segurança, 29/12/2026: o teto de 60 mil vale pro texto carimbado,
  -- mas o jsonb aceitava chave extra de qualquer tamanho (partes, cláusula, local).
  if length(_doc::text) > 200000 then raise exception 'O contrato ficou grande demais. Reduza o texto das cláusulas.'; end if;
  _texto := public.contrato_texto(_doc);
  if length(_texto) > 60000 then raise exception 'O contrato ficou grande demais. Reduza o texto das cláusulas.'; end if;
  if coalesce(_doc->>'logo_url', '') <> '' and (_doc->>'logo_url') !~* '^https://' then
    raise exception 'A logo precisa ser um endereço https.';
  end if;

  -- Rascunho que ficou pra trás (a pessoa fechou a tela antes de enviar) é
  -- reaproveitado: sem isso ele travava a peça com "já existe contrato em aberto".
  if _id is null and _origem in ('demanda', 'proposta') then
    select c.id into _id from public.contratos_aceite c
     where c.dono_id = _eu and c.status = 'rascunho'
       and ((_origem = 'demanda' and c.post_id = nullif(_dados->>'post_id', '')::uuid)
         or (_origem = 'proposta' and c.proposta_id = nullif(_dados->>'proposta_id', '')::uuid))
     limit 1;
  end if;

  if _id is not null then
    select * into _c from public.contratos_aceite where id = _id for update;
    if not found or _c.dono_id <> _eu then raise exception 'Contrato não encontrado.' using errcode = '42501'; end if;
    if _c.status <> 'rascunho' then raise exception 'Este contrato já foi enviado e não pode ser alterado. Cancele e emita outro.'; end if;
    update public.contratos_aceite set
      documento = _doc, conteudo_texto = _texto, conteudo_hash = public.contrato_hash(_texto),
      titulo = left(public.contrato_limpo(_doc->>'titulo'), 200),
      modelo = left(coalesce(nullif(_dados->>'modelo', ''), _c.modelo), 60),
      clausulas_editadas = coalesce((_dados->>'clausulas_editadas')::boolean, _c.clausulas_editadas),
      valor_centavos = nullif(_dados->>'valor_centavos', '')::int,
      prazo = nullif(_dados->>'prazo', '')::date,
      rodadas_incluidas = nullif(_dados->>'rodadas_incluidas', '')::int,
      ajuste_extra_centavos = nullif(_dados->>'ajuste_extra_centavos', '')::int,
      contraparte_nome = case when _c.contraparte_user_id is null
        then left(coalesce(nullif(btrim(_dados->>'contraparte_nome'), ''), _c.contraparte_nome), 160) else _c.contraparte_nome end,
      contraparte_email = case when _c.contraparte_user_id is null
        then nullif(left(btrim(coalesce(_dados->>'contraparte_email', '')), 200), '') else _c.contraparte_email end
    where id = _id;
    return jsonb_build_object('id', _id);
  end if;

  -- CONTRATO NOVO: a origem decide quem é quem, e o banco confere o acesso.
  if _origem = 'demanda' then
    _post := nullif(_dados->>'post_id', '')::uuid;
    select coalesce(p.agencia_id, p.user_id), p.assignee_id into _dono_post, _assignee
      from public.posts p where p.id = _post;
    if not found or _assignee is null then raise exception 'Essa peça não está com um parceiro.'; end if;
    if public.parceiro_tem_o_card(_post) then
      -- Lado do prestador: vínculo ativo conferido dentro de parceiro_tem_o_card.
      _papel := 'contratado'; _contra := _dono_post;
      select coalesce(nullif(btrim(pr.name), ''), 'Agência') into _contra_nome from public.profiles pr where pr.id = _dono_post;
    elsif public.pode_gerir_parceiros(_dono_post) and exists (
      select 1 from public.manager_members m
       where m.manager_id = _dono_post and m.member_id = _assignee and m.status = 'ativo') then
      _papel := 'contratante'; _contra := _assignee;
      select coalesce(nullif(btrim(m.name), ''), 'Parceiro') into _contra_nome
        from public.manager_members m where m.manager_id = _dono_post and m.member_id = _assignee;
    else
      raise exception 'Você não tem acesso a esta peça.' using errcode = '42501';
    end if;
    _tipo := 'prestador'; _manager := _dono_post;

  elsif _origem = 'proposta' then
    _proposta := nullif(_dados->>'proposta_id', '')::uuid;
    select * into _p from public.criakut_propostas where id = _proposta;
    if not found or _eu not in (_p.contratante_id, _p.contratado_id) then
      raise exception 'Proposta não encontrada.' using errcode = '42501';
    end if;
    if _p.status not in ('fechada', 'concluida') then
      raise exception 'O contrato nasce da proposta aceita. Feche a proposta primeiro.';
    end if;
    if public.criakut_bloqueio_entre(_p.contratante_id, _p.contratado_id) then
      raise exception 'Não dá pra enviar contrato pra esta pessoa.' using errcode = '42501';
    end if;
    _tipo := 'prestador';
    if _eu = _p.contratado_id then _papel := 'contratado'; _contra := _p.contratante_id;
    else _papel := 'contratante'; _contra := _p.contratado_id; end if;
    select coalesce(nullif(btrim(k.nome), ''), 'Contraparte') into _contra_nome from public.criakut_perfis k where k.user_id = _contra;

  elsif _origem = 'avulso' then
    -- Cliente próprio do prestador: a outra parte não tem conta, aceita pelo link.
    _tipo := 'prestador'; _papel := 'contratado';
    _contra_nome := nullif(btrim(_dados->>'contraparte_nome'), '');
    if _contra_nome is null then raise exception 'Diga o nome de quem vai aceitar o contrato.'; end if;

  elsif _origem = 'cliente_crm' then
    _manager := nullif(_dados->>'manager_id', '')::uuid;
    _crm_client := nullif(_dados->>'crm_client_id', '')::uuid;
    _crm_contract := nullif(_dados->>'crm_contract_id', '')::uuid;
    if _manager is null or not public.can_client(_manager, _crm_client, 'cria_gestao') then
      raise exception 'Você não tem acesso aos contratos desta conta.' using errcode = '42501';
    end if;
    -- Colaborador com acesso só de ver não emite contrato.
    perform public.checar_nivel_escrita(_manager, 'cria_gestao', 'INSERT', false);
    if _crm_client is not null and not exists (
      select 1 from public.crm_clients c where c.id = _crm_client and c.manager_id = _manager) then
      raise exception 'Cliente não encontrado nesta carteira.' using errcode = '42501';
    end if;
    if _crm_contract is not null and not exists (
      select 1 from public.crm_contracts c where c.id = _crm_contract and c.manager_id = _manager
         and c.crm_client_id is not distinct from _crm_client) then
      raise exception 'Contrato do CRM não encontrado nesta carteira.' using errcode = '42501';
    end if;
    _tipo := 'social_media'; _papel := 'contratado';
    _contra_nome := nullif(btrim(_dados->>'contraparte_nome'), '');
    if _contra_nome is null then raise exception 'Diga o nome de quem vai aceitar o contrato.'; end if;
  else
    raise exception 'Origem do contrato desconhecida.';
  end if;

  if _contra = _eu then raise exception 'Você não pode fazer um contrato com você.'; end if;

  begin
    insert into public.contratos_aceite (
      tipo, origem, dono_id, manager_id, emissor_papel, contraparte_user_id, contraparte_nome, contraparte_email,
      crm_contract_id, crm_client_id, post_id, proposta_id, modelo, clausulas_editadas, titulo, documento,
      conteudo_texto, conteudo_hash, valor_centavos, prazo, rodadas_incluidas, ajuste_extra_centavos)
    values (
      _tipo, _origem, _eu, _manager, _papel, _contra, left(coalesce(_contra_nome, 'Contraparte'), 160),
      case when _contra is null then nullif(left(btrim(coalesce(_dados->>'contraparte_email', '')), 200), '') end,
      _crm_contract, _crm_client, _post, _proposta,
      left(coalesce(nullif(_dados->>'modelo', ''), 'livre'), 60),
      coalesce((_dados->>'clausulas_editadas')::boolean, false),
      left(public.contrato_limpo(_doc->>'titulo'), 200), _doc, _texto, public.contrato_hash(_texto),
      nullif(_dados->>'valor_centavos', '')::int, nullif(_dados->>'prazo', '')::date,
      nullif(_dados->>'rodadas_incluidas', '')::int, nullif(_dados->>'ajuste_extra_centavos', '')::int)
    returning id into _id;
  exception when unique_violation then
    raise exception 'Já existe um contrato em aberto pra este trabalho. Abra o que está em andamento ou cancele antes de criar outro.';
  end;
  return jsonb_build_object('id', _id);
end $$;

-- ───────────────────────── enviar (o emissor assina aqui) ─────────────────────────
create or replace function public.contrato_enviar(_id uuid, _nome text, _documento text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  _eu uuid := auth.uid();
  _c public.contratos_aceite;
  _o jsonb := public.contrato_origem_do_pedido();
  _doc text := regexp_replace(coalesce(_documento, ''), '\D', '', 'g');
  _link text;
begin
  if _eu is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  perform public.contrato_barra_ia();
  select * into _c from public.contratos_aceite where id = _id for update;
  if not found or _c.dono_id <> _eu then raise exception 'Contrato não encontrado.' using errcode = '42501'; end if;
  if _c.status <> 'rascunho' then raise exception 'Este contrato já foi enviado.'; end if;
  if length(btrim(coalesce(_nome, ''))) < 3 then raise exception 'Escreva seu nome completo pra assinar.'; end if;
  if length(_doc) not in (11, 14) then raise exception 'Informe um CPF ou CNPJ válido pra assinar.'; end if;
  -- Trava de integridade: o carimbo guardado tem que ser o do documento guardado.
  if _c.conteudo_hash <> public.contrato_hash(public.contrato_texto(_c.documento)) then
    raise exception 'O conteúdo do contrato não confere com o carimbo. Salve de novo antes de enviar.';
  end if;

  -- Revisão de segurança, 29/12/2026: o acesso é conferido DE NOVO no envio. O
  -- rascunho pode ter ficado parado enquanto o vínculo acabou, a peça trocou de
  -- parceiro, a pessoa saiu da equipe ou foi bloqueada no Criakut.
  if _c.origem = 'demanda' and not exists (
    select 1 from public.posts p
      join public.manager_members m
        on m.manager_id = coalesce(p.agencia_id, p.user_id) and m.member_id = p.assignee_id and m.status = 'ativo'
     where p.id = _c.post_id and coalesce(p.agencia_id, p.user_id) = _c.manager_id
       and p.assignee_id = case when _c.emissor_papel = 'contratado' then _c.dono_id else _c.contraparte_user_id end
       and (_c.emissor_papel = 'contratado' or public.pode_gerir_parceiros(_c.manager_id))) then
    raise exception 'Esta peça não está mais com este parceiro. Cancele este contrato.' using errcode = '42501';
  end if;
  if _c.origem = 'proposta' and (_c.proposta_id is null
     or public.criakut_bloqueio_entre(_c.dono_id, _c.contraparte_user_id)) then
    raise exception 'Não dá pra enviar contrato pra esta pessoa.' using errcode = '42501';
  end if;
  if _c.origem = 'cliente_crm' then
    if not public.can_client(_c.manager_id, _c.crm_client_id, 'cria_gestao') then
      raise exception 'Você não tem mais acesso aos contratos desta conta.' using errcode = '42501';
    end if;
    perform public.checar_nivel_escrita(_c.manager_id, 'cria_gestao', 'UPDATE', false);
  end if;
  -- Freio de envio: criar, enviar e cancelar em sequência virava chuva de aviso
  -- no sino da outra parte.
  if (select count(*) from public.contratos_aceite x
       where x.dono_id = _eu and x.enviado_em > now() - interval '1 hour') >= 20 then
    raise exception 'Muitos contratos enviados em pouco tempo. Tente de novo mais tarde.';
  end if;

  update public.contratos_aceite set
    status = 'enviado', enviado_em = now(), expira_em = now() + interval '30 days',
    emissor_nome = left(btrim(_nome), 160), emissor_documento = _doc,
    emissor_ip = _o->>'ip', emissor_agente = _o->>'agente', emissor_hash = _c.conteudo_hash
  where id = _id;

  if _c.contraparte_user_id is not null then
    _link := case when _c.proposta_id is not null then public.criakut_link(_c.contraparte_user_id, _c.proposta_id)
                  else '/socialmidia/combinados?c=' || _id::text end;
    insert into public.notifications (user_id, type, title, description, link)
    values (_c.contraparte_user_id, 'sistema', 'Contrato pra você aceitar',
            left(btrim(_nome) || ' enviou: ' || _c.titulo, 240), _link);
  end if;

  -- O link público só existe quando a outra parte não tem conta.
  return jsonb_build_object('id', _id, 'status', 'enviado',
    'token', case when _c.contraparte_user_id is null then _c.token end);
end $$;

-- ───────────────────────── ver (link público ou por dentro) ─────────────────────────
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
     and (_por_token or _c.contraparte_user_id = _eu) then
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
      and ((_c.contraparte_user_id is null and _por_token) or _c.contraparte_user_id = _eu),
    'token', case when _eu is not null and _c.dono_id = _eu and _c.contraparte_user_id is null
                   and _c.status <> 'rascunho' then _c.token end
  );
end $$;

-- ───────────────────────── aceitar ou recusar ─────────────────────────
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
    if _eu is distinct from _c.contraparte_user_id then
      raise exception 'Entre na conta que recebeu este contrato pra responder.' using errcode = '42501';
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

-- ───────────────────────── cancelar (antes do aceite) ─────────────────────────
create or replace function public.contrato_cancelar(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  _eu uuid := auth.uid();
  _c public.contratos_aceite;
begin
  if _eu is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  perform public.contrato_barra_ia();
  select * into _c from public.contratos_aceite where id = _id for update;
  if not found or (_c.dono_id <> _eu and _c.manager_id is distinct from _eu) then
    raise exception 'Contrato não encontrado.' using errcode = '42501';
  end if;
  if _c.status = 'aceito' then raise exception 'Contrato aceito não pode ser cancelado. Combine o encerramento com a outra parte.'; end if;
  if _c.status not in ('rascunho', 'enviado', 'visto') then return; end if;
  update public.contratos_aceite set status = 'cancelado', cancelado_em = now() where id = _id;
  if _c.status <> 'rascunho' and _c.contraparte_user_id is not null then
    insert into public.notifications (user_id, type, title, description, link)
    values (_c.contraparte_user_id, 'sistema', 'Contrato cancelado', left('Quem enviou cancelou: ' || _c.titulo, 240),
            case when _c.proposta_id is not null then public.criakut_link(_c.contraparte_user_id, _c.proposta_id)
                 else '/socialmidia/combinados?c=' || _id::text end);
  end if;
end $$;

-- ───────────────────────── listar ─────────────────────────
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
      'posso_responder', c.contraparte_user_id = auth.uid() and public.contrato_status_visivel(c) in ('enviado', 'visto'),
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

-- ───────────────────────── o combinado de cada peça ─────────────────────────
-- Alimenta o selo de "ajuste extra" nos dois lados: cruza posts.revisoes com as
-- rodadas do contrato ACEITO mais recente. Só responde por peça que a pessoa
-- pode ver como parceiro com vínculo ativo ou como quem gere parceiros.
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
        'posso_responder', c.contraparte_user_id = auth.uid() and public.contrato_status_visivel(c) in ('enviado', 'visto'))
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

-- ───────────────────────── permissões ─────────────────────────
-- No Supabase toda função nova em public nasce executável por anon e
-- authenticated. As auxiliares só rodam por dentro das RPCs (que são do dono).
revoke all on function public.contrato_limpo(text) from public, anon, authenticated;
revoke all on function public.contrato_texto(jsonb) from public, anon, authenticated;
revoke all on function public.contrato_hash(text) from public, anon, authenticated;
revoke all on function public.contrato_origem_do_pedido() from public, anon, authenticated;
revoke all on function public.contratos_aceite_guarda() from public, anon, authenticated;
revoke all on function public.contrato_pode_ver(public.contratos_aceite) from public, anon, authenticated;
revoke all on function public.contrato_status_visivel(public.contratos_aceite) from public, anon, authenticated;
revoke all on function public.contrato_barra_ia() from public, anon, authenticated;
revoke all on function public.contrato_salvar(uuid, jsonb) from public, anon;
revoke all on function public.contrato_enviar(uuid, text, text) from public, anon;
revoke all on function public.contrato_ver(text, uuid) from public;
revoke all on function public.contrato_responder(text, uuid, boolean, text, text, text) from public;
revoke all on function public.contrato_cancelar(uuid) from public, anon;
revoke all on function public.contratos_listar(uuid, uuid, uuid, text) from public, anon;
revoke all on function public.contratos_das_pecas(uuid[]) from public, anon;

grant execute on function public.contrato_salvar(uuid, jsonb) to authenticated;
grant execute on function public.contrato_enviar(uuid, text, text) to authenticated;
grant execute on function public.contrato_cancelar(uuid) to authenticated;
grant execute on function public.contratos_listar(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.contratos_das_pecas(uuid[]) to authenticated;
-- Só estas duas abrem sem conta: ver o contrato do próprio link e responder a ele.
grant execute on function public.contrato_ver(text, uuid) to anon, authenticated;
grant execute on function public.contrato_responder(text, uuid, boolean, text, text, text) to anon, authenticated;
