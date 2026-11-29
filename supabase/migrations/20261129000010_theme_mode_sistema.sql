-- MODO DO TEMA (Walter, 29/11/2026, plano do app, fase 4). profiles.theme_mode
-- era gravado com o modo do tema escolhido (sempre 'light') e nunca lido.
-- Agora é a escolha da pessoa: 'system' (segue o celular, padrão), 'light' ou
-- 'dark'. Ninguém escolheu ainda, então todo mundo passa a seguir o celular.
alter table public.profiles alter column theme_mode set default 'system';
update public.profiles set theme_mode = 'system' where theme_mode is null or theme_mode = 'light';
