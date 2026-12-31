/* FORMATOS DAS FIGURINHAS POR NICHO (Walter, 31/12/2026).
   Rumo dado pelas referências dele do Pinterest (cartelas de adesivo de
   profissão, de engenheiro e de arquiteto): cada peça é um ADESIVO RECORTADO,
   com contorno branco grosso e sombra leve, e a cartela de cada ofício mistura
     objeto: coisa do ofício ilustrada e recortada pela silhueta
     humor:  frase de humor ou de orgulho da área, em letra forte
     placa:  placa de aviso, selo redondo, faixa, carimbo
     util:   o que o story precisa (agende, preço, mito ou verdade, lista)
   Acabamento: chapado e gráfico, preto com UMA cor forte (a da paleta) e
   branco. A cor forte vem da paleta, então a pessoa troca (inclusive pela cor
   da marca dela) e troca o texto no editor que já existe.
   Só o estilo veio das referências: nenhum desenho, marca, personagem ou nome
   de programa de terceiros entra aqui. Tudo foi desenhado do zero.

   Por que canvas e não um arquivo SVG por figurinha: o iPhone não carrega a
   fonte de dentro de um SVG quando ele vira PNG (ver nucleo/desenho.ts). Os
   desenhos continuam vetoriais: os caminhos são `d` de SVG lidos pelo Path2D. */
import { quebrarLinhas, type Desenho, type OpTexto } from "../nucleo/desenho";
import { F } from "../nucleo/fontes";
import type { Campo, Ler, Paleta } from "../nucleo/tipos";
import { E, R, TINTA, desenharIcone, estrela, misturar, type Icone } from "./icones";

export type FamiliaNicho = "objeto" | "humor" | "placa" | "util";

export interface Desenhavel {
  fam: FamiliaNicho;
  /** pílula simples: a curadoria deixa no máximo duas por nicho (teste garante) */
  pilula?: boolean;
  campos: Campo[];
  desenhar: (d: Desenho, ler: Ler, p: Paleta) => void;
  /** paleta sugerida (senão vale a do segmento) */
  paleta?: string;
}

/** Uma figurinha do catálogo: o desenho mais o nome e as palavras da busca. */
export interface FigNicho extends Desenhavel { id: string; nome: string; palavras: string; grupo?: string }
/** Atalho dos arquivos de segmento. `palavras`: termos da busca (e do conector de IA), separados por espaço.
    `grupo`: subconjunto dentro do segmento (na Gastronomia: restaurante, cafeteria, bar). */
export const fig = (id: string, nome: string, palavras: string, d: Desenhavel, grupo?: string): FigNicho => ({ id, nome, palavras, ...d, ...(grupo ? { grupo } : {}) });

const campo = (id: string, rotulo: string, padrao: string, max: number, extra: Partial<Campo> = {}): Campo => ({ id, rotulo, padrao, max, ...extra });
/** Folga pro texto que a pessoa digitar: o padrão mais um tanto, com piso. */
const folga = (s: string, piso = 18) => Math.max(piso, s.length + 8);

function lum(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}
const sobreCor = (hex: string) => (lum(hex) > 0.45 ? TINTA : "#FFFFFF");

/** Superfície do adesivo: preta, na cor forte ou branca. Variar o tom dá ritmo à cartela. */
export type Tom = "preto" | "cor" | "branco" | "creme";
const CREME = "#F6F0E1";

/** As cores de trabalho. Só a cor forte vem da paleta; o resto é preto e branco. */
function tema(p: Paleta, tom: Tom = "branco") {
  const acento = p.destaque, sobreAcento = sobreCor(acento);
  const base = tom === "preto" ? TINTA : tom === "cor" ? acento : tom === "creme" ? CREME : "#FFFFFF";
  const sobre = tom === "preto" ? "#FFFFFF" : tom === "cor" ? sobreAcento : TINTA;
  return {
    base, sobre, acento, sobreAcento,
    // etiqueta por cima da superfície: sempre contrasta com ela
    chip: tom === "cor" ? TINTA : acento, sobreChip: tom === "cor" ? "#FFFFFF" : sobreAcento,
    // palavra de destaque escrita direto na superfície
    realce: tom === "preto" ? acento : tom === "cor" ? sobreAcento : TINTA,
    escuro: misturar(base, tom === "preto" ? "#FFFFFF" : "#000000", 0.24),
    dobra: misturar(base, tom === "preto" ? "#FFFFFF" : "#000000", 0.5),
    suave: misturar(base, sobre, 0.1),
  };
}

const escala = (c: CanvasRenderingContext2D) => { const m = c.getTransform(); return Math.hypot(m.a, m.b); };

/** Forma cheia com borda branca de adesivo e sombra leve. */
function solido(d: Desenho, caminho: string, cor: string, borda = 8) {
  const c = d.ctx, p = new Path2D(caminho);
  c.save();
  c.lineJoin = "round";
  if (borda) {
    const k = escala(c);
    c.shadowColor = "rgba(0,0,0,.2)"; c.shadowBlur = 16 * k; c.shadowOffsetY = 5 * k;
    c.lineWidth = borda * 2; c.strokeStyle = "#FFFFFF"; c.fillStyle = "#FFFFFF";
    c.stroke(p); c.fill(p);
    c.shadowColor = "transparent";
    c.stroke(p);
  }
  c.fillStyle = cor; c.fill(p);
  // forma branca sumiria na própria borda branca: ganha um fio de tinta
  if (cor === "#FFFFFF" && borda) { c.lineWidth = 4; c.strokeStyle = TINTA; c.stroke(p); }
  c.restore();
}

/** Gira tudo que for desenhado dentro. */
function girado(d: Desenho, graus: number, fn: () => void) {
  d.ctx.save(); d.ctx.rotate((graus * Math.PI) / 180); fn(); d.ctx.restore();
}

/** Encolhe a letra até caber na largura. */
function caber(d: Desenho, s: string, o: OpTexto, max: number): OpTexto {
  const w = d.medir(s, o);
  return w <= max ? o : { ...o, tam: Math.max(14, Math.floor((o.tam ?? 40) * (max / w))), espaco: o.espaco ? o.espaco * (max / w) : o.espaco };
}

/** Ícone dentro de uma bolinha branca (nas pílulas e cartões). */
function selinho(d: Desenho, ic: Icone, x: number, y: number, r: number, p: Paleta) {
  d.bola(x, y, r, "#FFFFFF");
  desenharIcone(d, ic, x, y, r * 1.56, p);
}

