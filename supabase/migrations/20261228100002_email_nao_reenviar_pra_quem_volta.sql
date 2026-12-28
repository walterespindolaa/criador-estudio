-- ═══════════════════════════════════════════════════════════════════════════
-- E-MAIL QUE VOLTA NÃO É MANDADO DE NOVO (Walter, 28/12/2026)
--
-- A primeira leitura do Resend deu 22 devolvidos e 11 suprimidos em 300
-- envios (uns 11%). Eram só 9 endereços, 8 deles gmail digitados errado, e 14
-- desses envios foram pra endereço que JÁ tinha voltado antes (quase todos o
-- aviso "N posts esperando aprovação", que repete). Taxa de devolução alta faz
-- o Resend limitar a conta inteira, e aí até o e-mail de senha deixa de sair.
--
-- O bloqueio fica no enqueue_email, que toda edge usa pra enfileirar: assim
-- vale pra todo e-mail do Cria sem publicar nenhuma edge. Vale o ÚLTIMO
-- evento do endereço: se depois de voltar ele recebeu um e-mail entregue
-- (a pessoa arrumou a caixa), libera sozinho.
-- ═══════════════════════════════════════════════════════════════════════════

create index if not exists email_eventos_para_idx on public.email_eventos (para, enviado_em desc);

-- Devolve o evento ruim mais recente do endereço, ou null se está tudo certo.
create or replace function public.email_endereco_ruim(_email text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select e.ultimo_evento
  from public.email_eventos e
  where e.para = lower(trim(_email))
    and e.ultimo_evento not in ('delivery_delayed', 'desconhecido', 'queued', 'sent', 'scheduled')
  order by e.enviado_em desc
  limit 1
$$;

create or replace function public.enqueue_email(queue_name text, payload jsonb)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'pgmq'
as $function$
declare
  _ruim text;
begin
  _ruim := public.email_endereco_ruim(payload->>'to');
  if _ruim in ('bounced', 'complained', 'suppressed') then
    -- Fica no log pra dar pra ver no admin o que deixou de sair e por quê.
    insert into public.email_send_log (message_id, template_name, recipient_email, status, error_message)
    values (payload->>'message_id', coalesce(payload->>'label', queue_name), payload->>'to', 'suppressed',
            'não enviado: o endereço já voltou antes (' || _ruim || ')');
    return null;
  end if;
  return pgmq.send(queue_name, payload);
exception when undefined_table then
  perform pgmq.create(queue_name);
  return pgmq.send(queue_name, payload);
end;
$function$;

-- Contas cujo e-mail volta, pro admin avisar e pedir o endereço certo.
create or replace function public.admin_emails_invalidos()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'email', x.email, 'evento', x.evento, 'quando', x.quando) order by x.quando desc)
    from (
      select p.id, p.name as nome, lower(u.email) as email, ult.ultimo_evento as evento, ult.enviado_em as quando
      from public.profiles p
      join auth.users u on u.id = p.id
      cross join lateral (
        select e.ultimo_evento, e.enviado_em
        from public.email_eventos e
        where e.para = lower(u.email)
          and e.ultimo_evento not in ('delivery_delayed', 'desconhecido', 'queued', 'sent', 'scheduled')
        order by e.enviado_em desc
        limit 1
      ) ult
      where ult.ultimo_evento in ('bounced', 'complained', 'suppressed')
    ) x
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.email_endereco_ruim(text) from public, anon, authenticated;
grant execute on function public.admin_emails_invalidos() to authenticated;
