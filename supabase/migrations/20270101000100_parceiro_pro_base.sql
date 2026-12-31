-- PARCEIRO PRO: BASE (Walter, 31/12/2026)
--
-- Plano pago do prestador (designer, editor de vídeo, filmmaker): R$ 14,90 por
-- mês no cartão, ou 3 meses no Pix. Este arquivo cria SÓ o que é novo: onde fica
-- guardado quem é Pro, a pergunta única "é Pro?" que toda regra do servidor usa,
-- o saldo de dias de Destaque do mês e as compras avulsas de mais 15 dias.
-- As travas que mexem em função que já existe ficam no arquivo 000101.
--
-- Regras do Walter (31/12/2026):
--   * Preço de lançamento vale "enquanto a pessoa nao cancelar": a assinatura do
--     Stripe guarda o preço dela; aqui só fica o valor pago, pra mostrar na tela.
--   * Destaque: "ele pode fazer por 15 dias por mes deixar um anuncio ativo no
--     criakut, podendo comprar + 15 dias dai no avulso". Não acumula de um mês
--     pro outro.
--   * Nada aqui toca na tabela posts nem na RLS dela.
--
-- Ninguém escreve nestas tabelas pelo navegador: só o webhook do Stripe (chave
-- de serviço) e as funções security definer daqui.

-- ───────────────────────── chaves de venda ─────────────────────────
-- Nascem desligadas, como o Destaque nasceu (14/10/2026): o plano só é vendido
-- depois que o Walter ligar. Ligar não precisa de deploy, é um update.
insert into public.criakut_config (chave, valor) values
  ('parceiro_pro_ativo', 'false'::jsonb),
  ('parceiro_pro_avulso_ativo', 'false'::jsonb)
on conflict (chave) do nothing;

-- ───────────────────────── quem é Pro ─────────────────────────
create table if not exists public.parceiro_pro (
  user_id                uuid primary key references auth.users(id) on delete cascade,
  -- Espelho do status da assinatura no Stripe (active, trialing, past_due,
  -- unpaid, canceled...). 'none' é de quem só pagou no Pix: com default, o
  -- upsert do Pix não esbarra no NOT NULL (o do Destaque esbarra, ver relatório).
  status                 text not null default 'none',
  origem                 text check (origem in ('cartao', 'pix')),
  stripe_customer_id     text,
  stripe_subscription_id text unique,
  -- Período pago no cartão. periodo_fim é a próxima cobrança (ou o último dia,
  -- quando cancela_no_fim está ligado).
  periodo_inicio         timestamptz,
  periodo_fim            timestamptz,
  cancela_no_fim         boolean not null default false,
  -- Pix não renova sozinho: vale de pix_inicio até pix_ate.
  pix_inicio             timestamptz,
  pix_ate                timestamptz,
  pix_ultima_sessao      text,
  -- Quanto esta pessoa paga, em centavos por mês (o preço de lançamento dela).
  preco_centavos         integer check (preco_centavos is null or preco_centavos >= 0),
  criado_em              timestamptz not null default now(),
  atualizado_em          timestamptz not null default now()
);

alter table public.parceiro_pro enable row level security;
revoke all on table public.parceiro_pro from anon, authenticated;
grant select on table public.parceiro_pro to authenticated;
drop policy if exists parceiro_pro_le_o_proprio on public.parceiro_pro;
create policy parceiro_pro_le_o_proprio on public.parceiro_pro
  for select to authenticated using (user_id = auth.uid());

-- A PERGUNTA ÚNICA. Toda trava do servidor (clientes, IA, bio, contrato,
-- Destaque, página de entrega, selo) passa por aqui. past_due conta: enquanto o
-- Stripe ainda tenta cobrar, a pessoa não perde o plano (mesma regra da IA do
-- criador, pente fino de 23/09/2026). Quem tira de vez é o Stripe, quando vira
-- canceled ou unpaid.
create or replace function public.eh_parceiro_pro(_u uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.parceiro_pro p
     where p.user_id = _u
       and (p.status in ('active', 'trialing', 'past_due') or p.pix_ate > now()));
