-- O CLIENTE APROVA MATERIAL NO LINK DE PEDIDOS (Gabriela pediu, Walter aprovou o
-- plano em 02/12/2026). No /materiais/<token>, além de pedir, o cliente vê o
-- que está "Em aprovação" (só a entrega mais recente) e aprova (comentário
-- opcional) ou pede ajuste (texto obrigatório).
--   · Aprovar leva pra etapa NOVA "aprovado" (entre em_aprovacao e finalizado).
--   · Ajuste leva pra "ajuste" e NÃO vai pro parceiro: a social mídia decide.
--   · A resposta fica no material (cliente_resposta) e na conversa (papel
--     "cliente", que o parceiro não vê). A social mídia recebe aviso e push.
-- Mesmo token do link de aprovação, nenhuma tabela nova, RLS intacta.

-- 1. Resposta do cliente guardada no próprio material.
alter table public.client_materials add column if not exists cliente_resposta jsonb;

-- 2. A conversa do material aceita a fala do cliente.
alter table public.material_comments drop constraint if exists material_comments_author_role_check;
alter table public.material_comments add constraint material_comments_author_role_check
  check (author_role = any (array['social_media'::text, 'parceiro'::text, 'cliente'::text]));

-- 3. O parceiro não vê o que o cliente escreveu (a social mídia repassa se quiser).
create or replace function public.material_abrir(_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  _m public.client_materials%rowtype;
  _papel text;
begin
  select * into _m from public.client_materials where id = _id;
  if not found then raise exception 'sem_acesso'; end if;
  if public.acts_for(_m.manager_id) then _papel := 'agencia';
  elsif public.parceiro_tem_o_material(_id) then _papel := 'parceiro';
  else raise exception 'sem_acesso'; end if;

  return jsonb_build_object(
    'id', _m.id,
    'papel', _papel,
    'titulo', _m.title,
    'briefing', _m.description,
    'copy', _m.copy_texto,
    'tipo', _m.kind,
    'status', _m.status,
    'producao_status', coalesce(_m.producao_status, 'aguardando'),
    'prazo_producao', _m.prazo_producao,
    'data_cliente', _m.due_date,
    'cache', _m.cache_parceiro,
    'revisoes', coalesce(_m.revisoes, 0),
    'entregue_em', _m.entregue_em,
    'anexos', coalesce(_m.attachments, '[]'::jsonb),
    'entregas', coalesce(_m.entregas, '[]'::jsonb),
    'assignee_id', _m.assignee_id,
    'parceiro_nome', (select coalesce(nullif(mm.name, ''), 'Parceiro') from public.manager_members mm
                       where mm.manager_id = _m.manager_id and mm.member_id = _m.assignee_id limit 1),
    'agencia_nome', (select coalesce(p.name, 'Agência') from public.profiles p where p.id = _m.manager_id),
    'cliente_nome', coalesce(
        (select nullif(btrim(cc.name), '') from public.crm_clients cc where cc.id = _m.crm_client_id),
        (select ec.name from public.external_clients ec where ec.id = _m.external_client_id),
        'Cliente'),
    'cliente_cor', coalesce(
        (select cc.color from public.crm_clients cc where cc.id = _m.crm_client_id),
        (select ec.brand_color from public.external_clients ec where ec.id = _m.external_client_id)),
    'cliente_logo', coalesce(
        (select cc.logo from public.crm_clients cc where cc.id = _m.crm_client_id),
        (select ec.logo_url from public.external_clients ec where ec.id = _m.external_client_id)),
    'comentarios', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'papel', c.author_role, 'texto', c.content, 'em', c.created_at)
             order by c.created_at)
        from public.material_comments c
       where c.material_id = _id
         and (_papel = 'agencia' or c.author_role <> 'cliente')), '[]'::jsonb)
  );
end; $function$;

