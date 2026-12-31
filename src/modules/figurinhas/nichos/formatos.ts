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

   Walter, 31/12/2026 (segunda leva): os OBJETOS viraram figurinhas pintadas (pintadas.ts) e
   as peças de TEXTO daqui foram redesenhadas pra não destoar delas ("ta mt zoado esses...
   ta mt generico todos"). Saiu tudo que parecia botão de interface (pílula, cartão com
   bolinha de ícone, barra de carregamento, caixa de pergunta) e todo ícone chapado. O que
   ficou é coisa que existe impressa: cartaz, placa, plaquinha de porta, etiqueta de preço
   com barbante, carimbo de tinta, selo serrilhado, rótulo redondo, ingresso picotado, fita
   adesiva, folha de caderno, bilhete, fita de rotuladora. Todas com recorte branco, sombra
   curta, grão de papel e, no carimbo, falha de tinta.

   Por que canvas e não um arquivo SVG por figurinha: o iPhone não carrega a
   fonte de dentro de um SVG quando ele vira PNG (ver nucleo/desenho.ts). Os
   desenhos continuam vetoriais: os caminhos são `d` de SVG lidos pelo Path2D. */
import { quebrarLinhas, type Desenho, type OpTexto } from "../nucleo/desenho";
import { F } from "../nucleo/fontes";
import type { Campo, Ler, Paleta } from "../nucleo/tipos";
import { E, R, TINTA, estrela, misturar } from "./icones";

/* "lettering" (Walter, 31/12/2026): texto solto por cima da foto, sem placa e sem borda. Os desenhos ficam em lettering.ts. */
export type FamiliaNicho = "objeto" | "humor" | "placa" | "util" | "lettering";

export interface Desenhavel {
  fam: FamiliaNicho;
  /** pílula simples: a curadoria deixa no máximo duas por nicho (teste garante) */
  pilula?: boolean;
  campos: Campo[];
  desenhar: (d: Desenho, ler: Ler, p: Paleta) => void;
  /** paleta sugerida (senão vale a do segmento) */
  paleta?: string;
  /** figurinhas pintadas que o desenho usa (lettering com objeto): quem baixa o segmento baixa elas antes */
  imagens?: string[];
}

/** Uma figurinha do catálogo: o desenho mais o nome e as palavras da busca. */
export interface FigNicho extends Desenhavel {
  id: string; nome: string; palavras: string; grupo?: string;
  /** tags de busca escritas à mão (ocasião, tema), somadas às automáticas pelo gerador do catálogo */
  tags?: string[];
}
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

/** Superfície do adesivo: preta, na cor forte, branca ou creme. Variar o tom dá ritmo à cartela. */
export type Tom = "preto" | "cor" | "branco" | "creme";
const CREME = "#F6F0E1";
const PAPEL = "#FDFBF4";
const BARBANTE = "#B08D5E";

/** As cores de trabalho. Só a cor forte vem da paleta; o resto é preto e branco. */
function tema(p: Paleta, tom: Tom = "branco") {
  const acento = p.destaque, sobreAcento = sobreCor(acento);
  const base = tom === "preto" ? TINTA : tom === "cor" ? acento : tom === "creme" ? CREME : "#FFFFFF";
  const sobre = tom === "preto" ? "#FFFFFF" : tom === "cor" ? sobreAcento : TINTA;
  return {
    base, sobre, acento, sobreAcento,
    // etiqueta por cima da superfície: sempre contrasta com ela
    chip: tom === "cor" ? TINTA : acento,
    // palavra de destaque escrita direto na superfície
    realce: tom === "preto" ? acento : tom === "cor" ? sobreAcento : TINTA,
    escuro: misturar(base, tom === "preto" ? "#FFFFFF" : "#000000", 0.24),
    dobra: misturar(base, tom === "preto" ? "#FFFFFF" : "#000000", 0.5),
    // sombra da letra de letreiro (deslocada, como pintura de placa)
    sombraLetra: tom === "preto" ? misturar(acento, "#000000", 0.55) : misturar(base, "#000000", tom === "cor" ? 0.32 : 0.16),
  };
}
/** Tinta de carimbo e de caneta sobre papel claro: a cor forte, escurecida quando é clara demais pra ler. */
const tintaSobrePapel = (acento: string) => (lum(acento) > 0.4 ? misturar(acento, "#000000", 0.58) : acento);

const escala = (c: CanvasRenderingContext2D) => { const m = c.getTransform(); return Math.hypot(m.a, m.b); };

/** Caixa (x, y, largura, altura) onde a textura é espalhada. */
type Caixa = [number, number, number, number];

