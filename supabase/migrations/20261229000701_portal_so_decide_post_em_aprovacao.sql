-- Walter, 29/12/2026 (pente fino da social mídia, segurança).
-- O link do cliente só LISTA post pendente, em ajuste ou aprovado, mas as
-- funções de decisão aceitavam qualquer id de post do mesmo cliente: dava pra
-- aprovar um post que voltou pra produção ou jogar um já postado pra "ajuste".
-- token_allows_post fica como está (as leituras do portal também usam); a trava
-- de estado entra só nas quatro funções que decidem. Não mexe na RLS de posts.
create or replace function public.post_em_aprovacao(_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.posts p
    where p.id = _post_id
      and p.deleted_at is null
      and coalesce(p.is_draft, false) = false
      and coalesce(p.approval_status, 'pendente') in ('pendente', 'ajuste_solicitado', 'aprovado')
  );
$$;
revoke all on function public.post_em_aprovacao(uuid) from public, anon, authenticated;

create or replace function public.approve_post_by_token(_token text, _post_id uuid, _comment text default null::text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_manager uuid; v_client uuid; v_nota text;
begin
  if not public.token_allows_post(_token, _post_id) then raise exception 'fora do periodo'; end if;
  if not public.post_em_aprovacao(_post_id) then raise exception 'post_fora_da_aprovacao'; end if;
  select t.manager_id, t.external_client_id into v_manager, v_client
  from public.approval_tokens t
  where t.token = _token and t.active = true
    and (t.expires_at is null or t.expires_at > now())
    and public.has_module('aprovapost_externo', t.manager_id);
  if v_manager is null then raise exception 'invalid_token'; end if;
  update public.posts
     set approval_status = 'aprovado', approval_updated_at = now(),
         approval_stages = case when approval_stages is not null
           then '{"tema":"aprovado","conteudo":"aprovado","midia":"aprovado","legenda":"aprovado"}'::jsonb
           else approval_stages end
   where id = _post_id and external_client_id = v_client and user_id = v_manager;
  if not found then raise exception 'post_not_found'; end if;

  v_nota := coalesce(trim(_comment), '');
  if v_nota <> '' then
    insert into public.post_approval_comments(post_id, author_id, author_role, content)
    values (_post_id, null, 'cliente_externo_aprovacao', left(v_nota, 280));
  end if;
end; $function$;

create or replace function public.request_adjustment_by_token(_token text, _post_id uuid, _comment text, _midia_indice integer default null::integer, _ancora_x numeric default null::numeric, _ancora_y numeric default null::numeric, _ancora_seg numeric default null::numeric)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_manager uuid; v_client uuid;
begin
  if not public.token_allows_post(_token, _post_id) then raise exception 'fora do periodo'; end if;
  if not public.post_em_aprovacao(_post_id) then raise exception 'post_fora_da_aprovacao'; end if;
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

create or replace function public.approve_stage_by_token(_token text, _post_id uuid, _stage text, _comment text default null::text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_manager uuid; v_client uuid; v_stages jsonb; v_overall text; v_label text; v_nota text;
begin
  if not public.token_allows_post(_token, _post_id) then raise exception 'fora do periodo'; end if;
  if not public.post_em_aprovacao(_post_id) then raise exception 'post_fora_da_aprovacao'; end if;
  if _stage not in ('tema','conteudo','midia','legenda') then raise exception 'invalid_stage'; end if;
  select t.manager_id, t.external_client_id into v_manager, v_client
  from public.approval_tokens t
  where t.token = _token and t.active = true
    and (t.expires_at is null or t.expires_at > now())
    and public.has_module('aprovapost_externo', t.manager_id);
  if v_manager is null then raise exception 'invalid_token'; end if;

  select jsonb_set(coalesce(approval_stages,'{}'::jsonb), array[_stage], '"aprovado"'::jsonb)
    into v_stages
  from public.posts where id = _post_id and external_client_id = v_client and user_id = v_manager;
  if v_stages is null then raise exception 'post_not_found'; end if;

  if (v_stages->>'tema'='aprovado' and v_stages->>'conteudo'='aprovado'
      and v_stages->>'midia'='aprovado' and v_stages->>'legenda'='aprovado')
    then v_overall := 'aprovado';
  elsif (v_stages->>'tema'='ajuste_solicitado' or v_stages->>'conteudo'='ajuste_solicitado'
      or v_stages->>'midia'='ajuste_solicitado' or v_stages->>'legenda'='ajuste_solicitado')
    then v_overall := 'ajuste_solicitado';
  else v_overall := 'pendente';
  end if;

  update public.posts set approval_stages = v_stages, approval_status = v_overall, approval_updated_at = now()
   where id = _post_id and external_client_id = v_client and user_id = v_manager;

  v_nota := coalesce(trim(_comment), '');
  if v_nota <> '' then
    v_label := case _stage when 'tema' then 'Tema' when 'conteudo' then 'Conteúdo' when 'midia' then 'Mídia' else 'Legenda' end;
    insert into public.post_approval_comments(post_id, author_id, author_role, content)
    values (_post_id, null, 'cliente_externo_aprovacao', '['||v_label||'] '||left(v_nota, 280));
  end if;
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
  if not public.post_em_aprovacao(_post_id) then raise exception 'post_fora_da_aprovacao'; end if;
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
