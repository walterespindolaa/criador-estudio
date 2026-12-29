-- Walter, 29/12/2026 (pente fino da social mídia, segurança).
-- O pedido de material pelo link do cliente não tinha teto por dia nem corte de
-- tamanho, e guardava o anexo do jeito que o navegador mandava (qualquer campo,
-- qualquer endereço). Agora: até 20 pedidos por dia por cliente (mesmo teto das
-- ideias), título e descrição cortados, e do anexo só entram os campos que a
-- tela usa, com endereço http(s).
create or replace function public.request_material_by_token(_token text, _title text, _description text, _kind text default 'arte_avulsa'::text, _due_date date default null::date, _attachments jsonb default '[]'::jsonb)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _mgr uuid; _crm uuid; _ec uuid; _cname text; _id uuid; _k text; _prazo date; _anexos jsonb; _titulo text;
begin
  select ec.manager_id, ec.crm_client_id, ec.id, coalesce(ec.name, 'O cliente')
    into _mgr, _crm, _ec, _cname
  from public.approval_tokens t
  join public.external_clients ec on ec.id = t.external_client_id
  where t.token = _token and t.active = true
    and (t.expires_at is null or t.expires_at > now())
  limit 1;

  if _mgr is null then
    raise exception 'Link invalido ou expirado';
  end if;
  _titulo := left(btrim(coalesce(_title, '')), 200);
  if _titulo = '' then
    raise exception 'Titulo obrigatorio';
  end if;

  if (select count(*) from public.client_materials m
       where m.external_client_id = _ec and m.requested_by = 'cliente'
         and m.created_at > now() - interval '1 day') >= 20 then
    raise exception 'limite_do_dia';
  end if;

  _k := lower(coalesce(_kind, 'arte_avulsa'));
  if _k not in ('apresentacao','flyer','arte_avulsa','post_carrossel','logo','outro') then
    _k := 'outro';
  end if;

  -- Sem data, o prazo e o proprio dia do pedido (hora de Brasilia): assim o
  -- pedido SEMPRE aparece na Agenda, e a social midia decide se empurra.
  _prazo := greatest(coalesce(_due_date, (now() at time zone 'America/Sao_Paulo')::date),
                     (now() at time zone 'America/Sao_Paulo')::date);

  -- No maximo 5 anexos, so com os campos que a tela le e endereco http(s).
  _anexos := case
    when jsonb_typeof(coalesce(_attachments, '[]'::jsonb)) = 'array'
      then (select coalesce(jsonb_agg(jsonb_build_object(
                'kind', case when x->>'kind' = 'drive' then 'drive' else 'file' end,
                'name', left(coalesce(x->>'name', 'Anexo'), 160),
                'url', x->>'url',
                'path', left(x->>'path', 400),
                'type', left(x->>'type', 100),
                'size', case when jsonb_typeof(x->'size') = 'number' then x->'size' else 'null'::jsonb end)), '[]'::jsonb)
              from (select x from jsonb_array_elements(_attachments) x
                     where jsonb_typeof(x) = 'object' and x->>'url' ~* '^https?://' and length(x->>'url') <= 2000
                     limit 5) s)
    else '[]'::jsonb
  end;

  insert into public.client_materials
    (manager_id, crm_client_id, external_client_id, title, description, kind, status,
     requested_by, due_date, attachments)
  values
    (_mgr, _crm, _ec, _titulo, nullif(left(btrim(coalesce(_description,'')), 4000), ''), _k, 'solicitado',
     'cliente', _prazo, _anexos)
  returning id into _id;

  insert into public.notifications (user_id, type, title, description, link)
  values (_mgr, 'material', 'Novo pedido de material',
          _cname || ' pediu: ' || _titulo || ' (pra ' || to_char(_prazo, 'DD/MM') || ')',
          case when _crm is not null
               then '/socialmidia/clientes/' || _crm::text || '/materiais'
               else '/socialmidia/clientes' end);

  return _id;
end; $function$;
