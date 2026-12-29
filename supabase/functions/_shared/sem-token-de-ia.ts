// TRAVA CONTRA O TOKEN DA IA FORA DO CONECTOR.
// Walter, 29/12/2026: auditoria de segurança do conector (achado A1). O token
// que o Claude ou o ChatGPT recebem pelo OAuth é um JWT normal da pessoa, só
// que com a marca `client_id`. As promessas "só lê" e "nunca apaga" moravam
// apenas dentro da função cria-mcp: com o mesmo token dava pra chamar as outras
// funções (apagar conta, exportar dados, abrir cobrança, convidar equipe).
// Aqui a função sensível recusa esse token logo na entrada.
//
// Por que só LER o conteúdo, sem conferir a assinatura: cada função já confere
// o token logo depois (auth.getUser). Quem tirar o client_id do token quebra a
// assinatura e cai nessa conferência. Então aqui basta ler a marca.

function conteudoDoToken(req: Request): Record<string, unknown> | null {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  const partes = token.split(".");
  if (partes.length !== 3) return null;
  try {
    const b = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b.length % 4 ? "=".repeat(4 - (b.length % 4)) : "";
    const txt = new TextDecoder().decode(Uint8Array.from(atob(b + pad), (c) => c.charCodeAt(0)));
    const obj = JSON.parse(txt);
    return obj && typeof obj === "object" ? obj as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

/** true quando o token veio do OAuth do conector (uma IA), não do app. */
export function ehTokenDeIA(req: Request): boolean {
  const c = conteudoDoToken(req);
  return !!c && c.client_id !== undefined && c.client_id !== null && c.client_id !== "";
}

/** Devolve a resposta 403 pronta quando o token é de IA, ou null pra seguir.
 *  Uso, logo depois do OPTIONS: `const barrado = recusarTokenDeIA(req, cors); if (barrado) return barrado;` */
export function recusarTokenDeIA(req: Request, cors: Record<string, string> = {}): Response | null {
  if (!ehTokenDeIA(req)) return null;
  console.warn("[sem-token-de-ia] token de IA recusado em", new URL(req.url).pathname);
  return new Response(
    JSON.stringify({ error: "token_de_ia", message: "Esta ação só pode ser feita dentro do app do Cria." }),
    { status: 403, headers: { ...cors, "Content-Type": "application/json" } },
  );
}
