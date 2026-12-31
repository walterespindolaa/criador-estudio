-- Walter, 31/12/2026, sobre o ajuste extra do contrato de peça.
--
-- DEPENDE de 20261229000900 e 20261229000910 (tabela contrato_ajustes_extras).
--
-- Quatro mudanças, todas no mesmo registro de cobrança:
--
--   B) "pode os 2": abrir mão do ajuste extra vale pros dois lados. O prestador
--      abre mão do extra que seria pago a ele, a agência deixa de cobrar. Só
--      enquanto o extra ainda não foi pago. Fica gravado quem dispensou, de que
--      lado e quando, a outra parte é avisada e o cachê nunca desce abaixo do
--      valor de antes do primeiro extra. O prestador só mexe em extra que é
--      dele (parceiro_id) e com vínculo ATIVO na agência.
--
--   1) Peça já paga: o extra que entra depois do pagamento não tinha lançamento
--      no Caixa (o lançamento da peça já estava pago e não muda). Agora nasce
--      um lançamento complementar só do valor do extra, pendente, no nome do
--      mesmo parceiro. Um por extra (fin_record_id na cobrança), nunca em dobro.
--
--   2) Quem dispara a cobrança: só a dona ou quem tem a chave "Gerenciar
--      produção com parceiros" (parceiros_producao) com nível de editar ou
--      total. Pedido de ajuste de outra pessoa da equipe continua valendo como
--      pedido (o parceiro recebe o card de volta), mas o extra nasce
--      "aguardando": não soma ao cachê até a dona, ou quem tem a chave,
--      confirmar. Pedido sem pessoa logada (robô, conector) também aguarda.
--
--   6) cache_antes e cache_depois saíam com dez casas (120.0000000000) por causa
--      da divisão por 100.0. Passam a ser arredondados em centavos.
--
-- Não cria, não altera e não remove policy de posts. O gatilho
-- trg_zz_contrato_ajuste_extra continua o mesmo: só a função muda.

alter table public.contrato_ajustes_extras add column if not exists fin_record_id uuid;
alter table public.contrato_ajustes_extras add column if not exists confirmado_em timestamptz;
alter table public.contrato_ajustes_extras add column if not exists confirmado_por uuid;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'contrato_ajustes_extras_fin_record_id_fkey') then
    alter table public.contrato_ajustes_extras add constraint contrato_ajustes_extras_fin_record_id_fkey
      foreign key (fin_record_id) references public.fin_records(id) on delete set null;
  end if;
end $$;

-- "aguardando" = pedido por quem não pode cobrar; falta a confirmação.
alter table public.contrato_ajustes_extras drop constraint if exists contrato_ajustes_extras_status_check;
alter table public.contrato_ajustes_extras add constraint contrato_ajustes_extras_status_check
  check (status in ('aguardando', 'cobrado', 'dispensado'));

create index if not exists idx_contrato_ajustes_fin_record on public.contrato_ajustes_extras (fin_record_id) where fin_record_id is not null;

-- Item 6: o que já foi gravado com casas demais volta pra centavos.
update public.contrato_ajustes_extras
   set cache_antes = round(cache_antes, 2), cache_depois = round(cache_depois, 2)
 where cache_antes is distinct from round(cache_antes, 2)
    or cache_depois is distinct from round(cache_depois, 2);

-- ───────────────────────── quem pode cobrar pela agência ─────────────────────────
-- Dona, ou equipe com parceiros_producao em nível editar ou total. É a mesma
-- régua de contrato_responde_pela_agencia (000911). Sem pessoa logada: não.
create or replace function public.contrato_ajuste_pode_cobrar(_manager uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    auth.uid() is not null
    and _manager is not null
    and public.pode_gerir_parceiros(_manager)
    and coalesce(public.member_nivel(_manager, 'parceiros_producao'), 'total') <> 'ver',
  false)
$$;
revoke all on function public.contrato_ajuste_pode_cobrar(uuid) from public, anon, authenticated;

