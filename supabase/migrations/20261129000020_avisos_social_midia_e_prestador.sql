-- AVISOS ENTRE SOCIAL MÍDIA, PRESTADOR E CLIENTE (Walter, 29/11/2026)
-- Plano "Cria completo nos três papéis", fase 1, parte "avisos que não chegam".
-- Levantamento de 27/11 conferido no banco em 29/11 antes de mexer.
--
-- O que muda:
--   1. Comentário e alfinete do cliente pelo link de aprovação avisam a social
--      mídia (o portal grava 'cliente_externo'; o gatilho só aceitava 'cliente').
--   2. Social mídia aprovou a entrega: o prestador recebe "Sua entrega foi aprovada".
--   3. Cliente aprovou ou pediu ajuste numa peça delegada: o prestador também sabe.
--   4. Prestador começou a peça ou devolveu pra Novo: a social mídia sabe.
--   5. Prazo novo pro mesmo prestador, urgência marcada e delegação removida
--      (ou passada pra outra pessoa): o prestador sabe.
--   6. Filmmaker escalado numa gravação (agenda_captures.parceiro_id): ele sabe.
--   9. Cliente aprovou só algumas etapas do post, ou itens do cronograma: a social
--      mídia sabe.
--
-- Regras de todos:
--   * link abre o item exato (link_da_peca), não a lista;
--   * aviso repetido do mesmo assunto, ainda não lido, é atualizado em vez de
--     duplicado (aviso_unico). Atualizar não dispara push de novo: o push sai
--     no insert (notify_push_on_insert), que já respeita notification_prefs;
--   * nada aqui mexe na RLS de posts.
--
-- Idempotente: create or replace / if not exists em tudo.

-- ── Helper: um aviso por assunto ───────────────────────────────────────────
create or replace function public.aviso_unico(
  _user uuid, _type text, _title text, _desc text, _link text,
  _janela interval default interval '30 minutes')
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare _id uuid;
begin
  if _user is null then return; end if;
  select n.id into _id
    from public.notifications n
   where n.user_id = _user and n.type = _type
     and coalesce(n.link, '') = coalesce(_link, '')
     and coalesce(n.read, false) = false
     and n.created_at > now() - _janela
   order by n.created_at desc
   limit 1;
  if _id is not null then
    update public.notifications
       set title = _title, description = _desc, created_at = now()
     where id = _id;
  else
    insert into public.notifications (user_id, type, title, description, link)
    values (_user, _type, _title, _desc, _link);
  end if;
end $$;
revoke all on function public.aviso_unico(uuid, text, text, text, text, interval) from public, anon, authenticated;

-- ── Categorias dos tipos novos (preferências de push) ──────────────────────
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
    when 'demanda_prazo_amanha' then 'lembretes'
    when 'demanda_atrasada' then 'lembretes'
    when 'demanda_nova' then 'clientes'
    when 'demanda_ajuste' then 'clientes'
    when 'demanda_entregue' then 'clientes'
    -- 29/11/2026: avisos novos entre social mídia e prestador
    when 'demanda_aprovada' then 'clientes'
    when 'demanda_cliente' then 'clientes'
    when 'demanda_status' then 'clientes'
    when 'demanda_urgente' then 'clientes'
    when 'demanda_removida' then 'clientes'
    when 'gravacao_escalado' then 'clientes'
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

-- ── ACOMPANHAMENTO DA PEÇA DELEGADA (fase 3, tempo real) ───────────────────
-- Uma linha por post delegado. Serve pra três coisas:
--   * "visto pelo prestador" (visto_em), que a social mídia vê no card;
--   * "cliente aprovou/pediu ajuste" (cliente_decisao), que o prestador vê;
--   * sinal de tempo real: os gatilhos tocam mexido_em a cada mudança da peça
--     e o app escuta esta tabela pelo Realtime. A RLS de posts não deixa o
--     prestador ler o post direto, então ele não pode escutar posts.
-- Só ids e datas: nenhum conteúdo do post passa por aqui.
create table if not exists public.demanda_acompanhamento (
  post_id uuid primary key references public.posts(id) on delete cascade,
  parceiro_id uuid,
  agencia_id uuid not null,
  visto_em timestamptz,
  cliente_decisao text,
  cliente_decisao_em timestamptz,
  mexido_em timestamptz not null default now()
);
create index if not exists demanda_acompanhamento_parceiro_idx on public.demanda_acompanhamento (parceiro_id);
create index if not exists demanda_acompanhamento_agencia_idx on public.demanda_acompanhamento (agencia_id);

