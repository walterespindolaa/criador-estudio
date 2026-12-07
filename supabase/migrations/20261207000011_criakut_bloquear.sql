-- BLOQUEAR NO CRIAKUT (Walter, 07/12/2026: "pode fazer as pendencias").
-- A regra 1.2 da Apple pede, em app com conteúdo de outras pessoas, denunciar
-- E bloquear quem abusa. Denunciar já existia (3 denúncias escondem).
-- Bloquear: some pra mim o que a pessoa escreve (recados, tópicos e respostas)
-- e ela não me alcança mais (recado na minha página, pedido de orçamento,
-- proposta no meu trabalho, mensagem em conversa aberta). Vale nos dois
-- sentidos pra contato. Quem foi bloqueado não fica sabendo.

create table if not exists public.criakut_bloqueios (
  quem       uuid not null references auth.users(id) on delete cascade,
  bloqueado  uuid not null references auth.users(id) on delete cascade,
  criado_em  timestamptz not null default now(),
  primary key (quem, bloqueado),
  check (quem <> bloqueado)
);
alter table public.criakut_bloqueios enable row level security;
revoke all on public.criakut_bloqueios from anon, authenticated;

create or replace function public.criakut_bloqueio_entre(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from criakut_bloqueios
                 where (quem = _a and bloqueado = _b) or (quem = _b and bloqueado = _a));
$$;
revoke all on function public.criakut_bloqueio_entre(uuid, uuid) from public, anon, authenticated;

-- Bloqueia ou desbloqueia pela página (slug): o id da pessoa nunca vai pra tela.
create or replace function public.criakut_bloquear(_slug text, _bloquear boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare _eu uuid := public.criakut_porta('bloquear', 20); _alvo uuid;
begin
  select user_id into _alvo from criakut_perfis where slug = lower(_slug);
  if _alvo is null then raise exception 'Não encontrei essa página.'; end if;
  if _alvo = _eu then raise exception 'Não dá pra bloquear você mesma.'; end if;
  if coalesce(_bloquear, true) then
    insert into criakut_bloqueios (quem, bloqueado) values (_eu, _alvo) on conflict do nothing;
  else
    delete from criakut_bloqueios where quem = _eu and bloqueado = _alvo;
  end if;
end $$;
revoke all on function public.criakut_bloquear(text, boolean) from public, anon;
grant execute on function public.criakut_bloquear(text, boolean) to authenticated;

create or replace function public.criakut_bloqueados()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.criakut_autor_json(b.bloqueado) order by b.criado_em desc), '[]'::jsonb)
  from criakut_bloqueios b where b.quem = auth.uid();
$$;
revoke all on function public.criakut_bloqueados() from public, anon;
grant execute on function public.criakut_bloqueados() to authenticated;

-- Encaixa o bloqueio nas funções que já existem, trocando só o trecho certo
-- (o resto de cada função fica como está no banco). Se o trecho não existir,
-- para com erro em vez de seguir sem o bloqueio.
do $$
declare
  _r record; _def text; _novo text;
  _nb text := ' and not exists (select 1 from criakut_bloqueios bq where bq.quem = _eu and bq.bloqueado = ';
begin
  for _r in select * from (values
    ('public.criakut_recados(text,integer,integer)'::regprocedure,
     'where r.dono_id = _p.user_id and r.apagado_em is null and not r.oculto',
     'where r.dono_id = _p.user_id and r.apagado_em is null and not r.oculto' || _nb || 'r.autor_id)'),
    ('public.criakut_comunidade(text)'::regprocedure,
     'where t.comunidade_id = _c.id and t.apagado_em is null',
     'where t.comunidade_id = _c.id and t.apagado_em is null' || _nb || 't.autor_id)'),
    ('public.criakut_topico(uuid)'::regprocedure,
     'where r.topico_id = _t.id and r.apagado_em is null',
     'where r.topico_id = _t.id and r.apagado_em is null' || _nb || 'r.autor_id)'),
    ('public.criakut_recado_escrever(uuid,text)'::regprocedure,
     'if _dono = _eu then raise exception ''Recado é pra página dos outros.''; end if;',
     'if _dono = _eu then raise exception ''Recado é pra página dos outros.''; end if;
  if public.criakut_bloqueio_entre(_eu, _dono) then raise exception ''Essa página não está disponível.''; end if;'),
    ('public.criakut_pedir_orcamento(uuid,text,text,integer,text,date,boolean)'::regprocedure,
     'if _contratado = _eu then raise exception ''Não dá pra pedir orçamento pra você mesma.''; end if;',
     'if _contratado = _eu then raise exception ''Não dá pra pedir orçamento pra você mesma.''; end if;
  if public.criakut_bloqueio_entre(_eu, _contratado) then raise exception ''Essa página não está disponível.''; end if;'),
    ('public.criakut_propor(uuid,text,integer,text,date)'::regprocedure,
     'if _d.autor_id = _eu then raise exception ''Esse trabalho é seu.''; end if;',
     'if _d.autor_id = _eu then raise exception ''Esse trabalho é seu.''; end if;
  if public.criakut_bloqueio_entre(_eu, _d.autor_id) then raise exception ''Esse trabalho não está mais aberto.''; end if;'),
    ('public.criakut_mensagem(uuid,text,text,text,boolean)'::regprocedure,
     'if _p.status in (''recusada'',''cancelada'') then raise exception ''Essa conversa foi encerrada.''; end if;',
     'if _p.status in (''recusada'',''cancelada'') then raise exception ''Essa conversa foi encerrada.''; end if;
  if public.criakut_bloqueio_entre(_p.contratante_id, _p.contratado_id) then raise exception ''Essa conversa foi encerrada.''; end if;')
  ) as t(fn, antes, depois)
  loop
    _def := pg_get_functiondef(_r.fn);
    if position('criakut_bloque' in _def) > 0 then continue; end if; -- já aplicado
    _novo := replace(_def, _r.antes, _r.depois);
    if _novo = _def then raise exception 'Trecho não encontrado em %', _r.fn; end if;
    execute _novo;
  end loop;
end $$;
