/* ÍCONES DAS FIGURINHAS POR NICHO (Walter, 31/12/2026: "gastronomia, engenheiro,
   direito, médico..."). Todos desenhados aqui, do zero, numa grade de 100 x 100:
   nenhum vem de banco de ícones, emoji ou arte de terceiros.

   Cada ícone é uma lista de camadas "modo:caminho". O caminho é o `d` de um
   <path> de SVG (o canvas lê pelo Path2D). Modos:
     a  preenche com a cor de destaque da paleta, com contorno de tinta
     b  preenche de branco, com contorno
     t  preenche com o destaque clareado, com contorno
     i  preenche de tinta, sem contorno
     l  só o traço, na tinta          (l7 = traço de 7)
     la só o traço, no destaque       lb = traço branco
     d  destaque escurecido (sombra, volume)
     cores fixas, que não trocam com a paleta (comida e natureza têm cor própria):
       g cinza   c creme   m caramelo   e terracota   k marrom   o laranja
       v verde   r vermelho   y amarelo   z azul   p roxo
     maiúscula (A, B, T, D, G...): a mesma cor, sem contorno
   A cor não mora no ícone: quem pinta é a paleta, então toda figurinha troca
   de cor (inclusive pra cor da marca da pessoa) sem redesenhar nada. */
import type { Desenho } from "../nucleo/desenho";
import type { Paleta } from "../nucleo/tipos";

export const TINTA = "#1E1B1A";
/** Cores que não trocam com a paleta. */
const FIXAS: Record<string, string> = { g: "#D9D5CE", c: "#F6F0E1", m: "#DDA75F", e: "#C9683C", k: "#5B3A29", v: "#3FA35B", r: "#E5484D", y: "#FFC83D", o: "#F28C28", z: "#2F6FE0", p: "#6B2D8B" };

/* ── Ajudas de caminho (devolvem texto de <path>) ── */
const n = (v: number) => Math.round(v * 10) / 10;
/** Retângulo de cantos redondos. */
export const R = (x: number, y: number, w: number, h: number, r = 0) => r
  ? `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n(h - 2 * r)}a${r} ${r} 0 0 1 -${r} ${r}h-${n(w - 2 * r)}a${r} ${r} 0 0 1 -${r} -${r}v-${n(h - 2 * r)}a${r} ${r} 0 0 1 ${r} -${r}z`
  : `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h-${n(w)}z`;
/** Elipse (círculo quando só vem um raio). */
export const E = (cx: number, cy: number, rx: number, ry = rx) => `M${n(cx - rx)} ${n(cy)}a${rx} ${ry} 0 1 0 ${n(rx * 2)} 0a${rx} ${ry} 0 1 0 -${n(rx * 2)} 0z`;
/** Estrela de `pontas` pontas (ou explosão, com muitas). */
export function estrela(cx: number, cy: number, fora: number, dentro: number, pontas = 5, giro = -Math.PI / 2): string {
  let d = "";
  for (let i = 0; i < pontas * 2; i++) {
    const r = i % 2 ? dentro : fora, a = giro + (i * Math.PI) / pontas;
    d += `${i ? "L" : "M"}${n(cx + Math.cos(a) * r)} ${n(cy + Math.sin(a) * r)}`;
  }
  return `${d}z`;
}
const CORACAO = "M50 84C20 62 12 46 12 34a20 20 0 0 1 38 -8a20 20 0 0 1 38 8c0 12 -8 28 -38 50z";
const DENTE = "M50 28c-8 -8 -30 -10 -32 10c-2 16 6 24 8 36c2 10 4 16 9 16c7 0 4 -24 15 -24s8 24 15 24c5 0 7 -6 9 -16c2 -12 10 -20 8 -36c-2 -20 -24 -18 -32 -10z";
const GARRAFA = "M42 20h16v8c0 4 10 8 10 18v38a8 8 0 0 1 -8 8H40a8 8 0 0 1 -8 -8V46c0 -10 10 -14 10 -18z";
const TACA1 = "M18 14h28c0 22 -4 32 -14 32s-14 -10 -14 -32z", TACA2 = "M54 14h28c0 22 -4 32 -14 32s-14 -10 -14 -32z";

/** Engrenagem de `dentes` dentes. */
export function engrenagem(cx: number, cy: number, r: number, dentes: number): string {
  let d = "";
  const passo = (Math.PI * 2) / (dentes * 4);
  for (let i = 0; i < dentes * 4; i++) {
    const raio = i % 4 < 2 ? r : r * 0.76, a = i * passo - passo / 2;
    d += `${i ? "L" : "M"}${n(cx + Math.cos(a) * raio)} ${n(cy + Math.sin(a) * raio)}`;
  }
  return `${d}z`;
}
/** Tira girada em volta de um pino (leque de amostras). */
function tira(cx: number, cy: number, graus: number, w: number, h: number): string {
  const a = (graus * Math.PI) / 180, co = Math.cos(a), se = Math.sin(a);
  const pt = (x: number, y: number) => `${n(cx + x * co - y * se)} ${n(cy + x * se + y * co)}`;
  return `M${pt(-w / 2, 8)}L${pt(w / 2, 8)}L${pt(w / 2, -h)}L${pt(-w / 2, -h)}z`;
}
const COLETE = "M32 12h9l9 20l9 -20h9l14 12v60a4 4 0 0 1 -4 4H22a4 4 0 0 1 -4 -4V24z";
const CONE = "M41 12h18l20 66H21z";
const TACAV = "M30 10h40c2 26 -6 42 -20 42S28 36 30 10z";
const SQUEEZE = "M36 16h28v10l6 10v48a6 6 0 0 1 -6 6H36a6 6 0 0 1 -6 -6V36l6 -10z";
const COPO = "M26 28h48l-6 62H32z", COPOBAIXO = "M22 22h56l-6 68H28z", SOMBRINHA = "M6 46a44 34 0 0 1 88 0z";

export type Icone = string[];

