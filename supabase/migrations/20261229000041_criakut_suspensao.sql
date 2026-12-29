-- Walter, 29/12/2026: "esconder página" do admin não segurava. Só punha
-- publicado = false e a dona ligava de novo no minuto seguinte. Pra Apple
-- (diretriz 1.2) a ação sobre denúncia tem que valer. Agora existe SUSPENSÃO:
-- a página some pra todo mundo, a dona não consegue republicar nem apagar e
-- recriar, e vê um aviso com o e-mail de contato. Só admin suspende e libera.

alter table public.criakut_perfis
  add column if not exists suspensa_em timestamptz,
  add column if not exists suspensa_motivo text;
alter table public.criakut_perfis drop constraint if exists criakut_perfis_suspensa_motivo_check;
alter table public.criakut_perfis add constraint criakut_perfis_suspensa_motivo_check
  check (suspensa_motivo is null or char_length(suspensa_motivo) <= 300);

-- GATILHO DE MODERAÇÃO DA PÁGINA. A dona grava a própria linha direto (REST),
-- então a trava tem que morar aqui e não numa função:
-- 1) as colunas de suspensão só mudam com a chave criakut.moderacao ligada
--    (quem liga é criakut_admin_suspender, que confere is_admin);
-- 2) página suspensa nunca fica publicada;
-- 3) nome, sobre, status, recado do dia e "o que procuro" passam pelo filtro de
--    palavras; os quatro textos livres passam também pela máscara de contato,
--    que recado e tópico já usavam e a página pulava.
-- O nome do gatilho fica antes de criakut_perfis_validade na ordem alfabética
-- de propósito: quando a validade roda, o publicado já foi corrigido.
create or replace function public.criakut_perfis_moderacao()
returns trigger
language plpgsql
set search_path = public
as $function$
declare
  _mod boolean := coalesce(current_setting('criakut.moderacao', true), '') = '1';
  _sis boolean := coalesce(current_setting('criakut.sistema', true), '') = '1';
  _erro constant text := 'Esse texto tem palavra que não cabe no Criakut. Reescreva sem ofensa nem conteúdo adulto.';
begin
  if not _mod then
    if tg_op = 'INSERT' then
      new.suspensa_em := null; new.suspensa_motivo := null;
    else
      new.suspensa_em := old.suspensa_em; new.suspensa_motivo := old.suspensa_motivo;
    end if;
  end if;
  if new.suspensa_em is not null then
    -- Só reclama com a dona tentando publicar. Rotina do sistema (cron, webhook)
    -- não pode quebrar por causa disso: pra ela, fica escondida em silêncio.
    if tg_op = 'UPDATE' and new.publicado and not old.publicado and not _mod and not _sis
       and auth.uid() = new.user_id then
      raise exception 'Sua página está suspensa. Fale com contato@criasocialclub.com.br.';
    end if;
    new.publicado := false;
  end if;

  if tg_op = 'INSERT' or new.nome is distinct from old.nome then
    if public.criakut_tem_palavrao(new.nome) then raise exception '%', _erro; end if;
  end if;
  if new.sobre is not null and (tg_op = 'INSERT' or new.sobre is distinct from old.sobre) then
    if public.criakut_tem_palavrao(new.sobre) then raise exception '%', _erro; end if;
    new.sobre := nullif(public.criakut_mascarar(new.sobre), '');
  end if;
  if new.status_texto is not null and (tg_op = 'INSERT' or new.status_texto is distinct from old.status_texto) then
    if public.criakut_tem_palavrao(new.status_texto) then raise exception '%', _erro; end if;
    new.status_texto := nullif(public.criakut_mascarar(new.status_texto), '');
  end if;
  if new.recado_do_dia is not null and (tg_op = 'INSERT' or new.recado_do_dia is distinct from old.recado_do_dia) then
    if public.criakut_tem_palavrao(new.recado_do_dia) then raise exception '%', _erro; end if;
    new.recado_do_dia := nullif(public.criakut_mascarar(new.recado_do_dia), '');
  end if;
  if new.busco_texto is not null and (tg_op = 'INSERT' or new.busco_texto is distinct from old.busco_texto) then
    if public.criakut_tem_palavrao(new.busco_texto) then raise exception '%', _erro; end if;
    new.busco_texto := nullif(public.criakut_mascarar(new.busco_texto), '');
  end if;
  return new;
