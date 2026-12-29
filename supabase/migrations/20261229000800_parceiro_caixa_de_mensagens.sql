-- ═══════════════════════════════════════════════════════════════════════════
-- PRESTADOR · CAIXA DE MENSAGENS (Walter, 29/12/2026)
-- "identificar o fluxo de comunicação entre eles e a social media e também o
--  fluxo de comunicação com o Criakut pra eles conseguirem receber as
--  mensagens de lá"
--
-- A social mídia já tinha a caixa dela (conversas_com_parceiros, 28/09/2026).
-- O prestador não: pra saber se a agência respondeu, abria card por card. Aqui
-- entra o lado dele, sem tabela nova e sem tocar na RLS de posts:
--
--   1) parceiro_minhas_conversas(): uma linha por peça DELE que tem conversa,
--      a mais recente em cima, com quantas falas da agência ele ainda não leu.
--      "Lido" é o mesmo carimbo da social mídia (conversa_lida), que a
--      marcar_conversa_lida já aceita do prestador da peça.
--   2) conversa_vista_pelo_outro(_post_id): até quando o OUTRO lado leu. É o
--      "visto" embaixo da minha última fala (só a data, nada de quem).
--   3) parceiro_comentar passa a gravar o autor. Sem isso o prestador não
--      conseguia apagar a própria fala: apagar_minha_mensagem exige
--      author_id = auth.uid() e 114 falas dos últimos 30 dias estavam sem autor.
--   4) apagar_minha_mensagem aceita a fala antiga sem autor, desde que seja de
--      prestador e quem apaga seja o prestador ATUAL da peça com vínculo ativo.
--
-- SEGURANÇA: tudo security definer com search_path fixo, sempre conferindo
-- p.assignee_id = auth.uid() E vínculo ativo em manager_members (mesma regra
-- da parceiro_minha_fila). Só o canal 'parceiro' sai daqui: comentário do
-- cliente e conversa interna da equipe ficam de fora.
-- Idempotente: pode rodar de novo.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1) A CAIXA DO PRESTADOR ────────────────────────────────────────────────
create or replace function public.parceiro_minhas_conversas()
returns table (
  post_id uuid, titulo text, formato text, producao_status text, prazo_producao date,
  agencia_id uuid, agencia_nome text, cliente_nome text, cliente_cor text, cliente_logo text,
  ultima_texto text, ultima_papel text, ultima_em timestamptz, total integer, nao_lidas integer)
language sql stable security definer set search_path = public
as $$
  select p.id,
         p.title,
         p.format,
         coalesce(p.producao_status, 'aguardando'),
         p.prazo_producao,
         coalesce(p.agencia_id, p.user_id),
         coalesce(prof.name, 'Agência'),
         coalesce(cc.name, ec.name, cco.name, 'Cliente'),
         coalesce(cc.color, cco.color),
         coalesce(cc.logo, cco.logo),
         u.content,
         u.author_role,
         u.created_at,
         (select count(*)::int from public.post_approval_comments c
           where c.post_id = p.id and c.canal = 'parceiro'),
         -- Não lida = fala da agência depois da última vez que abri E depois da
         -- minha última fala (quem respondeu, leu). Espelho da regra da agência.
         (select count(*)::int from public.post_approval_comments c
           where c.post_id = p.id and c.author_role = 'social_media' and c.canal = 'parceiro'
             and c.created_at > greatest(
               coalesce(l.lido_em, '-infinity'::timestamptz),
               coalesce((select max(s.created_at) from public.post_approval_comments s
                          where s.post_id = p.id and s.author_role = 'parceiro' and s.canal = 'parceiro'),
                        '-infinity'::timestamptz)))
    from public.posts p
    join public.manager_members m
      on m.manager_id = coalesce(p.agencia_id, p.user_id)
     and m.member_id = auth.uid()
     and m.status = 'ativo'
    join lateral (
      select c.content, c.author_role, c.created_at
        from public.post_approval_comments c
       where c.post_id = p.id and c.canal = 'parceiro'
       order by c.created_at desc
       limit 1
    ) u on true
    left join public.conversa_lida l on l.user_id = auth.uid() and l.post_id = p.id
    left join public.profiles prof on prof.id = coalesce(p.agencia_id, p.user_id)
    left join public.external_clients ec on ec.id = p.external_client_id
    left join public.crm_clients cc on cc.id = ec.crm_client_id
    left join lateral (
      select x.name, x.logo, x.color from public.crm_clients x
       where p.agencia_id is not null and x.manager_id = p.agencia_id
         and x.cria_owner_id = p.user_id and x.deleted_at is null
       order by x.created_at limit 1) cco on true
   where p.assignee_id = auth.uid()
     and p.deleted_at is null
   order by u.created_at desc
   limit 200
