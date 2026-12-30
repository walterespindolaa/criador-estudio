-- PRÉVIA DO LINK DO CONTRATO NO WHATSAPP (Walter, 30/12/2026)
-- "melhore as imagens quando enviar o link do cria no whatsapp... o contrato"
--
-- O WhatsApp não roda o app: quem responde é o middleware da Vercel, com a
-- chave pública (anon). Pra dizer "Fulano te enviou um contrato" ele precisa
-- do nome de quem enviou, e só disso.
--
-- Por que função nova em vez de usar contrato_ver: contrato_ver marca o
-- contrato como VISTO na primeira abertura por link. O robô do WhatsApp abrindo
-- a prévia não é a pessoa lendo, então não pode mexer no status. Esta aqui só
-- lê (stable) e devolve UMA informação: o nome de quem emitiu, o mesmo que a
-- página do contrato já mostra a quem tem o link.
--
-- Nunca sai daqui: valor, prazo, cláusula, documento, nome ou e-mail de quem
-- vai assinar. Contrato entre duas contas do Cria (só abre logado), rascunho,
-- cancelado, recusado ou vencido: devolve null e a prévia fica genérica
-- ("Você recebeu um contrato"), igual à de um link que não existe. O token tem
-- 64 caracteres hex sorteados, então não dá pra descobrir contrato por chute.

create or replace function public.contrato_previa(_token text)
returns jsonb
language sql
stable security definer
set search_path = public
as $$
  select jsonb_build_object('tipo', 'contrato', 'conta_nome', nullif(trim(c.emissor_nome), ''))
    from public.contratos_aceite c
   where _token is not null
     and length(_token) = 64
     and c.token = _token
     and c.contraparte_user_id is null
     and (c.status = 'aceito'
          or (c.status in ('enviado', 'visto') and (c.expira_em is null or c.expira_em > now())))
   limit 1
$$;

revoke all on function public.contrato_previa(text) from public;
grant execute on function public.contrato_previa(text) to anon, authenticated;
