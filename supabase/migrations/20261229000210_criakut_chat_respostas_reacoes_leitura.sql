-- ═══════════════════════════════════════════════════════════════════════════
-- CRIAKUT · CONVERSA ESTILO TELEGRAM (Walter, 29/12/2026)
-- "se o chat na hora do criakut tem como fazer estilo telegram"
--
-- O que entra na conversa da proposta (criakut_mensagens), sem refazer nada:
--   1) responder uma mensagem (responde_a);
--   2) reação com emoji, uma por pessoa por mensagem (criakut_reacoes);
--   3) lido e não lido (criakut_leituras) e o contador na lista de propostas;
--   4) tempo real: mensagens, reações e leituras entram na publicação
--      supabase_realtime; o "digitando" vai por canal privado (broadcast);
--   5) conversa paginada: criakut_conversa devolve as 50 últimas e
--      criakut_conversa_antigas busca as de antes;
--   6) editar e apagar a própria mensagem (apagar é lógico: fica "mensagem
--      apagada" e o texto original vai pro histórico, que só o painel SQL lê).
--
-- SEGURANÇA: nenhuma tabela nova aceita escrita direta. Toda porta nova confere
-- sessão, acesso e limite por minuto (criakut_porta), se a pessoa é da conversa,
-- se a conversa está aberta e se há bloqueio entre os dois, igual à
-- criakut_mensagem que já está no ar. O filtro de palavras passa a valer na
-- conversa por gatilho (mandar e editar), então cobre toda porta de uma vez.
--
-- A criakut_mensagem(uuid,text,text,text,boolean) NÃO é recriada: responder
-- chama ela por dentro, pra não duplicar anexo, bloqueio, aviso e limite.
-- Idempotente: pode rodar de novo.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1) COLUNAS NOVAS NA MENSAGEM ───────────────────────────────────────────
alter table public.criakut_mensagens
  add column if not exists responde_a uuid references public.criakut_mensagens(id) on delete set null,
  add column if not exists editado_em timestamptz,
  add column if not exists apagado_em timestamptz;
-- Paginação por (criado_em, id): mensagens da mesma transação têm o mesmo horário.
create index if not exists criakut_mensagens_pagina on public.criakut_mensagens (proposta_id, criado_em desc, id desc);

