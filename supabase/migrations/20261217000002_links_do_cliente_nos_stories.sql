-- LINKS DO CLIENTE NA SEMANA DE STORIES (Gabriela, 16/12/2026: "deixar salvo
-- esses links úteis dos clientes, mas não na parte de Links úteis: na parte
-- onde eu tenho a visualização de todos os stories da semana").
-- Lista curta de { nome, url } (iFood, WhatsApp, site...) que a social mídia
-- copia com um toque na hora de colar a figurinha de link. Fica no cliente
-- externo, separada de useful_links (Drive e materiais da ficha). A RLS de
-- external_clients já cobre dono e equipe; nada muda em posts.
alter table public.external_clients
  add column if not exists links_stories jsonb not null default '[]'::jsonb;

notify pgrst, 'reload schema';