-- 4. O que o cliente tem pra aprovar (só a rodada mais recente da entrega).
create or replace function public.materiais_pra_aprovar_por_token(_token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  _ec public.external_clients%rowtype;
  _res jsonb;
begin
  select ec.* into _ec
    from public.approval_tokens t
    join public.external_clients ec on ec.id = t.external_client_id
   where t.token = _token and t.active = true
     and (t.expires_at is null or t.expires_at > now())
   limit 1;
  if _ec.id is null then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(x order by x->>'atualizado' desc), '[]'::jsonb) into _res from (
    select jsonb_build_object(
      'id', m.id, 'titulo', m.title, 'tipo', m.kind, 'atualizado', m.updated_at, 'prazo', m.due_date,
      'anexos', coalesce(m.attachments, '[]'::jsonb),
      'entrega', coalesce((
        select jsonb_agg(e) from jsonb_array_elements(coalesce(m.entregas, '[]'::jsonb)) e
         where coalesce((e->>'rodada')::int, 0) = (
           select coalesce(max(coalesce((e2->>'rodada')::int, 0)), 0)
             from jsonb_array_elements(coalesce(m.entregas, '[]'::jsonb)) e2)
      ), '[]'::jsonb)
    ) as x
      from public.client_materials m
     where m.status = 'em_aprovacao'
       and m.manager_id = _ec.manager_id
       and (m.external_client_id = _ec.id or (_ec.crm_client_id is not null and m.crm_client_id = _ec.crm_client_id))
  ) s;
  return _res;
end $$;

-- 5. A resposta do cliente: aprovar (comentário opcional) ou pedir ajuste (texto obrigatório).
create or replace function public.responder_material_por_token(_token text, _material_id uuid, _acao text, _texto text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  _ec public.external_clients%rowtype;
  _m public.client_materials%rowtype;
  _t text := btrim(coalesce(_texto, ''));
  _link text;
begin
  if _acao not in ('aprovar', 'ajuste') then raise exception 'acao_invalida'; end if;
  if _acao = 'ajuste' and _t = '' then raise exception 'ajuste_sem_texto'; end if;

  select ec.* into _ec
    from public.approval_tokens t
    join public.external_clients ec on ec.id = t.external_client_id
   where t.token = _token and t.active = true
     and (t.expires_at is null or t.expires_at > now())
   limit 1;
  if _ec.id is null then raise exception 'link_invalido'; end if;

  select * into _m from public.client_materials m
   where m.id = _material_id
     and m.manager_id = _ec.manager_id
     and (m.external_client_id = _ec.id or (_ec.crm_client_id is not null and m.crm_client_id = _ec.crm_client_id))
   for update;
  if _m.id is null then raise exception 'sem_acesso'; end if;
  if _m.status <> 'em_aprovacao' then raise exception 'ja_respondido'; end if;

  update public.client_materials
     set status = case when _acao = 'aprovar' then 'aprovado' else 'ajuste' end,
         cliente_resposta = jsonb_build_object('acao', _acao, 'texto', nullif(_t, ''), 'em', now())
   where id = _m.id;

  if _acao = 'ajuste' or _t <> '' then
    insert into public.material_comments (material_id, author_id, author_role, content)
    values (_m.id, null, 'cliente',
            left(case when _acao = 'aprovar' then 'Aprovado pelo cliente: ' || _t else 'Ajuste pedido pelo cliente: ' || _t end, 4000));
  end if;

  _link := case when _m.crm_client_id is not null
                then '/socialmidia/clientes/' || _m.crm_client_id::text || '/materiais?material=' || _m.id::text
                else '/socialmidia/clientes' end;
  insert into public.notifications (user_id, type, title, description, link)
  values (_m.manager_id, 'comentario_cliente',
          case when _acao = 'aprovar' then coalesce(nullif(btrim(_ec.name), ''), 'Cliente') || ' aprovou: ' || _m.title
               else coalesce(nullif(btrim(_ec.name), ''), 'Cliente') || ' pediu ajuste: ' || _m.title end,
          left(coalesce(nullif(_t, ''), 'Sem comentário.'), 140), _link);

  return jsonb_build_object('ok', true, 'status', case when _acao = 'aprovar' then 'aprovado' else 'ajuste' end);
end $$;

revoke all on function public.materiais_pra_aprovar_por_token(text) from public;
revoke all on function public.responder_material_por_token(text, uuid, text, text) from public;
grant execute on function public.materiais_pra_aprovar_por_token(text) to anon, authenticated;
grant execute on function public.responder_material_por_token(text, uuid, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