/** Sorteio estável: a mesma figurinha sai sempre com o mesmo grão e o mesmo corte. */
function sorteio(semente: number) {
  let s = (Math.round(semente) >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Grão de papel impresso: pontinhos claros e escuros, bem leves, só dentro da forma.
    Walter, 31/12/2026: é o que tira a cara de "ícone de app" e aproxima das pintadas. O teto de
    pontos segura o custo (a gaveta desenha uma dúzia de miniaturas de uma vez). */
function grao(d: Desenho, caminho: string, [x, y, w, h]: Caixa, forca = 1) {
  const c = d.ctx, r = sorteio(w * 7 + h * 13), n = Math.min(520, Math.round((w * h) / 380));
  c.save(); c.clip(new Path2D(caminho));
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.6 ? "#000000" : "#FFFFFF";
    c.globalAlpha = (0.05 + r() * 0.08) * forca;
    const t = 1.4 + r() * 2.4;
    c.fillRect(x + r() * w, y + r() * h, t, t);
  }
  c.restore();
}

/** Falha de carimbo: manchinhas na cor do papel por cima da tinta. */
function falha(d: Desenho, [x, y, w, h]: Caixa, corPapel: string, n = 70) {
  const c = d.ctx, r = sorteio(w * 3 + h * 11 + n);
  c.save(); c.fillStyle = corPapel;
  for (let i = 0; i < n; i++) {
    c.beginPath(); c.ellipse(x + r() * w, y + r() * h, 0.8 + r() * 2.6, 0.6 + r() * 1.4, r() * 3, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

/* CONTORNO BRANCO DE FORA, OPCIONAL (Walter, 31/12/2026: "acho que pode tirar todas que tem a borda branca").
   O padrão continua igual (com o contorno de adesivo), pra quem desenhar um formato direto não mudar nada.
   A aba Por nicho desenha por dentro de `semContornoDeFora` (ver catalogo.ts): a placa sai só com a
   sombra curta, sem o anel branco em volta. O desenho é síncrono (canvas), então a chave liga e desliga
   em volta de cada desenho sem vazar pra outro. */
let contornoDeFora = true;
export function semContornoDeFora<T>(fn: () => T): T {
  const antes = contornoDeFora;
  contornoDeFora = false;
  try { return fn(); } finally { contornoDeFora = antes; }
}

/** Forma cheia com borda branca de adesivo e sombra curta (adesivo colado, não botão flutuando).
    Com `caixa`, ganha o grão de papel. */
function solido(d: Desenho, caminho: string, cor: string, borda = 8, caixa?: Caixa) {
  const c = d.ctx, p = new Path2D(caminho);
  c.save();
  c.lineJoin = "round";
  if (borda && contornoDeFora) {
    const k = escala(c);
    c.shadowColor = "rgba(0,0,0,.3)"; c.shadowBlur = 7 * k; c.shadowOffsetY = 3 * k;
    c.lineWidth = borda * 2; c.strokeStyle = "#FFFFFF"; c.fillStyle = "#FFFFFF";
    c.stroke(p); c.fill(p);
    c.shadowColor = "transparent";
    c.stroke(p);
  } else if (borda) {
    // sem o anel: a forma segura a leitura só com a sombra curta por baixo
    const k = escala(c);
    c.shadowColor = "rgba(0,0,0,.34)"; c.shadowBlur = 8 * k; c.shadowOffsetY = 3 * k;
    c.fillStyle = cor; c.fill(p);
    c.shadowColor = "transparent";
  }
  c.fillStyle = cor; c.fill(p);
  // forma branca sumiria na própria borda branca: ganha um fio de tinta
  if (cor === "#FFFFFF" && borda) { c.lineWidth = 3; c.strokeStyle = TINTA; c.stroke(p); }
  c.restore();
  if (caixa) grao(d, caminho, caixa);
}

/** Só o contorno, por dentro da forma (borda dupla de etiqueta, de placa, de selo). */
function fio(d: Desenho, caminho: string, cor: string, w = 3, alfa = 1, tracejado?: number[]) {
  const c = d.ctx;
  c.save(); c.lineJoin = "round"; c.lineCap = "round"; c.lineWidth = w; c.strokeStyle = cor; c.globalAlpha = alfa;
  if (tracejado) c.setLineDash(tracejado);
  c.stroke(new Path2D(caminho)); c.restore();
}

/** Retângulo cortado à tesoura: lados levemente tortos, nunca a régua perfeita de um botão. */
function recorte(x: number, y: number, w: number, h: number, jit = 4): string {
  const r = sorteio(w * 5 + h * 9), pts: string[] = [];
  const lado = (x0: number, y0: number, x1: number, y1: number) => {
    const comp = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(comp / 96));
    for (let i = 0; i < n; i++) {
      const k = i / n, j = i ? (r() - 0.5) * 2 * jit : (r() - 0.5) * jit;
      pts.push(`${(x0 + (x1 - x0) * k + (-(y1 - y0) / comp) * j).toFixed(1)} ${(y0 + (y1 - y0) * k + ((x1 - x0) / comp) * j).toFixed(1)}`);
    }
  };
  lado(x, y, x + w, y); lado(x + w, y, x + w, y + h); lado(x + w, y + h, x, y + h); lado(x, y + h, x, y);
  return `M${pts.join("L")}z`;
}

/** Tira de fita adesiva: pontas rasgadas em zigue-zague. */
function tiraRasgada(x: number, y: number, w: number, h: number, dente = 8): string {
  let f = `M${x} ${y}H${x + w}`;
  for (let i = 0; i < 6; i++) f += `l${i % 2 ? dente : -dente} ${h / 6}`;
  f += `H${x}`;
  for (let i = 0; i < 6; i++) f += `l${i % 2 ? -dente : dente} ${-h / 6}`;
  return `${f}z`;
}

/** Ingresso: cantos redondos e uma mordida de picote em cada lado, na altura `yp`. */
function ingresso(x: number, y: number, w: number, h: number, xp: number, r = 14, m = 13): string {
  return `M${x + r} ${y}H${xp - m}a${m} ${m} 0 0 0 ${m * 2} 0H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 -${r} ${r}H${xp + m}a${m} ${m} 0 0 0 -${m * 2} 0H${x + r}a${r} ${r} 0 0 1 -${r} -${r}V${y + r}a${r} ${r} 0 0 1 ${r} -${r}z`;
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

/** Letra de letreiro: a mesma palavra deslocada por baixo, como sombra pintada à mão. */
function letreiro(d: Desenho, s: string, o: OpTexto, corSombra: string, desloca = 4) {
  d.texto(s, { ...o, cor: corSombra, x: (o.x ?? 0) + desloca, y: (o.y ?? 0) + desloca });
  d.texto(s, o);
}

/** Parafuso de placa. */
function parafuso(d: Desenho, x: number, y: number, r = 6) {
  d.bola(x, y, r, "#D9D5CE", 2, "rgba(0,0,0,.45)");
  d.traco(`M${x - r * 0.55} ${y + r * 0.35}L${x + r * 0.55} ${y - r * 0.35}`, "rgba(0,0,0,.55)", 1.6);
}

/** Pedaço de fita crepe segurando o papel. */
function crepe(d: Desenho, x: number, y: number, w = 120, h = 34, giro = 3) {
  const c = d.ctx;
  c.save(); c.translate(x, y); c.rotate((giro * Math.PI) / 180);
  const f = tiraRasgada(-w / 2, -h / 2, w, h, 4);
  c.globalAlpha = 0.9; c.fillStyle = "#EBDDB8"; c.fill(new Path2D(f));
  c.globalAlpha = 1; grao(d, f, [-w / 2, -h / 2, w, h], 1.2);
  c.restore();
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

/* ══════════ HUMOR: a frase que só quem é da área entende ══════════ */

/** Cartaz de lambe-lambe: linha miúda em serifa itálica e a palavra forte em letreiro, esticada
    até a largura do papel. O papel é cortado à tesoura. */
export function frase(tom: Tom, linhas: string[], forte = linhas.length - 1): Desenhavel {
  return {
    fam: "humor",
    campos: linhas.slice(0, 4).map((s, i) => campo(CHAVES[i]!, `Linha ${i + 1}`, s, folga(s, 16), i ? { opcional: true } : {})),
    desenhar(d, v, p) {
      const t = tema(p, tom), W = 400;
      const ls = linhas.slice(0, 4).map((_, i) => ({ s: v(CHAVES[i]!), f: i === forte })).filter((l) => l.s);
      const med = ls.map((l) => {
        const s = l.f ? ALTA(l.s) : l.s;
        const base: OpTexto = l.f ? { fonte: F.bric, peso: 800, tam: 100 } : { fonte: F.serif, peso: 400, italico: true, tam: 100 };
        const tam = Math.round(Math.min(l.f ? 128 : 62, Math.max(30, (100 * W) / Math.max(1, d.medir(s, base)))));
        const o: OpTexto = { ...base, tam };
        return { s, f: l.f, o, w: d.medir(s, o), h: tam * (l.f ? 0.9 : 1.0) + 10 };
      });
      const larg = Math.max(...med.map((m) => m.w), 160) + 84, H = med.reduce((a, m) => a + m.h, 0) + 56;
      girado(d, -3, () => {
        const cx: Caixa = [-larg / 2, -H / 2, larg, H];
        solido(d, recorte(...cx, 5), t.base, 8, cx);
        let y = -H / 2 + 30;
        for (const m of med) {
          if (m.f) letreiro(d, m.s, { ...m.o, cor: t.realce, y: y + m.h / 2 + 1 }, t.sombraLetra, Math.max(3, Math.round((m.o.tam ?? 80) * 0.045)));
          else d.texto(m.s, { ...m.o, cor: t.sobre, y: y + m.h / 2 + 1 });
          y += m.h;
        }
      });
    },
  };
}

/** Rótulo oval: linha pequena em caixa alta e a palavra em letra de mão. */
export function cursiva(tom: Tom, cima: string, palavra: string, baixo = ""): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Em cima", cima, folga(cima, 18), { alta: true }), campo("b", "Palavra", palavra, folga(palavra, 12)), campo("c", "Embaixo", baixo, folga(baixo, 18), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), og: OpTexto = { fonte: F.vibes, peso: 400, tam: 136 }, op: OpTexto = { fonte: F.sora, peso: 700, tam: 23, espaco: 5 };
      const tem = !!v("c"), w = Math.max(d.medir(v("b"), og) + 60, d.medir(v("a"), op) + 150, tem ? d.medir(v("c"), op) + 150 : 0, 300) + 70;
      const rx = w / 2, ry = tem ? 150 : 132;
      girado(d, -4, () => {
        solido(d, E(0, 0, rx, ry), t.base, 8, [-rx, -ry, rx * 2, ry * 2]);
        fio(d, E(0, 0, rx - 13, ry - 13), t.sobre, 2.5, 0.55);
        d.texto(v("a"), { ...op, cor: t.sobre, y: -ry + 52 });
        const wp = d.medir(v("b"), og), yb = tem ? 44 : 62;
        d.traco(`M${-wp / 2 + 10} ${yb}C${-wp / 6} ${yb - 12} ${wp / 6} ${yb + 12} ${wp / 2 - 10} ${yb - 4}`, tom === "cor" ? t.sobre : t.chip, 7, { alfa: tom === "cor" ? 0.5 : 1 });
        d.texto(v("b"), { ...og, cor: t.realce, y: tem ? -2 : 16 });
        if (tem) d.texto(v("c"), { ...op, cor: t.sobre, y: ry - 46 });
      });
    },
  };
}

/** Letra de mão sobre uma mancha de papel cortado à tesoura ("mas antes, café"). */
export function mancha(l1: string, l2 = "", tom: Tom = "cor"): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Linha 1", l1, folga(l1, 16)), campo("b", "Linha 2", l2, folga(l2, 16), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), o1: OpTexto = { fonte: F.serif, peso: 400, italico: true, tam: 58 }, o2: OpTexto = { fonte: F.bric, peso: 800, tam: 88 };
      const tem = !!v("b"), w = Math.max(d.medir(v("a"), tem ? o1 : o2), tem ? d.medir(v("b"), o2) : 0, 200), a = w / 2 + 64, h = tem ? 120 : 88;
      // mancha recortada à tesoura: lados tortos de propósito
      const forma = `M${-a + 20} ${-h + 10}C${-a / 2} ${-h - 14} ${a / 2} ${-h + 6} ${a - 14} ${-h + 22}C${a + 12} ${-h / 3} ${a + 4} ${h / 2} ${a - 26} ${h - 4}C${a / 3} ${h + 14} ${-a / 2} ${h - 2} ${-a + 8} ${h - 16}C${-a - 14} ${h / 3} ${-a - 6} ${-h / 2} ${-a + 20} ${-h + 10}z`;
      solido(d, forma, t.base, 8, [-a - 14, -h - 14, a * 2 + 28, h * 2 + 28]);
      if (tem) {
        d.texto(v("a"), { ...o1, cor: t.sobre, x: -w / 2, y: -46, ancora: "start" });
        letreiro(d, v("b"), { ...o2, cor: t.realce, y: 34 }, t.sombraLetra, 4);
      } else letreiro(d, v("a"), { ...o2, cor: t.sobre, y: 4 }, t.sombraLetra, 4);
    },
  };
}

