-- Walter, 29/12/2026: bloquear era pela metade. Quem eu bloqueei ainda me
-- achava na busca e no mural, abria a minha página, aparecia em "quem visitou"
-- e conseguia me seguir. criakut_bloqueio_entre agora vale nas cinco portas.
-- Nas mesmas funções entra a página suspensa (migration 41): some pra todo
-- mundo, menos pra dona e pro admin. Todas partem da definição que está no ar.

-- 1) PÁGINA. Bloqueio dos dois lados devolve null (a tela mostra "não existe
--    ou está escondida"; pra desbloquear, a lista fica em Editar minha página).
--    Suspensa: só a dona (que recebe o aviso) e o admin abrem.
--    Depoimento ganhou id e "meu", pra dar pra denunciar cada um.
create or replace function public.criakut_perfil(_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
declare _p criakut_perfis; _eu uuid := auth.uid();
begin
  if _eu is null then return null; end if;
  select * into _p from criakut_perfis where slug = lower(_slug);
  if not found then return null; end if;
  if _p.user_id <> _eu and public.criakut_bloqueio_entre(_eu, _p.user_id) then return null; end if;
  if _p.user_id <> _eu and _p.suspensa_em is not null and not public.is_admin() then return null; end if;
  if _p.user_id <> _eu and (not public.criakut_tem_acesso() or (not _p.publicado
       and not exists (select 1 from criakut_propostas c2 where (c2.contratante_id = _eu and c2.contratado_id = _p.user_id)
                                                          or (c2.contratado_id = _eu and c2.contratante_id = _p.user_id))
       and not exists (select 1 from criakut_pedidos d2 where d2.autor_id = _p.user_id and d2.status = 'aberto'))) then return null; end if;
  return to_jsonb(_p) - 'capa_original_url' - 'capa_ajuste' - 'mostrar_visitas' - 'cidade' - 'suspensa_em' - 'suspensa_motivo'
    || jsonb_build_object('cidade', case when _p.user_id = _eu or _p.mostrar_cidade then _p.cidade end)
    || jsonb_build_object(
      'suspensa_em', case when _p.user_id = _eu or public.is_admin() then _p.suspensa_em end,
      'suspensa_motivo', case when _p.user_id = _eu or public.is_admin() then _p.suspensa_motivo end)
    || jsonb_build_object(
      'eh_meu', _p.user_id = _eu,
      'eu_sigo', exists (select 1 from criakut_seguir where seguidor = _eu and seguido = _p.user_id),
      'seguidores', (select count(*) from criakut_seguir where seguido = _p.user_id),
      'servicos', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id' order by s.ordem) from criakut_servicos s where s.user_id = _p.user_id), '[]'::jsonb),
      'portfolio', coalesce((select jsonb_agg(to_jsonb(f) - 'user_id' order by f.ordem) from criakut_portfolio f where f.user_id = _p.user_id), '[]'::jsonb),
      'quem_segue', coalesce((select jsonb_agg(jsonb_build_object('slug', q.slug, 'nome', q.nome, 'foto_url', q.foto_url))
                               from (select q.slug, q.nome, q.foto_url from criakut_seguir f
                                     join criakut_perfis q on q.user_id = f.seguidor and q.publicado and q.suspensa_em is null
                                     where f.seguido = _p.user_id and not public.criakut_bloqueio_entre(_eu, f.seguidor)
                                     order by f.criado_em desc limit 6) q), '[]'::jsonb),
      'entregas_no_cria', (select count(*) from posts x where x.assignee_id = _p.user_id and x.producao_status = 'entregue')
                          + (select count(*) from criakut_propostas c where c.contratado_id = _p.user_id and c.status = 'concluida'),
      'destaque', public.criakut_eh_destaque(_p.user_id),
      'mostrar_visitas', case when _p.user_id = _eu then _p.mostrar_visitas end,
      'comunidades', coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'nome', c.nome, 'emoji', c.emoji, 'cor', c.cor) order by m.criado_em desc)
                     from criakut_comunidade_membros m join criakut_comunidades c on c.id = m.comunidade_id and c.ativa
                     where m.user_id = _p.user_id and m.ativo), '[]'::jsonb),
      'instagram_posts', case when _p.mostrar_instagram then coalesce((select jsonb_agg(jsonb_build_object('thumb', x.thumbnail_url, 'link', x.permalink, 'tipo', x.media_type, 'em', x.posted_at) order by x.posted_at desc)
                         from (select thumbnail_url, permalink, media_type, posted_at from social_insights
                               where user_id = _p.user_id and crm_client_id is null and object_type = 'media' and provider = 'instagram'
                                 and thumbnail_url like 'https://ecbzfjzoqidowrsfsfih.supabase.co/storage/v1/object/public/%'
                                 and permalink like 'https://www.instagram.com/%'
                               order by posted_at desc nulls last limit 9) x), '[]'::jsonb) else '[]'::jsonb end,
      'instagram_seguidores', case when _p.mostrar_instagram then (select max(followers_count) from social_connections
                                where user_id = _p.user_id and crm_client_id is null and provider = 'instagram') end,
      'contratacoes', (select count(*) from criakut_propostas c where c.contratante_id = _p.user_id and c.status in ('fechada','concluida')),
      'pedidos_abertos', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'titulo', d.titulo, 'funcao', d.funcao, 'tipo', d.tipo,
                           'valor_min_centavos', d.valor_min_centavos, 'valor_max_centavos', d.valor_max_centavos, 'unidade', d.unidade) order by d.criado_em desc)
                         from criakut_pedidos d where d.autor_id = _p.user_id and d.status = 'aberto'), '[]'::jsonb),
      'trabalhos_concluidos', (select count(*) from criakut_propostas c where _p.user_id in (c.contratante_id, c.contratado_id) and c.status = 'concluida'),
      'reputacao', (
        with vis as (
          select a.* from criakut_avaliacoes a
          where a.avaliado_id = _p.user_id
            and (a.criado_em < now() - interval '14 days'
                 or exists (select 1 from criakut_avaliacoes b where b.proposta_id = a.proposta_id and b.autor_id = a.avaliado_id))
        ), por_autor as (
          select autor_id, papel_avaliado, avg(nota) n, avg(no_prazo) p, avg(criatividade) c, avg(comunicacao) m from vis group by 1, 2
        )
        select jsonb_build_object(
          'nota', (select round(avg(n)::numeric, 1) from por_autor where papel_avaliado = 'contratado'),
          'avaliacoes', (select count(*) from vis where papel_avaliado = 'contratado'),
          'nota_contratante', (select round(avg(n)::numeric, 1) from por_autor where papel_avaliado = 'contratante'),
          'no_prazo', (select round(avg(p)::numeric, 1) from por_autor where papel_avaliado = 'contratado'),
          'criatividade', (select round(avg(c)::numeric, 1) from por_autor where papel_avaliado = 'contratado'),
          'comunicacao', (select round(avg(m)::numeric, 1) from por_autor where papel_avaliado = 'contratado'),
          'depoimentos', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'meu', v.autor_id = _eu,
                              'nota', v.nota, 'depoimento', v.depoimento, 'criado_em', v.criado_em,
                              'papel', v.papel_avaliado, 'autor_nome', au.nome, 'autor_slug', au.slug, 'autor_foto', au.foto_url,
                              'trabalho', pr.titulo) order by v.criado_em desc)
                            from (select * from vis where depoimento is not null order by criado_em desc limit 12) v
                            join criakut_propostas pr on pr.id = v.proposta_id
                            left join criakut_perfis au on au.user_id = v.autor_id), '[]'::jsonb)
        ))
    );
