/* LETTERING POR NICHO (Walter, 31/12/2026: "é que vc ta indo tudo pro mesmo estilo de figurinha,
   precisa ser umas mais bonitas e diferentes assim sabe do que igual vc ta fazendo todas").
   Família nova, ao lado das placas e selos (formatos.ts): TEXTO SOLTO direto em cima da foto.
   Sem placa, sem adesivo e NUNCA com borda branca: letra branca com sombra leve pra ler em
   qualquer foto, e um toque na cor da paleta (que a pessoa troca pela cor da marca).
   São três climas, pra cartela de cada nicho não sair toda igual:
     elegante:  serifada fina, cursiva, fio dourado, raminho de louro, oval de linha fina
     clean:     pesada com cursiva, cápsula, contorno, linha com bolinha, ícone de traço
     divertido: pastel letra a letra, arco, selo ondulado, balão, pincelada, neon, rabisco
   Algumas composições levam uma figurinha PINTADA do mesmo nicho junto do texto (sem borda),
   encostando ou sobrepondo a letra: é o que junta os dois estilos.
   Só o estilo veio das referências que ele mandou: composição, frases e desenhos são nossos.
   Sem marca, sem logo de aplicativo e sem emoji de plataforma (carinha, coração e brilho são
   desenhados aqui).
   Fontes: só as de public/fonts (ver nucleo/fontes.ts), todas com acento do português. */
import { quebrarLinhas, type Desenho, type OpTexto } from "../nucleo/desenho";
import { F } from "../nucleo/fontes";
import type { Campo, Ler, Paleta } from "../nucleo/tipos";
import { fig, type Desenhavel, type FigNicho } from "./formatos";
import { misturar } from "./icones";
import { pintadaPronta } from "./imagens";

export type Clima = "elegante" | "clean" | "divertido";
export interface Lettering extends Desenhavel {
  clima: Clima;
  /** nome da composição (pra contar quantas diferentes existem) */
  comp: string;
  /** a frase como se lê, pra virar nome e palavras da busca */
  leitura: string;
}

const BR = "#FFFFFF", ESCURO = "#1E1B1A", SUAVE = "rgba(255,255,255,.86)";
const up = (s: string) => s.toLocaleUpperCase("pt-BR");
const campo = (id: string, rotulo: string, padrao: string): Campo => ({ id, rotulo, padrao, max: Math.max(16, padrao.length + 8) });

function lum(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}
interface Cores { ac: string; luz: string; sobre: string }
/** `luz` é a cor da paleta clareada quando ela é escura demais pra traço fino em cima de foto. */
function cores(p: Paleta): Cores {
  const ac = /^#[0-9a-f]{6}$/i.test(p.destaque) ? p.destaque : "#E2B657", l = lum(ac);
  return { ac, luz: l < 0.22 ? misturar(ac, BR, 0.5) : l < 0.34 ? misturar(ac, BR, 0.25) : ac, sobre: l > 0.45 ? ESCURO : BR };
}

const escala = (c: CanvasRenderingContext2D) => { const m = c.getTransform(); return Math.hypot(m.a, m.b); };
/** Sombra leve em tudo que for desenhado dentro: é ela que faz a letra branca ler em foto clara. */
function comSombra(d: Desenho, fn: () => void) {
  const c = d.ctx, e = escala(c);
  c.save();
  c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = 11 * e; c.shadowOffsetY = 2 * e;
  fn();
  c.restore();
}
/** Texto por cima de forma cheia (cápsula, balão): sem sombra, senão suja a forma. */
function semSombra(d: Desenho, fn: () => void) {
  const c = d.ctx;
  c.save(); c.shadowColor = "transparent"; fn(); c.restore();
}
function girar(d: Desenho, x: number, y: number, graus: number, fn: () => void) {
  const c = d.ctx;
  c.save(); c.translate(x, y); c.rotate((graus * Math.PI) / 180); fn(); c.restore();
}
/** Tamanho de letra que faz o texto caber em `max` (a pessoa pode escrever mais que o padrão). */
function caber(d: Desenho, s: string, o: OpTexto, max: number): number {
  const w = d.medir(s, o), t = o.tam ?? 40;
  return w > max ? (t * max) / w : t;
}
/** Letra só de contorno (sem preenchimento). */
function contorno(d: Desenho, s: string, o: OpTexto & { w?: number }) {
  const c = d.ctx;
  c.save();
  c.font = `${o.peso ?? 700} ${o.tam ?? 40}px ${o.fonte ?? F.sora}`;
  c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
  c.lineWidth = o.w ?? 3; c.strokeStyle = o.cor ?? BR;
  c.strokeText(s, o.x ?? 0, o.y ?? 0);
  c.restore();
}
function forma(d: Desenho, caminho: string, cor: string, alfa = 1) {
  const c = d.ctx;
  c.save(); c.globalAlpha = alfa; c.fillStyle = cor; c.fill(new Path2D(caminho)); c.restore();
}
const capsula = (x: number, y: number, w: number, h: number, r = h / 2) =>
  `M${x - w / 2 + r} ${y - h / 2}H${x + w / 2 - r}A${r} ${r} 0 0 1 ${x + w / 2} ${y - h / 2 + r}V${y + h / 2 - r}A${r} ${r} 0 0 1 ${x + w / 2 - r} ${y + h / 2}H${x - w / 2 + r}A${r} ${r} 0 0 1 ${x - w / 2} ${y + h / 2 - r}V${y - h / 2 + r}A${r} ${r} 0 0 1 ${x - w / 2 + r} ${y - h / 2}Z`;

/** Figurinha pintada do nicho dentro do lettering (sem borda). Sem a imagem pronta, não desenha nada. */
function objeto(d: Desenho, arq: string, cx: number, cy: number, lado: number, graus = 0): boolean {
  const img = pintadaPronta(arq);
  if (!img) return false;
  girar(d, cx, cy, graus, () => d.imagem(img, 0, 0, lado, lado));
  return true;
}

