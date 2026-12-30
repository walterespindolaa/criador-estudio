-- Walter, 29/12/2026, sobre o contrato do cliente entrar no Caixa com renovação
-- e aviso de vencimento: "sim".
--
-- NÃO depende da 000900: mexe só em crm_contracts (o contrato do cliente da
-- carteira da social mídia) e nos avisos. Contrato de prestador é por peça e
-- não tem vencimento: fica de fora.
--
--   1. crm_contracts ganha vigência (início, fim, duração em meses), dia de
--      vencimento da mensalidade, o vínculo com o Caixa e o elo de renovação.
--      Nada é criado no Caixa pelo banco: a tela OFERECE e a pessoa confirma.
--   2. Aviso de vencimento pra dona da conta: 30, 15 e 3 dias antes do fim e no
--      dia. Usa a chave única de notifications (migration 000500), então rodar
--      duas vezes no mesmo dia não manda em dobro. Tipo renovacao_cliente, que
--      já existe e já cai na categoria "clientes" do notif_categoria: nenhum
--      arquivo do sistema de avisos precisou mudar.
--
-- Nenhuma policy muda. crm_contracts continua com a RLS e a trava de nível
-- (guard_nivel_modulo 'cria_gestao') que já tinha.

alter table public.crm_contracts add column if not exists start_date date;
alter table public.crm_contracts add column if not exists end_date date;
alter table public.crm_contracts add column if not exists duration_months integer;
alter table public.crm_contracts add column if not exists due_day integer;
-- Onde a mensalidade deste contrato mora no Caixa:
--   mensalidade_cliente = nos dados do cliente (crm_clients), que geram a
--                         mensalidade do mês (fin_monthly);
--   recorrente          = numa conta recorrente de entrada (fin_recurring).
alter table public.crm_contracts add column if not exists caixa_vinculo text;
alter table public.crm_contracts add column if not exists fin_recurring_id uuid;
alter table public.crm_contracts add column if not exists caixa_vinculado_em timestamptz;
-- Contrato novo que nasceu da renovação deste. O antigo fica como está.
alter table public.crm_contracts add column if not exists renovado_de uuid;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'crm_contracts_duration_months_check') then
    alter table public.crm_contracts add constraint crm_contracts_duration_months_check
      check (duration_months is null or duration_months between 1 and 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'crm_contracts_due_day_check') then
    alter table public.crm_contracts add constraint crm_contracts_due_day_check
      check (due_day is null or due_day between 1 and 31);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'crm_contracts_caixa_vinculo_check') then
    alter table public.crm_contracts add constraint crm_contracts_caixa_vinculo_check
      check (caixa_vinculo is null or caixa_vinculo in ('mensalidade_cliente', 'recorrente'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'crm_contracts_vigencia_check') then
    alter table public.crm_contracts add constraint crm_contracts_vigencia_check
      check (start_date is null or end_date is null or end_date >= start_date);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'crm_contracts_fin_recurring_id_fkey') then
    alter table public.crm_contracts add constraint crm_contracts_fin_recurring_id_fkey
      foreign key (fin_recurring_id) references public.fin_recurring(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'crm_contracts_renovado_de_fkey') then
    alter table public.crm_contracts add constraint crm_contracts_renovado_de_fkey
      foreign key (renovado_de) references public.crm_contracts(id) on delete set null;
  end if;
end $$;

create index if not exists idx_crm_contracts_fim on public.crm_contracts (end_date) where end_date is not null and status = 'fechado';
create index if not exists idx_crm_contracts_renovado_de on public.crm_contracts (renovado_de) where renovado_de is not null;

-- Revisão de segurança, 29/12/2026: os dois elos novos são gravados pela tela
-- (RLS de crm_contracts), e a FK sozinha aceita o id de QUALQUER conta. Sem esta
-- trava, uma conta apontava renovado_de pro contrato de outra (e calava o aviso
-- de vencimento dela) ou se ligava à conta recorrente de outra. Confere que o
-- alvo é da mesma conta do contrato.
create or replace function public.crm_contracts_guarda_vinculos()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.fin_recurring_id is not null
     and (tg_op = 'INSERT' or new.fin_recurring_id is distinct from old.fin_recurring_id
          or new.manager_id is distinct from old.manager_id)
     and not exists (select 1 from public.fin_recurring f
                      where f.id = new.fin_recurring_id and f.manager_id = new.manager_id) then
    raise exception 'Conta recorrente não encontrada nesta conta.' using errcode = '42501';
  end if;
  if new.renovado_de is not null
     and (tg_op = 'INSERT' or new.renovado_de is distinct from old.renovado_de
          or new.manager_id is distinct from old.manager_id)
     and (new.renovado_de = new.id or not exists (
            select 1 from public.crm_contracts c
             where c.id = new.renovado_de and c.manager_id = new.manager_id)) then
    raise exception 'Contrato original não encontrado nesta conta.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.crm_contracts_guarda_vinculos() from public, anon, authenticated;

drop trigger if exists trg_crm_contracts_guarda_vinculos on public.crm_contracts;
create trigger trg_crm_contracts_guarda_vinculos
  before insert or update of fin_recurring_id, renovado_de, manager_id on public.crm_contracts
  for each row execute function public.crm_contracts_guarda_vinculos();

-- ───────────────────────── aviso de vencimento ─────────────────────────
-- Espelho de etapaDoVencimento() em src/lib/contratoVigencia.ts. Mudou aqui,
-- muda lá. A etapa é uma FAIXA (30: de 30 a 16 dias, 15: de 15 a 4, 3: de 3 a 1,
-- 0: no dia), não um dia exato: se o robô perder um dia, o aviso sai no seguinte.
-- A chave leva a data do fim: mudar a data reabre os avisos pra data nova.
create or replace function public.contratos_avisar_vencimento()
returns integer language plpgsql security definer set search_path = public as $$
declare
  _hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  _n integer := 0;
begin
  with alvo as (
    select c.id, c.manager_id, c.end_date, c.monthly_value, (c.end_date - _hoje) as dias,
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
             || 'Fim em ' || to_char(a.end_date, 'DD/MM/YYYY') || '. Toque pra renovar com as datas novas.',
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

-- Reais (o valor do contrato do CRM é guardado em reais, não em centavos).
create or replace function public.contrato_vigencia_reais(_reais numeric)
returns text language sql immutable set search_path = public as $$
  select 'R$ ' || translate(to_char(coalesce(_reais, 0), 'FM999G999G990D00'), ',.', '.,')
$$;

revoke all on function public.contratos_avisar_vencimento() from public, anon, authenticated;
revoke all on function public.contrato_vigencia_reais(numeric) from public, anon, authenticated;

-- Uma vez por dia, 9h20 de Brasília (fora do silêncio das 22h às 7h do quer_push).
do $$ begin
  perform cron.unschedule('cria-contratos-vencimento');
exception when others then null; end $$;
select cron.schedule('cria-contratos-vencimento', '20 12 * * *', $$select public.contratos_avisar_vencimento()$$);
