// Conectar TikTok e YouTube (03/11/2026) e LinkedIn perfil pessoal (Walter, 25/11/2026).
//
// Três jeitos de chamar:
//   POST { rede, crm_client_id?, return_to?, nativo?, confirma? } com o JWT de
//        quem clica: cria o ticket de uso único (oauth_states) e devolve a URL
//        de login;
//   GET  ?code&state (volta da rede): confere o ticket e manda a pessoa de
//        volta pro app, que termina a conexão;
//   POST { acao: 'confirmar', code, state } com o JWT de quem voltou: só aqui o
//        code vira token e a conexão é gravada.
// O mesmo endereço serve de redirect pras três redes (o ticket diz qual é).
// Endereço a cadastrar no TikTok, no Google e no LinkedIn (aba Auth do app):
//   https://app.criasocialclub.com.br/api/redes-oauth (repassado pelo vercel.json)
//
// POR QUE A CONEXÃO TERMINA NO APP (Walter, 29/12/2026). A volta da rede é um
// redirecionamento do navegador, sem o login do Cria. Antes ela já gravava a
// conexão na conta de quem criou o ticket. Então dava pra criar o ticket na
// própria conta, mandar o link de login pra outra pessoa e ficar com o canal
// dela ligado no próprio Cria. Agora a volta só leva o code até o app, e a
// conexão só é gravada se quem voltou está logado na MESMA conta do ticket.
// App antigo (sem `confirma`) continua no caminho de antes até o segredo
// OAUTH_EXIGE_CONFIRMACAO=true ser ligado; ligar quando todo mundo já estiver
// na versão nova do site e do app de loja.
//
// VOLTA PRO APP DE LOJA (Walter, 29/12/2026). Pedido que veio do app (`nativo`)
// volta em br.com.criasocialclub.app://conexao?to=..., que reabre o Cria, fecha
// a folha do navegador e mostra o aviso. Antes a volta caía no site dentro da
// folha, pedindo login, e o app não avisava nada.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { getCorsHeaders } from '../_shared/cors.ts';
import { ErroRede } from '../_shared/redes.ts';
import { podeUsarRede, PUBLICADORES } from '../_shared/redes-publicar.ts';

const APP_URL = Deno.env.get('APP_URL') || 'https://app.criasocialclub.com.br';
// Endereço fixo do app de loja. Nada que vem do pedido muda esquema nem host:
// o que varia é só o caminho interno, dentro do parâmetro `to`.
const VOLTA_NO_APP = 'br.com.criasocialclub.app://conexao';
const EXIGE_CONFIRMACAO = Deno.env.get('OAUTH_EXIGE_CONFIRMACAO')?.trim() === 'true';
type RedeNova = 'tiktok' | 'youtube' | 'linkedin';
const ehRede = (r: unknown): r is RedeNova => r === 'tiktok' || r === 'youtube' || r === 'linkedin';
// Cancelou no login: TikTok e Google mandam access_denied; o LinkedIn manda
// user_cancelled_login ou user_cancelled_authorize.
const cancelou = (e: string) => e === 'access_denied' || e.startsWith('user_cancelled');

/* MARCAS NO return_to. O ticket (oauth_states) não tem coluna pra dizer de onde
   o pedido veio, e criar uma obrigaria a subir banco e função na ordem certa.
   As marcas vão na frente do caminho guardado: "/~ac~/app/configuracoes".
   a = pedido do app de loja; c = o app sabe confirmar a conexão. O mesmo
   formato vale no instagram-oauth. */
function lerVolta(guardado: string | null): { nativo: boolean; confirma: boolean; caminho: string | null } {
  const m = (guardado ?? '').match(/^\/~([a-z]*)~(.*)$/);
  if (!m) return { nativo: false, confirma: false, caminho: guardado };
  return { nativo: m[1].includes('a'), confirma: m[1].includes('c'), caminho: m[2] || null };
}

type Destino = { crmClientId: string | null; caminho: string | null; nativo: boolean };

