-- E-mail "Tendências da semana" pra base toda (Walter, 29/11/2026: "criar um
-- email marketing amanhã para todos os cadastros da base").
-- Envio único da edição de 30/11/2026 às 9h de Brasília (12h UTC). O próprio
-- agendamento se apaga depois de rodar, senão o cron repetiria todo 30/11.
-- O segredo vem do cofre, como nos outros robôs: ninguém vê o valor.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'cria-email-tendencias-2026-11-30') then
    perform cron.unschedule('cria-email-tendencias-2026-11-30');
  end if;
  perform cron.schedule(
    'cria-email-tendencias-2026-11-30',
    '0 12 30 11 *',
    $cmd$
    select net.http_post(
      url := 'https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/email-tendencias-semana',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_push_secret')),
      body := '{}'::jsonb);
    select cron.unschedule('cria-email-tendencias-2026-11-30');
    $cmd$
  );
end $$;
