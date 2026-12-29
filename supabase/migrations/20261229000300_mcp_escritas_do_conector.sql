-- CONECTOR DO CRIA: QUATRO GRAVAÇÕES NOVAS, CADA UMA POR UMA FUNÇÃO FECHADA.
-- Walter, 29/12/2026: "entenda como podemos melhorar a conexão com o MCP do
-- Cria para as IAs pra cada vez ser mais integrado".
--
-- O conector passa a salvar também: link nos Salvos, roteiro no Cria Prompter,
-- tarefa e recado numa collab. Nenhuma tabela foi aberta pro token de IA:
-- cada gravação passa por uma função security definer que
--   1. só aceita token de IA (client_id) com "Salvar" ligado no consentimento
--      (mcp_pode_escrever). Hoje essa conferência mora só na função cria-mcp;
--      aqui ela vale também pra quem chamar o banco direto com o token;
--   2. confere o plano pela mesma regra da tela (mcp_acesso);
--   3. grava SEMPRE na conta de quem chamou (auth.uid()), com tamanho limitado;
--   4. tem freio próprio no banco: 20 gravações por hora por IA e por pessoa.
-- Nenhuma delas publica, agenda, apaga, altera post ou mexe em cobrança,
-- equipe ou conexão. A RLS de posts (e de qualquer tabela) não foi tocada.
--
-- No fim, o porteiro da API (migration 20261229000034) ganha só os quatro
-- nomes novos na lista de RPC. O resto dele está igual, linha por linha.
--
-- COMO DESFAZER: rodar de novo a 20261229000034 (volta a lista antiga) e
--   drop function public.mcp_salvar_referencia(text, text, text, text);
--   drop function public.mcp_criar_roteiro(text, text, text);
--   drop function public.mcp_criar_tarefa(text, text, date, text, jsonb);
--   drop function public.mcp_anotar_collab(uuid, text);
--   drop function public.mcp_checar_escrita(text);

