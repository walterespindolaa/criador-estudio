/* GERADOR DAS FIGURINHAS PRA COLAR NOS STORIES (Walter, 24/12/2026).
   Cada figurinha é desenhada aqui em SVG, do zero, e vira um PNG transparente
   em public/figurinhas/. O app só serve os PNGs: colar no Instagram precisa
   de imagem pronta, e PNG estático não depende de fonte carregada no celular.

   Estilos (Walter, 24/12/2026: "separadas por estilos, mais minimalistas,
   mais pra doutoras, mais criativos, mais serios, mais modernos, mais
   chamativos... nao precisa encher de varios ruins"). As referências do
   Pinterest que ele mandou serviram só pra ler a linguagem (tipografia branca,
   grossa com cursiva, etiqueta rosa, carimbo, fita washi). Nenhuma arte ou
   composição de lá foi copiada: frases e desenhos são do Cria.

   Pra mudar ou incluir figurinha: edite DESENHOS e FIGURINHAS e rode
     PW_CANAL=chrome node scripts/figurinhas/gerar.mjs
   Ele refaz os PNGs e o src/lib/figurinhas.ts (lista que a galeria lê). */
import { chromium } from "playwright";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SAIDA = path.join(RAIZ, "public/figurinhas");

/* Temas na ordem da galeria. */
const CATEGORIAS = [
  { id: "setas", nome: "Setas e marcas" },
  { id: "acao", nome: "Arrasta e link" },
  { id: "enquete", nome: "Pergunta e enquete" },
  { id: "rotina", nome: "Rotina" },
  { id: "sair", nome: "Sair" },
  { id: "datas", nome: "Dias" },
  { id: "frases", nome: "Frases" },
  { id: "enfeite", nome: "Enfeites" },
  { id: "marcacao", nome: "Marcações" }, // Walter, 24/12/2026: rótulo com seta pontilhada
];

const ESTILOS = [
  { id: "minimalista", nome: "Minimalista" },
  { id: "doutoras", nome: "Saúde" }, // Walter, 24/12/2026: nome neutro, serve doutora e doutor
  { id: "serio", nome: "Sério" },
  { id: "moderno", nome: "Moderno" },
  { id: "criativo", nome: "Criativo" },
  { id: "chamativo", nome: "Chamativo" },
];

/* Estilos de tinta branca: sem borda de recorte (sumiria), só sombra leve pra ler em foto clara. */
const BRANCOS = new Set(["minimalista", "doutoras", "serio", "moderno"]);

