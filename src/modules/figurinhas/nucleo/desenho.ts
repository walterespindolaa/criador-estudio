/* PINCEL DAS FIGURINHAS: atalhos de canvas 2D usados pelos modelos.
   Walter, 26/12/2026: as figurinhas deixam de ser PNG com texto gravado e são
   desenhadas na hora, pra pessoa trocar o texto e a cor. Canvas (e não SVG)
   porque o Safari do iPhone nem sempre carrega fonte de dentro de um SVG
   quando ele vira PNG; no canvas a fonte registrada pelo FontFace vale. */
import { F } from "./fontes";

export type Ancora = "start" | "middle" | "end";

export interface OpTexto {
  x?: number;
  y?: number;
  fonte?: string;
  peso?: number | string;
  tam?: number;
  cor?: string;
  italico?: boolean;
  /** espaço extra entre letras, em px */
  espaco?: number;
  ancora?: Ancora;
  /** contorno por baixo (recorte de adesivo), em px de cada lado */
  borda?: number;
  corBorda?: string;
  alfa?: number;
}

export class Desenho {
  constructor(public readonly ctx: CanvasRenderingContext2D) {}

  private fonte(o: OpTexto) {
    return `${o.italico ? "italic " : ""}${o.peso ?? 700} ${o.tam ?? 40}px ${o.fonte ?? F.sora}`;
  }

  medir(s: string, o: OpTexto = {}): number {
    const c = this.ctx;
    c.font = this.fonte(o);
    const esp = o.espaco ?? 0;
    if (!esp) return c.measureText(s).width;
    const letras = [...s];
    return letras.reduce((t, l) => t + c.measureText(l).width, 0) + esp * Math.max(0, letras.length - 1);
  }

  /** Escreve e devolve a largura. A linha de base é o meio da letra (y = centro). */
  texto(s: string, o: OpTexto = {}): number {
    if (!s) return 0;
    const c = this.ctx;
    const w = this.medir(s, o);
    const x = o.x ?? 0, y = o.y ?? 0;
    const x0 = o.ancora === "start" ? x : o.ancora === "end" ? x - w : x - w / 2;
    const esp = o.espaco ?? 0;
    c.save();
    c.font = this.fonte(o);
    c.textAlign = "left";
    c.textBaseline = "middle";
    if (o.alfa !== undefined) c.globalAlpha = o.alfa;
    // espaço entre letras feito à mão: ctx.letterSpacing ainda falha em Safari antigo
    const passar = (fn: (t: string, px: number) => void) => {
      if (!esp) { fn(s, x0); return; }
      let px = x0;
      for (const l of s) { fn(l, px); px += c.measureText(l).width + esp; }
    };
    if (o.borda) {
      c.lineJoin = "round";
      c.miterLimit = 2;
      c.lineWidth = o.borda * 2;
      c.strokeStyle = o.corBorda ?? "#fff";
      passar((t, px) => c.strokeText(t, px, y));
    }
    c.fillStyle = o.cor ?? "#fff";
    passar((t, px) => c.fillText(t, px, y));
    c.restore();
    return w;
  }

  /** Várias peças de texto numa linha só (ex.: "da" manuscrito + "semana." pesado), centradas em x. */
  linhaMista(pecas: { s: string; o: OpTexto }[], { x = 0, y = 0, gap = 10, ancora = "middle" as Ancora } = {}): number {
    const larg = pecas.map((p) => this.medir(p.s, p.o));
    const total = larg.reduce((a, b) => a + b, 0) + gap * Math.max(0, pecas.length - 1);
    let px = ancora === "start" ? x : ancora === "end" ? x - total : x - total / 2;
    pecas.forEach((p, i) => {
      this.texto(p.s, { ...p.o, x: px, y: y + (p.o.y ?? 0), ancora: "start" });
      px += (larg[i] ?? 0) + gap;
    });
    return total;
  }

  traco(d: string, cor = "#fff", w = 3, { tracejado, borda = 0, alfa }: { tracejado?: number[]; borda?: number; alfa?: number } = {}) {
    const c = this.ctx, p = new Path2D(d);
    c.save();
    c.lineCap = "round"; c.lineJoin = "round";
    if (alfa !== undefined) c.globalAlpha = alfa;
    if (borda) { c.setLineDash([]); c.lineWidth = w + borda * 2; c.strokeStyle = "#fff"; c.stroke(p); }
    if (tracejado) c.setLineDash(tracejado);
    c.lineWidth = w; c.strokeStyle = cor; c.stroke(p);
    c.restore();
  }

  /** Linha de bolinhas (a seta pontilhada das marcações). */
  pontilhado(d: string, cor = "#fff", w = 3, borda = 0) {
    this.traco(d, cor, w, { tracejado: [0.01, w * 2.6], borda });
  }

  /** Ponta de seta aberta (chevron) em (x, y) apontando para o ângulo `ang` (radianos). */
  ponta(x: number, y: number, ang: number, tam = 16, cor = "#fff", w = 3, borda = 0) {
    const a1 = ang + Math.PI * 0.8, a2 = ang - Math.PI * 0.8;
    const d = `M${x + Math.cos(a1) * tam} ${y + Math.sin(a1) * tam} L${x} ${y} L${x + Math.cos(a2) * tam} ${y + Math.sin(a2) * tam}`;
    this.traco(d, cor, w, { borda });
  }

