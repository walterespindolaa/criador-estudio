/* FONTES DO MÓDULO DE FIGURINHAS (Walter, 26/12/2026: o módulo vai também pro
   Vetor, que é Next sem Tailwind). Por isso o núcleo não usa nenhuma fonte do
   app: registra as dele com nomes próprios ("Fig...") a partir de arquivos
   .woff que cada app serve. No Cria ficam em /fonts; no Vetor, a mesma lista
   vai pra public/fonts/figurinhas (ver scripts/figurinhas/levar-pro-vetor.sh).
   Todas são de licença aberta (OFL, Google Fonts). */

export const F = {
  sora: "'FigSora', system-ui, sans-serif",
  serif: "'FigSerif', Georgia, serif",
  fraunces: "'FigFraunces', Georgia, serif",
  bric: "'FigBric', system-ui, sans-serif",
  nunito: "'FigNunito', system-ui, sans-serif",
  vibes: "'FigVibes', cursive",
  allura: "'FigAllura', cursive",
  delafield: "'FigDelafield', cursive",
  doulaise: "'FigDoulaise', cursive",
  mueller: "'FigMueller', cursive",
} as const;

type Arquivo = { familia: string; arquivo: string; peso: string; estilo?: "italic" };

export const ARQUIVOS_FONTE: Arquivo[] = [
  { familia: "FigSora", arquivo: "sora-500.woff", peso: "500" },
  { familia: "FigSora", arquivo: "sora-700.woff", peso: "700" },
  { familia: "FigSerif", arquivo: "dmserif-400.woff", peso: "400" },
  { familia: "FigSerif", arquivo: "dmserif-italic.woff", peso: "400", estilo: "italic" },
  { familia: "FigFraunces", arquivo: "fraunces-800.woff", peso: "800" },
  { familia: "FigBric", arquivo: "bricolage-800.woff", peso: "800" },
  { familia: "FigNunito", arquivo: "nunito-600.woff", peso: "600" },
  { familia: "FigNunito", arquivo: "nunito-700.woff", peso: "700" },
  { familia: "FigNunito", arquivo: "nunito-800.woff", peso: "800" },
  { familia: "FigVibes", arquivo: "assin-great-vibes.woff", peso: "400" },
  { familia: "FigAllura", arquivo: "assin-allura.woff", peso: "400" },
  { familia: "FigDelafield", arquivo: "assin-delafield.woff", peso: "400" },
  { familia: "FigDoulaise", arquivo: "assin-la-doulaise.woff", peso: "400" },
  { familia: "FigMueller", arquivo: "assin-muellerhoff.woff", peso: "400" },
];

let carregando: Promise<void> | null = null;

/** Registra e baixa as fontes uma vez só. `base` é a pasta servida, ex.: "/fonts/". */
export function carregarFontes(base: string): Promise<void> {
  if (carregando) return carregando;
  if (typeof document === "undefined" || typeof FontFace === "undefined") return Promise.resolve();
  const pasta = base.endsWith("/") ? base : `${base}/`;
  carregando = Promise.all(ARQUIVOS_FONTE.map(async (a) => {
    try {
      const f = new FontFace(a.familia, `url(${pasta}${a.arquivo})`, { weight: a.peso, style: a.estilo ?? "normal" });
      await f.load();
      document.fonts.add(f);
    } catch (e) {
      // Sem uma fonte, o canvas cai na reserva (system-ui/serif): feio, mas não quebra.
      console.warn("[figurinhas] fonte não carregou", a.arquivo, e);
    }
  })).then(() => undefined);
  return carregando;
}