/* ── Ícones de traço fino, desenhados aqui (caixa de 100 x 100) ─────────────── */
export const ICONES_TRACO = {
  dente: "M30 18C18 18 14 30 16 42C18 56 24 60 26 74C27 82 30 88 35 88C41 88 40 70 50 70C60 70 59 88 65 88C70 88 73 82 74 74C76 60 82 56 84 42C86 30 82 18 70 18C60 18 58 24 50 24C42 24 40 18 30 18Z",
  balanca: "M50 14V84M30 86H70M18 28H82M18 28L8 54M18 28L28 54M6 54Q18 68 30 54ZM82 28L72 54M82 28L92 54M70 54Q82 68 94 54Z",
  haltere: "M26 50H74M14 36V64M26 28V72M74 28V72M86 36V64",
  talher: "M34 12V40M26 12V32Q26 40 34 40Q42 40 42 32V12M34 40V88M66 88V12Q78 20 78 44H66",
  tesoura: "M20 70a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M60 70a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M36 62L72 14M64 62L28 14",
  casa: "M12 48L50 16L88 48M24 40V84H76V40M42 84V60H58V84",
  pata: "M50 52C36 52 28 64 30 74C32 84 42 80 50 80C58 80 68 84 70 74C72 64 64 52 50 52ZM18 42a8 9 0 1 0 16 0a8 9 0 1 0 -16 0M33 26a8 9 0 1 0 16 0a8 9 0 1 0 -16 0M51 26a8 9 0 1 0 16 0a8 9 0 1 0 -16 0M66 42a8 9 0 1 0 16 0a8 9 0 1 0 -16 0",
  capelo: "M6 40L50 20L94 40L50 60ZM26 50V70Q50 84 74 70V50M94 40V66",
  coracao: "M50 84C10 56 14 22 36 22C44 22 50 30 50 34C50 30 56 22 64 22C86 22 90 56 50 84Z",
  brilho: "M50 10Q54 46 90 50Q54 54 50 90Q46 54 10 50Q46 46 50 10Z",
  balao: "M16 20H84Q90 20 90 26V62Q90 68 84 68H46L30 84V68H16Q10 68 10 62V26Q10 20 16 20Z",
  relogio: "M12 50a38 38 0 1 0 76 0a38 38 0 1 0 -76 0M50 28V50L64 60",
  camera: "M14 32H32L38 22H62L68 32H86V78H14ZM36 54a14 14 0 1 0 28 0a14 14 0 1 0 -28 0",
  maca: "M50 30C40 22 20 26 20 50C20 72 34 88 44 88C48 88 49 86 50 86C51 86 52 88 56 88C66 88 80 72 80 50C80 26 60 22 50 30ZM50 30C50 22 54 14 62 12",
  grafico: "M14 86H86M24 86V60M42 86V46M60 86V54M78 86V28M20 44L42 26L58 36L82 12",
  cabide: "M50 32C50 24 58 24 58 17C58 10 46 8 44 17M50 32L12 62Q8 70 16 70H84Q92 70 88 62Z",
  capacete: "M12 66H88M20 66C20 38 34 24 50 24C66 24 80 38 80 66M42 26V44M58 26V44",
  xicara: "M20 38H70V58Q70 78 45 78Q20 78 20 58ZM70 44H78Q88 44 88 53Q88 62 78 62H69M34 14Q30 20 34 26M48 14Q44 20 48 26",
  sol: "M34 50a16 16 0 1 0 32 0a16 16 0 1 0 -32 0M50 10V22M50 78V90M10 50H22M78 50H90M22 22L30 30M70 70L78 78M78 22L70 30M30 70L22 78",
  folha: "M20 82C20 40 44 18 84 16C84 56 62 82 20 82ZM20 82L60 42",
  compasso: "M50 14V26M50 26L24 86M50 26L76 86M34 64H66M44 20a6 6 0 1 0 12 0a6 6 0 1 0 -12 0",
  clipe: "M34 30V68Q34 84 50 84Q66 84 66 68V26Q66 14 55 14Q44 14 44 26V64Q44 70 50 70Q56 70 56 64V32",
  cruz: "M40 14H60V40H86V60H60V86H40V60H14V40H40Z",
  coluna: "M50 12V88M38 22H62M36 36H64M36 50H64M36 64H64M38 78H62",
  chave: "M20 34a14 14 0 1 0 28 0a14 14 0 1 0 -28 0M44 44L82 82M68 68L78 58M76 76L84 68",
  presente: "M16 40H84V84H16ZM10 26H90V40H10ZM50 26V84M50 26C40 10 26 14 32 24M50 26C60 10 74 14 68 24",
} as const;
export type IconeTraco = keyof typeof ICONES_TRACO;

