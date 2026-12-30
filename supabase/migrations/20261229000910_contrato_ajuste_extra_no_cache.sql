-- Walter, 29/12/2026, sobre o ajuste extra somar sozinho ao cachê:
-- "sim mas precisa explicar pro usuario o que vai acontecer entendeu?"
--
-- DEPENDE de 20261229000900 (tabela contratos_aceite). Rodar depois dela.
--
-- O que faz: quando a peça delegada tem contrato ACEITO com N rodadas de ajuste
-- incluídas e preço por rodada extra, cada pedido de ajuste além de N soma esse
-- preço ao cachê da peça (posts.cache_parceiro), no servidor e num lugar só.
--
-- Garantias:
--   * Um lugar só: gatilho na própria troca de status pra "ajuste", que é onde
--     o contador posts.revisoes sobe (carimbar_entregue_em). A tela não soma nada.
--   * Idempotente: uma linha por (contrato, número da revisão). A mesma revisão
--     nunca é cobrada duas vezes, mesmo se o contador for editado e voltar.
--   * Auditável: cada cobrança é uma linha com valor, data, cachê antes e
--     depois, quem pediu e, se for dispensada, quem dispensou e por quê.
--   * Não vale pra contrato sem preço, não aceito, de outro parceiro, nem pra
--     revisão anterior ao aceite (revisoes_base já vem do aceite, na 000900).
--   * A RLS de posts não é tocada. Parceiro lê e dispensa só por RPC security
--     definer, que confere vínculo ATIVO em manager_members (parceiro_tem_o_card).