end $function$;
revoke all on function public.criakut_perfis_moderacao() from public, anon, authenticated;

drop trigger if exists criakut_perfis_moderacao on public.criakut_perfis;
create trigger criakut_perfis_moderacao before insert or update on public.criakut_perfis
  for each row execute function public.criakut_perfis_moderacao();

-- Suspensa não apaga a própria página (apagar e criar de novo furava a
-- suspensão). Só trava a dona agindo por conta própria: apagar a CONTA (função
-- delete-account, com a chave de serviço, sem auth.uid) continua passando, e
-- na cascata de auth.users a linha do usuário já não existe.
create or replace function public.criakut_perfis_trava_apagar()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  if old.suspensa_em is not null
     and auth.uid() = old.user_id
     and coalesce(current_setting('criakut.moderacao', true), '') <> '1'
     and exists (select 1 from auth.users u where u.id = old.user_id) then
    raise exception 'Sua página está suspensa. Fale com contato@criasocialclub.com.br.';
  end if;
  return old;
end $function$;
revoke all on function public.criakut_perfis_trava_apagar() from public, anon, authenticated;

drop trigger if exists criakut_perfis_trava_apagar on public.criakut_perfis;
create trigger criakut_perfis_trava_apagar before delete on public.criakut_perfis
  for each row execute function public.criakut_perfis_trava_apagar();

-- RENOVAR: mesma função de antes, com a recusa pra página suspensa (aqui a
-- chave criakut.sistema fica ligada, então o gatilho não avisaria).
create or replace function public.criakut_renovar()
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare _eu uuid := auth.uid(); _ate timestamptz;
begin
  if _eu is null then raise exception 'Entre de novo pra renovar.'; end if;
  if not public.criakut_tem_acesso() then raise exception 'O Criakut está fechado agora.'; end if;
  if exists (select 1 from criakut_perfis where user_id = _eu and suspensa_em is not null) then
    raise exception 'Sua página está suspensa. Fale com contato@criasocialclub.com.br.';
  end if;
  perform set_config('criakut.sistema', '1', true);
  update criakut_perfis
     set publicado = true, publicado_ate = now() + interval '30 days', vencida_em = null
   where user_id = _eu
  returning publicado_ate into _ate;
  perform set_config('criakut.sistema', '', true);
  if _ate is null then raise exception 'Crie sua página primeiro.'; end if;
  return jsonb_build_object('publicado_ate', _ate);
end $function$;
revoke all on function public.criakut_renovar() from public, anon;
grant execute on function public.criakut_renovar() to authenticated;

-- SUSPENDER E LIBERAR (só admin). Avisa a dona pelo sino e fecha as denúncias
-- da página. Ao liberar, a página volta escondida: quem publica de novo é a dona.
create or replace function public.criakut_admin_suspender(_user uuid, _suspender boolean default true, _motivo text default null)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare _achou boolean;
begin
  if not public.is_admin() then raise exception 'Só admin.'; end if;
  perform set_config('criakut.moderacao', '1', true);
  if coalesce(_suspender, true) then
    update criakut_perfis
       set suspensa_em = coalesce(suspensa_em, now()),
           suspensa_motivo = nullif(left(trim(coalesce(_motivo, '')), 300), ''),
           publicado = false
     where user_id = _user;
    _achou := found;
    perform set_config('criakut.moderacao', '', true);
    if not _achou then raise exception 'Página não encontrada.'; end if;
    update criakut_denuncias set resolvida = true where tipo = 'perfil' and alvo_id = _user;
    perform public.criakut_avisar_link(_user, 'Sua página no Criakut foi suspensa',
      'Ela saiu da busca por descumprir as regras. Dúvidas: contato@criasocialclub.com.br.', public.criakut_base(_user));
  else
    update criakut_perfis set suspensa_em = null, suspensa_motivo = null
     where user_id = _user and suspensa_em is not null;
    _achou := found;
    perform set_config('criakut.moderacao', '', true);
    if _achou then
      perform public.criakut_avisar_link(_user, 'Sua página no Criakut foi liberada',
        'Você já pode publicar de novo.', public.criakut_base(_user));
    end if;
  end if;
