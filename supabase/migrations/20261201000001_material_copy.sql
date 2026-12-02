-- COPY DO MATERIAL (Walter, 01/12/2026: "aqui poderia ter um campo para:
-- briefing, campo para copy tbm, deixar um pouco maior, é na parte de
-- material"). O briefing continua em client_materials.description; a copy
-- (o texto que vai escrito na arte) ganha coluna própria, pra designer copiar
-- sem garimpar no meio do briefing.
alter table public.client_materials add column if not exists copy_texto text;

-- material_abrir (o card que o parceiro abre) passa a devolver a copy.
-- Troca só a linha do briefing na definição que está no banco. Idempotente.
do $$
declare
  _def text := pg_get_functiondef('public.material_abrir'::regproc);
  _velha constant text := '''briefing'', _m.description,';
begin
  if position('''copy''' in _def) > 0 then return; end if;
  if position(_velha in _def) = 0 then raise exception 'material_abrir mudou: conferir antes'; end if;
  execute replace(_def, _velha, _velha || E'\n    ''copy'', _m.copy_texto,');
end;
$$;

notify pgrst, 'reload schema';
