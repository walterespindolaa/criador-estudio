-- ═══════════════════════════════════════════════════════════════════════════
-- LINK NA BIO · limites do bucket de mídia e tabelas fechadas pro visitante
-- Walter, 29/12/2026: pente fino do link na bio.
--
-- 1. O bucket bio-media é PÚBLICO e não tinha limite de tamanho nem de tipo:
--    o limite (5 MB, imagem) só existia na tela. Pela API uma conta logada
--    subia qualquer arquivo (SVG com script, HTML, vídeo de 5 GB) e ganhava um
--    link público no nosso projeto. Hoje o bucket só tem JPEG, PNG e um PDF
--    (o maior com 5,1 MB), então o teto abaixo não corta nada do que existe.
--    15 MB por causa do PDF do mídia kit (limite da tela: 15 MB).
-- 2. As tabelas bio_* davam ao visitante sem login (anon) todos os privilégios
--    de tabela. A RLS já barra as linhas e a página pública lê só por RPC
--    security definer, então isto é a segunda tranca: se um dia uma policy
--    sair errada, o visitante continua sem acesso direto.
-- Idempotente.
-- ═══════════════════════════════════════════════════════════════════════════

update storage.buckets
   set file_size_limit = 15728640,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
 where id = 'bio-media';

revoke all on table public.bio_blocks, public.bio_items, public.bio_leads, public.bio_links,
                    public.bio_pages, public.bio_stats_daily from anon;

-- 3. Teto de tamanho do que vai pra página pública. O conteúdo de um bloco e a
--    aparência são jsonb livre: pela API cabia megabytes num bloco só, servidos
--    a cada visita. Hoje o maior bloco tem 1 KB e a maior aparência 2,3 KB. O
--    teto do bloco é 100 mil caracteres porque a assinatura desenhada do modelo
--    Especialista pode chegar a 40 mil.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bio_blocks_data_tamanho') then
    alter table public.bio_blocks add constraint bio_blocks_data_tamanho
      check (data is null or length(data::text) <= 100000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'bio_pages_settings_tamanho') then
    alter table public.bio_pages add constraint bio_pages_settings_tamanho
      check (settings is null or length(settings::text) <= 60000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_bio_settings_tamanho') then
    alter table public.profiles add constraint profiles_bio_settings_tamanho
      check (bio_settings is null or length(bio_settings::text) <= 60000);
  end if;
end $$;