/** Fita de rotuladora: tira plástica com a letra em relevo ("PROJETO_FINAL_AGORA_VAI"). */
export function rotulador(texto: string, tom: Tom = "preto"): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Texto", texto, folga(texto, 30), { alta: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx, o: OpTexto = caber(d, v("a"), { fonte: F.nunito, peso: 800, tam: 40, espaco: 5 }, 520);
      const W = d.medir(v("a"), o) + 70, H = 84, x0 = -W / 2;
      girado(d, -4, () => {
        const f = R(x0, -H / 2, W, H, 5);
        solido(d, f, t.base, 7, [x0, -H / 2, W, H]);
        // brilho do plástico e as duas canaletas da fita
        c.save(); c.clip(new Path2D(f)); c.fillStyle = "#FFFFFF"; c.globalAlpha = 0.1; c.fillRect(x0, -H / 2, W, 16);
        c.globalAlpha = 0.16; c.fillStyle = "#000000"; c.fillRect(x0, -H / 2 + 12, W, 2); c.fillRect(x0, H / 2 - 14, W, 2); c.restore();
        // relevo: a letra esbranquiçada com uma sombra curta embaixo
        d.texto(v("a"), { ...o, cor: "#000000", alfa: 0.35, y: 5 });
        d.texto(v("a"), { ...o, cor: tom === "preto" ? "#F4F1EA" : t.sobre, y: 2 });
      });
    },
  };
}

/** Duas teclas de atalho e o que elas resolvem: "Ctrl + Z na obra não existe". */
export function teclas(k1: string, k2: string, legenda: string): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Tecla 1", k1, 8), campo("b", "Tecla 2", k2, 8, { opcional: true }), campo("c", "Legenda", legenda, folga(legenda, 18), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, "cor"), o: OpTexto = { fonte: F.sora, peso: 700, tam: 40 }, ks = [v("a"), v("b")].filter(Boolean);
      const ws = ks.map((s) => Math.max(108, d.medir(s, o) + 60)), vao = 62, total = ws.reduce((a, b) => a + b, 0) + vao * (ks.length - 1);
      let x = -total / 2;
      ks.forEach((s, i) => {
        const w = ws[i]!;
        // tecla de teclado antigo: a saia escura e a face creme por cima, uma torta pra cada lado
        d.ctx.save(); d.ctx.translate(x + w / 2, -30); d.ctx.rotate(((i % 2 ? 4 : -4) * Math.PI) / 180);
        solido(d, R(-w / 2, -58, w, 116, 18), TINTA);
        const face = R(-w / 2 + 8, -52, w - 16, 90, 13);
        d.ctx.save(); d.ctx.fillStyle = CREME; d.ctx.fill(new Path2D(face)); d.ctx.restore();
        grao(d, face, [-w / 2 + 8, -52, w - 16, 90]);
        d.texto(s, { ...o, cor: TINTA, y: -8 });
        d.ctx.restore();
        if (i < ks.length - 1) d.texto("+", { fonte: F.bric, peso: 800, tam: 60, cor: "#FFFFFF", borda: 6, corBorda: TINTA, x: x + w + vao / 2, y: -32 });
        x += w + vao;
      });
      if (!v("c")) return;
      const ol: OpTexto = { fonte: F.serif, peso: 400, italico: true, tam: 40 }, wl = d.medir(v("c"), ol) + 64;
      girado(d, -3, () => {
        const f = tiraRasgada(-wl / 2, 52, wl, 70);
        solido(d, f, t.base, 7, [-wl / 2 - 8, 52, wl + 16, 70]);
        d.texto(v("c"), { ...ol, cor: t.sobre, y: 88 });
      });
    },
  };
}

/** A palavra soletrada em pecinhas de jogo, uma por letra. */
export function quadrinhos(palavra: string, legenda = ""): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Palavra", palavra, 7, { alta: true }), campo("b", "Legenda", legenda, folga(legenda, 18), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, "cor"), letras = [...v("a")].filter((l) => l.trim()).slice(0, 7), L = 96, vao = 8, total = letras.length * L + (letras.length - 1) * vao;
      const giros = [-5, 3, -2, 5, -4, 2, -3];
      letras.forEach((l, i) => {
        const x = -total / 2 + i * (L + vao), cor = i % 2 === 1;
        d.ctx.save(); d.ctx.translate(x + L / 2, -10 + (i % 2 ? 5 : -3)); d.ctx.rotate((giros[i]! * Math.PI) / 180);
        solido(d, R(-L / 2, -L / 2, L, L, 12), cor ? t.acento : CREME, 7, [-L / 2, -L / 2, L, L]);
        // a quina de baixo mais escura dá a espessura da peça
        d.ctx.save(); d.ctx.clip(new Path2D(R(-L / 2, -L / 2, L, L, 12))); d.ctx.fillStyle = "rgba(0,0,0,.16)"; d.ctx.fillRect(-L / 2, L / 2 - 8, L, 8); d.ctx.restore();
        d.texto(String(i + 1), { fonte: F.sora, peso: 700, tam: 15, cor: cor ? t.sobreAcento : TINTA, alfa: 0.7, x: L / 2 - 15, y: L / 2 - 22 });
        d.texto(l, { fonte: F.fraunces, peso: 800, tam: 64, cor: cor ? t.sobreAcento : TINTA, y: 0 });
        d.ctx.restore();
      });
      if (!v("b")) return;
      const o: OpTexto = { fonte: F.serif, peso: 400, italico: true, tam: 38 }, w = d.medir(v("b"), o) + 60;
      girado(d, -3, () => {
        solido(d, tiraRasgada(-w / 2, 62, w, 62), TINTA, 7);
        d.texto(v("b"), { ...o, cor: "#FFFFFF", y: 94 });
      });
    },
  };
}

