-- EQUIPE E INDIQUE E GANHE: PORTAS FECHADAS (Walter, 29/12/2026, pente fino da
-- visão social mídia: "a parte de segurança também").
--
-- O que estava aberto, conferido nas políticas de produção:
--
-- 1. partners (Indique e ganhe). Havia DUAS políticas de INSERT. Uma exigia
--    status 'pending'; a outra ("user inserts own partner request") só exigia
--    user_id = quem está logado. Como política permissiva soma, valia a mais
--    frouxa: qualquer conta podia se cadastrar já 'approved', com a própria
--    comissão (commission_pct), cupom e cachê, sem passar pela aprovação.
--
-- 2. manager_members (Equipe). A política da dona vale pra INSERT direto pelo
--    app. Dava pra (a) criar colaborador ativo sem passar pela checagem de
--    assento, que só existe na função manager-member-invite, (b) reativar um
--    pausado com a equipe cheia e (c) apontar o vínculo pra QUALQUER conta
--    (member_id) como "parceiro" e ler telefone, cidade e Instagram dela pela
--    RPC parceiros_contato, sem a pessoa saber.
--
-- 3. manager_member_permissions. Quem tem "Pode gerenciar a equipe" podia dar
--    a OUTRA pessoa um módulo que ela mesma não tem (ex.: sem Cria Caixa,
--    liberar o Caixa pra um segundo e-mail dela e ler o financeiro).
--
-- Nada aqui mexe na tabela posts.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. INDIQUE E GANHE: pedido entra sempre pendente e sem regra escolhida
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists "user inserts own partner request" on public.partners;

create or replace function public.partners_pedido_limpo()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  -- Servidor (aprovação, admin por função) passa direto. Só o app do usuário
  -- comum cai aqui; o admin grava pela tela dele e também passa.
  if current_user = 'authenticated'
     and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    new.status := 'pending';
    new.approved_at := null;
    new.approved_by := null;
    new.commission_pct := null;
    new.commission_fixed_cents := null;
    new.commission_months := null;
    new.commission_deduction_pct := null;
    new.start_invoice := null;
    new.coupon_code := null;
    new.coupon_type := null;
    new.coupon_discount_pct := null;
    new.coupon_duration_months := null;
    new.stripe_coupon_id := null;
    new.stripe_promotion_code_id := null;
    new.cache_cents := 0;
    new.cache_note := null;
    new.tipo_dono := 'parceira';
    new.notes := null;
  end if;
  return new;
end
$function$;

drop trigger if exists trg_partners_pedido_limpo on public.partners;
create trigger trg_partners_pedido_limpo
  before insert on public.partners
  for each row execute function public.partners_pedido_limpo();

-- ─────────────────────────────────────────────────────────────────────────
-- 2. EQUIPE: vínculo novo só nasce pelo convite ou pelo código do parceiro
-- ─────────────────────────────────────────────────────────────────────────
-- O convite (manager-member-invite) grava com a chave do servidor e o código
-- do parceiro (agencia_vincular_parceiro) é função do banco: nenhum dos dois
-- passa por esta política. O app nunca insere direto nesta tabela.
drop policy if exists "sem vinculo direto pelo app" on public.manager_members;
create policy "sem vinculo direto pelo app"
  on public.manager_members as restrictive
  for insert to authenticated
  with check (false);

-- Vínculo não troca de pessoa nem de conta depois de criado.
create or replace function public.manager_members_vinculo_fixo()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user = 'authenticated'
     and (new.member_id is distinct from old.member_id or new.manager_id is distinct from old.manager_id) then
    raise exception 'O vínculo da equipe não troca de pessoa nem de conta. Remova e convide de novo.'
      using errcode = 'check_violation';
  end if;
  return new;
end
$function$;

drop trigger if exists trg_manager_members_vinculo_fixo on public.manager_members;
create trigger trg_manager_members_vinculo_fixo
  before update on public.manager_members
  for each row execute function public.manager_members_vinculo_fixo();

-- Assento conferido no banco: colaborador (não parceiro) só fica ativo se
-- couber em 1 grátis + assentos pagos. Vale ao reativar um pausado e ao
-- transformar parceiro em colaborador. O servidor (convite, Stripe) confere
-- por conta própria e passa direto.
create or replace function public.manager_members_cabe_no_assento()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _pagos int;
  _em_uso int;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  if new.status <> 'ativo' or public.eh_papel_parceiro(new.role) then return new; end if;
  -- Já era colaborador ativo: não é entrada nova, não confere de novo.
  if tg_op = 'UPDATE' and old.status = 'ativo' and not public.eh_papel_parceiro(old.role) then return new; end if;

  select greatest(0, coalesce(p.paid_collab_seats, 0)) into _pagos from public.profiles p where p.id = new.manager_id;
  select count(*) into _em_uso
    from public.manager_members m
   where m.manager_id = new.manager_id
     and m.status = 'ativo'
     and not public.eh_papel_parceiro(m.role)
     and m.id <> new.id;
  if _em_uso >= 1 + coalesce(_pagos, 0) then
    raise exception 'Sem assento livre pra colaborador. Adicione um assento ou pause outra pessoa.'
      using errcode = 'P0001', hint = 'no_seats';
  end if;
  return new;
end
$function$;
revoke all on function public.manager_members_cabe_no_assento() from public, anon, authenticated;

drop trigger if exists trg_manager_members_cabe_no_assento on public.manager_members;
create trigger trg_manager_members_cabe_no_assento
  before insert or update of status, role on public.manager_members
  for each row execute function public.manager_members_cabe_no_assento();

-- ─────────────────────────────────────────────────────────────────────────
-- 3. QUEM GERENCIA A EQUIPE SÓ PASSA ADIANTE O QUE TEM
-- ─────────────────────────────────────────────────────────────────────────
-- A dona continua podendo tudo pela política "member_perms owner". Aqui muda
-- só a colaboradora com a chave "Pode gerenciar a equipe": ela liga ou muda,
-- nos outros, apenas os módulos e chaves que ela mesma tem nesta conta.
-- Tirar acesso (delete) segue liberado pelo USING.
drop policy if exists "member_perms gerente da equipe" on public.manager_member_permissions;
create policy "member_perms gerente da equipe"
  on public.manager_member_permissions for all to authenticated
  using (exists (select 1 from public.manager_members m
                  where m.id = manager_member_permissions.member_row_id
                    and m.member_id <> auth.uid()
                    and public.pode_gerir_equipe(m.manager_id)))
  with check (exists (select 1 from public.manager_members m
                  where m.id = manager_member_permissions.member_row_id
                    and m.member_id <> auth.uid()
                    and not public.eh_papel_parceiro(m.role)
                    and public.pode_gerir_equipe(m.manager_id)
                    and public.member_can(m.manager_id, manager_member_permissions.module_code)));