/* Código que roda dentro da página. */
const DESENHOS = String.raw`
const C = { laranja:"#EA4918", rosa:"#FF77B9", verde:"#01A652", azul:"#0061EE", amarelo:"#FFCF03", tinta:"#1d1d1b", branco:"#FFFFFF", vermelho:"#E8323C",
  rosaClaro:"#F6C7D6", rosaPo:"#E9A8B8", bege:"#E9D8C4", terracota:"#C9775B", salvia:"#A9BFA4", creme:"#FBF3E6", marinho:"#23395B", rosaAntigo:"#D49A93" };
const F = { baloo:"'Baloo 2'", mao:"Caveat", script:"'Grand Hotel'", sora:"Sora", serif:"DMSerif", fraunces:"Fraunces", vibes:"GreatVibes", allura:"Allura", bric:"Bricolage" };
const B = "#fff";
const NS = "http://www.w3.org/2000/svg";
function el(tag, a, pai) { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (pai) pai.appendChild(e); return e; }

/* traço */
function linha(g, d, cor = B, w = 3) { return el("path", { d, fill:"none", stroke:cor, "stroke-width":w, "stroke-linecap":"round", "stroke-linejoin":"round" }, g); }
/* traço com borda branca de recorte (estilos coloridos) */
function traco(g, d, cor, w = 11) { linha(g, d, "#fff", w + 14); linha(g, d, cor, w); }
function forma(g, tag, a, cor, borda = 7) {
  if (borda) el(tag, { ...a, fill:"#fff", stroke:"#fff", "stroke-width": borda * 2, "stroke-linejoin":"round" }, g);
  return el(tag, { ...a, fill:cor }, g);
}

/* texto */
function t(g, s, { x = 0, y = 0, fonte = F.sora, peso = 700, tam = 40, cor = B, espaco = 0, estilo = "normal", ancora = "middle", borda = 0, contorno } = {}) {
  const base = { x, y, "font-family": fonte, "font-weight": peso, "font-size": tam, "font-style": estilo, "letter-spacing": espaco, "text-anchor": ancora, "dominant-baseline":"central" };
  // letter-spacing soma espaço depois da última letra: desloca meia folga pra centralizar
  if (espaco && ancora === "middle") base.x = x + espaco / 2;
  if (borda) { const e = el("text", { ...base, fill:"#fff", stroke:"#fff", "stroke-width": borda * 2, "stroke-linejoin":"round" }, g); e.textContent = s; }
  if (contorno) { const e = el("text", { ...base, fill:contorno, stroke:contorno, "stroke-width": 6, "stroke-linejoin":"round" }, g); e.textContent = s; }
  const e = el("text", { ...base, fill:cor }, g); e.textContent = s; return e;
}
function medida(s, fonte, peso, tam, espaco = 0, estilo = "normal") {
  const svg = document.getElementById("medidor");
  const e = el("text", { "font-family": fonte, "font-weight": peso, "font-size": tam, "letter-spacing": espaco, "font-style": estilo }, svg);
  e.textContent = s; const b = e.getBBox(); e.remove(); return b;
}
/* etiqueta: retângulo arredondado com texto no meio */
function etiqueta(g, s, { fundo, cor = B, fonte = F.sora, peso = 700, tam = 28, espaco = 0, estilo = "normal", px = 26, py = 12, raio, x = 0, y = 0, borda = 0, contornoCor, contornoW = 3, cauda } = {}) {
  const m = medida(s, fonte, peso, tam, espaco, estilo);
  const w = m.width + px * 2, h = tam * 1.05 + py * 2, r = raio ?? h / 2;
  const a = { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: r };
  const cx = x - w / 2 + w * 0.22, cy = y + h / 2;
  const dCauda = "M" + (cx - 8) + " " + (cy - 2) + " L" + (cx - 18) + " " + (cy + 30) + " L" + (cx + 26) + " " + (cy - 2) + "Z";
  if (borda) {
    if (cauda) el("path", { d: dCauda, fill:"#fff", stroke:"#fff", "stroke-width": borda * 2, "stroke-linejoin":"round" }, g);
    el("rect", { ...a, fill:"#fff", stroke:"#fff", "stroke-width": borda * 2 }, g);
  }
  if (cauda && contornoCor) el("path", { d: dCauda, fill: fundo || "none", stroke:contornoCor, "stroke-width":contornoW, "stroke-linejoin":"round" }, g);
  else if (cauda && fundo) el("path", { d: dCauda, fill: fundo }, g);
  if (fundo) el("rect", { ...a, fill:fundo }, g);
  if (contornoCor) el("rect", { ...a, fill:"none", stroke:contornoCor, "stroke-width":contornoW }, g);
  // no balão vazado, apaga a linha do retângulo onde a cauda encosta
  if (cauda && contornoCor && !fundo) el("path", { d:"M" + (cx - 5) + " " + cy + " L" + (cx + 22) + " " + cy, stroke:"#000", "stroke-width": contornoW + 2, "data-apagar":"1" }, g);
  t(g, s, { x, y: y + tam * 0.04, fonte, peso, tam, cor, espaco, estilo });
  return { w, h };
}

/* desenhos pequenos */
function coracaoPath(cx, cy, s) {
  return "M"+cx+" "+(cy+s*0.9)+" C"+(cx-s*1.4)+" "+(cy+s*0.1)+" "+(cx-s*1.1)+" "+(cy-s*0.95)+" "+cx+" "+(cy-s*0.35)+" C"+(cx+s*1.1)+" "+(cy-s*0.95)+" "+(cx+s*1.4)+" "+(cy+s*0.1)+" "+cx+" "+(cy+s*0.9)+"Z";
}
function coracao(g, cx, cy, s, cor = B, borda = 0) { return forma(g, "path", { d: coracaoPath(cx, cy, s) }, cor, borda); }
function brilhoPath(cx, cy, r) {
  const k = r * 0.14;
  return "M"+cx+" "+(cy-r)+" C"+(cx+k)+" "+(cy-k)+" "+(cx+k)+" "+(cy-k)+" "+(cx+r)+" "+cy+" C"+(cx+k)+" "+(cy+k)+" "+(cx+k)+" "+(cy+k)+" "+cx+" "+(cy+r)+" C"+(cx-k)+" "+(cy+k)+" "+(cx-k)+" "+(cy+k)+" "+(cx-r)+" "+cy+" C"+(cx-k)+" "+(cy-k)+" "+(cx-k)+" "+(cy-k)+" "+cx+" "+(cy-r)+"Z";
}
function brilho(g, cx, cy, r, cor = B, borda = 0) { return forma(g, "path", { d: brilhoPath(cx, cy, r) }, cor, borda); }
function estrelaPath(cx, cy, pontas, rFora, rDentro, giro = -Math.PI / 2) {
  let d = ""; for (let i = 0; i < pontas * 2; i++) { const r = i % 2 ? rDentro : rFora; const a = giro + i * Math.PI / pontas; d += (i ? "L" : "M") + (cx + r * Math.cos(a)).toFixed(1) + " " + (cy + r * Math.sin(a)).toFixed(1); } return d + "Z";
}
function explosao(g, s, { fundo, cor = C.tinta, tam = 60, giro = 0, fonte = F.baloo }) {
  const m = medida(s, fonte, 800, tam); const r = m.width / 2 + 46;
  forma(g, "path", { d: estrelaPath(0, 0, 14, r, r * 0.82, giro) }, fundo, 8);
  t(g, s, { fonte, peso:800, tam, cor, y: 3 });
}
/* rabisco em volta de uma área (círculo feito à mão) */
function rodeia(g, cx, cy, rx, ry, cor = B, w = 3) {
  linha(g, "M"+(cx-rx*0.2)+" "+(cy-ry)+" C"+(cx+rx*1.05)+" "+(cy-ry*1.1)+" "+(cx+rx*1.1)+" "+(cy+ry*1.05)+" "+(cx-rx*0.1)+" "+(cy+ry)+" C"+(cx-rx*1.15)+" "+(cy+ry*0.95)+" "+(cx-rx*1.05)+" "+(cy-ry*0.9)+" "+(cx+rx*0.35)+" "+(cy-ry*1.12), cor, w);
}
/* fita washi com pontas picotadas */
function fita(g, { w = 320, h = 64, cor, giro = -4, padrao }) {
  const dentes = 6, x0 = -w / 2, x1 = w / 2, y0 = -h / 2, passo = h / dentes;
  let d = "M" + x0 + " " + y0 + " L" + x1 + " " + y0;
  for (let i = 1; i <= dentes; i++) d += " L" + (x1 + (i % 2 ? 7 : 0)) + " " + (y0 + passo * i);
  d += " L" + x0 + " " + (y0 + h);
  for (let i = dentes - 1; i >= 0; i--) d += " L" + (x0 - (i % 2 ? 7 : 0)) + " " + (y0 + passo * i);
  d += "Z";
  const grupo = el("g", { transform: "rotate(" + giro + ")" }, g);
  el("path", { d, fill: cor, opacity: 0.94 }, grupo);
  const id = "corte" + Math.random().toString(36).slice(2);
  const cp = el("clipPath", { id }, grupo); el("path", { d }, cp);
  const pg = el("g", { "clip-path": "url(#" + id + ")" }, grupo);
  if (padrao) padrao(pg, { x0, x1, y0, h, w });
}

/* ponta de seta: dois traços saindo do ponto (x, y) pra trás do ângulo */
function cabeca(x, y, ang, s = 18) { const a1 = ang + Math.PI - 0.55, a2 = ang + Math.PI + 0.55; return "M"+(x+Math.cos(a1)*s)+" "+(y+Math.sin(a1)*s)+" L"+x+" "+y+" L"+(x+Math.cos(a2)*s)+" "+(y+Math.sin(a2)*s); }
/* vários traços com borda de recorte: todas as bordas antes, pra uma não cobrir a cor da outra */
function tracos(g, ds, cor, w = 11) { ds.forEach((d) => linha(g, d, "#fff", w + 14)); ds.forEach((d) => linha(g, d, cor, w)); }

/* MARCAÇÃO (Walter, 24/12/2026, referência de story de clínica): seta pontilhada
   fina com bolinha na ponta. Com borda, ganha recorte branco (estilos coloridos). */
function pontilhado(g, d, cor = B, w = 3, borda = 0) {
  if (borda) linha(g, d, "#fff", w + borda * 2);
  const e = linha(g, d, cor, w); e.setAttribute("stroke-dasharray", "0.01 " + (w * 2.6)); return e;
}
/* rótulo de 1 ou 2 linhas com a seta saindo do lado: lado "dir" ou "esq";
   curva "baixo", "cima", "reta", "sobe" (sai do topo) ou "tripla" (três setas pra baixo) */
function marca(g, linhas, { lado = "dir", curva = "baixo", cor = B, ponta, tam = 24, fonte = F.sora, peso = 700, espaco = 1.5, corTexto, borda = 0, w = 3 } = {}) {
  const lh = tam * 1.2, H = lh * linhas.length, sx = lado === "dir" ? 1 : -1;
  const ct = corTexto || cor;
  linhas.forEach((s, i) => t(g, s, { fonte, peso, tam, espaco, cor: ct, ancora: lado === "dir" ? "end" : "start", x: lado === "dir" ? -espaco : 0, y: -H / 2 + lh / 2 + i * lh, borda }));
  const pc = ponta || cor;
  const bola = (x, y) => el("circle", { cx: x, cy: y, r: w + 2.5, fill: pc, ...(borda ? { stroke:"#fff", "stroke-width": borda } : {}) }, g);
  const seta = (d, ex, ey, ang) => { pontilhado(g, d, cor, w, borda); if (borda) linha(g, cabeca(ex, ey, ang, 16), "#fff", w + borda * 2); linha(g, cabeca(ex, ey, ang, 16), cor, w); };
  if (curva === "sobe" || curva === "tripla") {
    const m = Math.max(...linhas.map((s) => medida(s, fonte, peso, tam, espaco).width));
    const cx = lado === "dir" ? -m / 2 : m / 2;
    if (curva === "sobe") { const y0 = -H / 2 - 14; bola(cx, y0); seta("M"+cx+" "+y0+" L"+cx+" "+(y0-110), cx, y0 - 110, -Math.PI / 2); }
    else { const y0 = H / 2 + 16; [-18, 0, 18].forEach((dx) => { bola(cx + dx, y0); seta("M"+(cx+dx)+" "+y0+" L"+(cx+dx)+" "+(y0+120), cx + dx, y0 + 120, Math.PI / 2); }); }
    return;
  }
  const x0 = sx * 16, y0 = 0;
  bola(x0, y0);
  if (curva === "reta") { seta("M"+x0+" 0 L"+(x0+sx*150)+" 0", x0 + sx * 150, 0, sx > 0 ? 0 : Math.PI); return; }
  const dy = curva === "baixo" ? 1 : -1;
  const ex = x0 + sx * 120, ey = dy * 96;
  seta("M"+x0+" 0 C "+(x0+sx*70)+" 0, "+(x0+sx*118)+" "+(dy*30)+", "+ex+" "+ey, ex, ey, Math.atan2(ey - dy * 30, ex - (x0 + sx * 118)));
}

const DESENHOS = {
  /* MINIMALISTA: branco, traço fino, cursiva leve */
  "min-seta": (g) => { linha(g, "M10 20 C 90 6, 150 50, 132 128"); linha(g, "M112 110 L133 130 L150 106"); },
  "min-seta-baixo": (g) => { linha(g, "M40 10 C 30 50, 52 90, 40 140"); linha(g, "M24 122 L40 142 L58 122"); },
  "min-bom-dia": (g) => { t(g, "bom dia", { fonte:F.allura, peso:400, tam:120 }); const cx = 175, cy = -40; el("circle", { cx, cy, r:12, fill:"none", stroke:B, "stroke-width":3 }, g); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; linha(g, "M"+(cx+Math.cos(a)*19)+" "+(cy+Math.sin(a)*19)+" L"+(cx+Math.cos(a)*27)+" "+(cy+Math.sin(a)*27)); } },
  "min-cafe": (g) => { t(g, "café", { fonte:F.allura, peso:400, tam:120, x:-40 }); const x = 110, y = 0; linha(g, "M"+(x-28)+" "+(y-14)+" L"+(x+28)+" "+(y-14)+" L"+(x+22)+" "+(y+30)+" Q"+x+" "+(y+38)+" "+(x-22)+" "+(y+30)+" Z"); linha(g, "M"+(x+27)+" "+(y-4)+" C"+(x+46)+" "+(y-4)+" "+(x+46)+" "+(y+20)+" "+(x+24)+" "+(y+20)); linha(g, "M"+(x-8)+" "+(y-26)+" C"+(x-14)+" "+(y-36)+" "+(x-2)+" "+(y-42)+" "+(x-8)+" "+(y-52)+" M"+(x+8)+" "+(y-26)+" C"+(x+2)+" "+(y-36)+" "+(x+14)+" "+(y-42)+" "+(x+8)+" "+(y-52)); },
  "min-em-breve": (g) => { t(g, "EM BREVE", { fonte:F.sora, peso:500, tam:34, espaco:14 }); linha(g, "M-230 0 L-150 0", B, 2); linha(g, "M162 0 L242 0", B, 2); },
  "min-novo-post": (g) => { t(g, "NOVO", { fonte:F.sora, peso:500, tam:26, espaco:12, y:-46 }); t(g, "post", { fonte:F.allura, peso:400, tam:120, y:14 }); },
  "min-link": (g) => { const { w } = etiqueta(g, "link aqui", { fonte:F.sora, peso:500, tam:30, espaco:3, contornoCor:B, contornoW:2.5, px:34 }); const x = w / 2 + 14; linha(g, "M"+x+" 10 L"+(x+30)+" -20 M"+(x+12)+" -20 L"+(x+30)+" -20 L"+(x+30)+" -2", B, 2.5); },
  "min-pergunta": (g) => { t(g, "me conta", { fonte:F.allura, peso:400, tam:96, y:-6 }); t(g, "TUDO", { fonte:F.sora, peso:500, tam:22, espaco:10, y:54 }); },
  "min-coracao": (g) => { linha(g, coracaoPath(0, 0, 70), B, 3); linha(g, coracaoPath(8, 6, 70), B, 1.6); },
  "min-brilhos": (g) => { linha(g, brilhoPath(0, 0, 60), B, 3); linha(g, brilhoPath(72, -54, 24), B, 2.5); linha(g, brilhoPath(60, 52, 14), B, 2); },
  "min-partiu": (g) => { t(g, "partiu", { fonte:F.allura, peso:400, tam:124 }); linha(g, "M-130 58 C -40 50, 60 64, 150 46", B, 2.5); },

  /* DOUTORAS: branco elegante, serifa + cursiva, rosé */
  "dra-agenda-aberta": (g) => { t(g, "AGENDA", { fonte:F.fraunces, peso:800, tam:92, espaco:2 }); t(g, "aberta", { fonte:F.vibes, peso:400, tam:96, x:80, y:84 }); },
  "dra-autocuidado": (g) => { t(g, "o autocuidado", { fonte:F.vibes, peso:400, tam:104 }); t(g, "faz parte da rotina.", { fonte:F.sora, peso:500, tam:26, espaco:2, y:70 }); },
  "dra-voce-mais": (g) => { t(g, "VOCÊ + AUTOCUIDADO =", { fonte:F.sora, peso:700, tam:40, espaco:2, ancora:"end", x:250 }); coracao(g, 288, 2, 24); },
  "dra-dica": (g) => { t(g, "dica da", { fonte:F.vibes, peso:400, tam:84, x:-60, y:-40 }); t(g, "DOUTORA", { fonte:F.fraunces, peso:800, tam:84, espaco:3, y:34 }); },
  "dra-antes-depois": (g) => { t(g, "antes", { fonte:F.vibes, peso:400, tam:96, x:-120 }); linha(g, "M0 -50 L0 54", B, 2.5); t(g, "depois", { fonte:F.vibes, peso:400, tam:96, x:135 }); },
  "dra-resultado": (g) => { t(g, "RESULTADO", { fonte:F.serif, peso:400, tam:86, espaco:2 }); t(g, "natural", { fonte:F.vibes, peso:400, tam:84, x:120, y:80 }); },
  "dra-calendario": (g) => {
    el("rect", { x:-230, y:-190, width:460, height:380, rx:26, fill:"none", stroke:B, "stroke-width":3 }, g);
    ["DOM","SEG","TER","QUA","QUI","SEX","SÁB"].forEach((d, i) => t(g, d, { fonte:F.sora, peso:700, tam:20, x:-186 + i * 62, y:-148 }));
    for (let n = 1; n <= 31; n++) { const p = n + 2, col = p % 7, lin = Math.floor(p / 7); t(g, String(n).padStart(2, "0"), { fonte:F.sora, peso:500, tam:24, x:-186 + col * 62, y:-96 + lin * 54 }); }
    // dia marcado à mão (o 15): "o dia da sua consulta"
    rodeia(g, -186 + (17 % 7) * 62, -96 + Math.floor(17 / 7) * 54, 34, 20, B, 3);
  },
  "dra-consulta": (g) => { etiqueta(g, "consulta marcada", { fonte:F.serif, peso:400, tam:40, estilo:"italic", contornoCor:B, contornoW:2.5, px:36 }); },
  "dra-agende": (g) => { etiqueta(g, "agende seu horário", { fundo:C.rosaAntigo, fonte:F.serif, peso:400, tam:42, estilo:"italic", px:38 }); },
  "dra-tira-duvidas": (g) => { etiqueta(g, "me pergunte aqui", { fundo:C.rosaAntigo, fonte:F.serif, peso:400, tam:42, estilo:"italic", raio:26, cauda:true, px:36 }); t(g, "TIRA-DÚVIDAS", { fonte:F.sora, peso:700, tam:20, espaco:8, y:-66 }); },

  /* SÉRIO: caixa alta espaçada, régua fina, preto e branco */
  "serio-importante": (g) => { etiqueta(g, "IMPORTANTE", { fundo:C.tinta, fonte:F.sora, peso:700, tam:36, espaco:8, raio:0, px:34, py:16 }); },
  "serio-atencao": (g) => { linha(g, "M-170 -44 L170 -44", B, 2); t(g, "ATENÇÃO", { fonte:F.sora, peso:700, tam:54, espaco:12 }); linha(g, "M-170 44 L170 44", B, 2); },
  "serio-saiba-mais": (g) => { t(g, "SAIBA MAIS", { fonte:F.sora, peso:700, tam:38, espaco:8, x:-60 }); linha(g, "M100 0 L230 0 M212 -14 L230 0 L212 14", B, 2.5); },
  "serio-leia": (g) => { t(g, "LEIA ATÉ O FIM", { fonte:F.sora, peso:500, tam:30, espaco:10 }); linha(g, "M0 34 L0 104 M-12 90 L0 104 L12 90", B, 2.5); },
  "serio-novo-conteudo": (g) => { const { w, h } = etiqueta(g, "NOVO CONTEÚDO", { fundo:B, cor:C.tinta, fonte:F.sora, peso:700, tam:32, espaco:6, raio:0, px:40, py:16 }); el("rect", { x:-w/2, y:-h/2, width:10, height:h, fill:C.vermelho }, g); },
  "serio-dica-01": (g) => { t(g, "01", { fonte:F.sora, peso:700, tam:120, x:-70 }); linha(g, "M10 -50 L10 50", B, 2.5); t(g, "DICA", { fonte:F.sora, peso:500, tam:30, espaco:10, x:30, y:-18, ancora:"start" }); t(g, "RÁPIDA", { fonte:F.sora, peso:500, tam:30, espaco:10, x:30, y:22, ancora:"start" }); },
  "serio-pergunta": (g) => { el("rect", { x:-250, y:-46, width:500, height:92, fill:"none", stroke:B, "stroke-width":2.5 }, g); t(g, "PERGUNTA DA SEMANA", { fonte:F.sora, peso:700, tam:30, espaco:6 }); },
  "serio-agenda": (g) => { t(g, "AGENDA", { fonte:F.sora, peso:700, tam:64, espaco:14, y:-26 }); linha(g, "M-150 22 L150 22", B, 2); t(g, "DA SEMANA", { fonte:F.sora, peso:500, tam:26, espaco:12, y:52 }); },
  "serio-seta": (g) => { linha(g, "M0 0 L200 0 M168 -30 L202 0 L168 30", B, 4); },

  /* MODERNO: grossa arredondada + cursiva fina + etiqueta rosa */
  "mod-novo-ciclo": (g) => { t(g, "começando um", { fonte:F.mao, peso:700, tam:46, y:-62 }); t(g, "NOVO CICLO", { fonte:F.baloo, peso:800, tam:88, y:0 }); t(g, "com tudo", { fonte:F.mao, peso:700, tam:50, x:70, y:64 }); linha(g, "M0 92 C 50 86, 100 96, 150 88", B, 3); },
  "mod-mood": (g) => { t(g, "MOOD:", { fonte:F.baloo, peso:800, tam:110, y:-10 }); t(g, "hoje eu tô assim", { fonte:F.mao, peso:700, tam:42, y:60 }); },
  "mod-meu-momento": (g) => { const { w } = etiqueta(g, "MEU MOMENTO", { fundo:C.rosaClaro, cor:C.tinta, fonte:F.sora, peso:700, tam:24, espaco:4, px:46, py:12 }); coracao(g, -w / 2 + 24, 1, 9, C.tinta); },
  "mod-bastidores": (g) => { const { w } = etiqueta(g, "BASTIDORES", { fundo:C.rosaClaro, cor:C.tinta, fonte:F.sora, peso:700, tam:24, espaco:4, px:46, py:12 }); coracao(g, -w / 2 + 24, 1, 9, C.tinta); },
  "mod-status": (g) => { t(g, "STATUS:", { fonte:F.sora, peso:700, tam:26, espaco:8, x:-110, y:-46 }); t(g, "produtiva", { fonte:F.baloo, peso:800, tam:92, y:10 }); brilho(g, 210, -30, 16); },
  "mod-diario": (g) => { t(g, "um pouco da minha", { fonte:F.mao, peso:700, tam:42, y:-58 }); t(g, "ROTINA", { fonte:F.baloo, peso:800, tam:96, y:4 }); etiqueta(g, "todo dia", { fundo:C.rosaClaro, cor:C.tinta, fonte:F.sora, peso:700, tam:20, espaco:3, px:20, py:8, y:66 }); },
  "mod-carimbo": (g) => { el("circle", { cx:0, cy:0, r:96, fill:B }, g); el("circle", { cx:0, cy:0, r:86, fill:"none", stroke:C.tinta, "stroke-width":2 }, g); t(g, "feito", { fonte:F.mao, peso:700, tam:48, cor:C.tinta, y:-30 }); t(g, "com amor", { fonte:F.mao, peso:700, tam:42, cor:C.tinta, y:16 }); coracao(g, 0, 54, 12, C.rosaPo); },
  "mod-descanso": (g) => { t(g, "hoje é dia de", { fonte:F.mao, peso:700, tam:44, y:-56 }); t(g, "DESCANSO", { fonte:F.baloo, peso:800, tam:90, y:6 }); linha(g, "M-150 60 C -60 52, 60 66, 160 54", B, 3); },
  "mod-role": (g) => { t(g, "hoje tem", { fonte:F.mao, peso:700, tam:48, x:-40, y:-58 }); t(g, "ROLÊ", { fonte:F.baloo, peso:800, tam:120, y:8 }); brilho(g, 150, -40, 18); brilho(g, 176, -4, 9); },
  "mod-enfim-sexta": (g) => { t(g, "enfim", { fonte:F.mao, peso:700, tam:52, x:-70, y:-56 }); t(g, "SEXTA", { fonte:F.baloo, peso:800, tam:110, y:6 }); coracao(g, 205, 44, 14); },

  /* CRIATIVO: pastel, fita washi, desenhinho */
  "cri-fita-rosa": (g) => fita(g, { cor:C.rosaClaro, padrao: (pg, { x0, x1, y0, h }) => { let lin = 0; for (let y = y0 + 12; y < y0 + h; y += 20, lin++) for (let x = x0 + 12 + (lin % 2) * 13; x < x1; x += 26) el("circle", { cx: x, cy: y, r: 3.4, fill:"#fff", opacity:.85 }, pg); } }),
  "cri-fita-xadrez": (g) => fita(g, { cor:C.bege, giro:3, padrao: (pg, { x0, x1, y0, h }) => { for (let x = x0; x < x1; x += 24) el("rect", { x, y:y0, width:12, height:h, fill:C.terracota, opacity:.28 }, pg); for (let y = y0; y < y0 + h; y += 24) el("rect", { x:x0, y, width:x1 - x0, height:12, fill:C.terracota, opacity:.28 }, pg); } }),
  "cri-fita-listras": (g) => fita(g, { cor:C.salvia, giro:-2, padrao: (pg, { x0, x1, y0, h }) => { for (let x = x0 - h; x < x1; x += 22) el("path", { d:"M"+x+" "+(y0+h)+" L"+(x+h)+" "+y0, stroke:"#fff", "stroke-width":6, opacity:.7 }, pg); } }),
  "cri-cafe": (g) => { const d = "M-62 -40 L62 -40 L52 52 Q0 70 -52 52 Z"; traco(g, "M60 -18 C 98 -18, 98 30, 54 30", C.terracota, 7); forma(g, "path", { d }, C.creme, 7); el("path", { d, fill:"none", stroke:C.terracota, "stroke-width":5, "stroke-linejoin":"round" }, g); coracao(g, 0, 8, 18, C.rosaPo); linha(g, "M-18 -58 C -28 -72, -8 -80, -18 -96 M18 -58 C 8 -72, 28 -80, 18 -96", C.terracota, 5); },
  "cri-novo-post": (g) => { t(g, "new post", { fonte:F.mao, peso:700, tam:110, cor:C.rosaPo, borda:12 }); brilho(g, 210, -46, 20, C.bege, 6); },
  "cri-lembrete": (g) => { const grupo = el("g", { transform:"rotate(-3)" }, g); forma(grupo, "rect", { x:-130, y:-120, width:260, height:240, rx:6 }, "#FCEBA8", 6); el("rect", { x:-50, y:-138, width:100, height:34, fill:C.rosaClaro, opacity:.9, transform:"rotate(4)" }, grupo); t(grupo, "lembrete", { fonte:F.mao, peso:700, tam:54, cor:C.terracota, y:-50 }); linha(grupo, "M-90 10 L90 10 M-90 56 L90 56", C.terracota, 2); },
  "cri-flores": (g) => { const flor = (cx, cy, r, cor) => { for (let i = 0; i < 5; i++) { const a = i * 2 * Math.PI / 5 - Math.PI / 2; forma(g, "circle", { cx: cx + Math.cos(a) * r, cy: cy + Math.sin(a) * r, r: r * 0.8 }, cor, 5); } el("circle", { cx, cy, r: r * 0.55, fill:"#F6D58A" }, g); }; flor(0, 0, 40, C.rosaClaro); flor(92, -50, 24, C.rosaPo); flor(78, 50, 18, C.bege); },
  "cri-coracao": (g) => { coracao(g, 0, 0, 74, C.rosaPo, 8); linha(g, coracaoPath(0, 4, 56), "#fff", 3).setAttribute("stroke-dasharray", "10 9"); },
  "cri-look": (g) => { t(g, "look do dia", { fonte:F.script, peso:400, tam:110, cor:C.rosaPo, borda:13 }); brilho(g, 226, -46, 20, C.bege, 6); },

  /* CHAMATIVO: cor forte com recorte branco */
  "arrasta-pra-cima": (g) => { traco(g, "M-52 -62 L0 -104 L52 -62", C.laranja, 14); etiqueta(g, "arrasta pra cima", { fundo:C.branco, cor:C.tinta, fonte:F.baloo, peso:800, tam:54, px:34, py:14, borda:7 }); },
  "toca-aqui": (g) => { etiqueta(g, "toca aqui", { fundo:C.laranja, fonte:F.baloo, peso:800, tam:62, px:34, py:14, borda:7 }); traco(g, "M0 58 L0 120", C.laranja, 11); traco(g, "M-24 98 L0 122 L24 98", C.laranja, 11); },
  "seta-dupla": (g) => { traco(g, "M20 20 L75 62 L130 20", C.laranja, 14); traco(g, "M20 72 L75 114 L130 72", C.laranja, 14); },
  "corre-la": (g) => { t(g, "corre lá!", { fonte:F.baloo, peso:800, tam:96, cor:C.rosa, contorno:C.tinta, borda:12 }); },
  "vota-aqui": (g) => { etiqueta(g, "vota aqui", { fundo:C.amarelo, cor:C.tinta, fonte:F.baloo, peso:800, tam:64, px:34, py:14, borda:7 }); traco(g, "M-10 60 C -20 90, 10 105, 0 135", C.tinta, 9); traco(g, "M-22 115 L0 138 L20 112", C.tinta, 9); },
  "responde-ai": (g) => { etiqueta(g, "responde aí", { fundo:C.laranja, fonte:F.baloo, peso:800, tam:60, raio:30, cauda:true, px:34, py:14, borda:7 }); },
  "sextou": (g) => { t(g, "sextou!", { fonte:F.baloo, peso:800, tam:110, cor:C.laranja, contorno:C.tinta, borda:12 }); g.setAttribute("transform", "rotate(-6)"); brilho(g, 200, -55, 26, C.amarelo, 6); },
  "chegou": (g) => { explosao(g, "chegou!", { fundo:C.amarelo, tam:62 }); },
  "promo": (g) => { explosao(g, "promo", { fundo:C.rosa, cor:"#fff", tam:66, giro:0.2 }); },
  "cham-ultimas-vagas": (g) => { explosao(g, "últimas vagas", { fundo:C.vermelho, cor:"#fff", tam:54 }); },
  "cham-oferta": (g) => { etiqueta(g, "OFERTA", { fundo:C.amarelo, cor:C.vermelho, fonte:F.baloo, peso:800, tam:78, raio:10, px:34, py:14, borda:7 }); g.setAttribute("transform", "rotate(-4)"); },
  "cham-olha-isso": (g) => { t(g, "olha isso!", { fonte:F.bric, peso:800, tam:100, cor:C.amarelo, contorno:C.tinta, borda:12 }); brilho(g, 255, -50, 24, C.rosa, 6); },
  "sair-partiu": (g) => { t(g, "partiu!", { fonte:F.baloo, peso:800, tam:110, cor:C.laranja, contorno:C.tinta, borda:12 }); g.setAttribute("transform", "rotate(-5)"); },

  /* ===== AMPLIAÇÃO (Walter, 24/12/2026: "tem muitas mas nos filtros tem poucas de cada").
     Meta: todo estilo com pelo menos 3 em cada tema. Par masculino de tudo que tem gênero. ===== */

  /* MINIMALISTA */
  "min-seta-curva": (g) => { linha(g, "M0 0 C 50 -50, 120 -30, 100 20 C 85 60, 35 45, 55 10 C 80 -30, 160 -10, 190 50"); linha(g, cabeca(190, 50, Math.atan2(60, 30), 20)); },
  "min-arrasta": (g) => { linha(g, "M-34 -84 L0 -114 L34 -84", B, 3.5); t(g, "arrasta pra cima", { fonte:F.allura, peso:400, tam:96 }); },
  "min-veja-mais": (g) => { t(g, "veja mais", { fonte:F.allura, peso:400, tam:110, ancora:"end", x:0 }); linha(g, "M24 8 L124 8", B, 2.5); linha(g, cabeca(124, 8, 0, 16), B, 2.5); },
  "min-sim-nao": (g) => { etiqueta(g, "sim", { x:-100, fonte:F.allura, peso:400, tam:72, contornoCor:B, contornoW:2.5, px:40, py:8 }); etiqueta(g, "não", { x:100, fonte:F.allura, peso:400, tam:72, contornoCor:B, contornoW:2.5, px:40, py:8 }); },
  "min-me-pergunta": (g) => { t(g, "?", { fonte:F.allura, peso:400, tam:170, x:-118 }); t(g, "pergunta", { fonte:F.allura, peso:400, tam:96, x:-60, ancora:"start", y:-12 }); t(g, "PRA MIM", { fonte:F.sora, peso:500, tam:22, espaco:10, x:-54, ancora:"start", y:50 }); },
  "min-agua": (g) => { t(g, "beba água", { fonte:F.allura, peso:400, tam:110, ancora:"end", x:-10 }); linha(g, "M50 -46 C 72 -14, 82 6, 82 18 A32 32 0 0 1 18 18 C 18 6, 28 -14, 50 -46 Z"); },
  "min-treino": (g) => { t(g, "treino feito", { fonte:F.allura, peso:400, tam:104, ancora:"end", x:-10 }); linha(g, "M20 0 L44 24 L92 -30"); },
  "min-modo-viagem": (g) => { t(g, "MODO", { fonte:F.sora, peso:500, tam:24, espaco:12, y:-56 }); t(g, "viagem", { fonte:F.allura, peso:400, tam:120, y:6 }); linha(g, "M-150 72 C -60 52, 40 92, 146 62", B, 2).setAttribute("stroke-dasharray", "8 10"); el("circle", { cx:156, cy:60, r:6, fill:"none", stroke:B, "stroke-width":2 }, g); },
  "min-jantar": (g) => { t(g, "jantar fora", { fonte:F.allura, peso:400, tam:112, ancora:"end", x:170 }); linha(g, "M196 -50 L236 -50 Q236 -10 216 -6 Q196 -10 196 -50 Z M216 -6 L216 30 M200 30 L232 30", B, 2.5); },
  "min-boa-noite": (g) => { t(g, "boa noite", { fonte:F.allura, peso:400, tam:120, ancora:"end", x:10 }); linha(g, "M60 -62 A32 32 0 1 0 60 2 A22 32 0 0 1 60 -62 Z"); linha(g, brilhoPath(104, -62, 10), B, 2); },
  "min-segunda": (g) => { t(g, "segunda", { fonte:F.allura, peso:400, tam:124, y:-8 }); t(g, "FOCO TOTAL", { fonte:F.sora, peso:500, tam:22, espaco:12, y:58 }); },
  "min-obrigada": (g) => { t(g, "obrigada", { fonte:F.allura, peso:400, tam:124, ancora:"end", x:20 }); linha(g, coracaoPath(66, -8, 26), B, 2.5); },
  "min-obrigado": (g) => { t(g, "obrigado", { fonte:F.allura, peso:400, tam:124, ancora:"end", x:20 }); linha(g, coracaoPath(66, -8, 26), B, 2.5); },
  "min-estrelas": (g) => { linha(g, estrelaPath(0, 0, 5, 56, 24), B, 3); linha(g, estrelaPath(86, -48, 5, 24, 10), B, 2.5); linha(g, estrelaPath(78, 44, 5, 14, 6), B, 2); },

  /* SAÚDE (antigo "doutoras") */
  "dra-seta-coracao": (g) => { linha(g, "M10 0 C 80 -40, 160 -40, 230 10", B, 2.5); linha(g, cabeca(230, 10, Math.atan2(50, 70), 18), B, 2.5); linha(g, coracaoPath(-14, 4, 16), B, 2.5); },
  "dra-aqui": (g) => { t(g, "aqui", { fonte:F.vibes, peso:400, tam:110, x:-40 }); linha(g, "M64 22 C 110 36, 130 80, 116 130", B, 2.5); linha(g, cabeca(116, 130, Math.atan2(50, -14), 16), B, 2.5); },
  "dra-veja-abaixo": (g) => { t(g, "veja abaixo", { fonte:F.serif, peso:400, tam:50, estilo:"italic" }); linha(g, "M0 42 L0 124", B, 2.5); linha(g, cabeca(0, 124, Math.PI / 2, 16), B, 2.5); },
  "dra-link-bio": (g) => { etiqueta(g, "link na bio", { fundo:C.rosaAntigo, fonte:F.serif, peso:400, tam:42, estilo:"italic", px:38 }); t(g, "ACESSE", { fonte:F.sora, peso:700, tam:20, espaco:8, y:-62 }); },
  "dra-voce-sabia": (g) => { t(g, "você sabia?", { fonte:F.vibes, peso:400, tam:100, y:-14 }); t(g, "RESPONDE AQUI", { fonte:F.sora, peso:500, tam:22, espaco:8, y:58 }); },
  "dra-mito-verdade": (g) => { t(g, "MITO", { fonte:F.fraunces, peso:800, tam:72, espaco:2, ancora:"end", x:-24 }); linha(g, "M0 -46 L0 46", B, 2.5); t(g, "verdade", { fonte:F.vibes, peso:400, tam:90, ancora:"start", x:24, y:6 }); },
  "dra-skincare": (g) => { t(g, "skincare", { fonte:F.vibes, peso:400, tam:110, y:-10 }); t(g, "DA NOITE", { fonte:F.sora, peso:500, tam:24, espaco:12, y:60 }); linha(g, brilhoPath(170, -50, 14), B, 2.5); },
  "dra-bastidores": (g) => { t(g, "BASTIDORES", { fonte:F.fraunces, peso:800, tam:76, espaco:2 }); t(g, "do consultório", { fonte:F.vibes, peso:400, tam:74, x:90, y:72 }); },
  "dra-congresso": (g) => { t(g, "a caminho do", { fonte:F.vibes, peso:400, tam:74, x:-60, y:-52 }); t(g, "CONGRESSO", { fonte:F.fraunces, peso:800, tam:80, espaco:2, y:22 }); },
  "dra-folga": (g) => { t(g, "dia de", { fonte:F.vibes, peso:400, tam:80, x:-90, y:-46 }); t(g, "FOLGA", { fonte:F.fraunces, peso:800, tam:100, espaco:4, y:24 }); linha(g, coracaoPath(196, -40, 16), B, 2.5); },
  "dra-evento": (g) => { t(g, "hoje tem", { fonte:F.vibes, peso:400, tam:80, x:-70, y:-48 }); t(g, "EVENTO", { fonte:F.fraunces, peso:800, tam:96, espaco:3, y:24 }); },
  "dra-bom-dia": (g) => { t(g, "bom dia", { fonte:F.vibes, peso:400, tam:120, y:-12 }); t(g, "COM CUIDADO", { fonte:F.sora, peso:500, tam:22, espaco:10, y:62 }); },
  "dra-sexta": (g) => { t(g, "sextou com", { fonte:F.vibes, peso:400, tam:80, x:-60, y:-48 }); t(g, "AUTOESTIMA", { fonte:F.fraunces, peso:800, tam:78, espaco:2, y:22 }); },
  "dra-dica-doutor": (g) => { t(g, "dica do", { fonte:F.vibes, peso:400, tam:84, x:-60, y:-40 }); t(g, "DOUTOR", { fonte:F.fraunces, peso:800, tam:84, espaco:3, y:34 }); },
  "dra-folhas": (g) => {
    linha(g, "M0 120 C 10 40, -10 -40, 10 -120", B, 2.5);
    const folha = (x, y, a, L) => { const tx = x + Math.cos(a) * L, ty = y + Math.sin(a) * L, mx = (x + tx) / 2, my = (y + ty) / 2, px = -Math.sin(a) * L * 0.32, py = Math.cos(a) * L * 0.32; linha(g, "M"+x+" "+y+" Q"+(mx+px)+" "+(my+py)+" "+tx+" "+ty+" Q"+(mx-px)+" "+(my-py)+" "+x+" "+y, B, 2.5); };
    folha(4, 80, -2.5, 60); folha(3, 30, -0.6, 60); folha(-1, -20, -2.6, 58); folha(3, -70, -0.5, 54); folha(10, -120, -1.45, 44);
  },
  "dra-coracoes": (g) => { linha(g, coracaoPath(0, 0, 60), B, 2.5); coracao(g, 74, -58, 18, C.rosaAntigo); linha(g, brilhoPath(-74, -60, 14), B, 2); },
  "dra-moldura": (g) => { linha(g, "M-100 140 L-100 -40 A100 100 0 0 1 100 -40 L100 140 Z", B, 2.5); linha(g, "M-88 128 L-88 -40 A88 88 0 0 1 88 -40 L88 128 Z", B, 1.4); },

  /* SÉRIO */
  "serio-seta-baixo": (g) => { linha(g, "M0 0 L0 180 M-30 148 L0 182 L30 148", B, 4); },
  "serio-seta-diagonal": (g) => { linha(g, "M0 140 L140 0 M88 0 L142 -2 L140 52", B, 4); },
  "serio-link": (g) => { const { w } = etiqueta(g, "LINK NA BIO", { contornoCor:B, contornoW:2.5, raio:0, fonte:F.sora, peso:700, tam:30, espaco:8, px:34, py:16 }); const x = w / 2 + 18; linha(g, "M"+x+" 0 L"+(x+64)+" 0", B, 2.5); linha(g, cabeca(x + 64, 0, 0, 14), B, 2.5); },
  "serio-sim-nao": (g) => { etiqueta(g, "SIM", { x:-100, fundo:B, cor:C.tinta, raio:0, fonte:F.sora, peso:700, tam:40, espaco:8, px:34, py:14 }); etiqueta(g, "NÃO", { x:100, contornoCor:B, contornoW:2.5, raio:0, fonte:F.sora, peso:700, tam:40, espaco:8, px:34, py:14 }); },
  "serio-responda": (g) => { etiqueta(g, "RESPONDA ABAIXO", { fundo:C.tinta, raio:0, cauda:true, fonte:F.sora, peso:700, tam:30, espaco:6, px:34, py:16 }); },
  "serio-foco": (g) => { t(g, "FOCO", { fonte:F.sora, peso:700, tam:110, espaco:16, y:-14 }); linha(g, "M-150 50 L150 50", B, 2); t(g, "MODO TRABALHO", { fonte:F.sora, peso:500, tam:22, espaco:10, y:80 }); },
  "serio-checklist": (g) => { ["PLANEJAR", "EXECUTAR", "REVISAR"].forEach((s, i) => { const y = -64 + i * 64; el("rect", { x:-160, y:y - 16, width:32, height:32, fill:"none", stroke:B, "stroke-width":2.5 }, g); if (i < 2) linha(g, "M-153 "+y+" L-146 "+(y+8)+" L-133 "+(y-8), B, 3); t(g, s, { fonte:F.sora, peso:500, tam:30, espaco:6, ancora:"start", x:-106, y }); }); },
  "serio-reuniao": (g) => { el("circle", { cx:-170, cy:0, r:13, fill:C.vermelho }, g); t(g, "EM REUNIÃO", { fonte:F.sora, peso:700, tam:44, espaco:10, ancora:"start", x:-132 }); },
  "serio-a-caminho": (g) => { t(g, "A CAMINHO", { fonte:F.sora, peso:700, tam:56, espaco:12, ancora:"end", x:40 }); linha(g, "M70 0 L184 0", B, 3); linha(g, cabeca(184, 0, 0, 18), B, 3); },
  "serio-evento": (g) => { t(g, "HOJE", { fonte:F.sora, peso:500, tam:26, espaco:12, y:-46 }); t(g, "NO EVENTO", { fonte:F.sora, peso:700, tam:58, espaco:10, y:10 }); linha(g, "M-40 62 L40 62", C.vermelho, 5); },
  "serio-fora": (g) => { t(g, "FORA DO", { fonte:F.sora, peso:500, tam:30, espaco:14, y:-38 }); t(g, "ESCRITÓRIO", { fonte:F.sora, peso:700, tam:60, espaco:10, y:20 }); },
  "serio-segunda": (g) => { t(g, "SEG", { fonte:F.sora, peso:700, tam:120, ancora:"end", x:0 }); linha(g, "M24 -50 L24 50", B, 2.5); t(g, "INÍCIO", { fonte:F.sora, peso:500, tam:28, espaco:10, ancora:"start", x:46, y:-18 }); t(g, "DA SEMANA", { fonte:F.sora, peso:500, tam:28, espaco:10, ancora:"start", x:46, y:22 }); },
  "serio-dia-live": (g) => { el("rect", { x:-110, y:-100, width:220, height:200, fill:"none", stroke:B, "stroke-width":3 }, g); el("rect", { x:-110, y:-100, width:220, height:46, fill:C.vermelho }, g); linha(g, "M-60 -116 L-60 -86 M60 -116 L60 -86", B, 5); t(g, "DIA DE", { fonte:F.sora, peso:500, tam:24, espaco:8, y:-10 }); t(g, "LIVE", { fonte:F.sora, peso:700, tam:64, espaco:6, y:46 }); },
  "serio-cantos": (g) => { const s = 120, L = 46; [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a, b]) => linha(g, "M"+(a*s)+" "+(b*(s-L))+" L"+(a*s)+" "+(b*s)+" L"+(a*(s-L))+" "+(b*s), B, 4)); },
  "serio-separador": (g) => { linha(g, "M-200 0 L-26 0", B, 2); el("circle", { cx:0, cy:0, r:8, fill:C.vermelho }, g); linha(g, "M26 0 L200 0", B, 2); },
  "serio-rec": (g) => { el("rect", { x:-110, y:-46, width:220, height:92, rx:10, fill:"none", stroke:B, "stroke-width":2.5 }, g); el("circle", { cx:-58, cy:0, r:16, fill:C.vermelho }, g); t(g, "REC", { fonte:F.sora, peso:700, tam:48, espaco:8, ancora:"start", x:-28 }); },

  /* MODERNO */
  "mod-status-m": (g) => { t(g, "STATUS:", { fonte:F.sora, peso:700, tam:26, espaco:8, x:-110, y:-46 }); t(g, "produtivo", { fonte:F.baloo, peso:800, tam:92, y:10 }); brilho(g, 212, -30, 16); },
  "mod-seta-rabisco": (g) => { linha(g, "M0 0 C 40 -60, 140 -60, 170 20", B, 7); linha(g, cabeca(170, 20, Math.atan2(80, 30), 30), B, 7); },
  "mod-olha-aqui": (g) => { t(g, "olha aqui", { fonte:F.mao, peso:700, tam:62, x:-40, y:-44 }); linha(g, "M70 -12 C 100 20, 100 60, 66 92", B, 5); linha(g, cabeca(66, 92, Math.atan2(32, -34), 22), B, 5); },
  "mod-seta-loop": (g) => { linha(g, "M-120 40 C -60 40, -40 -50, 0 -40 C 40 -30, 30 30, -10 20 C -50 10, 20 -60, 130 0", B, 6); linha(g, cabeca(130, 0, Math.atan2(60, 110), 26), B, 6); },
  "mod-link": (g) => { const { w } = etiqueta(g, "LINK AQUI", { fundo:C.rosaClaro, cor:C.tinta, fonte:F.sora, peso:700, tam:26, espaco:4, px:34, py:12 }); const x = w / 2 + 16; linha(g, "M"+x+" 16 L"+(x+40)+" -24", B, 5); linha(g, cabeca(x + 40, -24, -Math.PI / 4, 18), B, 5); },
  "mod-arrasta": (g) => { linha(g, "M-28 -106 L0 -130 L28 -106", B, 6); t(g, "arrasta pra", { fonte:F.mao, peso:700, tam:50, y:-64 }); t(g, "CIMA", { fonte:F.baloo, peso:800, tam:110, y:8 }); },
  "mod-clica": (g) => { t(g, "CLICA", { fonte:F.baloo, peso:800, tam:110, y:-14 }); t(g, "no link", { fonte:F.mao, peso:700, tam:54, x:90, y:56 }); },
  "mod-manda-pergunta": (g) => { t(g, "manda sua", { fonte:F.mao, peso:700, tam:52, x:-70, y:-58 }); t(g, "PERGUNTA", { fonte:F.baloo, peso:800, tam:96, y:6 }); linha(g, "M-60 62 C 0 56, 60 68, 140 58", B, 3); },
  "mod-isso-ou": (g) => { t(g, "ISSO", { fonte:F.baloo, peso:800, tam:90, ancora:"end", x:-40 }); t(g, "ou", { fonte:F.mao, peso:700, tam:64, y:4 }); t(g, "AQUILO", { fonte:F.baloo, peso:800, tam:90, ancora:"start", x:40 }); },
  "mod-vota": (g) => { const { w } = etiqueta(g, "VOTA AÍ", { fundo:C.rosaClaro, cor:C.tinta, fonte:F.sora, peso:700, tam:28, espaco:4, px:52, py:14 }); coracao(g, -w / 2 + 28, 1, 10, C.tinta); },
  "mod-praia": (g) => { t(g, "partiu", { fonte:F.mao, peso:700, tam:56, x:-70, y:-58 }); t(g, "PRAIA", { fonte:F.baloo, peso:800, tam:120, y:10 }); const cx = 190, cy = -58; el("circle", { cx, cy, r:14, fill:"none", stroke:B, "stroke-width":4 }, g); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; linha(g, "M"+(cx+Math.cos(a)*22)+" "+(cy+Math.sin(a)*22)+" L"+(cx+Math.cos(a)*31)+" "+(cy+Math.sin(a)*31), B, 4); } },
  "mod-amigas": (g) => { t(g, "noite das", { fonte:F.mao, peso:700, tam:54, x:-60, y:-58 }); t(g, "AMIGAS", { fonte:F.baloo, peso:800, tam:110, y:8 }); brilho(g, 218, -30, 16); brilho(g, 242, 6, 8); },
  "mod-amigos": (g) => { t(g, "noite dos", { fonte:F.mao, peso:700, tam:54, x:-60, y:-58 }); t(g, "AMIGOS", { fonte:F.baloo, peso:800, tam:110, y:8 }); brilho(g, 218, -30, 16); brilho(g, 242, 6, 8); },
  "mod-segunda": (g) => { t(g, "bora que é", { fonte:F.mao, peso:700, tam:54, x:-50, y:-58 }); t(g, "SEGUNDA", { fonte:F.baloo, peso:800, tam:100, y:8 }); },
  "mod-domingou": (g) => { t(g, "DOMINGOU", { fonte:F.baloo, peso:800, tam:100 }); t(g, "sem pressa", { fonte:F.mao, peso:700, tam:50, x:80, y:66 }); },
  "mod-coracoes": (g) => { coracao(g, 0, 0, 46); coracao(g, 72, -48, 22); coracao(g, 66, 42, 14); },
  "mod-brilhos": (g) => { brilho(g, 0, 0, 56); brilho(g, 66, -52, 24); brilho(g, -58, 52, 16); },

  /* CRIATIVO */
  "cri-seta-rosa": (g) => tracos(g, ["M0 0 C 50 -50, 130 -40, 150 30", cabeca(150, 30, Math.atan2(70, 20), 30)], C.rosaPo, 11),
  "cri-seta-salvia": (g) => { tracos(g, ["M0 0 C -20 50, 20 100, 0 150", cabeca(0, 150, Math.PI / 2, 28)], C.salvia, 11); [[44, 20], [-42, 74], [40, 124]].forEach(([x, y]) => forma(g, "circle", { cx:x, cy:y, r:8 }, C.rosaClaro, 5)); },
  "cri-seta-onda": (g) => tracos(g, ["M0 0 Q 35 -30 70 0 T 140 0 T 210 0", cabeca(210, 0, Math.atan2(30, 35), 28)], C.terracota, 10),
  "cri-link": (g) => { const { w } = etiqueta(g, "link aqui", { fundo:C.rosaClaro, cor:C.terracota, fonte:F.mao, peso:700, tam:58, px:36, py:8, borda:7 }); coracao(g, w / 2 - 8, -36, 16, C.rosaPo, 5); },
  "cri-arrasta": (g) => { tracos(g, ["M-40 -72 L0 -106 L40 -72"], C.salvia, 11); etiqueta(g, "arrasta pra cima", { fundo:C.creme, cor:C.terracota, fonte:F.mao, peso:700, tam:56, px:32, py:8, borda:7 }); },
  "cri-toca": (g) => { const { w } = etiqueta(g, "toca aqui", { fundo:C.salvia, cor:"#fff", fonte:F.mao, peso:700, tam:60, px:36, py:8, borda:7 }); brilho(g, w / 2, -42, 18, C.bege, 5); },
  "cri-pergunta": (g) => { etiqueta(g, "me pergunta", { fundo:C.rosaPo, cor:"#fff", fonte:F.mao, peso:700, tam:60, raio:28, cauda:true, px:36, py:8, borda:7 }); },
  "cri-sim-nao": (g) => { forma(g, "circle", { cx:-80, cy:0, r:62 }, C.salvia, 7); t(g, "sim", { fonte:F.mao, peso:700, tam:62, cor:"#fff", x:-80, y:-2 }); forma(g, "circle", { cx:80, cy:0, r:62 }, C.rosaPo, 7); t(g, "não", { fonte:F.mao, peso:700, tam:62, cor:"#fff", x:80, y:-2 }); },
  "cri-voce-prefere": (g) => { t(g, "você prefere?", { fonte:F.script, peso:400, tam:96, cor:C.terracota, borda:12 }); },
  "cri-to-do": (g) => { const gr = el("g", { transform:"rotate(2)" }, g); forma(gr, "rect", { x:-130, y:-130, width:260, height:260, rx:6 }, C.creme, 6); el("rect", { x:-46, y:-148, width:92, height:32, fill:C.salvia, opacity:.9, transform:"rotate(-4)" }, gr); t(gr, "to do", { fonte:F.mao, peso:700, tam:58, cor:C.terracota, y:-74 }); [-14, 40, 94].forEach((y, i) => { el("rect", { x:-98, y:y - 13, width:26, height:26, rx:4, fill:"none", stroke:C.terracota, "stroke-width":3 }, gr); if (i === 0) linha(gr, "M-93 "+y+" L-86 "+(y+7)+" L-74 "+(y-8), C.terracota, 3.5); linha(gr, "M-56 "+(y+6)+" L96 "+(y+6), C.terracota, 2); }); },
  "cri-partiu": (g) => { t(g, "partiu", { fonte:F.script, peso:400, tam:120, cor:C.terracota, borda:13 }); brilho(g, 176, -52, 18, C.rosaPo, 6); },
  "cri-sol": (g) => { for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; traco(g, "M"+(Math.cos(a)*72)+" "+(Math.sin(a)*72)+" L"+(Math.cos(a)*94)+" "+(Math.sin(a)*94), "#F6C35A", 9); } forma(g, "circle", { cx:0, cy:0, r:54 }, "#F6D58A", 7); t(g, "dia de sol", { fonte:F.mao, peso:700, tam:56, cor:C.terracota, borda:10, y:128 }); },
  "cri-sextou": (g) => { t(g, "sextou", { fonte:F.script, peso:400, tam:120, cor:C.rosaPo, borda:13 }); coracao(g, 182, -48, 16, C.terracota, 5); },
  "cri-segunda": (g) => { t(g, "segunda de novo", { fonte:F.mao, peso:700, tam:82, cor:C.terracota, borda:12 }); },
  "cri-domingo": (g) => { t(g, "domingo", { fonte:F.script, peso:400, tam:120, cor:C.salvia, borda:13 }); brilho(g, 200, -50, 18, C.bege, 5); },
  "cri-obrigada": (g) => { t(g, "obrigada", { fonte:F.script, peso:400, tam:116, cor:C.rosaPo, borda:13 }); coracao(g, 204, -42, 18, C.terracota, 5); coracao(g, 230, -10, 9, C.rosaClaro, 4); },
  "cri-obrigado": (g) => { t(g, "obrigado", { fonte:F.script, peso:400, tam:116, cor:C.salvia, borda:13 }); coracao(g, 204, -42, 18, C.terracota, 5); coracao(g, 230, -10, 9, C.bege, 4); },
  "cri-amei": (g) => { t(g, "amei!", { fonte:F.mao, peso:700, tam:120, cor:C.terracota, borda:13 }); coracao(g, 128, -44, 22, C.rosaPo, 6); },

  /* CHAMATIVO */
  "cham-seta-curva": (g) => tracos(g, ["M0 0 C 60 -60, 150 -40, 160 40", cabeca(160, 40, Math.atan2(80, 10), 36)], C.rosa, 14),
  "cham-seta-baixo": (g) => tracos(g, ["M0 0 L0 150", cabeca(0, 150, Math.PI / 2, 40)], C.azul, 16),
  "cham-sim-nao": (g) => { etiqueta(g, "SIM", { x:-104, fundo:C.verde, cor:"#fff", fonte:F.baloo, peso:800, tam:64, px:30, py:10, borda:7 }); etiqueta(g, "NÃO", { x:110, fundo:C.vermelho, cor:"#fff", fonte:F.baloo, peso:800, tam:64, px:30, py:10, borda:7 }); },
  "cham-treino": (g) => { const { w } = etiqueta(g, "TREINO PAGO", { fundo:C.verde, cor:"#fff", fonte:F.baloo, peso:800, tam:60, raio:12, px:30, py:12, borda:7 }); brilho(g, w / 2, -44, 22, C.amarelo, 6); g.setAttribute("transform", "rotate(-4)"); },
  "cham-cafe": (g) => { t(g, "café primeiro", { fonte:F.baloo, peso:800, tam:90, cor:C.laranja, contorno:C.tinta, borda:12 }); },
  "cham-foco": (g) => { t(g, "foco!", { fonte:F.bric, peso:800, tam:120, cor:C.azul, contorno:C.tinta, borda:12 }); g.setAttribute("transform", "rotate(-5)"); },
  "cham-role": (g) => { explosao(g, "rolê!", { fundo:C.rosa, cor:"#fff", tam:66 }); },
  "cham-bora": (g) => { t(g, "bora?", { fonte:F.baloo, peso:800, tam:120, cor:C.verde, contorno:C.tinta, borda:12 }); g.setAttribute("transform", "rotate(-5)"); },
  "cham-segundou": (g) => { t(g, "segundou!", { fonte:F.baloo, peso:800, tam:100, cor:C.azul, contorno:C.tinta, borda:12 }); g.setAttribute("transform", "rotate(-5)"); },
  "cham-domingou": (g) => { t(g, "domingou", { fonte:F.bric, peso:800, tam:96, cor:C.rosa, contorno:C.tinta, borda:12 }); brilho(g, 236, -50, 24, C.amarelo, 6); },
  "cham-raio": (g) => { const d = "M30 -110 L-50 15 L-2 15 L-30 110 L55 -25 L8 -25 L40 -110 Z"; forma(g, "path", { d }, C.amarelo, 8); el("path", { d, fill:"none", stroke:C.tinta, "stroke-width":5, "stroke-linejoin":"round" }, g); },
  "cham-estrela": (g) => { forma(g, "path", { d: estrelaPath(0, 0, 5, 92, 40) }, C.rosa, 8); brilho(g, 92, -76, 20, C.amarelo, 6); },
  "cham-coracao": (g) => { coracao(g, 0, 0, 80, C.vermelho, 8); linha(g, "M-54 -12 C -56 -30, -46 -40, -32 -42", "#fff", 9); },

  /* ===== MARCAÇÕES (Walter, 24/12/2026): rótulo + seta pontilhada, pra apontar parte da foto ===== */
  /* sem texto: a pessoa escreve com o Aa do Instagram */
  "mar-min-curva": (g) => { el("circle", { cx:0, cy:0, r:5.5, fill:B }, g); pontilhado(g, "M0 0 C 80 -10, 150 40, 160 130"); linha(g, cabeca(160, 130, Math.atan2(90, 10), 18)); },
  "mar-min-reta": (g) => { el("circle", { cx:0, cy:0, r:5.5, fill:B }, g); pontilhado(g, "M0 0 L220 0"); linha(g, cabeca(220, 0, 0, 18)); },
  "mar-min-converge": (g) => { pontilhado(g, "M-200 0 L-30 0"); linha(g, cabeca(-30, 0, 0, 16)); pontilhado(g, "M200 0 L30 0"); linha(g, cabeca(30, 0, Math.PI, 16)); el("circle", { cx:-206, cy:0, r:5.5, fill:"#E048B8" }, g); el("circle", { cx:206, cy:0, r:5.5, fill:"#C8E03A" }, g); },
  "mar-min-tripla": (g) => { [-22, 0, 22].forEach((x) => { el("circle", { cx:x, cy:0, r:5.5, fill:B }, g); pontilhado(g, "M"+x+" 0 L"+x+" 150"); linha(g, cabeca(x, 150, Math.PI / 2, 14)); }); },
  "mar-min-arco": (g) => { pontilhado(g, "M-150 -110 C -150 40, -60 110, -14 112"); linha(g, cabeca(-14, 112, 0.05, 16)); pontilhado(g, "M150 -110 C 150 40, 60 110, 14 112"); linha(g, cabeca(14, 112, Math.PI - 0.05, 16)); },
  "mar-min-olho": (g) => { pontilhado(g, "M-120 0 C -70 50, 70 50, 120 0", "#3FC1E6", 3.5); linha(g, cabeca(120, 0, -0.75, 16), "#3FC1E6", 3.5); pontilhado(g, "M-100 18 C -40 100, 60 96, 110 70", "#3D5BD9", 3); el("circle", { cx:112, cy:70, r:6, fill:"#3D5BD9" }, g); },

  /* SAÚDE: estética, odonto, nutri (texto branco caixa alta, ponta colorida) */
  "mar-dra-expressao": (g) => marca(g, ["LINHAS DE", "EXPRESSÃO"], { curva:"reta", ponta:"#E048B8" }),
  "mar-dra-glabela": (g) => marca(g, ["RUGAS DA", "GLABELA"], { curva:"sobe", ponta:"#F3D23C" }),
  "mar-dra-olheira": (g) => marca(g, ["OLHEIRA"], { lado:"esq", curva:"cima", ponta:"#3FC1E6" }),
  "mar-dra-bigode": (g) => marca(g, ["BIGODE", "CHINÊS"], { lado:"dir", curva:"baixo" }),
  "mar-dra-mandibula": (g) => marca(g, ["CONTORNO", "MANDIBULAR"], { lado:"esq", curva:"cima" }),
  "mar-dra-sustentacao": (g) => marca(g, ["PERDA DE", "SUSTENTAÇÃO"], { curva:"tripla" }),
  "mar-dra-area": (g) => marca(g, ["ÁREA", "TRATADA"], { curva:"baixo", ponta:"#F3D23C" }),
  "mar-dra-sorriso": (g) => marca(g, ["SORRISO", "GENGIVAL"], { lado:"esq", curva:"reta", ponta:C.rosaAntigo }),
  "mar-dra-proteina": (g) => marca(g, ["PROTEÍNA", "MAGRA"], { curva:"baixo", ponta:"#8BD17C" }),
  "mar-dra-fibras": (g) => marca(g, ["FIBRAS"], { lado:"esq", curva:"baixo", ponta:"#8BD17C" }),

  /* SÉRIO: imóveis, negócios (caixa alta espaçada, traço fino) */
  "mar-ser-vista": (g) => marca(g, ["VISTA LIVRE"], { curva:"reta", tam:22, peso:500, espaco:5, w:2.5 }),
  "mar-ser-suite": (g) => marca(g, ["SUÍTE", "MASTER"], { lado:"esq", tam:22, peso:500, espaco:5, w:2.5 }),
  "mar-ser-varanda": (g) => marca(g, ["VARANDA", "GOURMET"], { curva:"cima", tam:22, peso:500, espaco:5, w:2.5 }),
  "mar-ser-detalhe": (g) => marca(g, ["DETALHE", "QUE IMPORTA"], { lado:"esq", curva:"reta", tam:22, peso:500, espaco:5, w:2.5, ponta:C.vermelho }),

  /* MODERNO: moda, fitness, comida (ponta rosa) */
  "mar-mod-peca": (g) => marca(g, ["PEÇA-CHAVE"], { curva:"baixo", ponta:C.rosaClaro, w:3.5 }),
  "mar-mod-achadinho": (g) => marca(g, ["ACHADINHO"], { lado:"esq", curva:"reta", ponta:C.rosaClaro, w:3.5 }),
  "mar-mod-tecido": (g) => marca(g, ["TECIDO", "LEVE"], { curva:"cima", ponta:C.rosaClaro, w:3.5 }),
  "mar-mod-gluteo": (g) => marca(g, ["ATIVA", "GLÚTEO"], { lado:"esq", curva:"baixo", ponta:C.rosaClaro, w:3.5 }),
  "mar-mod-postura": (g) => marca(g, ["POSTURA", "CERTA"], { curva:"tripla", ponta:C.rosaClaro, w:3.5 }),
  "mar-mod-crocante": (g) => marca(g, ["CROCANTE", "POR FORA"], { curva:"reta", ponta:C.rosaClaro, w:3.5 }),

  /* CRIATIVO: pastel com recorte branco */
  "mar-cri-detalhe": (g) => marca(g, ["amei esse", "detalhe"], { fonte:F.mao, peso:700, tam:46, espaco:0, cor:C.rosaPo, corTexto:C.terracota, borda:7, w:5 }),
  "mar-cri-favorito": (g) => marca(g, ["meu favorito"], { lado:"esq", curva:"cima", fonte:F.mao, peso:700, tam:48, espaco:0, cor:C.salvia, corTexto:C.terracota, borda:7, w:5 }),
  "mar-cri-seta": (g) => { pontilhado(g, "M0 0 C 70 -40, 150 0, 160 90", C.rosaPo, 6, 7); linha(g, cabeca(160, 90, Math.atan2(90, 10), 22), "#fff", 20); linha(g, cabeca(160, 90, Math.atan2(90, 10), 22), C.rosaPo, 6); coracao(g, -10, 0, 16, C.terracota, 5); },

  /* CHAMATIVO: etiqueta forte + seta pontilhada grossa */
  "mar-cham-detalhe": (g) => { etiqueta(g, "olha o detalhe", { fundo:C.amarelo, cor:C.tinta, fonte:F.baloo, peso:800, tam:52, px:30, py:10, borda:7 }); pontilhado(g, "M0 50 C 0 100, 40 130, 80 150", C.laranja, 8, 7); linha(g, cabeca(80, 150, Math.atan2(20, 40), 26), "#fff", 22); linha(g, cabeca(80, 150, Math.atan2(20, 40), 26), C.laranja, 8); },
  "mar-cham-novidade": (g) => { etiqueta(g, "NOVIDADE", { fundo:C.rosa, cor:"#fff", fonte:F.baloo, peso:800, tam:56, px:30, py:10, borda:7 }); pontilhado(g, "M0 -50 C 0 -100, -40 -130, -90 -140", C.rosa, 8, 7); linha(g, cabeca(-90, -140, Math.atan2(-10, -50), 26), "#fff", 22); linha(g, cabeca(-90, -140, Math.atan2(-10, -50), 26), C.rosa, 8); },
  "mar-cham-seta": (g) => { el("circle", { cx:0, cy:0, r:13, fill:C.azul, stroke:"#fff", "stroke-width":7 }, g); pontilhado(g, "M0 0 C 90 -20, 170 30, 180 130", C.azul, 9, 7); linha(g, cabeca(180, 130, Math.atan2(100, 10), 30), "#fff", 23); linha(g, cabeca(180, 130, Math.atan2(100, 10), 30), C.azul, 9); },
};
`;

