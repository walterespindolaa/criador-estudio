-- Walter, 29/12/2026 (revisão de segurança pro app de loja): o token de acesso
-- das redes (Instagram, YouTube, TikTok, LinkedIn) voltou a ficar legível pelo
-- navegador. A migration 20260724000005 tinha tirado, e um grant posterior da
-- tabela inteira devolveu. Com a política "Members read social connections", um
-- membro da equipe conseguia ler o token da dona da conta pelo REST.
-- O app só lê colunas listadas e apaga a própria conexão. Quem grava e quem lê o
-- token são as funções de servidor (service_role), que não dependem destes grants.
-- Tirar INSERT e UPDATE também fecha o caso de alguém gravar uma conexão com o
-- crm_client_id de um cliente que não é dele.
revoke all on public.social_connections from anon;
revoke all on public.social_connections from authenticated;
grant select (
  id, user_id, crm_client_id, provider, external_account_id, username,
  profile_picture_url, account_type, scopes, token_expires_at, needs_reconnect,
  connected_at, updated_at, followers_count, follows_count, media_count,
  biography, biography_em, ultimo_sync_em, ultima_tentativa_em, stories_tentativa_em
) on public.social_connections to authenticated;
grant delete on public.social_connections to authenticated;