$$;
revoke all on function public.eh_parceiro_pro(uuid) from public, anon, authenticated;
grant execute on function public.eh_parceiro_pro(uuid) to service_role;

-- É prestador? O checkout usa pra não vender o plano a quem não é. Duas origens,
-- as mesmas do front (useVinculosDeParceiro): o tipo da conta ou um vínculo de
-- produção. Vínculo pausado continua valendo (Walter, 14/09/2026).
create or replace function public.eh_prestador(_u uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles p where p.id = _u and p.account_type = 'parceiro')
      or exists (select 1 from public.manager_members m
                  where m.member_id = _u and public.eh_papel_parceiro(m.role));
$$;
revoke all on function public.eh_prestador(uuid) from public, anon, authenticated;
grant execute on function public.eh_prestador(uuid) to service_role;

-- Selo Pro: quem é Pro agora. O selo é público dentro do app (perfil do Criakut,
-- busca, equipe da agência), então a lista de ids não é segredo; fica só pra
-- quem está logado.
create or replace function public.parceiro_pro_ids()
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select p.user_id from public.parceiro_pro p
   where auth.uid() is not null
     and (p.status in ('active', 'trialing', 'past_due') or p.pix_ate > now());
$$;
revoke all on function public.parceiro_pro_ids() from public, anon;
grant execute on function public.parceiro_pro_ids() to authenticated;

-- ───────────────────────── Destaque do Pro ─────────────────────────
-- Cada linha é um trecho de anúncio ligado. origem 'pro' gasta o saldo de 15
-- dias do ciclo; origem 'avulso' é a compra de mais 15 dias (pagamento único).
create table if not exists public.parceiro_destaque_periodos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  origem        text not null check (origem in ('pro', 'avulso')),
  -- Começo do ciclo de cobrança em que o trecho foi ligado (só origem 'pro').
  ciclo_inicio  timestamptz,
  inicio        timestamptz not null default now(),
  fim           timestamptz not null,
  -- Sessão do Stripe da compra avulsa: garante que o mesmo pagamento não soma duas vezes.
  stripe_sessao text unique,
  estornado_em  timestamptz,
  criado_em     timestamptz not null default now(),
  check (fim >= inicio),
  check ((origem = 'pro') = (ciclo_inicio is not null))
);
create index if not exists parceiro_destaque_periodos_user_fim
  on public.parceiro_destaque_periodos (user_id, fim);

alter table public.parceiro_destaque_periodos enable row level security;
revoke all on table public.parceiro_destaque_periodos from anon, authenticated;
grant select on table public.parceiro_destaque_periodos to authenticated;
drop policy if exists parceiro_destaque_le_o_proprio on public.parceiro_destaque_periodos;
create policy parceiro_destaque_le_o_proprio on public.parceiro_destaque_periodos
  for select to authenticated using (user_id = auth.uid());

-- Dias de anúncio que o Pro dá por ciclo. Um lugar só: mudou aqui, muda em
-- src/lib/parceiroPro.ts (DIAS_DESTAQUE_POR_MES).
create or replace function public.parceiro_destaque_dias_do_ciclo()
returns integer language sql immutable set search_path to 'public' as $$ select 15; $$;

-- Começo do ciclo atual. No cartão é o período que o Stripe cobrou. No Pix
-- (3 meses de uma vez) o ciclo é cada fatia de 30 dias a partir do pagamento.
create or replace function public.parceiro_pro_ciclo(_u uuid)
returns timestamptz language sql stable security definer set search_path to 'public' as $$
  select case
    when p.status in ('active', 'trialing', 'past_due') and p.periodo_inicio is not null then p.periodo_inicio
    when p.pix_ate > now() and p.pix_inicio is not null then
      p.pix_inicio + floor(extract(epoch from (now() - p.pix_inicio)) / 2592000) * interval '30 days'
  end
  from public.parceiro_pro p where p.user_id = _u;
$$;
revoke all on function public.parceiro_pro_ciclo(uuid) from public, anon, authenticated;

