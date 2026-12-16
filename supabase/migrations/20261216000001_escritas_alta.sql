-- FRASES E LAYOUTS EM ALTA (Walter, 16/12/2026: "fazer o robo que ira buscar
-- essas tendencias ... onde a pessoa pode colocar a frase tambem se quiser e
-- escolher o layout, pode vir automatico só com a foto").
--
-- O robô `capas-em-alta` lê toda semana as capas que já estão guardadas no
-- bucket saved-covers (cache do "O que bombou" e referências salvas), pede pra
-- IA de imagem a frase escrita na capa e em qual layout ela cai, e grava aqui.
-- Não guarda quem salvou: só a capa pública, a frase e o layout.
-- A tela "Foto com frase" lê esta tabela pra ordenar os layouts e sugerir frase.

create table if not exists public.escritas_alta (
  id uuid primary key default gen_random_uuid(),
  capa_url text not null unique,
  origem text not null default 'perfil',        -- perfil | salvo
  perfil text,                                  -- @ do perfil público (só no cache de perfis)
  formato text,                                 -- reels | carrossel | foto | video
  multiplo numeric,                             -- quantas vezes passou a média do perfil
  tem_texto boolean,
  frase text,                                   -- como está escrita na capa
  modelo text,                                  -- a frase com o específico trocado por [colchetes]
  layout text,                                  -- id do catálogo (ver src/lib/texto-na-foto.ts) | sem_texto | outro
  posicao text,                                 -- topo | meio | baixo
  analisado_em timestamptz not null default now(),
  erro text
);

create index if not exists escritas_alta_analisado_idx on public.escritas_alta (analisado_em desc);
create index if not exists escritas_alta_layout_idx on public.escritas_alta (layout);

alter table public.escritas_alta enable row level security;

-- Leitura pra quem está logado (são capas públicas). Escrita só pelo robô (service role).
drop policy if exists "escritas_alta leitura" on public.escritas_alta;
create policy "escritas_alta leitura" on public.escritas_alta
  for select to authenticated using (true);

-- Robô semanal: segunda 01h UTC (domingo 22h em Brasília), uma hora depois do
-- banco de tendências. Usa o mesmo segredo interno do robô do WhatsApp.
do $$ begin perform cron.unschedule('capas-em-alta-semanal'); exception when others then null; end $$;

select cron.schedule('capas-em-alta-semanal', '0 1 * * 1', $cron$
  select net.http_post(
    url := 'https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/capas-em-alta',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_push_secret' limit 1)),
    body := '{"acao": "ler"}'::jsonb,
    timeout_milliseconds := 300000);
$cron$);