export const I = {
  /* ── gerais ── */
  link: ["l8:M42 58L58 42", "l8:M46 34l8 -8a14 14 0 0 1 20 20l-8 8", "l8:M54 66l-8 8a14 14 0 0 1 -20 -20l8 -8"],
  chat: ["a:M20 20h60a10 10 0 0 1 10 10v32a10 10 0 0 1 -10 10H50L32 88V72H20a10 10 0 0 1 -10 -10V30a10 10 0 0 1 10 -10z", `B:${E(34, 46, 4.5)}${E(50, 46, 4.5)}${E(66, 46, 4.5)}`],
  calendario: [`b:${R(14, 22, 72, 66, 10)}`, "a:M14 42V32a10 10 0 0 1 10 -10h52a10 10 0 0 1 10 10v10z", "l:M32 13v15M68 13v15", `i:${E(34, 58, 4)}${E(50, 58, 4)}${E(66, 58, 4)}${E(34, 73, 4)}${E(50, 73, 4)}`],
  relogio: [`b:${E(50, 50, 38)}`, "l6:M50 28v22l15 10", `A:${E(50, 50, 5)}`],
  pin: ["a:M50 92C50 92 20 60 20 40a30 30 0 0 1 60 0C80 60 50 92 50 92z", `b:${E(50, 40, 11)}`],
  megafone: ["b:M30 56l6 28h13l-6 -28z", "a:M18 40h14l34 -20v58L32 58H18a6 6 0 0 1 -6 -6v-6a6 6 0 0 1 6 -6z", "l:M32 40v18", "l:M76 38a16 16 0 0 1 0 22M84 28a30 30 0 0 1 0 42"],
  check: [`a:${E(50, 50, 38)}`, "lb9:M32 51l12 12l24 -26"],
  coracao: [`a:${CORACAO}`, "lb5:M26 34a10 10 0 0 1 9 -9"],
  estrela: [`a:${estrela(50, 53, 41, 18)}`],
  lampada: ["a:M50 10a28 28 0 0 1 16 51v9H34v-9A28 28 0 0 1 50 10z", `b:${R(36, 70, 28, 14, 5)}`, "l:M43 92h14", "l4:M42 46l8 8l8 -8"],
  prancheta: [`b:${R(20, 16, 60, 74, 8)}`, `a:${R(36, 8, 28, 16, 6)}`, "l:M32 42h36M32 56h36M32 70h22"],
  play: [`a:${R(10, 22, 80, 56, 16)}`, "b:M42 36v28l24 -14z"],
  caixa: ["a:M14 34l36 -16l36 16v38l-36 16l-36 -16z", "l:M14 34l36 16l36 -16M50 50v38", "lb5:M31 26l36 16"],
  pergunta: [`a:${E(50, 50, 38)}`, "lb8:M38 40a12 12 0 1 1 18 10c-4 3 -6 5 -6 9", `B:${E(50, 73, 5)}`],
  raio: ["a:M56 8L22 54h22l-6 38l40 -50H54z"],
  presente: [`a:${R(14, 40, 72, 48, 6)}`, "t:M50 28c-6 -16 -26 -14 -22 -2c2 5 12 4 22 2zM50 28c6 -16 26 -14 22 -2c-2 5 -12 4 -22 2z", `a:${R(10, 28, 80, 14, 4)}`, "lb7:M50 30v56"],
  sacola: ["a:M22 34h56l6 54H16z", "l:M36 44V28a14 14 0 0 1 28 0v16"],

  /* ── gastronomia ── */
  prato: [`b:${E(52, 52, 25)}`, `t:${E(52, 52, 14)}`, "l:M8 20v16a7 7 0 0 0 14 0V20M15 20v64", "l:M92 84V20c-8 6 -9 26 0 32"],
  xicara: ["a:M20 44h48v18a22 22 0 0 1 -22 22h-4a22 22 0 0 1 -22 -22z", "l:M68 50h6a10 10 0 0 1 0 20h-7", "l:M14 92h60", "l4:M34 34c-4 -6 4 -10 0 -16M52 34c-4 -6 4 -10 0 -16"],
  cupcake: ["b:M24 52h52l-8 38H32z", "l3:M41 58l2 28M50 58v28M59 58l-2 28", "a:M24 52a14 14 0 0 1 8 -22a18 18 0 0 1 36 0a14 14 0 0 1 8 22z", `t:${E(50, 11, 6)}`],
  pizza: ["a:M50 92L16 24a60 60 0 0 1 68 0z", "t:M16 24a60 60 0 0 1 68 0l-6 12a48 48 0 0 0 -56 0z", `B:${E(42, 48, 6)}${E(59, 54, 5)}${E(50, 70, 5)}`],
  chapeu: ["b:M30 56a16 16 0 0 1 -2 -30a22 22 0 0 1 44 0a16 16 0 0 1 -2 30z", "a:M30 56h40v22a4 4 0 0 1 -4 4H34a4 4 0 0 1 -4 -4z", "l3:M42 40v10M58 40v10"],
  bolo: ["l:M10 88h80", `a:${R(18, 54, 64, 34, 6)}`, "b:M18 64v-4a6 6 0 0 1 6 -6h52a6 6 0 0 1 6 6v4c-5 8 -11 8 -16 0c-5 8 -11 8 -16 0c-5 8 -11 8 -16 0c-5 8 -11 8 -16 0z", `t:${R(46, 30, 8, 24, 2)}`, "a:M50 10c7 7 6 16 0 16c-6 0 -7 -9 0 -16z"],

  /* ── saúde ── */
  estetoscopio: ["l6:M30 12v26a18 18 0 0 0 36 0V12", `i:${E(30, 12, 5)}${E(66, 12, 5)}`, "l6:M48 56v10a16 16 0 0 0 32 0v-5", `a:${E(80, 50, 10)}`],
  coracaoPulso: [`a:${CORACAO}`, "lb6:M14 48h20l6 -12l10 24l8 -18l4 6h24"],
  capsula: ["a:M30 34h20v32H30a16 16 0 0 1 0 -32z", "b:M50 34h20a16 16 0 0 1 0 32H50z", "lb4:M26 44a8 8 0 0 1 6 -4"],
  maleta: ["l:M36 30v-8a6 6 0 0 1 6 -6h16a6 6 0 0 1 6 6v8", `b:${R(12, 30, 76, 56, 10)}`, "A:M44 43h12v9h9v12h-9v9H44v-9h-9V52h9z"],
  tela: [`b:${R(10, 16, 80, 56, 8)}`, "l:M36 88h28M50 72v16", `a:${E(50, 36, 9)}`, "a:M32 66a18 16 0 0 1 36 0z"],

  /* ── odontologia ── */
  dente: [`b:${DENTE}`, "la5:M28 38c2 -6 8 -9 13 -9"],
  escova: [`a:${R(8, 54, 84, 14, 7)}`, `b:${R(58, 30, 30, 24, 4)}`, "l3:M66 32v20M73 32v20M80 32v20", `A:${estrela(30, 30, 12, 4.5, 4)}`],
  aparelho: [`b:${DENTE}`, "l4:M14 50h72", `a:${R(40, 42, 20, 16, 3)}`],

  /* ── nutrição ── */
  maca: ["a:M50 30c-10 -8 -32 -4 -32 22c0 20 14 36 24 36c4 0 6 -2 8 -2s4 2 8 2c10 0 24 -16 24 -36c0 -26 -22 -30 -32 -22z", "l:M50 30c0 -8 2 -14 8 -18", "t:M58 22c2 -10 14 -12 20 -10c0 8 -8 16 -20 10z"],
  bowl: ["t:M24 50c-2 -14 10 -22 20 -16c4 -10 20 -10 24 0c10 -4 18 6 12 16z", `b:${E(64, 40, 7)}`, "a:M12 50h76a38 38 0 0 1 -76 0z", "l:M38 90h24"],
  garrafa: [`a:${R(40, 8, 20, 12, 3)}`, `B:${GARRAFA}`, "T:M32 56h36v28a8 8 0 0 1 -8 8H40a8 8 0 0 1 -8 -8z", `l:${GARRAFA}`],
  folha: ["a:M16 84C16 40 40 14 84 14C84 58 60 84 16 84z", "l4:M16 84L62 38M36 64V46M36 64H54"],

  /* ── direito ── */
  balanca: ["l6:M50 16v64", `a:${R(30, 80, 40, 10, 4)}`, "l6:M18 28h64", `a:${E(50, 16, 6)}`, "l3:M22 28L10 56M22 28L34 56M78 28L66 56M78 28L90 56", "a:M8 56h28a14 14 0 0 1 -28 0z", "a:M64 56h28a14 14 0 0 1 -28 0z"],
  martelo: ["l9:M44 40l36 38", `a:${R(14, 16, 46, 28, 6)}`, "l3:M25 16v28M49 16v28", `b:${R(8, 82, 46, 10, 4)}`],
  livro: ["b:M50 26c-10 -8 -24 -8 -36 -4v56c12 -4 26 -4 36 4z", "t:M50 26c10 -8 24 -8 36 -4v56c-12 -4 -26 -4 -36 4z", "l3:M23 38c6 -2 13 -2 19 1M23 50c6 -2 13 -2 19 1M23 62c6 -2 13 -2 19 1"],
  coluna: ["a:M50 10L90 36H10z", `b:${R(20, 40, 12, 36, 2)}${R(44, 40, 12, 36, 2)}${R(68, 40, 12, 36, 2)}`, `a:${R(10, 76, 80, 12, 3)}`],
  pasta: ["l:M36 30v-8a6 6 0 0 1 6 -6h16a6 6 0 0 1 6 6v8", `a:${R(10, 30, 80, 56, 8)}`, "l:M10 56h80", `b:${R(43, 49, 14, 14, 3)}`],

  /* ── engenharia e arquitetura ── */
  capacete: ["a:M16 62a34 34 0 0 1 68 0z", "l:M42 30v32M58 30v32", `a:${R(8, 62, 84, 13, 6)}`],
  compasso: ["l6:M47 22L28 86M53 22L72 86", "l4:M37 56h26", `a:${E(50, 16, 8)}`, "l3:M20 74a42 42 0 0 0 60 0"],
  planta: [`b:${R(12, 16, 76, 68, 4)}`, "T:M50 18h36v32H50z", "l:M12 50h30M54 50h34M50 16v20M50 64v20M30 50v34", "l3:M42 50a12 12 0 0 1 12 -12"],
  regua: ["a:M14 86V16l70 70z", "b:M30 72V48l24 24z", "l3:M14 34h8M14 50h8M14 66h8"],

  /* ── beleza e estética ── */
  batom: [`b:${R(36, 46, 28, 16, 2)}`, `a:${R(32, 60, 36, 30, 4)}`, "a:M40 46V24l20 -12v34z"],
  esmalte: [`i:${R(38, 10, 24, 38, 5)}`, `a:${R(26, 46, 48, 44, 10)}`, "lb5:M36 58v16"],
  tesoura: ["l6:M30 64L74 14M70 64L26 14", `a:${E(26, 74, 13)}`, `a:${E(74, 74, 13)}`, `B:${E(26, 74, 5.5)}${E(74, 74, 5.5)}`, `i:${E(50, 41, 3.5)}`],
  espelho: [`a:${R(44, 62, 12, 30, 5)}`, `a:${E(50, 38, 28)}`, `b:${E(50, 38, 19)}`, "l3:M41 36l9 -9"],
  secador: ["b:M34 44h16l-4 44H38z", "a:M14 30a16 16 0 0 1 16 -16h34l22 -4v40l-22 -4H30a16 16 0 0 1 -16 -16z", "l:M64 14v32"],

  /* ── fitness ── */
  halter: ["l8:M30 50h40", `t:${R(8, 36, 11, 28, 4)}${R(81, 36, 11, 28, 4)}`, `a:${R(18, 26, 14, 48, 5)}${R(68, 26, 14, 48, 5)}`],
  cronometro: [`a:${R(42, 8, 16, 12, 3)}`, "l:M76 28l6 -6", `b:${E(50, 56, 32)}`, "l6:M50 56l12 -15", `i:${E(50, 56, 4.5)}`],
  tenis: ["a:M10 72V52c0 0 10 4 18 -2l10 -14c4 6 10 12 22 16l20 6c8 2 10 8 10 14z", `b:${R(8, 70, 84, 13, 6)}`, "l3:M38 48l8 6M45 41l8 6"],

  /* ── moda ── */
  cabide: ["l:M50 36v-8a8 8 0 1 0 -8 -8", "a:M50 36L88 64a6 6 0 0 1 -4 10H16a6 6 0 0 1 -4 -10z", "b:M50 48L72 64H28z"],
  vestido: ["a:M38 12l4 14h16l4 -14l6 4l-6 22l18 50H20l18 -50l-6 -22z", "l:M38 38h24"],
  camiseta: ["a:M36 14c4 8 24 8 28 0l24 10l-8 20l-12 -4v48H32V40l-12 4l-8 -20z"],

  /* ── imobiliário ── */
  casa: [`b:${R(64, 18, 11, 22)}`, "b:M18 46h64v40a4 4 0 0 1 -4 4H22a4 4 0 0 1 -4 -4z", "a:M50 12L92 48H8z", "a:M42 90V66a4 4 0 0 1 4 -4h8a4 4 0 0 1 4 4v24z"],
  chave: ["l8:M48 50h42M74 50v14M88 50v10", `a:${E(30, 50, 21)}`, `b:${E(24, 50, 6.5)}`],
  predio: [`b:${R(22, 12, 56, 78, 4)}`, `A:${R(32, 24, 11, 11)}${R(57, 24, 11, 11)}${R(32, 43, 11, 11)}${R(57, 43, 11, 11)}`, "a:M42 90V66h16v24z", "l:M10 90h80"],

  /* ── pet ── */
  pata: ["a:M50 50c-14 0 -24 12 -24 23c0 8 6 13 12 13c5 0 8 -2 12 -2s7 2 12 2c6 0 12 -5 12 -13c0 -11 -10 -23 -24 -23z", `a:${E(19, 42, 8, 11)}`, `a:${E(38, 23, 8, 11)}`, `a:${E(62, 23, 8, 11)}`, `a:${E(81, 42, 8, 11)}`],
  osso: ["b:M30 40a10 10 0 1 0 -10 12a10 10 0 1 0 10 12h40a10 10 0 1 0 10 -12a10 10 0 1 0 -10 -12z"],
  cachorro: ["b:M50 18c18 0 28 12 28 30c0 22 -12 38 -28 38s-28 -16 -28 -38c0 -18 10 -30 28 -30z", "a:M26 22c-14 2 -18 24 -10 40l12 -12z", "a:M74 22c14 2 18 24 10 40l-12 -12z", `i:${E(39, 46, 4.5)}${E(61, 46, 4.5)}`, "i:M43 59h14l-7 8z", "l3:M50 67v5M41 73c4 5 14 5 18 0"],
  gato: ["a:M18 14l16 14a30 30 0 0 1 32 0l16 -14v36a32 32 0 0 1 -64 0z", `i:${E(38, 48, 4.5)}${E(62, 48, 4.5)}`, "B:M45 58h10l-5 6z", "l3:M30 60H14M30 66l-14 6M70 60h16M70 66l14 6", "l3:M50 64v4M44 71c3 3 9 3 12 0"],

  /* ── educação ── */
  capelo: ["b:M24 48v20c8 10 44 10 52 0V48L50 61z", "a:M50 20L94 40L50 60L6 40z", "l:M86 44v20", `a:${E(86, 70, 6)}`],
  lapis: ["a:M70 12l18 18L36 82l-18 -18z", "b:M18 64l18 18l-24 6z", "l:M60 22l18 18", "i:M12 88l9 -2l-7 -7z"],
  certificado: [`b:${R(12, 14, 76, 56, 6)}`, "l3:M26 30h48M26 42h30", "a:M57 76l-5 18l14 -7l14 7l-5 -18z", `a:${E(66, 66, 14)}`],

  /* ── psicologia e bem-estar ── */
  vaso: ["l:M50 56V30", "t:M50 42c-4 -14 -18 -18 -27 -16c0 12 11 20 27 16z", "t:M50 30c2 -14 16 -20 27 -18c0 12 -9 22 -27 18z", "a:M31 62h38l-5 28H36z", `a:${R(26, 54, 48, 10, 3)}`],
  sol: ["l6:M50 8v11M50 81v11M8 50h11M81 50h11M21 21l8 8M71 71l8 8M79 21l-8 8M29 71l-8 8", `a:${E(50, 50, 21)}`],
  conversa: ["a:M16 14h44a8 8 0 0 1 8 8v24a8 8 0 0 1 -8 8H36L22 66V54h-6a8 8 0 0 1 -8 -8V22a8 8 0 0 1 8 -8z", "b:M50 44h34a8 8 0 0 1 8 8v20a8 8 0 0 1 -8 8h-4v12L66 80H50a8 8 0 0 1 -8 -8V52a8 8 0 0 1 8 -8z"],

  /* ── contabilidade e finanças ── */
  calculadora: [`a:${R(20, 8, 60, 84, 10)}`, `b:${R(30, 18, 40, 18, 4)}`, `B:${E(36, 52, 5)}${E(50, 52, 5)}${E(64, 52, 5)}${E(36, 66, 5)}${E(50, 66, 5)}${E(64, 66, 5)}${E(36, 80, 5)}${E(50, 80, 5)}${E(64, 80, 5)}`],
  grafico: [`a:${R(26, 58, 13, 28)}`, `t:${R(46, 42, 13, 44)}`, `a:${R(66, 24, 13, 62)}`, "l6:M14 12v74h74"],
  cofrinho: ["l8:M32 78v12M62 78v12", `b:${E(54, 13, 9)}`, "a:M24 44l-2 -16l15 8z", `a:${E(48, 58, 34, 25)}`, `t:${R(74, 50, 16, 17, 7)}`, "l:M44 39h20", `i:${E(64, 53, 3.5)}`, "l3:M14 58c-7 -1 -8 -10 -1 -11"],
  moeda: [`a:${E(50, 50, 38)}`, "lb6:M60 39c-4 -7 -20 -7 -20 4c0 10 20 6 20 16c0 10 -17 10 -22 3M50 25v50"],

  /* ── fotografia e audiovisual ── */
  camera: ["a:M34 30l6 -14h20l6 14z", `a:${R(8, 28, 84, 58, 10)}`, `b:${E(50, 57, 19)}`, `t:${E(50, 57, 9)}`, `B:${R(70, 37, 12, 7, 2)}`],
  claquete: [`b:${R(10, 38, 80, 50, 6)}`, `a:${R(10, 20, 80, 18, 3)}`, "l:M28 20l-9 18M48 20l-9 18M68 20l-9 18M88 22l-8 16", "l3:M22 56h30M22 70h20"],
  microfone: [`a:${R(36, 8, 28, 50, 14)}`, "l3:M36 26h28M36 38h28", "l:M24 46a26 26 0 0 0 52 0M50 72v16M34 90h32"],

  /* ── eventos e casamento ── */
  aliancas: [`l14:${E(37, 60, 22)}`, `la8:${E(37, 60, 22)}`, `l14:${E(63, 60, 22)}`, `la8:${E(63, 60, 22)}`, "b:M37 36l-10 -11l5 -9h10l5 9z"],
  tacas: [`B:${TACA1}`, "T:M19 28h26c-1 12 -5 18 -13 18s-12 -6 -13 -18z", `l:${TACA1}`, "l:M32 46v38M20 86h24", `B:${TACA2}`, "T:M55 28h26c-1 12 -5 18 -13 18s-12 -6 -13 -18z", `l:${TACA2}`, "l:M68 46v38M56 86h24", "l3:M50 2v8M46 6h8"],
  baloes: ["l3:M34 58c-2 10 6 16 8 32M64 54c2 12 -10 18 -12 36", `a:${E(34, 36, 18, 22)}`, `t:${E(64, 32, 18, 22)}`],
  envelope: [`b:${R(8, 24, 84, 58, 8)}`, "l:M11 28l39 30l39 -30", "a:M50 76c-9 -6 -12 -11 -12 -15a6.5 6.5 0 0 1 12 -3a6.5 6.5 0 0 1 12 3c0 4 -3 9 -12 15z"],
  /* ════ Objetos com mais capricho (Walter, 31/12/2026: cartelas de adesivo de profissão) ════ */
  /* ── obra ── */
  capaceteObra: ["a:M16 64C16 40 30 24 50 24S84 40 84 64z", "D:M60 26C74 31 84 45 84 64H70C70 48 67 36 60 26z", "l:M16 64C16 40 30 24 50 24S84 40 84 64", "a:M43 22a3 3 0 0 1 3 -3h8a3 3 0 0 1 3 3v42H43z", "a:M8 64h84a4 4 0 0 1 4 4v3a7 7 0 0 1 -7 7H11a7 7 0 0 1 -7 -7v-3a4 4 0 0 1 4 -4z", "lb4:M25 50c2 -8 6 -13 11 -17"],
  colete: [`a:${COLETE}`, "G:M19 50h62v9H19zM19 68h62v9H19z", "l3:M50 32v56", `l:${COLETE}`],
  cone: [`a:${CONE}`, "B:M36 30h28l4 13H32zM28 56h44l3 11H25z", `l:${CONE}`, `i:${R(8, 76, 84, 14, 5)}`],
  trena: ["b:M56 60h38v14H56z", "l3:M66 60v6M74 60v8M82 60v6", "l:M94 56v22", `a:${R(8, 14, 62, 66, 13)}`, `b:${E(39, 45, 18)}`, `d:${E(39, 45, 8)}`, "l3:M20 70h14"],
  guindaste: ["l5:M30 90V22M42 90V22", "l3:M30 34l12 10l-12 10l12 10l-12 10l12 10", "l5:M6 22h90", "l3:M36 6L10 22M36 6L84 22", "l5:M36 6v16", `i:${R(6, 22, 14, 14, 2)}`, `a:${R(26, 22, 20, 16, 3)}`, "l3:M78 22v24", `a:${R(69, 46, 18, 14, 2)}`, `i:${R(18, 88, 36, 7, 2)}`],
  engrenagens: [`a:${engrenagem(38, 40, 32, 8)}`, `b:${E(38, 40, 11)}`, `d:${engrenagem(73, 72, 21, 6)}`, `b:${E(73, 72, 7)}`],
  chaveBoca: ["l17:M30 70L62 38", "la9:M30 70L62 38", `a:${E(72, 28, 19)}`, `b:${estrela(72, 28, 10, 10, 3)}`, `a:${E(24, 76, 14)}`, `b:${E(24, 76, 6)}`],
  nivel: [`a:${R(6, 36, 88, 28, 6)}`, `b:${R(36, 42, 28, 16, 8)}`, `i:${E(54, 50, 4.5)}`, "l3:M44 42v16M56 42v16M16 44v12M84 44v12"],
  plantaRolo: ["a:M8 26h70v54H8z", "lb3:M18 38h28v18H18zM46 46h18v24H30V56M18 70h6", "d:M70 20a9 9 0 0 1 18 0v62a9 9 0 0 1 -18 0z", `b:${E(79, 20, 9, 5)}`],
  /* ── arquitetura ── */
  compassoArq: ["l5:M50 2v8", "l8:M47 24L26 82M53 24L74 78", "l4:M37 54h26", `a:${E(50, 18, 9)}`, "a:M70 74l9 3l-3 14z", "l3:M26 82v10", "la4:M12 80a46 46 0 0 0 52 14"],
  maquete: ["g:M4 76l46 -12l46 12l-46 16z", "b:M18 50l18 -22l18 20v32l-36 -8z", "t:M54 48l30 -8v28l-30 12z", "a:M36 28l30 -8l18 20l-30 8z", "a:M28 62l10 2v15l-10 -2.3z", "b:M62 53l14 -3.6v10l-14 3.6z"],
  leque: [`g:${tira(50, 82, -54, 22, 66)}`, `t:${tira(50, 82, -27, 22, 66)}`, `a:${tira(50, 82, 0, 22, 66)}`, `d:${tira(50, 82, 27, 22, 66)}`, `i:${tira(50, 82, 54, 22, 66)}`, `b:${E(50, 82, 4)}`],
  mesaDesenho: ["l5:M28 66L20 92M72 54l8 38M14 92h72", "b:M8 64L86 34l4 11L12 75z", "a:M28 52l34 -13l3 8l-34 13z", "l4:M90 36V16L68 8", "a:M54 2l18 5l-6 15l-17 -6z"],
  caneca: ["l4:M34 24c-4 -6 4 -9 0 -15M50 24c-4 -6 4 -9 0 -15", "l6:M66 44h8a10 10 0 0 1 0 22h-8", "a:M22 34h44v40a12 12 0 0 1 -12 12H34a12 12 0 0 1 -12 -12z", "lb4:M31 44v22"],
  notebook: [`i:${R(16, 18, 68, 48, 6)}`, `b:${R(21, 23, 58, 38, 2)}`, "la3:M32 54V40l10 -8l10 8v14zM52 54h14V42", "g:M6 70h88l-6 10a4 4 0 0 1 -3 2H15a4 4 0 0 1 -3 -2z", "l3:M42 75h16"],
  lapiseira: ["l15:M30 70L74 26", "la8:M30 70L74 26", "i:M14 86l6 -18l12 12z", `i:${E(79, 21, 7)}`, "l4:M62 22l16 16"],
  tuboProjeto: ["l4:M66 26c16 6 18 40 0 54", `a:${R(34, 16, 32, 72, 6)}`, `d:${R(30, 8, 40, 14, 5)}`, "lb4:M43 30v44"],
  /* ── comida e bebida ── */
  panela: ["l4:M36 22c-4 -6 4 -9 0 -15M50 22c-4 -6 4 -9 0 -15M64 22c-4 -6 4 -9 0 -15", "l6:M18 54H8M82 54h10", "a:M18 46h64v26a12 12 0 0 1 -12 12H30a12 12 0 0 1 -12 -12z", "b:M14 34h72a4 4 0 0 1 4 4v8H10v-8a4 4 0 0 1 4 -4z", `i:${E(50, 30, 5)}`],
  scooter: ["a:M14 58h34v10h12l8 -40h10l4 28c7 4 11 10 12 20H14z", `b:${R(8, 30, 30, 28, 4)}`, "la4:M16 44h14", "l5:M62 28h18", `i:${R(42, 50, 18, 8, 3)}`, `i:${E(24, 78, 12)}`, `b:${E(24, 78, 5)}`, `i:${E(78, 78, 12)}`, `b:${E(78, 78, 5)}`],
  croissant: ["m:M10 62c2 -26 22 -44 40 -44s38 18 40 44c-8 6 -16 4 -20 -4c-4 -12 -10 -18 -20 -18s-16 6 -20 18c-4 8 -12 10 -20 4z", "l3:M38 21l-3 22M62 21l3 22M21 38l12 13M79 38l-12 13"],
  moka: ["l5:M70 26h10v16h-8", "a:M34 48h32l8 40H26z", "g:M30 20h40l-4 28H34z", "i:M28 20l22 -11l22 11z", `i:${E(50, 7, 4)}`, "l3:M33 48h34"],
  copoViagem: ["b:M28 30h44l-6 60H34z", "a:M30 48h40l-2.5 24h-35z", `i:${R(22, 20, 56, 12, 4)}`, `i:${R(30, 12, 40, 10, 3)}`],
  hamburguer: ["m:M14 44a36 28 0 0 1 72 0z", "lb3:M34 28h4M50 22h4M62 30h4", "v:M10 44h80v6c-6 8 -10 0 -16 6s-10 -4 -16 2s-10 -4 -16 2s-10 -6 -16 0s-10 -2 -16 -10z", `k:${R(12, 58, 76, 12, 6)}`, "y:M12 56h76l-14 8l-10 -6l-10 8l-10 -8H12z", "m:M14 74h72v6a10 10 0 0 1 -10 10H24a10 10 0 0 1 -10 -10z"],
  tacaVinho: [`B:${TACAV}`, "A:M31 28h38c-1 14 -8 24 -19 24s-18 -10 -19 -24z", `l:${TACAV}`, "l5:M50 52v34M34 88h32"],
  drinque: ["l3:M60 6L44 40", "b:M14 18h72L50 58z", "A:M25 30h50L50 56z", "l:M14 18h72L50 58z", "l5:M50 58v28M34 88h32", `v:${E(76, 18, 11)}`, "lb3:M76 9v18M67 18h18"],
  cerveja: ["l6:M66 42h8a8 8 0 0 1 8 8v14a8 8 0 0 1 -8 8h-8", "y:M22 30h44v52a6 6 0 0 1 -6 6H28a6 6 0 0 1 -6 -6z", "lb4:M34 50v26M48 50v26", "b:M18 30a10 10 0 0 1 10 -12a12 12 0 0 1 22 -2a10 10 0 0 1 18 6a8 8 0 0 1 2 14c-2 6 -10 6 -12 0H30c-2 8 -12 8 -12 -6z"],
  pao: ["m:M10 60c0 -22 18 -38 40 -38s40 16 40 38v14a8 8 0 0 1 -8 8H18a8 8 0 0 1 -8 -8z", "l4:M30 36l8 14M47 31l8 14M64 36l8 14"],
  donut: [`m:${E(50, 50, 39)}`, "a:M50 15c20 0 34 14 34 32c0 8 -6 6 -10 12s-8 -2 -14 4s-10 -4 -16 0s-10 -6 -16 -2s-12 -4 -12 -14c0 -18 14 -32 34 -32z", `b:${E(50, 48, 11)}`, "lb3:M30 36l4 4M64 30l4 -3M70 48l5 2M36 54l-4 3M50 27h6"],
  cloche: ["b:M14 68a36 36 0 0 1 72 0z", `i:${E(50, 28, 5)}`, `a:${R(6, 68, 88, 11, 5)}`, "l4:M28 56a24 24 0 0 1 14 -18"],
  sacolaDelivery: ["l4:M36 30c0 -18 28 -18 28 0", "m:M22 30h56l6 58H16z", "a:M50 74c-9 -6 -13 -11 -13 -16a7 7 0 0 1 13 -3a7 7 0 0 1 13 3c0 5 -4 10 -13 16z"],
  cafeGelado: ["l4:M60 4L50 30", `B:${COPO}`, "K:M29 48h42l-4 42H33z", "lb3:M40 58h8v8h-8zM54 68h8v8h-8z", `l:${COPO}`, `b:${R(20, 20, 60, 10, 4)}`],
  /* ── academia ── */
  kettlebell: ["l9:M34 40c-10 -24 42 -24 32 0", `a:${E(50, 62, 30)}`, "lb5:M31 58a20 20 0 0 1 10 -13"],
  squeeze: [`i:${R(42, 6, 16, 10, 3)}`, `a:${SQUEEZE}`, "B:M30 50h40v18H30z", `l:${SQUEEZE}`],
  biceps: ["a:M14 78c0 -10 6 -16 16 -18l10 -30c2 -10 14 -14 22 -8l6 6c4 4 2 10 -2 12l-8 2c-2 6 -2 10 0 14c12 -8 30 -2 30 14c0 12 -10 18 -24 18H24c-6 0 -10 -4 -10 -10z", "l3:M52 60c7 2 11 7 12 13M40 30l10 4"],
  anilha: [`i:${E(50, 50, 40)}`, `lb3:${E(50, 50, 32)}`, `a:${E(50, 50, 21)}`, `b:${E(50, 50, 7)}`],
  coqueteleira: [`i:${R(42, 4, 14, 9, 2)}`, `i:${R(30, 12, 40, 14, 4)}`, "a:M32 26h36l-4 62a4 4 0 0 1 -4 4H40a4 4 0 0 1 -4 -4z", "lb3:M41 44h8M41 56h8M41 68h8"],
  whey: [`i:${R(26, 8, 48, 15, 4)}`, `a:${R(22, 23, 56, 68, 8)}`, "B:M22 44h56v28H22z", "l:M22 44h56M22 72h56", "i:M36 52h28v6H36zM42 62h16v4H42z"],
  gatoForte: ["l6:M22 14h56", `i:${R(8, 3, 13, 22, 3)}${R(79, 3, 13, 22, 3)}`, "l9:M27 22v22M73 22v22", `m:${E(27, 18, 8)}${E(73, 18, 8)}`, "m:M22 38l12 11a26 26 0 0 1 32 0l12 -11v32a28 26 0 0 1 -56 0z", "a:M23 52c18 -8 36 -8 54 0v8c-18 -8 -36 -8 -54 0z", "l3:M33 64l10 3M67 64l-10 3", `i:${E(40, 71, 3.5)}${E(60, 71, 3.5)}`, "i:M46 77h8l-4 5z", "l3:M44 86c3 3 9 3 12 0"],
  /* ── dia a dia ── */
  morango: ["r:M50 28c-22 -8 -36 6 -34 24c2 18 20 36 34 40c14 -4 32 -22 34 -40c2 -18 -12 -32 -34 -24z", "v:M50 30l-16 -12l12 -1l4 -11l4 11l12 1z", "lb3:M36 46v4M50 44v4M64 46v4M42 60v4M58 60v4M50 74v4"],
  arcoiris: ["r:M8 80a42 42 0 0 1 84 0h-12a30 30 0 0 0 -60 0z", "y:M20 80a30 30 0 0 1 60 0h-11a19 19 0 0 0 -38 0z", "z:M31 80a19 19 0 0 1 38 0h-11a8 8 0 0 0 -16 0z", `b:${E(14, 80, 11)}`, `b:${E(86, 80, 11)}`],
  flor: [`a:${E(50, 25, 15)}`, `a:${E(74, 43, 15)}`, `a:${E(65, 71, 15)}`, `a:${E(35, 71, 15)}`, `a:${E(26, 43, 15)}`, `y:${E(50, 50, 14)}`],
  solSorriso: ["l6:M50 6v12M50 82v12M6 50h12M82 50h12M19 19l9 9M72 72l9 9M81 19l-9 9M28 72l-9 9", `y:${E(50, 50, 25)}`, `i:${E(42, 46, 3)}${E(58, 46, 3)}`, "l3:M41 56c5 6 13 6 18 0"],
  olhoGrego: [`z:${E(50, 50, 40)}`, `b:${E(50, 50, 28)}`, `Z:${E(50, 50, 17)}`, `i:${E(50, 50, 8)}`],
  laranjaFatia: ["o:M8 38a42 42 0 0 0 84 0z", "b:M15 40a35 35 0 0 0 70 0z", "Y:M21 42a29 29 0 0 0 58 0z", "lb3:M50 42v28M50 42L30 62M50 42l20 20"],
  melancia: ["v:M8 38a42 42 0 0 0 84 0z", "B:M15 40a35 35 0 0 0 70 0z", "R:M21 42a29 29 0 0 0 58 0z", `i:${E(38, 52, 2.6)}${E(50, 60, 2.6)}${E(62, 52, 2.6)}`],
  limao: [`v:${E(50, 50, 40)}`, `B:${E(50, 50, 33)}`, `Y:${E(50, 50, 28)}`, "lb3:M50 22v56M22 50h56M30 30l40 40M70 30l-40 40"],
  oculos: ["l5:M42 42c4 -4 12 -4 16 0M8 38l-4 -6M92 38l4 -6", "i:M8 36h34v14a17 17 0 0 1 -34 0zM58 36h34v14a17 17 0 0 1 -34 0z", "la4:M16 46l8 -5M66 46l8 -5"],
  /* ── Brasil ── */
  coxinha: ["m:M50 8c6 14 34 34 34 56a34 30 0 0 1 -68 0c0 -22 28 -42 34 -56z", "lb3:M36 62l2 2M48 72l2 2M62 60l2 2M54 46l2 2M42 48l2 2M56 30l1 2"],
  paoQueijo: [`m:${E(44, 50, 34, 30)}`, "lb4:M24 42a22 18 0 0 1 14 -13", `m:${E(78, 76, 15, 13)}`],
  acai: ["b:M10 46h80a40 40 0 0 1 -80 0z", "p:M14 46c4 -14 20 -18 36 -18s32 4 36 18z", `y:${E(36, 38, 7)}`, `y:${E(52, 33, 7)}`, `m:${E(68, 40, 6)}`, "l:M10 46h80"],
  brigadeiro: [`k:${E(50, 44, 30)}`, "lb3:M36 32l4 3M52 24l4 2M62 38l4 -2M44 44l3 3M30 46l3 -2", "a:M16 56h68l-10 32H26z", "l3:M34 58l3 28M50 58v30M66 58l-3 28"],
  cafeCoado: ["l5:M18 16h76", "c:M24 16h52c0 22 -14 36 -26 40c-12 -4 -26 -18 -26 -40z", `k:${E(50, 64, 3)}`, "l5:M70 74h6a6 6 0 0 1 0 12h-6", "a:M30 70h40v12a10 10 0 0 1 -10 10H40a10 10 0 0 1 -10 -10z"],
  caipirinha: ["l4:M66 4L52 40", `B:${COPOBAIXO}`, "T:M25 42h50l-4 46H29z", "v:M32 58a12 12 0 0 0 24 0z", "v:M52 76a9 9 0 0 0 18 0z", `l:${COPOBAIXO}`],
  cocoVerde: ["l4:M56 28L68 2", `v:${E(50, 58, 36)}`, `b:${E(50, 30, 17, 7)}`, "lb4:M22 54a28 28 0 0 1 8 -17"],
  pastel: ["m:M8 66a42 40 0 0 1 84 0a6 6 0 0 1 -6 6H14a6 6 0 0 1 -6 -6z", "l3:M16 60l6 2M19 48l6 3M27 38l5 5M38 31l3 6M50 28v7M62 31l-3 6M73 38l-5 5M81 48l-6 3M84 60l-6 2", "lb4:M34 56c4 -4 8 -4 12 0M56 54c4 -4 8 -4 12 0"],
  cadeiraPraia: ["l5:M34 90l22 -30M84 90L72 64", "a:M24 22l10 -4l22 42h36v9H50z", "lb3:M33 34l8 -3M41 49l8 -3"],
  guardaSol: ["l5:M50 20v72", `a:${SOMBRINHA}`, "B:M28 46c0 -18 8 -30 22 -34c-6 10 -8 22 -8 34zM72 46c0 -18 -8 -30 -22 -34c6 10 8 22 8 34z", `l:${SOMBRINHA}`, `i:${E(50, 12, 4)}`],
  chinelo: ["a:M50 8c14 0 22 12 22 30c0 14 -4 22 -4 34c0 12 -6 20 -18 20s-18 -8 -18 -20c0 -12 -4 -20 -4 -34c0 -18 8 -30 22 -30z", "l6:M50 48L32 28M50 48l18 -20", `i:${E(50, 48, 4)}`],
  filtroBarro: ["l5:M78 72h10v8", "e:M26 16h48v32H26z", "e:M20 48h60v36a6 6 0 0 1 -6 6H26a6 6 0 0 1 -6 -6z", "e:M22 8h56v9H22z", `i:${E(50, 5, 3.5)}`, "lb4:M34 24v16"],
  tucano: ["l6:M10 92h72", `i:${E(40, 60, 26, 30)}`, `b:${E(46, 48, 14, 16)}`, "y:M52 36c16 -12 38 -8 44 6c-10 8 -28 10 -44 4z", "i:M88 38c3 1 6 2 8 4c-3 2 -6 4 -9 5z", `b:${E(42, 34, 6)}`, `i:${E(42, 34, 2.5)}`],
  caramelo: ["m:M50 18c18 0 28 12 28 30c0 22 -12 38 -28 38s-28 -16 -28 -38c0 -18 10 -30 28 -30z", "k:M26 22c-14 2 -18 24 -10 40l12 -12z", "k:M74 22c14 2 18 24 10 40l-12 -12z", `i:${E(39, 46, 4.5)}${E(61, 46, 4.5)}`, "i:M43 59h14l-7 8z", "l3:M50 67v5M41 73c4 5 14 5 18 0", "r:M46 76h8v6a4 4 0 0 1 -8 0z"],
  folhaBananeira: ["v:M16 86C10 40 40 10 86 12C88 58 60 90 16 86z", "l4:M16 86L70 28M36 66V44M36 66h20M52 50V32M52 50h18"],
  /* ── papelaria (pra "prender" foto e figurinha no story) ── */
  tachinha: ["l4:M50 68v26", "a:M26 62a24 9 0 0 1 48 0a24 9 0 0 1 -48 0z", "a:M38 30h24l4 30H34z", `a:${E(50, 28, 22, 11)}`, "lb4:M35 27a15 7 0 0 1 12 -6"],
  clipe: ["l10:M38 30v40a12 12 0 0 0 24 0V24a17 17 0 0 0 -34 0v48a22 22 0 0 0 44 0V34", "la5:M38 30v40a12 12 0 0 0 24 0V24a17 17 0 0 0 -34 0v48a22 22 0 0 0 44 0V34"],
  prendedor: ["l4:M36 46c-12 -34 40 -34 28 0", "a:M18 44h64l-8 44H26z", "lb4:M31 54l4 26"],
  pregador: ["m:M37 8h11v84l-11 -6z", "m:M52 8h11v78l-11 6z", "l4:M34 44h32", `g:${E(50, 44, 8)}`],
  alfinete: ["l5:M22 38h50a10 10 0 0 1 0 20H30", `l5:${E(18, 46, 8)}`, `a:${R(66, 30, 24, 34, 9)}`, "lb4:M74 38v14"],
} satisfies Record<string, Icone>;