alter table public.demanda_acompanhamento enable row level security;
-- Prestador: só com vínculo ativo e só a peça que é dele (parceiro_tem_o_card
-- confere manager_members ativo). Agência: quem age pela conta dona.
drop policy if exists "acompanhamento: quem participa le" on public.demanda_acompanhamento;
create policy "acompanhamento: quem participa le" on public.demanda_acompanhamento
  for select to authenticated
  using (
    (parceiro_id = auth.uid() and public.parceiro_tem_o_card(post_id))
    or public.acts_for(agencia_id)
  );
-- Sem policy de escrita: só gatilhos e RPCs security definer escrevem.
revoke insert, update, delete on public.demanda_acompanhamento from anon, authenticated;
grant select on public.demanda_acompanhamento to authenticated;

-- Realtime: esta tabela e o sino (notifications já tem RLS user_id = auth.uid()).
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'publicacao supabase_realtime nao existe; realtime fica de fora';
    return;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'demanda_acompanhamento') then
    execute 'alter publication supabase_realtime add table public.demanda_acompanhamento';
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end $$;

-- Toca a linha da peça: cria se não existir, troca o prestador se mudou.
-- Visto volta a vazio quando a peça muda de mão ou volta com ajuste.
create or replace function public.tocar_acompanhamento(
  _post_id uuid, _parceiro uuid, _agencia uuid, _zerar_visto boolean default false)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if _post_id is null or _agencia is null then return; end if;
  insert into public.demanda_acompanhamento as d (post_id, parceiro_id, agencia_id, mexido_em)
  values (_post_id, _parceiro, _agencia, now())
  on conflict (post_id) do update
     set parceiro_id = excluded.parceiro_id,
         agencia_id = excluded.agencia_id,
         mexido_em = now(),
         visto_em = case when _zerar_visto or d.parceiro_id is distinct from excluded.parceiro_id
                         then null else d.visto_em end,
         cliente_decisao = case when d.parceiro_id is distinct from excluded.parceiro_id
                                then null else d.cliente_decisao end,
         cliente_decisao_em = case when d.parceiro_id is distinct from excluded.parceiro_id
                                   then null else d.cliente_decisao_em end;
end $$;
revoke all on function public.tocar_acompanhamento(uuid, uuid, uuid, boolean) from public, anon, authenticated;

