/* TEXTO GRANDE DO CELULAR (Walter, 29/11/2026, plano do app, fase 4: "hoje o
   tamanho da letra é travado"). Toda letra do Cria é em rem desde esta data,
   então basta mexer na letra base do <html>.

   No iPhone e no iPad (app de loja e Safari), o sistema expõe o tamanho de
   texto escolhido em Ajustes pela fonte `-apple-system-body` (17px no padrão).
   Medimos essa fonte, viramos uma escala e aplicamos na base de 16px, com teto
   pra a tela não desmontar: de 90% a 135%. No Android o WebView já aplica o
   tamanho de fonte do sistema sozinho; no computador a base fica 16px e o zoom
   do navegador continua valendo. */

const BASE = 16;
const PADRAO_APPLE = 17;
const MIN = 0.9;
const MAX = 1.35;

function medirFonteDoSistema(): number | null {
  if (typeof document === "undefined" || !document.body) return null;
  const sonda = document.createElement("span");
  sonda.setAttribute("aria-hidden", "true");
  sonda.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;font:-apple-system-body";
  // Fonte que o navegador não conhece vira a herdada: aí não é Apple.
  if (!sonda.style.font) return null;
  document.body.appendChild(sonda);
  const px = parseFloat(getComputedStyle(sonda).fontSize);
  sonda.remove();
  return Number.isFinite(px) && px > 0 ? px : null;
}

export function aplicarEscalaDoTexto(): void {
  const px = medirFonteDoSistema();
  const root = document.documentElement;
  if (px === null) { root.style.removeProperty("font-size"); return; }
  const escala = Math.min(MAX, Math.max(MIN, px / PADRAO_APPLE));
  if (Math.abs(escala - 1) < 0.01) root.style.removeProperty("font-size");
  else root.style.fontSize = `${(BASE * escala).toFixed(2)}px`;
  root.dataset.escalaTexto = escala.toFixed(2);
}

/** Liga no boot e reaplica quando a pessoa volta de Ajustes pro app. */
export function ligarEscalaDoTexto(): void {
  if (typeof window === "undefined") return;
  const rodar = () => { try { aplicarEscalaDoTexto(); } catch { /* segue com 16px */ } };
  if (document.body) rodar();
  else document.addEventListener("DOMContentLoaded", rodar, { once: true });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") rodar(); });
}
