-- FIGURINHAS NO LINK DE STORIES (Walter, 14/12/2026: "Sim, liga")
-- A migration 20261029000005 nunca chegou em produção. Sem ela, salvar as
-- opções do story jogava fora a figurinha (link, enquete, caixinha, música,
-- local) e o cliente não via nenhuma. Aqui entram as duas partes que faltavam
-- pra isso: salvar e mostrar. Mostrar agora respeita o escopo e o período do
-- link. O aviso "Hora de postar pelo celular" daquela migration fica de fora:
-- muda notificação e não foi pedido.

create or replace function public.ig_salvar_opcoes(_post_id uuid, _opcoes jsonb)
returns jsonb
language plpgsql security definer
set search_path to 'public'
as $function$
declare
  _o jsonb := coalesce(_opcoes, '{}'::jsonb);
  _limpo jsonb := '{}'::jsonb;
  _collab jsonb;
  _tags jsonb;
  _f jsonb := '{}'::jsonb;
  _fi jsonb := case when jsonb_typeof(_o->'figurinhas') = 'object' then _o->'figurinhas' else '{}'::jsonb end;
  _ops jsonb;
begin
  if auth.uid() is null then raise exception 'sem sessão'; end if;
  perform 1 from public.ig_conexao_do_post(_post_id);
  select coalesce(jsonb_agg(v), '[]'::jsonb) into _collab from (
    select distinct lower(regexp_replace(btrim(x), '^@', '')) v
      from jsonb_array_elements_text(case when jsonb_typeof(_o->'collaborators') = 'array' then _o->'collaborators' else '[]'::jsonb end) x
     where regexp_replace(btrim(x), '^@', '') ~ '^[A-Za-z0-9._]{1,30}$'
  ) s;
  if jsonb_array_length(_collab) > 3 then raise exception 'Collab aceita até 3 perfis.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'username', lower(regexp_replace(btrim(t->>'username'), '^@', '')),
           'x', least(1, greatest(0, coalesce((t->>'x')::numeric, 0.5))),
           'y', least(1, greatest(0, coalesce((t->>'y')::numeric, 0.5))))), '[]'::jsonb)
    into _tags
    from jsonb_array_elements(case when jsonb_typeof(_o->'user_tags') = 'array' then _o->'user_tags' else '[]'::jsonb end) t
   where regexp_replace(btrim(coalesce(t->>'username', '')), '^@', '') ~ '^[A-Za-z0-9._]{1,30}$';
  if jsonb_array_length(_tags) > 20 then raise exception 'Dá pra marcar até 20 pessoas.'; end if;
  _limpo := jsonb_build_object('collaborators', _collab, 'user_tags', _tags);
  if nullif(btrim(coalesce(_o->>'alt_text', '')), '') is not null then
    _limpo := _limpo || jsonb_build_object('alt_text', left(btrim(_o->>'alt_text'), 1000));
  end if;
  if _o->>'trial' in ('MANUAL', 'SS_PERFORMANCE') then
    _limpo := _limpo || jsonb_build_object('trial', _o->>'trial');
  end if;
  if jsonb_typeof(_o->'share_to_feed') = 'boolean' then
    _limpo := _limpo || jsonb_build_object('share_to_feed', (_o->>'share_to_feed')::boolean);
  end if;
  if jsonb_typeof(_o->'musica_celular') = 'boolean' then
    _limpo := _limpo || jsonb_build_object('musica_celular', (_o->>'musica_celular')::boolean);
  end if;
  if jsonb_typeof(_o->'pelo_celular') = 'boolean' then
    _limpo := _limpo || jsonb_build_object('pelo_celular', (_o->>'pelo_celular')::boolean);
  end if;

  -- Figurinhas do story: só texto curto e link http(s).
  if nullif(btrim(coalesce(_fi->'link'->>'url', '')), '') is not null then
    if btrim(_fi->'link'->>'url') !~* '^https?://' and btrim(_fi->'link'->>'url') !~* '^[a-z0-9.-]+\.[a-z]{2,}' then
      raise exception 'O link da figurinha precisa ser um endereço (ex.: wa.me/5547...).';
    end if;
    _f := _f || jsonb_build_object('link', jsonb_build_object(
      'url', left(btrim(_fi->'link'->>'url'), 500),
      'texto', left(btrim(coalesce(_fi->'link'->>'texto', '')), 40)));
  end if;
  if nullif(btrim(coalesce(_fi->'enquete'->>'pergunta', '')), '') is not null then
    select coalesce(jsonb_agg(left(btrim(x), 40)), '[]'::jsonb) into _ops
      from (select x from jsonb_array_elements_text(case when jsonb_typeof(_fi->'enquete'->'opcoes') = 'array' then _fi->'enquete'->'opcoes' else '[]'::jsonb end) x
             where btrim(x) <> '' limit 4) s;
    _f := _f || jsonb_build_object('enquete', jsonb_build_object('pergunta', left(btrim(_fi->'enquete'->>'pergunta'), 120), 'opcoes', _ops));
  end if;
  if nullif(btrim(coalesce(_fi->'caixinha'->>'pergunta', '')), '') is not null then
    _f := _f || jsonb_build_object('caixinha', jsonb_build_object('pergunta', left(btrim(_fi->'caixinha'->>'pergunta'), 120)));
  end if;
  if nullif(btrim(coalesce(_fi->'musica'->>'nome', '')), '') is not null then
    _f := _f || jsonb_build_object('musica', jsonb_build_object('nome', left(btrim(_fi->'musica'->>'nome'), 120)));
  end if;
  if nullif(btrim(coalesce(_fi->'local'->>'nome', '')), '') is not null then
    _f := _f || jsonb_build_object('local', jsonb_build_object('nome', left(btrim(_fi->'local'->>'nome'), 120)));
  end if;
  if _f <> '{}'::jsonb then
    _limpo := _limpo || jsonb_build_object('figurinhas', _f, 'pelo_celular', true);
  end if;

  update public.posts set ig_opcoes = _limpo where id = _post_id;
  return _limpo;
end $function$;

create or replace function public.story_figurinhas_by_token(_token text)
returns table(post_id uuid, scheduled_time text, figurinhas jsonb)
language sql stable security definer
set search_path to 'public'
as $function$
  select p.id, left(p.scheduled_time::text, 5), coalesce(p.ig_opcoes->'figurinhas', '{}'::jsonb)
    from public.approval_tokens t
    join public.posts p on p.external_client_id = t.external_client_id and p.user_id = t.manager_id
   where t.token = _token and t.active = true and t.escopo = 'stories'
     and (t.expires_at is null or t.expires_at > now())
     and public.has_module('aprovapost_externo', t.manager_id)
     and public.formato_no_escopo(p.format, 'stories')
     and p.approval_status in ('pendente', 'ajuste_solicitado', 'aprovado')
     and p.deleted_at is null
     and (t.period_start is null or t.period_end is null
          or p.scheduled_date between t.period_start and t.period_end);
$function$;
revoke all on function public.story_figurinhas_by_token(text) from public;
grant execute on function public.story_figurinhas_by_token(text) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