/** Coração bordado com lettering. */
export function patchCoracao(l1: string, l2 = "", tom: Tom = "cor"): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Linha 1", l1, folga(l1, 10)), campo("b", "Linha 2", l2, folga(l2, 10), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), forma = "M0 168C-150 62 -190 -18 -190 -78a95 95 0 0 1 190 -42a95 95 0 0 1 190 42c0 60 -40 140 -190 246z";
      solido(d, forma, t.escuro);
      const c = d.ctx;
      c.save(); c.scale(0.91, 0.91); c.translate(0, -4); c.fillStyle = t.base; c.fill(new Path2D(forma)); c.restore();
      trama(d, forma, 190);
      c.save(); c.scale(0.8, 0.8); c.translate(0, -10); pesponto(d, forma, t.sobre); c.restore();
      const o: OpTexto = { fonte: F.vibes, peso: 400, tam: 96 };
      if (v("b")) { d.texto(v("a"), { ...caber(d, v("a"), o, 250), cor: t.sobre, y: -62 }); d.texto(v("b"), { ...caber(d, v("b"), o, 220), cor: t.sobre, y: 16 }); }
      else d.texto(v("a"), { ...caber(d, v("a"), o, 250), cor: t.sobre, y: -28 });
    },
  };
}

/** Pesponto de bordado por dentro da borda. */
function pesponto(d: Desenho, caminho: string, cor: string) {
  fio(d, caminho, cor, 3.5, 1, [11, 8]);
}
/** Hachura fina que sugere o fio do bordado, só dentro da forma. */
function trama(d: Desenho, caminho: string, raio: number) {
  const c = d.ctx;
  c.save(); c.clip(new Path2D(caminho)); c.globalAlpha = 0.1; c.strokeStyle = "#000000"; c.lineWidth = 2;
  for (let x = -raio * 2; x < raio * 2; x += 7) { c.beginPath(); c.moveTo(x, -raio); c.lineTo(x + raio * 0.6, raio); c.stroke(); }
  c.restore();
}

/** Etiqueta bordada de uma palavra: "sorte", "bora". */
export function tag(texto: string, tom: Tom = "cor"): Desenhavel {
  return {
    fam: "humor",
    campos: [campo("a", "Palavra", texto, folga(texto, 12), { alta: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), o: OpTexto = { fonte: F.bric, peso: 800, tam: 66, espaco: 3 }, W = d.medir(v("a"), o) + 100, H = 122;
      girado(d, -5, () => {
        // borda de overloque mais escura, como etiqueta de roupa
        solido(d, R(-W / 2, -H / 2, W, H, 20), t.escuro);
        const miolo = R(-W / 2 + 8, -H / 2 + 8, W - 16, H - 16, 13);
        d.ctx.save(); d.ctx.fillStyle = t.base; d.ctx.fill(new Path2D(miolo)); d.ctx.restore();
        trama(d, miolo, W / 2);
        pesponto(d, R(-W / 2 + 18, -H / 2 + 18, W - 36, H - 36, 8), t.sobre);
        d.texto(v("a"), { ...o, cor: t.sobre, y: 4 });
      });
    },
  };
}

/* ══════════ PLACA: aviso, selo, faixa, carimbo ══════════ */

/** Placa de aviso parafusada: tarja preta em cima e o recado na cor forte. */
export function placa(cabeca: string, l1: string, l2 = ""): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Tarja", cabeca, folga(cabeca, 14), { alta: true }), campo("b", "Linha 1", l1, folga(l1, 16), { alta: true }), campo("c", "Linha 2", l2, folga(l2, 16), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, "cor"), oc: OpTexto = { fonte: F.sora, peso: 700, tam: 30, espaco: 7 }, ob: OpTexto = { fonte: F.bric, peso: 800, tam: 58 };
      const ls = [v("b"), v("c")].filter(Boolean), W = Math.max(310, d.medir(v("a"), oc) + 130, ...ls.map((s) => d.medir(s, ob) + 76)), hc = 68, hb = ls.length * 64 + 40, H = hc + hb, x0 = -W / 2, y0 = -H / 2;
      girado(d, -3, () => {
        const f = R(x0, y0, W, H, 16);
        solido(d, f, TINTA);
        d.retangulo(x0 + 8, y0 + hc, W - 16, hb - 8, 10, { fundo: t.acento });
        grao(d, f, [x0, y0, W, H]);
        fio(d, R(x0 + 15, y0 + hc + 7, W - 30, hb - 22, 6), t.sobreAcento, 2, 0.4);
        d.texto(v("a"), { ...oc, cor: t.acento, y: y0 + hc / 2 + 4 });
        parafuso(d, x0 + 26, y0 + hc / 2 + 2); parafuso(d, x0 + W - 26, y0 + hc / 2 + 2);
        ls.forEach((s, i) => letreiro(d, s, { ...ob, cor: t.sobreAcento, y: y0 + hc + 48 + i * 64 }, misturar(t.acento, "#000000", 0.28), 3));
      });
    },
  };
}

