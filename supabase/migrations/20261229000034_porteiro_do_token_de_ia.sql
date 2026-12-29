-- PORTEIRO DO TOKEN DE IA NA API DO BANCO (segunda camada do achado A1).
-- Walter, 29/12/2026: auditoria de segurança do conector.
--
-- APLICAR POR ÚLTIMO E TESTAR O CONECTOR LOGO DEPOIS (ver "como desfazer").
--
-- A migration 20261229000030 fecha a gravação direta nas tabelas. Sobram dois
-- caminhos que política de tabela não alcança:
--   1. posts: a RLS dela não pode ser mexida, então o token de IA ainda
--      conseguiria ALTERAR e APAGAR post direto pela API.
--   2. funções (RPC) security definer liberadas pra authenticated: rodam como
--      dono e passam por cima da RLS. Com o token de IA dava pra chamar
--      qualquer uma (são centenas).
--
-- O PostgREST deixa rodar uma função antes de cada chamada (db-pre-request).
-- Esta função só age quando o token tem client_id (IA). Pra sessão do app,
-- anon e service_role ela sai na primeira linha, sem custo e sem risco.
--
-- Pro token de IA, a API do banco vira uma lista fechada, igual ao que o
-- cria-mcp usa hoje (conferido em ferramentas.ts e index.ts):
--   ler (GET/HEAD)  qualquer tabela, e a RLS de sempre decide o que aparece
--   inserir (POST)  só em posts, ideas e creative_ideas, e sem "upsert"
--                   (Prefer: resolution=...), que é um alterar disfarçado
--   alterar/apagar  nada
--   RPC             só mcp_acesso, mcp_registrar, mcp_pode_escrever,
--                   parceiro_minha_fila, parceiro_meus_materiais,
--                   parceiro_tem_o_card, parceiro_abrir_card
-- Ferramenta nova no conector que use outra tabela ou RPC precisa entrar aqui.
--
-- COMO DESFAZER (se o conector parar depois de aplicar):
--   alter role authenticator reset pgrst.db_pre_request;
--   notify pgrst, 'reload config';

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
                 'parceiro_tem_o_card', 'parceiro_abrir_card') then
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

comment on function public.porteiro_token_de_ia() is
  'db-pre-request do PostgREST: limita o token de IA (client_id) ao que o conector usa. Walter, 29/12/2026.';

-- Só o PostgREST chama (como o papel da requisição). Não é pra aparecer como RPC útil:
-- chamada direta não faz nada além da própria conferência.
revoke all on function public.porteiro_token_de_ia() from public;
grant execute on function public.porteiro_token_de_ia() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.porteiro_token_de_ia';
notify pgrst, 'reload config';
