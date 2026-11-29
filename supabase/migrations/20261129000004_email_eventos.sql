-- O que aconteceu com cada e-mail (Walter, 29/11/2026: "Sim, mede os e-mails").
-- O log do Cria só dizia "enviado". Esta tabela guarda o último evento que o
-- Resend registrou pra cada e-mail: entregue, aberto, clicado, devolvido ou
-- marcado como spam. Quem preenche é a função email-eventos-sync.
-- Só o robô (service_role) lê e escreve: RLS ligada e nenhuma policy.

create table if not exists public.email_eventos (
  resend_id text primary key,
  para text not null,
  assunto text not null default '',
  enviado_em timestamptz not null,
  ultimo_evento text not null,
  atualizado_em timestamptz not null default now()
);
create index if not exists email_eventos_para_idx on public.email_eventos (para, enviado_em desc);

alter table public.email_eventos enable row level security;
revoke all on public.email_eventos from anon, authenticated;

-- Atualiza de 3 em 3 horas. O segredo vem do cofre, como nos outros robôs.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'cria-email-eventos-sync') then
    perform cron.unschedule('cria-email-eventos-sync');
  end if;
  perform cron.schedule(
    'cria-email-eventos-sync',
    '20 */3 * * *',
    $cmd$
    select net.http_post(
      url := 'https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/email-eventos-sync',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_push_secret')),
      body := '{}'::jsonb);
    $cmd$
  );
end $$;