/** Plaquinha de porta, pendurada no barbante: "ABERTO", "VOLTO JÁ". */
export function plaquinha(grande: string, baixo = "", tom: Tom = "cor"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Palavra", grande, folga(grande, 12), { alta: true }), campo("b", "Embaixo", baixo, folga(baixo, 22), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx, og: OpTexto = { fonte: F.fraunces, peso: 800, tam: 84, espaco: 2 }, ob: OpTexto = { fonte: F.sora, peso: 700, tam: 33 };
      const tem = !!v("b"), W = Math.max(d.medir(v("a"), og), tem ? d.medir(v("b"), ob) : 0, 220) + 96, H = tem ? 196 : 150, x0 = -W / 2, y0 = -H / 2 + 34;
      girado(d, -4, () => {
        // barbante e prego: primeiro a borda branca do recorte, depois a cor
        const corda = `M${x0 + 44} ${y0 + 24}L0 ${y0 - 76}L${-x0 - 44} ${y0 + 24}`;
        c.save(); c.lineJoin = "round"; c.lineCap = "round"; const k = escala(c);
        c.shadowColor = "rgba(0,0,0,.3)"; c.shadowBlur = 7 * k; c.shadowOffsetY = 3 * k;
        c.strokeStyle = "#FFFFFF"; c.lineWidth = 20; if (contornoDeFora) c.stroke(new Path2D(corda)); c.restore();
        solido(d, E(0, y0 - 76, 9), TINTA, 7);
        d.traco(corda, BARBANTE, 6);
        const f = R(x0, y0, W, H, 14);
        solido(d, f, t.base, 8, [x0, y0, W, H]);
        fio(d, R(x0 + 12, y0 + 12, W - 24, H - 24, 6), t.sobre, 3, 0.7);
        d.traco(corda, BARBANTE, 6);
        d.bola(x0 + 44, y0 + 24, 7, TINTA); d.bola(-x0 - 44, y0 + 24, 7, TINTA); d.bola(0, y0 - 76, 9, TINTA);
        letreiro(d, v("a"), { ...og, cor: t.sobre, y: y0 + (tem ? 82 : H / 2 + 6) }, t.sombraLetra, 4);
        if (tem) d.texto(v("b"), { ...ob, cor: t.sobre, y: y0 + H - 44 });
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
      grao(d, "M0 -176L158 84H-158z", [-158, -176, 316, 260]);
      d.retangulo(-13, -78, 26, 88, 10, { fundo: TINTA }); d.bola(0, 38, 15, TINTA);
      const W = Math.max(...ls.map((s) => d.medir(s, o)), 180) + 64, H = ls.length * 44 + 32;
      girado(d, -3, () => {
        solido(d, R(-W / 2, 78, W, H, 12), TINTA);
        fio(d, R(-W / 2 + 8, 86, W - 16, H - 16, 6), t.acento, 2, 0.6);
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
        const f = tiraRasgada(-W / 2, -H / 2, W, H, 6);
        solido(d, f, t.acento, 8, [-W / 2 - 6, -H / 2, W + 12, H]);
        c.save(); c.clip(new Path2D(f)); c.fillStyle = TINTA;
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

/** Selo serrilhado: texto em volta, a palavra em letra de mão no meio. */
export function selo(cima: string, meio: string, baixo = "", tom: Tom = "preto"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Em cima", cima, folga(cima, 22), { alta: true }), campo("b", "No meio", meio, folga(meio, 12)), campo("c", "Embaixo", baixo, folga(baixo, 22), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom);
      girado(d, -6, () => {
        const f = estrela(0, 0, 190, 176, 34);
        solido(d, f, t.base, 8, [-190, -190, 380, 380]);
        fio(d, E(0, 0, 160), t.sobre, 3, 0.6);
        fio(d, E(0, 0, 96), t.sobre, 2, 0.5, [3, 7]);
        arco(d, v("a"), 128, true, { fonte: F.sora, peso: 700, tam: 28, espaco: 5, cor: t.sobre });
        if (v("c")) arco(d, v("c"), 128, false, { fonte: F.sora, peso: 700, tam: 24, espaco: 4, cor: t.sobre });
        const c = d.ctx;
        for (const x of [-128, 128]) { c.save(); c.fillStyle = t.chip; c.fill(new Path2D(estrela(x, 0, 11, 4.6))); c.restore(); }
        d.texto(v("b"), { ...caber(d, v("b"), { fonte: F.vibes, peso: 400, tam: 104 }, 196), cor: t.realce, y: 4 });
      });
    },
  };
}

/** Rótulo redondo de papel, cortado à mão: texto em volta e a palavra forte no meio
    (referência do Walter: adesivo de restaurante, "seu pedido saiu pra entrega"). */
export function rotulo(cima: string, meio: string, baixo = "", tom: Tom = "creme"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Em cima", cima, folga(cima, 22), { alta: true }), campo("b", "No meio", meio, folga(meio, 12), { alta: true }), campo("c", "Embaixo", baixo, folga(baixo, 22), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx, tinta = tom === "creme" || tom === "branco" ? tintaSobrePapel(t.acento) : t.sobre;
      girado(d, 5, () => {
        // círculo levemente irregular: recorte à mão
        const f = "M4 -182C92 -186 178 -112 182 -8C186 96 108 178 6 182C-98 186 -180 106 -184 4C-188 -100 -102 -178 4 -182z";
        solido(d, f, t.base, 8, [-188, -186, 376, 372]);
        fio(d, E(0, 0, 166), tinta, 4);
        fio(d, E(0, 0, 157), tinta, 1.5);
        arco(d, v("a"), 126, true, { fonte: F.sora, peso: 700, tam: 28, espaco: 5, cor: t.sobre });
        if (v("c")) arco(d, v("c"), 126, false, { fonte: F.sora, peso: 700, tam: 25, espaco: 4, cor: t.sobre });
        else for (const x of [-26, 0, 26]) { c.save(); c.fillStyle = tinta; c.fill(new Path2D(estrela(x, 132 - Math.abs(x) * 0.12, 9, 3.8))); c.restore(); }
        const o = caber(d, v("b"), { fonte: F.fraunces, peso: 800, tam: 78 }, 196);
        // filetes com losango em cima e embaixo da palavra, como rótulo de conserva
        for (const y of [-52, 54]) {
          d.traco(`M-78 ${y}H-12M12 ${y}H78`, tinta, 2.5);
          c.save(); c.fillStyle = tinta; c.fill(new Path2D(`M0 ${y - 6}l6 6l-6 6l-6 -6z`)); c.restore();
        }
        d.texto(v("b"), { ...o, cor: tinta, y: 2 });
      });
    },
  };
}

/** Faixa de tecido com as pontas dobradas. */
export function faixa(texto: string, tom: Tom = "cor"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Texto", texto, folga(texto, 20), { alta: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), o: OpTexto = { fonte: F.fraunces, peso: 800, tam: 50, espaco: 2 };
      const W = d.medir(v("a"), o) + 92, h = 92, x0 = -W / 2, x1 = W / 2;
      girado(d, -4, () => {
        solido(d, `M${x0 + 22} -26H${x0 - 54}L${x0 - 28} 21L${x0 - 54} 68H${x0 + 22}z`, t.escuro);
        solido(d, `M${x1 - 22} -26H${x1 + 54}L${x1 + 28} 21L${x1 + 54} 68H${x1 - 22}z`, t.escuro);
        // corpo levemente arqueado, como pano
        const corpo = `M${x0} ${-h / 2}Q0 ${-h / 2 - 12} ${x1} ${-h / 2}V${h / 2}Q0 ${h / 2 - 12} ${x0} ${h / 2}z`;
        solido(d, corpo, t.base, 8, [x0, -h / 2 - 12, W, h + 12]);
        solido(d, `M${x0} ${h / 2}L${x0 + 22} 68V${h / 2 - 2}z`, t.dobra, 0);
        solido(d, `M${x1} ${h / 2}L${x1 - 22} 68V${h / 2 - 2}z`, t.dobra, 0);
        fio(d, `M${x0 + 10} ${-h / 2 + 8}Q0 ${-h / 2 - 4} ${x1 - 10} ${-h / 2 + 8}`, t.sobre, 2, 0.45, [8, 6]);
        fio(d, `M${x0 + 10} ${h / 2 - 9}Q0 ${h / 2 - 21} ${x1 - 10} ${h / 2 - 9}`, t.sobre, 2, 0.45, [8, 6]);
        d.texto(v("a"), { ...o, cor: t.sobre, y: -3 });
      });
    },
  };
}