/* [id, nome na galeria (e alt), tema, estilo, gênero?], na ordem da galeria.
   Gênero (Walter, 24/12/2026: "versao masculina e feminina... pra nao ficar com
   tudo pro feminino"): "f" ou "m" só nas que têm palavra com gênero, sempre em par.
   O filtro "Para" da galeria esconde o par que não serve. */
const FIGURINHAS = [
  ["min-seta", "Seta fina", "setas", "minimalista"],
  ["min-seta-baixo", "Seta fina pra baixo", "setas", "minimalista"],
  ["min-seta-curva", "Seta com laço", "setas", "minimalista"],
  ["min-link", "Link aqui", "acao", "minimalista"],
  ["min-arrasta", "Arrasta pra cima", "acao", "minimalista"],
  ["min-veja-mais", "Veja mais", "acao", "minimalista"],
  ["min-pergunta", "Me conta tudo", "enquete", "minimalista"],
  ["min-sim-nao", "Sim ou não", "enquete", "minimalista"],
  ["min-me-pergunta", "Pergunta pra mim", "enquete", "minimalista"],
  ["min-cafe", "Café", "rotina", "minimalista"],
  ["min-agua", "Beba água", "rotina", "minimalista"],
  ["min-treino", "Treino feito", "rotina", "minimalista"],
  ["min-partiu", "Partiu", "sair", "minimalista"],
  ["min-modo-viagem", "Modo viagem", "sair", "minimalista"],
  ["min-jantar", "Jantar fora", "sair", "minimalista"],
  ["min-bom-dia", "Bom dia", "datas", "minimalista"],
  ["min-boa-noite", "Boa noite", "datas", "minimalista"],
  ["min-segunda", "Segunda, foco total", "datas", "minimalista"],
  ["min-novo-post", "Novo post", "frases", "minimalista"],
  ["min-em-breve", "Em breve", "frases", "minimalista"],
  ["min-obrigada", "Obrigada", "frases", "minimalista", "f"],
  ["min-obrigado", "Obrigado", "frases", "minimalista", "m"],
  ["min-coracao", "Coração de linha", "enfeite", "minimalista"],
  ["min-brilhos", "Brilhos de linha", "enfeite", "minimalista"],
  ["min-estrelas", "Estrelas de linha", "enfeite", "minimalista"],
  ["mar-min-curva", "Seta pontilhada curva", "marcacao", "minimalista"],
  ["mar-min-reta", "Seta pontilhada reta", "marcacao", "minimalista"],
  ["mar-min-converge", "Duas setas pro centro", "marcacao", "minimalista"],
  ["mar-min-tripla", "Três setas pra baixo", "marcacao", "minimalista"],
  ["mar-min-arco", "Arco de contorno", "marcacao", "minimalista"],
  ["mar-min-olho", "Marcação de olheira", "marcacao", "minimalista"],

  ["dra-seta-coracao", "Seta com coração", "setas", "doutoras"],
  ["dra-aqui", "Aqui", "setas", "doutoras"],
  ["dra-veja-abaixo", "Veja abaixo", "setas", "doutoras"],
  ["dra-agende", "Agende seu horário", "acao", "doutoras"],
  ["dra-consulta", "Consulta marcada", "acao", "doutoras"],
  ["dra-link-bio", "Link na bio", "acao", "doutoras"],
  ["dra-tira-duvidas", "Tira-dúvidas", "enquete", "doutoras"],
  ["dra-voce-sabia", "Você sabia?", "enquete", "doutoras"],
  ["dra-mito-verdade", "Mito ou verdade", "enquete", "doutoras"],
  ["dra-autocuidado", "O autocuidado", "rotina", "doutoras"],
  ["dra-skincare", "Skincare da noite", "rotina", "doutoras"],
  ["dra-bastidores", "Bastidores do consultório", "rotina", "doutoras"],
  ["dra-congresso", "A caminho do congresso", "sair", "doutoras"],
  ["dra-evento", "Hoje tem evento", "sair", "doutoras"],
  ["dra-folga", "Dia de folga", "sair", "doutoras"],
  ["dra-calendario", "Calendário com dia marcado", "datas", "doutoras"],
  ["dra-bom-dia", "Bom dia com cuidado", "datas", "doutoras"],
  ["dra-sexta", "Sextou com autoestima", "datas", "doutoras"],
  ["dra-agenda-aberta", "Agenda aberta", "frases", "doutoras"],
  ["dra-dica", "Dica da doutora", "frases", "doutoras", "f"],
  ["dra-dica-doutor", "Dica do doutor", "frases", "doutoras", "m"],
  ["dra-antes-depois", "Antes e depois", "frases", "doutoras"],
  ["dra-resultado", "Resultado natural", "frases", "doutoras"],
  ["dra-voce-mais", "Você + autocuidado", "frases", "doutoras"],
  ["dra-folhas", "Raminho de folhas", "enfeite", "doutoras"],
  ["dra-coracoes", "Corações finos", "enfeite", "doutoras"],
  ["dra-moldura", "Moldura em arco", "enfeite", "doutoras"],
  ["mar-dra-expressao", "Linhas de expressão", "marcacao", "doutoras"],
  ["mar-dra-glabela", "Rugas da glabela", "marcacao", "doutoras"],
  ["mar-dra-olheira", "Olheira", "marcacao", "doutoras"],
  ["mar-dra-bigode", "Bigode chinês", "marcacao", "doutoras"],
  ["mar-dra-mandibula", "Contorno mandibular", "marcacao", "doutoras"],
  ["mar-dra-sustentacao", "Perda de sustentação", "marcacao", "doutoras"],
  ["mar-dra-area", "Área tratada", "marcacao", "doutoras"],
  ["mar-dra-sorriso", "Sorriso gengival", "marcacao", "doutoras"],
  ["mar-dra-proteina", "Proteína magra", "marcacao", "doutoras"],
  ["mar-dra-fibras", "Fibras", "marcacao", "doutoras"],

  ["serio-seta", "Seta reta", "setas", "serio"],
  ["serio-seta-baixo", "Seta reta pra baixo", "setas", "serio"],
  ["serio-seta-diagonal", "Seta diagonal", "setas", "serio"],
  ["serio-saiba-mais", "Saiba mais", "acao", "serio"],
  ["serio-leia", "Leia até o fim", "acao", "serio"],
  ["serio-link", "Link na bio", "acao", "serio"],
  ["serio-pergunta", "Pergunta da semana", "enquete", "serio"],
  ["serio-sim-nao", "Sim ou não", "enquete", "serio"],
  ["serio-responda", "Responda abaixo", "enquete", "serio"],
  ["serio-foco", "Foco, modo trabalho", "rotina", "serio"],
  ["serio-checklist", "Checklist", "rotina", "serio"],
  ["serio-reuniao", "Em reunião", "rotina", "serio"],
  ["serio-a-caminho", "A caminho", "sair", "serio"],
  ["serio-evento", "Hoje no evento", "sair", "serio"],
  ["serio-fora", "Fora do escritório", "sair", "serio"],
  ["serio-agenda", "Agenda da semana", "datas", "serio"],
  ["serio-segunda", "Segunda, início da semana", "datas", "serio"],
  ["serio-dia-live", "Dia de live", "datas", "serio"],
  ["serio-importante", "Importante", "frases", "serio"],
  ["serio-atencao", "Atenção", "frases", "serio"],
  ["serio-novo-conteudo", "Novo conteúdo", "frases", "serio"],
  ["serio-dica-01", "Dica 01", "frases", "serio"],
  ["serio-cantos", "Cantos de foco", "enfeite", "serio"],
  ["serio-separador", "Separador", "enfeite", "serio"],
  ["serio-rec", "REC", "enfeite", "serio"],
  ["mar-ser-vista", "Vista livre", "marcacao", "serio"],
  ["mar-ser-suite", "Suíte master", "marcacao", "serio"],
  ["mar-ser-varanda", "Varanda gourmet", "marcacao", "serio"],
  ["mar-ser-detalhe", "Detalhe que importa", "marcacao", "serio"],

  ["mod-seta-rabisco", "Seta grossa", "setas", "moderno"],
  ["mod-olha-aqui", "Olha aqui", "setas", "moderno"],
  ["mod-seta-loop", "Seta com volta", "setas", "moderno"],
  ["mod-link", "Link aqui", "acao", "moderno"],
  ["mod-arrasta", "Arrasta pra cima", "acao", "moderno"],
  ["mod-clica", "Clica no link", "acao", "moderno"],
  ["mod-manda-pergunta", "Manda sua pergunta", "enquete", "moderno"],
  ["mod-isso-ou", "Isso ou aquilo", "enquete", "moderno"],
  ["mod-vota", "Vota aí", "enquete", "moderno"],
  ["mod-diario", "Um pouco da minha rotina", "rotina", "moderno"],
  ["mod-status", "Status produtiva", "rotina", "moderno", "f"],
  ["mod-status-m", "Status produtivo", "rotina", "moderno", "m"],
  ["mod-descanso", "Dia de descanso", "rotina", "moderno"],
  ["mod-role", "Hoje tem rolê", "sair", "moderno"],
  ["mod-praia", "Partiu praia", "sair", "moderno"],
  ["mod-amigas", "Noite das amigas", "sair", "moderno", "f"],
  ["mod-amigos", "Noite dos amigos", "sair", "moderno", "m"],
  ["mod-enfim-sexta", "Enfim sexta", "datas", "moderno"],
  ["mod-segunda", "Bora que é segunda", "datas", "moderno"],
  ["mod-domingou", "Domingou", "datas", "moderno"],
  ["mod-novo-ciclo", "Novo ciclo", "frases", "moderno"],
  ["mod-mood", "Mood", "frases", "moderno"],
  ["mod-meu-momento", "Meu momento", "frases", "moderno"],
  ["mod-bastidores", "Bastidores", "frases", "moderno"],
  ["mod-carimbo", "Carimbo feito com amor", "enfeite", "moderno"],
  ["mod-coracoes", "Corações", "enfeite", "moderno"],
  ["mod-brilhos", "Brilhos", "enfeite", "moderno"],
  ["mar-mod-peca", "Peça-chave", "marcacao", "moderno"],
  ["mar-mod-achadinho", "Achadinho", "marcacao", "moderno"],
  ["mar-mod-tecido", "Tecido leve", "marcacao", "moderno"],
  ["mar-mod-gluteo", "Ativa glúteo", "marcacao", "moderno"],
  ["mar-mod-postura", "Postura certa", "marcacao", "moderno"],
  ["mar-mod-crocante", "Crocante por fora", "marcacao", "moderno"],

  ["cri-seta-rosa", "Seta rosa", "setas", "criativo"],
  ["cri-seta-salvia", "Seta verde com bolinhas", "setas", "criativo"],
  ["cri-seta-onda", "Seta em onda", "setas", "criativo"],
  ["cri-link", "Link aqui", "acao", "criativo"],
  ["cri-arrasta", "Arrasta pra cima", "acao", "criativo"],
  ["cri-toca", "Toca aqui", "acao", "criativo"],
  ["cri-pergunta", "Me pergunta", "enquete", "criativo"],
  ["cri-sim-nao", "Sim ou não", "enquete", "criativo"],
  ["cri-voce-prefere", "Você prefere?", "enquete", "criativo"],
  ["cri-cafe", "Xícara de café", "rotina", "criativo"],
  ["cri-lembrete", "Lembrete", "rotina", "criativo"],
  ["cri-to-do", "To do", "rotina", "criativo"],
  ["cri-look", "Look do dia", "sair", "criativo"],
  ["cri-partiu", "Partiu", "sair", "criativo"],
  ["cri-sol", "Dia de sol", "sair", "criativo"],
  ["cri-sextou", "Sextou", "datas", "criativo"],
  ["cri-segunda", "Segunda de novo", "datas", "criativo"],
  ["cri-domingo", "Domingo", "datas", "criativo"],
  ["cri-novo-post", "New post", "frases", "criativo"],
  ["cri-amei", "Amei", "frases", "criativo"],
  ["cri-obrigada", "Obrigada", "frases", "criativo", "f"],
  ["cri-obrigado", "Obrigado", "frases", "criativo", "m"],
  ["cri-fita-rosa", "Fita rosa de bolinha", "enfeite", "criativo"],
  ["cri-fita-xadrez", "Fita xadrez", "enfeite", "criativo"],
  ["cri-fita-listras", "Fita listrada", "enfeite", "criativo"],
  ["cri-flores", "Florzinhas", "enfeite", "criativo"],
  ["cri-coracao", "Coração costurado", "enfeite", "criativo"],
  ["mar-cri-detalhe", "Amei esse detalhe", "marcacao", "criativo"],
  ["mar-cri-favorito", "Meu favorito", "marcacao", "criativo"],
  ["mar-cri-seta", "Seta pontilhada com coração", "marcacao", "criativo"],

  ["seta-dupla", "Seta dupla", "setas", "chamativo"],
  ["cham-seta-curva", "Seta curva rosa", "setas", "chamativo"],
  ["cham-seta-baixo", "Seta azul pra baixo", "setas", "chamativo"],
  ["arrasta-pra-cima", "Arrasta pra cima", "acao", "chamativo"],
  ["toca-aqui", "Toca aqui", "acao", "chamativo"],
  ["corre-la", "Corre lá", "acao", "chamativo"],
  ["vota-aqui", "Vota aqui", "enquete", "chamativo"],
  ["responde-ai", "Responde aí", "enquete", "chamativo"],
  ["cham-sim-nao", "Sim ou não", "enquete", "chamativo"],
  ["cham-treino", "Treino pago", "rotina", "chamativo"],
  ["cham-cafe", "Café primeiro", "rotina", "chamativo"],
  ["cham-foco", "Foco", "rotina", "chamativo"],
  ["sair-partiu", "Partiu", "sair", "chamativo"],
  ["cham-role", "Rolê", "sair", "chamativo"],
  ["cham-bora", "Bora?", "sair", "chamativo"],
  ["sextou", "Sextou", "datas", "chamativo"],
  ["cham-segundou", "Segundou", "datas", "chamativo"],
  ["cham-domingou", "Domingou", "datas", "chamativo"],
  ["chegou", "Chegou", "frases", "chamativo"],
  ["promo", "Promo", "frases", "chamativo"],
  ["cham-ultimas-vagas", "Últimas vagas", "frases", "chamativo"],
  ["cham-oferta", "Oferta", "frases", "chamativo"],
  ["cham-olha-isso", "Olha isso", "frases", "chamativo"],
  ["cham-raio", "Raio", "enfeite", "chamativo"],
  ["cham-estrela", "Estrela", "enfeite", "chamativo"],
  ["cham-coracao", "Coração", "enfeite", "chamativo"],
  ["mar-cham-detalhe", "Olha o detalhe", "marcacao", "chamativo"],
  ["mar-cham-novidade", "Novidade", "marcacao", "chamativo"],
  ["mar-cham-seta", "Seta pontilhada azul", "marcacao", "chamativo"],
];

