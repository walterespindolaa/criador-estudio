-- Walter, 29/12/2026: post de cliente marcado "postado" à mão também sai da
-- fila do robô. Antes só saía quando voltava pra produção ou ajuste; marcado
-- como postado ele seguia na fila e o robô publicava de novo o que já estava
-- no ar. Quando é o próprio robô que publica, o publish_status já vira
-- "publicado" na mesma gravação, então esta regra não pega esse caso.
create or replace function public.ig_aprovacao_mudou()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if new.external_client_id is not null
     and new.approval_status is distinct from old.approval_status
     and coalesce(new.approval_status, '') <> 'aprovado'
     and new.publish_status = 'na_fila'
     and new.publish_sem_aprovacao_motivo is null then
    new.auto_publish := false;
    new.publish_status := null;
    new.publish_conferido_por := null;
    new.publish_conferido_em := null;
  end if;
  return new;
end $function$;