/** Letras em volta de um círculo, por cima ou por baixo (lendo sempre da esquerda pra direita). */
function arco(d: Desenho, s: string, r: number, cima: boolean, o: OpTexto) {
  const c = d.ctx;
  let tam = o.tam ?? 26;
  const esp = o.espaco ?? 0;
  const medir = () => { c.font = `${o.peso ?? 700} ${tam}px ${o.fonte ?? F.sora}`; return [...s].map((l) => c.measureText(l).width + esp); };
  let larg = medir(), total = larg.reduce((a, b) => a + b, 0) - esp;
  const limite = r * 2.55; // ~146 graus de arco
  if (total > limite) { tam = Math.max(12, tam * (limite / total)); larg = medir(); total = larg.reduce((a, b) => a + b, 0) - esp; }
  c.save();
  c.fillStyle = o.cor ?? "#fff"; c.textAlign = "center"; c.textBaseline = "middle";
  let ang = cima ? -Math.PI / 2 - total / r / 2 : Math.PI / 2 + total / r / 2;
  [...s].forEach((l, i) => {
    const lw = larg[i] ?? 0, meio = (lw - esp) / 2 / r;
    const a = cima ? ang + meio : ang - meio;
    c.save();
    c.translate(Math.cos(a) * r, Math.sin(a) * r);
    c.rotate(cima ? a + Math.PI / 2 : a - Math.PI / 2);
    c.fillText(l, 0, 0);
    c.restore();
    ang += (cima ? 1 : -1) * (lw / r);
  });
  c.restore();
}

/* ───────────────────────── os formatos ─────────────────────────
   Cada formato já diz a que família pertence (fam). O segmento só escolhe o
   formato, o tom e escreve o texto do ofício. */

const CHAVES = ["a", "b", "c", "e"] as const;
const ALTA = (s: string) => s.toLocaleUpperCase("pt-BR");

/* ══════════ OBJETO: coisa do ofício, recortada pela silhueta ══════════ */

/** Objeto ilustrado solto, com legenda opcional numa plaquinha. */
export function objeto(ic: Icone, legenda = "", tom: Tom = "preto"): Desenhavel {
  return {
    fam: "objeto",
    campos: [campo("a", "Legenda", legenda, folga(legenda, 20), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), tem = !!v("a");
      desenharIcone(d, ic, 0, tem ? -50 : 0, 260, p, { recorte: true });
      if (!tem) return;
      const o: OpTexto = { fonte: F.sora, peso: 700, tam: 34 }, W = d.medir(v("a"), o) + 60, H = 72;
      girado(d, -3, () => {
        solido(d, R(-W / 2, 104, W, H, H / 2), t.base);
        d.texto(v("a"), { ...o, cor: t.sobre, y: 104 + H / 2 + 2 });
      });
    },
  };
}

/** Desenho no centro e a frase contornando a forma recortada (referência do Walter:
    figurinhas de restaurante, "seu pedido está sendo preparado"). Traço escuro sobre creme. */
export function arcoFrase(ic: Icone, cima: string, baixo = "", tom: Tom = "creme"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Em cima", cima, folga(cima, 22), { alta: true }), campo("b", "Embaixo", baixo, folga(baixo, 22), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom);
      // forma de recorte à mão: um círculo levemente irregular
      solido(d, "M4 -182C92 -186 178 -112 182 -8C186 96 108 178 6 182C-98 186 -180 106 -184 4C-188 -100 -102 -178 4 -182z", t.base);
      arco(d, v("a"), 136, true, { fonte: F.sora, peso: 700, tam: 31, espaco: 4, cor: t.sobre });
      if (v("b")) arco(d, v("b"), 138, false, { fonte: F.sora, peso: 700, tam: 27, espaco: 4, cor: t.sobre });
      else { d.bola(-30, 140, 5, t.chip); d.bola(0, 146, 5, t.chip); d.bola(30, 140, 5, t.chip); }
      desenharIcone(d, ic, 0, 4, 196, p);
    },
  };
}

/* ══════════ HUMOR: a frase que só quem é da área entende ══════════ */

/** Bloco de letra forte: cada linha estica até a mesma largura e uma delas vai em destaque. */
export function frase(tom: Tom, linhas: string[], forte = linhas.length - 1): Desenhavel {
  return {
    fam: "humor",
    campos: linhas.slice(0, 4).map((s, i) => campo(CHAVES[i]!, `Linha ${i + 1}`, s, folga(s, 16), i ? { opcional: true } : {})),
    desenhar(d, v, p) {
      const t = tema(p, tom), W = 400;
      const ls = linhas.slice(0, 4).map((_, i) => ({ s: ALTA(v(CHAVES[i]!)), f: i === forte })).filter((l) => l.s);
      const med = ls.map((l) => {
        const base: OpTexto = l.f ? { fonte: F.bric, peso: 800, tam: 100 } : { fonte: F.sora, peso: 700, tam: 100 };
        const tam = Math.round(Math.min(l.f ? 124 : 60, Math.max(30, (100 * W) / Math.max(1, d.medir(l.s, base)))));
        const o: OpTexto = { ...base, tam };
        return { ...l, o, w: d.medir(l.s, o), h: tam * (l.f ? 0.92 : 1.02) + 10 };
      });
      const larg = Math.max(...med.map((m) => m.w), 160) + 76, H = med.reduce((a, m) => a + m.h, 0) + 50;
      girado(d, -3, () => {
        solido(d, R(-larg / 2, -H / 2, larg, H, 30), t.base);
        let y = -H / 2 + 26;
        for (const m of med) {
          d.texto(m.s, { ...m.o, cor: m.f ? t.realce : t.sobre, y: y + m.h / 2 + 1 });
          y += m.h;
        }
      });
    },
  };
}

/** Linha pequena em caixa alta e a palavra em letra de mão: orgulho da profissão. */
export function cursiva(tom: Tom, cima: string, palavra: string, baixo = ""): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Em cima", cima, folga(cima, 18), { alta: true }), campo("b", "Palavra", palavra, folga(palavra, 12)), campo("c", "Embaixo", baixo, folga(baixo, 18), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), og: OpTexto = { fonte: F.vibes, peso: 400, tam: 132 }, op: OpTexto = { fonte: F.sora, peso: 700, tam: 24, espaco: 5 };
      const tem = !!v("c"), w = Math.max(d.medir(v("b"), og), d.medir(v("a"), op), tem ? d.medir(v("c"), op) : 0) + 96, H = tem ? 250 : 212;
      girado(d, -4, () => {
        solido(d, R(-w / 2, -H / 2, w, H, 44), t.base);
        d.texto(v("a"), { ...op, cor: t.sobre, y: -H / 2 + 44 });
        const wp = d.medir(v("b"), og), yb = tem ? 40 : 58;
        if (tom !== "cor") d.traco(`M${-wp / 2 + 10} ${yb}C${-wp / 6} ${yb - 12} ${wp / 6} ${yb + 12} ${wp / 2 - 10} ${yb - 4}`, t.chip, 9);
        d.texto(v("b"), { ...og, cor: t.realce, y: tem ? -6 : 14 });
        if (tem) d.texto(v("c"), { ...op, cor: t.sobre, y: H / 2 - 42 });
      });
    },
  };
}