-- Dias já gastos no ciclo. Dia começado conta inteiro (ligar e desligar na
-- mesma hora gasta 1 dia): é o que impede ligar e desligar pra nunca gastar.
-- Mesma conta de diasUsadosNoCiclo em src/lib/parceiroPro.ts.
create or replace function public.parceiro_destaque_usados(_u uuid, _ciclo timestamptz)
returns integer language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(greatest(1, ceil(extract(epoch from (least(x.fim, now()) - x.inicio)) / 86400.0)))::int, 0)
    from public.parceiro_destaque_periodos x
   where x.user_id = _u and x.origem = 'pro' and x.ciclo_inicio = _ciclo
     and x.estornado_em is null and x.inicio <= now();
$$;
revoke all on function public.parceiro_destaque_usados(uuid, timestamptz) from public, anon, authenticated;

-- Tem anúncio do Pro ou avulso ligado agora? O trecho do Pro só vale enquanto a
-- pessoa é Pro; o avulso foi pago à parte e vale até o fim.
create or replace function public.parceiro_destaque_ligado(_u uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.parceiro_destaque_periodos x
     where x.user_id = _u and x.estornado_em is null and x.inicio <= now() and x.fim > now()
       and (x.origem = 'avulso' or public.eh_parceiro_pro(_u)));
$$;
revoke all on function public.parceiro_destaque_ligado(uuid) from public, anon, authenticated;