function icone(d: Desenho, nome: IconeTraco, cx: number, cy: number, tam: number, cor: string, w = 4.5) {
  const c = d.ctx;
  c.save();
  c.translate(cx - tam / 2, cy - tam / 2); c.scale(tam / 100, tam / 100);
  c.lineWidth = (w * 100) / tam; c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = cor;
  c.stroke(new Path2D(ICONES_TRACO[nome]));
  c.restore();
}
/** Carinha sorrindo, nossa (nada de emoji de plataforma). */
function carinha(d: Desenho, x: number, y: number, r: number, cor: string, w = 5) {
  const c = d.ctx;
  c.save();
  c.lineWidth = w; c.lineCap = "round"; c.strokeStyle = cor; c.fillStyle = cor;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(x, y + r * 0.08, r * 0.52, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
  for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * 0.34, y - r * 0.24, r * 0.09, 0, Math.PI * 2); c.fill(); }
  c.restore();
}
/** Três risquinhos de brilho saindo de um canto. */
function risquinhos(d: Desenho, x: number, y: number, tam: number, cor: string, giro = -45) {
  girar(d, x, y, giro, () => {
    for (const a of [-32, 0, 32]) girar(d, 0, 0, a, () => d.traco(`M0 ${-tam * 0.45}V${-tam}`, cor, 5));
  });
}
/** Raminho de louro: haste curva com folhas dos dois lados. `lado` 1 abre pra direita, -1 pra esquerda. */
function ramo(d: Desenho, x: number, y: number, h: number, lado: 1 | -1, cor: string) {
  const c = d.ctx, p0 = [-12, h / 2], p1 = [44, 0], p2 = [-4, -h / 2];
  c.save();
  c.translate(x, y); c.scale(lado, 1);
  c.lineWidth = 2.6; c.lineCap = "round"; c.strokeStyle = cor; c.fillStyle = cor;
  c.beginPath(); c.moveTo(p0[0]!, p0[1]!); c.quadraticCurveTo(p1[0]!, p1[1]!, p2[0]!, p2[1]!); c.stroke();
  for (let i = 1; i <= 6; i++) {
    const t = i / 6.6, u = 1 - t;
    const px = u * u * p0[0]! + 2 * u * t * p1[0]! + t * t * p2[0]!, py = u * u * p0[1]! + 2 * u * t * p1[1]! + t * t * p2[1]!;
    const tx = 2 * u * (p1[0]! - p0[0]!) + 2 * t * (p2[0]! - p1[0]!), ty = 2 * u * (p1[1]! - p0[1]!) + 2 * t * (p2[1]! - p1[1]!);
    const ang = Math.atan2(ty, tx), rx = h * 0.1, ry = h * 0.036;
    for (const s of [-1, 1]) {
      const a = ang + s * 0.7;
      c.beginPath(); c.ellipse(px + Math.cos(a) * rx, py + Math.sin(a) * rx, rx, ry, a, 0, Math.PI * 2); c.fill();
    }
  }
  c.restore();
}

function criar(comp: string, clima: Clima, leitura: string, campos: Campo[], desenhar: (d: Desenho, ler: Ler, c: Cores) => void, extra: { imagens?: string[]; paleta?: string } = {}): Lettering {
  // o elegante abre em dourado (o nude e a cor da marca ficam a um toque no editor)
  const paleta = extra.paleta ?? (clima === "elegante" ? "ouro" : undefined);
  return {
    fam: "lettering", comp, clima, leitura: leitura.replace(/\s+/g, " ").trim(), campos,
    ...(paleta ? { paleta } : {}), ...(extra.imagens ? { imagens: extra.imagens } : {}),
    desenhar: (d, ler, p) => comSombra(d, () => desenhar(d, ler, cores(p))),
  };
}

/* ── ELEGANTE ────────────────────────────────────────────────────────────── */

/** Legenda miúda ("dia de") em cima de uma palavra serifada fina e alta, com dois fios dourados. */
export const diaDe = (mini: string, palavra: string) => criar("diaDe", "elegante", `${mini} ${palavra}`, [campo("a", "Linha miúda", mini), campo("b", "Palavra", palavra)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.serif, peso: 400, tam: 190, espaco: 5 };
  const t = (o.tam = caber(d, ler("b"), o, 1150)), W = d.texto(ler("b"), o);
  d.texto(ler("a"), { fonte: F.sora, peso: 500, tam: Math.max(44, t * 0.2), espaco: Math.max(8, t * 0.04), x: -W / 2 + t * 0.04, y: -t * 0.5 - Math.max(44, t * 0.2) * 0.75, ancora: "start", cor: SUAVE });
  d.traco(`M${-W / 2} ${t * 0.55}H${W / 2}`, c.luz, 3);
  d.traco(`M${-W / 2 + W * 0.32} ${t * 0.55 + 11}H${W / 2}`, c.luz, 1.4);
});

/** Serifada itálica grande com legenda miúda espaçada entre dois fios. */
export const italica = (palavra: string, legenda: string) => criar("italica", "elegante", `${palavra} ${legenda}`, [campo("a", "Palavra", palavra), campo("b", "Legenda", legenda)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.serif, peso: 400, italico: true, tam: 200 };
  const t = (o.tam = caber(d, ler("a"), o, 1150));
  d.texto(ler("a"), o);
  const y = t * 0.6 + 44, lw = d.texto(up(ler("b")), { fonte: F.sora, peso: 500, tam: 40, espaco: 10, cor: SUAVE, y });
  if (lw) { d.traco(`M${-lw / 2 - 86} ${y}H${-lw / 2 - 22}`, c.luz, 2); d.traco(`M${lw / 2 + 22} ${y}H${lw / 2 + 86}`, c.luz, 2); }
});

/** Palavra serifada em caixa alta entre dois raminhos de louro, com cursiva embaixo. */
export const louro = (palavra: string, cursiva: string) => criar("louro", "elegante", `${palavra} ${cursiva}`, [campo("a", "Palavra", palavra), campo("b", "Cursiva", cursiva)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.serif, peso: 400, tam: 132, espaco: 12 };
  const t = (o.tam = caber(d, up(ler("a")), o, 900)), W = d.texto(up(ler("a")), o);
  ramo(d, -W / 2 - 66, 4, t * 1.75, -1, c.luz); ramo(d, W / 2 + 66, 4, t * 1.75, 1, c.luz);
  d.texto(ler("b"), { fonte: F.allura, peso: 400, tam: Math.max(120, t * 0.95), cor: c.luz, y: t * 0.5 + Math.max(120, t * 0.95) * 0.45 });
});