end $function$;
revoke all on function public.criakut_perfil(text) from public, anon;
grant execute on function public.criakut_perfil(text) to authenticated;

-- 2) BUSCA. Fora quem tem bloqueio comigo e página suspensa. Desempate por
--    user_id na ordem: sem ele, "ver mais" (paginação) podia repetir ou pular
--    gente com a mesma data de atualização.
create or replace function public.criakut_procurar(_funcao text default null, _estilos text[] default null, _nichos text[] default null, _preco_max_centavos integer default null, _cidade text default null, _texto text default null, _limite integer default 30, _pular integer default 0)
returns table(user_id uuid, slug text, nome text, funcao text, cidade text, atende_remoto boolean, foto_url text, status_texto text, estilos text[], nichos text[], preco_minimo_centavos integer, seguidores integer, nota numeric, entregas integer, outras_funcoes text[])
language sql
stable
security definer
set search_path = public
as $function$
  select p.user_id, p.slug, p.nome, p.funcao, case when p.mostrar_cidade then p.cidade end, p.atende_remoto, p.foto_url, p.status_texto,
         p.estilos, p.nichos,
         (select min(s.preco_centavos) from criakut_servicos s where s.user_id = p.user_id)::int,
         (select count(*) from criakut_seguir f where f.seguido = p.user_id)::int,
         (select round(avg(n)::numeric, 1) from (select avg(a.nota) n from criakut_avaliacoes a
            where a.avaliado_id = p.user_id and a.papel_avaliado = 'contratado'
              and (a.criado_em < now() - interval '14 days' or exists (select 1 from criakut_avaliacoes b where b.proposta_id = a.proposta_id and b.autor_id = a.avaliado_id))
            group by a.autor_id) x),
         ((select count(*) from posts x where x.assignee_id = p.user_id and x.producao_status = 'entregue')
          + (select count(*) from criakut_propostas c where c.contratado_id = p.user_id and c.status = 'concluida'))::int,
         p.outras_funcoes
  from criakut_perfis p
  where p.publicado
    and p.suspensa_em is null
    and public.criakut_tem_acesso()
    and not public.criakut_bloqueio_entre(auth.uid(), p.user_id)
    and (_funcao is null or p.funcao = _funcao or _funcao = any(p.outras_funcoes))
    and (_estilos is null or cardinality(_estilos) = 0 or p.estilos && _estilos)
    and (_nichos  is null or cardinality(_nichos)  = 0 or p.nichos  && _nichos)
    and (_cidade  is null or (p.mostrar_cidade and p.cidade ilike _cidade || '%'))
    and (_texto   is null or p.nome ilike '%' || _texto || '%' or p.sobre ilike '%' || _texto || '%')
    and (_preco_max_centavos is null or exists (
          select 1 from criakut_servicos s where s.user_id = p.user_id and s.preco_centavos <= _preco_max_centavos))
  order by p.atualizado_em desc, p.user_id
  limit least(greatest(_limite, 1), 60) offset greatest(_pular, 0);
