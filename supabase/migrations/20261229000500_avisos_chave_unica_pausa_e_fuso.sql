-- AVISOS: CHAVE ÚNICA, PAUSA GERAL, FUSO DA PESSOA E FALHA QUE SEMPRE CHEGA
-- (Walter, 29/12/2026: "preciso que lapidemos 100% a parte de notificacoes,
-- principalmente que será o nosso principal meio de puxar as pessoas de volta").
--
-- Continuação de 20261229000020 e 000021. Cinco mudanças, nenhuma em RLS:
--
--   1. notifications.chave + índice único (user_id, chave). O robô diário passa
--      a gravar uma chave por aviso ("volte:3:2026-12-26", "resumo_dia:2026-12-29").
--      Rodar o robô duas vezes no mesmo dia bate no índice e a segunda linha é
--      recusada. Antes a trava era "já tem um desse tipo nas últimas 20 horas",
--      que falha quando as duas rodadas se cruzam. Coluna nula continua valendo
--      pra todo aviso que não vem do robô (gatilhos, sino), e nulo não colide.
--   2. Tipos novos entram nas categorias: teste_acabando, pagamento_falhou,
--      publicacao_falhou, resumo_semana, lembrete_criar, radar_pautas e criakut
--      (categoria própria, pra proposta e mensagem do Criakut não ficarem
--      escondidas em "Avisos da conta").
--   3. Pausa geral: notification_prefs.pausado = true segura todo push de uma
--      vez (o sino segue recebendo). É o "silenciar com um toque".
--   4. Fuso: o silêncio das 22h às 7h e a virada do teto do dia usam
--      notification_prefs.fuso quando o aparelho informou (ex.: Europe/Lisbon).
--      Sem fuso ou com fuso inválido, Brasília, como antes.
--   5. Falha de publicação, conferência de publicação e pagamento recusado
--      passam por cima do interruptor de categoria: são avisos que custam caro
--      quando não chegam. Só a pausa geral segura.
--
-- Idempotente: add column if not exists, create index if not exists,
-- create or replace com a mesma assinatura e o mesmo retorno.

alter table public.notifications add column if not exists chave text;

-- Índice inteiro (não parcial) de propósito: o ON CONFLICT do PostgREST precisa
-- de um índice único sem WHERE. Linha com chave nula nunca colide com outra.
create unique index if not exists notifications_user_chave_uidx
  on public.notifications (user_id, chave);

comment on column public.notifications.chave is
  'Chave de idempotencia do aviso (tipo + periodo + referencia). Unica por pessoa. Nula nos avisos que nao vem do robo.';

create or replace function public.notif_categoria(_tipo text)
returns text
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select case _tipo
    when 'lead' then 'leads'
    when 'cria_post' then 'clientes'
    when 'comentario_cliente' then 'clientes'
    when 'cronograma' then 'clientes'
    when 'roteiro' then 'clientes'
    when 'material' then 'clientes'
    when 'cliente_atrasado' then 'clientes'
    when 'renovacao_cliente' then 'clientes'
    when 'aprovacao_pendente' then 'clientes'
    when 'radar_pautas' then 'clientes'
    when 'resumo_dia' then 'lembretes'
    when 'resumo_semana' then 'lembretes'
    when 'lembrete_postar' then 'lembretes'
    when 'lembrete_criar' then 'lembretes'
    when 'post_saiu' then 'lembretes'
    when 'meta_semana' then 'lembretes'
    when 'posts_pendentes' then 'lembretes'
    when 'story' then 'lembretes'
    when 'captacao_amanha' then 'lembretes'
    when 'aniversario_cliente' then 'lembretes'
    when 'prazo_amanha' then 'lembretes'
    -- Produção com parceiros (29/12/2026): tudo que é peça delegada e cachê.
    when 'demanda_nova' then 'producao'
    when 'demanda_ajuste' then 'producao'
    when 'demanda_entregue' then 'producao'
    when 'demanda_prazo' then 'producao'
    when 'demanda_comentario' then 'producao'
    when 'demanda_prazo_amanha' then 'producao'
    when 'demanda_atrasada' then 'producao'
    when 'demanda_aprovada' then 'producao'
    when 'demanda_cliente' then 'producao'
    when 'demanda_status' then 'producao'
    when 'demanda_urgente' then 'producao'
    when 'demanda_removida' then 'producao'
    when 'gravacao_escalado' then 'producao'
    when 'cache_aviso' then 'producao'
    when 'cache_pago' then 'producao'
    when 'resumo_semana_ig' then 'conquistas'
    when 'meta_batida' then 'conquistas'
    when 'dica_dia' then 'conquistas'
    when 'habito_semana' then 'conquistas'
    when 'post_publicado' then 'conquistas'
    when 'ideia_criada' then 'conquistas'
    when 'comissao_paga' then 'conquistas'
    -- Criakut (29/12/2026): proposta, mensagem, avaliação e Destaque.
    when 'criakut' then 'criakut'
    when 'criakut_destaque_pix' then 'criakut'
    when 'parceiro' then 'avisos'
    when 'volte' then 'avisos'
    when 'acesso_vencendo' then 'avisos'
    when 'teste_acabando' then 'avisos'
    when 'pagamento_falhou' then 'avisos'
    when 'publicacao_falhou' then 'avisos'
    when 'publicacao_instagram' then 'avisos'
    else 'avisos' end
$function$;

create or replace function public.quer_push(_user uuid, _tipo text)
returns boolean
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  _prefs jsonb;
  _fuso text;
  _agora_local timestamp;
  _hora int;
  _hoje int;
  -- Criados pelo sino quando a pessoa abre o app: ela já está olhando pra
  -- tela, push no mesmo aparelho é ruído. Ficam só no sino.
  _so_no_sino constant text[] := array['dica_dia', 'lembrete_postar', 'posts_pendentes'];
  -- Só valem na hora: passam do silêncio da noite.
  _na_hora constant text[] := array['lead', 'comentario_cliente', 'cria_post', 'post_saiu',
                                    'publicacao_instagram', 'publicacao_falhou'];
  -- Não disputam vaga no teto do dia.
  _fora_do_teto constant text[] := array['post_saiu', 'publicacao_instagram', 'publicacao_falhou', 'cria_post',
                                         'comentario_cliente', 'cronograma', 'roteiro', 'material', 'demanda_ajuste',
                                         'pagamento_falhou', 'teste_acabando'];
  -- Passam por cima do interruptor de categoria: falha que custa caro.
  _sempre constant text[] := array['publicacao_instagram', 'publicacao_falhou', 'pagamento_falhou'];
begin
  if _tipo = any(_so_no_sino) then return false; end if;

  select coalesce(p.notification_prefs, '{}'::jsonb) into _prefs
    from public.profiles p where p.id = _user;
  _prefs := coalesce(_prefs, '{}'::jsonb);

  -- Pausa geral (29/12/2026): um toque em Configurações segura tudo.
  if (_prefs ->> 'pausado') = 'true' then return false; end if;

  -- Preferência por categoria (ausente = ligado). Comparado como texto: um
  -- valor torto no JSON não derruba a função.
  if not (_tipo = any(_sempre))
     and (_prefs ->> public.notif_categoria(_tipo)) = 'false' then
    return false;
  end if;

  -- Hora local da pessoa. Fuso inválido cai em Brasília em vez de dar erro
  -- (erro aqui faria o gatilho desistir do push).
  _fuso := coalesce(nullif(btrim(_prefs ->> 'fuso'), ''), 'America/Sao_Paulo');
  begin
    _agora_local := now() at time zone _fuso;
  exception when others then
    _fuso := 'America/Sao_Paulo';
    _agora_local := now() at time zone _fuso;
  end;

  -- Silêncio das 22h às 7h. O sino continua recebendo tudo, só o push é segurado.
  _hora := extract(hour from _agora_local)::int;
  if (_hora >= 22 or _hora < 7) and not (_tipo = any(_na_hora)) then
    return false;
  end if;

  if _tipo = any(_fora_do_teto) then return true; end if;

  -- Teto: 8 pushes por dia por pessoa. Conta só o que disputa o teto; a partir
  -- do 9º, só o sino recebe. O dia vira à meia-noite do fuso da pessoa.
  select count(*) into _hoje
    from public.notifications n
   where n.user_id = _user
     and not (n.type = any(_so_no_sino))
     and not (n.type = any(_fora_do_teto))
     and n.created_at >= date_trunc('day', _agora_local) at time zone _fuso;
  if _hoje > 8 then return false; end if;

  return true;
end $function$;

revoke all on function public.quer_push(uuid, text) from public, anon;
grant execute on function public.quer_push(uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';

-- Conferência depois de rodar:
--   select public.notif_categoria('criakut');            -- criakut
--   select public.notif_categoria('teste_acabando');     -- avisos
--   select public.quer_push(auth.uid(), 'dica_dia');     -- false
--   select indexdef from pg_indexes where indexname = 'notifications_user_chave_uidx';