function volta(rede: string, params: Record<string, string>, d: Destino) {
  const base = d.caminho ?? (d.crmClientId ? `/socialmidia/clientes/${d.crmClientId}` : '/app/configuracoes');
  const qs = new URLSearchParams({ rede, ...params });
  const interno = `${base}${base.includes('?') ? '&' : '?'}${qs}`;
  // `n` muda a cada volta: o app ignora endereço repetido (o Android entrega o
  // mesmo endereço de novo quando a tela recarrega).
  const destino = d.nativo
    ? `${VOLTA_NO_APP}?to=${encodeURIComponent(interno)}&n=${crypto.randomUUID().slice(0, 8)}`
    : `${APP_URL}${interno}`;
  return new Response(null, { status: 302, headers: { Location: destino } });
}
const voltaErro = (rede: string, detalhe: string, d: Destino) => volta(rede, { conexao: 'erro', m: detalhe.slice(0, 160) }, d);
const SEM_DESTINO: Destino = { crmClientId: null, caminho: null, nativo: false };

/** Troca o code pelos tokens e grava a conexão na conta do ticket. */
async function gravarConexao(admin: SupabaseClient, rede: RedeNova, code: string, redirectUri: string, userId: string, crmClientId: string | null) {
  const t = await PUBLICADORES[rede].trocarCodigo(code, redirectUri);
  const payload = {
    user_id: userId, crm_client_id: crmClientId, provider: rede,
    external_account_id: t.contaId, username: t.usuario, profile_picture_url: t.foto ?? null,
    access_token: t.accessToken, token_expires_at: t.accessExpiraEm, scopes: t.escopos,
    needs_reconnect: false, updated_at: new Date().toISOString(),
  };
  let q = admin.from('social_connections').select('id').eq('user_id', userId).eq('provider', rede);
  q = crmClientId ? q.eq('crm_client_id', crmClientId) : q.is('crm_client_id', null);
  const { data: existe } = await q.maybeSingle();
  let connectionId = (existe as { id?: string } | null)?.id ?? null;
  if (connectionId) {
    const r = await admin.from('social_connections').update(payload as never).eq('id', connectionId);
    if (r.error) throw new ErroRede(`save_failed: ${r.error.message}`);
  } else {
    const r = await admin.from('social_connections').insert(payload as never).select('id').single();
    if (r.error) throw new ErroRede(`save_failed: ${r.error.message}`);
    connectionId = (r.data as { id: string }).id;
  }
  if (t.refreshToken) {
    await admin.from('social_connection_tokens').upsert({
      connection_id: connectionId, refresh_token: t.refreshToken, refresh_expires_at: t.refreshExpiraEm ?? null, updated_at: new Date().toISOString(),
    } as never);
  }
}