end $function$;
revoke all on function public.criakut_admin_suspender(uuid, boolean, text) from public, anon;
grant execute on function public.criakut_admin_suspender(uuid, boolean, text) to authenticated;

-- MODERAR: mesma assinatura. "Esconder" numa página agora suspende (antes só
-- despublicava). Entram os tipos novos de denúncia (ver a migration 42):
-- mensagem da conversa, trabalho do mural, peça do portfólio e depoimento.
create or replace function public.criakut_admin_moderar(_tipo text, _alvo uuid, _ocultar boolean)
returns void
language plpgsql
security definer
set search_path = public
as $function$
begin
  if not public.is_admin() then raise exception 'Só admin.'; end if;
  if _tipo = 'recado' then update criakut_recados set oculto = _ocultar where id = _alvo;
  elsif _tipo = 'topico' then update criakut_topicos set oculto = _ocultar where id = _alvo;
  elsif _tipo = 'resposta' then update criakut_respostas set oculto = _ocultar where id = _alvo;
  elsif _tipo = 'perfil' then
    if _ocultar then perform public.criakut_admin_suspender(_alvo, true, 'Denúncias na página.'); end if;
  elsif _tipo = 'mensagem' then
    if _ocultar then
      update criakut_mensagens set texto = 'Mensagem removida pela moderação.', anexo_url = null, anexo_nome = null
       where id = _alvo and not sistema;
    end if;
  elsif _tipo = 'pedido' then
    if _ocultar then update criakut_pedidos set status = 'cancelado' where id = _alvo and status = 'aberto'; end if;
  elsif _tipo = 'portfolio' then
    if _ocultar then delete from criakut_portfolio where id = _alvo; end if;
  elsif _tipo = 'depoimento' then
    if _ocultar then update criakut_avaliacoes set depoimento = null where id = _alvo; end if;
  else raise exception 'Tipo inválido.'; end if;
  update criakut_denuncias set resolvida = true where tipo = _tipo and alvo_id = _alvo;
end $function$;
revoke all on function public.criakut_admin_moderar(text, uuid, boolean) from public, anon;
grant execute on function public.criakut_admin_moderar(text, uuid, boolean) to authenticated;