-- O prestador abriu a peça. Só a primeira abertura da rodada conta.
create or replace function public.parceiro_marcar_visto(_post_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare _p record;
begin
  if not public.parceiro_tem_o_card(_post_id) then return; end if;
  select p.id, p.assignee_id, coalesce(p.agencia_id, p.user_id) as ag
    into _p from public.posts p where p.id = _post_id;
  insert into public.demanda_acompanhamento as d (post_id, parceiro_id, agencia_id, visto_em, mexido_em)
  values (_p.id, _p.assignee_id, _p.ag, now(), now())
  on conflict (post_id) do update
     set visto_em = coalesce(d.visto_em, now()),
         mexido_em = case when d.visto_em is null then now() else d.mexido_em end
   where d.parceiro_id = auth.uid() or d.parceiro_id is null;
end $$;
revoke all on function public.parceiro_marcar_visto(uuid) from public, anon;
grant execute on function public.parceiro_marcar_visto(uuid) to authenticated;

-- Recado novo no canal do prestador também é sinal de tempo real (o chat do card).
create or replace function public.acompanhamento_por_recado()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if coalesce(new.canal, 'cliente') = 'parceiro' or new.ancora_x is not null then
    update public.demanda_acompanhamento set mexido_em = now() where post_id = new.post_id;
  end if;
  return new;
exception when others then
  return new; -- o sinal nunca pode impedir o recado de entrar
end $$;
drop trigger if exists trg_acompanhamento_recado on public.post_approval_comments;
create trigger trg_acompanhamento_recado after insert on public.post_approval_comments
  for each row execute function public.acompanhamento_por_recado();

-- Peças que já estão com prestador ganham a linha de partida.
insert into public.demanda_acompanhamento (post_id, parceiro_id, agencia_id, mexido_em)
select p.id, p.assignee_id, coalesce(p.agencia_id, p.user_id), now()
  from public.posts p
 where p.assignee_id is not null and p.deleted_at is null
on conflict (post_id) do nothing;

-- ── 1. COMENTÁRIO E ALFINETE DO CLIENTE ────────────────────────────────────
-- Mesma correção que 20261019000015 fez no aviso de ajuste: aceita os papéis
-- que o portal grava. O pedido de ajuste já vira o aviso "Cliente pediu
-- ajuste" (notify_post_approval) com o texto junto; o RPC do ajuste marca a
-- transação pra este gatilho não mandar um segundo aviso do mesmo pedido.
create or replace function public.notify_client_comment()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare _p record; _dono uuid;
begin
  if new.author_role not in ('cliente', 'cliente_externo', 'cliente_externo_aprovacao') then return new; end if;
  if coalesce(current_setting('cria.ajuste_do_cliente', true), '') = new.post_id::text then return new; end if;
  select p.user_id, p.agencia_id, p.title, p.external_client_id into _p from public.posts p where p.id = new.post_id;
  if _p.user_id is null then return new; end if;
  -- O criador comentando no próprio post (conta do cliente) avisa a agência
  -- que delegou, nunca ele mesmo.
  _dono := case when new.author_id is not null and new.author_id = _p.user_id then _p.agencia_id else _p.user_id end;
  if _dono is null then return new; end if;
  if exists (select 1 from public.notifications n where n.user_id = _dono and n.type = 'cria_post'
    and n.created_at > now() - interval '60 seconds' and n.title like '%' || coalesce(_p.title, '') || '%') then return new; end if;
  perform public.aviso_unico(_dono, 'comentario_cliente',
    case when new.ancora_x is not null then '📍 Cliente marcou um ponto: ' else 'Cliente comentou: ' end || coalesce(_p.title, 'post'),
    '"' || left(regexp_replace(new.content, '^\[[^\]]+\]\s*', ''), 180) || '"',
    public.link_da_peca(new.post_id, _p.external_client_id, false),
    interval '10 minutes');
  return new;
end; $function$;

-- Os dois pedidos de ajuste do portal: mesma lógica de antes, mais a marca da
-- transação lida acima.
create or replace function public.request_adjustment_by_token(_token text, _post_id uuid, _comment text, _midia_indice integer default null::integer, _ancora_x numeric default null::numeric, _ancora_y numeric default null::numeric, _ancora_seg numeric default null::numeric)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_manager uuid; v_client uuid;
begin
  if not public.token_allows_post(_token, _post_id) then raise exception 'fora do periodo'; end if;
  if coalesce(trim(_comment),'') = '' then raise exception 'comment_required'; end if;
  select t.manager_id, t.external_client_id into v_manager, v_client
  from public.approval_tokens t
  where t.token = _token and t.active = true
    and (t.expires_at is null or t.expires_at > now())
    and public.has_module('aprovapost_externo', t.manager_id);
  if v_manager is null then raise exception 'invalid_token'; end if;
  if not exists (select 1 from public.posts p
                  where p.id = _post_id and p.external_client_id = v_client and p.user_id = v_manager)
  then raise exception 'post_not_found'; end if;
  perform set_config('cria.ajuste_do_cliente', _post_id::text, true);
  insert into public.post_approval_comments(
    post_id, author_id, author_role, content, midia_indice, ancora_x, ancora_y, ancora_seg)
  values (
    _post_id, null, 'cliente_externo', left(_comment, 2000),
    _midia_indice,
    case when _ancora_x is null then null else least(1, greatest(0, _ancora_x)) end,
    case when _ancora_y is null then null else least(1, greatest(0, _ancora_y)) end,
    case when _ancora_seg is null then null else greatest(0, _ancora_seg) end);
  update public.posts
     set approval_status = 'ajuste_solicitado', approval_updated_at = now()
   where id = _post_id and external_client_id = v_client and user_id = v_manager;
end; $function$;

create or replace function public.request_stage_adjustment_by_token(_token text, _post_id uuid, _stage text, _comment text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_manager uuid; v_client uuid; v_stages jsonb; v_label text;
begin
  if not public.token_allows_post(_token, _post_id) then raise exception 'fora do periodo'; end if;
  if _stage not in ('tema','conteudo','midia','legenda') then raise exception 'invalid_stage'; end if;
  if coalesce(trim(_comment),'') = '' then raise exception 'comment_required'; end if;
  select t.manager_id, t.external_client_id into v_manager, v_client
  from public.approval_tokens t
  where t.token = _token and t.active = true
    and (t.expires_at is null or t.expires_at > now())
    and public.has_module('aprovapost_externo', t.manager_id);
  if v_manager is null then raise exception 'invalid_token'; end if;
  select jsonb_set(coalesce(approval_stages,'{}'::jsonb), array[_stage], '"ajuste_solicitado"'::jsonb)
    into v_stages
  from public.posts where id = _post_id and external_client_id = v_client and user_id = v_manager;
  if v_stages is null then raise exception 'post_not_found'; end if;
  v_label := case _stage when 'tema' then 'Tema' when 'conteudo' then 'Conteúdo' when 'midia' then 'Mídia' else 'Legenda' end;
  perform set_config('cria.ajuste_do_cliente', _post_id::text, true);
  insert into public.post_approval_comments(post_id, author_id, author_role, content)
  values (_post_id, null, 'cliente_externo', '['||v_label||'] '||left(_comment, 2000));
  update public.posts set approval_stages = v_stages, approval_status = 'ajuste_solicitado', approval_updated_at = now()
   where id = _post_id and external_client_id = v_client and user_id = v_manager;
end; $function$;

-- ── 9a. APROVAÇÃO DO CLIENTE (portal) E APROVAÇÃO POR ETAPA ────────────────
-- Muda em relação ao que estava no banco:
--   * link abre a peça (link_da_peca), não a lista do Cria Post;
--   * só o cliente de verdade (portal anônimo) vira "Cliente aprovou". Antes,
--     alguém da equipe aprovando "direto" disparava "Cliente aprovou" pra dona;
--   * aprovação de parte das etapas (status continua pendente) também avisa.
create or replace function public.notify_post_approval()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare _comentario text; _ator uuid := auth.uid(); _membro record;
  _etapa text; _aprovadas text[] := '{}'; _faltam text[] := '{}';
  _rotulo jsonb := '{"tema":"Tema","conteudo":"Conteúdo","midia":"Mídia","legenda":"Legenda"}'::jsonb;
begin
  if new.external_client_id is not null then
    if new.approval_status is distinct from old.approval_status
       and new.approval_status in ('aprovado', 'ajuste_solicitado')
       and (_ator is null or not public.acts_for(new.user_id)) then
      select c.content into _comentario from public.post_approval_comments c
      where c.post_id = new.id and c.author_role like 'cliente_externo%'
        and coalesce(c.canal, 'cliente') = 'cliente'
        and c.created_at > now() - interval '10 minutes'
      order by c.created_at desc limit 1;
      insert into public.notifications (user_id, type, title, description, link)
      values (new.user_id, 'cria_post',
        case new.approval_status when 'aprovado' then 'Cliente aprovou: ' || coalesce(new.title, 'post')
          else 'Cliente pediu ajuste: ' || coalesce(new.title, 'post') end,
        case when new.approval_status = 'ajuste_solicitado' and _comentario is not null then '"' || left(_comentario, 180) || '"'
          when new.approval_status = 'aprovado' then 'Pode seguir pra produção final.'
          else 'Abra o post pra ver o pedido.' end,
        public.link_da_peca(new.id, new.external_client_id, false));
    elsif _ator is null
       and new.approval_status = 'pendente' and old.approval_status = 'pendente'
       and new.approval_stages is distinct from old.approval_stages
       and new.approval_stages is not null then
      -- Aprovação parcial por etapa: diz o que já foi e o que falta.
      foreach _etapa in array array['tema','conteudo','midia','legenda'] loop
        if new.approval_stages ->> _etapa = 'aprovado' then _aprovadas := _aprovadas || (_rotulo ->> _etapa);
        else _faltam := _faltam || (_rotulo ->> _etapa); end if;
      end loop;
      if array_length(_aprovadas, 1) > 0 then
        perform public.aviso_unico(new.user_id, 'cria_post',
          'Cliente aprovou parte: ' || coalesce(new.title, 'post'),
          array_to_string(_aprovadas, ', ') || ' ok.'
            || case when array_length(_faltam, 1) > 0 then ' Falta: ' || array_to_string(_faltam, ', ') || '.' else '' end,
          public.link_da_peca(new.id, new.external_client_id, false),
          interval '2 hours');
      end if;
    end if;
    return new;
  end if;

  if new.status = 'editando' and old.status is distinct from 'editando'
     and _ator is not null and _ator <> new.user_id then
    insert into public.notifications (user_id, type, title, description, link)
    values (new.user_id, 'aprovacao_pendente', 'Post pronto pra sua aprovação',
            coalesce(new.title, 'Post') || '. Dê o ok ou peça ajuste.', '/app/aprovacao');
  end if;

  if new.approval_status is distinct from old.approval_status
     and new.approval_status in ('aprovado', 'ajuste_solicitado')
     and _ator is not null and _ator = new.user_id then
    select c.content into _comentario from public.post_approval_comments c
    where c.post_id = new.id and c.author_id = new.user_id order by c.created_at desc limit 1;
    for _membro in
      select m.member_id from public.account_members m
      where m.owner_id = new.user_id and m.status = 'active' and m.member_id is not null
    loop
      insert into public.notifications (user_id, type, title, description, link)
      values (_membro.member_id, 'cria_post',
        case new.approval_status when 'aprovado' then 'Criador aprovou: ' || coalesce(new.title, 'post')
          else 'Criador pediu ajuste: ' || coalesce(new.title, 'post') end,
        case when new.approval_status = 'ajuste_solicitado' and _comentario is not null then '"' || left(_comentario, 180) || '"'
          when new.approval_status = 'aprovado' then 'Pode agendar e publicar.'
          else 'Abra o post pra ver o pedido.' end,
        '/socialmidia/aprovacoes');
    end loop;
  end if;
  return new;
end; $function$;

-- ── 2 a 5. FLUXO DA PEÇA DELEGADA ──────────────────────────────────────────
-- Tudo que já existia segue igual (nova demanda, ajuste, prazo confirmado,
-- entregue, prazo sugerido). Entram os blocos marcados "29/11".
create or replace function public.notify_parceiro_fluxo()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _agencia text; _parceiro text; _titulo text; _prazo text; _motivo text;
  _ator uuid := auth.uid();
  _ag uuid := coalesce(new.agencia_id, old.agencia_id, new.user_id);
  _cliente_decidiu boolean;
  _social boolean;
begin
  if new.assignee_id is null and old.assignee_id is null then return new; end if;
  _titulo := coalesce(new.title, 'post');
  _prazo := case when new.prazo_producao is not null then to_char(new.prazo_producao, 'DD/MM') else null end;
  -- Quem mexeu é a social mídia (logada, não é o prestador nem o dono da
  -- conta do cliente). Portal do cliente e robôs chegam sem auth.uid().
  _social := _ator is not null
             and _ator is distinct from coalesce(new.assignee_id, old.assignee_id)
             and not (new.agencia_id is not null and _ator = new.user_id);
  -- Quem decidiu foi o cliente: portal anônimo (posts do cliente externo) ou
  -- o dono da conta do cliente (posts na conta dele, delegados pela agência).
  _cliente_decidiu := (_ator is null and new.external_client_id is not null)
                      or (new.agencia_id is not null and _ator = new.user_id);

  -- 29/11: sinal de tempo real e "visto" (zera quando muda de mão ou volta com ajuste).
  -- Só o que aparece no card conta: salvar texto do post não acorda a fila.
  if (new.assignee_id, new.producao_status, new.prazo_producao, new.prazo_status, new.prazo_sugerido,
      new.approval_status, new.urgente, new.producao_impedimento, new.deleted_at, new.title,
      new.scheduled_date, new.revisoes, new.cache_parceiro, new.drive_folder_url, new.revisao_assumida_em)
     is distinct from
     (old.assignee_id, old.producao_status, old.prazo_producao, old.prazo_status, old.prazo_sugerido,
      old.approval_status, old.urgente, old.producao_impedimento, old.deleted_at, old.title,
      old.scheduled_date, old.revisoes, old.cache_parceiro, old.drive_folder_url, old.revisao_assumida_em) then
    perform public.tocar_acompanhamento(new.id, new.assignee_id, _ag,
      new.producao_status = 'ajuste' and old.producao_status is distinct from 'ajuste');
  end if;

  if new.assignee_id is not null and new.assignee_id is distinct from old.assignee_id then
    select coalesce(nullif(pr.name, ''), 'Uma agência') into _agencia
    from public.profiles pr where pr.id = _ag;
    insert into public.notifications (user_id, type, title, description, link)
    values (new.assignee_id, 'demanda_nova',
            case when coalesce(new.urgente, false) then '🔴 Urgente: ' else '🎬 Nova demanda: ' end || _titulo,
            _agencia || (case when _prazo is not null then ' pediu pra ' || _prazo else ' ainda vai combinar o prazo' end)
              || (case when new.cache_parceiro is not null then ' · R$ ' || replace(to_char(new.cache_parceiro, 'FM999999990.00'), '.', ',') else '' end) || '.',
            public.link_da_peca(new.id, new.external_client_id, true));
  end if;

  -- 29/11: a peça saiu da mão de quem estava (removida ou passada pra outro).
  if old.assignee_id is not null and new.assignee_id is distinct from old.assignee_id
     and _ator is distinct from old.assignee_id then
    insert into public.notifications (user_id, type, title, description, link)
    values (old.assignee_id, 'demanda_removida', '🚫 Saiu da sua fila: ' || _titulo,
            case when new.assignee_id is null then 'A agência tirou essa peça de você. Nada a fazer nela.'
                 else 'A agência passou essa peça pra outra pessoa. Nada a fazer nela.' end,
            '/socialmidia/demandas');
  end if;

  if new.producao_status = 'ajuste' and old.producao_status is distinct from 'ajuste' and new.assignee_id is not null then
    select c.content into _motivo from public.post_approval_comments c
    where c.post_id = new.id and c.author_role = 'social_media' and c.canal = 'parceiro' order by c.created_at desc limit 1;
    insert into public.notifications (user_id, type, title, description, link)
    values (new.assignee_id, 'demanda_ajuste', '🔁 Ajuste pedido: ' || _titulo,
            coalesce('"' || left(regexp_replace(_motivo, '^Ajuste:\s*', ''), 180) || '"', 'Abra o card pra ver o que mudar.'),
            public.link_da_peca(new.id, new.external_client_id, true));
  end if;

  if new.prazo_status = 'aceito' and old.prazo_status is distinct from 'aceito'
     and new.assignee_id is not null and (_ator is null or _ator <> new.assignee_id) then
    insert into public.notifications (user_id, type, title, description, link)
    values (new.assignee_id, 'demanda_prazo', '📅 Prazo confirmado: ' || _titulo,
            coalesce('Entrega combinada pra ' || _prazo || '.', 'Prazo fechado.'),
            public.link_da_peca(new.id, new.external_client_id, true));
  -- 29/11: prazo novo pro MESMO prestador (a troca de prestador já vira "Nova demanda").
  elsif new.assignee_id is not null and new.assignee_id = old.assignee_id
     and new.prazo_producao is distinct from old.prazo_producao
     and (_ator is null or _ator <> new.assignee_id) then
    perform public.aviso_unico(new.assignee_id, 'demanda_prazo', '📅 Prazo novo: ' || _titulo,
      case when _prazo is not null then 'Agora é pra ' || _prazo || '. Confirme ou sugira outra data.'
           else 'O prazo saiu. Fica a combinar com a agência.' end,
      public.link_da_peca(new.id, new.external_client_id, true), interval '10 minutes');
  end if;

  -- 29/11: urgência marcada. Logo depois de delegar (o app grava a urgência
  -- num segundo passo), só ajusta o título da "Nova demanda" que acabou de sair.
  if coalesce(new.urgente, false) and not coalesce(old.urgente, false)
     and new.assignee_id is not null and new.assignee_id = old.assignee_id
     and (_ator is null or _ator <> new.assignee_id)
     and coalesce(new.producao_status, 'aguardando') <> 'entregue' then
    update public.notifications n
       set title = '🔴 Urgente: ' || _titulo
     where n.user_id = new.assignee_id and n.type = 'demanda_nova'
       and n.link = public.link_da_peca(new.id, new.external_client_id, true)
       and n.created_at > now() - interval '5 minutes';
    if not found then
      insert into public.notifications (user_id, type, title, description, link)
      values (new.assignee_id, 'demanda_urgente', '🔴 Ficou urgente: ' || _titulo,
              coalesce('Prazo ' || _prazo || '. ', '') || 'Passe essa na frente das outras.',
              public.link_da_peca(new.id, new.external_client_id, true));
    end if;
  end if;

  -- 29/11: o prestador começou a peça ou devolveu pra Novo. Mesmo aviso
  -- atualizado se ele vai e volta em poucos minutos.
  if new.assignee_id is not null and _ator = new.assignee_id
     and new.producao_status is distinct from old.producao_status
     and new.producao_status in ('em_producao', 'aguardando')
     and coalesce(old.producao_status, 'aguardando') <> 'entregue' then
    select coalesce(nullif(m.name, ''), 'Parceiro') into _parceiro
    from public.manager_members m where m.member_id = new.assignee_id and m.manager_id = _ag limit 1;
    if new.producao_status = 'em_producao' then
      perform public.aviso_unico(_ag, 'demanda_status',
        '▶️ ' || coalesce(_parceiro, 'Parceiro') || ' começou: ' || _titulo,
        coalesce('Prazo ' || _prazo || '.', 'Já está em produção.'),
        public.link_da_peca(new.id, new.external_client_id, false), interval '30 minutes');
    elsif old.producao_status is not null then
      perform public.aviso_unico(_ag, 'demanda_status',
        '↩️ ' || coalesce(_parceiro, 'Parceiro') || ' devolveu pra Novo: ' || _titulo,
        'A peça voltou pra fila dele sem começar.',
        public.link_da_peca(new.id, new.external_client_id, false), interval '30 minutes');
    end if;
  end if;

  if new.producao_status = 'entregue' and old.producao_status is distinct from 'entregue' then
    select coalesce(nullif(m.name, ''), 'Parceiro') into _parceiro
    from public.manager_members m where m.member_id = new.assignee_id and m.manager_id = _ag limit 1;
    insert into public.notifications (user_id, type, title, description, link)
    values (_ag, 'demanda_entregue', '✅ ' || coalesce(_parceiro, 'Parceiro') || ' entregou: ' || _titulo,
            'Revise e aprove, ou peça ajuste.',
            public.link_da_peca(new.id, new.external_client_id, false));
  end if;

  -- 29/11: a social mídia aprovou a entrega (pro cliente ou direto).
  if new.assignee_id is not null and new.producao_status = 'entregue'
     and new.approval_status is distinct from old.approval_status
     and new.approval_status in ('pendente', 'aprovado')
     and coalesce(old.approval_status, '') not in ('pendente', 'aprovado', 'postado')
     and _social then
    insert into public.notifications (user_id, type, title, description, link)
    values (new.assignee_id, 'demanda_aprovada', '✅ Sua entrega foi aprovada: ' || _titulo,
            case when new.approval_status = 'pendente' then 'Seguiu pro cliente aprovar. Você fica sabendo da resposta.'
                 else 'Aprovada sem ajustes. Obrigado!' end,
            public.link_da_peca(new.id, new.external_client_id, true));
  end if;

  -- 29/11: o cliente aprovou ou pediu ajuste na peça que o prestador fez.
  if new.assignee_id is not null and new.producao_status = 'entregue'
     and new.approval_status is distinct from old.approval_status
     and new.approval_status in ('aprovado', 'ajuste_solicitado')
     and _cliente_decidiu then
    update public.demanda_acompanhamento
       set cliente_decisao = new.approval_status, cliente_decisao_em = now(), mexido_em = now()
     where post_id = new.id;
    insert into public.notifications (user_id, type, title, description, link)
    values (new.assignee_id, 'demanda_cliente',
            case when new.approval_status = 'aprovado' then '🎉 Cliente aprovou: ' else '🔁 Cliente pediu ajuste: ' end || _titulo,
            case when new.approval_status = 'aprovado' then 'A peça que você fez foi aprovada pelo cliente.'
                 else 'A social mídia vai te passar o que mudar.' end,
            public.link_da_peca(new.id, new.external_client_id, true));
  end if;

  if new.prazo_status = 'negociando' and old.prazo_status is distinct from 'negociando' then
    select coalesce(nullif(m.name, ''), 'Parceiro') into _parceiro
    from public.manager_members m where m.member_id = new.assignee_id and m.manager_id = _ag limit 1;
    insert into public.notifications (user_id, type, title, description, link)
    values (_ag, 'demanda_prazo', '📅 ' || coalesce(_parceiro, 'Parceiro') || ' sugeriu outro prazo: ' || _titulo,
            coalesce('Propôs ' || to_char(new.prazo_sugerido, 'DD/MM') || '. Aceite ou responda.', 'Veja a proposta na Produção da Equipe.'),
            '/socialmidia/equipe/producao?post=' || new.id::text);
  end if;
  return new;
end; $function$;

-- ── 2. APROVAÇÃO DA ENTREGA NÃO ESCONDE MAIS O RECADO ──────────────────────
-- notify_parceiro_comentario descarta recado que começa com "Entrega" (o
-- recado automático de quem entrega). Isso continua: a aprovação agora tem o
-- aviso próprio "Sua entrega foi aprovada" no bloco acima, sem depender do texto.

-- ── 6. FILMMAKER ESCALADO NUMA GRAVAÇÃO ────────────────────────────────────
create or replace function public.notify_gravacao_parceiro()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _ator uuid := auth.uid();
  _quando text; _cliente text; _link text; _agencia text; _id uuid; _n int;
begin
  _cliente := coalesce(nullif(btrim(new.client_name), ''),
                       (select c.name from public.crm_clients c where c.id = new.crm_client_id), 'cliente');
  _quando := to_char(new.capture_date, 'DD/MM')
             || coalesce(' às ' || left(nullif(btrim(new.capture_time::text), ''), 5), '');
  _link := '/socialmidia/minha-agenda?dia=' || to_char(new.capture_date, 'YYYY-MM-DD');

  -- Saiu da gravação (removido ou trocado).
  if tg_op = 'UPDATE' and old.parceiro_id is not null
     and new.parceiro_id is distinct from old.parceiro_id
     and _ator is distinct from old.parceiro_id
     and old.capture_date >= current_date then
    insert into public.notifications (user_id, type, title, description, link)
    values (old.parceiro_id, 'gravacao_escalado', '🎥 Você saiu da gravação: ' || _cliente,
            to_char(old.capture_date, 'DD/MM') || '. A agência tirou você dessa captação.',
            '/socialmidia/minha-agenda?dia=' || to_char(old.capture_date, 'YYYY-MM-DD'));
  end if;

  if new.parceiro_id is null or _ator is not distinct from new.parceiro_id
     or new.capture_date < current_date then
    return new;
  end if;

  if tg_op = 'INSERT' or new.parceiro_id is distinct from old.parceiro_id then
    select coalesce(nullif(pr.name, ''), 'A agência') into _agencia from public.profiles pr where pr.id = new.manager_id;
    -- Gravação repetida entra em lote: vira um aviso só "N gravações".
    select n.id into _id from public.notifications n
     where n.user_id = new.parceiro_id and n.type = 'gravacao_escalado'
       and coalesce(n.read, false) = false and n.created_at > now() - interval '2 minutes'
       and n.title like '🎥 Você foi escalado%'
     order by n.created_at desc limit 1;
    if _id is not null then
      select count(*) + 1 into _n from public.agenda_captures a
       where a.parceiro_id = new.parceiro_id and a.manager_id = new.manager_id
         and a.created_at > now() - interval '2 minutes' and a.id <> new.id;
      update public.notifications
         set title = '🎥 Você foi escalado pra ' || greatest(_n, 2) || ' gravações',
             description = _agencia || ' marcou gravações com ' || _cliente || '. As datas estão na sua agenda.',
             link = '/socialmidia/minha-agenda', created_at = now()
       where id = _id;
    else
      insert into public.notifications (user_id, type, title, description, link)
      values (new.parceiro_id, 'gravacao_escalado', '🎥 Você foi escalado pra gravar: ' || _cliente,
              _agencia || ' marcou · ' || _quando || coalesce(' em ' || nullif(btrim(new.location), ''), '') || '.',
              _link);
    end if;
  elsif new.capture_date is distinct from old.capture_date
     or new.capture_time is distinct from old.capture_time then
    perform public.aviso_unico(new.parceiro_id, 'gravacao_escalado',
      '🎥 Gravação mudou: ' || _cliente,
      'Agora é ' || _quando || coalesce(' em ' || nullif(btrim(new.location), ''), '') || '.',
      _link, interval '30 minutes');
  end if;
  return new;
exception when others then
  return new; -- aviso nunca pode impedir a agenda de salvar
end $$;
drop trigger if exists trg_gravacao_parceiro on public.agenda_captures;
create trigger trg_gravacao_parceiro
  after insert or update of parceiro_id, capture_date, capture_time on public.agenda_captures
  for each row execute function public.notify_gravacao_parceiro();

-- ── 9b. CRONOGRAMA APROVADO PELO CLIENTE ───────────────────────────────────
-- Antes só recusa e ajuste avisavam, e o link caía na lista do Cria Post.
-- Agora aprovação também avisa (um aviso por cronograma, atualizado a cada
-- item) e o link abre a aba Cronograma do cliente.
create or replace function public.set_cronograma_item_by_token(_token text, _item_id uuid, _status text, _comment text)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare _cid uuid; _mgr uuid; _title text; _crm uuid; _link text; _aprov int; _total int; _pend int;
begin
  select c.id, c.manager_id, c.title,
         coalesce(c.crm_client_id, (select ec.crm_client_id from public.external_clients ec where ec.id = c.external_client_id))
    into _cid, _mgr, _title, _crm
    from public.cronogramas c join public.cronograma_items i on i.cronograma_id = c.id
   where c.token = _token and i.id = _item_id;
  if _cid is null then return false; end if;
  if _status not in ('aprovado','recusado','ajuste','pendente') then return false; end if;
  update public.cronograma_items
     set approval_status = _status,
         client_comment = case when _status in ('recusado','ajuste') then _comment else null end,
         updated_at = now(), respondido_em = case when _status = 'pendente' then null else now() end
   where id = _item_id;
  _link := case when _crm is not null then '/socialmidia/clientes/' || _crm::text || '/cronograma' else '/socialmidia/aprovacoes' end;
  if _status in ('recusado','ajuste') and _mgr is not null then
    insert into public.notifications (user_id, type, title, description, link)
    values (_mgr, 'cronograma',
            case _status when 'recusado' then 'Cliente recusou um item do cronograma' else 'Cliente pediu ajuste no cronograma' end,
            coalesce(_title,'Cronograma'), _link);
  elsif _status = 'aprovado' and _mgr is not null then
    select count(*) filter (where approval_status = 'aprovado'), count(*),
           count(*) filter (where coalesce(approval_status, 'pendente') = 'pendente')
      into _aprov, _total, _pend
      from public.cronograma_items where cronograma_id = _cid;
    perform public.aviso_unico(_mgr, 'cronograma',
      case when _aprov = _total then 'Cliente aprovou o cronograma inteiro'
           else 'Cliente aprovando o cronograma: ' || _aprov || ' de ' || _total end,
      coalesce(_title, 'Cronograma') || case when _pend = 1 then '. Falta 1 pra responder.' when _pend > 1 then '. Faltam ' || _pend || ' pra responder.' else '.' end,
      _link, interval '2 hours');
  end if;
  return true;
end; $function$;