create table if not exists public.contrato_ajustes_extras (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references public.contratos_aceite(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  manager_id uuid not null,
  parceiro_id uuid not null,
  -- Valor de posts.revisoes no pedido. É a chave da idempotência.
  revisao integer not null check (revisao > 0),
  -- 1 = primeiro ajuste extra, 2 = segundo. Sai de revisao - base - incluídas.
  numero integer not null check (numero > 0),
  valor_centavos integer not null check (valor_centavos > 0),
  cache_antes numeric,
  cache_depois numeric,
  -- A peça já estava paga no Caixa: o extra fica a acertar por fora.
  caixa_ja_pago boolean not null default false,
  status text not null default 'cobrado' check (status in ('cobrado', 'dispensado')),
  pedido_por uuid,
  criado_em timestamptz not null default now(),
  dispensado_em timestamptz,
  dispensado_por uuid,
  dispensado_por_lado text check (dispensado_por_lado is null or dispensado_por_lado in ('agencia', 'parceiro')),
  dispensa_motivo text,
  constraint uq_contrato_ajuste_revisao unique (contrato_id, revisao)
);

create index if not exists idx_contrato_ajustes_post on public.contrato_ajustes_extras (post_id, numero);

-- Sem policy e sem acesso direto: só as funções abaixo leem e escrevem.
alter table public.contrato_ajustes_extras enable row level security;
revoke all on public.contrato_ajustes_extras from anon, authenticated;

-- "R$ 1.234,56" a partir de centavos, pros avisos escritos no banco.
create or replace function public.contrato_reais(_centavos numeric)
returns text language sql immutable set search_path = public as $$
  select 'R$ ' || translate(to_char(coalesce(_centavos, 0) / 100.0, 'FM999G999G990D00'), ',.', '.,')
$$;

-- ───────────────────────── o gatilho que soma ─────────────────────────
create or replace function public.contrato_ajuste_extra_aplicar()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _c public.contratos_aceite;
  _n int;
  _id uuid;
  _cache_original numeric := new.cache_parceiro;
  _antes numeric := coalesce(new.cache_parceiro, 0);
  _depois numeric;
  _pago boolean;
begin
  -- Só conta quando o contador subiu de verdade nesta gravação.
  if new.assignee_id is null or coalesce(new.revisoes, 0) <= coalesce(old.revisoes, 0) then
    return new;
  end if;
  -- Revisão de segurança, 29/12/2026: o próprio parceiro nunca gera o extra dele.
  -- Hoje ele só mexe na peça por parceiro_marcar (que não aceita "ajuste"), mas
  -- se um dia uma policy deixar ele gravar em posts, o cachê não infla sozinho.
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

  _depois := _antes + _c.ajuste_extra_centavos / 100.0;
  _pago := exists (select 1 from public.fin_records f
                    where f.post_id = new.id and coalesce(f.status, 'pendente') = 'pago');

  insert into public.contrato_ajustes_extras (
    contrato_id, post_id, manager_id, parceiro_id, revisao, numero, valor_centavos,
    cache_antes, cache_depois, caixa_ja_pago, pedido_por)
  values (_c.id, new.id, _c.manager_id, new.assignee_id, new.revisoes, _n, _c.ajuste_extra_centavos,
          _antes, _depois, _pago, auth.uid())
  on conflict on constraint uq_contrato_ajuste_revisao do nothing
  returning id into _id;
  -- Esta revisão já foi contada antes: não soma de novo.
  if _id is null then return new; end if;

  new.cache_parceiro := _depois;

  -- O aviso é separado: se ele falhar, a cobrança registrada continua valendo.
  begin
    insert into public.notifications (user_id, type, title, description, link)
    values (new.assignee_id, 'cache_aviso',
            'Ajuste extra ' || _n || ': mais ' || public.contrato_reais(_c.ajuste_extra_centavos) || ' no seu cachê',
            left('"' || coalesce(nullif(btrim(new.title), ''), 'Peça') || '" passou das ' || _c.rodadas_incluidas
                 || case when _c.rodadas_incluidas = 1 then ' rodada' else ' rodadas' end
                 || ' do contrato. O cachê desta peça foi de ' || public.contrato_reais(_antes * 100)
                 || ' para ' || public.contrato_reais(_depois * 100) || '.'
                 || case when _pago then ' A peça já estava paga: combine o acerto da diferença.' else '' end, 400),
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

-- O nome com "zz" faz este gatilho rodar por último entre os BEFORE: depois de
-- trg_carimbar_entregue_em (que sobe o contador) e depois das travas
-- trg_posts_guard_* (que conferem quem pode mexer no cachê pela tela).
drop trigger if exists trg_zz_contrato_ajuste_extra on public.posts;
create trigger trg_zz_contrato_ajuste_extra
  before update on public.posts
  for each row
  when (new.producao_status = 'ajuste' and old.producao_status is distinct from 'ajuste')
  execute function public.contrato_ajuste_extra_aplicar();

-- ───────────────────────── ler (os dois lados do card e o extrato) ─────────────────────────
create or replace function public.contrato_ajustes_das_pecas(_posts uuid[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'post_id', a.post_id, 'contrato_id', a.contrato_id,
    'numero', a.numero, 'revisao', a.revisao, 'valor_centavos', a.valor_centavos,
    'status', a.status, 'criado_em', a.criado_em,
    'cache_antes', a.cache_antes, 'cache_depois', a.cache_depois, 'caixa_ja_pago', a.caixa_ja_pago,
    'dispensado_em', a.dispensado_em, 'dispensado_por_lado', a.dispensado_por_lado,
    'dispensa_motivo', a.dispensa_motivo
  ) order by a.post_id, a.numero), '[]'::jsonb)
  from public.contrato_ajustes_extras a
  join public.posts p on p.id = a.post_id
  where a.post_id = any ((coalesce(_posts, '{}'::uuid[]))[1:300])
    and ((a.parceiro_id = auth.uid() and public.parceiro_tem_o_card(p.id))
      or public.pode_gerir_parceiros(a.manager_id))
$$;

-- ───────────────────────── não cobrar este (com motivo) ─────────────────────────
-- Quem pode: quem gere parceiros na agência (dona e equipe liberada, fora o
-- acesso só de ver) e o próprio parceiro da peça, com vínculo ativo.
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

  if _a.parceiro_id = _eu and public.parceiro_tem_o_card(_a.post_id) then
    _lado := 'parceiro';
  elsif public.pode_gerir_parceiros(_a.manager_id) then
    perform public.checar_nivel_escrita(_a.manager_id, 'parceiros_producao', 'UPDATE', false);
    _lado := 'agencia';
  else
    raise exception 'Ajuste não encontrado.' using errcode = '42501';
  end if;

  if length(_m) < 3 then raise exception 'Escreva o motivo pra não cobrar este ajuste.'; end if;
  -- Repetir o pedido não desconta duas vezes.
  if _a.status = 'dispensado' then return jsonb_build_object('status', 'dispensado'); end if;

  update public.contrato_ajustes_extras
     set status = 'dispensado', dispensado_em = now(), dispensado_por = _eu,
         dispensado_por_lado = _lado, dispensa_motivo = _m
   where id = _id;

  select p.title, p.external_client_id into _titulo, _ext from public.posts p where p.id = _a.post_id;
  -- Revisão de segurança, 29/12/2026: a dispensa só devolve o que o extra somou.
  --   * A peça trocou de parceiro: o cachê agora é de outra pessoa, não desconta.
  --   * Nunca desce abaixo do cachê de antes do primeiro extra (o piso), nem se
  --     alguém já tinha tirado o valor na mão. E nunca sobe o cachê.
  select min(x.cache_antes) into _piso from public.contrato_ajustes_extras x
   where x.post_id = _a.post_id and x.contrato_id = _a.contrato_id;
  update public.posts
     set cache_parceiro = least(coalesce(cache_parceiro, 0),
           greatest(coalesce(_piso, 0), coalesce(cache_parceiro, 0) - _a.valor_centavos / 100.0))
   where id = _a.post_id and assignee_id = _a.parceiro_id;

  _outro := case when _lado = 'parceiro' then _a.manager_id else _a.parceiro_id end;
  insert into public.notifications (user_id, type, title, description, link)
  values (_outro, 'cache_aviso',
          'Ajuste extra ' || _a.numero || ' não será cobrado',
          left(case when _lado = 'parceiro' then 'O parceiro' else 'A agência' end
               || ' tirou ' || public.contrato_reais(_a.valor_centavos) || ' do cachê de "'
               || coalesce(nullif(btrim(_titulo), ''), 'Peça') || '". Motivo: ' || _m, 400),
          public.link_da_peca(_a.post_id, _ext, _lado <> 'parceiro'));

  return jsonb_build_object('status', 'dispensado');
end $$;

revoke all on function public.contrato_reais(numeric) from public, anon, authenticated;
revoke all on function public.contrato_ajuste_extra_aplicar() from public, anon, authenticated;
revoke all on function public.contrato_ajustes_das_pecas(uuid[]) from public, anon;
revoke all on function public.contrato_ajuste_dispensar(uuid, text) from public, anon;
grant execute on function public.contrato_ajustes_das_pecas(uuid[]) to authenticated;
grant execute on function public.contrato_ajuste_dispensar(uuid, text) to authenticated;
