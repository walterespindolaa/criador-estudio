-- PARCEIRO PRO: TRAVAS DO LADO DO SERVIDOR (Walter, 31/12/2026)
--
-- Regra de ouro: nenhuma vantagem do plano depende só da tela. Aqui o banco
-- confere clientes, Cria IA, Link in Bio, contrato e a marca na página de
-- entrega. Depende do arquivo 000100 (eh_parceiro_pro).
-- Nada aqui toca na tabela posts nem na RLS dela.

-- ═════════════════════ 1. CLIENTES PRÓPRIOS ═════════════════════
-- Pro = sem limite. O teto de sempre (3 + pacotes de 10) continua igual pra
-- todo mundo que não é Pro.
create or replace function public.cria_limite_clientes(_manager uuid)
returns int
language sql stable security definer
set search_path = public
as $$
  select case
    -- 1.000.000 é o "sem limite": o front mostra assim quando o teto passa de
    -- 100 mil (ver semLimiteDeClientes em src/lib/parceiroPro.ts).
    when public.eh_parceiro_pro(_manager) then 1000000
    else 3 + ((coalesce(p.client_packs, 0) + coalesce(p.paid_client_packs, 0)) * 10)
  end
  from public.profiles p
  where p.id = _manager;
$$;

-- CADEADO DOS EXCEDENTES. Walter, 31/12/2026: saindo do Pro com mais clientes do
-- que o teto, os excedentes "ficam com um cadeado". Nada é apagado. Ficam livres
-- os MAIS ANTIGOS, até o teto da conta (3, mais os pacotes comprados): regra
-- simples e previsível. Só vale pra quem JÁ FOI Pro (tem linha em parceiro_pro):
-- social mídia que nunca assinou o Pro não ganha cadeado nenhum por causa disto.
create or replace function public.crm_cliente_travado(_cliente uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select x.pos > coalesce(public.cria_limite_clientes(x.manager_id), 3)
      from (
        select c.id, c.manager_id,
               row_number() over (order by c.created_at, c.id) as pos
          from public.crm_clients c
         where c.deleted_at is null
           and c.manager_id = (select c0.manager_id from public.crm_clients c0 where c0.id = _cliente)
      ) x
     where x.id = _cliente
       and exists (select 1 from public.parceiro_pro pp where pp.user_id = x.manager_id)
       and not public.eh_parceiro_pro(x.manager_id)
  ), false);
$$;
revoke all on function public.crm_cliente_travado(uuid) from public, anon, authenticated;

-- A lista de quem está com cadeado, pra tela desenhar. Só quem age pela conta lê.
create or replace function public.parceiro_pro_clientes_travados(_manager uuid default null)
returns setof uuid language plpgsql stable security definer set search_path to 'public' as $$
declare _m uuid := coalesce(_manager, auth.uid());
begin
  if _m is null or not public.acts_for(_m) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  return query
    select c.id from public.crm_clients c
     where c.manager_id = _m and c.deleted_at is null and public.crm_cliente_travado(c.id);
end $$;
revoke all on function public.parceiro_pro_clientes_travados(uuid) from public, anon;
grant execute on function public.parceiro_pro_clientes_travados(uuid) to authenticated;

-- Cliente com cadeado não é editado. Mandar pra Lixeira pode: é assim que a
-- pessoa escolhe quais ficam, se não quiser voltar ao Pro.
-- Só barra a edição DIRETA de quem age pela conta: atualização que vem de outro
-- gatilho (espelho de cor, sincronia com a conta do cliente) ou de rotina sem
-- usuário passa, pra este cadeado nunca quebrar a ação de outra pessoa.
create or replace function public.crm_clients_guard_cadeado_pro()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if pg_trigger_depth() > 1 or auth.uid() is null then return new; end if;
  if old.deleted_at is not null then return new; end if;
  if new.deleted_at is not null then return new; end if;
  if not public.acts_for(old.manager_id) then return new; end if;
  if public.crm_cliente_travado(old.id) then
    raise exception 'cliente_travado_pro: volte ao Parceiro Pro pra abrir este cliente'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists trg_crm_clients_cadeado_pro on public.crm_clients;
