// Callback do OAuth do Instagram (Instagram API with Instagram login).
// GET ?code & ?state (state = ticket de uso único): volta do Instagram.
// POST { acao: 'confirmar', code, state } com o JWT: o app termina a conexão.
// Troca o code por token long-lived, busca a conta e grava em social_connections.
//
// POR QUE A CONEXÃO TERMINA NO APP (Walter, 29/12/2026). A volta do Instagram é
// um redirecionamento do navegador, sem o login do Cria. Antes ela já gravava a
// conexão na conta de quem criou o ticket: dava pra criar o ticket na própria
// conta, mandar o link de login pra outra pessoa e ficar com o Instagram dela
// ligado no próprio Cria. Agora, quando o app sabe confirmar (marca "c" no
// return_to), a volta só leva o code até o app e a conexão só é gravada se quem
// voltou está logado na conta do ticket. O CONVITE continua como era: ali o
// link é mesmo pra outra pessoa abrir, numa página pública que diz isso.
// App antigo segue no caminho de antes até o segredo OAUTH_EXIGE_CONFIRMACAO=true.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCorsHeaders } from '../_shared/cors.ts';

const APP_URL = Deno.env.get('APP_URL') || 'https://app.criasocialclub.com.br';

// Endereço fixo do app de loja (Walter, 29/12/2026). Nada que vem do pedido
// muda esquema nem host: o que varia é só o caminho interno, dentro de `to`.
const VOLTA_NO_APP = 'br.com.criasocialclub.app://conexao';
const EXIGE_CONFIRMACAO = Deno.env.get('OAUTH_EXIGE_CONFIRMACAO')?.trim() === 'true';

/* MARCAS NO return_to (Walter, 29/12/2026), mesmo formato do redes-oauth:
   "/~ac~/app/insights". a = pedido do app de loja (a volta reabre o app em vez
   de cair no site dentro da folha do navegador); c = o app sabe confirmar a
   conexão com a sessão de quem voltou. Quem põe as marcas é o app
   (marcarVoltaDoInstagram em src/lib/oauthNativo.ts); a get-instagram-config
   só guarda o texto. */
function lerVolta(guardado: string | null | undefined): { nativo: boolean; confirma: boolean; caminho: string | null } {
  const m = (guardado ?? '').match(/^\/~([a-z]*)~(.*)$/);
  if (!m) return { nativo: false, confirma: false, caminho: guardado ?? null };
  return { nativo: m[1].includes('a'), confirma: m[1].includes('c'), caminho: m[2] || null };
}

// Volta pra ONDE a pessoa estava. Conexão de cliente volta pra aba Instagram
// DAQUELE cliente (antes caía na home do Cria Post, sem toast nenhum: sucesso
// e erro pareciam a mesma coisa, "não aconteceu nada").
function voltar(params: Record<string, string>, crmClientId?: string | null, returnTo?: string | null) {
  /* `returnTo` vem do ticket (validado na get-instagram-config: caminho
     interno). É o que deixa o onboarding conectar o Instagram e voltar pro
     passo seguinte, em vez de cair em /app/insights. */
  const v = lerVolta(returnTo);
  const base = v.caminho
    ? v.caminho
    : crmClientId
      ? `/socialmidia/clientes/${crmClientId}/instagram`
      : '/app/insights';
  const interno = `${base}${base.includes('?') ? '&' : '?'}${new URLSearchParams(params)}`;
  // `n` muda a cada volta: o app ignora endereço repetido.
  const url = v.nativo
    ? `${VOLTA_NO_APP}?to=${encodeURIComponent(interno)}&n=${crypto.randomUUID().slice(0, 8)}`
    : `${APP_URL}${interno}`;
  return new Response(null, { status: 302, headers: { Location: url } });
}
function redirect(status: 'connected' | 'error', detail?: string, crmClientId?: string | null, returnTo?: string | null) {
  return voltar({ ig: status, ...(detail ? { m: detail } : {}) }, crmClientId, returnTo);
}

// CONVITE (link que a social mídia mandou pra cliente): a cliente não tem login
// no Cria, então volta pra página PÚBLICA do convite, com o resultado.
function voltaConvite(token: string, status: 'ok' | 'erro', detalhe?: string, usuario?: string | null) {
  const qs = new URLSearchParams({ r: status });
  if (detalhe) qs.set('m', detalhe.slice(0, 160));
  if (usuario) qs.set('u', usuario);
  return new Response(null, { status: 302, headers: { Location: `${APP_URL}/conectar/${token}?${qs}` } });
}

