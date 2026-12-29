// ═══════════════════════════════════════════════════════════════════════════
// CONECTOR DO CRIA (servidor MCP)
// Walter, 24/12/2026: "criarmos aquele conector entre o Cria ... para poder
// plugar o ecossistema ... levar a ideia do cliente que ta falando pelo muse,
// chatgpt, claude, perplexity e conversar com o Cria, esse é o futuro".
//
// COMO ENTRA
// - O login é o OAuth 2.1 do próprio Supabase (a IA manda a pessoa pro
//   /oauth/consent do app). O token que chega aqui é um JWT da pessoa, então
//   toda consulta roda como ela e a RLS de sempre decide o que aparece.
//   Nenhuma RLS foi mexida, nem a de posts.
// - verify_jwt = false no deploy: a descoberta do OAuth (o 401 e o documento
//   oauth-protected-resource) precisa responder SEM token. O token é conferido
//   aqui, contra o JWKS do projeto (ES256).
// - Só aceita token emitido pelo OAuth (tem client_id). Sessão normal do app
//   não entra, assim toda IA conectada passou pela tela de consentimento.
//
// O QUE NUNCA FAZ: publicar, agendar publicação, apagar, mexer em cobrança,
// ler token de rede social. Escrita só com "Salvar" liberado no consentimento.
// ═══════════════════════════════════════════════════════════════════════════
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createMcpHandler } from "npm:@modelcontextprotocol/server@2.6.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { checkRateLimit } from "../_shared/rate-limit.ts";
import { montarServidor, type Acesso } from "./ferramentas.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ISSUER = `${SUPABASE_URL}/auth/v1`;
const JWKS = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks.json`));
const RESOURCE = `${SUPABASE_URL}/functions/v1/cria-mcp`;

// ENDEREÇO BONITO (Walter, 29/12/2026: "não tem como esconder e deixar de uma
// forma mais private, mais elegante"). O conector passa a atender também por
// um endereço do próprio app (padrão https://app.criasocialclub.com.br/api/mcp).
// Quem faz a ponte é o vercel.json: /api/mcp vira .../cria-mcp/site aqui dentro.
// Ficou em /api/ porque /mcp sozinho bateria com o link na bio (/:slug): alguém
// com a bio "mcp" perderia a página. /api já é nome reservado pra bio. É por
// esse "/site" no caminho que a função sabe por qual porta a chamada entrou,
// sem confiar em cabeçalho que qualquer um manda.
//
// Por que precisa saber: a especificação (RFC 9728 e a autorização do MCP)
// manda o documento de descoberta dizer como "resource" exatamente o endereço
// que a IA usou. Se a IA conectou pelo endereço do app e o documento
// dissesse supabase.co, ela recusaria a conexão.
//
// Os DOIS endereços valem ao mesmo tempo: quem já conectou pelo endereço do
// Supabase segue funcionando igual. Um lugar só pra trocar o endereço público:
// o segredo CRIA_MCP_ENDERECO_PUBLICO (sem ele, vale o padrão abaixo).
const ENDERECO_PUBLICO = (Deno.env.get("CRIA_MCP_ENDERECO_PUBLICO") ?? "https://app.criasocialclub.com.br/api/mcp").trim().replace(/\/+$/, "");
const DOC = "/.well-known/oauth-protected-resource";

/** A chamada entrou pelo endereço do site (ponte do vercel.json)? */
function entrouPeloSite(caminho: string): boolean {
  return /\/cria-mcp\/site(\/|$)/.test(caminho);
}
/** O endereço deste conector do jeito que a IA enxerga nesta chamada. */
function enderecoDaChamada(caminho: string): string {
  return entrouPeloSite(caminho) ? ENDERECO_PUBLICO : RESOURCE;
}

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id",
  "Access-Control-Expose-Headers": "www-authenticate, mcp-session-id, mcp-protocol-version",
};

function comCors(res: Response): Response {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS, ...extra },
  });
}

function naoAutorizado(base: string, erro?: string): Response {
  // O documento fica DENTRO do endereço do conector: a IA acha o caminho pelo
  // WWW-Authenticate do 401 (RFC 9728). No endereço do site o vercel.json
  // também serve o documento na raiz (/.well-known/...), que é o plano B da norma.
  const METADATA_URL = `${base}${DOC}`;
  // Cabeçalho HTTP só aceita ASCII: com acento o gateway derruba o WWW-Authenticate
  // inteiro e a IA não acha o login (visto no teste de 24/12). Acento só no corpo.
  const ascii = erro?.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/"/g, "'");
  const desafio = ascii
    ? `Bearer error="invalid_token", error_description="${ascii}", resource_metadata="${METADATA_URL}"`
    : `Bearer resource_metadata="${METADATA_URL}"`;
  return json(
    { jsonrpc: "2.0", error: { code: -32001, message: erro ?? "Entre com sua conta do Cria." }, id: null },
    401,
    { "WWW-Authenticate": desafio },
  );
}

/** O token aponta pra este conector? Só reprova quando o token DIZ um destino
 *  em forma de endereço e ele não é o nosso. Sem destino declarado, passa. */
function destinoConfere(aud: unknown, resource: unknown): boolean {
  const limpo = (v: string) => v.replace(/\/+$/, "").toLowerCase();
  // Os dois endereços são este mesmo conector (ver ENDERECO_PUBLICO).
  const nossos = [limpo(RESOURCE), limpo(ENDERECO_PUBLICO)];
  const alvos = [
    ...(Array.isArray(aud) ? aud : aud === undefined || aud === null ? [] : [aud]),
    ...(Array.isArray(resource) ? resource : resource === undefined || resource === null ? [] : [resource]),
  ].filter((v): v is string => typeof v === "string" && /^https?:\/\//i.test(v));
  if (!alvos.length) return true;
  return alvos.some((v) => nossos.includes(limpo(v)));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  const caminho = new URL(req.url).pathname;
  const base = enderecoDaChamada(caminho);
  if (caminho.endsWith("/oauth-protected-resource")) {
    return json({
      resource: base,
      authorization_servers: [ISSUER],
      bearer_methods_supported: ["header"],
      resource_name: "Cria",
      resource_documentation: "https://criasocialclub.com.br",
    });
  }

  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return naoAutorizado(base);

  let uid: string;
  let clientId: string;
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: ISSUER });
    if (payload.role !== "authenticated" || typeof payload.sub !== "string") {
      return naoAutorizado(base, "Token sem usuário.");
    }
    if (typeof payload.client_id !== "string" || !payload.client_id) {
      return naoAutorizado(base, "Use o login do conector (OAuth).");
    }
    // Walter, 29/12/2026 (auditoria, M7): antes só o emissor era conferido. Se o
    // token disser pra QUAL servidor ele foi emitido (aud em forma de endereço ou
    // a marca resource, RFC 8707), tem que ser este conector. Sem isso, um token
    // tirado pra outro servidor ligado ao mesmo login serviria aqui. O aud
    // "authenticated" de sempre do Supabase segue valendo.
    if (!destinoConfere(payload.aud, payload.resource)) {
      return naoAutorizado(base, "Este login foi feito pra outro servidor. Conecte de novo.");
    }
    uid = payload.sub;
    clientId = payload.client_id;
  } catch {
    return naoAutorizado(base, "Login vencido ou inválido. Conecte de novo.");
  }

  // Freio contra laço de IA: 90 chamadas por minuto por pessoa.
  // Walter, 29/12/2026 (M7): fecha na falha. Se o contador do banco cair, o
  // conector para de responder em vez de ficar sem limite nenhum.
  const freio = await checkRateLimit(uid, { scope: "cria_mcp", window: "minute", limit: 90, failClosed: true });
  if (!freio.allowed) {
    return json({ jsonrpc: "2.0", error: { code: -32000, message: "Muitas chamadas seguidas. Espere um minuto." }, id: null }, 429);
  }

  // Cliente do Supabase COMO a pessoa: a RLS corta o que não é dela.
  const sb = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: acessoBruto, error: eAcesso } = await sb.rpc("mcp_acesso");
  if (eAcesso || !acessoBruto) {
    console.error("[cria-mcp] mcp_acesso falhou:", eAcesso?.message);
    return json({ jsonrpc: "2.0", error: { code: -32603, message: "Não consegui ler sua conta agora. Tente de novo." }, id: null }, 500);
  }
  const acesso = acessoBruto as Acesso;

  const handler = createMcpHandler(() => montarServidor({ sb, uid, acesso, clientId }));
  try {
    return comCors(await handler.fetch(req));
  } catch (e) {
    console.error("[cria-mcp] erro no handler:", e instanceof Error ? e.message : e);
    return json({ jsonrpc: "2.0", error: { code: -32603, message: "Erro interno do Cria." }, id: null }, 500);
  }
});
