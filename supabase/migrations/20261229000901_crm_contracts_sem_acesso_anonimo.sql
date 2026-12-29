-- Walter, 29/12/2026 (pente fino dos contratos, segurança).
-- crm_contracts guarda valor mensal e nome de cliente. A RLS já barra quem não
-- está logado (não há policy pra anon), mas a tabela ainda dava a anon todos os
-- privilégios de tabela (select, insert, update, delete, truncate). Se um dia
-- uma policy aberta entrar por engano, o dado vaza sem mais nenhuma trava.
-- Tira o privilégio: quem não está logado não tem o que fazer nesta tabela.
revoke all on public.crm_contracts from anon;