/** Letra de mão sobre uma mancha de cor, no clima de recorte de papel ("mas antes, café"). */
export function mancha(l1: string, l2 = "", tom: Tom = "cor"): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Linha 1", l1, folga(l1, 16)), campo("b", "Linha 2", l2, folga(l2, 16), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), o1: OpTexto = { fonte: F.doulaise, peso: 400, tam: 76 }, o2: OpTexto = { fonte: F.bric, peso: 800, tam: 84 };
      const tem = !!v("b"), w = Math.max(d.medir(v("a"), tem ? o1 : o2), tem ? d.medir(v("b"), o2) : 0, 200), a = w / 2 + 64, h = tem ? 118 : 86;
      // mancha recortada à tesoura: lados tortos de propósito
      solido(d, `M${-a + 20} ${-h + 10}C${-a / 2} ${-h - 14} ${a / 2} ${-h + 6} ${a - 14} ${-h + 22}C${a + 12} ${-h / 3} ${a + 4} ${h / 2} ${a - 26} ${h - 4}C${a / 3} ${h + 14} ${-a / 2} ${h - 2} ${-a + 8} ${h - 16}C${-a - 14} ${h / 3} ${-a - 6} ${-h / 2} ${-a + 20} ${-h + 10}z`, t.base);
      if (tem) {
        d.texto(v("a"), { ...o1, cor: t.sobre, x: -w / 2, y: -42, ancora: "start" });
        d.texto(v("b"), { ...o2, cor: t.realce, y: 34 });
      } else d.texto(v("a"), { ...o2, cor: t.sobre, y: 4 });
    },
  };
}

/** Balão de fala. */
export function balao(tom: Tom, l1: string, l2 = ""): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Linha 1", l1, folga(l1, 20)), campo("b", "Linha 2", l2, folga(l2, 20), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), o: OpTexto = { fonte: F.sora, peso: 700, tam: 42 };
      const linhas = [v("a"), v("b")].filter(Boolean);
      const w = Math.max(...linhas.map((s) => d.medir(s, o)), 150), W = w + 96, H = linhas.length * 54 + 60, x0 = -W / 2, y0 = -H / 2, x1 = W / 2, y1 = H / 2, r = 38;
      solido(d, `M${x0 + r} ${y0}H${x1 - r}a${r} ${r} 0 0 1 ${r} ${r}V${y1 - r}a${r} ${r} 0 0 1 -${r} ${r}H${x0 + 118}L${x0 + 52} ${y1 + 50}L${x0 + 66} ${y1}H${x0 + r}a${r} ${r} 0 0 1 -${r} -${r}V${y0 + r}a${r} ${r} 0 0 1 ${r} -${r}z`, t.base);
      linhas.forEach((s, i) => d.texto(s, { ...o, cor: t.sobre, y: (i - (linhas.length - 1) / 2) * 54 + 2 }));
    },
  };
}

/** Barra de carregamento: "Arquiteta em progresso". */
export function carregando(titulo: string, legenda = "carregando...", pct = "70"): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Título", titulo, folga(titulo, 22)), campo("b", "Legenda", legenda, folga(legenda, 18), { opcional: true }), campo("c", "Quanto (0 a 100)", pct, 3)],
    desenhar(d, v, p) {
      const t = tema(p, "branco"), W = 470, H = 196, x0 = -W / 2, n = 9;
      const cheios = Math.round((Math.min(100, Math.max(0, parseFloat(v("c")) || 0)) / 100) * n);
      girado(d, -2, () => {
        solido(d, R(x0, -H / 2, W, H, 30), t.base);
        d.texto(ALTA(v("a")), { ...caber(d, ALTA(v("a")), { fonte: F.bric, peso: 800, tam: 46 }, W - 64), cor: TINTA, x: x0 + 32, y: -52, ancora: "start" });
        d.retangulo(x0 + 30, -18, W - 60, 52, 12, { fundo: "#FFFFFF", contorno: TINTA, wContorno: 4 });
        const lb = (W - 60 - 14) / n;
        for (let i = 0; i < cheios; i++) d.retangulo(x0 + 37 + i * lb + 3, -11, lb - 6, 38, 6, { fundo: t.acento, contorno: TINTA, wContorno: 3 });
        if (v("b")) d.texto(v("b"), { fonte: F.nunito, peso: 800, tam: 26, cor: TINTA, alfa: 0.7, x: x0 + 32, y: 66, ancora: "start" });
        d.texto(`${Math.round(parseFloat(v("c")) || 0)}%`, { fonte: F.bric, peso: 800, tam: 30, cor: TINTA, x: W / 2 - 32, y: 66, ancora: "end" });
      });
    },
  };
}

/** Duas teclas de atalho e o que elas resolvem: "Ctrl + Z na vida". */
export function teclas(k1: string, k2: string, legenda: string): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Tecla 1", k1, 8), campo("b", "Tecla 2", k2, 8, { opcional: true }), campo("c", "Legenda", legenda, folga(legenda, 18), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, "cor"), o: OpTexto = { fonte: F.sora, peso: 700, tam: 40 }, ks = [v("a"), v("b")].filter(Boolean);
      const ws = ks.map((s) => Math.max(104, d.medir(s, o) + 56)), vao = 62, total = ws.reduce((a, b) => a + b, 0) + vao * (ks.length - 1);
      let x = -total / 2;
      ks.forEach((s, i) => {
        const w = ws[i]!;
        // a tecla: base escura (a altura da tecla) e a face clara por cima
        solido(d, R(x, -86, w, 112, 20), TINTA);
        d.retangulo(x + 6, -80, w - 12, 90, 15, { fundo: "#FFFFFF" });
        d.texto(s, { ...o, cor: TINTA, x: x + w / 2, y: -34 });
        if (i < ks.length - 1) d.texto("+", { fonte: F.bric, peso: 800, tam: 60, cor: "#FFFFFF", borda: 6, corBorda: TINTA, x: x + w + vao / 2, y: -32 });
        x += w + vao;
      });
      if (!v("c")) return;
      const ol: OpTexto = { fonte: F.sora, peso: 700, tam: 32 }, wl = d.medir(v("c"), ol) + 56;
      girado(d, -3, () => {
        solido(d, R(-wl / 2, 50, wl, 66, 33), t.base);
        d.texto(v("c"), { ...ol, cor: t.sobre, y: 85 });
      });
    },
  };
}

/** Nome de arquivo: "projeto_final_final_AGORAVAI.pdf". */
export function arquivo(nome: string): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Nome do arquivo", nome, folga(nome, 30))],
    desenhar(d, v, p) {
      const t = tema(p, "branco"), c = d.ctx, o: OpTexto = caber(d, v("a"), { fonte: F.nunito, peso: 800, tam: 36 }, 470);
      const W = d.medir(v("a"), o) + 132, H = 108, x0 = -W / 2;
      girado(d, -3, () => {
        solido(d, R(x0, -H / 2, W, H, 26), t.base);
        const px = x0 + 30, folha = new Path2D(`M${px} -34h26l16 16v52h-42z`);
        c.save(); c.lineJoin = "round"; c.fillStyle = t.acento; c.fill(folha); c.lineWidth = 4; c.strokeStyle = TINTA; c.stroke(folha);
        c.fillStyle = "#FFFFFF"; const dobra = new Path2D(`M${px + 26} -34v16h16z`); c.fill(dobra); c.stroke(dobra); c.restore();
        d.texto(v("a"), { ...o, cor: TINTA, x: x0 + 94, y: 2, ancora: "start" });
      });
    },
  };
}

