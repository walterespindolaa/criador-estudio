import { FORMATS_BY_PLATFORM, normalizarFormato } from "@/lib/constants";

/* REDES DO CRIA PLANO (Walter, 29/12/2026: "ter a opção de escolher se é pra
   Instagram, se é pra TikTok, se é pra LinkedIn... e também se é um mix deles").
   O plano agora nasce sabendo pra onde vai. Aqui mora a parte que não depende de
   tela: quais redes existem, como ler a rede de um post do plano (inclusive de
   plano antigo, salvo antes disto, que não tem a lista) e qual formato vale em
   cada rede. Fica separado da página pra dar pra testar sem abrir o app. */

export type RedePlano = "instagram" | "tiktok" | "youtube" | "linkedin";

export const REDES_PLANO: RedePlano[] = ["instagram", "tiktok", "youtube", "linkedin"];
export const NOME_REDE_PLANO: Record<RedePlano, string> = {
  instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn",
};

/* Formato que entra quando a IA devolve um que a rede não aceita (ex.: "reels"
   num post do LinkedIn). É o formato mais comum de cada rede. */
const FORMATO_PADRAO: Record<RedePlano, string> = {
  instagram: "reels", tiktok: "video", youtube: "shorts", linkedin: "texto",
};

const ehRede = (x: unknown): x is RedePlano => typeof x === "string" && (REDES_PLANO as string[]).includes(x);

/** Lista limpa de redes, sem repetir, na ordem que veio. Aceita lista ou texto
 *  separado por vírgula (o campo "plataforma" antigo). */
export function normalizarRedes(x: unknown): RedePlano[] {
  const bruto = Array.isArray(x) ? x : typeof x === "string" ? x.split(/[,;|/]/) : [];
  const out: RedePlano[] = [];
  for (const r of bruto) {
    const k = String(r ?? "").trim().toLowerCase();
    if (ehRede(k) && !out.includes(k)) out.push(k);
  }
  return out;
}

type PostDoPlano = { plataforma?: string | null; redes?: unknown; formato?: string | null };

/** Redes de um post do plano, a principal primeiro. Plano antigo (sem "redes")
 *  cai na "plataforma" e, sem ela, no Instagram, que era a única rede de antes.
 *  `permitidas`: quando a pessoa escolheu as redes, nada fora delas entra. */
export function redesDoPost(p: PostDoPlano, permitidas?: RedePlano[]): RedePlano[] {
  const principal = normalizarRedes(p.plataforma)[0];
  let lista = normalizarRedes(p.redes);
  if (principal) lista = [principal, ...lista.filter((r) => r !== principal)];
  if (permitidas?.length) lista = lista.filter((r) => permitidas.includes(r));
  if (!lista.length) lista = [permitidas?.[0] ?? "instagram"];
  return lista;
}

/** Formato canônico que a rede aceita. Story fica de fora de propósito: ele tem
 *  módulo próprio (Cria Stories) e o plano é de post. */
export function formatoNaRede(rede: RedePlano, formato?: string | null): string {
  const f = normalizarFormato(formato);
  const aceitos = (FORMATS_BY_PLATFORM[rede] ?? []).filter((x) => x !== "story");
  if (aceitos.includes(f)) return f;
  /* Mesma peça, nome diferente em cada rede: vídeo curto em pé é Reels no
     Instagram, vídeo no TikTok e no LinkedIn e Shorts no YouTube; várias fotos
     é carrossel no Instagram e foto no TikTok. */
  if (["reels", "shorts", "video"].includes(f)) return { instagram: "reels", tiktok: "video", youtube: "shorts", linkedin: "video" }[rede];
  if (f === "carrossel" && rede === "tiktok") return "foto";
  return FORMATO_PADRAO[rede];
}

/** Texto que vai nas anotações do post quando ele sai em mais de uma rede. O
 *  post do Criando guarda UMA rede (coluna platform); as outras e o jeito de
 *  adaptar seguem junto por aqui, pra não se perder na produção. */
export function notaDeRedes(redes: RedePlano[], adaptar?: string | null): string | null {
  const outras = redes.slice(1);
  if (!outras.length) return null;
  const nomes = outras.map((r) => NOME_REDE_PLANO[r]).join(", ");
  const dica = (adaptar ?? "").trim();
  return `Também sai em: ${nomes}.${dica ? `\nComo adaptar: ${dica}` : ""}`;
}
