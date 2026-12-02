-- TEMA PADRÃO CLARO (Walter, 02/12/2026: "quem disse pra alterar sozinho para o
-- modo escuro à noite? tem que ser opcional"). O padrão da coluna era 'system'
-- e ninguém tinha escolhido: 157 perfis estavam em 'system' só pelo padrão
-- (e 1 em 'light', escolhido). Agora o padrão é claro; escuro e "seguir o
-- sistema" continuam como escolha em Configurações.
alter table public.profiles alter column theme_mode set default 'light';
update public.profiles set theme_mode = 'light' where theme_mode is null or theme_mode = 'system';