/** Objeto do ofício colado na frase: "Confia, sou engenheiro". */
export function icoFrase(ic: Icone, tom: Tom, l1: string, l2 = ""): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Linha 1", l1, folga(l1, 18)), campo("b", "Linha 2", l2, folga(l2, 18), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), o1: OpTexto = { fonte: F.sora, peso: 700, tam: 34 }, o2: OpTexto = { fonte: F.bric, peso: 800, tam: 56 };
      const tem = !!v("b"), w = Math.max(d.medir(v("a"), tem ? o1 : o2), tem ? d.medir(ALTA(v("b")), o2) : 0), esq = 150, W = esq + w + 46, H = tem ? 148 : 112, x0 = -W / 2;
      girado(d, -3, () => {
        solido(d, R(x0, -H / 2, W, H, 30), t.base);
        if (tem) {
          d.texto(v("a"), { ...o1, cor: t.sobre, x: x0 + esq, y: -34, ancora: "start" });
          d.texto(ALTA(v("b")), { ...o2, cor: t.realce, x: x0 + esq, y: 22, ancora: "start" });
        } else d.texto(v("a"), { ...o2, cor: t.sobre, x: x0 + esq, y: 3, ancora: "start" });
      });
      desenharIcone(d, ic, x0 + 52, -10, 160, p, { recorte: true });
    },
  };
}

/* ══════════ PLACA: aviso, selo, faixa, carimbo ══════════ */

/** Placa de aviso: tarja preta em cima e o recado na cor forte. */
export function placa(cabeca: string, l1: string, l2 = ""): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Tarja", cabeca, folga(cabeca, 14), { alta: true }), campo("b", "Linha 1", l1, folga(l1, 16), { alta: true }), campo("c", "Linha 2", l2, folga(l2, 16), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, "cor"), oc: OpTexto = { fonte: F.sora, peso: 700, tam: 30, espaco: 7 }, ob: OpTexto = { fonte: F.bric, peso: 800, tam: 56 };
      const ls = [v("b"), v("c")].filter(Boolean), W = Math.max(300, d.medir(v("a"), oc) + 110, ...ls.map((s) => d.medir(s, ob) + 70)), hc = 66, hb = ls.length * 62 + 38, H = hc + hb, x0 = -W / 2, y0 = -H / 2;
      girado(d, -3, () => {
        solido(d, R(x0, y0, W, H, 22), TINTA);
        d.retangulo(x0 + 8, y0 + hc, W - 16, hb - 8, 15, { fundo: t.acento });
        d.texto(v("a"), { ...oc, cor: t.acento, y: y0 + hc / 2 + 4 });
        ls.forEach((s, i) => d.texto(s, { ...ob, cor: t.sobreAcento, y: y0 + hc + 46 + i * 62 }));
      });
    },
  };
}

/** Triângulo de atenção com o recado na plaquinha de baixo. */
export function triangulo(l1: string, l2 = ""): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Linha 1", l1, folga(l1, 16), { alta: true }), campo("b", "Linha 2", l2, folga(l2, 16), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, "cor"), c = d.ctx, o: OpTexto = { fonte: F.sora, peso: 700, tam: 32, espaco: 2 }, ls = [v("a"), v("b")].filter(Boolean);
      solido(d, "M0 -176L158 84H-158z", TINTA, 14);
      c.save(); c.lineJoin = "round"; c.lineWidth = 20; c.strokeStyle = TINTA; c.stroke(new Path2D("M0 -176L158 84H-158z")); c.restore();
      c.save(); c.lineJoin = "round"; c.fillStyle = t.acento; c.strokeStyle = t.acento; c.lineWidth = 8; const dentro = new Path2D("M0 -134L122 64H-122z"); c.fill(dentro); c.stroke(dentro); c.restore();
      d.retangulo(-13, -78, 26, 88, 10, { fundo: TINTA }); d.bola(0, 38, 15, TINTA);
      const W = Math.max(...ls.map((s) => d.medir(s, o)), 180) + 64, H = ls.length * 44 + 32;
      girado(d, -3, () => {
        solido(d, R(-W / 2, 78, W, H, 18), TINTA);
        ls.forEach((s, i) => d.texto(s, { ...o, cor: i ? "#FFFFFF" : t.acento, y: 78 + 38 + i * 44 }));
      });
    },
  };
}

/** Fita zebrada de isolamento com o recado no meio. */
export function listrada(texto: string): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Texto", texto, folga(texto, 18), { alta: true })],
    desenhar(d, v, p) {
      const t = tema(p, "cor"), c = d.ctx, o: OpTexto = { fonte: F.bric, peso: 800, tam: 46, espaco: 2 }, wt = d.medir(v("a"), o), H = 92, W = wt + 250;
      girado(d, -4, () => {
        solido(d, R(-W / 2, -H / 2, W, H, 8), t.acento);
        c.save(); c.beginPath(); c.rect(-W / 2, -H / 2, W, H); c.clip(); c.fillStyle = TINTA;
        for (const lado of [-1, 1]) for (let i = 0; i < 3; i++) {
          const x = lado * (wt / 2 + 44 + i * 38);
          c.fill(new Path2D(`M${x + 18} ${-H / 2}h19l-36 ${H}h-19z`));
        }
        c.restore();
        d.texto(v("a"), { ...o, cor: t.sobreAcento, y: 3 });
      });
    },
  };
}

/** Selo redondo de borda dentada: texto em volta e o objeto no meio. */
export function selo(ic: Icone, cima: string, baixo: string, tom: Tom = "preto"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Em cima", cima, folga(cima, 22), { alta: true }), campo("b", "Embaixo", baixo, folga(baixo, 22), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx;
      solido(d, estrela(0, 0, 188, 174, 30), t.base);
      c.save(); c.lineWidth = 3; c.strokeStyle = t.sobre; c.globalAlpha = 0.5; c.stroke(new Path2D(E(0, 0, 158))); c.restore();
      arco(d, v("a"), 124, true, { fonte: F.sora, peso: 700, tam: 29, espaco: 5, cor: t.sobre });
      if (v("b")) arco(d, v("b"), 124, false, { fonte: F.sora, peso: 700, tam: 25, espaco: 4, cor: t.realce });
      d.bola(-124, 0, 6, t.chip); d.bola(124, 0, 6, t.chip);
      d.bola(0, 0, 82, "#FFFFFF");
      desenharIcone(d, ic, 0, 0, 116, p);
    },
  };
}

/** Faixa com as pontas dobradas. */
export function faixa(texto: string, tom: Tom = "cor"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Texto", texto, folga(texto, 20), { alta: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), o: OpTexto = { fonte: F.bric, peso: 800, tam: 48, espaco: 2 };
      const W = d.medir(v("a"), o) + 84, h = 88, x0 = -W / 2, x1 = W / 2;
      girado(d, -3, () => {
        solido(d, `M${x0 + 22} -26H${x0 - 52}L${x0 - 28} 20L${x0 - 52} 66H${x0 + 22}z`, t.escuro);
        solido(d, `M${x1 - 22} -26H${x1 + 52}L${x1 + 28} 20L${x1 + 52} 66H${x1 - 22}z`, t.escuro);
        solido(d, R(x0, -h / 2, W, h, 6), t.base);
        solido(d, `M${x0} ${h / 2}L${x0 + 22} 66V${h / 2}z`, t.dobra, 0);
        solido(d, `M${x1} ${h / 2}L${x1 - 22} 66V${h / 2}z`, t.dobra, 0);
        d.texto(v("a"), { ...o, cor: t.sobre, y: 3 });
      });
    },
  };
}

