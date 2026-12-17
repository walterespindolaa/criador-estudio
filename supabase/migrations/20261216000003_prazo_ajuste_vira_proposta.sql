-- Prazo do ajuste é combinado, não imposto (Walter, 16/12/2026: "quem define
-- é a designer ou social media o prazo de ajuste").
-- Ajusta o gatilho de 20261216000002:
-- 1. Se a social mídia escolheu a data junto do ajuste (o mesmo update muda o
--    prazo), vale a dela. O gatilho não mexe.
-- 2. Sem data escolhida e com o prazo antigo vencido (ou vencendo em menos de
--    2 dias), o Cria PROPÕE hoje + 2 dias: prazo_status 'proposto', e a
--    designer topa ou sugere outra, no mesmo fluxo do prazo da 1ª entrega.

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
     and new.prazo_producao is not distinct from old.prazo_producao
     and (new.prazo_producao is null or new.prazo_producao < _novo) then
    new.prazo_producao := _novo;
    new.prazo_status := 'proposto';
    new.prazo_sugerido := null;
  end if;
  return new;
end; $$;

drop trigger if exists trg_ajuste_abre_prazo_novo on public.posts;
create trigger trg_ajuste_abre_prazo_novo
  before update of producao_status on public.posts
  for each row execute function public.ajuste_abre_prazo_novo();

-- A peça corrigida no primeiro passo vira proposta: a designer confirma.
update public.posts
   set prazo_status = 'proposto', prazo_sugerido = null
 where producao_status = 'ajuste'
   and deleted_at is null
   and assignee_id is not null
   and prazo_producao = (now() at time zone 'America/Sao_Paulo')::date + 2
   and coalesce(prazo_status, '') <> 'proposto'
   and updated_at > now() - interval '3 hours';
