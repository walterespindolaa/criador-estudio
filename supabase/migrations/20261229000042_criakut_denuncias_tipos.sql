-- Walter, 29/12/2026: denúncia só existia pra recado, tópico, resposta e
-- página. A Apple (diretriz 1.2) quer denúncia em todo conteúdo de usuário,
-- então entram: mensagem da conversa privada, trabalho do mural, peça do
-- portfólio e depoimento. E toda denúncia NOVA avisa os admins pelo sino, pra
-- dar pra agir em até 24 horas (antes só aparecia pra quem abrisse o painel).

alter table public.criakut_denuncias drop constraint if exists criakut_denuncias_tipo_check;
alter table public.criakut_denuncias add constraint criakut_denuncias_tipo_check
  check (tipo = any (array['recado','topico','resposta','perfil','mensagem','pedido','portfolio','depoimento']));

create or replace function public.criakut_denunciar(_tipo text, _alvo uuid, _motivo text default null)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  _eu uuid := public.criakut_porta('denuncia', 10);
  _dono uuid; _n int; _nova boolean; _a record; _rotulo text;
begin
  if _tipo not in ('recado','topico','resposta','perfil','mensagem','pedido','portfolio','depoimento') then
    raise exception 'Tipo inválido.';
  end if;
  _dono := case _tipo
    when 'recado' then (select autor_id from criakut_recados where id = _alvo)
    when 'topico' then (select autor_id from criakut_topicos where id = _alvo)
    when 'resposta' then (select autor_id from criakut_respostas where id = _alvo)
    -- Mensagem: só quem está na conversa denuncia (ninguém de fora adivinha id).
    when 'mensagem' then (select m.autor_id from criakut_mensagens m
                            join criakut_propostas p on p.id = m.proposta_id
                           where m.id = _alvo and not m.sistema and _eu in (p.contratante_id, p.contratado_id))
    when 'pedido' then (select autor_id from criakut_pedidos where id = _alvo)
    when 'portfolio' then (select user_id from criakut_portfolio where id = _alvo)
    when 'depoimento' then (select autor_id from criakut_avaliacoes where id = _alvo and depoimento is not null)
    else (select user_id from criakut_perfis where user_id = _alvo) end;
  if _dono is null then raise exception 'Não encontrei o que você quer denunciar.'; end if;
  if _dono = _eu then raise exception 'Não dá pra denunciar o que é seu.'; end if;
  insert into criakut_denuncias (autor_id, tipo, alvo_id, motivo)
  values (_eu, _tipo, _alvo, nullif(left(trim(coalesce(_motivo, '')), 300), ''))
  on conflict (autor_id, tipo, alvo_id) do nothing;
  _nova := found;
  select count(*) into _n from criakut_denuncias where tipo = _tipo and alvo_id = _alvo and not resolvida;
  if _n >= 3 then
    if _tipo = 'recado' then update criakut_recados set oculto = true where id = _alvo;
    elsif _tipo = 'topico' then update criakut_topicos set oculto = true where id = _alvo;
    elsif _tipo = 'resposta' then update criakut_respostas set oculto = true where id = _alvo;
    end if;
  end if;
  -- Aviso pros admins só na denúncia nova (repetir a mesma não gera outro).
  if _nova then
    _rotulo := case _tipo when 'recado' then 'recado' when 'topico' then 'tópico' when 'resposta' then 'resposta'
      when 'perfil' then 'página' when 'mensagem' then 'mensagem de conversa' when 'pedido' then 'trabalho do mural'
      when 'portfolio' then 'peça de portfólio' else 'depoimento' end;
    for _a in select id from profiles where role = 'admin' loop
      perform public.criakut_avisar_link(_a.id, 'Nova denúncia no Criakut',
        'Denunciaram ' || _rotulo || coalesce(': ' || nullif(left(trim(coalesce(_motivo, '')), 160), ''), '') || '. Olhe em até 24 horas.',
        '/app/cf-admin-panel');
    end loop;
  end if;
end $function$;
revoke all on function public.criakut_denunciar(text, uuid, text) from public, anon;
grant execute on function public.criakut_denunciar(text, uuid, text) to authenticated;