/** Carimbo de tinta sobre papel: moldura dupla, letra serifada e a falha da almofada gasta. */
export function carimbo(texto: string, sub = "", tom: Tom = "branco"): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Texto", texto, folga(texto, 16), { alta: true }), campo("b", "Embaixo", sub, folga(sub, 22), { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom === "creme" ? "creme" : "branco"), papel = tom === "creme" ? CREME : PAPEL, tinta = tintaSobrePapel(t.acento);
      const o: OpTexto = { fonte: F.fraunces, peso: 800, tam: 64, espaco: 3 }, ob: OpTexto = { fonte: F.sora, peso: 700, tam: 26, espaco: 5 };
      const temSub = !!v("b"), w = Math.max(d.medir(v("a"), o), temSub ? d.medir(v("b"), ob) : 0), W = w + 104, H = temSub ? 168 : 132;
      girado(d, -7, () => {
        const cx: Caixa = [-W / 2, -H / 2, W, H];
        solido(d, recorte(...cx, 4), papel, 8, cx);
        fio(d, R(-W / 2 + 14, -H / 2 + 14, W - 28, H - 28, 10), tinta, 6);
        fio(d, R(-W / 2 + 25, -H / 2 + 25, W - 50, H - 50, 5), tinta, 2);
        d.texto(v("a"), { ...o, cor: tinta, y: temSub ? -14 : 5 });
        if (temSub) {
          d.traco(`M${-w / 2 + 6} 22H${w / 2 - 6}`, tinta, 2);
          d.texto(v("b"), { ...ob, cor: tinta, y: 46 });
        }
        falha(d, [-W / 2 + 10, -H / 2 + 10, W - 20, H - 20], papel, Math.round((W * H) / 520));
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
      solido(d, forma, TINTA, 9, [-146, -178, 292, 358]);
      c.save(); c.scale(0.87, 0.87); c.lineWidth = 4; c.strokeStyle = t.acento; c.lineJoin = "round"; c.stroke(new Path2D(forma)); c.restore();
      d.texto(v("a"), { ...caber(d, v("a"), { fonte: F.sora, peso: 700, tam: 22, espaco: 5 }, 210), cor: t.acento, y: -100 });
      d.texto(v("b"), { ...caber(d, v("b"), { fonte: F.fraunces, peso: 800, tam: 72 }, 226), cor: "#FFFFFF", y: -40 });
      const ob: OpTexto = caber(d, v("c"), { fonte: F.sora, peso: 700, tam: 28, espaco: 2 }, 300);
      girado(d, -4, () => {
        solido(d, `M-180 12H180L166 43L180 74H-180L-166 43z`, t.acento, 6, [-180, 12, 360, 62]);
        d.texto(v("c"), { ...ob, cor: t.sobreAcento, y: 45 });
      });
      c.save(); c.fillStyle = t.acento; c.fill(new Path2D(estrela(0, 124, 24, 10))); c.restore();
    },
  };
}

/** Cartaz de oferta de mercado: amarelo, faixa vermelha e letra de pincel, preso com fita crepe.
    As cores são do cartaz mesmo (não trocam com a paleta): é o que faz ele ser reconhecido. */
export function cartaz(cima: string, grande: string, baixo: string): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Faixa de cima", cima, folga(cima, 14), { alta: true }), campo("b", "Letreiro", grande, folga(grande, 12), { alta: true }), campo("c", "Embaixo", baixo, folga(baixo, 20), { opcional: true })],
    desenhar(d, v, p) {
      void p;
      const AM = "#FFD21F", VM = "#E5352B", W = 400, H = v("c") ? 304 : 254, x0 = -W / 2, y0 = -H / 2;
      girado(d, -3, () => {
        const cx: Caixa = [x0, y0, W, H], f = recorte(...cx, 4);
        solido(d, f, AM, 8);
        d.ctx.save(); d.ctx.clip(new Path2D(f)); d.ctx.fillStyle = VM; d.ctx.fillRect(x0 - 10, y0 - 10, W + 20, 84); d.ctx.restore();
        grao(d, f, cx);
        d.texto(v("a"), { ...caber(d, v("a"), { fonte: F.bric, peso: 800, tam: 44, espaco: 2 }, W - 50), cor: "#FFFFFF", y: y0 + 40 });
        letreiro(d, v("b"), { ...caber(d, v("b"), { fonte: F.bric, peso: 800, tam: 128 }, W - 48), cor: VM, y: y0 + 156 }, "#1E1B1A", 4);
        if (v("c")) d.texto(v("c"), { ...caber(d, v("c"), { fonte: F.serif, peso: 400, italico: true, tam: 34 }, W - 50), cor: TINTA, y: y0 + 258 });
        crepe(d, 0, y0 - 2, 124, 34, 3);
      });
    },
  };
}

/** Placa azul esmaltada de rua, com uma frase. */
export function placaRua(l1: string, l2 = ""): Desenhavel {
  return {
    fam: "placa",
    campos: [campo("a", "Em cima", l1, folga(l1, 14), { alta: true }), campo("b", "Frase", l2, folga(l2, 18), { alta: true })],
    desenhar(d, v, p) {
      void p;
      const AZ = "#1F4FBF", ob: OpTexto = { fonte: F.fraunces, peso: 800, tam: 48 }, W = Math.max(d.medir(v("b"), ob), 240) + 96, H = 156;
      girado(d, -3, () => {
        const f = R(-W / 2, -H / 2, W, H, 12);
        solido(d, f, AZ, 8, [-W / 2, -H / 2, W, H]);
        fio(d, R(-W / 2 + 10, -H / 2 + 10, W - 20, H - 20, 6), "#FFFFFF", 4);
        d.texto(v("a"), { fonte: F.sora, peso: 700, tam: 22, espaco: 7, cor: "#FFFFFF", alfa: 0.9, y: -38 });
        d.texto(v("b"), { ...ob, cor: "#FFFFFF", y: 16 });
        parafuso(d, -W / 2 + 28, 0, 5); parafuso(d, W / 2 - 28, 0, 5);
      });
    },
  };
}

/* ══════════ UTILITÁRIO: o que o story precisa ══════════ */

/** Ingresso picotado, com canhoto: "AGENDA ABERTA", "RESERVA CONFIRMADA". */
export function ticket(titulo: string, sub = "", tom: Tom = "cor"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Título", titulo, folga(titulo, 18), { alta: true }), campo("b", "Embaixo", sub, folga(sub, 26), { opcional: true })],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx, oa: OpTexto = { fonte: F.bric, peso: 800, tam: 50, espaco: 1 }, ob: OpTexto = { fonte: F.serif, peso: 400, italico: true, tam: 34 };
      const tem = !!v("b"), w = Math.max(d.medir(v("a"), oa), tem ? d.medir(v("b"), ob) : 0, 200), canhoto = 86, W = canhoto + w + 80, H = tem ? 164 : 132, x0 = -W / 2, y0 = -H / 2, xp = x0 + canhoto;
      girado(d, -5, () => {
        const f = ingresso(x0, y0, W, H, xp);
        solido(d, f, t.base, 8, [x0, y0, W, H]);
        fio(d, `M${xp} ${y0 + 20}V${y0 + H - 20}`, t.sobre, 3, 0.6, [2, 9]);
        fio(d, R(xp + 16, y0 + 12, W - canhoto - 28, H - 24, 6), t.sobre, 2, 0.45);
        // canhoto: a estrela e o "Nº" de lado
        c.save(); c.fillStyle = t.sobre; c.fill(new Path2D(estrela(x0 + canhoto / 2 + 2, -16, 17, 7))); c.restore();
        d.texto("Nº 01", { fonte: F.sora, peso: 700, tam: 15, espaco: 2, cor: t.sobre, alfa: 0.8, x: x0 + canhoto / 2 + 2, y: 24 });
        const cx = xp + (W - canhoto) / 2 + 2;
        d.texto(v("a"), { ...oa, cor: t.sobre, x: cx, y: tem ? -22 : 3 });
        if (tem) d.texto(v("b"), { ...ob, cor: t.sobre, alfa: 0.92, x: cx, y: 32 });
      });
    },
  };
}

