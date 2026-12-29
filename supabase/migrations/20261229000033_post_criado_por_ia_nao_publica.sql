-- POST CRIADO PELO TOKEN DE IA NUNCA SAI SOZINHO, E A IA NÃO ALTERA NEM APAGA POST.
-- Walter, 29/12/2026: auditoria de segurança do conector (achado A1).
--
-- A RLS de posts não muda (regra do projeto): NENHUMA política é criada,
-- alterada ou derrubada aqui. Isto é um GATILHO, do mesmo tipo dos outros 16
-- que a tabela já tem.
--
-- Por que precisa: o conector promete "nunca publica, nunca agenda, nunca
-- apaga", mas quem cumpria era só o código do cria-mcp (que grava
-- auto_publish = false). Com o mesmo token dava pra inserir direto pela API um
-- post já com auto_publish ligado e na fila do robô de publicação, ou alterar
-- e apagar post existente.
--
-- O gatilho só age quando as três coisas valem juntas:
--   1. o token tem client_id (é de IA);
--   2. o comando veio direto da API (current_user = authenticated). Dentro de
--      função security definer o usuário é o dono, então RPC e gatilho do
--      próprio sistema não são afetados;
--   3. é o comando original (pg_trigger_depth() = 1), não efeito de outro gatilho.
-- Sessão do app, service_role, robôs e RPCs seguem iguais.
--
-- No insert da IA: zera tudo que é de publicação e só aceita as etapas que o
-- conector usa (ideia, roteiro, editando). Post de cliente tem que nascer
-- "em_producao", que o portal do cliente não mostra. Alterar e apagar: recusa.

create or replace function public.posts_trava_token_de_ia()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user <> 'authenticated'
     or pg_trigger_depth() > 1
     or ((select auth.jwt()) ->> 'client_id') is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    raise insufficient_privilege using
      message = 'Uma IA conectada não pode alterar nem apagar post do Cria.',
      hint = 'Faça pelo app.';
  end if;

  -- INSERT vindo da IA: nasce rascunho, fora de qualquer fila de publicação.
  if coalesce(new.status, 'ideia') not in ('ideia', 'roteiro', 'editando') then
    raise insufficient_privilege using
      message = 'Uma IA conectada só cria post como ideia, roteiro ou em produção.';
  end if;
  if new.external_client_id is not null and new.approval_status is distinct from 'em_producao' then
    raise insufficient_privilege using
      message = 'Post de cliente criado por IA tem que nascer em produção, sem ir pro cliente.';
  end if;
  new.auto_publish := false;
  new.publicar_em := null;
  new.publish_status := null;
  new.publish_by := null;
  new.publish_conferido_por := null;
  new.publish_conferido_em := null;
  new.publish_sem_aprovacao_motivo := null;
  new.published_at := null;
  new.ig_container_id := null;
  new.ig_media_id := null;
  new.ig_permalink := null;
  new.deleted_at := null;
  return new;
end $$;

comment on function public.posts_trava_token_de_ia() is
  'Gatilho de posts: token de IA (client_id) só insere rascunho e não altera nem apaga. Não é RLS. Walter, 29/12/2026.';

drop trigger if exists trg_posts_trava_token_de_ia on public.posts;
create trigger trg_posts_trava_token_de_ia
  before insert or update or delete on public.posts
  for each row execute function public.posts_trava_token_de_ia();