create trigger trg_crm_clients_cadeado_pro
  before update on public.crm_clients
  for each row execute function public.crm_clients_guard_cadeado_pro();

-- ═════════════════════ 2. CRIA IA ═════════════════════
-- Walter, 31/12/2026: "o Pro da o mesmo que o essencial". O Essencial do criador
-- tem 10 gerações por mês. O Parceiro Pro passa a ter as mesmas 10 (se a pessoa
-- já tiver cota maior por outro caminho, plano ou módulo, vale a maior).
-- As duas funções abaixo são o corpo que está no ar hoje, com UMA mudança: o
-- bloco "Parceiro Pro". O número do Essencial virou variável pra não existir
-- dois "10" soltos: mudou o Essencial, o Pro acompanha.
create or replace function public.bump_ai_quota(_user uuid)
returns table(used integer, quota integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _month_start timestamptz := date_trunc('month', now());
  _quota int;
  _used int;
  _tier text;
  _modulos int;
  _essencial constant int := 10;   -- degustação: prova o gosto, não sustenta o uso
begin
  select case
    when role = 'admin' then 'studio'
    when subscription_status in ('active','trialing','past_due','unpaid') and plan = 'studio' then 'studio'
    when subscription_status in ('active','trialing','past_due','unpaid') and plan = 'pro' then 'pro'
    when subscription_status in ('active','trialing','past_due','unpaid') and plan = 'essencial' then 'essencial'
    when trial_ends_at is not null and trial_ends_at > now() then 'teste'
    else 'none'
  end
  into _tier
  from public.profiles
  where id = _user;

  _quota := case _tier
    when 'studio' then 500
    when 'pro' then 150
    when 'essencial' then _essencial
    when 'teste' then 50       -- teste de 7 dias
    else 0
  end;

  -- Teste com e-mail ainda não confirmado: limite menor até confirmar.
  if _tier = 'teste' and exists (
    select 1 from public.email_confirmacao where user_id = _user and confirmado_em is null
  ) then
    _quota := 15;
  end if;

  -- Sem plano? Pode ser uma GESTORA. Ela paga por módulo, e cada módulo ativo
  -- traz cota junto. (hub_extra é pacote de crédito do Radar, não é módulo.)
  if _quota = 0 then
    select count(*)
      into _modulos
      from public.module_entitlements
     where manager_id = _user
       and status = 'active'
       and module_code <> 'hub_extra';

    if _modulos > 0 then
      _quota := least(150 * _modulos, 500);
    end if;
  end if;

  -- Parceiro Pro (Walter, 31/12/2026): a mesma cota do Essencial.
  if _quota < _essencial and public.eh_parceiro_pro(_user) then
    _quota := _essencial;
  end if;

  if _quota = 0 then
    raise exception 'no_access' using errcode = 'P0001';
  end if;

  insert into public.ai_rate_limit (user_id, window_start, call_count)
  values (_user, _month_start, 1)
  on conflict (user_id, window_start)
  do update set call_count = ai_rate_limit.call_count + 1
  returning call_count into _used;

  if _used > _quota then
    raise exception 'quota_exceeded' using errcode = 'P0001';
  end if;

  return query select _used, _quota;
end;
$function$;

create or replace function public.ai_quota_de(_user uuid)
returns integer
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare _tier text; _quota int; _modulos int; _essencial constant int := 10;
begin
  select case
    when role = 'admin' then 'studio'
    when subscription_status in ('active','trialing','past_due','unpaid') and plan = 'studio' then 'studio'
    when subscription_status in ('active','trialing','past_due','unpaid') and plan = 'pro' then 'pro'
    when subscription_status in ('active','trialing','past_due','unpaid') and plan = 'essencial' then 'essencial'
    when trial_ends_at is not null and trial_ends_at > now() then 'studio'
    else 'none' end
  into _tier from public.profiles where id = _user;
  _quota := case _tier when 'studio' then 500 when 'pro' then 150 when 'essencial' then _essencial else 0 end;
  if _quota = 0 then
    select count(*) into _modulos from public.module_entitlements
     where manager_id = _user and status = 'active' and module_code <> 'hub_extra';
    if _modulos > 0 then _quota := least(150 * _modulos, 500); end if;
  end if;
  -- Parceiro Pro (Walter, 31/12/2026): a mesma cota do Essencial.
  if coalesce(_quota, 0) < _essencial and public.eh_parceiro_pro(_user) then
    _quota := _essencial;
  end if;
  return coalesce(_quota, 0);
end;
$function$;

-- ═════════════════════ 3. LINK IN BIO PRÓPRIO ═════════════════════
-- O Link in Bio é do plano de criador. Prestador sem plano não chegava na tela,
-- mas o banco deixava gravar a própria bio chamando a API direto. Agora:
-- conta de prestador sem plano de criador, sem teste e sem módulo só mexe na
-- própria bio se for Parceiro Pro. Quem tem plano, teste ou módulo não muda.
-- Saindo do Pro a página continua no ar, só não é editada (nada é apagado).
create or replace function public.pode_editar_bio_propria(_u uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.eh_parceiro_pro(_u) or not exists (
    select 1 from public.profiles p
     where p.id = _u
       and p.account_type = 'parceiro'
       and coalesce(p.role, '') <> 'admin'
       and not (coalesce(p.subscription_status, '') in ('active','trialing','past_due','unpaid')
                and coalesce(p.plan, '') in ('essencial','pro','studio'))
       and not (p.trial_ends_at is not null and p.trial_ends_at > now())
       and not exists (select 1 from public.module_entitlements e
                        where e.manager_id = p.id and e.status = 'active'));
$$;
revoke all on function public.pode_editar_bio_propria(uuid) from public, anon;
grant execute on function public.pode_editar_bio_propria(uuid) to authenticated;

-- Links, blocos e itens da PRÓPRIA página (page_id nulo). Página de cliente da
-- carteira (page_id preenchido) e contagem de clique (sem usuário) não passam aqui.
-- Sem security definer de propósito: assim current_user diz quem está gravando.
-- Gravação direta pela API chega como 'authenticated' e é conferida; a que vem
-- de dentro de uma função do próprio banco (contagem de clique, por exemplo)
-- chega como dono da função e passa, pra esta trava não derrubar rotina nenhuma.
create or replace function public.bio_guard_parceiro_pro()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user <> 'authenticated' or auth.uid() is null
     or new.page_id is not null or new.user_id is distinct from auth.uid() then
    return new;
  end if;
  if not public.pode_editar_bio_propria(new.user_id) then
    raise exception 'parceiro_pro_necessario: o Link in Bio próprio faz parte do Parceiro Pro'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists trg_bio_links_parceiro_pro on public.bio_links;
create trigger trg_bio_links_parceiro_pro before insert or update on public.bio_links
  for each row execute function public.bio_guard_parceiro_pro();
drop trigger if exists trg_bio_blocks_parceiro_pro on public.bio_blocks;
create trigger trg_bio_blocks_parceiro_pro before insert or update on public.bio_blocks
  for each row execute function public.bio_guard_parceiro_pro();
drop trigger if exists trg_bio_items_parceiro_pro on public.bio_items;
create trigger trg_bio_items_parceiro_pro before insert or update on public.bio_items
  for each row execute function public.bio_guard_parceiro_pro();

-- Endereço e aparência da própria bio moram em profiles.
create or replace function public.profiles_guard_bio_parceiro_pro()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user <> 'authenticated' or auth.uid() is null or new.id is distinct from auth.uid() then return new; end if;
  if (new.bio_slug is distinct from old.bio_slug or new.bio_settings is distinct from old.bio_settings)
     and not public.pode_editar_bio_propria(new.id) then
    raise exception 'parceiro_pro_necessario: o Link in Bio próprio faz parte do Parceiro Pro'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists trg_profiles_bio_parceiro_pro on public.profiles;
create trigger trg_profiles_bio_parceiro_pro
  before update of bio_slug, bio_settings on public.profiles
  for each row execute function public.profiles_guard_bio_parceiro_pro();

-- ═════════════════════ 4. CONTRATO DO PRESTADOR ═════════════════════
-- Walter, 31/12/2026: "trava para o modelo do parceiro pro somente". O contrato
-- padrão continua livre pra todo prestador. O que é do Pro: editar as cláusulas
-- e sair com a própria logo. Só vale quando o prestador é quem EMITE (tipo
-- 'prestador', papel 'contratado'); a agência que emite pra ele não é barrada.
-- Só olha rascunho: contrato já enviado ou aceito não muda (quem já tem contrato
-- feito continua lendo e usando o que fez). Rascunho que JÁ estava com cláusula
-- editada antes de a pessoa sair do Pro também segue.
-- Limite conhecido: "cláusula editada" é o que a tela declara ao salvar. Conferir
-- o texto cláusula por cláusula no banco exigiria ter o modelo inteiro aqui.
create or replace function public.contratos_guard_parceiro_pro()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.tipo <> 'prestador' or new.emissor_papel <> 'contratado' or new.status <> 'rascunho' then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.documento is not distinct from old.documento
     and new.clausulas_editadas is not distinct from old.clausulas_editadas then
    return new;
  end if;
  if public.eh_parceiro_pro(new.dono_id) then return new; end if;

  if new.clausulas_editadas and (tg_op = 'INSERT' or not old.clausulas_editadas) then
    raise exception 'parceiro_pro_necessario: editar as cláusulas faz parte do Parceiro Pro'
      using errcode = 'check_violation';
  end if;
  -- A logo não entra no texto carimbado (contrato_texto), então tirar daqui não
  -- muda o hash do contrato.
  if coalesce(new.documento->>'logo_url', '') <> ''
     and (tg_op = 'INSERT' or coalesce(old.documento->>'logo_url', '') = '') then
    new.documento := jsonb_set(new.documento, '{logo_url}', 'null'::jsonb);
  end if;
  return new;
end $$;

drop trigger if exists trg_contratos_parceiro_pro on public.contratos_aceite;
create trigger trg_contratos_parceiro_pro
  before insert or update on public.contratos_aceite
  for each row execute function public.contratos_guard_parceiro_pro();

-- ═════════════════════ 5. PÁGINA DE ENTREGA COM A MARCA ═════════════════════
-- Walter, 31/12/2026: "pode fazer no lancamento". A página pública em que o
-- cliente vê, baixa e pede ajuste no material (/materiais/:token) sai com a
-- logo e o nome do prestador quando o DONO do link é Parceiro Pro. Quem decide
-- é o banco: sem Pro, devolve nulo e a página segue com a marca do Cria.
-- Logo: a da aba "Marca e visual" (profiles.brand_logo_url); sem ela, a foto do
-- perfil do Criakut; sem ela, a foto do perfil.
create or replace function public.entrega_marca_por_token(_token text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'nome', coalesce(nullif(btrim(k.nome), ''), nullif(btrim(p.name), '')),
    'logo_url', coalesce(nullif(p.brand_logo_url, ''), nullif(k.foto_url, ''), nullif(p.avatar_url, '')))
  from public.approval_tokens t
  join public.profiles p on p.id = t.manager_id
  left join public.criakut_perfis k on k.user_id = t.manager_id
  where t.token = _token and t.active = true
    and (t.expires_at is null or t.expires_at > now())
    and public.eh_parceiro_pro(t.manager_id)
  limit 1;
$$;
revoke all on function public.entrega_marca_por_token(text) from public;
grant execute on function public.entrega_marca_por_token(text) to anon, authenticated;