-- A tela pergunta ANTES de pedir o ajuste, pra explicar o que vai acontecer:
-- "soma ao cachê agora" ou "fica aguardando a confirmação". Devolve só um sim
-- ou não sobre QUEM ESTÁ CHAMANDO (nenhum dado da peça nem da agência).
create or replace function public.contrato_ajuste_eu_cobro(_post uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select public.contrato_ajuste_pode_cobrar(coalesce(p.agencia_id, p.user_id))
      from public.posts p where p.id = _post), false)
$$;
revoke all on function public.contrato_ajuste_eu_cobro(uuid) from public, anon;
grant execute on function public.contrato_ajuste_eu_cobro(uuid) to authenticated;

-- O prestador dono do extra, com vínculo ATIVO na agência. Vale mesmo se a peça
-- já saiu da mão dele ("está ou esteve com ele"): o extra é dele.
create or replace function public.contrato_ajuste_eh_do_parceiro(_a public.contrato_ajustes_extras)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    auth.uid() is not null
    and _a.parceiro_id = auth.uid()
    and exists (select 1 from public.manager_members m
                 where m.manager_id = _a.manager_id and m.member_id = auth.uid() and m.status = 'ativo'),
  false)
$$;
revoke all on function public.contrato_ajuste_eh_do_parceiro(public.contrato_ajustes_extras) from public, anon, authenticated;

-- O extra já foi pago?
--   * tem lançamento complementar: vale o status dele;
--   * entrou depois do pagamento e ficou sem complementar: ainda a acertar;
--   * entrou antes do pagamento: foi junto no lançamento da peça.
create or replace function public.contrato_ajuste_pago(_a public.contrato_ajustes_extras)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when _a.status <> 'cobrado' then false
    when _a.fin_record_id is not null then exists (
      select 1 from public.fin_records f where f.id = _a.fin_record_id and coalesce(f.status, 'pendente') = 'pago')
    when _a.caixa_ja_pago then false
    else exists (
      select 1 from public.fin_records f where f.post_id = _a.post_id and coalesce(f.status, 'pendente') = 'pago')
  end
$$;
revoke all on function public.contrato_ajuste_pago(public.contrato_ajustes_extras) from public, anon, authenticated;