/** Carimbo inclinado: "VENDIDO", "TREINO PAGO". */
export function carimbo(texto: string, sub = "", tom: Tom = "branco"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Texto", texto, folga(texto, 16), { alta: true }), campo("b", "Embaixo", sub, folga(sub, 22), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx, o: OpTexto = { fonte: F.fraunces, peso: 800, tam: 62, espaco: 3 }, ob: OpTexto = { fonte: F.sora, peso: 700, tam: 22, espaco: 4 };
      const temSub = !!v("b"), w = Math.max(d.medir(v("a"), o), temSub ? d.medir(v("b"), ob) : 0), W = w + 92, H = temSub ? 158 : 124;
      girado(d, -7, () => {
        solido(d, R(-W / 2, -H / 2, W, H, 18), t.base);
        c.save(); c.lineWidth = 5; c.strokeStyle = tom === "branco" || tom === "creme" ? t.chip : t.sobre; c.stroke(new Path2D(R(-W / 2 + 13, -H / 2 + 13, W - 26, H - 26, 9))); c.restore();
        d.texto(v("a"), { ...o, cor: t.sobre, y: temSub ? -14 : 4 });
        if (temSub) d.texto(v("b"), { ...ob, cor: t.sobre, alfa: 0.8, y: 40 });
      });
    },
  };
}

/** Escudo: orgulho da turma, com a faixa atravessada. */
export function escudo(cima: string, grande: string, baixo: string): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Em cima", cima, folga(cima, 14), { alta: true }), campo("b", "Palavra", grande, folga(grande, 10), { alta: true }), campo("c", "Na faixa", baixo, folga(baixo, 16), { alta: true })],
    desenhar(d, v, p) {
      const t = tema(p, "preto"), c = d.ctx, forma = "M0 -178L146 -138V4C146 98 62 150 0 180C-62 150 -146 98 -146 4V-138z";
      solido(d, forma, TINTA, 9);
      c.save(); c.scale(0.87, 0.87); c.lineWidth = 4; c.strokeStyle = t.acento; c.lineJoin = "round"; c.stroke(new Path2D(forma)); c.restore();
      d.texto(v("a"), { ...caber(d, v("a"), { fonte: F.sora, peso: 700, tam: 22, espaco: 5 }, 210), cor: t.acento, y: -100 });
      d.texto(v("b"), { ...caber(d, v("b"), { fonte: F.bric, peso: 800, tam: 76 }, 226), cor: "#FFFFFF", y: -40 });
      const ob: OpTexto = caber(d, v("c"), { fonte: F.sora, peso: 700, tam: 28, espaco: 2 }, 300);
      girado(d, -4, () => {
        solido(d, R(-172, 12, 344, 62, 8), t.acento, 6);
        d.texto(v("c"), { ...ob, cor: t.sobreAcento, y: 45 });
      });
      c.save(); c.fillStyle = t.acento; c.fill(new Path2D(estrela(0, 122, 24, 10))); c.restore();
    },
  };
}

/* ══════════ UTILITÁRIO: o que o story precisa ══════════ */

/** Pílula com ícone e uma chamada: "Agende sua consulta". No máximo duas por nicho. */
export function pilula(ic: Icone | null, texto: string, tom: Tom = "preto"): Desenhavel {
  return {
    fam: "util", pilula: true,
    campos: [campo("a", "Texto", texto, folga(texto, 22))],
    desenhar(d, v, p) {
      const t = tema(p, tom), o: OpTexto = { fonte: F.sora, peso: 700, tam: 42 };
      const w = d.medir(v("a"), o), H = 100, esq = ic ? 104 : 40, W = esq + w + 42, x0 = -W / 2;
      solido(d, R(x0, -H / 2, W, H, H / 2), t.base);
      if (ic) selinho(d, ic, x0 + 52, 0, 38, p);
      d.texto(v("a"), { ...o, cor: t.sobre, x: x0 + esq, y: 2, ancora: "start" });
    },
  };
}

/** Cartãozinho de informação: rótulo pequeno em cima, a informação embaixo (identificação, horário, endereço). */
export function aviso(ic: Icone, rotulo: string, texto: string, tom: Tom = "branco"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Em cima", rotulo, folga(rotulo, 20), { alta: true }), campo("b", "Embaixo", texto, folga(texto, 26))],
    desenhar(d, v, p) {
      const t = tema(p, tom);
      const oa: OpTexto = { fonte: F.sora, peso: 700, tam: 22, espaco: 3 }, ob: OpTexto = { fonte: F.sora, peso: 700, tam: 40 };
      const w = Math.max(d.medir(v("a"), oa), d.medir(v("b"), ob)), H = 132, W = 128 + w + 44, x0 = -W / 2;
      solido(d, R(x0, -H / 2, W, H, 34), t.base);
      selinho(d, ic, x0 + 66, 0, 46, p);
      if (tom === "branco" || tom === "creme") d.bola(x0 + 66, 0, 46, "rgba(0,0,0,0)", 4, TINTA);
      d.texto(v("a"), { ...oa, cor: t.sobre, alfa: 0.72, x: x0 + 128, y: -26, ancora: "start" });
      d.texto(v("b"), { ...ob, cor: t.sobre, x: x0 + 128, y: 20, ancora: "start" });
    },
  };
}

/** Etiqueta de preço, com furo: "Prato do dia / R$ 29,90". */
export function etiqueta(titulo: string, valor: string, tom: Tom = "cor"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Em cima", titulo, folga(titulo, 18), { alta: true }), campo("b", "Valor", valor, folga(valor, 14))],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx;
      const oa: OpTexto = { fonte: F.sora, peso: 700, tam: 24, espaco: 3 }, ob: OpTexto = { fonte: F.bric, peso: 800, tam: 70 };
      const w = Math.max(d.medir(v("a"), oa), d.medir(v("b"), ob)), H = 160, corpo = w + 76, W = corpo + 70, x0 = -W / 2, r = 22;
      girado(d, -6, () => {
        const bico = x0 + 70, x1 = x0 + W;
        solido(d, `M${x0} 0L${bico} ${-H / 2}H${x1 - r}a${r} ${r} 0 0 1 ${r} ${r}V${H / 2 - r}a${r} ${r} 0 0 1 -${r} ${r}H${bico}z`, t.base);
        // furo de verdade: a foto aparece atrás
        c.save(); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.arc(x0 + 46, 0, 12, 0, Math.PI * 2); c.fill(); c.restore();
        c.save(); c.lineWidth = 4; c.strokeStyle = "#FFFFFF"; c.beginPath(); c.arc(x0 + 46, 0, 13, 0, Math.PI * 2); c.stroke(); c.restore();
        const cx = bico + corpo / 2 - 8;
        d.texto(v("a"), { ...oa, cor: t.sobre, alfa: 0.8, x: cx, y: -40 });
        d.texto(v("b"), { ...ob, cor: t.sobre, x: cx, y: 22 });
      });
    },
  };
}

