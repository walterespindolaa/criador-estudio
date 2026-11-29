-- ═══════════════════════════════════════════════════════════════════════════
-- YOUTUBE LIBERADO PRA TODOS · 29/11/2026
-- Walter, 29/11/2026: "ajuste todo fluxo pra liberar para alem do master e
-- todos os lugares aparecer ja pra todos". O Google verificou o app (marca e
-- acesso aos dados, escopos youtube.upload e youtube.readonly). TikTok segue
-- só master até o TikTok aprovar.
--
-- Troca só a linha da trava em validar_publicacao_rede e
-- agendar_publicacao_rede, lendo a definição que está no banco
-- (pg_get_functiondef), igual à 20261125000005. Idempotente.
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare
  _f record;
  _def text;
  _velha constant text := 'if _rede <> ''linkedin'' and not public.is_admin() then raise exception ''sem permissão''; end if;';
  _nova constant text := 'if _rede not in (''linkedin'', ''youtube'') and not public.is_admin() then raise exception ''sem permissão''; end if;';
begin
  for _f in
    select p.oid, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('validar_publicacao_rede', 'agendar_publicacao_rede')
  loop
    _def := pg_get_functiondef(_f.oid);
    if position(_velha in _def) = 0 then
      continue; -- já liberada
    end if;
    execute replace(_def, _velha, _nova);
  end loop;
end;
$$;

-- Conferência: as duas têm que estar com a regra nova.
do $$
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('validar_publicacao_rede', 'agendar_publicacao_rede')
         and position('_rede not in (''linkedin'', ''youtube'')' in pg_get_functiondef(p.oid)) > 0) <> 2 then
    raise exception 'a trava do YouTube não saiu de alguma função';
  end if;
end;
$$;

notify pgrst, 'reload schema';