$$;

revoke all on function public.parceiro_minhas_conversas() from public, anon;
grant execute on function public.parceiro_minhas_conversas() to authenticated;

-- ── 2) "VISTO": ATÉ QUANDO O OUTRO LADO LEU ────────────────────────────────
-- Prestador da peça pergunta: devolve a leitura mais recente de quem NÃO é ele
-- (a dona ou alguém da equipe dela). Quem age pela agência pergunta: devolve a
-- leitura do prestador. Qualquer outra pessoa recebe null.
create or replace function public.conversa_vista_pelo_outro(_post_id uuid)
returns timestamptz
language plpgsql stable security definer set search_path = public
as $$
declare _assignee uuid; _dono uuid; _conta uuid; _visto timestamptz;
begin
  if auth.uid() is null then return null; end if;
  select p.assignee_id, coalesce(p.agencia_id, p.user_id), p.user_id
    into _assignee, _dono, _conta
    from public.posts p where p.id = _post_id;
  if _assignee is null then return null; end if;

  if public.parceiro_tem_o_card(_post_id) then
    select max(l.lido_em) into _visto
      from public.conversa_lida l
     where l.post_id = _post_id and l.user_id <> _assignee;
  elsif public.acts_for(_dono) or public.acts_for(_conta) then
    select l.lido_em into _visto
      from public.conversa_lida l
     where l.post_id = _post_id and l.user_id = _assignee;
  end if;
  return _visto;
end $$;

revoke all on function public.conversa_vista_pelo_outro(uuid) from public, anon;
grant execute on function public.conversa_vista_pelo_outro(uuid) to authenticated;

-- ── 3) A FALA DO PRESTADOR GRAVA QUEM ESCREVEU ─────────────────────────────
-- Mesma assinatura da 20260915000001 (comentário ancorado): só entra o autor.
create or replace function public.parceiro_comentar(
  _post_id uuid, _texto text,
  _midia_indice integer default null, _ancora_x numeric default null,
  _ancora_y numeric default null, _ancora_seg numeric default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare _id uuid; _limpo text;
begin
  if not public.parceiro_tem_o_card(_post_id) then
    raise exception 'sem acesso a este card';
  end if;
  _limpo := btrim(coalesce(_texto, ''));
  if _limpo = '' then raise exception 'comentário vazio'; end if;

  insert into public.post_approval_comments (
    post_id, author_id, content, author_role, midia_indice, ancora_x, ancora_y, ancora_seg)
  values (
    _post_id, auth.uid(), left(_limpo, 4000), 'parceiro',
    _midia_indice,
    case when _ancora_x is null then null else least(1, greatest(0, _ancora_x)) end,
    case when _ancora_y is null then null else least(1, greatest(0, _ancora_y)) end,
    case when _ancora_seg is null then null else greatest(0, _ancora_seg) end)
  returning id into _id;
  return _id;
end; $$;

-- ── 4) APAGAR A PRÓPRIA FALA, INCLUSIVE AS ANTIGAS SEM AUTOR ───────────────
create or replace function public.apagar_minha_mensagem(_id uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare _n int;
begin
  if auth.uid() is null then raise exception 'sem sessão'; end if;
  delete from public.post_approval_comments c
   where c.id = _id
     and c.canal = 'parceiro'
     and (
       c.author_id = auth.uid()
       -- Fala de prestador gravada antes desta migration (sem autor): vale pro
       -- prestador que está com a peça hoje, com vínculo ativo.
       or (c.author_id is null and c.author_role = 'parceiro' and public.parceiro_tem_o_card(c.post_id))
     );
  get diagnostics _n = row_count;
  if _n = 0 then raise exception 'Só dá pra apagar mensagem sua neste chat.'; end if;
  return true;
end;
$$;