type Resultado = { ok: true; usuario: string | null } | { ok: false; detalhe: string; detalheConvite: string; usuario?: string | null };
// deno-lint-ignore no-explicit-any
type Admin = any;

/** Troca o code pelo token longo, lê a conta e grava a conexão. */
async function trocarEGravar(admin: Admin, code: string, criaUserId: string, crmClientId: string | null): Promise<Resultado> {
  const appId = Deno.env.get('INSTAGRAM_APP_ID')!.trim();
  const appSecret = Deno.env.get('INSTAGRAM_APP_SECRET')!.trim();
  const redirectUri = `${Deno.env.get('SUPABASE_URL')!}/functions/v1/instagram-oauth`;
  const falha = (detalhe: string, detalheConvite = detalhe, usuario?: string | null): Resultado => ({ ok: false, detalhe, detalheConvite, usuario });

  // 1) code -> token curto
  const form = new URLSearchParams({
    client_id: appId, client_secret: appSecret, grant_type: 'authorization_code',
    redirect_uri: redirectUri, code,
  });
  const shortRes = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form,
  });
  const shortRaw = await shortRes.json();
  // A Meta já devolveu esse corpo em dois formatos: plano ({access_token,
  // permissions}) e embrulhado ({data:[{...}]}). Aceita os dois.
  const shortJson = (Array.isArray(shortRaw?.data) ? shortRaw.data[0] : shortRaw) ?? {};
  if (!shortRes.ok || !shortJson.access_token) return falha('token_exchange');
  const shortToken = shortJson.access_token as string;

  /* PERMISSÕES DE VERDADE (ciclo 2). Antes gravava a lista "no chute"; se a
     pessoa desmarcasse "publicar" na tela da Meta, o Cria acharia que pode
     publicar e o post agendado falharia na hora H. Agora grava o que a Meta
     devolveu. Sem essa informação na resposta, cai no básico (nunca supõe
     publicar). */
  const permsRaw = shortJson.permissions as string | string[] | undefined;
  const permsLista = (Array.isArray(permsRaw) ? permsRaw : String(permsRaw ?? '').split(','))
    .map((p) => String(p).trim()).filter(Boolean);
  const escoposConcedidos = permsLista.length
    ? permsLista.join(',')
    : 'instagram_business_basic,instagram_business_manage_insights';

  // 2) token curto -> token longo (60 dias)
  // Se a troca falhar, ABORTA, não salvar o token curto (~1h) como se estivesse
  // "conectado", senão a conexão morre em 1h sem o usuário saber.
  const longRes = await fetch(
    `https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${appSecret}&access_token=${shortToken}`,
  );
  const longJson = await longRes.json();
  if (!longRes.ok || !longJson.access_token) {
    console.error('[instagram-oauth] long-lived exchange failed', longRes.status, JSON.stringify(longJson?.error ?? longJson));
    // Devolve o motivo REAL da Meta junto do código. Antes só aparecia
    // "token_exchange_long" na tela, que não dizia nada nem pra gente nem pro
    // usuário, e obrigava a cavar o log da função pra descobrir o porquê.
    const metaMsg = (longJson?.error?.message ?? longJson?.error_message ?? '') as string;
    return falha(metaMsg ? `token_exchange_long: ${metaMsg.slice(0, 160)}` : 'token_exchange_long');
  }
  const longToken = longJson.access_token as string;
  const expiresIn = Number(longJson.expires_in ?? 0);
  const expiresAt = expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : null;

  // 3) dados da conta
  const meRes = await fetch(
    `https://graph.instagram.com/me?fields=user_id,username,account_type&access_token=${longToken}`,
  );
  const me = await meRes.json();
  const igId = String(me.user_id ?? me.id ?? '');
  if (!igId) return falha('account_fetch');

  /* 3b) CONTA ERRADA (04/11/2026). O link do Marhaban foi aceito primeiro com
     o Instagram da Dra. Priscila (o celular estava logado nela) e por 4 min
     o Marhaban ficou com a conta de outro cliente. Agora: se esta conta do
     Instagram já está ligada a OUTRO cliente (ou ao perfil próprio) da mesma
     pessoa no Cria, não grava e pede pra entrar com a conta certa. Não diz
     qual é o outro cliente: quem abriu o link pode ser o cliente. */
  const { data: jaLigadas } = await admin.from('social_connections').select('id, crm_client_id')
    .eq('user_id', criaUserId).eq('provider', 'instagram').eq('external_account_id', igId);
  const conflito = ((jaLigadas ?? []) as { id: string; crm_client_id: string | null }[])
    .find((c) => (c.crm_client_id ?? null) !== crmClientId);
  if (conflito) {
    const quem = me.username ? `@${me.username}` : 'esta conta';
    console.warn('[instagram-oauth] conta já ligada a outro cliente', igId);
    return falha(`conta_de_outro_cliente: ${quem}`, 'conta_de_outro_cliente', me.username ?? null);
  }

  // 4) grava a conexão (manual: índices parciais não funcionam bem com upsert onConflict).
  const payload = {
    user_id: criaUserId,
    crm_client_id: crmClientId,
    provider: 'instagram',
    external_account_id: igId,
    username: me.username ?? null,
    account_type: me.account_type ?? null,
    access_token: longToken,
    token_expires_at: expiresAt,
    scopes: escoposConcedidos,
    // Conectou de novo: o aviso "Reconecte" some.
    needs_reconnect: false,
    updated_at: new Date().toISOString(),
  };
  let q = admin.from('social_connections').select('id')
    .eq('user_id', criaUserId).eq('provider', 'instagram');
  q = crmClientId ? q.eq('crm_client_id', crmClientId) : q.is('crm_client_id', null);
  const { data: existing } = await q.maybeSingle();
  const res = existing
    ? await admin.from('social_connections').update(payload as never).eq('id', (existing as { id: string }).id)
    : await admin.from('social_connections').insert(payload as never);
  if (res.error) {
    console.error('[instagram-oauth] save falhou', JSON.stringify(res.error));
    // O motivo REAL vai na URL: era isto que faltava pra diagnosticar o
    // 'não aconteceu nada' (ex.: coluna crm_client_id ausente no banco).
    return falha(`save_failed: ${String(res.error.message ?? '').slice(0, 140)}`, 'save_failed');
  }
  return { ok: true, usuario: (me.username as string | undefined) ?? null };
}