/** Cursiva atravessando uma moldura oval de linha fina. */
export const oval = (cursiva: string, legenda: string) => criar("oval", "elegante", `${cursiva} ${legenda}`, [campo("a", "Cursiva", cursiva), campo("b", "Legenda", legenda)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.vibes, peso: 400, tam: 190 };
  const t = (o.tam = caber(d, ler("a"), o, 980)), W = d.medir(ler("a"), o), g = d.ctx;
  girar(d, 0, 0, -5, () => { g.save(); g.lineWidth = 2.6; g.strokeStyle = c.luz; g.beginPath(); g.ellipse(0, 0, W / 2 - 6, t * 0.6, 0, 0, Math.PI * 2); g.stroke(); g.restore(); });
  d.texto(ler("a"), { ...o, y: -t * 0.04 });
  d.texto(up(ler("b")), { fonte: F.sora, peso: 500, tam: 38, espaco: 10, cor: SUAVE, y: t * 0.6 + 60 });
});

/** Cursiva em cima de uma cápsula em degradê dourado. */
export const capsulaOuro = (cursiva: string, texto: string) => criar("capsulaOuro", "elegante", `${cursiva} ${texto}`, [campo("a", "Cursiva", cursiva), campo("b", "Na cápsula", texto)], (d, ler, c) => {
  const ot: OpTexto = { fonte: F.sora, peso: 700, tam: 46, espaco: 6 }, s = up(ler("b"));
  const w = d.medir(s, ot) + 96, h = 92, y = 86, g = d.ctx;
  if (s.trim()) {
    const grad = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    grad.addColorStop(0, misturar(c.ac, BR, 0.55)); grad.addColorStop(0.5, c.ac); grad.addColorStop(1, misturar(c.ac, "#000000", 0.16));
    g.save(); g.fillStyle = grad; g.fill(new Path2D(capsula(0, y, w, h))); g.restore();
    semSombra(d, () => d.texto(s, { ...ot, y: y + 2, cor: c.sobre }));
  }
  const o: OpTexto = { fonte: F.allura, peso: 400, tam: 190 };
  o.tam = caber(d, ler("a"), o, 1000);
  d.texto(ler("a"), { ...o, y: -40 });
});

/** Palavra pesada na cor da paleta com uma cursiva branca atravessando por cima. */
export const sobreposta = (pesada: string, cursiva: string) => criar("sobreposta", "elegante", `${pesada} ${cursiva}`, [campo("a", "Palavra de fundo", pesada), campo("b", "Cursiva", cursiva)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.fraunces, peso: 800, tam: 210 }, s = up(ler("a"));
  const t = (o.tam = caber(d, s, o, 1150));
  const W = d.texto(s, { ...o, cor: c.luz });
  // a cursiva passa por cima da metade de baixo da palavra e sai pela direita; a sombra separa as duas
  const oc: OpTexto = { fonte: F.vibes, peso: 400, tam: Math.max(220, t * 1.3) };
  oc.tam = caber(d, ler("b"), oc, 900);
  girar(d, W * 0.12, t * 0.5, -6, () => d.texto(ler("b"), oc));
});

/** Palavra quebrada em sílabas empilhadas, serifada e bem espaçada, com um objeto pintado por cima.
    As sílabas vêm separadas por espaço ("AU DI ÊN CIA"). */
export const silabas = (partes: string, leitura: string, arq: string) => criar("silabas", "elegante", leitura, [campo("a", "Sílabas, separadas por espaço", partes)], (d, ler, c) => {
  const linhas = up(ler("a")).trim().split(/\s+/).slice(0, 5), o: OpTexto = { fonte: F.serif, peso: 400, tam: 150, espaco: 30 };
  const alt = o.tam! * 0.98, y0 = -((linhas.length - 1) * alt) / 2;
  let W = 0;
  linhas.forEach((l, i) => { W = Math.max(W, d.texto(l, { ...o, y: y0 + i * alt })); });
  d.traco(`M${-W / 2} ${y0 + (linhas.length - 1) * alt + alt * 0.62}H${-W / 2 + 90}`, c.luz, 3);
  objeto(d, arq, W / 2 + 120, y0 + alt * 0.15, 250, 10);
}, { imagens: [arq] });

/* ── CLEAN ───────────────────────────────────────────────────────────────── */

/** Cursiva em cima, palavra pesada embaixo. */
export const cursivaPesada = (cursiva: string, pesada: string) => criar("cursivaPesada", "clean", `${cursiva} ${pesada}`, [campo("a", "Cursiva", cursiva), campo("b", "Palavra", pesada)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.bric, peso: 800, tam: 176 };
  const t = (o.tam = caber(d, ler("b"), o, 1150)), W = d.texto(ler("b"), { ...o, y: t * 0.3 });
  girar(d, -W * 0.14, -t * 0.5, -4, () => d.texto(ler("a"), { fonte: F.allura, peso: 400, tam: t * 1.0, cor: c.luz }));
});

/** Palavra pesada com uma cápsula na cor da paleta embaixo. */
export const pesadaCapsula = (pesada: string, texto: string) => criar("pesadaCapsula", "clean", `${pesada} ${texto}`, [campo("a", "Palavra", pesada), campo("b", "Na cápsula", texto)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.sora, peso: 700, tam: 150 };
  const t = (o.tam = caber(d, ler("a"), o, 1150));
  d.texto(ler("a"), { ...o, y: -t * 0.3 });
  const ot: OpTexto = { fonte: F.sora, peso: 700, tam: 48 }, w = d.medir(ler("b"), ot) + 88, y = t * 0.3 + 60;
  if (ler("b").trim()) { forma(d, capsula(0, y, w, 92), c.ac); semSombra(d, () => d.texto(ler("b"), { ...ot, y: y + 2, cor: c.sobre })); }
});

