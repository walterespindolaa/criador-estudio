/* ═══════════════════════════════════════════════════════════════════════════
   CRIAKUT: VITRINE VALE 30 DIAS (Walter, 07/12/2026)

   "manter o anuncio ativo por 30 dias e ai 5 dias antes de vencer ja avisar via
   email". O anúncio é a página publicada (criakut_perfis.publicado).

   - Publicar (publicado false -> true) liga 30 dias: publicado_ate = agora + 30.
   - Renovar é 1 clique: criakut_renovar() joga pra agora + 30 de novo.
   - Venceu: o robô de hora em hora desliga `publicado` e marca `vencida_em`.
     Nada é apagado. Desligar `publicado` (e não filtrar por data em cada
     função) mantém as 15 funções que já olham `publicado` valendo sem mexer.
   - Quem paga Destaque nunca vence: o robô empurra a data dele pra frente.
   - O app não grava publicado_ate nem vencida_em direto: o gatilho segura os
     dois, menos na hora de publicar ou quando é o próprio sistema
     (set_config('criakut.sistema','1')).
   Idempotente.
   ═══════════════════════════════════════════════════════════════════════════ */

alter table public.criakut_perfis add column if not exists publicado_ate timestamptz;
alter table public.criakut_perfis add column if not exists vencida_em timestamptz;

create or replace function public.criakut_validade_guarda()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('criakut.sistema', true), '') = '1' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.publicado_ate := case when new.publicado then now() + interval '30 days' end;
    new.vencida_em := null;
    return new;
  end if;
  -- Publicou agora (estava escondida ou vencida): 30 dias a partir de hoje.
  if new.publicado and not old.publicado then
    new.publicado_ate := now() + interval '30 days';
    new.vencida_em := null;
  else
    new.publicado_ate := old.publicado_ate;
    -- Escondeu na mão: deixa de contar como "vencida" (não é pra cobrar renovação).
    new.vencida_em := case when not new.publicado and old.publicado then null else old.vencida_em end;
  end if;
  return new;
end $$;

drop trigger if exists criakut_perfis_validade on public.criakut_perfis;
create trigger criakut_perfis_validade before insert or update on public.criakut_perfis
  for each row execute function public.criakut_validade_guarda();

-- Quem já está publicado ganha os 30 dias a partir de hoje.
select set_config('criakut.sistema', '1', true);
update public.criakut_perfis set publicado_ate = now() + interval '30 days'
 where publicado and publicado_ate is null;
select set_config('criakut.sistema', '', true);

/* Renovar: publica de novo por 30 dias a partir de agora. */
create or replace function public.criakut_renovar()
returns jsonb language plpgsql security definer set search_path = public as $$
declare _eu uuid := auth.uid(); _ate timestamptz;
begin
  if _eu is null then raise exception 'Entre de novo pra renovar.'; end if;
  if not public.criakut_tem_acesso() then raise exception 'O Criakut está fechado agora.'; end if;
  perform set_config('criakut.sistema', '1', true);
  update criakut_perfis
     set publicado = true, publicado_ate = now() + interval '30 days', vencida_em = null
   where user_id = _eu
  returning publicado_ate into _ate;
  perform set_config('criakut.sistema', '', true);
  if _ate is null then raise exception 'Crie sua página primeiro.'; end if;
  return jsonb_build_object('publicado_ate', _ate);
end $$;
revoke execute on function public.criakut_renovar() from public, anon;
grant execute on function public.criakut_renovar() to authenticated;

/* Robô de hora em hora: Destaque pago não vence; o resto, vencido, sai da busca. */
create or replace function public.criakut_vencer_vitrines()
returns int language plpgsql security definer set search_path = public as $$
declare _n int;
begin
  perform set_config('criakut.sistema', '1', true);
  update criakut_perfis p set publicado_ate = now() + interval '30 days'
   where p.publicado and p.publicado_ate < now() + interval '6 days' and public.criakut_eh_destaque(p.user_id);
  update criakut_perfis p set publicado = false, vencida_em = now()
   where p.publicado and p.publicado_ate is not null and p.publicado_ate <= now()
     and not public.criakut_eh_destaque(p.user_id);
  get diagnostics _n = row_count;
  perform set_config('criakut.sistema', '', true);
  return _n;
end $$;
revoke execute on function public.criakut_vencer_vitrines() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('criakut-vencer-vitrines');
exception when others then null; end $$;
select cron.schedule('criakut-vencer-vitrines', '7 * * * *', $$select public.criakut_vencer_vitrines()$$);

/* Base dos e-mails do Criakut (só o robô lifecycle-emails, service role).
   Devolve quem vence em 4 a 5 dias e quem está vencido (o robô decide entre o
   aviso do dia e a volta periódica), com o endereço certo do app, as visitas
   dos últimos 30 dias e quantos trabalhos abertos no mural pedem a função. */
drop function if exists public.criakut_emails_base();
create function public.criakut_emails_base()
returns table (user_id uuid, nome text, slug text, funcao text, publicado boolean,
               publicado_ate timestamptz, vencida_em timestamptz, base text, destaque boolean,
               visitas_30d int, pedidos_abertos int)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.nome, p.slug, p.funcao, p.publicado, p.publicado_ate, p.vencida_em,
         public.criakut_base(p.user_id), public.criakut_eh_destaque(p.user_id),
         (select count(distinct v.visitante_id) from criakut_visitas v where v.visitado_id = p.user_id and v.dia > current_date - 30)::int,
         (select count(*) from criakut_pedidos d where d.status = 'aberto' and d.autor_id <> p.user_id
            and (d.funcao = p.funcao or d.funcao = any(p.outras_funcoes)))::int
  from criakut_perfis p
  where not coalesce((select valor = 'true'::jsonb from criakut_config where chave = 'pausado'), false)
    and ((p.publicado and p.publicado_ate > now() + interval '4 days' and p.publicado_ate <= now() + interval '5 days')
      or (not p.publicado and p.vencida_em is not null));
$$;
revoke execute on function public.criakut_emails_base() from public, anon, authenticated;
grant execute on function public.criakut_emails_base() to service_role;
