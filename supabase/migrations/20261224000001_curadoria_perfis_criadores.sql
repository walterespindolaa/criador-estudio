-- CURADORIA PELOS CRIADORES (Walter, 24/12/2026: "entao ajuste").
-- Em duas semanas a curadoria por hashtag publicou só 3 fórmulas, e fracas: as
-- hashtags grandes trazem muita notícia, receita e post de marca, e poucas capas
-- de criador repetem a mesma estrutura. Agora o robô também lê uma lista de
-- criadores brasileiros escolhida pelo Cria (perfil público, vários nichos) e fica
-- com os posts que mais passaram da média do próprio perfil. A regra de segurança
-- não muda: só vira sugestão estrutura de 3 contas ou mais, reescrita como fórmula.
-- Quem está em ref_profile_cache (referência cadastrada por usuário) nunca entra.

create table if not exists public.perfis_curadoria (
  handle text primary key,                  -- @ sem arroba, minúsculo
  nicho text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
alter table public.perfis_curadoria enable row level security;
drop policy if exists "perfis_curadoria admin" on public.perfis_curadoria;
create policy "perfis_curadoria admin" on public.perfis_curadoria
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Cada coleta diz de onde veio: hashtag ou perfis.
alter table public.capas_coletas add column if not exists tipo text not null default 'hashtag';

-- Capas dos criadores também ajudam a ordenar os layouts na tela.
drop policy if exists "escritas_alta leitura" on public.escritas_alta;
create policy "escritas_alta leitura" on public.escritas_alta
  for select to authenticated using (origem in ('hashtag', 'criador'));

-- Etiqueta do gancho de cada capa (curadoria em dois passos): classifica uma vez só.
alter table public.escritas_alta add column if not exists gancho text;

-- Curadoria roda 3 vezes na segunda (05h, 05h20, 05h40): a classificação da semana
-- pode passar dos 150s da função; as etiquetas ficam salvas e a rodada seguinte continua.
select cron.alter_job((select jobid from cron.job where jobname = 'capas-em-alta-curar'), schedule := '0,20,40 5 * * 1');

-- Lista inicial (29 criadores brasileiros de perfil público, testados na Apify em 24/12/2026:
-- ficaram só os que existem, são abertos e mostram curtida). Fora sempre quem está em
-- ref_profile_cache (referência cadastrada por usuário). Para tirar alguém: ativo = false.
insert into public.perfis_curadoria (handle, nicho) values
  ('ritalobo','gastronomia'),('natalia.receitas','gastronomia'),
  ('monjacoen','saúde mental'),('drguilhermemachad0','saúde mental'),('carlaweinstein','saúde mental'),
  ('neu.imagem.e.estilo','moda'),('thassianaves','moda'),('marimaria','beleza'),
  ('alexconstroe','criador de conteúdo'),('carlamarquete','criador de conteúdo'),('rafaelkiso','criador de conteúdo'),('camilaporto','criador de conteúdo'),
  ('hayane_andrade','maternidade'),('lu.tsteixeira','maternidade'),('patibeckz','maternidade'),
  ('thaysoncarvalhoo','humor'),('whinderssonnunes','humor'),('zueiramilgrau','humor'),
  ('uborgeesss','empreendedorismo'),('isabelamatte','empreendedorismo'),('loureiro.leonardo','empreendedorismo'),
  ('joeljota','empreendedorismo'),('nathaliaarcuri','empreendedorismo'),('pedrosobral','empreendedorismo'),
  ('kombiperfeicao','viagem'),('balcaodemilhas','viagem'),('tripjuntosporai','viagem'),
  ('manualdomundo','tecnologia'),('comofunciona.br','tecnologia')
on conflict (handle) do nothing;
