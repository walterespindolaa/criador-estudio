-- Walter, 07/12/2026: perfil grande (@tokstok) passava da espera do Apify e
-- dava "A busca falhou agora". A edge referencias guarda a busca em andamento
-- e lê o resultado na próxima pergunta da tela, sem pagar de novo.
alter table public.ref_profile_cache add column if not exists apify_run_id text;
alter table public.ref_profile_cache add column if not exists apify_conta uuid;
