/* ═══════════════════════════════════════════════════════════════════════════
   ONDE A LEGENDA CORTA NO "mais" (Walter, 29/12/2026)

   Walter, 29/12/2026: "se a parte de preview do post no instagram ou outras
   plataformas pelo app pode ser melhorado". A prévia cortava a legenda com
   line-clamp e sem o "mais", então ninguém via qual pedaço do texto aparece
   antes do toque, que é o pedaço que segura a pessoa no post.

   Nenhuma rede publica o número exato. Os limites abaixo são os medidos no app
   e repetidos pelo mercado: cerca de 125 caracteres no feed do Instagram, e
   menos nos vídeos em pé, onde a legenda divide a largura com os botões. Por
   isso a tela chama de prévia e não promete o corte no caractere.
   ═══════════════════════════════════════════════════════════════════════════ */

export type LugarDaLegenda = "ig-feed" | "ig-reels" | "tiktok";

export const CORTE_DA_LEGENDA: Record<LugarDaLegenda, { limite: number; linhas: number }> = {
  "ig-feed": { limite: 125, linhas: 2 },
  "ig-reels": { limite: 80, linhas: 2 },
  tiktok: { limite: 90, linhas: 2 },
};

/** Posição em que a legenda é cortada, ou null quando ela cabe inteira.
 *  Corta no limite de caracteres ou na quebra que abriria a linha seguinte ao
 *  máximo, o que vier primeiro, e nunca no meio de uma palavra. */
export function corteDaLegenda(texto: string, lugar: LugarDaLegenda): number | null {
  const { limite, linhas } = CORTE_DA_LEGENDA[lugar];
  const t = texto.trimEnd();
  let fim = t.length;
  let quebras = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "\n" && ++quebras === linhas) { fim = i; break; }
  }
  if (fim > limite) {
    fim = limite;
    // Volta até o último espaço, se ele estiver perto: palavra cortada ao meio não existe no app.
    const espaco = t.lastIndexOf(" ", fim);
    if (espaco > limite - 25) fim = espaco;
  }
  return fim >= t.length ? null : fim;
}

/** Quebra o texto em pedaços, marcando hashtag e menção (ficam em destaque). */
export function pedacosDaLegenda(texto: string): { texto: string; destaque: boolean }[] {
  return texto
    .split(/((?:#|@)[\p{L}\p{N}_.]+)/u)
    .filter((p) => p !== "")
    .map((p) => ({ texto: p, destaque: /^[#@][\p{L}\p{N}_.]+$/u.test(p) }));
}