export type NomeIcone = keyof typeof I;

/** Mistura duas cores hex (t = quanto da segunda). */
export function misturar(a: string, b: string, t: number): string {
  const h = (s: string) => { const x = s.replace("#", ""); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); };
  const [x, y] = [h(a), h(b)];
  return `#${x.map((v, i) => Math.round(v + ((y[i] ?? 0) - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** Desenha um ícone centrado em (x, y) com `tam` de lado.
    `recorte` põe a borda branca de adesivo em volta (ícone solto em cima da foto). */
export function desenharIcone(d: Desenho, ic: Icone, x: number, y: number, tam: number, p: Paleta, o: { recorte?: boolean; tinta?: string } = {}) {
  const c = d.ctx, tinta = o.tinta ?? TINTA, claro = misturar(p.destaque, "#FFFFFF", 0.6), escuro = misturar(p.destaque, "#000000", 0.3);
  const camadas = ic.map((s) => {
    const i = s.indexOf(":"), m = /^([a-zA-Z]+)(\d*)$/.exec(s.slice(0, i));
    return { modo: m?.[1] ?? "l", w: m?.[2] ? Number(m[2]) : 5, p: new Path2D(s.slice(i + 1)) };
  });
  c.save();
  c.translate(x - tam / 2, y - tam / 2);
  c.scale(tam / 100, tam / 100);
  c.lineCap = "round"; c.lineJoin = "round";
  if (o.recorte) {
    // borda de adesivo: tudo em branco e mais grosso por baixo, com uma sombra leve
    const k = Math.hypot(c.getTransform().a, c.getTransform().b);
    c.save();
    c.shadowColor = "rgba(0,0,0,.2)"; c.shadowBlur = 3 * k; c.shadowOffsetY = 1.2 * k;
    c.strokeStyle = "#FFFFFF"; c.fillStyle = "#FFFFFF";
    for (const cam of camadas) {
      c.lineWidth = (cam.modo.startsWith("l") ? cam.w : 5) + 13;
      c.stroke(cam.p);
      if (!cam.modo.startsWith("l")) c.fill(cam.p);
    }
    c.restore();
    c.strokeStyle = "#FFFFFF"; c.fillStyle = "#FFFFFF";
    for (const cam of camadas) {
      c.lineWidth = (cam.modo.startsWith("l") ? cam.w : 5) + 13;
      c.stroke(cam.p);
      if (!cam.modo.startsWith("l")) c.fill(cam.p);
    }
  }
  for (const cam of camadas) {
    const m = cam.modo;
    if (m[0] === "l") {
      c.lineWidth = cam.w;
      c.strokeStyle = m === "la" ? p.destaque : m === "lb" ? "#FFFFFF" : tinta;
      c.stroke(cam.p);
      continue;
    }
    const base = m.toLowerCase();
    c.fillStyle = base === "a" ? p.destaque : base === "b" ? "#FFFFFF" : base === "t" ? claro : base === "d" ? escuro : FIXAS[base] ?? tinta;
    c.fill(cam.p);
    if (m !== "i" && m === base) { c.lineWidth = cam.w; c.strokeStyle = tinta; c.stroke(cam.p); }
  }
  c.restore();
}