/** Três linhas com pesos diferentes: miúda espaçada, pesada, cursiva. */
export const tresLinhas = (l1: string, l2: string, l3: string) => criar("tresLinhas", "clean", `${l1} ${l2} ${l3}`, [campo("a", "Linha miúda", l1), campo("b", "Palavra", l2), campo("c", "Cursiva", l3)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.fraunces, peso: 800, tam: 176 };
  const t = (o.tam = caber(d, ler("b"), o, 1100)), W = d.texto(ler("b"), o);
  d.texto(up(ler("a")), { fonte: F.sora, peso: 500, tam: 42, espaco: 10, x: -W / 2 + 6, y: -t * 0.5 - 34, ancora: "start", cor: SUAVE });
  d.texto(ler("c"), { fonte: F.vibes, peso: 400, tam: Math.max(110, t * 0.7), cor: c.luz, x: W / 2 + 10, y: t * 0.42 + Math.max(110, t * 0.7) * 0.42, ancora: "end" });
});

/** Uma palavra só em contorno e a outra cheia, coladas. */
export const contornoCheia = (vazada: string, cheia: string) => criar("contornoCheia", "clean", `${vazada} ${cheia}`, [campo("a", "Palavra em contorno", vazada), campo("b", "Palavra cheia", cheia)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.bric, peso: 800, tam: 176 }, a = up(ler("a")), b = up(ler("b"));
  // cada linha cabe sozinha na mesma largura (bloco justificado): palavra comprida não encolhe a curta
  const ta = caber(d, a, { ...o }, 900), tb = caber(d, b, { ...o }, 900), alvo = Math.min(Math.max(d.medir(a, { ...o, tam: ta }), d.medir(b, { ...o, tam: tb })), 900);
  const fa = Math.min(ta, (ta * alvo) / Math.max(1, d.medir(a, { ...o, tam: ta }))), fb = Math.min(tb, (tb * alvo) / Math.max(1, d.medir(b, { ...o, tam: tb })));
  contorno(d, a, { ...o, tam: fa, y: -fa * 0.46, w: 3 });
  d.texto(b, { ...o, tam: fb, y: fb * 0.46, cor: c.luz });
});

/** Texto apoiado numa linha que nasce de uma bolinha (marcação de foto). */
export const linhaBolinha = (texto: string, sub: string) => criar("linhaBolinha", "clean", `${texto} ${sub}`, [campo("a", "Texto", texto), campo("b", "Linha miúda", sub)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.sora, peso: 700, tam: 104 };
  const t = (o.tam = caber(d, ler("a"), o, 900)), W = d.medir(ler("a"), o), x0 = -W / 2 + 40;
  d.traco(`M${x0 - 150} ${t * 1.45}L${x0 - 30} ${t * 0.62}H${x0 + W}`, BR, 3);
  d.bola(x0 - 150, t * 1.45, 13, c.luz);
  d.texto(ler("a"), { ...o, x: x0, ancora: "start" });
  d.texto(ler("b"), { fonte: F.sora, peso: 500, tam: 44, x: x0, y: t * 0.62 + 48, ancora: "start", cor: SUAVE });
});

/** Pergunta em itálica dentro de uma moldura fina, com a etiqueta no vão de cima. */
export const moldura = (pergunta: string, etiqueta: string) => criar("moldura", "clean", `${pergunta} ${etiqueta}`, [campo("a", "Pergunta", pergunta), campo("b", "Etiqueta", etiqueta)], (d, ler, c) => {
  const linhas = quebrarLinhas(ler("a"), 17).slice(0, 3), o: OpTexto = { fonte: F.serif, peso: 400, italico: true, tam: 92 };
  const alt = 100, W = Math.max(...linhas.map((l) => d.medir(l, o)), 300) + 150, H = linhas.length * alt + 110;
  const oe: OpTexto = { fonte: F.sora, peso: 700, tam: 34, espaco: 8, cor: c.luz }, lw = d.medir(up(ler("b")), oe);
  const vao = lw ? lw / 2 + 26 : 0;
  d.traco(`M${-vao} ${-H / 2}H${-W / 2}V${H / 2}H${W / 2}V${-H / 2}H${vao}`, BR, 2.6);
  d.texto(up(ler("b")), { ...oe, y: -H / 2 });
  linhas.forEach((l, i) => d.texto(l, { ...o, y: -((linhas.length - 1) * alt) / 2 + i * alt + 4 }));
});

/** Ícone de traço fino do ofício ao lado da palavra, com linha miúda embaixo. */
export const palavraIcone = (ic: IconeTraco, palavra: string, sub: string) => criar("palavraIcone", "clean", `${palavra} ${sub}`, [campo("a", "Palavra", palavra), campo("b", "Linha miúda", sub)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.nunito, peso: 800, tam: 124 };
  const t = (o.tam = caber(d, ler("a"), o, 820)), W = d.medir(ler("a"), o), S = t * 1.45, total = S + 34 + W, x0 = -total / 2;
  icone(d, ic, x0 + S / 2, 0, S, c.luz, 5);
  d.texto(ler("a"), { ...o, x: x0 + S + 34, y: -t * 0.14, ancora: "start" });
  d.texto(up(ler("b")), { fonte: F.sora, peso: 500, tam: Math.max(36, t * 0.25), espaco: 6, x: x0 + S + 38, y: t * 0.36 + Math.max(36, t * 0.25) * 0.7, ancora: "start", cor: SUAVE });
});

/** Uma linha limpa e a outra com realce de marca-texto atrás. */
export const marcaTexto = (l1: string, l2: string) => criar("marcaTexto", "clean", `${l1} ${l2}`, [campo("a", "Linha de cima", l1), campo("b", "Linha com realce", l2)], (d, ler, c) => {
  const o1: OpTexto = { fonte: F.sora, peso: 700, tam: 88 };
  o1.tam = caber(d, ler("a"), o1, 1000);
  d.texto(ler("a"), { ...o1, y: -64 });
  const o2: OpTexto = { fonte: F.nunito, peso: 800, tam: 100 };
  o2.tam = caber(d, ler("b"), o2, 1000);
  const w = d.medir(ler("b"), o2), y = 50;
  forma(d, `M${-w / 2 - 28} ${y - 46}L${w / 2 + 36} ${y - 54}L${w / 2 + 24} ${y + 52}L${-w / 2 - 36} ${y + 46}Z`, c.ac);
  semSombra(d, () => d.texto(ler("b"), { ...o2, y: y + 2, cor: c.sobre }));
});

