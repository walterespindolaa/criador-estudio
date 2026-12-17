-- CURADORIA DE FRASES EM ALTA (Walter, 16/12/2026: a Gabriela viu que as frases
-- sugeridas na "Foto com frase" eram dela. "pode criar mas veja se essa vai ser
-- as melhores alternativas e caminho pra isso, imagine que é uma curadoria").
--
-- Antes o robô lia os perfis de referência cadastrados no Cria e as referências
-- salvas pelos usuários, e mostrava a frase de cada capa quase igual. Agora:
--   1. COLETAR: posts em destaque de hashtags dos nichos de quem usa o Cria (Apify).
--   2. LER: a IA lê a frase de cada capa e grava em escritas_alta (origem 'hashtag').
--   3. CURAR: a IA agrupa as frases por estrutura. Só vira sugestão a estrutura que
--      aparece em 3 contas diferentes ou mais, reescrita como fórmula, com um exemplo
--      original e passando por uma checagem de parecença com as frases de origem.
-- O que vai pra tela sai SÓ de frases_em_alta. escritas_alta fica pra ordenar layout.

alter table public.escritas_alta add column if not exists curtidas integer;
alter table public.escritas_alta add column if not exists nicho text;
alter table public.escritas_alta add column if not exists hashtag text;

-- Perfil cadastrado e referência salva por usuário não aparecem mais pra ninguém.
drop policy if exists "escritas_alta leitura" on public.escritas_alta;
create policy "escritas_alta leitura" on public.escritas_alta
  for select to authenticated using (origem = 'hashtag');

-- Cada coleta semanal na Apify: o robô começa num horário e lê o resultado depois.
create table if not exists public.capas_coletas (
  id uuid primary key default gen_random_uuid(),
  run_id text not null,
  dataset_id text,
  status text not null default 'rodando',   -- rodando | pronta | lida | falhou
  itens integer,
  criado_em timestamptz not null default now()
);
alter table public.capas_coletas enable row level security;
-- Sem política: só o robô (service role) mexe.

create table if not exists public.frases_em_alta (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,               -- as palavras fixas da fórmula, normalizadas
  formula text not null,                    -- ex.: "Ninguém fala sobre [o lado difícil de X]"
  exemplo text,                             -- exemplo escrito pela IA, não copiado
  tipo text,                                -- pov | lista | confissao | contraste | pergunta | mito | bastidor | outro
  nichos text[] not null default '{}',
  contas integer not null default 0,        -- quantas contas diferentes usaram a estrutura
  curtidas bigint not null default 0,
  status text not null default 'publicada' check (status in ('publicada', 'oculta')),
  atualizado_em timestamptz not null default now()
);
create index if not exists frases_em_alta_ordem_idx on public.frases_em_alta (status, contas desc, curtidas desc);
alter table public.frases_em_alta enable row level security;

drop policy if exists "frases_em_alta leitura" on public.frases_em_alta;
create policy "frases_em_alta leitura" on public.frases_em_alta
  for select to authenticated using (status = 'publicada' or public.is_admin());

-- Admin pode ocultar uma frase que não ficou boa (curadoria humana por cima).
drop policy if exists "frases_em_alta admin" on public.frases_em_alta;
create policy "frases_em_alta admin" on public.frases_em_alta
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Robôs: segunda (UTC). Coleta 00h, leitura de 10 em 10 min das 01h às 03h50
-- (cada rodada lê 30 capas, pra caber nos 150s da função), curadoria 05h.
do $$ begin perform cron.unschedule('capas-em-alta-semanal'); exception when others then null; end $$;
do $$ begin perform cron.unschedule('capas-em-alta-coletar'); exception when others then null; end $$;
do $$ begin perform cron.unschedule('capas-em-alta-ler'); exception when others then null; end $$;
do $$ begin perform cron.unschedule('capas-em-alta-curar'); exception when others then null; end $$;

select cron.schedule('capas-em-alta-coletar', '0 0 * * 1', $cron$
  select net.http_post(
    url := 'https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/capas-em-alta',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_push_secret' limit 1)),
    body := '{"acao": "coletar"}'::jsonb,
    timeout_milliseconds := 60000);
$cron$);

select cron.schedule('capas-em-alta-ler', '*/10 1-3 * * 1', $cron$
  select net.http_post(
    url := 'https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/capas-em-alta',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_push_secret' limit 1)),
    body := '{"acao": "ler"}'::jsonb,
    timeout_milliseconds := 160000);
$cron$);

select cron.schedule('capas-em-alta-curar', '0 5 * * 1', $cron$
  select net.http_post(
    url := 'https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/capas-em-alta',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_push_secret' limit 1)),
    body := '{"acao": "curar"}'::jsonb,
    timeout_milliseconds := 300000);
$cron$);
