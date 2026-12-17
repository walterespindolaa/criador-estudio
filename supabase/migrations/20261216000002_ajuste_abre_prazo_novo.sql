-- Ajuste abre prazo novo pro parceiro (Walter, 16/12/2026).
-- "O cliente solicita algum ajuste só que já passou o prazo. A designer me
-- entregou a primeira versão no prazo, só que quando eu coloco pra ajuste ele
-- fica com atrasou. Deveria abrir uma data nova de entrega."
-- O card voltava pra "Em ajuste" com o prazo da 1ª entrega (ex.: 09/12) e
-- aparecia "atrasou 7 dias" em vermelho, culpando quem entregou em dia.
-- Agora, quando a peça entra em ajuste e o prazo é antes de daqui a 2 dias,
-- o prazo vira hoje + 2 dias (horário de Brasília). Prazo mais longo que isso
-- fica como está. Gatilho no banco, e não na tela, porque o ajuste nasce de
-- mais de um lugar (pedir ajuste, mandar o pedido do cliente pro parceiro).

create or replace function public.ajuste_abre_prazo_novo()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  _novo date := (now() at time zone 'America/Sao_Paulo')::date + 2;
begin
  if new.producao_status = 'ajuste'
     and old.producao_status is distinct from 'ajuste'
     and new.assignee_id is not null
     and (new.prazo_producao is null or new.prazo_producao < _novo) then
    new.prazo_producao := _novo;
  end if;
  return new;
end; $$;

drop trigger if exists trg_ajuste_abre_prazo_novo on public.posts;
create trigger trg_ajuste_abre_prazo_novo
  before update of producao_status on public.posts
  for each row execute function public.ajuste_abre_prazo_novo();

-- Peça que já está em ajuste com prazo vencido (a que gerou a reclamação).
update public.posts
   set prazo_producao = (now() at time zone 'America/Sao_Paulo')::date + 2
 where producao_status = 'ajuste'
   and deleted_at is null
   and assignee_id is not null
   and entregue_em is not null
   and prazo_producao < (now() at time zone 'America/Sao_Paulo')::date;