-- ── 2) TABELAS NOVAS ───────────────────────────────────────────────────────
-- Reação: uma linha por pessoa por mensagem. Tirar a reação deixa emoji nulo
-- em vez de apagar a linha: o tempo real não entrega DELETE com filtro nem
-- confere RLS em DELETE, e assim a tela só precisa ouvir INSERT e UPDATE.
create table if not exists public.criakut_reacoes (
  mensagem_id   uuid not null references public.criakut_mensagens(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  proposta_id   uuid not null references public.criakut_propostas(id) on delete cascade,
  emoji         text check (emoji is null or char_length(emoji) between 1 and 8),
  atualizado_em timestamptz not null default now(),
  primary key (mensagem_id, user_id)
);
create index if not exists criakut_reacoes_proposta on public.criakut_reacoes (proposta_id);

-- Até onde cada pessoa leu cada conversa.
create table if not exists public.criakut_leituras (
  proposta_id uuid not null references public.criakut_propostas(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  lido_ate    timestamptz not null default now(),
  primary key (proposta_id, user_id)
);

-- O que a mensagem dizia antes de ser editada ou apagada. A conversa é o
-- registro da negociação ("se der problema, só vale o que está aqui"), então o
-- original não some: sai da tela, fica aqui. Sem policy e sem grant: ninguém lê
-- pelo app, só o painel SQL.
create table if not exists public.criakut_mensagens_historico (
  id          bigint generated always as identity primary key,
  mensagem_id uuid not null references public.criakut_mensagens(id) on delete cascade,
  proposta_id uuid not null,
  autor_id    uuid,
  acao        text not null check (acao in ('editada','apagada')),
  texto       text,
  anexo_url   text,
  anexo_nome  text,
  criado_em   timestamptz not null default now()
);
create index if not exists criakut_mensagens_historico_msg on public.criakut_mensagens_historico (mensagem_id);

alter table public.criakut_reacoes             enable row level security;
alter table public.criakut_leituras            enable row level security;
alter table public.criakut_mensagens_historico enable row level security;
revoke all on public.criakut_reacoes, public.criakut_leituras, public.criakut_mensagens_historico from anon, authenticated;
-- Leitura só por quem está na proposta (é o que o tempo real usa pra decidir quem recebe).
grant select on public.criakut_reacoes, public.criakut_leituras to authenticated;

drop policy if exists criakut_reacoes_ler on public.criakut_reacoes;
create policy criakut_reacoes_ler on public.criakut_reacoes for select to authenticated
  using (exists (select 1 from public.criakut_propostas p where p.id = proposta_id and auth.uid() in (p.contratante_id, p.contratado_id)));
drop policy if exists criakut_leituras_ler on public.criakut_leituras;
create policy criakut_leituras_ler on public.criakut_leituras for select to authenticated
  using (exists (select 1 from public.criakut_propostas p where p.id = proposta_id and auth.uid() in (p.contratante_id, p.contratado_id)));

-- ── 3) AJUDANTES ───────────────────────────────────────────────────────────
-- O mesmo aviso de "contato fora do Cria" da criakut_mensagem, pra valer também
-- na edição (senão dava pra mandar limpo e editar pondo o telefone).
create or replace function public.criakut_tem_contato(_t text)
returns boolean language sql immutable set search_path = public as $function$
  select coalesce(_t, '') <> '' and (
       _t ~ '\(?\d{2}\)?\s?9?\d{4}[-.\s]?\d{4}' or _t ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
    or _t ~* '(wa\.me|whats ?app|zap\y)' or _t ~* '(^|\s)@[a-z0-9_.]{3,}');
$function$;

-- As reações aceitas. Lista fechada: emoji não vira campo de texto livre.
-- A tela recebe essa lista pela criakut_conversa, então só muda aqui.
create or replace function public.criakut_reacoes_aceitas()
returns text[] language sql immutable set search_path = public as $function$
  select array['👍','❤️','😂','😮','😢','🙏','🔥','👏'];
$function$;

-- Tempo pra editar ou apagar a própria mensagem, em minutos. Curto de
-- propósito: a conversa é o registro do que foi combinado.
create or replace function public.criakut_chat_minutos_editar()
returns integer language sql immutable set search_path = public as $function$ select 60; $function$;

-- A mensagem do jeito que a tela usa. Nunca devolve id de usuário.
create or replace function public.criakut_msg_json(_m public.criakut_mensagens, _eu uuid)
returns jsonb language sql stable security definer set search_path = public as $function$
  select jsonb_build_object(
    'id', _m.id, 'meu', _m.autor_id = _eu, 'texto', _m.texto, 'anexo_url', _m.anexo_url, 'anexo_nome', _m.anexo_nome,
    'eh_entrega', _m.eh_entrega, 'sistema', _m.sistema, 'tem_contato', _m.tem_contato, 'criado_em', _m.criado_em,
    'editado_em', _m.editado_em, 'apagado', _m.apagado_em is not null,
    'responde_a', (select jsonb_build_object('id', o.id, 'meu', o.autor_id = _eu, 'texto', left(o.texto, 140),
                          'anexo_nome', o.anexo_nome, 'apagado', o.apagado_em is not null)
                   from criakut_mensagens o where o.id = _m.responde_a),
    'reacoes', case when _m.apagado_em is null then
                 coalesce((select jsonb_agg(jsonb_build_object('emoji', r.emoji, 'minha', r.user_id = _eu) order by r.atualizado_em)
                           from criakut_reacoes r where r.mensagem_id = _m.id and r.emoji is not null), '[]'::jsonb)
               else '[]'::jsonb end);
$function$;

-- Trava comum das portas novas: é da conversa, a conversa está de pé e não há
-- bloqueio. Mesmas frases da criakut_mensagem. Devolve a proposta.
create or replace function public.criakut_chat_trava(_eu uuid, _proposta uuid)
returns public.criakut_propostas language plpgsql stable security definer set search_path = public as $function$
declare _p criakut_propostas;
begin
  select * into _p from criakut_propostas where id = _proposta;
  if not found or _eu is null or _eu not in (_p.contratante_id, _p.contratado_id) then raise exception 'Conversa não encontrada.'; end if;
  if _p.status in ('recusada','cancelada') then raise exception 'Essa conversa foi encerrada.'; end if;
  if public.criakut_bloqueio_entre(_p.contratante_id, _p.contratado_id) then raise exception 'Essa conversa foi encerrada.'; end if;
  return _p;
end $function$;

-- Canal do "digitando": criakut-chat:<id da proposta>. Só entra quem é da
-- conversa, com ela de pé e sem bloqueio. Usada nas policies de realtime.messages.
create or replace function public.criakut_chat_participa(_topico text)
returns boolean language plpgsql stable security definer set search_path = public as $function$
declare _eu uuid := auth.uid(); _id text;
begin
  if _eu is null or _topico is null or _topico !~ '^criakut-chat:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  _id := substr(_topico, 14);
  return exists (
    select 1 from criakut_propostas p
    where p.id = _id::uuid and _eu in (p.contratante_id, p.contratado_id)
      and p.status not in ('recusada','cancelada')
      and not public.criakut_bloqueio_entre(p.contratante_id, p.contratado_id));
end $function$;

-- ── 4) GATILHO DA MENSAGEM: resposta e filtro de palavras ──────────────────
-- Resposta: criakut_mensagem_responder deixa o id da mensagem respondida na
-- chave criakut.responde_a e chama a criakut_mensagem de sempre; aqui a chave
-- vira a coluna, só se a mensagem respondida for da MESMA conversa, não for de
-- sistema e não estiver apagada (senão fica sem resposta, em silêncio).
-- Filtro: o mesmo de recado e tópico, no texto de quem escreve (mensagem de
-- sistema não passa, pra ação da proposta nunca quebrar por causa de título).
create or replace function public.criakut_mensagens_antes()
returns trigger language plpgsql set search_path = public as $function$
declare _alvo text;
begin
  if tg_op = 'INSERT' then
    _alvo := nullif(current_setting('criakut.responde_a', true), '');
    new.responde_a := null;
    if _alvo is not null and not new.sistema then
      new.responde_a := (select m.id from criakut_mensagens m
                         where m.id = _alvo::uuid and m.proposta_id = new.proposta_id and not m.sistema and m.apagado_em is null);
    end if;
  end if;
  if not new.sistema and new.texto is not null
     and (tg_op = 'INSERT' or new.texto is distinct from old.texto)
     and public.criakut_tem_palavrao(new.texto) then
    raise exception 'Esse texto tem palavra que não cabe no Criakut. Reescreva sem ofensa nem conteúdo adulto.';
  end if;
  return new;