-- PAINEL DO ADMIN: mesmos números de antes. A fila de denúncias ganhou os
-- tipos novos, o id de quem escreveu (pra suspender a página da pessoa direto
-- da fila) e a imagem da peça denunciada. Entra a lista de páginas suspensas.
create or replace function public.criakut_admin_painel()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
begin
  if not public.is_admin() then raise exception 'Só admin.'; end if;
  return jsonb_build_object(
    'aberto', coalesce((select valor = 'true'::jsonb from criakut_config where chave = 'aberto'), false),
    'pausado', coalesce((select valor = 'true'::jsonb from criakut_config where chave = 'pausado'), false),
    'vencidas', (select count(*) from criakut_perfis where not publicado and vencida_em is not null),
    'destaque_ativo', coalesce((select valor = 'true'::jsonb from criakut_config where chave = 'destaque_ativo'), false),
    'convidados', (select count(*) from criakut_convidados),
    'paginas', (select count(*) from criakut_perfis where publicado),
    'paginas_total', (select count(*) from criakut_perfis),
    'propostas_mes', (select count(*) from criakut_propostas where criado_em > now() - interval '30 days'),
    'fechadas_mes', (select count(*) from criakut_propostas where fechado_em > now() - interval '30 days'),
    'concluidas_mes', (select count(*) from criakut_propostas where concluido_em > now() - interval '30 days'),
    'paradas', (select count(*) from criakut_propostas p where p.status = 'fechada' and p.fechado_em < now() - interval '15 days' and not public.criakut_tem_entrega(p)),
    'comunidades_pendentes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'descricao', c.descricao, 'emoji', c.emoji,
        'publico', c.publico, 'criado_em', c.criado_em, 'autor', public.criakut_autor_json(c.criado_por)) order by c.criado_em)
      from criakut_comunidades c where c.status = 'pendente'), '[]'::jsonb),
    'destaques', (select count(*) from criakut_destaques where status in ('active','trialing')),
    'pontes', (select jsonb_object_agg(coalesce(ponte, 'nenhuma'), n) from (select ponte, count(*) n from criakut_propostas where ponte is not null group by 1) x),
    'suspensas', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'nome', s.nome, 'slug', s.slug,
        'suspensa_em', s.suspensa_em, 'motivo', s.suspensa_motivo) order by s.suspensa_em desc)
      from criakut_perfis s where s.suspensa_em is not null), '[]'::jsonb),
    'denuncias', coalesce((select jsonb_agg(d order by d->>'ultima' desc) from (
        select jsonb_build_object('tipo', g.tipo, 'alvo_id', g.alvo_id, 'quantas', g.quantas, 'ultima', g.ultima,
          'motivos', g.motivos, 'texto', a.texto, 'imagem', a.imagem, 'oculto', coalesce(a.oculto, false),
          'autor_id', a.autor_id, 'autor', public.criakut_autor_json(a.autor_id),
          'autor_suspenso', exists (select 1 from criakut_perfis s2 where s2.user_id = a.autor_id and s2.suspensa_em is not null)) d
        from (select x.tipo, x.alvo_id, count(*) quantas, max(x.criado_em) ultima,
                     jsonb_agg(x.motivo) filter (where x.motivo is not null) motivos
              from criakut_denuncias x where not x.resolvida group by x.tipo, x.alvo_id) g
        left join lateral (
          select r.texto, null::text as imagem, r.oculto, r.autor_id
            from criakut_recados r where g.tipo = 'recado' and r.id = g.alvo_id
          union all
          select t.titulo || coalesce(': ' || t.texto, ''), null::text, t.oculto, t.autor_id
            from criakut_topicos t where g.tipo = 'topico' and t.id = g.alvo_id
          union all
          select rs.texto, null::text, rs.oculto, rs.autor_id
            from criakut_respostas rs where g.tipo = 'resposta' and rs.id = g.alvo_id
          union all
          select pf.nome || ' (página)', null::text, pf.suspensa_em is not null, pf.user_id
            from criakut_perfis pf where g.tipo = 'perfil' and pf.user_id = g.alvo_id
          union all
          select coalesce(m.texto, '') || coalesce(' [anexo: ' || m.anexo_nome || ']', ''), null::text, false, m.autor_id
            from criakut_mensagens m where g.tipo = 'mensagem' and m.id = g.alvo_id
          union all
          select pd.titulo || coalesce(': ' || pd.descricao, ''), null::text, pd.status <> 'aberto', pd.autor_id
            from criakut_pedidos pd where g.tipo = 'pedido' and pd.id = g.alvo_id
          union all
          select coalesce(pt.legenda, 'Peça do portfólio'), pt.media_url, false, pt.user_id
            from criakut_portfolio pt where g.tipo = 'portfolio' and pt.id = g.alvo_id
          union all
          select av.depoimento, null::text, av.depoimento is null, av.autor_id
            from criakut_avaliacoes av where g.tipo = 'depoimento' and av.id = g.alvo_id
        ) a on true) s), '[]'::jsonb));
end $function$;
revoke all on function public.criakut_admin_painel() from public, anon;
grant execute on function public.criakut_admin_painel() to authenticated;