$function$;
revoke all on function public.criakut_procurar(text, text[], text[], integer, text, text, integer, integer) from public, anon;
grant execute on function public.criakut_procurar(text, text[], text[], integer, text, text, integer, integer) to authenticated;

-- 3) MURAL. O meu trabalho continua aparecendo pra mim; o dos outros some se
--    há bloqueio entre nós ou se a página de quem pendurou está suspensa.
create or replace function public.criakut_mural(_funcao text default null, _tipo text default null, _texto text default null, _limite integer default 30, _pular integer default 0)
returns table(id uuid, funcao text, titulo text, descricao text, nicho text, estilos text[], valor_min_centavos integer, valor_max_centavos integer, unidade text, prazo_texto text, tipo text, presencial boolean, cidade text, criado_em timestamp with time zone, autor_id uuid, autor_nome text, autor_slug text, autor_foto text, autor_funcao text, propostas integer, ja_propus boolean, eh_meu boolean, status text)
language sql
stable
security definer
set search_path = public
as $function$
  select d.id, d.funcao, d.titulo, d.descricao, d.nicho, d.estilos, d.valor_min_centavos, d.valor_max_centavos, d.unidade,
         d.prazo_texto, d.tipo, d.presencial, d.cidade, d.criado_em,
         d.autor_id, a.nome, a.slug, a.foto_url, a.funcao,
         (select count(*) from criakut_propostas p where p.pedido_id = d.id and p.status <> 'cancelada')::int,
         exists (select 1 from criakut_propostas p where p.pedido_id = d.id and p.contratado_id = auth.uid()),
         d.autor_id = auth.uid(), d.status
  from criakut_pedidos d
  join criakut_perfis a on a.user_id = d.autor_id
  where public.criakut_tem_acesso()
    and (d.status = 'aberto' or (d.autor_id = auth.uid() and d.status = 'fechado'))
    and (d.autor_id = auth.uid()
         or (a.suspensa_em is null and not public.criakut_bloqueio_entre(auth.uid(), d.autor_id)))
    and (_funcao is null or d.funcao = _funcao)
    and (_tipo is null or d.tipo = _tipo)
    and (_texto is null or d.titulo ilike '%' || _texto || '%' or d.descricao ilike '%' || _texto || '%' or d.nicho ilike '%' || _texto || '%')
  order by (d.autor_id = auth.uid()) desc, d.criado_em desc, d.id
  limit least(greatest(_limite, 1), 60) offset greatest(_pular, 0);
$function$;
revoke all on function public.criakut_mural(text, text, text, integer, integer) from public, anon;
grant execute on function public.criakut_mural(text, text, text, integer, integer) to authenticated;