end $function$;

drop trigger if exists criakut_mensagens_antes on public.criakut_mensagens;
create trigger criakut_mensagens_antes before insert or update on public.criakut_mensagens
  for each row execute function public.criakut_mensagens_antes();

-- ── 5) PORTAS DE ESCRITA ───────────────────────────────────────────────────
-- RESPONDER: tudo que a criakut_mensagem confere continua valendo (sessão,
-- limite, é da conversa, bloqueio, anexo só da pasta da pessoa, aviso).
create or replace function public.criakut_mensagem_responder(_proposta uuid, _texto text, _responde_a uuid, _anexo_url text default null, _anexo_nome text default null)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare _r jsonb;
begin
  perform set_config('criakut.responde_a', coalesce(_responde_a::text, ''), true);
  _r := public.criakut_mensagem(_proposta, _texto, _anexo_url, _anexo_nome, false);
  perform set_config('criakut.responde_a', '', true);
  return _r;
end $function$;

-- REAGIR: mesma reação de novo tira; outra troca. Uma por pessoa por mensagem.
create or replace function public.criakut_reagir(_mensagem uuid, _emoji text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare
  _eu uuid := public.criakut_porta('reagir', 60); _m criakut_mensagens; _p criakut_propostas;
  _novo text := nullif(trim(coalesce(_emoji, '')), ''); _atual text;
begin
  select * into _m from criakut_mensagens where id = _mensagem;
  if not found then raise exception 'Conversa não encontrada.'; end if;
  _p := public.criakut_chat_trava(_eu, _m.proposta_id);
  if _m.sistema or _m.apagado_em is not null then raise exception 'Não dá pra reagir a essa mensagem.'; end if;
  if _novo is not null and not (_novo = any (public.criakut_reacoes_aceitas())) then raise exception 'Reação inválida.'; end if;
  select r.emoji into _atual from criakut_reacoes r where r.mensagem_id = _mensagem and r.user_id = _eu;
  if _novo is not distinct from _atual then _novo := null; end if;
  if _novo is null and _atual is null then return jsonb_build_object('emoji', null); end if;
  insert into criakut_reacoes (mensagem_id, user_id, proposta_id, emoji) values (_mensagem, _eu, _p.id, _novo)
  on conflict (mensagem_id, user_id) do update set emoji = excluded.emoji, atualizado_em = now();
  return jsonb_build_object('emoji', _novo);
end $function$;

-- EDITAR: só a própria, dentro do prazo, nunca entrega nem mensagem de sistema.
-- O texto antigo vai pro histórico; o filtro de palavras roda no gatilho.
create or replace function public.criakut_mensagem_editar(_mensagem uuid, _texto text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare
  _eu uuid := public.criakut_porta('editar', 20); _m criakut_mensagens; _p criakut_propostas;
  _t text := left(trim(coalesce(_texto, '')), 2000); _contato boolean;
begin
  select * into _m from criakut_mensagens where id = _mensagem;
  if not found then raise exception 'Conversa não encontrada.'; end if;
  _p := public.criakut_chat_trava(_eu, _m.proposta_id);
  if _m.autor_id is distinct from _eu or _m.sistema then raise exception 'Só dá pra editar a sua mensagem.'; end if;
  if _m.apagado_em is not null then raise exception 'Essa mensagem foi apagada.'; end if;
  -- Revisão de segurança, 29/12/2026: mensagem ocultada pela criakut_admin_moderar
  -- não volta por edição (senão o autor desfazia a moderação dentro do prazo).
  if _m.texto = 'Mensagem removida pela moderação.' then raise exception 'Essa mensagem foi removida pela moderação.'; end if;
  if _m.eh_entrega then raise exception 'Entrega registrada não pode ser editada.'; end if;
  if _m.criado_em < now() - make_interval(mins => public.criakut_chat_minutos_editar()) then
    raise exception 'O tempo pra editar essa mensagem já passou.';
  end if;
  if _t = '' and _m.anexo_url is null then raise exception 'Mensagem vazia.'; end if;
  if nullif(_t, '') is not distinct from _m.texto then return jsonb_build_object('aviso_contato', false, 'mudou', false); end if;
  _contato := _p.status = 'aberta' and public.criakut_tem_contato(_t);
  insert into criakut_mensagens_historico (mensagem_id, proposta_id, autor_id, acao, texto, anexo_url, anexo_nome)
  values (_m.id, _m.proposta_id, _m.autor_id, 'editada', _m.texto, _m.anexo_url, _m.anexo_nome);
  update criakut_mensagens set texto = nullif(_t, ''), editado_em = now(), tem_contato = tem_contato or _contato where id = _m.id;
  return jsonb_build_object('aviso_contato', _contato, 'mudou', true);
end $function$;

-- APAGAR: lógico. Some texto e anexo da conversa (fica "mensagem apagada") e o
-- original vai pro histórico. Entrega não apaga: ela é o que libera concluir.
create or replace function public.criakut_mensagem_apagar(_mensagem uuid)
returns void language plpgsql security definer set search_path = public as $function$
declare _eu uuid := public.criakut_porta('apagar', 20); _m criakut_mensagens; _p criakut_propostas;
begin
  select * into _m from criakut_mensagens where id = _mensagem;
  if not found then raise exception 'Conversa não encontrada.'; end if;
  _p := public.criakut_chat_trava(_eu, _m.proposta_id);
  if _m.autor_id is distinct from _eu or _m.sistema then raise exception 'Só dá pra apagar a sua mensagem.'; end if;
  if _m.apagado_em is not null then return; end if;
  if _m.eh_entrega then raise exception 'Entrega registrada não pode ser apagada.'; end if;
  if _m.criado_em < now() - make_interval(mins => public.criakut_chat_minutos_editar()) then
    raise exception 'O tempo pra apagar essa mensagem já passou.';
  end if;
  insert into criakut_mensagens_historico (mensagem_id, proposta_id, autor_id, acao, texto, anexo_url, anexo_nome)
  values (_m.id, _m.proposta_id, _m.autor_id, 'apagada', _m.texto, _m.anexo_url, _m.anexo_nome);
  update criakut_mensagens set texto = null, anexo_url = null, anexo_nome = null, tem_contato = false, apagado_em = now() where id = _m.id;
end $function$;

-- LIDA: marca que eu li até agora. Só grava quando há mensagem nova da outra
-- pessoa, pra não disparar evento à toa. Com bloqueio, não marca (o "lido" não
-- vaza pra quem bloqueou nem pra quem foi bloqueado).
create or replace function public.criakut_conversa_lida(_proposta uuid)
returns void language plpgsql security definer set search_path = public as $function$
declare _eu uuid := auth.uid(); _p criakut_propostas;
begin
  select * into _p from criakut_propostas where id = _proposta;
  if not found or _eu is null or _eu not in (_p.contratante_id, _p.contratado_id) then return; end if;
  if public.criakut_bloqueio_entre(_p.contratante_id, _p.contratado_id) then return; end if;
  insert into criakut_leituras (proposta_id, user_id, lido_ate) values (_proposta, _eu, now())
  on conflict (proposta_id, user_id) do update set lido_ate = excluded.lido_ate
  where exists (select 1 from criakut_mensagens m
                where m.proposta_id = _proposta and m.autor_id is distinct from _eu and m.criado_em > criakut_leituras.lido_ate);
end $function$;

-- ── 6) LEITURAS ────────────────────────────────────────────────────────────
-- CONVERSA: a definição que está no ar (migration 46) com três mudanças:
-- só as 50 últimas mensagens, cada uma com resposta, reações, editado e
-- apagado, e o bloco "chat" (a tela usa a presença dele pra ligar o que é novo).
create or replace function public.criakut_conversa(_proposta uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
declare _eu uuid := auth.uid(); _p criakut_propostas; _o criakut_perfis; _outro uuid;
begin
  select * into _p from criakut_propostas where id = _proposta;
  if not found or _eu is null or _eu not in (_p.contratante_id, _p.contratado_id) then return null; end if;
  _outro := case when _eu = _p.contratante_id then _p.contratado_id else _p.contratante_id end;
  select * into _o from criakut_perfis where user_id = _outro;
  return jsonb_build_object(
    'proposta', to_jsonb(_p) - 'contratante_id' - 'contratado_id' - 'ultima_acao_por',
    'papel', case when _eu = _p.contratante_id then 'contratante' else 'contratado' end,
    -- user_id da outra pessoa: o menu da conversa precisa dele pra "Denunciar página" (a busca já mostra esse id).
    'outro', jsonb_build_object('nome', coalesce(_o.nome, 'Página apagada'), 'slug', _o.slug, 'foto_url', _o.foto_url, 'funcao', _o.funcao, 'user_id', _o.user_id),
    'minha_vez', _p.status = 'aberta' and _p.ultima_acao_por <> _eu,
    'tem_entrega', public.criakut_tem_entrega(_p),
    'ja_avaliei', exists (select 1 from criakut_avaliacoes a where a.proposta_id = _p.id and a.autor_id = _eu),
    'mensagens', coalesce((select jsonb_agg(public.criakut_msg_json(m, _eu) order by m.criado_em, m.id)
                  from criakut_mensagens m
                  where m.id in (select u.id from criakut_mensagens u where u.proposta_id = _p.id order by u.criado_em desc, u.id desc limit 50)), '[]'::jsonb),
    'chat', jsonb_build_object(
      'versao', 2,
      'tem_mais', (select count(*) > 50 from criakut_mensagens u where u.proposta_id = _p.id),
      'outro_leu_ate', (select l.lido_ate from criakut_leituras l where l.proposta_id = _p.id and l.user_id = _outro),
      'eu_li_ate', (select l.lido_ate from criakut_leituras l where l.proposta_id = _p.id and l.user_id = _eu),
      'minutos_editar', public.criakut_chat_minutos_editar(),
      'reacoes', to_jsonb(public.criakut_reacoes_aceitas()),
      'bloqueada', public.criakut_bloqueio_entre(_p.contratante_id, _p.contratado_id)));
end $function$;

-- MENSAGENS DE ANTES: a página anterior à mensagem mais antiga que a tela tem.
create or replace function public.criakut_conversa_antigas(_proposta uuid, _antes timestamptz, _antes_id uuid, _limite integer default 50)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare _eu uuid := auth.uid(); _p criakut_propostas; _n integer := least(greatest(coalesce(_limite, 50), 1), 100); _r jsonb; _total integer;
begin
  select * into _p from criakut_propostas where id = _proposta;
  if not found or _eu is null or _eu not in (_p.contratante_id, _p.contratado_id) then return null; end if;
  if _antes is null or _antes_id is null then return jsonb_build_object('mensagens', '[]'::jsonb, 'tem_mais', false); end if;
  select count(*) into _total from criakut_mensagens u where u.proposta_id = _p.id and (u.criado_em, u.id) < (_antes, _antes_id);
  select coalesce(jsonb_agg(public.criakut_msg_json(m, _eu) order by m.criado_em, m.id), '[]'::jsonb) into _r
  from criakut_mensagens m
  where m.id in (select u.id from criakut_mensagens u
                 where u.proposta_id = _p.id and (u.criado_em, u.id) < (_antes, _antes_id)
                 order by u.criado_em desc, u.id desc limit _n);
  return jsonb_build_object('mensagens', _r, 'tem_mais', _total > _n);
end $function$;

-- LISTA DE PROPOSTAS: ganha nao_lidas. Mudar o retorno exige drop + create
-- (erro 42P13). A tela antiga ignora a coluna a mais. Prévia de mensagem
-- apagada vira "Mensagem apagada".
drop function if exists public.criakut_minhas_propostas();
create function public.criakut_minhas_propostas()
returns table(id uuid, papel text, outro_nome text, outro_slug text, outro_foto text, titulo text, valor_centavos integer, unidade text, prazo date, status text, minha_vez boolean, ponte text, atualizado_em timestamp with time zone, ultima_msg text, parada boolean, ja_avaliei boolean, nao_lidas integer)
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
         (select case when m.apagado_em is not null then 'Mensagem apagada' else coalesce(m.texto, m.anexo_nome) end
            from criakut_mensagens m where m.proposta_id = p.id order by m.criado_em desc, m.id desc limit 1),
         (p.status = 'fechada' and p.fechado_em < now() - interval '15 days' and not public.criakut_tem_entrega(p)),
         exists (select 1 from criakut_avaliacoes a where a.proposta_id = p.id and a.autor_id = auth.uid()),
         (select count(*)::integer from criakut_mensagens m
           where m.proposta_id = p.id and m.autor_id is not null and m.autor_id <> auth.uid() and m.apagado_em is null
             and m.criado_em > coalesce((select l.lido_ate from criakut_leituras l where l.proposta_id = p.id and l.user_id = auth.uid()), '-infinity'::timestamptz))
  from criakut_propostas p
  left join criakut_perfis o on o.user_id = case when p.contratante_id = auth.uid() then p.contratado_id else p.contratante_id end
  where auth.uid() in (p.contratante_id, p.contratado_id)
  order by p.atualizado_em desc
  limit 200;
$function$;

-- ── 7) PERMISSÕES DAS FUNÇÕES ──────────────────────────────────────────────
do $g$ declare f text; begin
  -- Internas: ninguém chama pelo app.
  foreach f in array array[
    'criakut_msg_json(public.criakut_mensagens, uuid)', 'criakut_chat_trava(uuid, uuid)', 'criakut_mensagens_antes()',
    'criakut_tem_contato(text)', 'criakut_reacoes_aceitas()', 'criakut_chat_minutos_editar()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'criakut_mensagem_responder(uuid, text, uuid, text, text)', 'criakut_reagir(uuid, text)',
    'criakut_mensagem_editar(uuid, text)', 'criakut_mensagem_apagar(uuid)', 'criakut_conversa_lida(uuid)',
    'criakut_conversa(uuid)', 'criakut_conversa_antigas(uuid, timestamptz, uuid, integer)',
    'criakut_minhas_propostas()', 'criakut_chat_participa(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $g$;

-- ── 8) TEMPO REAL ──────────────────────────────────────────────────────────
-- Mensagens, reações e leituras entram na publicação. Quem recebe o quê é a
-- RLS de leitura de cada tabela (só quem está na proposta).
do $pub$ declare t text; begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'Publicação supabase_realtime não existe: tempo real do chat fica desligado.';
    return;
  end if;
  foreach t in array array['criakut_mensagens', 'criakut_reacoes', 'criakut_leituras'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $pub$;

-- "Digitando": broadcast em canal PRIVADO (criakut-chat:<proposta>). Sem estas
-- policies o canal privado não conecta e a tela só fica sem o "digitando".
-- Dentro de um bloco com exceção: se o projeto não tiver o esquema realtime
-- (ambiente local antigo), a migration segue.
do $rt$ begin
  if to_regclass('realtime.messages') is null then
    raise notice 'realtime.messages não existe: o "digitando" fica desligado.';
    return;
  end if;
  execute 'drop policy if exists criakut_chat_digitando_ler on realtime.messages';
  execute 'create policy criakut_chat_digitando_ler on realtime.messages for select to authenticated
             using (realtime.messages.extension = ''broadcast'' and public.criakut_chat_participa((select realtime.topic())))';
  execute 'drop policy if exists criakut_chat_digitando_mandar on realtime.messages';
  execute 'create policy criakut_chat_digitando_mandar on realtime.messages for insert to authenticated
             with check (realtime.messages.extension = ''broadcast'' and public.criakut_chat_participa((select realtime.topic())))';
exception when insufficient_privilege or undefined_function or undefined_table then
  raise notice 'Não consegui criar as policies do "digitando" (%). O resto do chat funciona.', sqlerrm;
end $rt$;