  bola(x: number, y: number, r: number, cor: string, borda = 0, corBorda = "#fff") {
    const c = this.ctx;
    c.save();
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = cor; c.fill();
    if (borda) { c.lineWidth = borda; c.strokeStyle = corBorda; c.stroke(); }
    c.restore();
  }

  retangulo(x: number, y: number, w: number, h: number, r: number, { fundo, contorno, wContorno = 3, sombra }: { fundo?: string; contorno?: string; wContorno?: number; sombra?: boolean } = {}) {
    const c = this.ctx;
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (sombra) { c.shadowColor = "rgba(0,0,0,.22)"; c.shadowBlur = 24; c.shadowOffsetY = 8; }
    if (fundo) { c.fillStyle = fundo; c.fill(); }
    c.shadowColor = "transparent";
    if (contorno) { c.lineWidth = wContorno; c.strokeStyle = contorno; c.stroke(); }
    c.restore();
  }

  /** Texto dentro de uma caixa (etiqueta, pílula). Devolve o tamanho da caixa. */
  etiqueta(s: string, o: OpTexto & { fundo?: string; contorno?: string; raio?: number; px?: number; py?: number; sombra?: boolean } = {}) {
    const tam = o.tam ?? 30, px = o.px ?? 26, py = o.py ?? 12;
    const w = this.medir(s, o) + px * 2, h = tam * 1.15 + py * 2;
    const x = o.x ?? 0, y = o.y ?? 0;
    this.retangulo(x - w / 2, y - h / 2, w, h, o.raio ?? h / 2, { fundo: o.fundo, contorno: o.contorno, sombra: o.sombra });
    this.texto(s, { ...o, x, y: y + tam * 0.04, ancora: "middle" });
    return { w, h };
  }

  coracao(x: number, y: number, s: number, cor: string, contorno = false) {
    const d = `M${x} ${y + s * 0.9} C${x - s * 1.6} ${y - s * 0.1} ${x - s * 0.9} ${y - s * 1.3} ${x} ${y - s * 0.45} C${x + s * 0.9} ${y - s * 1.3} ${x + s * 1.6} ${y - s * 0.1} ${x} ${y + s * 0.9}Z`;
    const c = this.ctx, p = new Path2D(d);
    c.save();
    if (contorno) { c.lineWidth = Math.max(2, s * 0.14); c.strokeStyle = cor; c.lineJoin = "round"; c.stroke(p); }
    else { c.fillStyle = cor; c.fill(p); }
    c.restore();
  }

  /** Brilho de quatro pontas. */
  brilho(x: number, y: number, s: number, cor: string) {
    const k = s * 0.22;
    const d = `M${x} ${y - s} Q${x + k} ${y - k} ${x + s} ${y} Q${x + k} ${y + k} ${x} ${y + s} Q${x - k} ${y + k} ${x - s} ${y} Q${x - k} ${y - k} ${x} ${y - s}Z`;
    const c = this.ctx;
    c.save(); c.fillStyle = cor; c.fill(new Path2D(d)); c.restore();
  }

  /** Letras em volta de um arco (centro cx,cy; raio r), centradas no ângulo `meio`. Fora = letra em pé por cima. */
  textoNoArco(s: string, cx: number, cy: number, r: number, meio: number, o: OpTexto = {}) {
    const c = this.ctx;
    c.save();
    c.font = `${o.italico ? "italic " : ""}${o.peso ?? 700} ${o.tam ?? 28}px ${o.fonte ?? F.sora}`;
    const esp = o.espaco ?? 0;
    const larg = [...s].map((l) => c.measureText(l).width + esp);
    const total = larg.reduce((a, b) => a + b, 0) - esp;
    let ang = meio - total / r / 2;
    c.fillStyle = o.cor ?? "#fff";
    c.textAlign = "center"; c.textBaseline = "middle";
    [...s].forEach((l, i) => {
      const lw = larg[i] ?? 0;
      const a = ang + (lw - esp) / 2 / r;
      c.save();
      c.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      c.rotate(a + Math.PI / 2);
      c.fillText(l, 0, 0);
      c.restore();
      ang += lw / r;
    });
    c.restore();
  }

  /** Imagem (logo) encaixada numa caixa, sem distorcer. */
  imagem(img: CanvasImageSource & { width: number; height: number }, cx: number, cy: number, maxW: number, maxH: number) {
    const k = Math.min(maxW / img.width, maxH / img.height);
    const w = img.width * k, h = img.height * k;
    this.ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
    return { w, h };
  }
}

/** Quebra uma frase em linhas de até `max` letras, sem cortar palavra. */
export function quebrarLinhas(s: string, max: number): string[] {
  const linhas: string[] = [];
  let atual = "";
  for (const p of s.trim().split(/\s+/)) {
    if (!p) continue;
    if (!atual) atual = p;
    else if ((atual + " " + p).length <= max) atual += " " + p;
    else { linhas.push(atual); atual = p; }
  }
  if (atual) linhas.push(atual);
  return linhas;
}