-- ───────────────────────── item 1: lançamento complementar ─────────────────────────
-- Só quando a peça JÁ está paga no Caixa. Peça ainda não paga não precisa: o
-- lançamento dela acompanha o cachê (lancar_cache_parceiro). Idempotente: trava
-- a linha do extra e só lança se ainda não tem fin_record_id.
create or replace function public.contrato_ajuste_lancar_complemento(_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  _a public.contrato_ajustes_extras;
  _fin public.fin_records;
  _titulo text;
  _novo uuid;
begin
  select * into _a from public.contrato_ajustes_extras where id = _id for update;
  if not found or _a.status <> 'cobrado' then return null; end if;
  if _a.fin_record_id is not null then return _a.fin_record_id; end if;

  select f.* into _fin from public.fin_records f where f.post_id = _a.post_id limit 1;
  if not found or coalesce(_fin.status, 'pendente') <> 'pago' then return null; end if;

  select p.title into _titulo from public.posts p where p.id = _a.post_id;
  -- Sem post_id de propósito: o índice único idx_fin_records_cache_por_post
  -- guarda UM lançamento por peça (o do cachê). O elo fica em fin_record_id.
  insert into public.fin_records (manager_id, crm_client_id, context, type, category, subcategory,
                                  description, amount, date, status, assignee_id)
  values (_fin.manager_id, _fin.crm_client_id, 'pj', 'despesa', _fin.category, _fin.subcategory,
          left('Ajuste extra ' || _a.numero || ': ' || coalesce(nullif(btrim(_titulo), ''), 'peça'), 200),
          round(_a.valor_centavos / 100.0, 2), (now() at time zone 'America/Sao_Paulo')::date, 'pendente', _a.parceiro_id)
  returning id into _novo;

  update public.contrato_ajustes_extras set fin_record_id = _novo, caixa_ja_pago = true where id = _id;
  return _novo;
end $$;
revoke all on function public.contrato_ajuste_lancar_complemento(uuid) from public, anon, authenticated;

-- ───────────────────────── o gatilho que soma ─────────────────────────
create or replace function public.contrato_ajuste_extra_aplicar()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _c public.contratos_aceite;
  _n int;
  _id uuid;
  _cache_original numeric := new.cache_parceiro;
  _antes numeric := round(coalesce(new.cache_parceiro, 0), 2);
  _depois numeric;
  _pago boolean;
  _cobra boolean;
  _quem text;
begin
  -- Só conta quando o contador subiu de verdade nesta gravação.
  if new.assignee_id is null or coalesce(new.revisoes, 0) <= coalesce(old.revisoes, 0) then
    return new;
  end if;
  -- Revisão de segurança, 29/12/2026: o próprio parceiro nunca gera o extra dele.
  if coalesce(auth.uid() = new.assignee_id, false) then
    return new;
  end if;

  -- Vale o contrato ACEITO mais novo da peça, da mesma agência e com o parceiro
  -- que está com a peça agora (se a peça trocou de mão, o contrato antigo não cobra).
  select c.* into _c
    from public.contratos_aceite c
   where c.post_id = new.id and c.status = 'aceito' and c.tipo = 'prestador'
     and c.manager_id = coalesce(new.agencia_id, new.user_id)
     and (case when c.emissor_papel = 'contratado' then c.dono_id else c.contraparte_user_id end) = new.assignee_id
   order by c.aceito_em desc
   limit 1;
  if not found or _c.rodadas_incluidas is null or coalesce(_c.ajuste_extra_centavos, 0) <= 0 then
    return new;
  end if;

  _n := new.revisoes - coalesce(_c.revisoes_base, 0) - _c.rodadas_incluidas;
  if _n <= 0 then return new; end if;

  -- Walter, 31/12/2026: só a dona ou quem tem parceiros_producao (editar ou
  -- total) dispara a cobrança. Os outros pedem; o extra fica aguardando.
  _cobra := public.contrato_ajuste_pode_cobrar(_c.manager_id);
  _depois := round(_antes + _c.ajuste_extra_centavos / 100.0, 2);
  _pago := exists (select 1 from public.fin_records f
                    where f.post_id = new.id and coalesce(f.status, 'pendente') = 'pago');

  insert into public.contrato_ajustes_extras (
    contrato_id, post_id, manager_id, parceiro_id, revisao, numero, valor_centavos,
    cache_antes, cache_depois, caixa_ja_pago, pedido_por, status)
  values (_c.id, new.id, _c.manager_id, new.assignee_id, new.revisoes, _n, _c.ajuste_extra_centavos,
          _antes, case when _cobra then _depois end, _cobra and _pago, auth.uid(),
          case when _cobra then 'cobrado' else 'aguardando' end)
  on conflict on constraint uq_contrato_ajuste_revisao do nothing
  returning id into _id;
  -- Esta revisão já foi contada antes: não soma de novo.
  if _id is null then return new; end if;

  if not _cobra then
    -- Nada muda no cachê. A dona fica sabendo que tem um extra pra decidir.
    begin
      select coalesce(nullif(btrim(pr.name), ''), 'Alguém da equipe') into _quem
        from public.profiles pr where pr.id = auth.uid();
      insert into public.notifications (user_id, type, title, description, link)
      values (_c.manager_id, 'cache_aviso',
              'Ajuste extra ' || _n || ' aguardando sua confirmação',
              left(coalesce(_quem, 'Alguém da equipe') || ' pediu ajuste em "' || coalesce(nullif(btrim(new.title), ''), 'Peça')
                   || '", que já passou das ' || _c.rodadas_incluidas
                   || case when _c.rodadas_incluidas = 1 then ' rodada' else ' rodadas' end
                   || ' do contrato. O extra de ' || public.contrato_reais(_c.ajuste_extra_centavos)
                   || ' só entra no cachê se você, ou quem gerencia a produção com parceiros, confirmar no card da peça.', 400),
              public.link_da_peca(new.id, new.external_client_id, false));
    exception when others then
      raise warning 'contrato_ajuste_extra_aplicar: aviso de confirmação falhou: %', sqlerrm;
    end;
    return new;
  end if;

  new.cache_parceiro := _depois;

  -- Item 1: peça já paga ganha o lançamento só do extra. Se o Caixa falhar, a
  -- cobrança continua registrada como "a acertar" (caixa_ja_pago sem lançamento).
  if _pago then
    begin
      perform public.contrato_ajuste_lancar_complemento(_id);
    exception when others then
      raise warning 'contrato_ajuste_extra_aplicar: lançamento complementar falhou: %', sqlerrm;
    end;
  end if;

  -- O aviso é separado: se ele falhar, a cobrança registrada continua valendo.
  begin
    insert into public.notifications (user_id, type, title, description, link)
    values (new.assignee_id, 'cache_aviso',
            'Ajuste extra ' || _n || ': mais ' || public.contrato_reais(_c.ajuste_extra_centavos) || ' no seu cachê',
            left('"' || coalesce(nullif(btrim(new.title), ''), 'Peça') || '" passou das ' || _c.rodadas_incluidas
                 || case when _c.rodadas_incluidas = 1 then ' rodada' else ' rodadas' end
                 || ' do contrato. O cachê desta peça foi de ' || public.contrato_reais(_antes * 100)
                 || ' para ' || public.contrato_reais(_depois * 100) || '.'
                 || case when _pago then ' A peça já estava paga: o extra entra como um pagamento à parte.' else '' end, 400),
            public.link_da_peca(new.id, new.external_client_id, true));
  exception when others then
    raise warning 'contrato_ajuste_extra_aplicar: aviso falhou: %', sqlerrm;
  end;

  return new;
exception when others then
  -- O pedido de ajuste nunca trava por causa da cobrança. A linha de auditoria
  -- desfaz junto com o bloco, então o cachê volta ao que era.
  raise warning 'contrato_ajuste_extra_aplicar falhou: %', sqlerrm;
  new.cache_parceiro := _cache_original;
  return new;
end $$;

-- ───────────────────────── item 2: confirmar o extra que aguardava ─────────────────────────
create or replace function public.contrato_ajuste_confirmar(_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  _eu uuid := auth.uid();
  _a public.contrato_ajustes_extras;
  _p public.posts;
  _antes numeric;
  _depois numeric;
  _pago boolean;
begin
  if _eu is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  perform public.contrato_barra_ia();
  select * into _a from public.contrato_ajustes_extras where id = _id for update;
  if not found or not public.pode_gerir_parceiros(_a.manager_id) then
    raise exception 'Ajuste não encontrado.' using errcode = '42501';
  end if;
  if not public.contrato_ajuste_pode_cobrar(_a.manager_id) then
    raise exception 'Seu acesso à produção com parceiros é só pra ver. Quem confirma é a dona ou quem tem "Editar" em Equipe > Pessoas.' using errcode = '42501';
  end if;
  -- Repetir o pedido não soma duas vezes.
  if _a.status <> 'aguardando' then return jsonb_build_object('status', _a.status); end if;

  select * into _p from public.posts where id = _a.post_id for update;
  if not found or _p.assignee_id is distinct from _a.parceiro_id then
    raise exception 'Esta peça não está mais com o parceiro deste ajuste. Não dá pra somar ao cachê de outra pessoa.';
  end if;

  _antes := round(coalesce(_p.cache_parceiro, 0), 2);
  _depois := round(_antes + _a.valor_centavos / 100.0, 2);
  _pago := exists (select 1 from public.fin_records f
                    where f.post_id = _a.post_id and coalesce(f.status, 'pendente') = 'pago');

  update public.contrato_ajustes_extras
     set status = 'cobrado', confirmado_em = now(), confirmado_por = _eu,
         cache_antes = _antes, cache_depois = _depois, caixa_ja_pago = _pago
   where id = _id;
  update public.posts set cache_parceiro = _depois where id = _a.post_id;
  if _pago then perform public.contrato_ajuste_lancar_complemento(_id); end if;

  insert into public.notifications (user_id, type, title, description, link)
  values (_a.parceiro_id, 'cache_aviso',
          'Ajuste extra ' || _a.numero || ': mais ' || public.contrato_reais(_a.valor_centavos) || ' no seu cachê',
          left('A agência confirmou o ajuste extra de "' || coalesce(nullif(btrim(_p.title), ''), 'Peça')
               || '". O cachê desta peça foi de ' || public.contrato_reais(_antes * 100)
               || ' para ' || public.contrato_reais(_depois * 100) || '.'
               || case when _pago then ' A peça já estava paga: o extra entra como um pagamento à parte.' else '' end, 400),
          public.link_da_peca(_a.post_id, _p.external_client_id, true));

  return jsonb_build_object('status', 'cobrado');
end $$;

-- ───────────────────────── B: abrir mão, dos dois lados ─────────────────────────
-- Quem pode: quem gere parceiros na agência (dona e equipe liberada, fora o
-- acesso só de ver) e o prestador dono do extra, com vínculo ativo.
-- A agência escreve o motivo. O prestador pode deixar em branco: abrir mão do
-- que é dele não pede justificativa.
create or replace function public.contrato_ajuste_dispensar(_id uuid, _motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  _eu uuid := auth.uid();
  _a public.contrato_ajustes_extras;
  _lado text;
  _titulo text;
  _ext uuid;
  _outro uuid;
  _piso numeric;
  _m text := left(btrim(coalesce(_motivo, '')), 300);
begin
  if _eu is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  perform public.contrato_barra_ia();
  select * into _a from public.contrato_ajustes_extras where id = _id for update;
  if not found then raise exception 'Ajuste não encontrado.' using errcode = '42501'; end if;

  if public.contrato_ajuste_eh_do_parceiro(_a) then
    _lado := 'parceiro';
  elsif public.pode_gerir_parceiros(_a.manager_id) then
    perform public.checar_nivel_escrita(_a.manager_id, 'parceiros_producao', 'UPDATE', false);
    _lado := 'agencia';
  else
    raise exception 'Ajuste não encontrado.' using errcode = '42501';
  end if;

  if _lado = 'agencia' and length(_m) < 3 then
    raise exception 'Escreva o motivo pra não cobrar este ajuste.';
  end if;
  if _lado = 'parceiro' and length(_m) < 3 then
    _m := 'O prestador abriu mão deste ajuste.';
  end if;
  -- Repetir o pedido não desconta duas vezes.
  if _a.status = 'dispensado' then return jsonb_build_object('status', 'dispensado'); end if;
  -- Walter, 31/12/2026: só enquanto o extra ainda não foi pago.
  if public.contrato_ajuste_pago(_a) then
    raise exception 'Este ajuste extra já foi pago. Não dá mais pra abrir mão dele por aqui: combinem a devolução por fora.';
  end if;

  update public.contrato_ajustes_extras
     set status = 'dispensado', dispensado_em = now(), dispensado_por = _eu,
         dispensado_por_lado = _lado, dispensa_motivo = _m
   where id = _id;

  select p.title, p.external_client_id into _titulo, _ext from public.posts p where p.id = _a.post_id;

  -- Extra que ainda aguardava confirmação nunca entrou no cachê: nada a devolver.
  if _a.status = 'cobrado' then
    -- O lançamento complementar (peça já paga) sai junto, se ainda está em aberto.
    if _a.fin_record_id is not null then
      delete from public.fin_records f
       where f.id = _a.fin_record_id and coalesce(f.status, 'pendente') <> 'pago';
    end if;
    -- Revisão de segurança, 29/12/2026: a dispensa só devolve o que o extra somou.
    --   * A peça trocou de parceiro: o cachê agora é de outra pessoa, não desconta.
    --   * Nunca desce abaixo do cachê de antes do primeiro extra (o piso), nem se
    --     alguém já tinha tirado o valor na mão. E nunca sobe o cachê.
    select min(x.cache_antes) into _piso from public.contrato_ajustes_extras x
     where x.post_id = _a.post_id and x.contrato_id = _a.contrato_id;
    update public.posts
       set cache_parceiro = round(least(coalesce(cache_parceiro, 0),
             greatest(coalesce(_piso, 0), coalesce(cache_parceiro, 0) - _a.valor_centavos / 100.0)), 2)
     where id = _a.post_id and assignee_id = _a.parceiro_id;
  end if;

  _outro := case when _lado = 'parceiro' then _a.manager_id else _a.parceiro_id end;
  insert into public.notifications (user_id, type, title, description, link)
  values (_outro, 'cache_aviso',
          'Ajuste extra ' || _a.numero || ' não será cobrado',
          left(case when _lado = 'parceiro' then 'O parceiro abriu mão de ' else 'A agência deixou de cobrar ' end
               || public.contrato_reais(_a.valor_centavos) || ' do ajuste extra de "'
               || coalesce(nullif(btrim(_titulo), ''), 'Peça') || '". Motivo: ' || _m, 400),
          public.link_da_peca(_a.post_id, _ext, _lado <> 'parceiro'));

  return jsonb_build_object('status', 'dispensado');
end $$;

-- ───────────────────────── ler (os dois lados do card e o extrato) ─────────────────────────
create or replace function public.contrato_ajustes_das_pecas(_posts uuid[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'post_id', a.post_id, 'contrato_id', a.contrato_id,
    'numero', a.numero, 'revisao', a.revisao, 'valor_centavos', a.valor_centavos,
    'status', a.status, 'criado_em', a.criado_em,
    'cache_antes', a.cache_antes, 'cache_depois', a.cache_depois, 'caixa_ja_pago', a.caixa_ja_pago,
    'dispensado_em', a.dispensado_em, 'dispensado_por_lado', a.dispensado_por_lado,
    'dispensa_motivo', a.dispensa_motivo,
    -- 31/12/2026: o que a tela precisa pra mostrar o botão certo.
    'pago', public.contrato_ajuste_pago(a),
    'tem_lancamento_proprio', a.fin_record_id is not null,
    'confirmado_em', a.confirmado_em,
    'posso_confirmar', a.status = 'aguardando' and public.contrato_ajuste_pode_cobrar(a.manager_id)
  ) order by a.post_id, a.numero), '[]'::jsonb)
  from public.contrato_ajustes_extras a
  where a.post_id = any ((coalesce(_posts, '{}'::uuid[]))[1:300])
    and (public.contrato_ajuste_eh_do_parceiro(a) or public.pode_gerir_parceiros(a.manager_id))
$$;

-- Item 1, pro que já existia: extra cobrado com a peça paga e sem lançamento.
do $$
declare _r record;
begin
  for _r in select a.id from public.contrato_ajustes_extras a
             where a.status = 'cobrado' and a.caixa_ja_pago and a.fin_record_id is null
  loop
    perform public.contrato_ajuste_lancar_complemento(_r.id);
  end loop;
end $$;

revoke all on function public.contrato_ajuste_extra_aplicar() from public, anon, authenticated;
revoke all on function public.contrato_ajustes_das_pecas(uuid[]) from public, anon;
revoke all on function public.contrato_ajuste_dispensar(uuid, text) from public, anon;
revoke all on function public.contrato_ajuste_confirmar(uuid) from public, anon;
grant execute on function public.contrato_ajustes_das_pecas(uuid[]) to authenticated;
grant execute on function public.contrato_ajuste_dispensar(uuid, text) to authenticated;
grant execute on function public.contrato_ajuste_confirmar(uuid) to authenticated;
