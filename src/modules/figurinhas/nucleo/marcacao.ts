/* MARCAÇÃO: rótulo curto em caixa alta + seta pontilhada fina + bolinha colorida
   (referência de story de clínica que o Walter mandou em 24/12/2026).
   Serve aos modelos editáveis e ao story automático do mapa de pontos do Vetor,
   que usa `distribuirRotulos` + `rotuloAteAlvo`. */
import type { Desenho } from "./desenho";
import { F } from "./fontes";

export type Lado = "esq" | "dir";
export type Curva = "baixo" | "cima" | "reta" | "sobe" | "tripla";

export interface OpMarca {
  lado?: Lado;
  curva?: Curva;
  cor?: string;
  ponta?: string;
  tam?: number;
  fonte?: string;
  peso?: number;
  espaco?: number;
  w?: number;
  borda?: number;
}

/** Rótulo com a seta saindo do lado dele (a figurinha de marcação solta). */
export function marcaRotulo(d: Desenho, linhas: string[], o: OpMarca = {}) {
  const lado = o.lado ?? "dir", curva = o.curva ?? "baixo", cor = o.cor ?? "#fff", pc = o.ponta ?? cor;
  const tam = o.tam ?? 24, fonte = o.fonte ?? F.sora, peso = o.peso ?? 700, espaco = o.espaco ?? 1.5, w = o.w ?? 3, borda = o.borda ?? 0;
  const ls = linhas.filter((l) => l.trim());
  const lh = tam * 1.2, H = lh * ls.length, sx = lado === "dir" ? 1 : -1;
  ls.forEach((s, i) => d.texto(s, { fonte, peso, tam, espaco, cor, ancora: lado === "dir" ? "end" : "start", x: 0, y: -H / 2 + lh / 2 + i * lh, borda: borda ? borda / 2 : 0 }));
  const bola = (x: number, y: number) => d.bola(x, y, w + 2.5, pc, borda ? borda / 2 : 0);
  const seta = (path: string, ex: number, ey: number, ang: number) => { d.pontilhado(path, cor, w, borda / 2); d.ponta(ex, ey, ang, 16, cor, w, borda / 2); };
  if (curva === "sobe" || curva === "tripla") {
    const m = Math.max(0, ...ls.map((s) => d.medir(s, { fonte, peso, tam, espaco })));
    const cx = lado === "dir" ? -m / 2 : m / 2;
    if (curva === "sobe") {
      const y0 = -H / 2 - 14; bola(cx, y0);
      seta(`M${cx} ${y0} L${cx} ${y0 - 110}`, cx, y0 - 110, -Math.PI / 2);
    } else {
      // três setas paralelas: ponta menor e vão maior, senão as pontas viram um zigue-zague
      const y0 = H / 2 + 16;
      [-24, 0, 24].forEach((dx) => {
        bola(cx + dx, y0);
        d.pontilhado(`M${cx + dx} ${y0} L${cx + dx} ${y0 + 120}`, cor, w, borda / 2);
        d.ponta(cx + dx, y0 + 120, Math.PI / 2, 10, cor, w, borda / 2);
      });
    }
    return;
  }
  const x0 = sx * 16;
  bola(x0, 0);
  if (curva === "reta") { seta(`M${x0} 0 L${x0 + sx * 150} 0`, x0 + sx * 150, 0, sx > 0 ? 0 : Math.PI); return; }
  const dy = curva === "baixo" ? 1 : -1;
  const ex = x0 + sx * 120, ey = dy * 96, c2x = x0 + sx * 118, c2y = dy * 30;
  seta(`M${x0} 0 C ${x0 + sx * 70} 0, ${c2x} ${c2y}, ${ex} ${ey}`, ex, ey, Math.atan2(ey - c2y, ex - c2x));
}

export interface RotuloAlvo {
  linhas: string[];
  /** onde fica o rótulo (ponto de onde sai a bolinha) */
  de: { x: number; y: number };
  /** pra onde a seta aponta */
  para: { x: number; y: number };
  lado: Lado;
  cor?: string;
  ponta?: string;
  tam?: number;
  w?: number;
  /** fonte do rótulo (o Vetor usa a Manrope dele) */
  fonte?: string;
  peso?: number;
  espaco?: number;
  /** cor das linhas de detalhe (dose) */
  cor2?: string;
  /** quantas linhas do começo são o nome (fortes); o resto é detalhe. Padrão 1 */
  fortes?: number;
}

/** Rótulo parado num canto com a seta pontilhada curva indo até o alvo (story do mapa). */
export function rotuloAteAlvo(d: Desenho, r: RotuloAlvo) {
  const cor = r.cor ?? "#fff", tam = r.tam ?? 26, w = r.w ?? 3;
  const lh = tam * 1.2, H = lh * r.linhas.length;
  // texto fica do lado de fora: rótulo da esquerda escreve à esquerda da bolinha
  const ancora = r.lado === "esq" ? "end" : "start";
  const tx = r.de.x + (r.lado === "esq" ? -14 : 14);
  const fortes = r.fortes ?? 1;
  r.linhas.forEach((s, i) => {
    const forte = i < fortes;
    d.texto(s, {
      fonte: r.fonte, tam: forte ? tam : tam * 0.82, peso: forte ? r.peso ?? 700 : 500, espaco: forte ? r.espaco ?? 1.5 : 0,
      cor: forte ? cor : r.cor2 ?? cor, ancora, x: tx, y: r.de.y - H / 2 + lh / 2 + i * lh,
    });
  });
  d.bola(r.de.x, r.de.y, w + 2.5, r.ponta ?? cor);
  const dx = r.para.x - r.de.x, dy = r.para.y - r.de.y;
  // curva suave: sai na horizontal, chega meio de lado
  const c1 = { x: r.de.x + dx * 0.55, y: r.de.y }, c2 = { x: r.para.x - dx * 0.1, y: r.para.y - dy * 0.45 };
  d.pontilhado(`M${r.de.x} ${r.de.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${r.para.x} ${r.para.y}`, cor, w);
  d.ponta(r.para.x, r.para.y, Math.atan2(r.para.y - c2.y, r.para.x - c2.x), 14, cor, w);
}

/** Posição vertical de cada rótulo numa coluna, sem encavalar: mantém a ordem dos alvos e o vão mínimo. */
export function distribuirRotulos(alvosY: number[], { min, max, vao }: { min: number; max: number; vao: number }): number[] {
  const ordem = alvosY.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const ys = ordem.map((o) => Math.min(max, Math.max(min, o.y)));
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i]!, ys[i - 1]! + vao);
  // estourou embaixo: empurra de baixo pra cima
  if (ys.length && ys[ys.length - 1]! > max) {
    ys[ys.length - 1] = max;
    for (let i = ys.length - 2; i >= 0; i--) ys[i] = Math.min(ys[i]!, ys[i + 1]! - vao);
  }
  const out = new Array<number>(alvosY.length);
  ordem.forEach((o, k) => { out[o.i] = ys[k]!; });
  return out;
}
