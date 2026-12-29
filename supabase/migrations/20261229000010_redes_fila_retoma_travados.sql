-- Walter, 29/12/2026: publicação que ficava "Enviando" pra sempre.
--
-- O robô só pegava linha "na_fila". Se a função morria no meio do envio (tempo
-- esgotado, queda do servidor), a linha ficava em "publicando" e ninguém mais
-- olhava pra ela: a tela travava os botões e o post nunca saía nem dava erro.
--
-- Agora:
-- 1. redes_pegar_da_fila também retoma linha parada em "publicando" há mais de
--    15 minutos (mesmo prazo que o "Publicar agora" já usava em
--    redes_travar_publicacao). Cada gravação do envio renova o updated_at, e
--    nenhuma rodada dura 15 minutos, então envio vivo não é retomado.
--    A função redes-publicar confere antes se o vídeo já subiu (publish_id do
--    TikTok e sessão do YouTube guardados logo no início do envio) e desiste
--    com aviso se a mesma linha travar várias vezes.
-- 2. O robô de cada minuto passa a ser chamado também quando só existe linha
--    travada (antes ele nem acordava nesse caso).
--
-- Mesma assinatura e mesmo retorno: create or replace basta.

create or replace function public.redes_pegar_da_fila()
returns uuid language plpgsql security definer set search_path = public as $$
declare _id uuid;
begin
  select pp.id into _id
    from public.post_publicacoes pp
    join public.posts p on p.id = pp.post_id and p.deleted_at is null
   where pp.rede in ('tiktok', 'youtube', 'linkedin')
     and ((pp.status = 'na_fila' and public.redes_hora_de_sair(pp) <= now())
          or (pp.status = 'publicando' and pp.updated_at < now() - interval '15 minutes'))
   order by public.redes_hora_de_sair(pp) nulls first
   limit 1
   for update of pp skip locked;
  if _id is null then return null; end if;
  update public.post_publicacoes
     set status = 'publicando', tentativas = tentativas + 1, erro = null, updated_at = now()
   where id = _id;
  return _id;
end $$;
revoke all on function public.redes_pegar_da_fila() from public, anon, authenticated;
grant execute on function public.redes_pegar_da_fila() to service_role;

-- Robô de cada minuto: acorda também pra linha travada em "publicando".
do $$
begin
  perform cron.unschedule('cria-redes-publicar-fila');
exception when others then null;
end $$;
select cron.schedule('cria-redes-publicar-fila', '* * * * *', $c$
  select net.http_post(
    url := 'https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/redes-publicar',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-internal-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'internal_push_secret' limit 1)),
    body := '{"fila": true}'::jsonb)
  -- Só chama quando tem algo vencido, processando ou travado.
  where exists (
    select 1 from public.post_publicacoes pp
     where pp.rede in ('tiktok', 'youtube', 'linkedin')
       and ((pp.status = 'na_fila' and public.redes_hora_de_sair(pp) <= now())
            or (pp.status = 'processando' and pp.updated_at < now() - interval '1 minute')
            or (pp.status = 'publicando' and pp.updated_at < now() - interval '15 minutes')));
$c$);

notify pgrst, 'reload schema';
