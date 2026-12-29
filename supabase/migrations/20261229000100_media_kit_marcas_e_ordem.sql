-- ============================================================
-- MEDIA KIT: MARCAS E ORDEM DOS BLOCOS (Walter, 29/12/2026: "melhore a
-- pagina do media kit", lapidada final)
--
--  - media_kit_profiles ganha "marcas": lista das marcas com quem a pessoa
--    ja trabalhou e ESCOLHEU mostrar (as Collabs so sugerem; nada de Collabs
--    vai pro link sozinho).
--  - A ordem dos blocos mora dentro do json "mostrar" (chave "ordem"), no
--    kit geral e em cada versao: nao precisa de coluna.
--  - A RPC publica passa a devolver "marcas" (so com o bloco ligado) e
--    "ordem". Mesmo nome, mesmos argumentos e mesmo retorno (jsonb): e so
--    create or replace. O resto da funcao e identico ao de 07/11/2026.
--
-- Idempotente.
-- ============================================================

alter table public.media_kit_profiles add column if not exists marcas jsonb not null default '[]'::jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'media_kit_marcas_lista') then
    alter table public.media_kit_profiles add constraint media_kit_marcas_lista
      check (jsonb_typeof(marcas) = 'array' and jsonb_array_length(marcas) <= 24);
  end if;
end $$;

