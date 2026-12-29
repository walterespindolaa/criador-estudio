// Renova tokens long-lived do Instagram antes de expirarem.
// O token da "Instagram API with Instagram login" dura 60 dias e pode ser renovado
// (ig_refresh_token) enquanto ainda é válido e tem >24h de vida. Sem isto, toda
// conexão morria em ~60 dias silenciosamente.
//
// Rodada por cron (ver migration ..._instagram_refresh_cron.sql) com header
// x-internal-secret. Renova quem expira nos próximos REFRESH_WINDOW_DAYS dias.
import { createClient } from 'npm:@supabase/supabase-js@2';

const REFRESH_WINDOW_DAYS = 10;

type Conexao = { id: string; access_token: string | null; user_id: string | null; crm_client_id: string | null; username: string | null };

/* TOKEN MORTO AVISA ALGUÉM (Walter, 29/12/2026). A conexão virava
   needs_reconnect em silêncio: a pessoa só descobria quando o post agendado não
   saía ou os Insights paravam. Agora entra um aviso no sino, com o link da tela
   onde se reconecta. Uma vez só: a conexão marcada sai da fila deste robô (o
   filtro needs_reconnect = false lá embaixo) e só volta depois de reconectar.
   Roda às 3h30, dentro do silêncio da noite, então fica no sino sem push.
   Aviso nunca derruba a renovação das outras conexões. */
// deno-lint-ignore no-explicit-any
async function avisarReconectar(admin: any, c: Conexao) {
  try {
    if (!c.user_id) return;
    // "Meu perfil" da social mídia é uma conta sem login: quem lê o sino é a dona.
    const { data: perfil } = await admin.from('profiles').select('perfil_de').eq('id', c.user_id).maybeSingle();
    const quem = (perfil as { perfil_de?: string | null } | null)?.perfil_de ?? c.user_id;
    // Conexão de cliente (Cria Post) reconecta nos posts dele (convite do Instagram); a própria, em Conexões.
    const link = c.crm_client_id ? `/socialmidia/clientes/${c.crm_client_id}/posts` : '/app/configuracoes?aba=conexoes';
    const conta = c.username ? `@${c.username}` : 'Seu Instagram';
    const { data: ja } = await admin.from('notifications').select('id')
      .eq('user_id', quem).eq('type', 'instagram_reconectar').eq('link', link).eq('read', false).limit(1);
    if ((ja ?? []).length) return;
    await admin.from('notifications').insert({
      user_id: quem, type: 'instagram_reconectar', read: false, link,
      title: 'Reconecte o Instagram',
      description: `${conta} perdeu a conexão com o Cria. Insights e posts agendados ficam parados até reconectar.`,
    } as never);
  } catch (e) {
    console.error('[instagram-refresh] aviso de reconectar falhou', c.id, String(e));
  }
}

Deno.serve(async (req) => {
  // Auth interna: só o cron (com o segredo) pode disparar.
  const secret = req.headers.get('x-internal-secret');
  if (!secret || secret !== Deno.env.get('INTERNAL_PUSH_SECRET')) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Heartbeat honesto: registra o RESULTADO da rodada no final (ok) ou no catch
  // (ok:false). No início ainda não sabemos se vai dar certo.
  const heartbeat = (ok: boolean, detail: string | null = null) =>
    admin.from('cron_runs').upsert(
      { job: 'instagram-refresh', last_run_at: new Date().toISOString(), ok, detail } as never,
      { onConflict: 'job' } as never,
    );

  try {
    const cutoff = new Date(Date.now() + REFRESH_WINDOW_DAYS * 86400000).toISOString();

    // Conexões que expiram na janela (ou sem data conhecida), renova todas.
    const { data: conns, error } = await admin
      .from('social_connections')
      .select('id, access_token, token_expires_at, user_id, crm_client_id, username')
      .eq('provider', 'instagram')
      // Token já marcado como morto sai da fila: só volta quando a pessoa
      // reconectar (o instagram-oauth zera a marca).
      .eq('needs_reconnect', false)
      .or(`token_expires_at.is.null,token_expires_at.lte.${cutoff}`);

    if (error) {
      console.error('[instagram-refresh] query error', error);
      await heartbeat(false, error.message);
      return new Response(JSON.stringify({ error: 'query_failed' }), { status: 500 });
    }

    let refreshed = 0;
    let failed = 0;
    let dead = 0; // tokens em falha DEFINITIVA (400/401/403): não adianta re-tentar.
    for (const c of (conns ?? []) as Array<Conexao>) {
      if (!c.access_token) continue;
      try {
        const r = await fetch(
          `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${c.access_token}`,
        );
        const body = await r.json().catch(() => ({}));
        if (!r.ok || !body.access_token) {
          // Token provavelmente já expirou/foi revogado → não dá pra renovar.
          // 400/401/403 do endpoint de refresh = falha DEFINITIVA (token morto):
          // essa conexão precisa que o usuário reconecte, e volta pra fila todo dia.
          const definitiva = r.status === 400 || r.status === 401 || r.status === 403;
          console.error('[instagram-refresh] refresh failed', c.id, r.status, body?.error, definitiva ? '(token morto/definitivo precisa reconectar)' : '(possivelmente transitório)');
          /* Token morto vira needs_reconnect (ciclo 2 do plano de publicar).
             É o que faz o Cria mostrar "Reconecte o Instagram" e o que impede
             um post agendado de tentar sair por uma conexão que não funciona
             mais. Falha transitória (5xx, rede) NÃO marca: tenta amanhã. */
          if (definitiva) {
            dead++;
            await admin.from('social_connections')
              .update({ needs_reconnect: true } as never).eq('id', c.id);
            await avisarReconectar(admin, c);
          }
          failed++;
          continue;
        }
        const expiresIn = Number(body.expires_in ?? 0);
        const expiresAt = expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : null;
        const { error: upErr } = await admin.from('social_connections').update({
          access_token: body.access_token as string,
          token_expires_at: expiresAt,
          needs_reconnect: false,
          updated_at: new Date().toISOString(),
        } as never).eq('id', c.id);
        if (upErr) { failed++; continue; }
        refreshed++;
      } catch (e) {
        console.error('[instagram-refresh] error', c.id, String(e));
        failed++;
      }
    }

    await heartbeat(true);
    return new Response(JSON.stringify({ ok: true, refreshed, failed, dead, considered: conns?.length ?? 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('[instagram-refresh] unhandled', String(e));
    try { await heartbeat(false, String(e)); } catch (_) { /* heartbeat é best-effort */ }
    return new Response(JSON.stringify({ error: 'internal_error' }), { status: 500 });
  }
});