type Ticket = { user_id: string; crm_client_id: string | null; provider: string; expires_at: string; return_to: string | null };

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  // Endereço de volta no domínio do Cria (o Google só verifica app com redirect
  // em domínio próprio). O vercel.json repassa /api/redes-oauth pra esta função.
  const redirectUri = Deno.env.get('REDES_OAUTH_REDIRECT')?.trim() || `${APP_URL}/api/redes-oauth`;

  if (req.method === 'POST') {
    const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    const { data: u } = await admin.auth.getUser(jwt);
    const userId = u?.user?.id;
    if (!userId) return json({ error: 'Faça login no Cria e conecte de novo.' }, 401);
    const b = await req.json().catch(() => ({})) as Record<string, unknown>;

    // ── 3. Terminar: quem voltou do login confirma com a própria sessão ──
    if (b.acao === 'confirmar') {
      const state = typeof b.state === 'string' ? b.state : '';
      const code = typeof b.code === 'string' ? b.code : '';
      if (!state || !code) return json({ error: 'sem ticket' }, 400);
      const { data: st } = await admin.from('oauth_states')
        .select('user_id, crm_client_id, provider, expires_at, return_to').eq('state', state).maybeSingle();
      // Uso único: apaga antes de qualquer conferência.
      await admin.from('oauth_states').delete().eq('state', state);
      const s = st as Ticket | null;
      if (!s || !ehRede(s.provider)) return json({ error: 'ticket inválido, conecte de novo' }, 400);
      const rede = s.provider;
      if (new Date(s.expires_at).getTime() < Date.now()) return json({ error: 'o login demorou demais, tente de novo', rede }, 400);
      // O coração da conferência: a conta logada tem que ser a que pediu.
      if (s.user_id !== userId) {
        console.warn('[redes-oauth] confirmação por outra conta', rede);
        return json({ error: 'Este login foi pedido por outra conta do Cria. Conecte de novo por aqui.', rede }, 403);
      }
      try {
        await gravarConexao(admin, rede, code, redirectUri, s.user_id, s.crm_client_id);
        return json({ ok: true, rede });
      } catch (e) {
        console.error('[redes-oauth]', rede, String(e));
        return json({ error: e instanceof Error ? e.message : 'erro inesperado', rede }, 400);
      }
    }

    // ── 1. Começar: ticket + URL de login ──
    if (!ehRede(b.rede)) return json({ error: 'rede inválida' }, 400);
    // LinkedIn pra todos desde 25/11/2026, YouTube desde 29/11 e TikTok desde 24/12/2026.
    if (!(await podeUsarRede(admin, userId, b.rede))) return json({ error: 'sem permissão' }, 403);
    const crmClientId = typeof b.crm_client_id === 'string' ? b.crm_client_id : null;
    const caminho = typeof b.return_to === 'string' && /^\/(?!\/)[^\s]{0,300}$/.test(b.return_to) && !b.return_to.startsWith('/~') ? b.return_to : null;
    const marcas = `${b.nativo === true ? 'a' : ''}${b.confirma === true ? 'c' : ''}`;
    const returnTo = marcas ? `/~${marcas}~${caminho ?? ''}` : caminho;

    // O cliente tem que ser seu (mesma regra do Instagram).
    if (crmClientId) {
      const { data: dono } = await admin.from('crm_clients').select('manager_id').eq('id', crmClientId).maybeSingle();
      const managerId = (dono as { manager_id?: string } | null)?.manager_id;
      if (!managerId) return json({ error: 'client_not_found' }, 404);
      if (managerId !== userId) {
        const { data: m } = await admin.from('manager_members').select('id')
          .eq('manager_id', managerId).eq('member_id', userId).eq('status', 'ativo').maybeSingle();
        if (!m) return json({ error: 'forbidden' }, 403);
      }
    }
    const state = `${crypto.randomUUID()}${crypto.randomUUID().replace(/-/g, '')}`;
    const { error } = await admin.from('oauth_states').insert({ state, user_id: userId, crm_client_id: crmClientId, provider: b.rede, return_to: returnTo } as never);
    if (error) return json({ error: 'state_create_failed' }, 500);
    try {
      return json({ url: PUBLICADORES[b.rede].urlDeConexao(state, redirectUri) });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : 'erro' }, 500);
    }
  }

  // ── 2. Volta da rede ──
  const u = new URL(req.url);
  const code = u.searchParams.get('code');
  const state = u.searchParams.get('state');
  const errParam = u.searchParams.get('error');
  if (!state) return voltaErro('rede', 'sem ticket', SEM_DESTINO);

  const { data: st } = await admin.from('oauth_states')
    .select('user_id, crm_client_id, provider, expires_at, return_to').eq('state', state).maybeSingle();
  const s = st as Ticket | null;
  const apagar = () => admin.from('oauth_states').delete().eq('state', state);
  if (!s || !ehRede(s.provider)) { await apagar(); return voltaErro('rede', 'ticket inválido', SEM_DESTINO); }
  const rede = s.provider;
  const v = lerVolta(s.return_to);
  const d: Destino = { crmClientId: s.crm_client_id, caminho: v.caminho, nativo: v.nativo };
  if (errParam) { await apagar(); return voltaErro(rede, cancelou(errParam) ? 'cancelado' : errParam, d); }
  if (!code) { await apagar(); return voltaErro(rede, 'sem código', d); }
  if (new Date(s.expires_at).getTime() < Date.now()) { await apagar(); return voltaErro(rede, 'o login demorou demais, tente de novo', d); }

  // App novo: o ticket continua guardado (mais 5 minutos) e o code segue pro
  // app, que confirma com a sessão de quem voltou. Os nomes `cc` e `ct` (e não
  // code e state) evitam que o login do Supabase confunda com a volta dele.
  if (v.confirma) {
    await admin.from('oauth_states').update({ expires_at: new Date(Date.now() + 5 * 60_000).toISOString() } as never).eq('state', state);
    return volta(rede, { conexao: 'confirmar', cc: code, ct: state }, d);
  }

  // App antigo (site em cache ou app de loja sem atualizar): caminho de antes,
  // até a conferência virar obrigatória.
  await apagar();
  if (EXIGE_CONFIRMACAO) return voltaErro(rede, 'atualize o Cria pra conectar esta rede', d);
  try {
    await gravarConexao(admin, rede, code, redirectUri, s.user_id, s.crm_client_id);
    return volta(rede, { conexao: 'ok' }, d);
  } catch (e) {
    console.error('[redes-oauth]', rede, String(e));
    return voltaErro(rede, e instanceof Error ? e.message : 'erro inesperado', d);
  }
});
