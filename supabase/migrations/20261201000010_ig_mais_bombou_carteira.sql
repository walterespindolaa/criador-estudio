-- O QUE MAIS BOMBOU NA CARTEIRA (Walter, 01/12/2026, mockup aprovado do Início
-- da social mídia, "Pode construir"). Os posts do Instagram de maior alcance de
-- todos os clientes da social mídia num período (o Início pede 30 dias).
-- Mesma regra de conexão do ig_relatorio_cliente: primeiro a conexão feita pela
-- agência pro cliente; senão a conta Cria do próprio cliente, só com vínculo
-- ativo aceito por ele (acts_for_cria_owner). Só lê; não mexe em RLS de nada.

create or replace function public.ig_mais_bombou_carteira(_since timestamptz, _limite int default 3)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  _res jsonb;
begin
  with clientes as (
    select c.id, coalesce(nullif(trim(c.display_name), ''), c.name) as nome, c.cria_owner_id
      from public.crm_clients c
     where c.deleted_at is null
       and public.acts_for(c.manager_id)
  ),
  conexao as (
    select cl.id as cliente_id, cl.nome, x.user_id as conta, x.crm as crm
      from clientes cl
      cross join lateral (
        select sc.user_id, sc.crm_client_id as crm
          from public.social_connections sc
         where sc.provider = 'instagram' and sc.crm_client_id = cl.id
         order by sc.updated_at desc nulls last limit 1
      ) x
    union all
    select cl.id, cl.nome, sc.user_id, null::uuid
      from clientes cl
      join public.social_connections sc
        on sc.provider = 'instagram' and sc.user_id = cl.cria_owner_id and sc.crm_client_id is null
     where cl.cria_owner_id is not null
       and public.acts_for_cria_owner(cl.cria_owner_id)
       and not exists (
         select 1 from public.social_connections s2
          where s2.provider = 'instagram' and s2.crm_client_id = cl.id
       )
  ),
  posts as (
    select cx.cliente_id, cx.nome, i.media_type, i.caption, i.permalink, i.thumbnail_url, i.posted_at, i.metrics,
           p.title as linked_title,
           coalesce((i.metrics->>'reach')::numeric, 0) as alcance
      from conexao cx
      join public.social_insights i
        on i.user_id = cx.conta and i.provider = 'instagram' and i.object_type = 'media'
       and i.crm_client_id is not distinct from cx.crm
       and i.posted_at >= _since
      left join public.posts p on p.id = i.post_id and p.deleted_at is null
  )
  select coalesce(jsonb_agg(to_jsonb(t) order by t.alcance desc), '[]'::jsonb) into _res
    from (select * from posts order by alcance desc limit greatest(1, least(_limite, 10))) t;
  return _res;
end $$;

revoke all on function public.ig_mais_bombou_carteira(timestamptz, int) from public, anon;
grant execute on function public.ig_mais_bombou_carteira(timestamptz, int) to authenticated;

notify pgrst, 'reload schema';