/** Cápsula escura tipo botão, com o ícone do ofício numa bolinha. */
export const botao = (ic: IconeTraco, texto: string) => criar("botao", "clean", texto, [campo("a", "Texto", texto)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.nunito, peso: 800, tam: 58 }, w = d.medir(ler("a"), o), H = 116, W = w + 168;
  forma(d, capsula(0, 0, W, H), ESCURO, 0.92);
  semSombra(d, () => {
    d.bola(-W / 2 + 58, 0, 40, c.ac);
    icone(d, ic, -W / 2 + 58, 0, 46, c.sobre, 4.5);
    d.texto(ler("a"), { ...o, x: -W / 2 + 116, y: 2, ancora: "start" });
  });
});

/** Frase serifada com aspas grandes na cor da paleta. */
export const aspas = (frase: string, autor: string) => criar("aspas", "clean", `${frase} ${autor}`, [campo("a", "Frase", frase), campo("b", "Assinatura", autor)], (d, ler, c) => {
  const linhas = quebrarLinhas(ler("a"), 20).slice(0, 3), o: OpTexto = { fonte: F.serif, peso: 400, tam: 86 }, alt = 96;
  const W = Math.max(...linhas.map((l) => d.medir(l, o)), 200), y0 = -((linhas.length - 1) * alt) / 2;
  d.texto("\u201C", { fonte: F.fraunces, peso: 800, tam: 300, cor: c.luz, x: -W / 2 - 20, y: y0 - 20, ancora: "end" });
  linhas.forEach((l, i) => d.texto(l, { ...o, x: -W / 2, y: y0 + i * alt, ancora: "start" }));
  const ya = y0 + linhas.length * alt + 4;
  if (ler("b").trim()) { d.traco(`M${-W / 2} ${ya}H${-W / 2 + 60}`, c.luz, 3); d.texto(up(ler("b")), { fonte: F.sora, peso: 500, tam: 36, espaco: 8, x: -W / 2 + 78, y: ya + 6, ancora: "start", cor: SUAVE }); }
});

/** Cartão creme de lembrete: objeto pintado à esquerda (saindo do cartão), frase à direita e rodapé miúdo. */
export const lembrete = (arq: string, frase: string, rodape: string) => criar("lembrete", "clean", `${frase} ${rodape}`, [campo("a", "Frase", frase), campo("b", "Rodapé", rodape)], (d, ler) => {
  const linhas = quebrarLinhas(ler("a"), 17).slice(0, 3), o: OpTexto = { fonte: F.nunito, peso: 800, tam: 54, cor: ESCURO }, alt = 62;
  const wt = Math.max(...linhas.map((l) => d.medir(l, o)), 260), W = wt + 330, H = Math.max(290, linhas.length * alt + 164), xt = -W / 2 + 270;
  forma(d, capsula(0, 0, W, H, 40), "#F8F1E4");
  objeto(d, arq, -W / 2 + 120, 0, 300, -6);
  semSombra(d, () => {
    const y0 = -((linhas.length - 1) * alt) / 2 - 32;
    linhas.forEach((l, i) => d.texto(l, { ...o, x: xt, y: y0 + i * alt, ancora: "start" }));
    d.traco(`M${xt} ${H / 2 - 72}H${W / 2 - 50}`, ESCURO, 2, { alfa: 0.25 });
    d.texto(up(ler("b")), { fonte: F.sora, peso: 700, tam: 28, espaco: 5, x: xt, y: H / 2 - 40, ancora: "start", cor: ESCURO, alfa: 0.7 });
  });
}, { imagens: [arq] });

/* ── DIVERTIDO ───────────────────────────────────────────────────────────── */

const PASTEIS = ["#FFD59E", "#BDEBDD", "#F9C4D8", "#D2C6F7", "#FFF0A3"];

/** Palavra gordinha, cada letra de uma cor pastel, meio dançando. */
export const pastel = (palavra: string, sub: string) => criar("pastel", "divertido", `${palavra} ${sub}`, [campo("a", "Palavra", palavra), campo("b", "Linha de baixo", sub)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.nunito, peso: 800, tam: 196 }, letras = [...ler("a")];
  const t = (o.tam = caber(d, ler("a"), o, 1050)), larg = letras.map((l) => d.medir(l, o)), total = larg.reduce((a, b) => a + b, 0);
  const tons = [misturar(c.luz, BR, 0.3), ...PASTEIS];
  let x = -total / 2, n = 0;
  letras.forEach((l, i) => {
    const w = larg[i] ?? 0;
    if (l.trim()) { girar(d, x + w / 2, (n % 2 ? 1 : -1) * t * 0.035, n % 2 ? 4 : -4, () => d.texto(l, { ...o, cor: tons[n % tons.length] })); n++; }
    x += w;
  });
  d.texto(ler("b"), { fonte: F.sora, peso: 700, tam: 48, y: t * 0.5 + 56 });
  d.brilho(total / 2 + 34, -t * 0.5, 30, BR);
});

/** Frase gordinha com sublinhado ondulado e uma carinha sorrindo no fim. */
export const ondulado = (l1: string, l2: string) => criar("ondulado", "divertido", `${l1} ${l2}`, [campo("a", "Frase", l1), campo("b", "Linha miúda", l2)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.nunito, peso: 800, tam: 130 };
  const t = (o.tam = caber(d, ler("a"), o, 950)), W = d.texto(ler("a"), { ...o, y: -30 });
  let onda = `M${-W / 2} ${t * 0.42}`;
  for (let x = -W / 2, i = 0; x < W / 2; x += 24, i++) onda += `q12 ${i % 2 ? 16 : -16} 24 0`;
  d.traco(onda, c.luz, 6);
  d.texto(ler("b"), { fonte: F.sora, peso: 500, tam: 46, y: t * 0.42 + 66, cor: SUAVE });
  carinha(d, W / 2 + 70, -34, t * 0.3, BR);
});