-- Por que não dá pra ligar o anúncio (nulo = dá). As mesmas condições que o
-- checkout do Destaque já conferia: página no ar, não é criadora, Criakut aberto.
create or replace function public.parceiro_destaque_impedimento(_u uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare _p public.criakut_perfis;
begin
  if coalesce((select valor = 'true'::jsonb from public.criakut_config where chave = 'pausado'), false) then
    return 'criakut_pausado';
  end if;
  select * into _p from public.criakut_perfis where user_id = _u;
  if _p.user_id is null then return 'sem_pagina'; end if;
  if _p.funcao = 'criadora' then return 'criadora'; end if;
  if not _p.publicado or _p.suspensa_em is not null then return 'pagina_escondida'; end if;
  return null;
end $$;
revoke all on function public.parceiro_destaque_impedimento(uuid) from public, anon, authenticated;

-- LIGAR o anúncio com o saldo do ciclo. Usa tudo o que resta, de uma vez; a
-- pessoa pode desligar antes e guardar os dias inteiros que sobraram.
create or replace function public.parceiro_destaque_ligar()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  _eu uuid := auth.uid();
  _ciclo timestamptz; _restam int; _motivo text; _fim timestamptz;
begin
  if _eu is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  -- Trava a linha do plano: dois cliques seguidos não ligam dois trechos.
  perform 1 from public.parceiro_pro where user_id = _eu for update;
  if not public.eh_parceiro_pro(_eu) then raise exception 'parceiro_pro_necessario' using errcode = 'P0001'; end if;
  _motivo := public.parceiro_destaque_impedimento(_eu);
  if _motivo is not null then raise exception '%', _motivo using errcode = 'P0001'; end if;
  -- Já em destaque (pelo Pro, pelo avulso ou pela assinatura antiga do Destaque):
  -- ligar de novo só gastaria dia à toa.
  if public.criakut_eh_destaque(_eu) then raise exception 'ja_ligado' using errcode = 'P0001'; end if;
  _ciclo := public.parceiro_pro_ciclo(_eu);
  if _ciclo is null then raise exception 'parceiro_pro_necessario' using errcode = 'P0001'; end if;
  _restam := public.parceiro_destaque_dias_do_ciclo() - public.parceiro_destaque_usados(_eu, _ciclo);
  if _restam <= 0 then raise exception 'sem_saldo' using errcode = 'P0001'; end if;
  _fim := now() + make_interval(days => _restam);
  insert into public.parceiro_destaque_periodos (user_id, origem, ciclo_inicio, inicio, fim)
  values (_eu, 'pro', _ciclo, now(), _fim);
  return jsonb_build_object('ligado_ate', _fim, 'dias', _restam);
end $$;
revoke all on function public.parceiro_destaque_ligar() from public, anon;
grant execute on function public.parceiro_destaque_ligar() to authenticated;

-- DESLIGAR antes do fim: o trecho do Pro acaba agora e os dias inteiros que
-- sobraram voltam pro saldo do ciclo. Compra avulsa que estava na fila (ia
-- começar quando este trecho acabasse) passa a contar a partir de agora.
create or replace function public.parceiro_destaque_desligar()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare _eu uuid := auth.uid(); _n int;
begin
  if _eu is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  update public.parceiro_destaque_periodos
     set fim = now()
   where user_id = _eu and origem = 'pro' and estornado_em is null and inicio <= now() and fim > now();
  get diagnostics _n = row_count;
  update public.parceiro_destaque_periodos
     set fim = now() + (fim - inicio), inicio = now()
   where user_id = _eu and origem = 'avulso' and estornado_em is null and inicio > now();
  return jsonb_build_object('desligados', _n);
end $$;
revoke all on function public.parceiro_destaque_desligar() from public, anon;
grant execute on function public.parceiro_destaque_desligar() to authenticated;

-- COMPRA AVULSA DE MAIS 15 DIAS. Só o webhook chama, depois do pagamento
-- confirmado. Se já tem anúncio ligado, os dias novos emendam no fim dele; se
-- não tem, começam agora. A sessão do Stripe é a chave: reentrega não soma de novo.
create or replace function public.parceiro_destaque_creditar_avulso(_user uuid, _sessao text, _dias integer default 15)
returns timestamptz language plpgsql security definer set search_path to 'public' as $$
declare _inicio timestamptz; _fim timestamptz; _d int := least(greatest(coalesce(_dias, 15), 1), 90);
begin
  if _user is null or coalesce(_sessao, '') = '' then raise exception 'dados_incompletos'; end if;
  select x.fim into _fim from public.parceiro_destaque_periodos x where x.stripe_sessao = _sessao;
  if found then return _fim; end if;
  select greatest(now(), coalesce(max(x.fim), now())) into _inicio
    from public.parceiro_destaque_periodos x
   where x.user_id = _user and x.estornado_em is null and x.fim > now()
     and (x.origem = 'avulso' or public.eh_parceiro_pro(_user));
  _fim := _inicio + make_interval(days => _d);
  insert into public.parceiro_destaque_periodos (user_id, origem, inicio, fim, stripe_sessao)
  values (_user, 'avulso', _inicio, _fim, _sessao)
  on conflict (stripe_sessao) do nothing;
  return _fim;
end $$;
revoke all on function public.parceiro_destaque_creditar_avulso(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.parceiro_destaque_creditar_avulso(uuid, text, integer) to service_role;

-- Estorno total da compra avulsa: o trecho deixa de valer.
create or replace function public.parceiro_destaque_estornar_avulso(_sessao text)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare _n int;
begin
  update public.parceiro_destaque_periodos set estornado_em = now()
   where stripe_sessao = _sessao and origem = 'avulso' and estornado_em is null;
  get diagnostics _n = row_count;
  return _n;
end $$;
revoke all on function public.parceiro_destaque_estornar_avulso(text) from public, anon, authenticated;
grant execute on function public.parceiro_destaque_estornar_avulso(text) to service_role;

-- O DESTAQUE DO CRIAKUT PASSA A ENXERGAR O ANÚNCIO DO PRO. As duas funções
-- abaixo são as que decidem "está em destaque agora" na busca, no selo e na
-- vitrine. O corpo antigo (assinatura contínua no cartão ou Pix de 3 meses)
-- continua igual: quem já tem Destaque não perde nada. Só entrou o "ou".
create or replace function public.criakut_eh_destaque(_u uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from criakut_destaques d where d.user_id = _u
    and (d.status in ('active','trialing') or d.pix_ate > now()))
    or public.parceiro_destaque_ligado(_u);
$$;

create or replace function public.criakut_destaques_ids()
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select d.user_id from criakut_destaques d join criakut_perfis p on p.user_id = d.user_id and p.publicado
  where (d.status in ('active','trialing') or d.pix_ate > now()) and public.criakut_tem_acesso()
  union
  select x.user_id from parceiro_destaque_periodos x join criakut_perfis p on p.user_id = x.user_id and p.publicado
  where x.estornado_em is null and x.inicio <= now() and x.fim > now()
    and (x.origem = 'avulso' or public.eh_parceiro_pro(x.user_id)) and public.criakut_tem_acesso();
$$;

-- ───────────────────────── o que a tela lê ─────────────────────────
-- Tudo o que a tela "Parceiro Pro" precisa, numa chamada só, sempre do próprio
-- usuário. Nada aqui vem do navegador: status, saldo e cadeado são do servidor.
create or replace function public.parceiro_pro_meu()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  _eu uuid := auth.uid();
  _p public.parceiro_pro;
  _pro boolean; _cartao boolean; _pix boolean;
  _ciclo timestamptz; _usados int := 0; _total int := public.parceiro_destaque_dias_do_ciclo();
  _ligado_ate timestamptz; _via text; _antigo boolean; _fila timestamptz;
begin
  if _eu is null then return null; end if;
  select * into _p from public.parceiro_pro where user_id = _eu;
  _cartao := coalesce(_p.status in ('active', 'trialing', 'past_due'), false);
  _pix := coalesce(_p.pix_ate > now(), false);
  _pro := _cartao or _pix;
  if _pro then
    _ciclo := public.parceiro_pro_ciclo(_eu);
    if _ciclo is not null then _usados := least(_total, public.parceiro_destaque_usados(_eu, _ciclo)); end if;
  end if;
  -- Destaque contínuo antigo (criakut_destaques): quem tem, já aparece primeiro.
  _antigo := exists (select 1 from public.criakut_destaques d where d.user_id = _eu
    and (d.status in ('active','trialing') or d.pix_ate > now()));
  select x.fim, x.origem into _ligado_ate, _via
    from public.parceiro_destaque_periodos x
   where x.user_id = _eu and x.estornado_em is null and x.inicio <= now() and x.fim > now()
     and (x.origem = 'avulso' or _pro)
   order by x.fim desc limit 1;
  select max(x.fim) into _fila from public.parceiro_destaque_periodos x
   where x.user_id = _eu and x.estornado_em is null and x.origem = 'avulso' and x.inicio > now();
  return jsonb_build_object(
    'eh_pro', _pro,
    'ja_foi_pro', _p.user_id is not null,
    'eh_prestador', public.eh_prestador(_eu),
    'a_venda', coalesce((select valor = 'true'::jsonb from public.criakut_config where chave = 'parceiro_pro_ativo'), false),
    'via', case when _cartao then 'cartao' when _pix then 'pix' end,
    'status', _p.status,
    'atrasado', coalesce(_p.status = 'past_due', false),
    'cancela_no_fim', coalesce(_p.cancela_no_fim, false),
    'vale_ate', case when _cartao then _p.periodo_fim when _pix then _p.pix_ate end,
    'preco_centavos', _p.preco_centavos,
    'desde', _p.criado_em,
    'destaque', jsonb_build_object(
      'dias_do_ciclo', _total,
      'usados', _usados,
      'restantes', case when _pro then greatest(0, _total - _usados) else 0 end,
      'ciclo_inicio', _ciclo,
      'ligado', _ligado_ate is not null or _antigo,
      'ligado_ate', coalesce(_fila, _ligado_ate),
      'via', case when _ligado_ate is not null then _via when _antigo then 'assinatura_antiga' end,
      'impedimento', public.parceiro_destaque_impedimento(_eu),
      'avulso_a_venda', coalesce((select valor = 'true'::jsonb from public.criakut_config where chave = 'parceiro_pro_avulso_ativo'), false)),
    'ia', jsonb_build_object(
      'cota', public.ai_quota_de(_eu),
      'usadas', coalesce((select call_count from public.ai_rate_limit
                           where user_id = _eu and window_start = date_trunc('month', now())), 0)),
    'clientes_travados', (select count(*) from public.crm_clients c
                           where c.manager_id = _eu and c.deleted_at is null and public.crm_cliente_travado(c.id)));
end $$;
revoke all on function public.parceiro_pro_meu() from public, anon;
grant execute on function public.parceiro_pro_meu() to authenticated;
