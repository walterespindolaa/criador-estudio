-- ═══════════════════════════════════════════════════════════════════════════
-- LINK NA BIO · regras do endereço (criaclub.bio/nome)
-- Walter, 29/12/2026: pente fino do link na bio.
--
-- O que estava fraco, conferido em produção:
--   1. bio_slug_reservado não tinha rotas novas do app (suporte, stories, oauth,
--      gravar, mcp...) nem nomes que deixam alguém se passar pelo Cria (cria,
--      oficial, suporte, seguranca, pagamento) ou por uma rede (instagram...).
--      Em /bio/<nome> qualquer um desses abria como página de um usuário.
--   2. O formato só era limpo na TELA. Direto pela API dava pra gravar endereço
--      com espaço, barra, maiúscula ou letra de outro alfabeto parecida com "a".
--   3. A unicidade entre profiles e bio_pages era só "olha e grava": dois
--      salvamentos ao mesmo tempo, um em cada tabela, ficavam com o MESMO nome
--      (cada tabela tem o índice dela, nenhum cobre as duas).
--   4. increment_bio_view comparava com maiúscula e minúscula; as outras não.
--   5. manager_save_client_bio recusava salvar a aparência quando o endereço
--      (que já era da conta) entrava na lista nova.
--
-- A lista é a MESMA de src/lib/bioSlug.ts (teste bioSlug.test.ts confere).
-- Nada aqui mexe em endereço que já existe: a conferência só roda quando o
-- endereço MUDA. Idempotente.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.bio_slug_reservado(_slug text)
returns boolean
language sql
immutable
set search_path to 'public'
as $function$
  select lower(btrim(coalesce(_slug, ''))) = any (array[
    'app','api','auth','login','signup','cadastrar','entrar','onboarding','obrigado','termos',
    'privacidade','excluir-dados','reset-password','socialmidia','parceiro','parceiros','admin',
    'aprovar','materiais','roteiros','cronograma','proposta','agendar','cadastro','acessos',
    'conectar','p','assets','fonts','icons','bio','ativar','comecar-agencia','comecar-parceiro',
    'calendario','clientes','contratos','contrato','email','entrar-google','gravar','linkbio','metas',
    'oauth','pipeline','semanastories','stories','suporte','tarefas','mcp','well-known','kit',
    'blog','figurinhas','stickers','tutoriais','tutorial','static','public','index','sitemap',
    'robots','manifest','sw','favicon','www','cria','criaclub','criasocial','criasocialclub',
    'cria-social-club','criakut','oficial','official','support','ajuda','help','atendimento',
    'contato','seguranca','security','financeiro','cobranca','pagamento','pagamentos',
    'checkout','assinatura','planos','precos','administrador','root','staff','equipe',
    'moderacao','sistema','system','status','conta','senha','password','verificacao',
    'verificar','home','inicio','dashboard','painel','configuracoes','null','undefined',
    'instagram','facebook','meta','whatsapp','tiktok','youtube','google','apple','pix'
  ]);
$function$;

-- Letra minúscula, número, hífen e sublinhado; começa com letra ou número;
-- 2 a 40 caracteres. É o que a tela já gerava (os endereços de hoje passam todos).
create or replace function public.bio_slug_formato_ok(_slug text)
returns boolean
language sql
immutable
set search_path to 'public'
as $function$
  select coalesce(_slug, '') ~ '^[a-z0-9][a-z0-9_-]{1,39}$';
$function$;

revoke all on function public.bio_slug_formato_ok(text) from public;
grant execute on function public.bio_slug_formato_ok(text) to anon, authenticated, service_role;

