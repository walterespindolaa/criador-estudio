-- ═══════════════════════════════════════════════════════════════════════════
-- TIKTOK LIBERADO PRA TODOS · 24/12/2026
-- Walter, 24/12/2026: "Libera pra todos" / "libera e valide cada ponto". O
-- TikTok aprovou o app Cria Social Club (Live em produção desde 23/12/2026).
-- Com TikTok, YouTube e LinkedIn liberados, a trava de master nas duas
-- funções não barra mais ninguém: a linha vira só um comentário.
--
-- Mesmo jeito da 20261129000002: lê a definição do banco
-- (pg_get_functiondef) e troca só a linha da trava. Idempotente.
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare
  _f record;
  _def text;
  _velha constant text := 'if _rede not in (''linkedin'', ''youtube'') and not public.is_admin() then raise exception ''sem permissão''; end if;';
  _nova constant text := '-- TikTok, YouTube e LinkedIn liberados pra todos (24/12/2026).';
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

-- Conferência: nenhuma das duas pode ter mais a trava de master.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('validar_publicacao_rede', 'agendar_publicacao_rede')
         and position('not public.is_admin() then raise exception ''sem permissão''' in pg_get_functiondef(p.oid)) > 0) then
    raise exception 'a trava do TikTok não saiu de alguma função';
  end if;
end;
$$;

notify pgrst, 'reload schema';
