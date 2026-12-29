-- O PUSH LEVA O ID DO AVISO (Walter, 29/12/2026)
-- Lido e não lido não funcionava na prática: 1773 avisos, 43 lidos. Tocar no
-- push abria a tela mas a linha do sino continuava como nova. Agora o gatilho
-- manda também o id da linha (notif_id). O app já marca como lido pelo link do
-- aviso; quando o send-push repassar o notif_id, marca a linha exata.
--
-- Mesmo corpo de 20260928000005 (segredo lido do cofre), só com o campo novo.
-- Trava de segurança: se o segredo ainda não estiver no cofre, não troca a
-- função, pra não derrubar o push de quem está com a versão antiga.
-- Idempotente.

do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'internal_push_secret') then
    raise notice 'internal_push_secret nao esta no cofre; notify_push_on_insert fica como esta';
    return;
  end if;

  execute $f$
    create or replace function public.notify_push_on_insert()
    returns trigger language plpgsql security definer set search_path = public as $b$
    begin
      -- Preferência da pessoa: categoria desligada não vira push (o sino segue).
      if not public.quer_push(new.user_id, new.type) then
        return new;
      end if;
      perform net.http_post(
        url := 'https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/send-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-internal-secret',
          (select decrypted_secret from vault.decrypted_secrets where name = 'internal_push_secret' limit 1)),
        body := jsonb_build_object(
          'user_id', new.user_id,
          'title', coalesce(new.title, 'Cria'),
          'message', coalesce(new.description, new.title, ''),
          'url', coalesce(new.link, '/app'),
          'notif_id', new.id));
      return new;
    exception when others then
      -- Push nunca pode impedir a notificação de entrar no sino.
      return new;
    end $b$;
  $f$;
end $$;