-- Disponível = formato certo, fora da lista e livre nas duas tabelas.
create or replace function public.bio_slug_available(_slug text, _exclude uuid default null::uuid)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$
  select coalesce(btrim(_slug), '') <> ''
    and (
      -- Walter, 29/12/2026: o endereço que JÁ É de quem pergunta (_exclude)
      -- continua "disponível" pra ele, mesmo que tenha entrado na lista nova
      -- (hoje: criasocialclub). A tela antiga pergunta isso antes de salvar e
      -- mostraria "já em uso" no próprio endereço.
      (_exclude is not null and (
        exists (select 1 from public.profiles p
                 where p.id = _exclude and lower(btrim(p.bio_slug)) = lower(btrim(_slug)))
        or exists (select 1 from public.bio_pages bp
                    where bp.id = _exclude and lower(btrim(bp.slug)) = lower(btrim(_slug)))))
      or (public.bio_slug_formato_ok(lower(btrim(_slug)))
          and not public.bio_slug_reservado(_slug))
    )
    and not exists (
      select 1 from public.profiles p
      where lower(p.bio_slug) = lower(btrim(_slug))
        and coalesce(p.bio_slug, '') <> ''
        and (_exclude is null or p.id <> _exclude)
    ) and not exists (
      select 1 from public.bio_pages bp
      where lower(bp.slug) = lower(btrim(_slug))
        and coalesce(bp.slug, '') <> ''
        and (_exclude is null or bp.id <> _exclude)
    );
$function$;

create or replace function public.guard_bio_slug_unico()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare _s text; _id uuid; _livre boolean;
begin
  if tg_table_name = 'profiles' then _s := new.bio_slug; _id := new.id;
  else _s := new.slug; _id := new.id; end if;

  if coalesce(btrim(_s), '') = '' then return new; end if;

  -- Só valida quando o endereço MUDOU: update de outra coluna não pode ser
  -- barrado por um slug que já era dele.
  if tg_op = 'UPDATE' then
    if tg_table_name = 'profiles' then
      if new.bio_slug is not distinct from old.bio_slug then return new; end if;
    else
      if new.slug is not distinct from old.slug then return new; end if;
    end if;
  end if;

  -- Sempre gravado limpo: minúsculo e sem espaço nas pontas.
  _s := lower(btrim(_s));
  if tg_table_name = 'profiles' then new.bio_slug := _s; else new.slug := _s; end if;

  if not public.bio_slug_formato_ok(_s) then
    raise exception 'endereco_invalido: %', _s using errcode = 'check_violation';
  end if;

  -- Fila por NOME, valendo pras duas tabelas: quem chega depois espera o
  -- primeiro terminar e aí enxerga a linha dele na conferência abaixo.
  perform pg_advisory_xact_lock(hashtextextended('bio_slug:' || _s, 0));

  select public.bio_slug_available(_s, _id) into _livre;
  if not _livre then
    raise exception 'endereco_em_uso: %', _s using errcode = 'unique_violation';
  end if;
  return new;
end; $function$;

create or replace function public.manager_save_client_bio(_owner uuid, _slug text, _settings jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare _s text; _atual text;
begin
  if not public.acts_for_cria_owner(_owner) then
    raise exception 'sem vínculo com essa conta';
  end if;

  _s := nullif(lower(btrim(coalesce(_slug, ''))), '');
  if _s is null then raise exception 'escolha um endereço para a página'; end if;

  -- Endereço que já é da conta não passa de novo pela lista (ela cresceu
  -- depois que muita gente já tinha escolhido o seu).
  select lower(btrim(p.bio_slug)) into _atual from public.profiles p where p.id = _owner;
  if _s is distinct from _atual and not public.bio_slug_available(_s, _owner) then
    raise exception 'endereço já está em uso';
  end if;

  update public.profiles
     set bio_slug = case when _s is distinct from _atual then _s else bio_slug end,
         bio_settings = coalesce(_settings, bio_settings)
   where id = _owner;
end; $function$;

-- A visita por criaclub.bio/Nome (com maiúscula) não somava no total do perfil.
create or replace function public.increment_bio_view(_slug text)
returns void
language sql
security definer
set search_path to 'public'
as $function$
  update public.profiles set bio_views = coalesce(bio_views, 0) + 1
   where lower(bio_slug) = lower(btrim(_slug)) and coalesce(bio_slug, '') <> '';
$function$;