-- ── Leitura pública ───────────────────────────────────────────────
create or replace function public.media_kit_publico(_slug text, _versao text default null, _contar boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  k public.media_kit_profiles;
  v public.media_kit_versoes;
  p public.profiles;
  m jsonb;
  capa text;
  cor text;
  dono uuid;
  r jsonb;
  st jsonb := null;
  des jsonb := null;
  posts jsonb := null;
  atualizado date;
  seg int; seg0 int; alcance bigint; inter bigint; visitas bigint; engaj bigint;
  salvos bigint; qtd int; media_alc int;
begin
  if _slug is null or length(_slug) > 60 then return null; end if;
  select * into k from public.media_kit_profiles where lower(slug) = lower(_slug) and publico limit 1;
  if not found then return null; end if;
  dono := k.user_id;
  m := coalesce(k.mostrar, '{}'::jsonb);
  capa := coalesce(k.capa, 'cria');
  cor := coalesce(k.accent, '#0061EE');

  if _versao is not null and _versao <> '' then
    select * into v from public.media_kit_versoes where user_id = dono and slug = lower(_versao);
    if not found then return null; end if;
    m := m || coalesce(v.mostrar, '{}'::jsonb);
    capa := coalesce(v.capa, capa);
    cor := coalesce(v.accent, cor);
  end if;

  select * into p from public.profiles where id = dono;

  -- Números da conta (mesma conta da tela: últimos 30 dias).
  if coalesce((m->>'numeros')::boolean, true) or coalesce((m->>'desempenho')::boolean, true) then
    select d.followers into seg from public.social_metrics_daily d
      where d.user_id = dono and d.provider = 'instagram' and d.crm_client_id is null
        and d.date >= current_date - 30 and d.followers is not null order by d.date desc limit 1;
    select d.followers into seg0 from public.social_metrics_daily d
      where d.user_id = dono and d.provider = 'instagram' and d.crm_client_id is null
        and d.date >= current_date - 30 and d.followers is not null order by d.date asc limit 1;
    select coalesce(sum(d.reach), 0), max(d.date) into alcance, atualizado from public.social_metrics_daily d
      where d.user_id = dono and d.provider = 'instagram' and d.crm_client_id is null and d.date >= current_date - 30;
    select coalesce(
      (select (d.metrics->>'total_interactions_30d')::bigint from public.social_metrics_daily d
        where d.user_id = dono and d.provider = 'instagram' and d.crm_client_id is null and d.date >= current_date - 30
          and d.metrics ? 'total_interactions_30d' and d.metrics->>'total_interactions_30d' is not null order by d.date desc limit 1),
      (select sum(d.total_interactions) from public.social_metrics_daily d
        where d.user_id = dono and d.provider = 'instagram' and d.crm_client_id is null and d.date >= current_date - 30)) into inter;
    select coalesce(
      (select (d.metrics->>'profile_views_30d')::bigint from public.social_metrics_daily d
        where d.user_id = dono and d.provider = 'instagram' and d.crm_client_id is null and d.date >= current_date - 30
          and d.metrics->>'profile_views_30d' is not null order by d.date desc limit 1),
      (select sum(d.profile_views) from public.social_metrics_daily d
        where d.user_id = dono and d.provider = 'instagram' and d.crm_client_id is null and d.date >= current_date - 30)) into visitas;
    select coalesce(
      (select (d.metrics->>'accounts_engaged_30d')::bigint from public.social_metrics_daily d
        where d.user_id = dono and d.provider = 'instagram' and d.crm_client_id is null and d.date >= current_date - 30
          and d.metrics->>'accounts_engaged_30d' is not null order by d.date desc limit 1),
      (select sum(d.accounts_engaged) from public.social_metrics_daily d
        where d.user_id = dono and d.provider = 'instagram' and d.crm_client_id is null and d.date >= current_date - 30)) into engaj;

    with mid as (
      select coalesce((s.metrics->>'saved')::bigint, (s.metrics->>'saves')::bigint, 0) as salvo,
             coalesce((s.metrics->>'reach')::bigint, 0) as alc
      from public.social_insights s
      where s.user_id = dono and s.provider = 'instagram' and s.object_type = 'media' and s.crm_client_id is null
      order by s.posted_at desc nulls last limit 200
    )
    select coalesce(sum(salvo), 0), count(*)::int,
           coalesce(round(avg(alc) filter (where alc > 0)), 0)::int
      into salvos, qtd, media_alc from mid;

    if coalesce((m->>'numeros')::boolean, true) then
      st := jsonb_build_object(
        'followers', coalesce(seg, 0),
        'reachMonth', alcance,
        'engagementPct', case when alcance > 0 then least(100, coalesce(inter, 0)::numeric * 100 / alcance) else 0 end,
        'saves', salvos);
    end if;
    if coalesce((m->>'desempenho')::boolean, true) then
      des := jsonb_build_object(
        'followersGrowth', case when seg is not null and seg0 is not null then seg - seg0 else 0 end,
        'profileViews', coalesce(visitas, 0),
        'accountsEngaged', coalesce(engaj, 0),
        'interactions', coalesce(inter, 0),
        'avgReach', media_alc,
        'postsCount', qtd);
    end if;
  end if;

  -- Melhores conteúdos: os escolhidos a dedo ou os 3 de maior alcance.
  if coalesce((m->>'conteudos')::boolean, true) and coalesce(k.show_top_posts, true) then
    with base as (
      select s.id, s.media_type, s.caption, s.thumbnail_url, s.metrics, s.posted_at,
             po.title, po.format
      from public.social_insights s
      left join public.posts po on po.id = s.post_id
      where s.user_id = dono and s.provider = 'instagram' and s.object_type = 'media' and s.crm_client_id is null
    ), escolhidos as (
      select b.*, e.ord from base b
      join jsonb_array_elements_text(coalesce(k.featured_post_ids, '[]'::jsonb)) with ordinality e(id, ord) on e.id = b.id::text
    ), lista as (
      select * from (select *, ord as ordem from escolhidos) x
      union all
      select * from (
        select b.*, null::bigint as ord, null::bigint as ordem from base b
        where not exists (select 1 from escolhidos)
          and b.posted_at >= now() - interval '90 days'
        order by coalesce((b.metrics->>'reach')::bigint, 0) desc limit 3
      ) y
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'title', coalesce(nullif(l.title, ''), nullif(left(coalesce(l.caption, ''), 60), ''), 'Publicação'),
      'format', coalesce(l.format, case l.media_type when 'VIDEO' then 'Reels' when 'CAROUSEL_ALBUM' then 'Carrossel' else 'Foto' end),
      'reach', coalesce((l.metrics->>'reach')::bigint, 0),
      'saves', coalesce((l.metrics->>'saved')::bigint, (l.metrics->>'saves')::bigint, 0),
      'thumbnail_url', l.thumbnail_url
    ) order by l.ordem nulls last, coalesce((l.metrics->>'reach')::bigint, 0) desc), '[]'::jsonb)
    into posts from (select * from lista limit 3) l;
  end if;

  r := jsonb_build_object(
    'nome', coalesce(nullif(trim(k.display_name), ''), p.name, 'Media kit'),
    'handle', (select '@' || c.username from public.social_connections c
                where c.user_id = dono and c.provider = 'instagram' and c.crm_client_id is null limit 1),
    'avatar_url', coalesce(k.avatar_url, p.avatar_url),
    'niche', coalesce(k.niche, p.niche, ''),
    'bio', coalesce(k.bio, p.bio, ''),
    'capa', capa,
    'accent', cor,
    'contato', k.contact,
    'cidades', case when coalesce((m->>'audiencia')::boolean, true) then k.cities end,
    'genero', case when coalesce((m->>'audiencia')::boolean, true) then k.gender end,
    'audiencia', case when coalesce((m->>'audiencia')::boolean, true) then k.audience end,
    'servicos', case when coalesce((m->>'valores')::boolean, true) then k.services end,
    'stats', st,
    'desempenho', des,
    'posts', coalesce(posts, '[]'::jsonb),
    'atualizado_em', atualizado,
    'versao', case when v.id is not null then v.nome end,
    -- 29/12/2026: marcas (só se o bloco estiver ligado) e a ordem dos blocos.
    'marcas', case when coalesce((m->>'marcas')::boolean, true) then coalesce(k.marcas, '[]'::jsonb) end,
    'ordem', case when jsonb_typeof(m->'ordem') = 'array' then m->'ordem' end
  );

  -- Conta a abertura (a dona olhando o próprio link não conta).
  if _contar and (auth.uid() is null or auth.uid() <> dono) then
    insert into public.media_kit_aberturas (user_id, versao_id) values (dono, v.id);
  end if;
  return r;
end $$;

revoke all on function public.media_kit_publico(text, text, boolean) from public;
grant execute on function public.media_kit_publico(text, text, boolean) to anon, authenticated;
