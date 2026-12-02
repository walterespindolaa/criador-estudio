-- Walter, 30/11/2026: "Sim, troca". Os títulos dos avisos (sino e push) saíam com
-- emoji do sistema (🎬 ✅ 💸 ...), o que vai contra a regra do Cria. O ícone de cada
-- tipo já vem do NotificationsBell (lucide), então o emoji no texto sobrava.
--
-- Em vez de recopiar as 7 funções inteiras (longas e mexidas por várias migrations),
-- tira o emoji (e o espaço depois dele) do código atual de cada função que mexe em
-- notifications e recria. Idempotente: rodar de novo não acha nada pra trocar.
do $$
declare
  _f record;
  _def text;
  _novo text;
  _padrao constant text := '[\U0001F300-\U0001FAFF☀-➿⭐▶↩]️? ?';
begin
  for _f in
    select p.oid, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prosrc ilike '%notifications%'
       and p.prosrc ~ '[\U0001F300-\U0001FAFF☀-➿⭐▶↩]'
  loop
    _def := pg_get_functiondef(_f.oid);
    _novo := regexp_replace(_def, _padrao, '', 'g');
    if _novo is distinct from _def then
      execute _novo;
      raise notice 'sem emoji: %', _f.proname;
    end if;
  end loop;
end $$;

-- Os avisos que já estão na caixa de cada um também perdem o emoji do começo.
update public.notifications
   set title = regexp_replace(title, '^[\U0001F300-\U0001FAFF☀-➿⭐▶↩]️? ?', '')
 where title ~ '^[\U0001F300-\U0001FAFF☀-➿⭐▶↩]';
