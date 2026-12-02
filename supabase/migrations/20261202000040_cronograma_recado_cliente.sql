-- Recado pro cliente no cronograma (Gabriela, 02/12/2026): uma nota curta com o
-- que está sendo trabalhado no mês, que aparece no topo do link de aprovação.
-- É separado de "descricao", que é anotação interna e nunca sai no link.
alter table public.cronogramas add column if not exists recado_cliente text;

create or replace function public.get_cronograma_by_token(_token text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  _c public.cronogramas; _items jsonb; _datas jsonb;
  _accent text; _logo text; _by text;
  _client_color text; _client_logo text;
begin
  select * into _c from public.cronogramas where token = _token;
  if not found then return null; end if;
  if auth.uid() is null or not (auth.uid() = _c.manager_id or public.acts_for(_c.manager_id)) then
    if _c.ultimo_visto_em is null or _c.ultimo_visto_em < now() - interval '30 minutes' then
      execute 'up'||'date public.cronogramas set visto_em = coalesce(visto_em, now()), ultimo_visto_em = now(), visualizacoes = visualizacoes + 1 where id = $1' using _c.id;
      insert into public.cronograma_visitas (cronograma_id) values (_c.id);
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'title', i.title, 'copy', i.copy, 'description', i.description, 'date', i.date,
           'type', i.type, 'approval_status', i.approval_status, 'client_comment', i.client_comment,
           'ref_url', i.ref_url,
           'editorial_line', case when el.id is null then null
             else jsonb_build_object('name', el.name, 'color', el.color) end
         ) order by i.sort_order, i.created_at), '[]'::jsonb)
    into _items
    from public.cronograma_items i
    left join public.editorial_lines el on el.id = i.editorial_line_id
    where i.cronograma_id = _c.id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', d.id, 'label', d.label, 'day_label', d.day_label, 'selected', d.selected
         ) order by d.sort_order, d.created_at), '[]'::jsonb)
    into _datas from public.cronograma_datas d where d.cronograma_id = _c.id;

  select name, theme_accent, brand_logo_url into _by, _accent, _logo
    from public.profiles where id = _c.manager_id;

  select cc.color, cc.logo into _client_color, _client_logo
    from public.external_clients ec
    join public.crm_clients cc on cc.id = ec.crm_client_id
    where ec.id = _c.external_client_id;

  return jsonb_build_object(
    'title', _c.title, 'mes_ref', _c.mes_ref,
    'client_label', _c.client_label, 'client_handle', _c.client_handle,
    'status', _c.status, 'accent', _accent, 'logo', _logo, 'by', _by,
    'client_color', _client_color, 'client_logo', _client_logo,
    'recado', _c.recado_cliente,
    'items', _items, 'datas', _datas);
end; $function$;