/** Frase em arco por cima de um objeto pintado, com palavra reta embaixo. */
export const arco = (noArco: string, arq: string, baixo: string) => criar("arco", "divertido", `${noArco} ${baixo}`, [campo("a", "Frase no arco", noArco), campo("b", "Palavra de baixo", baixo)], (d, ler, c) => {
  // a frase ocupa no máximo uns 250 graus do círculo e a palavra reta fica abaixo dele: uma não passa por cima da outra
  const R = 236, oa: OpTexto = { fonte: F.sora, peso: 700, tam: 50, espaco: 7 };
  oa.tam = caber(d, up(ler("a")), oa, R * 4.3);
  objeto(d, arq, 0, -40, 300);
  d.textoNoArco(up(ler("a")), 0, -30, R, -Math.PI / 2, oa);
  const o: OpTexto = { fonte: F.nunito, peso: 800, tam: 92, cor: c.luz };
  o.tam = caber(d, ler("b"), o, 700);
  d.texto(ler("b"), { ...o, y: 222 });
}, { imagens: [arq] });

/** Selo redondo de borda ondulada, frase em círculo e objeto pintado no meio. */
export const selo = (emCirculo: string, arq: string) => criar("selo", "divertido", emCirculo, [campo("a", "Frase em círculo", emCirculo)], (d, ler, c) => {
  const R = 258, n = 20;
  let borda = "";
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
    borda += `${i ? "" : `M${Math.cos(a0) * R} ${Math.sin(a0) * R}`}Q${Math.cos(am) * (R + 30)} ${Math.sin(am) * (R + 30)} ${Math.cos(a1) * R} ${Math.sin(a1) * R}`;
  }
  forma(d, `${borda}Z`, c.ac);
  semSombra(d, () => {
    d.bola(0, 0, R - 84, "#FFFFFF");
    const s = up(ler("a")), o: OpTexto = { fonte: F.sora, peso: 700, tam: 40, espaco: 6, cor: c.sobre };
    // frase curta fica no alto; frase comprida dá a volta inteira
    d.textoNoArco(s, 0, 0, R - 42, -Math.PI / 2, o);
    if (d.medir(s, o) < (R - 42) * 3.6) for (const a of [0.5, 0.42, 0.58]) d.brilho(Math.cos(a * Math.PI) * (R - 42), Math.sin(a * Math.PI) * (R - 42), a === 0.5 ? 16 : 10, c.sobre);
  });
  objeto(d, arq, 0, 0, 300);
}, { imagens: [arq] });

/** Balão de fala branco e largo, com o objeto pintado na ponta. O balão é nosso, genérico. */
export const balao = (texto: string, arq: string) => criar("balao", "divertido", texto, [campo("a", "Texto", texto)], (d, ler) => {
  const linhas = quebrarLinhas(ler("a"), 18).slice(0, 2), o: OpTexto = { fonte: F.nunito, peso: 800, tam: 60, cor: ESCURO }, alt = 68;
  const wt = Math.max(...linhas.map((l) => d.medir(l, o)), 220), W = wt + 330, H = linhas.length * alt + 78;
  forma(d, `${capsula(0, 0, W, H, Math.min(56, H / 2))}M${-W / 2 + 70} ${H / 2 - 4}L${-W / 2 + 50} ${H / 2 + 44}L${-W / 2 + 126} ${H / 2 - 4}Z`, "#FFFFFF");
  semSombra(d, () => linhas.forEach((l, i) => d.texto(l, { ...o, x: -W / 2 + 58, y: -((linhas.length - 1) * alt) / 2 + i * alt + 2, ancora: "start" })));
  objeto(d, arq, W / 2 - 96, -6, Math.max(230, H * 1.3), 8);
}, { imagens: [arq] });

/** Objeto pintado no meio de duas palavras pesadas ("dia [objeto] de"), com cursiva embaixo. */
export const objetoMeio = (antes: string, arq: string, depois: string, cursiva: string) => criar("objetoMeio", "divertido", `${antes} ${depois} ${cursiva}`, [campo("a", "Antes do objeto", antes), campo("b", "Depois do objeto", depois), campo("c", "Cursiva", cursiva)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.bric, peso: 800, tam: 176 };
  const bruto = d.medir(ler("a"), o) + d.medir(ler("b"), o) + o.tam! * 1.1;
  const t = (o.tam = bruto > 1100 ? (o.tam! * 1100) / bruto : o.tam!), S = t * 1.12, wa = d.medir(ler("a"), o), wb = d.medir(ler("b"), o), total = wa + S + wb;
  d.texto(ler("a"), { ...o, x: -total / 2, ancora: "start" });
  d.texto(ler("b"), { ...o, x: total / 2, ancora: "end" });
  objeto(d, arq, -total / 2 + wa + S / 2, -t * 0.04, S * 1.08);
  const oc: OpTexto = { fonte: F.vibes, peso: 400, tam: Math.max(124, t * 0.8), cor: c.luz };
  oc.tam = caber(d, ler("c"), oc, 900);
  girar(d, total * 0.12, t * 0.5 + oc.tam! * 0.4, -4, () => d.texto(ler("c"), oc));
}, { imagens: [arq] });

