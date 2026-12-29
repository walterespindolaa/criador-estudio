/* SEGUIR LINK CURTO E LER A PRÉVIA PÚBLICA (Walter, 29/12/2026).
   Link que chega pelo Compartilhar do TikTok (vm.tiktok.com), do Instagram
   (/share/reel/...) e do LinkedIn (lnkd.in) não traz o id da publicação, então
   o Cria salvava e não conseguia analisar. Aqui o servidor segue o
   redirecionamento e devolve o link de verdade.

   SEGURANÇA: o servidor só visita endereço da própria rede. Cada salto é
   conferido (https e mesma rede do link original) antes de ser visitado, no
   máximo 5 saltos, e o corpo da página nunca é lido aqui. Assim quem cola o
   link não consegue mandar o servidor pra um endereço escolhido por ela. */
import { destinoPermitido, limparLink, lerLink, precisaResolver, redeDoHost } from "./referencias-regras.ts";

const AGENTE = { "User-Agent": "facebookexternalhit/1.1", "Accept-Language": "pt-BR,pt;q=0.9" };

/** Devolve o link final (limpo). Se não der pra seguir, devolve o original limpo. */
export async function resolverLink(original: string): Promise<{ url: string; resolvido: boolean }> {
  const entrada = (original ?? "").trim();
  if (!precisaResolver(entrada)) return { url: limparLink(entrada), resolvido: false };
  let atual = entrada.replace(/^http:/i, "https:");
  try {
    for (let salto = 0; salto < 5; salto++) {
      const r = await fetch(atual, { method: "GET", redirect: "manual", headers: AGENTE, signal: AbortSignal.timeout(8000) });
      await r.body?.cancel();
      const para = r.headers.get("location");
      if (r.status < 300 || r.status >= 400 || !para) break;
      const proximo = new URL(para, atual).toString();
      if (!destinoPermitido(entrada, proximo)) break;
      atual = proximo;
      if (lerLink(atual)) break; // já tem o id da publicação: não precisa ir além
    }
    /* O Instagram às vezes manda pro login com o destino em "?next=/reel/ID/".
       O "next" é um caminho do próprio instagram.com, então dá pra aproveitar. */
    const u = new URL(atual);
    if (redeDoHost(u.hostname) === "instagram" && u.pathname.startsWith("/accounts/login")) {
      const next = u.searchParams.get("next") ?? "";
      if (next.startsWith("/") && !next.startsWith("//")) {
        const dentro = `https://www.instagram.com${next}`;
        if (lerLink(dentro)) atual = dentro;
      }
    }
  } catch (e) {
    console.error("[link-resolver]", e instanceof Error ? e.message : String(e));
  }
  if (atual === entrada || !lerLink(atual)) return { url: limparLink(entrada), resolvido: false };
  return { url: limparLink(atual), resolvido: true };
}

const desfazer = (t: string) => t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

/* Etiquetas og: (capa, título e texto) da página pública, que é o que o
   WhatsApp usa pra montar a prévia. Só pra TikTok e LinkedIn, e só no site da
   própria rede: o destino final é conferido de novo depois dos saltos. */
export async function lerOg(url: string, rede: "tiktok" | "linkedin"): Promise<{ titulo: string | null; texto: string | null; imagem: string | null; nota?: string }> {
  const vazio = { titulo: null, texto: null, imagem: null };
  let host = "";
  try { host = new URL(url).hostname; } catch { return vazio; }
  if (redeDoHost(host) !== rede) return vazio;
  const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(12000), headers: AGENTE });
  let hostFinal = "";
  try { hostFinal = new URL(r.url || url).hostname; } catch { /* segue */ }
  if (!r.ok || redeDoHost(hostFinal) !== rede || hostFinal.toLowerCase() === "lnkd.in") {
    await r.body?.cancel();
    return { ...vazio, nota: `${rede} ${r.status}` };
  }
  const html = (await r.text()).slice(0, 600_000);
  const meta = (prop: string) => {
    const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, "i"))
      ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, "i"));
    return m ? desfazer(m[1]) : null;
  };
  return { titulo: meta("og:title"), texto: meta("og:description"), imagem: meta("og:image") };
}

/** Quem postou, tirado do título og: (cada rede escreve de um jeito). */
export function autorDoOg(titulo: string | null, rede: "tiktok" | "linkedin"): string | null {
  if (!titulo) return null;
  if (rede === "tiktok") {
    // "... TikTok · Nome" ou "Nome (@perfil) | TikTok"
    if (titulo.includes("·")) return titulo.split("·").pop()!.trim() || null;
    if (titulo.includes(" | ")) return titulo.split(" | ")[0].trim() || null;
    return null;
  }
  // Post: "Nome no LinkedIn: texto..." (ou "on LinkedIn"). Perfil: "Nome - Empresa | LinkedIn".
  const m = titulo.match(/^(.+?) (?:no|on|en) LinkedIn:/i);
  return m ? m[1].trim() : null;
}
