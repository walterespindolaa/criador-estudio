-- Walter, 29/12/2026: a Apple (diretriz 1.2) pede filtro de conteúdo ofensivo em
-- tudo que o usuário publica. Filtro simples e do lado do banco, pra valer em
-- qualquer porta (função ou gravação direta): lista curta e curada de palavrão,
-- xingamento de ódio e termo sexual explícito, comparada sem acento, sem
-- maiúscula e em palavra inteira. A lista mora em tabela pra dar pra ajustar
-- sem migration nova (só o painel SQL mexe: sem policy, ninguém lê pelo app).

create table if not exists public.criakut_palavras_vetadas (
  termo text primary key check (termo ~ '^[a-z0-9]+( [a-z0-9]+)*$' and char_length(termo) between 2 and 40),
  criado_em timestamptz not null default now()
);
alter table public.criakut_palavras_vetadas enable row level security;
revoke all on table public.criakut_palavras_vetadas from anon, authenticated;

-- Termos já normalizados (minúsculo, sem acento). De fora, de propósito, o que
-- tem uso comum inocente: "foda", "rola", "nude", "sexo", "macaco", "idiota",
-- e "conteúdo adulto" (quem escreve "não faço conteúdo adulto" não pode ser barrado).
insert into public.criakut_palavras_vetadas (termo) values
  ('porra'), ('caralho'), ('caralha'), ('merda'), ('bosta'),
  ('puta'), ('putas'), ('putinha'), ('putaria'), ('filho da puta'), ('filha da puta'),
  ('fdp'), ('vsf'), ('vtnc'), ('tnc'), ('pqp'), ('foda se'), ('fodase'), ('foder'), ('fodido'), ('fodida'),
  ('arrombado'), ('arrombada'), ('cuzao'), ('cuzona'), ('no cu'), ('seu cu'), ('teu cu'),
  ('vagabunda'), ('vagabundo'), ('vadia'), ('desgracado'), ('desgracada'),
  ('buceta'), ('boceta'), ('xoxota'), ('xereca'), ('piroca'), ('punheta'), ('boquete'), ('siririca'),
  ('porno'), ('pornografia'), ('pornografico'), ('sexo explicito'), ('onlyfans'),
  ('garota de programa'), ('prostituta'), ('prostituicao'),
  ('estupro'), ('estuprar'), ('estuprador'), ('pedofilo'), ('pedofilia'),
  ('viado'), ('viadinho'), ('bicha'), ('bichona'), ('boiola'), ('sapatao'), ('traveco'), ('crioulo'),
  ('preto imundo'), ('preta imunda'), ('negro imundo'), ('negra imunda'),
  ('retardado'), ('retardada'), ('mongoloide'),
  ('se mata'), ('vai se matar'), ('vou te matar')
on conflict (termo) do nothing;

-- Tem termo vetado? Troca 0/1/3/4/@/$ por letra antes (put4, m3rda) e confere em
-- palavra inteira (\m e \M), pra "computador" não bater em nada.
-- security definer: a tabela não tem policy e a função roda dentro de gatilho
-- disparado pela própria pessoa (ex.: salvar o "sobre" da página).
create or replace function public.criakut_tem_palavrao(_t text)
returns boolean
language sql
stable
security definer
set search_path = public
as $function$
  select coalesce(_t, '') <> '' and exists (
    select 1
    from (select string_agg(replace(termo, ' ', '\s+'), '|') as r from criakut_palavras_vetadas) x
    where x.r is not null
      and translate(public.criakut_norm(_t), '0134@$', 'oieaas') ~ ('\m(' || x.r || ')\M'));
$function$;
revoke all on function public.criakut_tem_palavrao(text) from public, anon;
grant execute on function public.criakut_tem_palavrao(text) to authenticated, service_role;

-- Gatilho genérico: recebe os nomes das colunas de texto e recusa com mensagem
-- amigável. Só olha o que mudou, pra contador e "oculto" não reprovarem texto
-- antigo. Em gatilho (e não dentro de cada função) pra cobrir toda porta de
-- escrita de uma vez, sem reescrever cinco funções.
create or replace function public.criakut_filtro_trg()
returns trigger
language plpgsql
set search_path = public
as $function$
declare
  _novo jsonb := to_jsonb(new);
  _velho jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  _c text; _i int;
begin
  for _i in 0 .. tg_nargs - 1 loop
    _c := tg_argv[_i];
    if (_novo ->> _c) is not null
       and (tg_op = 'INSERT' or (_novo ->> _c) is distinct from (_velho ->> _c))
       and public.criakut_tem_palavrao(_novo ->> _c) then
      raise exception 'Esse texto tem palavra que não cabe no Criakut. Reescreva sem ofensa nem conteúdo adulto.';
    end if;
  end loop;
  return new;
end $function$;
revoke all on function public.criakut_filtro_trg() from public, anon, authenticated;

drop trigger if exists criakut_recados_filtro on public.criakut_recados;
create trigger criakut_recados_filtro before insert or update on public.criakut_recados
  for each row execute function public.criakut_filtro_trg('texto');

drop trigger if exists criakut_topicos_filtro on public.criakut_topicos;
create trigger criakut_topicos_filtro before insert or update on public.criakut_topicos
  for each row execute function public.criakut_filtro_trg('titulo', 'texto');

drop trigger if exists criakut_respostas_filtro on public.criakut_respostas;
create trigger criakut_respostas_filtro before insert or update on public.criakut_respostas
  for each row execute function public.criakut_filtro_trg('texto');

drop trigger if exists criakut_pedidos_filtro on public.criakut_pedidos;
create trigger criakut_pedidos_filtro before insert or update on public.criakut_pedidos
  for each row execute function public.criakut_filtro_trg('titulo', 'descricao', 'nicho', 'prazo_texto');

drop trigger if exists criakut_comunidades_filtro on public.criakut_comunidades;
create trigger criakut_comunidades_filtro before insert or update on public.criakut_comunidades
  for each row execute function public.criakut_filtro_trg('nome', 'descricao');

drop trigger if exists criakut_servicos_filtro on public.criakut_servicos;
create trigger criakut_servicos_filtro before insert or update on public.criakut_servicos
  for each row execute function public.criakut_filtro_trg('titulo', 'detalhe');

drop trigger if exists criakut_portfolio_filtro on public.criakut_portfolio;
create trigger criakut_portfolio_filtro before insert or update on public.criakut_portfolio
  for each row execute function public.criakut_filtro_trg('legenda');

-- DEPOIMENTO: além do filtro, passa pela máscara de contato (telefone, e-mail e
-- link viram "••••"), que recado e tópico já usavam e o depoimento pulava.
create or replace function public.criakut_avaliacao_texto_trg()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if new.depoimento is not null and (tg_op = 'INSERT' or new.depoimento is distinct from old.depoimento) then
    if public.criakut_tem_palavrao(new.depoimento) then
      raise exception 'Esse texto tem palavra que não cabe no Criakut. Reescreva sem ofensa nem conteúdo adulto.';
    end if;
    new.depoimento := nullif(public.criakut_mascarar(new.depoimento), '');
  end if;
  return new;
end $function$;
revoke all on function public.criakut_avaliacao_texto_trg() from public, anon, authenticated;

drop trigger if exists criakut_avaliacoes_texto on public.criakut_avaliacoes;
create trigger criakut_avaliacoes_texto before insert or update on public.criakut_avaliacoes
  for each row execute function public.criakut_avaliacao_texto_trg();
