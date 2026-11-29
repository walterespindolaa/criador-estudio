-- LINK DA ENTREGA FICA NO CARD (Gabriela, 29/11/2026: "quando a pessoa entrega
-- com o link, o link deve ficar registrado no card. pode ser nesse campo, ai se
-- tiver mais de um, fica mais de um").
-- O parceiro_marcar já gravava o link como comentário "Entrega: <link>" no chat.
-- Agora também acrescenta o link em posts.drive_folder_url, um link por linha
-- (mesmo formato de refLinks no front). Link repetido não entra de novo.
-- Mantém assinatura e retorno: create or replace basta.
create or replace function public.parceiro_marcar(_post_id uuid, _status text, _link text default null::text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare _limpo text;
begin
  if not public.parceiro_tem_o_card(_post_id) then
    raise exception 'sem acesso a este card';
  end if;
  if _status not in ('aguardando', 'em_producao', 'entregue') then
    raise exception 'status de produção inválido: %', _status;
  end if;
  update public.posts
     set producao_status = _status,
         producao_impedimento = case when _status in ('aguardando', 'entregue') then null else producao_impedimento end
   where id = _post_id;

  _limpo := btrim(coalesce(_link, ''));
  if _status = 'entregue' and _limpo <> '' then
    if _limpo !~* '^https?://' then
      raise exception 'link de entrega inválido';
    end if;
    insert into public.post_approval_comments (post_id, content, author_role)
    values (_post_id, left('Entrega: ' || _limpo, 4000), 'parceiro');
    update public.posts
       set drive_folder_url = case
             when coalesce(btrim(drive_folder_url), '') = '' then _limpo
             when _limpo = any (regexp_split_to_array(drive_folder_url, '\s*[\r\n]+\s*')) then drive_folder_url
             else btrim(drive_folder_url) || E'\n' || _limpo
           end
     where id = _post_id;
  end if;
end; $function$;

-- Entregas antigas com link: leva o link pra pasta do Drive do post.
-- Só acrescenta, nunca apaga o que já está no campo.
with links as (
  select c.post_id, (regexp_match(c.content, '^Entrega: (https?://\S+)'))[1] as link, min(c.created_at) as em
    from public.post_approval_comments c
   where c.author_role = 'parceiro' and c.content ~ '^Entrega: https?://'
   group by 1, 2
), novos as (
  select l.post_id, string_agg(l.link, E'\n' order by l.em) as txt
    from links l
    join public.posts p on p.id = l.post_id
   where not (l.link = any (regexp_split_to_array(coalesce(p.drive_folder_url, ''), '\s*[\r\n]+\s*')))
   group by l.post_id
)
update public.posts p
   set drive_folder_url = case when coalesce(btrim(p.drive_folder_url), '') = '' then n.txt
                               else btrim(p.drive_folder_url) || E'\n' || n.txt end
  from novos n
 where n.post_id = p.id;
