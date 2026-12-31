-- Walter, 31/12/2026, sobre o fim do contrato do cliente: "sim", a mensalidade
-- para sozinha quando o contrato acaba. E o pedido de antes continua valendo:
-- "precisa explicar pro usuario o que vai acontecer".
--
-- DEPENDE de 20261229000912 (vigência, caixa_vinculo, fin_recurring_id e
-- renovado_de em crm_contracts).
--
-- Como estava: o contrato ligado ao Caixa tinha data de fim, mas a mensalidade
-- seguia sendo lançada depois dela, nos dois caminhos do Caixa:
--   * mensalidade do cliente da carteira (fin_monthly, gerada todo mês);
--   * conta recorrente de entrada (fin_recurring, que vira fin_records com
--     recurring_id quando a pessoa toca em "Lançar do mês").
--
-- Como fica: UMA régua, no banco, pros dois caminhos.
--   * O fim da mensalidade é o MAIOR fim entre os contratos ligados àquela
--     mensalidade. Renovação herda a ligação do contrato antigo (gatilho
--     abaixo), então o fim passa a ser o da renovação: a mesma mensalidade
--     continua, sem criar outra.
--   * Algum contrato ligado sem data de fim: não há limite (segue como hoje).
--   * Nenhum contrato ligado: não há limite. Mensalidade que nunca foi ligada
--     a contrato não é tocada.
--   * Contrato encerrado antes da hora vale pela data do encerramento.
--   * Vencimento DEPOIS do fim não é lançado: a linha nova é ignorada, sem
--     erro, pra não derrubar o "Lançar do mês" inteiro por causa de uma conta.
--   * Nada que já existe é apagado nem alterado.
--
-- A tela usa a mesma régua pra explicar antes (caixa_fim_das_mensalidades e o
-- espelho fimDaMensalidade em src/lib/contratoVigencia.ts). Mudou aqui, muda lá.
--
-- Item 4 da revisão (aviso em dobro): o aviso de vencimento do contrato passa a
-- dizer também quando a mensalidade para. O outro aviso de renovação, o da
-- função daily-notifications (por crm_clients.renewal_date), deixa de sair pro
-- cliente que tem contrato com fim marcado: ver supabase/functions/
-- daily-notifications/index.ts (precisa de deploy).
--
-- Não toca em posts.

-- ───────────────────────── a régua ─────────────────────────
create or replace function public.crm_fim_da_mensalidade(_manager uuid, _client uuid, _recorrente uuid)
returns date language sql stable security definer set search_path = public as $$
  select case when count(*) = 0 or bool_or(x.fim is null) then null else max(x.fim) end
  from (
    select case when c.status = 'encerrado' then coalesce(c.ended_date, c.end_date) else c.end_date end as fim
      from public.crm_contracts c
     where c.manager_id = _manager
       and ((_recorrente is not null and c.caixa_vinculo = 'recorrente' and c.fin_recurring_id = _recorrente)
         or (_recorrente is null and _client is not null and c.caixa_vinculo = 'mensalidade_cliente' and c.crm_client_id = _client))
       -- Encerrado sem data nenhuma não diz quando parar: fica de fora da conta.
       and not (c.status = 'encerrado' and c.ended_date is null and c.end_date is null)
  ) x
$$;
revoke all on function public.crm_fim_da_mensalidade(uuid, uuid, uuid) from public, anon, authenticated;

-- ───────────────────────── renovação herda a ligação com o Caixa ─────────────────────────
-- "Se o contrato for renovado, a recorrência continua pela renovação sem
-- duplicar": o contrato novo nasce ligado à MESMA mensalidade do antigo.
-- Roda depois de trg_crm_contracts_guarda_vinculos (ordem alfabética), que já
-- garantiu que renovado_de é da mesma conta.
create or replace function public.crm_contracts_herda_caixa()
returns trigger language plpgsql security definer set search_path = public as $$
declare _v text; _r uuid;
begin
  if new.renovado_de is null or new.caixa_vinculo is not null then return new; end if;
  select c.caixa_vinculo, c.fin_recurring_id into _v, _r
    from public.crm_contracts c
   where c.id = new.renovado_de and c.manager_id = new.manager_id;
  if _v is null then return new; end if;
  -- A mensalidade do cliente só segue se a renovação é do mesmo cliente.
  if _v = 'mensalidade_cliente' and new.crm_client_id is null then return new; end if;
  if _v = 'recorrente' and _r is null then return new; end if;
  new.caixa_vinculo := _v;
  new.fin_recurring_id := case when _v = 'recorrente' then _r end;
  new.caixa_vinculado_em := now();
  return new;
end $$;
revoke all on function public.crm_contracts_herda_caixa() from public, anon, authenticated;

drop trigger if exists trg_crm_contracts_herda_caixa on public.crm_contracts;
create trigger trg_crm_contracts_herda_caixa
  before insert on public.crm_contracts
  for each row execute function public.crm_contracts_herda_caixa();

-- ───────────────────────── a trava nos dois caminhos do Caixa ─────────────────────────
-- Security definer porque quem lança no Caixa pode não ter o módulo do CRM (e
-- então não lê crm_contracts pela RLS). A função só lê a data do fim.
create or replace function public.fin_monthly_respeita_fim_do_contrato()
returns trigger language plpgsql security definer set search_path = public as $$
declare _fim date;
begin
  if new.crm_client_id is null then return new; end if;
  _fim := public.crm_fim_da_mensalidade(new.manager_id, new.crm_client_id, null);
  if _fim is not null and coalesce(new.due_date, new.month_ref) > _fim then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.fin_monthly_respeita_fim_do_contrato() from public, anon, authenticated;