type Ticket = { user_id: string; crm_client_id: string | null; expires_at: string; return_to?: string | null; convite_id?: string | null };

Deno.serve(async (req) => {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // ── O app termina a conexão (Walter, 29/12/2026) ──
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
  if (req.method === 'POST') {
    const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } });
    try {
      const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      const { data: u } = await admin.auth.getUser(jwt);
      const userId = u?.user?.id;
      if (!userId) return json({ error: 'Faça login no Cria e conecte de novo.' }, 401);
      const b = await req.json().catch(() => ({})) as Record<string, unknown>;
      const state = typeof b.state === 'string' ? b.state : '';
      const code = typeof b.code === 'string' ? b.code : '';
      if (b.acao !== 'confirmar' || !state || !code) return json({ error: 'missing_code' }, 400);
      const { data: st } = await admin.from('oauth_states')
        .select('user_id, crm_client_id, expires_at, return_to, convite_id').eq('state', state).eq('provider', 'instagram').maybeSingle();
      // Uso único: apaga antes de qualquer conferência.
      await admin.from('oauth_states').delete().eq('state', state);
      const s = st as Ticket | null;
      // Ticket de convite nunca passa por aqui (a cliente não tem login).
      if (!s || s.convite_id) return json({ error: 'invalid_state' }, 400);
      if (new Date(s.expires_at).getTime() < Date.now()) return json({ error: 'state_expired' }, 400);
      /* A conta logada tem que ser a do ticket. Única exceção: o "Meu perfil"
         (profiles.perfil_de = quem está logado), que a get-instagram-config já
         deixa receber conexão pelo login da dona. */
      if (s.user_id !== userId) {
        const { data: perfil } = await admin.from('profiles').select('id').eq('id', s.user_id).eq('perfil_de', userId).maybeSingle();
        if (!perfil) {
          console.warn('[instagram-oauth] confirmação por outra conta');
          return json({ error: 'Este login foi pedido por outra conta do Cria. Conecte de novo por aqui.' }, 403);
        }
      }
      const r = await trocarEGravar(admin, code, s.user_id, s.crm_client_id ?? null);
      return r.ok ? json({ ok: true, usuario: r.usuario }) : json({ error: r.detalhe }, 400);
    } catch (_e) {
      return json({ error: 'unexpected' }, 500);
    }
  }

  try {
    const u = new URL(req.url);
    const code = u.searchParams.get('code');
    const state = u.searchParams.get('state'); // ticket de uso único (nonce)
    const err = u.searchParams.get('error');
    if (err) {
      // Cliente cancelou na tela do Instagram: se veio de convite, volta pro convite.
      if (state) {
        const { data: s0 } = await admin
          .from('oauth_states').select('crm_client_id, return_to, convite_id, ig_convites(token)').eq('state', state).maybeSingle();
        const tk = (s0 as { ig_convites?: { token?: string } | null } | null)?.ig_convites?.token;
        if (tk) return voltaConvite(tk, 'erro', 'cancelado');
        // Cancelou no app de loja: volta pro app (o return_to diz de onde veio).
        const t0 = s0 as { crm_client_id?: string | null; return_to?: string | null } | null;
        if (t0) return redirect('error', err, t0.crm_client_id ?? null, t0.return_to ?? null);
      }
      return redirect('error', err);
    }
    if (!code || !state) return redirect('error', 'missing_code');

    // Troca o ticket (state) pelo usuário.
    const { data: st } = await admin.from('oauth_states')
      .select('user_id, crm_client_id, expires_at, return_to, convite_id').eq('state', state).maybeSingle();
    const apagar = () => admin.from('oauth_states').delete().eq('state', state);
    if (!st) return redirect('error', 'invalid_state');
    const crmClientId = (st as Ticket).crm_client_id ?? null;
    const returnTo = (st as Ticket).return_to ?? null;
    if (new Date((st as Ticket).expires_at).getTime() < Date.now()) {
      await apagar();
      return redirect('error', 'state_expired', crmClientId, returnTo);
    }
    const conviteId = (st as Ticket).convite_id ?? null;

    /* App novo, fora de convite: o ticket continua guardado (mais 5 minutos) e
       o code segue pro app, que confirma com a sessão de quem voltou. Enquanto
       confirma, a URL leva "igc" (e não "ig") pra nenhuma tela antiga tratar
       como resultado; `cc` e `ct` (e não code e state) evitam confusão com a
       volta do login do Supabase. */
    if (!conviteId && lerVolta(returnTo).confirma) {
      await admin.from('oauth_states').update({ expires_at: new Date(Date.now() + 5 * 60_000).toISOString() } as never).eq('state', state);
      return voltar({ igc: '1', cc: code, ct: state }, crmClientId, returnTo);
    }

    // Uso único: daqui pra frente o ticket não vale mais.
    await apagar();
    if (!conviteId && EXIGE_CONFIRMACAO) return redirect('error', 'atualize o Cria pra conectar o Instagram', crmClientId, returnTo);

    let conviteToken: string | null = null;
    // Quem convidou e de qual ficha. Quando a cliente USA o Cria, a conexão vai
    // pro Cria dela (user_id dela, sem ficha), mas o aviso e o link de volta
    // continuam sendo da social mídia que mandou o convite.
    let conviteCriador: string | null = null;
    let conviteFicha: string | null = null;
    if (conviteId) {
      const { data: cv } = await admin.from('ig_convites').select('token, criado_por, crm_client_id').eq('id', conviteId).maybeSingle();
      const cvx = cv as { token?: string; criado_por?: string; crm_client_id?: string } | null;
      conviteToken = cvx?.token ?? null;
      conviteCriador = cvx?.criado_por ?? null;
      conviteFicha = cvx?.crm_client_id ?? null;
    }
    const criaUserId = (st as Ticket).user_id;

    const r = await trocarEGravar(admin, code, criaUserId, crmClientId);
    if (!r.ok) {
      // Veio de convite: erro volta pra página pública, não pro app.
      return conviteToken
        ? voltaConvite(conviteToken, 'erro', r.detalheConvite, r.usuario ?? undefined)
        : redirect('error', r.detalhe, crmClientId, returnTo);
    }

    if (conviteId && conviteToken) {
      // Convite cumprido: marca como usado (link não serve mais) e avisa quem
      // convidou, com o @ que foi conectado (se for a conta errada, ela vê na hora).
      const usuario = r.usuario;
      await admin.from('ig_convites').update({ usado_em: new Date().toISOString(), username_conectado: usuario } as never).eq('id', conviteId);
      const fichaAviso = conviteFicha ?? crmClientId;
      const { data: cli } = await admin.from('crm_clients').select('name').eq('id', fichaAviso).maybeSingle();
      await admin.from('notifications').insert({
        user_id: conviteCriador ?? criaUserId, type: 'cria_post',
        title: 'Instagram da cliente conectado',
        description: `${(cli as { name?: string } | null)?.name ?? 'A cliente'} liberou o acesso${usuario ? `: @${usuario}` : ''}. Os números já começam a aparecer.`,
        link: fichaAviso ? `/socialmidia/clientes/${fichaAviso}/instagram` : '/socialmidia',
        read: false,
      } as never);
      return voltaConvite(conviteToken, 'ok', undefined, usuario);
    }

    return redirect('connected', undefined, crmClientId, returnTo);
  } catch (_e) {
    return redirect('error', 'unexpected');
  }
});