/** Duas metades: "MITO ou VERDADE", "ANTES e DEPOIS". */
export function duplo(a: string, b: string, meio: "ou" | "seta" = "ou"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Esquerda", a, folga(a, 12), { alta: true }), campo("b", "Direita", b, folga(b, 12), { alta: true })],
    desenhar(d, v, p) {
      const t = tema(p, "preto"), o: OpTexto = { fonte: F.sora, peso: 700, tam: 40, espaco: 2 }, H = 100, r = H / 2;
      const wa = d.medir(v("a"), o) + 92, wb = d.medir(v("b"), o) + 92;
      solido(d, `M${-wa + r} ${-r}H0V${r}H${-wa + r}a${r} ${r} 0 0 1 0 ${-H}z`, t.base);
      solido(d, `M0 ${-r}H${wb - r}a${r} ${r} 0 0 1 0 ${H}H0z`, t.acento);
      d.texto(v("a"), { ...o, cor: t.sobre, x: -wa / 2 - 10, y: 2 });
      d.texto(v("b"), { ...o, cor: t.sobreAcento, x: wb / 2 + 10, y: 2 });
      d.bola(0, 0, 32, "#FFFFFF", 4, TINTA);
      if (meio === "ou") d.texto("ou", { fonte: F.sora, peso: 700, tam: 26, cor: TINTA, y: 0 });
      else d.traco("M-13 0H12M3 -10L13 0L3 10", TINTA, 5);
    },
  };
}

/** Rótulo com seta desenhada à mão: "Toca aqui". */
export function seta(texto: string, direcao: "baixo" | "cima" | "direita" = "baixo", tom: Tom = "preto"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Texto", texto, folga(texto, 18))],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx, o: OpTexto = { fonte: F.sora, peso: 700, tam: 38 };
      const W = d.medir(v("a"), o) + 72, H = 88;
      // corpo e ponta: primeiro a borda branca dos dois, depois a cor, pra emenda não aparecer
      const curva = direcao === "direita" ? [`M${W / 2 + 16} 8C${W / 2 + 60} -44 ${W / 2 + 120} -36 ${W / 2 + 150} 6`, `M${W / 2 + 118} 2L${W / 2 + 152} 10L${W / 2 + 158} -26`]
        : direcao === "cima" ? ["M30 -52C76 -92 70 -150 14 -176", "M44 -190L8 -180L22 -146"]
        : ["M30 52C76 92 70 150 14 176", "M44 190L8 180L22 146"];
      c.save(); c.lineCap = "round"; c.lineJoin = "round";
      const k = escala(c);
      c.shadowColor = "rgba(0,0,0,.2)"; c.shadowBlur = 12 * k; c.shadowOffsetY = 4 * k;
      c.strokeStyle = "#FFFFFF"; c.lineWidth = 28;
      for (const s of curva) c.stroke(new Path2D(s));
      c.shadowColor = "transparent";
      c.strokeStyle = tom === "cor" ? TINTA : t.acento; c.lineWidth = 13;
      for (const s of curva) c.stroke(new Path2D(s));
      c.restore();
      solido(d, R(-W / 2, -H / 2, W, H, H / 2), t.base);
      d.texto(v("a"), { ...o, cor: t.sobre, y: 2 });
    },
  };
}

/** Cartão de dica: etiqueta em cima, frase embaixo, objeto no canto. */
export function cartao(ic: Icone, rotulo: string, titulo: string, tom: Tom = "branco"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Etiqueta", rotulo, folga(rotulo, 20), { alta: true }), campo("b", "Frase", titulo, Math.max(54, titulo.length + 10))],
    desenhar(d, v, p) {
      const t = tema(p, tom), W = 470, o: OpTexto = { fonte: F.sora, peso: 700, tam: 38 };
      const linhas = quebrarLinhas(v("b"), 19).slice(0, 3), H = 108 + linhas.length * 50, x0 = -W / 2, y0 = -H / 2;
      solido(d, R(x0, y0, W, H, 34), t.base);
      const oe: OpTexto = { fonte: F.sora, peso: 700, tam: 22, espaco: 3 };
      const we = Math.min(d.medir(v("a"), oe), W - 190) + 40;
      d.retangulo(x0 + 30, y0 + 28, we, 44, 22, { fundo: t.chip });
      d.texto(v("a"), { ...caber(d, v("a"), oe, W - 190), cor: t.sobreChip, x: x0 + 50, y: y0 + 51, ancora: "start" });
      linhas.forEach((s, i) => d.texto(s, { ...caber(d, s, o, W - 64), cor: t.sobre, x: x0 + 32, y: y0 + 112 + i * 50, ancora: "start" }));
      desenharIcone(d, ic, W / 2 - 34, y0 + 12, 116, p, { recorte: true });
    },
  };
}

/** Lista com três itens marcados. */
export function checklist(cabeca: string, i1: string, i2: string, i3: string, tom: Tom = "branco"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Título", cabeca, folga(cabeca, 22), { alta: true }), campo("b", "Item 1", i1, folga(i1, 24)), campo("c", "Item 2", i2, folga(i2, 24), { opcional: true }), campo("e", "Item 3", i3, folga(i3, 24), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), W = 450, itens = [v("b"), v("c"), v("e")].filter(Boolean), H = 96 + itens.length * 62 + 18, x0 = -W / 2, y0 = -H / 2;
      const claro = tom === "branco" || tom === "creme";
      solido(d, R(x0, y0, W, H, 32), t.base);
      d.retangulo(x0 + 24, y0 + 24, W - 48, 52, 26, { fundo: claro ? TINTA : t.chip });
      d.texto(v("a"), { ...caber(d, v("a"), { fonte: F.sora, peso: 700, tam: 24, espaco: 3 }, W - 100), cor: claro ? "#FFFFFF" : t.sobreChip, y: y0 + 51 });
      itens.forEach((s, i) => {
        const y = y0 + 122 + i * 62;
        d.bola(x0 + 54, y, 20, t.chip);
        d.traco(`M${x0 + 44} ${y + 1}l7 7l13 -15`, t.sobreChip, 5);
        d.texto(s, { ...caber(d, s, { fonte: F.nunito, peso: 800, tam: 34 }, W - 130), cor: t.sobre, x: x0 + 90, y: y + 1, ancora: "start" });
      });
    },
  };
}

/** Caixa de pergunta, pra chamar a resposta do público. */
export function pergunta(cabeca: string, dica = "Escreva aqui", tom: Tom = "cor"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Pergunta", cabeca, folga(cabeca, 26)), campo("b", "Dica", dica, folga(dica, 22))],
    desenhar(d, v, p) {
      const t = tema(p, tom), W = 490, H = 214;
      solido(d, R(-W / 2, -H / 2, W, H, 34), t.base);
      d.texto(v("a"), { ...caber(d, v("a"), { fonte: F.sora, peso: 700, tam: 36 }, W - 70), cor: t.sobre, y: -52 });
      d.retangulo(-W / 2 + 30, 0, W - 60, 78, 22, { fundo: "#FFFFFF" });
      d.texto(v("b"), { ...caber(d, v("b"), { fonte: F.nunito, peso: 700, tam: 30 }, W - 110), cor: TINTA, alfa: 0.5, y: 40 });
    },
  };
}

