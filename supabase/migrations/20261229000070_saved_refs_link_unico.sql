-- Salvos: o mesmo link não entra duas vezes pra mesma conta (Walter, 29/12/2026).
-- Quem barra de verdade é a edge saved-fetch (compara o post, não o texto do
-- link). Este índice é a rede de baixo: pega a corrida de dois toques seguidos
-- e o link colado com e sem rastreio (?igsh=..., barra no fim). Sem lower():
-- o código do post do Instagram diferencia maiúscula de minúscula.
-- YouTube /watch fica de fora: ali o vídeo mora no ?v=, e cortar a query faria
-- dois vídeos diferentes parecerem o mesmo.
-- Conferido antes de escrever (só leitura, 29/12/2026): 193 salvos, 0 repetidos
-- por esta regra. Se aparecer repetido até a hora de rodar, o bloco abaixo
-- avisa e não cria o índice, em vez de quebrar a migration.
do $$
declare
  repetidos integer;
begin
  select count(*) into repetidos from (
    select 1
    from public.saved_refs
    where url !~* 'youtube\.com/watch'
    group by user_id, regexp_replace(split_part(split_part(url, '#', 1), '?', 1), '/+$', '')
    having count(*) > 1
  ) t;

  if repetidos > 0 then
    raise notice 'saved_refs: % link(s) repetido(s). Indice unico NAO criado; limpe os repetidos e rode de novo.', repetidos;
  else
    create unique index if not exists saved_refs_link_unico
      on public.saved_refs (user_id, regexp_replace(split_part(split_part(url, '#', 1), '?', 1), '/+$', ''))
      where url !~* 'youtube\.com/watch';
  end if;
end $$;
