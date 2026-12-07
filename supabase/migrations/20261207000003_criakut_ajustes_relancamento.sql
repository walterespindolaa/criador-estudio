/* CRIAKUT: AJUSTES DO RELANÇAMENTO (validação de ponta a ponta, 07/12/2026)

   1. A pausa (04/11) só saía por SQL: o painel do admin não tinha a chave.
      Agora criakut_admin_config aceita 'pausado' e o painel devolve o estado
      e quantas vitrines estão vencidas.
   2. Página escondida ou vencida abria "não existe" pra quem negocia com a
      pessoa: o link do autor no mural e o avatar na conversa levavam pra
      lugar nenhum. Agora ela abre pra quem tem proposta com a dona da página,
      e também quando a dona tem trabalho aberto no mural. Na busca continua
      sem aparecer.
   Idempotente: as trocas de texto só pegam a versão antiga das funções. */

create or replace function public.criakut_admin_config(_chave text, _ligar boolean)
 returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if not public.is_admin() then raise exception 'Só admin.'; end if;
  if _chave not in ('aberto','destaque_ativo','pausado') then raise exception 'Chave inválida.'; end if;
  insert into criakut_config (chave, valor) values (_chave, to_jsonb(coalesce(_ligar, false)))
  on conflict (chave) do update set valor = excluded.valor;
end $function$;

do $$
declare _def text;
begin
  _def := pg_get_functiondef('public.criakut_admin_painel()'::regprocedure);
  if position('''pausado''' in _def) = 0 then
    _def := replace(_def,
      $a$'aberto', coalesce((select valor = 'true'::jsonb from criakut_config where chave = 'aberto'), false),$a$,
      $a$'aberto', coalesce((select valor = 'true'::jsonb from criakut_config where chave = 'aberto'), false),
    'pausado', coalesce((select valor = 'true'::jsonb from criakut_config where chave = 'pausado'), false),
    'vencidas', (select count(*) from criakut_perfis where not publicado and vencida_em is not null),$a$);
    execute _def;
  end if;

  _def := pg_get_functiondef('public.criakut_perfil(text)'::regprocedure);
  if position('criakut_propostas c2' in _def) = 0 then
    _def := replace(_def,
      $a$if _p.user_id <> _eu and (not _p.publicado or not public.criakut_tem_acesso()) then return null; end if;$a$,
      $a$if _p.user_id <> _eu and (not public.criakut_tem_acesso() or (not _p.publicado
       and not exists (select 1 from criakut_propostas c2 where (c2.contratante_id = _eu and c2.contratado_id = _p.user_id)
                                                          or (c2.contratado_id = _eu and c2.contratante_id = _p.user_id))
       and not exists (select 1 from criakut_pedidos d2 where d2.autor_id = _p.user_id and d2.status = 'aberto'))) then return null; end if;$a$);
    if position('criakut_propostas c2' in _def) = 0 then raise exception 'criakut_perfil mudou: troca não aplicada'; end if;
    execute _def;
  end if;
end $$;