/** Cinco estrelas e uma frase: "Quem provou, aprovou". */
export function estrelas(texto: string, tom: Tom = "preto"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Frase", texto, folga(texto, 24))],
    desenhar(d, v, p) {
      const t = tema(p, tom), o: OpTexto = { fonte: F.sora, peso: 700, tam: 36 }, W = Math.max(d.medir(v("a"), o) + 68, 330), H = 80;
      solido(d, R(-W / 2, -6, W, H, H / 2), t.base);
      for (let i = 0; i < 5; i++) solido(d, estrela((i - 2) * 62, -52, 32, 14), "#FFC83D", 6);
      d.texto(v("a"), { ...o, cor: t.sobre, y: -6 + H / 2 + 2 });
    },
  };
}

/* ══════════ Formatos que vieram das referências de academia e de patch bordado ══════════ */

/** Bateria no fim: "falta proteína", "falta café". */
export function bateria(titulo: string, legenda: string): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Em cima", titulo, folga(titulo, 14), { alta: true }), campo("b", "O que falta", legenda, folga(legenda, 16))],
    desenhar(d, v, p) {
      const t = tema(p, "branco"), W = 300, H = 132;
      girado(d, -4, () => {
        solido(d, R(W / 2 - 4, -26, 26, 52, 8), TINTA);
        solido(d, R(-W / 2, -H / 2, W, H, 26), t.base);
        d.retangulo(-W / 2 + 16, -H / 2 + 16, 52, H - 32, 12, { fundo: t.acento, contorno: TINTA, wContorno: 4 });
        d.texto(v("a"), { ...caber(d, v("a"), { fonte: F.sora, peso: 700, tam: 24, espaco: 4 }, W - 110), cor: TINTA, alfa: 0.7, x: -W / 2 + 86, y: -24, ancora: "start" });
        d.texto("1%", { fonte: F.bric, peso: 800, tam: 62, cor: TINTA, x: -W / 2 + 86, y: 24, ancora: "start" });
        const o: OpTexto = { fonte: F.sora, peso: 700, tam: 34 }, w = d.medir(v("b"), o) + 56;
        solido(d, R(-w / 2, H / 2 + 6, w, 68, 34), TINTA);
        d.texto(v("b"), { ...o, cor: "#FFFFFF", y: H / 2 + 41 });
      });
    },
  };
}

/** A palavra soletrada em quadradinhos, um por letra. */
export function quadrinhos(palavra: string, legenda = ""): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Palavra", palavra, 7, { alta: true }), campo("b", "Legenda", legenda, folga(legenda, 18), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, "cor"), letras = [...v("a")].filter((l) => l.trim()).slice(0, 7), L = 92, vao = 10, total = letras.length * L + (letras.length - 1) * vao;
      letras.forEach((l, i) => {
        const x = -total / 2 + i * (L + vao), claro = i % 2 === 1;
        d.ctx.save(); d.ctx.translate(x + L / 2, -10); d.ctx.rotate(((i % 2 ? 3 : -3) * Math.PI) / 180);
        solido(d, R(-L / 2, -L / 2, L, L, 14), claro ? TINTA : t.acento);
        d.texto(String(i + 1), { fonte: F.sora, peso: 700, tam: 15, cor: claro ? t.acento : t.sobreAcento, x: -L / 2 + 14, y: -L / 2 + 16 });
        d.texto(l, { fonte: F.bric, peso: 800, tam: 62, cor: claro ? "#FFFFFF" : t.sobreAcento, y: 8 });
        d.ctx.restore();
      });
      if (!v("b")) return;
      const o: OpTexto = { fonte: F.sora, peso: 700, tam: 28 }, w = d.medir(v("b"), o) + 48;
      solido(d, R(-w / 2, 56, w, 58, 29), "#FFFFFF");
      d.texto(v("b"), { ...o, cor: TINTA, y: 86 });
    },
  };
}

/** Pesponto de bordado por dentro da borda. */
function pesponto(d: Desenho, caminho: string, cor: string) {
  const c = d.ctx;
  c.save(); c.lineWidth = 3.5; c.strokeStyle = cor; c.lineCap = "round"; c.setLineDash([11, 8]); c.stroke(new Path2D(caminho)); c.restore();
}
/** Hachura fina que sugere o fio do bordado, só dentro da forma. */
function fio(d: Desenho, caminho: string, raio: number) {
  const c = d.ctx;
  c.save(); c.clip(new Path2D(caminho)); c.globalAlpha = 0.1; c.strokeStyle = "#000000"; c.lineWidth = 2;
  for (let x = -raio * 2; x < raio * 2; x += 7) { c.beginPath(); c.moveTo(x, -raio); c.lineTo(x + raio * 0.6, raio); c.stroke(); }
  c.restore();
}

/** Patch bordado redondo: desenho no meio, texto em arco e pesponto na borda. */
export function patch(ic: Icone, cima: string, baixo = "", tom: Tom = "cor"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Em cima", cima, folga(cima, 20), { alta: true }), campo("b", "Embaixo", baixo, folga(baixo, 20), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), fora = E(0, 0, 178);
      solido(d, fora, t.escuro);
      d.bola(0, 0, 164, t.base);
      fio(d, E(0, 0, 164), 164);
      pesponto(d, E(0, 0, 150), t.sobre);
      arco(d, v("a"), 118, true, { fonte: F.sora, peso: 700, tam: 28, espaco: 4, cor: t.sobre });
      if (v("b")) arco(d, v("b"), 120, false, { fonte: F.sora, peso: 700, tam: 24, espaco: 4, cor: t.sobre });
      desenharIcone(d, ic, 0, 2, 136, p, { recorte: true });
    },
  };
}

/** Patch em coração com lettering. */
export function patchCoracao(l1: string, l2 = "", tom: Tom = "cor"): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Linha 1", l1, folga(l1, 10)), campo("b", "Linha 2", l2, folga(l2, 10), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), forma = "M0 168C-150 62 -190 -18 -190 -78a95 95 0 0 1 190 -42a95 95 0 0 1 190 42c0 60 -40 140 -190 246z";
      solido(d, forma, t.escuro);
      const c = d.ctx;
      c.save(); c.scale(0.91, 0.91); c.translate(0, -4); c.fillStyle = t.base; c.fill(new Path2D(forma)); c.restore();
      fio(d, forma, 190);
      c.save(); c.scale(0.8, 0.8); c.translate(0, -10); pesponto(d, forma, t.sobre); c.restore();
      const o: OpTexto = { fonte: F.vibes, peso: 400, tam: 96 };
      if (v("b")) { d.texto(v("a"), { ...caber(d, v("a"), o, 250), cor: t.sobre, y: -62 }); d.texto(v("b"), { ...caber(d, v("b"), o, 220), cor: t.sobre, y: 16 }); }
      else d.texto(v("a"), { ...caber(d, v("a"), o, 250), cor: t.sobre, y: -28 });
    },
  };
}

/** Etiqueta bordada de uma palavra: "sorte", "bora", "sextou". */
export function tag(texto: string, tom: Tom = "cor"): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Palavra", texto, folga(texto, 12), { alta: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), o: OpTexto = { fonte: F.bric, peso: 800, tam: 64, espaco: 3 }, W = d.medir(v("a"), o) + 96, H = 118;
      girado(d, -5, () => {
        solido(d, R(-W / 2, -H / 2, W, H, 22), t.base);
        fio(d, R(-W / 2, -H / 2, W, H, 22), W / 2);
        pesponto(d, R(-W / 2 + 12, -H / 2 + 12, W - 24, H - 24, 13), t.sobre);
        d.texto(v("a"), { ...o, cor: t.sobre, y: 4 });
      });
    },
  };
}