/** Etiqueta de preço, com furo e barbante: "Prato do dia / R$ 29,90". */
export function etiqueta(titulo: string, valor: string, tom: Tom = "cor"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Em cima", titulo, folga(titulo, 18), { alta: true }), campo("b", "Valor", valor, folga(valor, 14))],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx;
      const oa: OpTexto = { fonte: F.sora, peso: 700, tam: 24, espaco: 4 }, ob: OpTexto = { fonte: F.fraunces, peso: 800, tam: 74 };
      const w = Math.max(d.medir(v("a"), oa), d.medir(v("b"), ob)), H = 168, corpo = w + 80, W = corpo + 74, x0 = -W / 2, r = 16;
      girado(d, -7, () => {
        const bico = x0 + 74, x1 = x0 + W, fx = x0 + 48;
        // barbante passando pelo furo
        const corda = `M${fx} 0C${fx - 40} -30 ${fx - 96} -8 ${fx - 120} -58C${fx - 132} -86 ${fx - 96} -104 ${fx - 84} -80`;
        c.save(); c.lineCap = "round"; const k = escala(c);
        c.shadowColor = "rgba(0,0,0,.3)"; c.shadowBlur = 7 * k; c.shadowOffsetY = 3 * k;
        c.strokeStyle = "#FFFFFF"; c.lineWidth = 19; if (contornoDeFora) c.stroke(new Path2D(corda)); c.restore();
        const f = `M${x0} 0L${bico} ${-H / 2}H${x1 - r}a${r} ${r} 0 0 1 ${r} ${r}V${H / 2 - r}a${r} ${r} 0 0 1 -${r} ${r}H${bico}z`;
        solido(d, f, t.base, 8, [x0, -H / 2, W, H]);
        fio(d, `M${x0 + 26} 0L${bico + 6} ${-H / 2 + 13}H${x1 - 13}V${H / 2 - 13}H${bico + 6}z`, t.sobre, 2, 0.5, [7, 6]);
        // ilhós e furo de verdade: a foto aparece atrás
        d.bola(fx, 0, 19, "#FFFFFF");
        c.save(); c.globalCompositeOperation = "destination-out"; c.beginPath(); c.arc(fx, 0, 10, 0, Math.PI * 2); c.fill(); c.restore();
        d.traco(corda, BARBANTE, 5);
        const cx = bico + corpo / 2 - 8;
        d.texto(v("a"), { ...oa, cor: t.sobre, alfa: 0.85, x: cx, y: -44 });
        letreiro(d, v("b"), { ...ob, cor: t.sobre, x: cx, y: 22 }, t.sombraLetra, 3);
      });
    },
  };
}

/** Dois recortes de papel lado a lado: "MITO ou VERDADE", "ANTES e DEPOIS". */
export function duplo(a: string, b: string, meio: "ou" | "seta" = "ou"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Esquerda", a, folga(a, 12), { alta: true }), campo("b", "Direita", b, folga(b, 12), { alta: true })],
    desenhar(d, v, p) {
      const t = tema(p, "cor"), o: OpTexto = { fonte: F.bric, peso: 800, tam: 52, espaco: 1 }, H = 116;
      const wa = d.medir(v("a"), o) + 84, wb = d.medir(v("b"), o) + 84;
      const c = d.ctx;
      c.save(); c.translate(-wa / 2 - 14, 6); c.rotate((-5 * Math.PI) / 180);
      solido(d, recorte(-wa / 2, -H / 2, wa, H, 4), CREME, 8, [-wa / 2, -H / 2, wa, H]);
      d.texto(v("a"), { ...o, cor: TINTA, x: -8, y: 3 });
      c.restore();
      c.save(); c.translate(wb / 2 + 14, -6); c.rotate((4 * Math.PI) / 180);
      solido(d, recorte(-wb / 2, -H / 2, wb, H, 4), t.acento, 8, [-wb / 2, -H / 2, wb, H]);
      letreiro(d, v("b"), { ...o, cor: t.sobreAcento, x: 8, y: 3 }, misturar(t.acento, "#000000", 0.3), 3);
      c.restore();
      // a bolinha do meio, desenhada à caneta
      solido(d, "M0 -37C22 -38 38 -22 37 1C36 23 20 38 -2 37C-24 36 -38 20 -37 -3C-36 -24 -20 -37 0 -37z", TINTA, 6);
      if (meio === "ou") d.texto("ou", { fonte: F.serif, peso: 400, italico: true, tam: 40, cor: "#FFFFFF", y: -2 });
      else d.traco("M-17 0H15M4 -12L16 0L4 12", "#FFFFFF", 6);
    },
  };
}

/** Tira de fita com seta desenhada à mão: "Toca aqui". */
export function seta(texto: string, direcao: "baixo" | "cima" | "direita" = "baixo", tom: Tom = "preto"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Texto", texto, folga(texto, 18))],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx, o: OpTexto = { fonte: F.bric, peso: 800, tam: 46 };
      const W = d.medir(v("a"), o) + 84, H = 90;
      // corpo e ponta: primeiro a borda branca dos dois, depois a cor, pra emenda não aparecer
      const curva = direcao === "direita" ? [`M${W / 2 + 16} 8C${W / 2 + 60} -44 ${W / 2 + 120} -36 ${W / 2 + 150} 6`, `M${W / 2 + 118} 2L${W / 2 + 152} 10L${W / 2 + 158} -26`]
        : direcao === "cima" ? ["M30 -52C76 -92 70 -150 14 -176", "M44 -190L8 -180L22 -146"]
        : ["M30 52C76 92 70 150 14 176", "M44 190L8 180L22 146"];
      c.save(); c.lineCap = "round"; c.lineJoin = "round";
      const k = escala(c);
      c.shadowColor = "rgba(0,0,0,.3)"; c.shadowBlur = 7 * k; c.shadowOffsetY = 3 * k;
      c.strokeStyle = "#FFFFFF"; c.lineWidth = 28;
      // sem o contorno de fora, a sombra fica na própria seta
      if (contornoDeFora) { for (const s of curva) c.stroke(new Path2D(s)); c.shadowColor = "transparent"; }
      c.strokeStyle = tom === "cor" ? TINTA : t.acento; c.lineWidth = 13;
      for (const s of curva) c.stroke(new Path2D(s));
      c.restore();
      girado(d, -4, () => {
        solido(d, tiraRasgada(-W / 2, -H / 2, W, H), t.base, 8, [-W / 2 - 8, -H / 2, W + 16, H]);
        d.texto(v("a"), { ...o, cor: t.sobre, y: 3 });
      });
    },
  };
}

/** Pedaço de fita adesiva estampada, com uma chamada escrita: "link na bio". */
export function fitaTexto(texto: string, tom: Tom = "cor"): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Texto", texto, folga(texto, 22))],
    desenhar(d, v, p) {
      const t = tema(p, tom), c = d.ctx, o: OpTexto = { fonte: F.bric, peso: 800, tam: 46 };
      const W = d.medir(v("a"), o) + 110, H = 92;
      girado(d, -5, () => {
        const f = tiraRasgada(-W / 2, -H / 2, W, H);
        solido(d, f, t.base, 8, [-W / 2 - 8, -H / 2, W + 16, H]);
        // listra fina em cima e embaixo, como washi tape
        c.save(); c.clip(new Path2D(f)); c.fillStyle = t.sobre; c.globalAlpha = 0.22;
        c.fillRect(-W / 2 - 10, -H / 2 + 8, W + 20, 4); c.fillRect(-W / 2 - 10, H / 2 - 12, W + 20, 4); c.restore();
        d.texto(v("a"), { ...o, cor: t.sobre, y: 3 });
      });
    },
  };
}

