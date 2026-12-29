-- TOKEN DE IA SÓ ESCREVE ONDE O CONECTOR ESCREVE.
-- Walter, 29/12/2026: auditoria de segurança do conector (achado A1, alto).
--
-- O problema: o token que o Claude ou o ChatGPT recebem pelo OAuth é um JWT
-- normal da pessoa (papel authenticated), só com a marca `client_id`. As
-- promessas "só lê" e "nunca apaga" moravam apenas dentro da função cria-mcp.
-- Com esse token e a chave pública do app dava pra falar direto com o banco:
-- apagar tarefa, mudar perfil, mexer na equipe e até ligar o próprio "pode
-- salvar" em mcp_autorizacoes (a política era FOR ALL pro dono da linha).
--
-- A correção: política RESTRITIVA em cada tabela dizendo "gravar só com sessão
-- do app" (token sem client_id). Política restritiva soma com as que já
-- existem: não libera nada novo, só tira o token de IA. É o padrão que a
-- própria Supabase documenta (Token Security and RLS, "AS RESTRICTIVE").
--
-- O que o conector grava de verdade (conferido em cria-mcp/ferramentas.ts):
--   posts          insert  (cria_criar_rascunho)
--   ideas          insert  (cria_salvar_ideia, da própria pessoa)
--   creative_ideas insert  (cria_salvar_ideia, pro cliente)
--   mcp_log        só pela função mcp_registrar (security definer)
-- Então:
--   posts          NÃO É TOCADA AQUI (regra do projeto: a RLS de posts não muda).
--   ideas e creative_ideas: a IA segue inserindo; alterar e apagar ficam fechados.
--   tabelas sensíveis (lista no laço abaixo): inserir, alterar e apagar fechados pra IA.
--   as demais tabelas de public ficam com o porteiro da API (migration 34).
--
-- Quem NÃO é afetado: sessão normal do app (não tem client_id), service_role e
-- funções security definer (rodam como dono e passam por cima da RLS; os
-- gatilhos que o insert de posts dispara são desse tipo ou só conferem).
--
-- Pode rodar de novo: derruba e recria as políticas ia_*.

set lock_timeout = '5s';

do $$
declare
  _t record;
  _app constant text := '(((select auth.jwt()) ->> ''client_id'') is null)';
begin
  for _t in
    select c.relname as nome
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relname <> 'posts'          -- nunca mexer na RLS de posts
      -- Walter, 29/12/2026: só as tabelas sensíveis, não as centenas de public.
      -- Criar política pede trava exclusiva em cada tabela dentro da mesma
      -- transação, e travar o banco inteiro de uma vez pararia o app por alguns
      -- segundos. O resto fica coberto pelo porteiro da API (migration 34),
      -- que barra qualquer gravação do token de IA fora das três tabelas do
      -- conector.
      and c.relname = any (array[
        'mcp_autorizacoes', 'profiles', 'manager_members', 'account_members',
        'social_connections', 'social_connection_tokens', 'subscriptions',
        'billing_events', 'cofre_acessos', 'cofre_links', 'cofre_acessos_log',
        'approval_tokens', 'crm_clients', 'crm_contracts', 'manager_profiles',
        'google_drive_connections', 'oauth_states', 'push_subscriptions',
        'push_aparelhos', 'email_unsubscribe_tokens', 'ideas', 'creative_ideas'
      ])
    order by c.relname
  loop
    execute format('drop policy if exists ia_nao_insere on public.%I', _t.nome);
    execute format('drop policy if exists ia_nao_altera on public.%I', _t.nome);
    execute format('drop policy if exists ia_nao_apaga on public.%I', _t.nome);

    -- ideas e creative_ideas: o conector insere, então o insert fica aberto.
    if _t.nome not in ('ideas', 'creative_ideas') then
      execute format(
        'create policy ia_nao_insere on public.%I as restrictive for insert to authenticated with check (%s)',
        _t.nome, _app);
    end if;
    execute format(
      'create policy ia_nao_altera on public.%I as restrictive for update to authenticated using (%s) with check (%s)',
      _t.nome, _app, _app);
    execute format(
      'create policy ia_nao_apaga on public.%I as restrictive for delete to authenticated using (%s)',
      _t.nome, _app);
  end loop;
end $$;

-- Tabelas de segredo: a IA também não LÊ. São chaves, tokens e links de acesso
-- que o conector nunca usa (conferido: nenhuma política nem função de quem
-- chama depende delas). Várias já não têm política de leitura pro usuário; a
-- restritiva fica como trava pro dia em que alguém criar uma.
do $$
declare
  _nome text;
begin
  foreach _nome in array array[
    'cofre_acessos', 'cofre_links', 'cofre_acessos_log',
    'social_connection_tokens', 'google_drive_connections',
    'mp_conexoes', 'mp_oauth_estados', 'asaas_contas', 'oauth_states',
    'approval_tokens', 'email_unsubscribe_tokens',
    'push_subscriptions', 'push_aparelhos'
  ] loop
    if to_regclass('public.' || quote_ident(_nome)) is null then
      raise notice 'tabela % nao existe aqui: pulei', _nome;
      continue;
    end if;
    execute format('drop policy if exists ia_nao_le on public.%I', _nome);
    execute format(
      'create policy ia_nao_le on public.%I as restrictive for select to authenticated using (((select auth.jwt()) ->> ''client_id'') is null)',
      _nome);
  end loop;
end $$;

-- Arquivos: a IA não sobe, não troca e não apaga nada no Storage. Ler segue a
-- regra de sempre. storage.objects é da Supabase: se o banco não deixar criar
-- a política por aqui, avisa e segue (aí é criar pelo painel, em Storage > Policies).
do $$
begin
  execute 'drop policy if exists ia_nao_sobe on storage.objects';
  execute 'drop policy if exists ia_nao_troca on storage.objects';
  execute 'drop policy if exists ia_nao_apaga on storage.objects';
  execute 'create policy ia_nao_sobe on storage.objects as restrictive for insert to authenticated with check (((select auth.jwt()) ->> ''client_id'') is null)';
  execute 'create policy ia_nao_troca on storage.objects as restrictive for update to authenticated using (((select auth.jwt()) ->> ''client_id'') is null) with check (((select auth.jwt()) ->> ''client_id'') is null)';
  execute 'create policy ia_nao_apaga on storage.objects as restrictive for delete to authenticated using (((select auth.jwt()) ->> ''client_id'') is null)';
exception when insufficient_privilege then
  raise notice 'sem permissao pra criar politica em storage.objects: criar pelo painel';
end $$;

reset lock_timeout;

notify pgrst, 'reload schema';