-- 1. A conferência comum ----------------------------------------------------
create or replace function public.mcp_checar_escrita(_minimo text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _uid uuid := auth.uid();
  _cid text := auth.jwt() ->> 'client_id';
  _a jsonb;
  _tier text;
  _ok boolean;
begin
  if _uid is null then
    raise insufficient_privilege using message = 'Entre com sua conta do Cria.';
  end if;
  if _cid is null or _cid = '' then
    raise insufficient_privilege using message = 'Esta função é só do conector de IA do Cria.';
  end if;
  if not public.mcp_pode_escrever() then
    raise insufficient_privilege using
      message = 'Esta IA foi conectada só pra ler.',
      hint = 'Ligue "Salvar" nela em Cria na sua IA.';
  end if;

  _a := public.mcp_acesso();
  _tier := coalesce(_a ->> 'tier', 'none');
  -- Mesma regra do criadorOk do conector: conta de social mídia só tem o lado
  -- criador com plano pago próprio (o teste dela é dos módulos).
  if coalesce((_a ->> 'liberado')::boolean, false) is not true
     or _tier = 'none'
     or (_a ->> 'tipo_conta' = 'manager' and _tier not in ('essencial', 'pro', 'studio')) then
    raise insufficient_privilege using message = 'Seu plano não inclui este recurso pelo conector.';
  end if;
  if _minimo = 'studio' and _tier not in ('studio', 'teste') then
    raise insufficient_privilege using message = 'Este recurso é do plano Studio.';
  end if;

  select r.allowed into _ok
  from public.check_and_increment_rate_limit(
    _uid, 'cria_mcp_rpc:' || left(_cid, 64),
    to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24'), 20) r;
  if _ok is not true then
    raise insufficient_privilege using message = 'Esta IA já salvou 20 itens na última hora, que é o limite.';
  end if;
  return _uid;
end $$;

-- Só as funções abaixo chamam (rodam como dono). Ninguém chama direto.
revoke all on function public.mcp_checar_escrita(text) from public, anon, authenticated;

-- 2. Link nos Salvos --------------------------------------------------------
-- Guarda só o link, a rede, a pasta e a nota. Não busca capa nem legenda (isso
-- custa leitura paga e é o app que pede, no botão de buscar a capa de novo).
create or replace function public.mcp_salvar_referencia(
  _url text, _plataforma text default null, _pasta text default null, _nota text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _uid uuid;
  _u text := btrim(coalesce(_url, ''));
  _chave text;
  _id uuid;
begin
  if _u !~* '^https?://[^\s<>"'']{4,}$' or length(_u) > 600 then
    raise invalid_parameter_value using message = 'Link inválido. Precisa começar com http e ter até 600 letras.';
  end if;
  _uid := public.mcp_checar_escrita('essencial');

  -- Mesma conta do índice saved_refs_link_unico: sem rastreio e sem barra no fim.
  _chave := regexp_replace(split_part(split_part(_u, '#', 1), '?', 1), '/+$', '');
  select s.id into _id from public.saved_refs s
  where s.user_id = _uid
    and case when _u ~* 'youtube\.com/watch' then s.url = _u
             else regexp_replace(split_part(split_part(s.url, '#', 1), '?', 1), '/+$', '') = _chave end
  limit 1;
  if _id is not null then
    return jsonb_build_object('id', _id, 'existente', true);
  end if;

  insert into public.saved_refs (user_id, url, platform, folder, note, status)
  values (
    _uid, _u,
    case when _plataforma in ('instagram', 'tiktok', 'youtube', 'linkedin') then _plataforma else 'outro' end,
    nullif(left(btrim(coalesce(_pasta, '')), 60), ''),
    nullif(left(btrim(coalesce(_nota, '')), 1000), ''),
    'novo')
  returning id into _id;
  return jsonb_build_object('id', _id, 'existente', false);
exception when unique_violation then
  return jsonb_build_object('id', null, 'existente', true);
end $$;

-- 3. Roteiro no Cria Prompter (plano Studio) ----------------------------------
create or replace function public.mcp_criar_roteiro(_titulo text, _roteiro text, _pasta text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _uid uuid;
  _id uuid;
  _t text := left(btrim(coalesce(_titulo, '')), 200);
  _r text := btrim(coalesce(_roteiro, ''));
begin
  if length(_t) < 2 then
    raise invalid_parameter_value using message = 'O roteiro precisa de um título.';
  end if;
  if length(_r) < 10 or length(_r) > 12000 then
    raise invalid_parameter_value using message = 'O roteiro precisa ter entre 10 e 12000 letras.';
  end if;
  _uid := public.mcp_checar_escrita('studio');
  insert into public.prompter_scripts (user_id, title, script, source, folder, na_fila)
  values (_uid, _t, _r, 'ia', nullif(left(btrim(coalesce(_pasta, '')), 60), ''), true)
  returning id into _id;
  return jsonb_build_object('id', _id);
end $$;

-- 4. Tarefa -----------------------------------------------------------------
create or replace function public.mcp_criar_tarefa(
  _titulo text, _descricao text default null, _prazo date default null,
  _prioridade text default 'media', _passos jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _uid uuid;
  _id uuid;
  _t text := left(btrim(coalesce(_titulo, '')), 200);
  _p jsonb;
begin
  if length(_t) < 2 then
    raise invalid_parameter_value using message = 'A tarefa precisa de um título.';
  end if;
  if _prazo is not null and (_prazo < current_date - 1 or _prazo > current_date + 730) then
    raise invalid_parameter_value using message = 'Prazo fora do intervalo aceito (de ontem até 2 anos).';
  end if;
  -- Passos: só texto, no máximo 15, sempre desmarcados. O formato é o da tela.
  select coalesce(jsonb_agg(jsonb_build_object('texto', left(btrim(x.v), 200), 'feito', false)), '[]'::jsonb)
    into _p
  from (
    select e.v from jsonb_array_elements_text(
      case when jsonb_typeof(coalesce(_passos, '[]'::jsonb)) = 'array' then _passos else '[]'::jsonb end
    ) with ordinality as e(v, n)
    where btrim(e.v) <> '' order by e.n limit 15
  ) x;

  _uid := public.mcp_checar_escrita('essencial');
  insert into public.tasks (user_id, title, description, due_date, priority, status, passos)
  values (
    _uid, _t, nullif(left(btrim(coalesce(_descricao, '')), 2000), ''), _prazo,
    case when _prioridade in ('baixa', 'media', 'alta', 'urgente') then _prioridade else 'media' end,
    'pendente', _p)
  returning id into _id;
  return jsonb_build_object('id', _id);
end $$;

-- 5. Recado numa collab (plano Studio) ----------------------------------------
-- Só ACRESCENTA uma linha datada no fim das anotações. Não muda etapa, valor,
-- prazo, proposta nem updated_at (que na tela é a data da etapa atual).
create or replace function public.mcp_anotar_collab(_collab_id uuid, _nota text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _uid uuid;
  _n text := left(btrim(coalesce(_nota, '')), 1000);
  _atual text;
  _marca text;
begin
  if length(_n) < 2 then
    raise invalid_parameter_value using message = 'Escreva o recado.';
  end if;
  _uid := public.mcp_checar_escrita('studio');
  select c.notes, c.brand into _atual, _marca
  from public.collabs c where c.id = _collab_id and c.user_id = _uid
  for update;
  if not found then
    raise no_data_found using message = 'Não achei essa collab na sua conta.';
  end if;
  if length(coalesce(_atual, '')) + length(_n) > 12000 then
    raise invalid_parameter_value using message = 'As anotações desta collab já estão cheias. Limpe pelo app.';
  end if;
  update public.collabs
  set notes = case when coalesce(btrim(_atual), '') = '' then '' else rtrim(_atual) || E'\n\n' end
              || '[' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') || ', pela IA] ' || _n
  where id = _collab_id and user_id = _uid;
  return jsonb_build_object('id', _collab_id, 'marca', _marca);
end $$;

revoke all on function public.mcp_salvar_referencia(text, text, text, text) from public, anon;
revoke all on function public.mcp_criar_roteiro(text, text, text) from public, anon;
revoke all on function public.mcp_criar_tarefa(text, text, date, text, jsonb) from public, anon;
revoke all on function public.mcp_anotar_collab(uuid, text) from public, anon;
grant execute on function public.mcp_salvar_referencia(text, text, text, text) to authenticated;
grant execute on function public.mcp_criar_roteiro(text, text, text) to authenticated;
grant execute on function public.mcp_criar_tarefa(text, text, date, text, jsonb) to authenticated;
grant execute on function public.mcp_anotar_collab(uuid, text) to authenticated;

-- 6. Porteiro: mesma função da 20261229000034, só com os quatro nomes novos ---
create or replace function public.porteiro_token_de_ia()
returns void
language plpgsql
stable
set search_path = public
as $$
declare
  _claims text := nullif(current_setting('request.jwt.claims', true), '');
  _metodo text;
  _caminho text;
  _alvo text;
begin
  -- Sem token, ou token sem client_id (sessão do app, anon, service_role): segue.
  if _claims is null or (_claims::jsonb ->> 'client_id') is null then
    return;
  end if;

  _metodo := upper(coalesce(nullif(current_setting('request.method', true), ''), ''));
  _caminho := coalesce(nullif(current_setting('request.path', true), ''), '');

  -- RPC: lista fechada, em qualquer método (função stable também abre por GET).
  if _caminho ~ '(^|/)rpc/' then
    _alvo := substring(_caminho from '(?:^|/)rpc/([^/?]+)');
    if _alvo in ('mcp_acesso', 'mcp_registrar', 'mcp_pode_escrever',
                 'parceiro_minha_fila', 'parceiro_meus_materiais',
                 'parceiro_tem_o_card', 'parceiro_abrir_card',
                 -- Walter, 29/12/2026: gravações novas do conector (acima).
                 'mcp_salvar_referencia', 'mcp_criar_roteiro',
                 'mcp_criar_tarefa', 'mcp_anotar_collab') then
      return;
    end if;
    raise insufficient_privilege using
      message = 'Esta chamada não é permitida para uma IA conectada.',
      hint = 'Use o conector do Cria ou faça pelo app.';
  end if;

  -- Tabelas: ler pode (a RLS decide); inserir só nas três do conector.
  if _metodo in ('GET', 'HEAD', 'OPTIONS') then
    return;
  end if;
  _alvo := substring(_caminho from '([^/?]+)/?$');
  if _metodo = 'POST' and _alvo in ('posts', 'ideas', 'creative_ideas')
     and coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'prefer', '') !~* 'resolution' then
    return;
  end if;

  raise insufficient_privilege using
    message = 'Uma IA conectada não pode alterar nem apagar dados do Cria.',
    hint = 'Faça pelo app.';
end $$;

notify pgrst, 'reload schema';
