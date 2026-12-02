-- POST ARQUIVADO SAI DA FILA DO PARCEIRO (Gabriela, 30/11/2026). Arquivar quer
-- dizer que a peça não vai mais pro ar; o parceiro não deve seguir trabalhando
-- nela. Troca só a condição final de parceiro_minha_fila, lendo a definição do
-- banco (mesmo jeito da 20261125000005). O que já foi entregue segue no extrato
-- e no "a receber". Idempotente.
do $$
declare
  _def text := pg_get_functiondef('public.parceiro_minha_fila'::regproc);
  _velha constant text := 'and coalesce(p.producao_status, ''aguardando'') <> ''entregue''';
begin
  if position('arquivado' in _def) > 0 then return; end if;
  if position(_velha in _def) = 0 then raise exception 'parceiro_minha_fila mudou: conferir antes'; end if;
  execute replace(_def, _velha, _velha || E'\n    and coalesce(p.approval_status, '''') <> ''arquivado''');
end;
$$;