/* Fontes locais do app (public/fonts) entram como data URL: a página do
   gerador não tem endereço, então file:// seria bloqueado. */
async function fonteLocal(familia, arquivo, peso, estilo = "normal") {
  const b64 = (await readFile(path.join(RAIZ, "public/fonts", arquivo))).toString("base64");
  return `@font-face{font-family:${familia};src:url(data:font/woff;base64,${b64}) format("woff");font-weight:${peso};font-style:${estilo};font-display:block}`;
}

const FONTES_CHECAR = ["800 64px 'Baloo 2'", "700 64px Caveat", "64px 'Grand Hotel'", "700 64px Sora", "500 64px Sora", "400 64px DMSerif",
  "italic 400 64px DMSerif", "800 64px Fraunces", "64px GreatVibes", "64px Allura", "800 64px Bricolage"];

const LADO = 320; // maior lado em px CSS; com escala 3 o PNG sai com ~960px

async function main() {
  const locais = (await Promise.all([
    fonteLocal("Sora", "sora-700.woff", 700), fonteLocal("Sora", "sora-500.woff", 500),
    fonteLocal("DMSerif", "dmserif-400.woff", 400), fonteLocal("DMSerif", "dmserif-italic.woff", 400, "italic"),
    fonteLocal("Fraunces", "fraunces-800.woff", 800), fonteLocal("GreatVibes", "assin-great-vibes.woff", 400),
    fonteLocal("Allura", "assin-allura.woff", 400), fonteLocal("Bricolage", "bricolage-800.woff", 800),
  ])).join("\n");
  const HTML = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@800&family=Caveat:wght@700&family=Grand+Hotel&display=block" rel="stylesheet">
<style>${locais}
html,body{margin:0;background:transparent}#palco{display:inline-flex;padding:40px}
svg.fig{overflow:visible;filter:drop-shadow(0 5px 4px rgba(0,0,0,.18))}
svg.fig.branco{filter:drop-shadow(0 1px 2px rgba(0,0,0,.35)) drop-shadow(0 0 10px rgba(0,0,0,.18))}</style></head>
<body><svg id="medidor" width="0" height="0" style="position:absolute"></svg><div id="palco"></div></body></html>`;

  const temas = new Set(CATEGORIAS.map((c) => c.id)), estilos = new Set(ESTILOS.map((e) => e.id));
  for (const [id, , tema, estilo, genero] of FIGURINHAS) {
    if (genero && genero !== "f" && genero !== "m") throw new Error(`gênero inválido em ${id}: ${genero}`);
    if (!temas.has(tema)) throw new Error(`tema desconhecido em ${id}: ${tema}`);
    if (!estilos.has(estilo)) throw new Error(`estilo desconhecido em ${id}: ${estilo}`);
  }

  await rm(SAIDA, { recursive: true, force: true });
  await mkdir(SAIDA, { recursive: true });
  const nav = await chromium.launch({ channel: process.env.PW_CANAL || undefined });
  const pag = await nav.newPage({ deviceScaleFactor: 3, viewport: { width: 1400, height: 900 } });
  await pag.setContent(HTML, { waitUntil: "networkidle" });
  await pag.evaluate((fs) => Promise.all(fs.map((f) => document.fonts.load(f))), FONTES_CHECAR);
  const faltando = await pag.evaluate((fs) => fs.filter((f) => !document.fonts.check(f)), FONTES_CHECAR);
  if (faltando.length) throw new Error("Fontes não carregaram: " + faltando.join(", "));
  await pag.addScriptTag({ content: DESENHOS + "\nwindow.__DESENHOS = DESENHOS; window.__el = el;" });

  const lista = [];
  for (const [id, nome, categoria, estilo, genero] of FIGURINHAS) {
    const dim = await pag.evaluate(({ id, LADO, branco }) => {
      const palco = document.getElementById("palco"); palco.innerHTML = "";
      const svg = window.__el("svg", { class: branco ? "fig branco" : "fig", xmlns: "http://www.w3.org/2000/svg" }, palco);
      const g = window.__el("g", {}, svg);
      const fn = window.__DESENHOS[id]; if (!fn) throw new Error("sem desenho: " + id);
      fn(g);
      // traço marcado pra apagar (junta do balão vazado) vira máscara de recorte
      const apagar = [...g.querySelectorAll("[data-apagar]")];
      if (apagar.length) {
        const mid = "m" + Math.random().toString(36).slice(2);
        const mask = window.__el("mask", { id: mid, maskUnits: "userSpaceOnUse", x: -2000, y: -2000, width: 4000, height: 4000 }, svg);
        window.__el("rect", { x: -2000, y: -2000, width: 4000, height: 4000, fill: "#fff" }, mask);
        for (const a of apagar) mask.appendChild(a);
        g.setAttribute("mask", "url(#" + mid + ")");
      }
      // getBBox não conta a borda branca do traço: folga de 18 de cada lado
      const b = g.getBBox(); const f = 18;
      const vb = [b.x - f, b.y - f, b.width + f * 2, b.height + f * 2];
      const esc = LADO / Math.max(vb[2], vb[3]);
      svg.setAttribute("viewBox", vb.join(" "));
      svg.setAttribute("width", String(Math.round(vb[2] * esc)));
      svg.setAttribute("height", String(Math.round(vb[3] * esc)));
      return { w: Math.round(vb[2] * esc), h: Math.round(vb[3] * esc) };
    }, { id, LADO, branco: BRANCOS.has(estilo) });
    // padding do palco dá espaço pra sombra sair inteira no recorte
    await pag.locator("#palco").screenshot({ path: path.join(SAIDA, `${id}.png`), omitBackground: true });
    lista.push({ id, nome, categoria, estilo, ...(genero ? { genero } : {}), w: dim.w + 80, h: dim.h + 80 });
    process.stdout.write(".");
  }
  await nav.close();

  const linhaTs = (o) => "  " + JSON.stringify(o).replace(/"(\w+)":/g, "$1: ").replace(/,(?=\w+: )/g, ", ");
  const ts = `/* GERADO por scripts/figurinhas/gerar.mjs: não editar à mão.
   Figurinhas próprias do Cria (desenhadas em SVG no gerador), servidas como
   PNG transparente em /figurinhas/<id>.png. Walter, 24/12/2026. */

export type CategoriaFigurinha = ${CATEGORIAS.map((c) => JSON.stringify(c.id)).join(" | ")};

export type EstiloFigurinha = ${ESTILOS.map((c) => JSON.stringify(c.id)).join(" | ")};

export type GeneroFigurinha = "f" | "m";

export type Figurinha = { id: string; nome: string; categoria: CategoriaFigurinha; estilo: EstiloFigurinha; genero?: GeneroFigurinha; w: number; h: number };

export const CATEGORIAS_FIGURINHA: { id: CategoriaFigurinha; nome: string }[] = [
${CATEGORIAS.map(linhaTs).join(",\n")},
];

export const ESTILOS_FIGURINHA: { id: EstiloFigurinha; nome: string }[] = [
${ESTILOS.map(linhaTs).join(",\n")},
];

export const FIGURINHAS: Figurinha[] = [
${lista.map(linhaTs).join(",\n")},
];

export const urlFigurinha = (id: string) => \`/figurinhas/\${id}.png\`;
`;
  await writeFile(path.join(RAIZ, "src/lib/figurinhas.ts"), ts);
  console.log(`\n${lista.length} figurinhas em public/figurinhas`);
}

main().catch((e) => { console.error(e); process.exit(1); });
