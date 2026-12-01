-- APAGAR A PRÓPRIA MENSAGEM NO CHAT DO CARD (Gabriela, 30/11/2026: mandou o
-- mesmo link duas vezes no card da designer e não conseguia excluir).
-- post_approval_comments não tem regra de delete, de propósito: é histórico de
-- aprovação. Esta função apaga só fala de chat com parceiro (canal 'parceiro')
-- escrita por quem chama (author_id = auth.uid()). Comentário do cliente,
-- alfinete e recado automático de outra pessoa continuam intocáveis.
create or replace function public.apagar_minha_mensagem(_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
declare _n int;
begin
  if auth.uid() is null then raise exception 'sem sessão'; end if;
  delete from public.post_approval_comments
   where id = _id and author_id = auth.uid() and canal = 'parceiro';
  get diagnostics _n = row_count;
  if _n = 0 then raise exception 'Só dá pra apagar mensagem sua neste chat.'; end if;
  return true;
end;
$$;
revoke all on function public.apagar_minha_mensagem(uuid) from public, anon;
grant execute on function public.apagar_minha_mensagem(uuid) to authenticated;
