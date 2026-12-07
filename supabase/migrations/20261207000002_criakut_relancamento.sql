/* CRIAKUT DE VOLTA PRA TODOS (Walter, 07/12/2026: "reativar tambem em todos
   os perfis o criakut", pra usar de isca). Fim da pausa de 04/11/2026: tira a
   chave `pausado` e liga `aberto`, que vale pra toda conta, nova ou antiga.
   Não mexe em perfil, proposta nem Destaque de ninguém. Idempotente. */
insert into public.criakut_config (chave, valor) values ('pausado', 'false'::jsonb)
on conflict (chave) do update set valor = excluded.valor;
insert into public.criakut_config (chave, valor) values ('aberto', 'true'::jsonb)
on conflict (chave) do update set valor = excluded.valor;