/** Cursiva em cima e a expressão principal por cima de uma pincelada colorida. */
export const pincelada = (cursiva: string, expressao: string) => criar("pincelada", "divertido", `${cursiva} ${expressao}`, [campo("a", "Cursiva", cursiva), campo("b", "Na pincelada", expressao)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.nunito, peso: 800, tam: 108 };
  o.tam = caber(d, ler("b"), o, 900);
  const w = d.medir(ler("b"), o), y = 48, h = o.tam! * 0.58;
  forma(d, `M${-w / 2 - 52} ${y - h * 0.7}L${-w / 2 - 30} ${y - h}L${w / 2 + 40} ${y - h * 1.06}L${w / 2 + 58} ${y - h * 0.5}L${w / 2 + 38} ${y - h * 0.36}L${w / 2 + 64} ${y + h * 0.2}L${w / 2 + 36} ${y + h * 0.96}L${-w / 2 - 44} ${y + h * 1.04}L${-w / 2 - 64} ${y + h * 0.5}L${-w / 2 - 40} ${y + h * 0.34}L${-w / 2 - 66} ${y - h * 0.14}Z`, c.ac);
  semSombra(d, () => d.texto(ler("b"), { ...o, y: y + 2, cor: c.sobre }));
  girar(d, -w * 0.16, y - h - 44, -4, () => d.texto(ler("a"), { fonte: F.vibes, peso: 400, tam: 104 }));
});

/** Cursiva acesa como neon na cor da paleta. */
export const neon = (texto: string, sub: string) => criar("neon", "divertido", `${texto} ${sub}`, [campo("a", "Texto", texto), campo("b", "Linha miúda", sub)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.vibes, peso: 400, tam: 200 }, g = d.ctx, e = escala(g);
  const t = (o.tam = caber(d, ler("a"), o, 1000));
  g.save();
  g.shadowColor = c.luz; g.shadowOffsetY = 0;
  g.shadowBlur = 34 * e; d.texto(ler("a"), { ...o, cor: c.luz });
  g.shadowBlur = 12 * e; d.texto(ler("a"), { ...o, cor: misturar(c.luz, BR, 0.82) });
  g.restore();
  d.texto(up(ler("b")), { fonte: F.sora, peso: 500, tam: 38, espaco: 10, y: t * 0.5 + 56, cor: SUAVE });
});

/** Letra gordinha só de contorno, com cursiva e brilhos. */
export const gordinha = (palavra: string, cursiva: string) => criar("gordinha", "divertido", `${palavra} ${cursiva}`, [campo("a", "Palavra", palavra), campo("b", "Cursiva", cursiva)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.nunito, peso: 800, tam: 210 }, s = up(ler("a"));
  const t = (o.tam = caber(d, s, o, 1050)), W = d.medir(s, o);
  contorno(d, s, { ...o, w: 6.5 });
  girar(d, W * 0.14, t * 0.56, -5, () => d.texto(ler("b"), { fonte: F.vibes, peso: 400, tam: Math.max(120, t * 0.6), cor: c.luz }));
  d.brilho(-W / 2 - 34, -t * 0.42, 30, c.luz); d.brilho(-W / 2 - 4, -t * 0.66, 13, BR);
  risquinhos(d, W / 2 + 10, -t * 0.36, 44, BR, 45);
});

/** Linha de cima e a palavra principal dentro de um rabisco oval, feito à mão. */
export const rabisco = (l1: string, palavra: string) => criar("rabisco", "divertido", `${l1} ${palavra}`, [campo("a", "Linha de cima", l1), campo("b", "Palavra no rabisco", palavra)], (d, ler, c) => {
  const o: OpTexto = { fonte: F.nunito, peso: 800, tam: 124 };
  o.tam = caber(d, ler("b"), o, 820);
  const w = d.medir(ler("b"), o), g = d.ctx, y = 44;
  d.texto(ler("a"), { fonte: F.sora, peso: 700, tam: 58, y: y - 150 });
  d.texto(ler("b"), { ...o, y });
  g.save(); g.lineWidth = 5; g.lineCap = "round"; g.strokeStyle = c.luz;
  g.beginPath(); g.ellipse(0, y, w / 2 + 56, 88, -0.04, 0.5, Math.PI * 2 + 0.2); g.stroke();
  g.beginPath(); g.ellipse(4, y + 2, w / 2 + 70, 80, 0.03, 0.2, Math.PI * 1.75); g.stroke();
  g.restore();
});

/** Bola chapada na cor da paleta com raios finos em volta, ícone do ofício e frase dentro. */
export const raios = (ic: IconeTraco, l1: string, l2: string) => criar("raios", "divertido", `${l1} ${l2}`, [campo("a", "Palavra", l1), campo("b", "Linha de baixo", l2)], (d, ler, c) => {
  const R = 206;
  d.bola(0, 0, R, c.ac);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2, r1 = R + 24, r2 = R + (i % 2 ? 50 : 72);
    d.traco(`M${Math.cos(a) * r1} ${Math.sin(a) * r1}L${Math.cos(a) * r2} ${Math.sin(a) * r2}`, BR, 4);
  }
  semSombra(d, () => {
    icone(d, ic, 0, -98, 96, c.sobre, 5);
    const o1: OpTexto = { fonte: F.nunito, peso: 800, tam: 70, cor: c.sobre };
    o1.tam = caber(d, up(ler("a")), o1, 340);
    d.texto(up(ler("a")), { ...o1, y: 12 });
    const o2: OpTexto = { fonte: F.sora, peso: 700, tam: 34, cor: c.sobre };
    o2.tam = caber(d, ler("b"), o2, 290);
    d.texto(ler("b"), { ...o2, y: 78 });
  });
});

/* ── Atalho dos arquivos de segmento ─────────────────────────────────────── */

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
/** Uma peça de lettering do catálogo. O nome e as palavras da busca saem da própria frase. */
export const lt = (id: string, l: Lettering, grupo?: string): FigNicho =>
  fig(id, l.leitura, `${semAcento(l.leitura)} lettering ${l.clima}`, l, grupo);
