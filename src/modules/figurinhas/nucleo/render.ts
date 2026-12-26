/* Desenha um modelo num canvas e recorta a sobra transparente, pra figurinha
   colar no story do tamanho certo. A logo da pessoa (Walter, 26/12/2026:
   "deixar a logo dela ali transparente e escolher se quer incluir") entra
   embaixo da figurinha, centrada, depois do recorte. */
import { Desenho } from "./desenho";
import type { Ler, Modelo, Paleta } from "./tipos";

/** Folha de desenho: o modelo desenha em volta de (0,0) dentro dela. */
const FOLHA_W = 1500, FOLHA_H = 1100;

export type Valores = Record<string, string>;

export interface OpRender {
  /** 1 = px do desenho; 2.5 sai nítido no story */
  escala?: number;
  logo?: (CanvasImageSource & { width: number; height: number }) | null;
}

/** Valor final de cada campo: o digitado (cortado no máximo) ou o padrão. */
export function leitor(m: Modelo, v: Valores): Ler {
  return (id: string) => {
    const c = m.campos.find((x) => x.id === id);
    if (!c) return "";
    const bruto = v[id];
    let s = (bruto === undefined ? c.padrao : bruto).slice(0, c.max);
    if (!s.trim() && !c.opcional) s = c.padrao;
    return c.alta ? s.toLocaleUpperCase("pt-BR") : s;
  };
}

function novoCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/** Caixa do que foi pintado (alfa > 8), procurando de fora pra dentro. */
function caixaPintada(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const px = ctx.getImageData(0, 0, w, h).data;
  const vazia = (x: number, y: number) => (px[(y * w + x) * 4 + 3] ?? 0) <= 8;
  let top = 0, bot = h - 1, esq = 0, dir = w - 1;
  const linhaVazia = (y: number) => { for (let x = 0; x < w; x += 2) if (!vazia(x, y)) return false; return true; };
  const colunaVazia = (x: number) => { for (let y = top; y <= bot; y += 2) if (!vazia(x, y)) return false; return true; };
  while (top < bot && linhaVazia(top)) top++;
  while (bot > top && linhaVazia(bot)) bot--;
  while (esq < dir && colunaVazia(esq)) esq++;
  while (dir > esq && colunaVazia(dir)) dir--;
  return { x: esq, y: top, w: dir - esq + 1, h: bot - top + 1 };
}

export function renderizar(m: Modelo, valores: Valores, paleta: Paleta, op: OpRender = {}): HTMLCanvasElement {
  const k = op.escala ?? 2;
  const folha = novoCanvas(FOLHA_W * k, FOLHA_H * k);
  const ctx = folha.getContext("2d", { willReadFrequently: true })!;
  ctx.scale(k, k);
  ctx.translate(FOLHA_W / 2, FOLHA_H / 2);
  m.desenhar(new Desenho(ctx), leitor(m, valores), paleta);
  const cx = caixaPintada(ctx, folha.width, folha.height);
  const pad = Math.round(6 * k);
  const logo = op.logo;
  // logo: altura de ~22% da largura da figurinha, no máximo 140 px de desenho
  const logoH = logo ? Math.min(140 * k, Math.max(60 * k, cx.w * 0.22)) : 0;
  const gap = logo ? 16 * k : 0;
  const larguraLogo = logo ? Math.min(cx.w * 0.8, (logo.width / logo.height) * logoH) : 0;
  const W = Math.max(cx.w, larguraLogo) + pad * 2;
  const H = cx.h + pad * 2 + (logo ? gap + logoH : 0);
  const out = novoCanvas(W, H);
  const o = out.getContext("2d")!;
  o.drawImage(folha, cx.x, cx.y, cx.w, cx.h, (W - cx.w) / 2, pad, cx.w, cx.h);
  if (logo) new Desenho(o).imagem(logo, W / 2, pad + cx.h + gap + logoH / 2, larguraLogo, logoH);
  return out;
}

export function paraPng(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error("canvas vazio"))), "image/png"));
}
