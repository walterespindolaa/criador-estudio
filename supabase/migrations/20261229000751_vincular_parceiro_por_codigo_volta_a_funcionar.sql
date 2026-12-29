-- Walter, 29/12/2026 (pente fino da social mídia).
-- Vincular parceiro pelo código estava quebrado desde a migration
-- 20260923000002: a função lia profiles.email, coluna que não existe
-- ("column email does not exist"). O e-mail mora em auth.users.
-- Só muda de onde vem o e-mail; o resto do corpo é igual ao que estava no ar.
create or replace function public.agencia_vincular_parceiro(_codigo text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _cod text := upper(regexp_replace(coalesce(_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  _p record;
  _papel text;
begin
  if _uid is null then raise exception 'sem sessão'; end if;
  if to_regprocedure('public.rate_touch(text, int)') is not null then
    if not public.rate_touch('vincular-parceiro:' || _uid::text, 20) then
      return jsonb_build_object('ok', false, 'erro', 'muitas_tentativas');
    end if;
  end if;
  if length(_cod) <> 6 then
    return jsonb_build_object('ok', false, 'erro', 'codigo_invalido');
  end if;
  select p.id, p.name, u.email::text as email, p.parceiro_role into _p
    from public.profiles p
    left join auth.users u on u.id = p.id
   where p.codigo_parceiro = _cod;
  if _p.id is null then
    return jsonb_build_object('ok', false, 'erro', 'nao_encontrado');
  end if;
  if _p.id = _uid then
    return jsonb_build_object('ok', false, 'erro', 'proprio_codigo');
  end if;
  _papel := case when public.eh_papel_parceiro(_p.parceiro_role) then _p.parceiro_role else 'designer' end;
  insert into public.manager_members (manager_id, member_id, name, email, status, role)
  values (_uid, _p.id, _p.name, _p.email, 'ativo', _papel)
  on conflict (manager_id, member_id) do update
    set status = 'ativo',
        role = case when public.eh_papel_parceiro(public.manager_members.role) then public.manager_members.role else excluded.role end;
  return jsonb_build_object('ok', true, 'nome', coalesce(_p.name, 'Parceiro'), 'papel', _papel, 'member_id', _p.id);
end $function$;