drop trigger if exists trg_fin_monthly_fim_do_contrato on public.fin_monthly;
create trigger trg_fin_monthly_fim_do_contrato
  before insert on public.fin_monthly
  for each row execute function public.fin_monthly_respeita_fim_do_contrato();

create or replace function public.fin_records_respeita_fim_do_contrato()
returns trigger language plpgsql security definer set search_path = public as $$
declare _fim date;
begin
  _fim := public.crm_fim_da_mensalidade(new.manager_id, null, new.recurring_id);
  if _fim is not null and new.date > _fim then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.fin_records_respeita_fim_do_contrato() from public, anon, authenticated;

drop trigger if exists trg_fin_records_fim_do_contrato on public.fin_records;
create trigger trg_fin_records_fim_do_contrato
  before insert on public.fin_records
  for each row
  when (new.recurring_id is not null)
  execute function public.fin_records_respeita_fim_do_contrato();

-- ───────────────────────── a tela lê a mesma régua ─────────────────────────
-- Devolve só id e data: {"clientes": {"<id>": "2027-05-31"}, "recorrentes": {...}}.
-- Quem lê: a dona, quem tem o Caixa e quem tem o CRM (nunca parceiro: os dois
-- conferem módulo). Cliente fora do escopo da pessoa não entra.
create or replace function public.caixa_fim_das_mensalidades(_manager uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null or _manager is null
      or not (public.caixa_do_time(_manager)
              or public.member_nivel(_manager, 'cria_gestao') is not null) then '{}'::jsonb
    else jsonb_build_object(
      'clientes', coalesce((
        select jsonb_object_agg(k.crm_client_id::text, k.fim)
          from (select distinct c.crm_client_id,
                       public.crm_fim_da_mensalidade(_manager, c.crm_client_id, null) as fim
                  from public.crm_contracts c
                 where c.manager_id = _manager and c.caixa_vinculo = 'mensalidade_cliente'
                   and c.crm_client_id is not null
                   and public.can_client(_manager, c.crm_client_id, null)) k
         where k.fim is not null), '{}'::jsonb),
      'recorrentes', coalesce((
        select jsonb_object_agg(k.fin_recurring_id::text, k.fim)
          from (select distinct c.fin_recurring_id,
                       public.crm_fim_da_mensalidade(_manager, null, c.fin_recurring_id) as fim
                  from public.crm_contracts c
                 where c.manager_id = _manager and c.caixa_vinculo = 'recorrente'
                   and c.fin_recurring_id is not null) k
         where k.fim is not null), '{}'::jsonb))
  end
$$;
revoke all on function public.caixa_fim_das_mensalidades(uuid) from public, anon;
grant execute on function public.caixa_fim_das_mensalidades(uuid) to authenticated;

-- ───────────────────────── aviso de vencimento, agora com o que acontece no Caixa ─────────────────────────
-- Mesma função da 000912, com uma frase a mais quando o contrato está ligado ao
-- Caixa. A chave do aviso não muda: quem já foi avisado numa etapa não recebe
-- de novo.
create or replace function public.contratos_avisar_vencimento()
returns integer language plpgsql security definer set search_path = public as $$
declare
  _hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  _n integer := 0;
begin
  with alvo as (
    select c.id, c.manager_id, c.end_date, c.monthly_value, (c.end_date - _hoje) as dias,
           c.caixa_vinculo is not null as no_caixa,
           coalesce(nullif(btrim(cl.display_name), ''), nullif(btrim(cl.name), ''), nullif(btrim(c.title), ''), 'cliente') as nome
      from public.crm_contracts c
      join public.profiles pr on pr.id = c.manager_id
      left join public.crm_clients cl on cl.id = c.crm_client_id
     where c.status = 'fechado'
       and c.end_date is not null
       and c.end_date between _hoje and _hoje + 30
       -- Já renovado: o contrato novo é que passa a avisar.
       -- Revisão de segurança, 29/12/2026: só renovação da MESMA conta conta.
       and not exists (select 1 from public.crm_contracts r where r.renovado_de = c.id and r.manager_id = c.manager_id)
  ), novo as (
    insert into public.notifications (user_id, type, title, description, link, chave)
    select a.manager_id, 'renovacao_cliente',
           left(case when a.dias = 0 then 'Hoje vence o contrato de ' || a.nome
                     when a.dias = 1 then 'O contrato de ' || a.nome || ' vence amanhã'
                     else 'O contrato de ' || a.nome || ' vence em ' || a.dias || ' dias' end, 200),
           case when coalesce(a.monthly_value, 0) > 0
                then 'Valor atual ' || public.contrato_vigencia_reais(a.monthly_value) || ' por mês. ' else '' end
             || 'Fim em ' || to_char(a.end_date, 'DD/MM/YYYY') || '. '
             || case when a.no_caixa
                     then 'A mensalidade para de ser lançada no Caixa nessa data. Toque pra renovar e continuar.'
                     else 'Toque pra renovar com as datas novas.' end,
           '/socialmidia/criacrm/contratos?vencendo=1',
           'contrato_vence:' || a.id::text || ':' || a.end_date::text || ':'
             || (case when a.dias = 0 then 0 when a.dias <= 3 then 3 when a.dias <= 15 then 15 else 30 end)::text
      from alvo a
    on conflict (user_id, chave) do nothing
    returning 1
  )
  select count(*) into _n from novo;
  return _n;
end $$;
revoke all on function public.contratos_avisar_vencimento() from public, anon, authenticated;
