-- Ideias do cliente pelo link de aprovação (Gabriela, 02/12/2026: "ter um campo
-- onde ele deixa a sugestão, tem alguma ideia diferente deixe aqui embaixo").
-- Não nasce tabela nova: creative_ideas já é o banco de ideias por cliente e já
-- sabe virar post ou item do cronograma. Estas entram com source 'cliente_link'.
-- Vale pro link do cronograma e pro link de aprovação dos posts.
create or replace function public.enviar_ideia_por_token(_token text, _texto text, _link text default null)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  _mgr uuid; _crm uuid; _nome text;
  _t text := left(btrim(coalesce(_texto, '')), 2000);
  _ref text := left(btrim(coalesce(_link, '')), 500);
  _linha text;
begin
  if length(_t) < 3 then raise exception 'ideia_vazia'; end if;

  select c.manager_id, coalesce(c.crm_client_id, ec.crm_client_id),
         coalesce(nullif(btrim(ec.name), ''), nullif(btrim(c.client_label), ''), 'Cliente')
    into _mgr, _crm, _nome
    from public.cronogramas c
    left join public.external_clients ec on ec.id = c.external_client_id
   where c.token = _token
   limit 1;

  if _mgr is null then
    select ec.manager_id, ec.crm_client_id, coalesce(nullif(btrim(ec.name), ''), 'Cliente')
      into _mgr, _crm, _nome
      from public.approval_tokens t
      join public.external_clients ec on ec.id = t.external_client_id
     where t.token = _token and t.active = true
       and (t.expires_at is null or t.expires_at > now())
     limit 1;
  end if;
  if _mgr is null then raise exception 'link_invalido'; end if;

  -- O link é público: sem teto, um robô enchia o banco e o sino da social mídia.
  if (select count(*) from public.creative_ideas i
       where i.manager_id = _mgr and i.crm_client_id is not distinct from _crm
         and i.source = 'cliente_link' and i.created_at > now() - interval '1 day') >= 20 then
    raise exception 'limite_do_dia';
  end if;

  -- A primeira linha vira o título; o texto inteiro só se repete embaixo quando não coube.
  _linha := left(btrim(split_part(_t, E'\n', 1)), 140);
  insert into public.creative_ideas (manager_id, crm_client_id, source, title, rationale, ref_url, status)
  values (_mgr, _crm, 'cliente_link', _linha, case when _linha <> _t then _t end,
          case when _ref ~* '^https?://' then _ref end, 'novo');

  -- Sem ficha ligada não existe aba de ideias: aí o aviso leva o texto inteiro.
  insert into public.notifications (user_id, type, title, description, link)
  values (_mgr, 'comentario_cliente', _nome || ' mandou uma ideia',
          case when _crm is null then _t else left(_t, 140) end,
          case when _crm is not null then '/socialmidia/clientes/' || _crm::text || '/ideias?fonte=cliente'
               else '/socialmidia/aprovacoes' end);
  return true;
end; $function$;

revoke all on function public.enviar_ideia_por_token(text, text, text) from public;
grant execute on function public.enviar_ideia_por_token(text, text, text) to anon, authenticated;