/** Folha de caderno arrancada (pauta azul, margem vermelha), presa com fita crepe. */
function folhaDeCaderno(d: Desenho, x0: number, y0: number, W: number, H: number, pauta: number, primeira: number) {
  const c = d.ctx;
  // topo arrancado do espiral: mordidas pequenas
  let f = `M${x0} ${y0 + 8}`;
  const n = Math.round(W / 26);
  for (let i = 0; i < n; i++) f += `l${(W / n) * 0.5} ${i % 2 ? -7 : -4}l${(W / n) * 0.5} ${i % 2 ? 7 : 4}`;
  f += `V${y0 + H}H${x0}z`;
  solido(d, f, PAPEL, 8, [x0, y0, W, H]);
  c.save(); c.clip(new Path2D(f));
  c.strokeStyle = "#8FB3DE"; c.lineWidth = 2; c.globalAlpha = 0.8;
  for (let y = y0 + primeira; y < y0 + H - 8; y += pauta) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + W, y); c.stroke(); }
  c.strokeStyle = "#E8848A"; c.beginPath(); c.moveTo(x0 + 54, y0); c.lineTo(x0 + 54, y0 + H); c.stroke();
  c.restore();
}

/** Bilhete em folha de caderno: título de carimbo e a frase escrita à mão. */
export function pautado(titulo: string, texto: string): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Título", titulo, folga(titulo, 20), { alta: true }), campo("b", "Frase", texto, Math.max(54, texto.length + 10))],
    desenhar(d, v, p) {
      const tinta = tintaSobrePapel(p.destaque), W = 440, o: OpTexto = { fonte: F.allura, peso: 400, tam: 70 };
      const linhas = quebrarLinhas(v("b"), 17).slice(0, 3), pauta = 62, H = 112 + linhas.length * pauta + 26, x0 = -W / 2, y0 = -H / 2;
      girado(d, -3, () => {
        folhaDeCaderno(d, x0, y0, W, H, pauta, 112 + 20);
        const ot: OpTexto = caber(d, v("a"), { fonte: F.fraunces, peso: 800, tam: 36, espaco: 2 }, W - 130);
        const wt = d.medir(v("a"), ot);
        d.texto(v("a"), { ...ot, cor: tinta, x: x0 + 74, y: y0 + 60, ancora: "start" });
        d.traco(`M${x0 + 72} ${y0 + 86}C${x0 + 72 + wt / 3} ${y0 + 80} ${x0 + 72 + (wt * 2) / 3} ${y0 + 92} ${x0 + 78 + wt} ${y0 + 84}`, tinta, 4);
        linhas.forEach((s, i) => d.texto(s, { ...caber(d, s, o, W - 100), cor: "#22335E", x: x0 + 72, y: y0 + 112 + i * pauta, ancora: "start" }));
        crepe(d, 30, y0 + 2, 130, 36, -3);
      });
    },
  };
}

/** Lista de caderno com três itens ticados à caneta. */
export function lista(cabeca: string, i1: string, i2: string, i3: string): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Título", cabeca, folga(cabeca, 22), { alta: true }), campo("b", "Item 1", i1, folga(i1, 24)), campo("c", "Item 2", i2, folga(i2, 24), { opcional: true }), campo("e", "Item 3", i3, folga(i3, 24), { opcional: true })],
    desenhar(d, v, p) {
      const tinta = tintaSobrePapel(p.destaque), W = 440, itens = [v("b"), v("c"), v("e")].filter(Boolean), pauta = 62, H = 112 + itens.length * pauta - 4, x0 = -W / 2, y0 = -H / 2;
      girado(d, -3, () => {
        folhaDeCaderno(d, x0, y0, W, H, pauta, 112 + 20);
        const ot: OpTexto = caber(d, v("a"), { fonte: F.fraunces, peso: 800, tam: 36, espaco: 2 }, W - 130);
        const wt = d.medir(v("a"), ot);
        d.texto(v("a"), { ...ot, cor: tinta, x: x0 + 74, y: y0 + 60, ancora: "start" });
        d.traco(`M${x0 + 72} ${y0 + 86}C${x0 + 72 + wt / 3} ${y0 + 80} ${x0 + 72 + (wt * 2) / 3} ${y0 + 92} ${x0 + 78 + wt} ${y0 + 84}`, tinta, 4);
        itens.forEach((s, i) => {
          const y = y0 + 110 + i * pauta, bx = x0 + 76;
          // quadradinho torto e o tique passando da borda, como caneta de verdade
          d.traco(`M${bx} ${y - 14}l27 -2l2 28l-28 1z`, "#22335E", 3);
          d.traco(`M${bx + 5} ${y - 2}l9 11l22 -30`, tinta, 6);
          d.texto(s, { ...caber(d, s, { fonte: F.nunito, peso: 800, tam: 36 }, W - 160), cor: "#22335E", x: bx + 48, y: y + 1, ancora: "start" });
        });
        crepe(d, 30, y0 + 2, 130, 36, -3);
      });
    },
  };
}

/** Carimbo do profissional (nome e registro), como o que vai embaixo da assinatura. */
export function carimboNome(nome: string, registro: string): Desenhavel {
  return {
    fam: "util",
    campos: [campo("a", "Nome", nome, folga(nome, 26)), campo("b", "Registro", registro, folga(registro, 30), { alta: true })],
    desenhar(d, v, p) {
      const tinta = tintaSobrePapel(p.destaque), oa: OpTexto = { fonte: F.fraunces, peso: 800, tam: 46 }, ob: OpTexto = { fonte: F.sora, peso: 700, tam: 23, espaco: 4 };
      const w = Math.max(d.medir(v("a"), oa), d.medir(v("b"), ob), 220), W = w + 92, H = 164;
      girado(d, -3, () => {
        const cx: Caixa = [-W / 2, -H / 2, W, H];
        solido(d, recorte(...cx, 4), PAPEL, 8, cx);
        fio(d, R(-W / 2 + 14, -H / 2 + 14, W - 28, H - 28, 6), tinta, 3);
        d.texto(v("a"), { ...oa, cor: tinta, y: -24 });
        d.traco(`M${-w / 2} 14H${w / 2}`, tinta, 2.5);
        d.texto(v("b"), { ...ob, cor: tinta, y: 44 });
        // falha bem leve: o registro (CRM, OAB, CREA) precisa ser lido sem dúvida
        falha(d, [-W / 2 + 10, -H / 2 + 10, W - 20, H - 20], PAPEL, Math.round((W * H) / 2600));
      });
    },
  };
}

/** Bilhete de papel colado com fita crepe, com letra de mão. */
export function postit(l1: string, l2 = "", fam: FamiliaNicho = "util"): Desenhavel {
  return {
    fam,
    campos: [campo("a", "Linha 1", l1, folga(l1, 16)), campo("b", "Linha 2", l2, folga(l2, 16), { opcional: true })],
    desenhar(d, v, p) {
      const c = d.ctx, L = 300, cor = misturar(p.destaque, "#FFFFFF", 0.45), o: OpTexto = { fonte: F.allura, peso: 400, tam: 92 };
      girado(d, -4, () => {
        const k = escala(c), forma = `M${-L / 2} ${-L / 2}H${L / 2}V${L / 2 - 46}L${L / 2 - 46} ${L / 2}H${-L / 2}z`, f = new Path2D(forma);
        c.save(); c.shadowColor = "rgba(0,0,0,.3)"; c.shadowBlur = 9 * k; c.shadowOffsetY = 4 * k; c.fillStyle = cor; c.fill(f); c.restore();
        grao(d, forma, [-L / 2, -L / 2, L, L]);
        c.save(); c.fillStyle = misturar(cor, "#000000", 0.16); c.fill(new Path2D(`M${L / 2} ${L / 2 - 46}h-46v46z`)); c.restore();
        crepe(d, 0, -L / 2, 124, 36, 3);
        const ls = [v("a"), v("b")].filter(Boolean);
        ls.forEach((s, i) => d.texto(s, { ...caber(d, s, o, L - 50), cor: TINTA, y: (i - (ls.length - 1) / 2) * 70 + 6 }));
      });
    },
  };
}