/* ══════════ Cartaz popular e papelaria (referências "feito no Brasil" e "alfinetes") ══════════ */

/** Cartaz de oferta de mercado: amarelo, faixa vermelha e letra de pincel. As cores são do
    cartaz mesmo (não trocam com a paleta): é o que faz ele ser reconhecido. */
export function cartaz(cima: string, grande: string, baixo: string): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Faixa de cima", cima, folga(cima, 14), { alta: true }), campo("b", "Letreiro", grande, folga(grande, 12), { alta: true }), campo("c", "Embaixo", baixo, folga(baixo, 20), { opcional: true })],
    desenhar(d, v, p) {
      void p;
      const AM = "#FFD21F", VM = "#E5352B", W = 400, H = v("c") ? 300 : 250, x0 = -W / 2, y0 = -H / 2;
      girado(d, -3, () => {
        solido(d, R(x0, y0, W, H, 10), AM);
        d.retangulo(x0, y0, W, 72, 10, { fundo: VM });
        d.retangulo(x0, y0 + 40, W, 32, 0, { fundo: VM });
        d.texto(v("a"), { ...caber(d, v("a"), { fonte: F.bric, peso: 800, tam: 44, espaco: 2 }, W - 50), cor: "#FFFFFF", y: y0 + 38 });
        d.texto(v("b"), { ...caber(d, v("b"), { fonte: F.bric, peso: 800, tam: 128 }, W - 44), cor: VM, y: y0 + 152 });
        if (v("c")) d.texto(v("c"), { ...caber(d, v("c"), { fonte: F.sora, peso: 700, tam: 28 }, W - 50), cor: TINTA, y: y0 + 254 });
      });
    },
  };
}

/** Placa azul de rua com uma frase. */
export function placaRua(l1: string, l2 = ""): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Em cima", l1, folga(l1, 14), { alta: true }), campo("b", "Frase", l2, folga(l2, 18), { alta: true })],
    desenhar(d, v, p) {
      void p;
      const AZ = "#1F4FBF", ob: OpTexto = { fonte: F.sora, peso: 700, tam: 46 }, W = Math.max(d.medir(v("b"), ob), 240) + 80, H = 150;
      girado(d, -3, () => {
        solido(d, R(-W / 2, -H / 2, W, H, 14), AZ);
        d.retangulo(-W / 2 + 9, -H / 2 + 9, W - 18, H - 18, 8, { contorno: "#FFFFFF", wContorno: 4 });
        d.texto(v("a"), { fonte: F.sora, peso: 700, tam: 22, espaco: 6, cor: "#FFFFFF", alfa: 0.9, y: -36 });
        d.texto(v("b"), { ...ob, cor: "#FFFFFF", y: 16 });
      });
    },
  };
}

/** Pedaço de fita adesiva pra "prender" a foto: lisa, xadrez, de bolinha ou crepe. Sem texto. */
export function fita(tipo: "lisa" | "xadrez" | "bolinha" | "crepe"): Desenhavel {
  return {
    fam: "objeto",
    campos: [],
    desenhar(d, _v, p) {
      const c = d.ctx, W = 330, H = 84, cor = tipo === "crepe" ? "#EBDDB8" : misturar(p.destaque, "#FFFFFF", tipo === "lisa" ? 0.25 : 0.55);
      // pontas rasgadas em zigue-zague
      let forma = `M${-W / 2} ${-H / 2}H${W / 2}`;
      for (let i = 0; i < 6; i++) forma += `l${i % 2 ? 9 : -9} ${H / 6}`;
      forma += `H${-W / 2}`;
      for (let i = 0; i < 6; i++) forma += `l${i % 2 ? -9 : 9} ${-H / 6}`;
      forma += "z";
      girado(d, -6, () => {
        const k = escala(c), f = new Path2D(forma);
        c.save(); c.shadowColor = "rgba(0,0,0,.22)"; c.shadowBlur = 10 * k; c.shadowOffsetY = 3 * k; c.globalAlpha = 0.94; c.fillStyle = cor; c.fill(f); c.restore();
        c.save(); c.clip(f);
        if (tipo === "xadrez") {
          c.fillStyle = p.destaque; c.globalAlpha = 0.55;
          for (let x = -W / 2; x < W / 2; x += 44) c.fillRect(x, -H / 2, 22, H);
          for (let y = -H / 2; y < H / 2; y += 44) c.fillRect(-W / 2, y, W, 22);
        } else if (tipo === "bolinha") {
          c.fillStyle = p.destaque;
          for (let x = -W / 2 + 20, i = 0; x < W / 2; x += 34, i++) for (let y = -H / 2 + (i % 2 ? 14 : 30); y < H / 2; y += 34) { c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill(); }
        } else if (tipo === "crepe") {
          c.strokeStyle = "rgba(0,0,0,.08)"; c.lineWidth = 2;
          for (let y = -H / 2 + 7; y < H / 2; y += 9) { c.beginPath(); c.moveTo(-W / 2, y); c.lineTo(W / 2, y + 2); c.stroke(); }
        }
        // brilho da fita
        c.globalAlpha = 0.28; c.fillStyle = "#FFFFFF"; c.fillRect(-W / 2, -H / 2 + 6, W, 12);
        c.restore();
      });
    },
  };
}

/** Bilhete de papel colado, com letra de mão. */
export function postit(l1: string, l2 = ""): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Linha 1", l1, folga(l1, 16)), campo("b", "Linha 2", l2, folga(l2, 16), { opcional: true })],
    desenhar(d, v, p) {
      const c = d.ctx, L = 300, cor = misturar(p.destaque, "#FFFFFF", 0.45), o: OpTexto = { fonte: F.allura, peso: 400, tam: 92 };
      girado(d, -4, () => {
        const k = escala(c), f = new Path2D(`M${-L / 2} ${-L / 2}H${L / 2}V${L / 2 - 46}L${L / 2 - 46} ${L / 2}H${-L / 2}z`);
        c.save(); c.shadowColor = "rgba(0,0,0,.25)"; c.shadowBlur = 16 * k; c.shadowOffsetY = 6 * k; c.fillStyle = cor; c.fill(f); c.restore();
        c.save(); c.fillStyle = misturar(cor, "#000000", 0.16); c.fill(new Path2D(`M${L / 2} ${L / 2 - 46}h-46v46z`)); c.restore();
        c.save(); c.globalAlpha = 0.85; c.fillStyle = "#EBDDB8"; c.translate(0, -L / 2); c.rotate(0.05); c.fillRect(-62, -18, 124, 36); c.restore();
        const ls = [v("a"), v("b")].filter(Boolean);
        ls.forEach((s, i) => d.texto(s, { ...caber(d, s, o, L - 50), cor: TINTA, y: (i - (ls.length - 1) / 2) * 70 + 6 }));
      });
    },
  };
}