-- 4) QUEM VISITOU. Com bloqueio, a visita nem é registrada; e visita antiga de
--    quem foi bloqueado depois sai da lista.
create or replace function public.criakut_registrar_visita(_slug text)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare _eu uuid := auth.uid(); _alvo uuid;
begin
  if _eu is null or not public.criakut_tem_acesso() then return; end if;
  select user_id into _alvo from criakut_perfis where slug = lower(_slug) and publicado and suspensa_em is null;
  if _alvo is null or _alvo = _eu then return; end if;
  if public.criakut_bloqueio_entre(_eu, _alvo) then return; end if;
  if not public.rate_touch('criakut-visita:' || _eu::text, 60) then return; end if;
  insert into criakut_visitas (visitante_id, visitado_id) values (_eu, _alvo)
  on conflict (visitado_id, dia, visitante_id) do update set vezes = criakut_visitas.vezes + 1, ultima = now();
end $function$;
revoke all on function public.criakut_registrar_visita(text) from public, anon;
grant execute on function public.criakut_registrar_visita(text) to authenticated;

create or replace function public.criakut_minhas_visitas()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
declare _eu uuid := auth.uid(); _mostro boolean;
begin
  if _eu is null then return null; end if;
  select mostrar_visitas into _mostro from criakut_perfis where user_id = _eu;
  if _mostro is null then return null; end if;
  return jsonb_build_object(
    'mostrar', _mostro,
    'total_mes', (select count(distinct visitante_id) from criakut_visitas where visitado_id = _eu and dia > current_date - 30),
    'lista', case when not _mostro then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('nome', p.nome, 'slug', p.slug, 'foto_url', p.foto_url, 'funcao', p.funcao, 'ultima', v.ultima) order by v.ultima desc)
      from (select visitante_id, max(ultima) ultima from criakut_visitas where visitado_id = _eu and dia > current_date - 30 group by 1 order by 2 desc limit 12) v
      join criakut_perfis p on p.user_id = v.visitante_id and p.publicado and p.mostrar_visitas and p.suspensa_em is null
      where not public.criakut_bloqueio_entre(_eu, v.visitante_id)), '[]'::jsonb) end);
end $function$;
revoke all on function public.criakut_minhas_visitas() from public, anon;
grant execute on function public.criakut_minhas_visitas() to authenticated;

-- 5) SEGUIR. Era insert direto na tabela, com uma policy que só olhava se a
--    página estava publicada. Vira função (confere bloqueio e suspensão) e a
--    policy de insert sai. Deixar de seguir segue podendo pela função também.
create or replace function public.criakut_seguir_alternar(_alvo uuid, _seguir boolean default true)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare _eu uuid := public.criakut_porta('seguir', 30);
begin
  if _alvo is null or _alvo = _eu then raise exception 'Não dá pra seguir você mesma.'; end if;
  if not coalesce(_seguir, true) then
    delete from criakut_seguir where seguidor = _eu and seguido = _alvo;
    return;
  end if;
  if public.criakut_bloqueio_entre(_eu, _alvo)
     or not exists (select 1 from criakut_perfis p where p.user_id = _alvo and p.publicado and p.suspensa_em is null) then
    raise exception 'Não dá pra seguir essa página agora.';
  end if;
  insert into criakut_seguir (seguidor, seguido) values (_eu, _alvo) on conflict do nothing;
end $function$;
revoke all on function public.criakut_seguir_alternar(uuid, boolean) from public, anon;
grant execute on function public.criakut_seguir_alternar(uuid, boolean) to authenticated;

drop policy if exists criakut_seguir_criar on public.criakut_seguir;

-- 6) BLOQUEAR também desfaz o seguir dos dois lados (senão a pessoa bloqueada
--    continuava na minha lista "quem segue" pra quem visita).
create or replace function public.criakut_bloquear(_slug text, _bloquear boolean default true)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare _eu uuid := public.criakut_porta('bloquear', 20); _alvo uuid;
begin
  select user_id into _alvo from criakut_perfis where slug = lower(_slug);
  if _alvo is null then raise exception 'Não encontrei essa página.'; end if;
  if _alvo = _eu then raise exception 'Não dá pra bloquear você mesma.'; end if;
  if coalesce(_bloquear, true) then
    insert into criakut_bloqueios (quem, bloqueado) values (_eu, _alvo) on conflict do nothing;
    delete from criakut_seguir where (seguidor = _eu and seguido = _alvo) or (seguidor = _alvo and seguido = _eu);
  else
    delete from criakut_bloqueios where quem = _eu and bloqueado = _alvo;
  end if;
end $function$;
revoke all on function public.criakut_bloquear(text, boolean) from public, anon;
grant execute on function public.criakut_bloquear(text, boolean) to authenticated;
