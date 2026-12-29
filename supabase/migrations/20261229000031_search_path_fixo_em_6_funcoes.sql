-- SEARCH_PATH FIXO NAS 6 FUNÇÕES QUE O CONSELHEIRO DA SUPABASE APONTOU.
-- Walter, 29/12/2026 (auditoria de segurança). Função sem search_path fixo
-- procura tabela e função no caminho de quem chama: alguém com um esquema
-- próprio na frente poderia trocar o que ela enxerga. Assinaturas conferidas no
-- catálogo em 29/12/2026. Pode rodar de novo.
do $$
declare
  _assinatura text;
begin
  foreach _assinatura in array array[
    'public.erro_assinatura(text)',
    'public.ig_midia_zera_preparo()',
    'public.ig_aprovacao_mudou()',
    'public.ig_zerar_lembrete()',
    'public.story_tem_figurinha(text)',
    'public.story_falado(text)'
  ] loop
    if to_regprocedure(_assinatura) is null then
      raise notice 'funcao % nao existe aqui: pulei', _assinatura;
      continue;
    end if;
    execute format('alter function %s set search_path = public', _assinatura);
  end loop;
end $$;
