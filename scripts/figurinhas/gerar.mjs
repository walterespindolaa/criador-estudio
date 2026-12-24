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
];

const ESTILOS = [
  { id: "minimalista", nome: "Minimalista" },
  { id: "doutoras", nome: "Doutoras" },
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
};
`;

/* [id, nome na galeria (e alt), tema, estilo], na ordem da galeria. */
const FIGURINHAS = [
  ["min-seta", "Seta fina", "setas", "minimalista"],
  ["min-seta-baixo", "Seta fina pra baixo", "setas", "minimalista"],
  ["min-link", "Link aqui", "acao", "minimalista"],
  ["min-pergunta", "Me conta tudo", "enquete", "minimalista"],
  ["min-cafe", "Café", "rotina", "minimalista"],
  ["min-partiu", "Partiu", "sair", "minimalista"],
  ["min-bom-dia", "Bom dia", "datas", "minimalista"],
  ["min-novo-post", "Novo post", "frases", "minimalista"],
  ["min-em-breve", "Em breve", "frases", "minimalista"],
  ["min-coracao", "Coração de linha", "enfeite", "minimalista"],
  ["min-brilhos", "Brilhos de linha", "enfeite", "minimalista"],

  ["dra-agende", "Agende seu horário", "acao", "doutoras"],
  ["dra-consulta", "Consulta marcada", "acao", "doutoras"],
  ["dra-tira-duvidas", "Tira-dúvidas", "enquete", "doutoras"],
  ["dra-autocuidado", "O autocuidado", "rotina", "doutoras"],
  ["dra-calendario", "Calendário com dia marcado", "datas", "doutoras"],
  ["dra-agenda-aberta", "Agenda aberta", "frases", "doutoras"],
  ["dra-dica", "Dica da doutora", "frases", "doutoras"],
  ["dra-antes-depois", "Antes e depois", "frases", "doutoras"],
  ["dra-resultado", "Resultado natural", "frases", "doutoras"],
  ["dra-voce-mais", "Você + autocuidado", "frases", "doutoras"],

  ["serio-seta", "Seta reta", "setas", "serio"],
  ["serio-saiba-mais", "Saiba mais", "acao", "serio"],
  ["serio-leia", "Leia até o fim", "acao", "serio"],
  ["serio-pergunta", "Pergunta da semana", "enquete", "serio"],
  ["serio-agenda", "Agenda da semana", "datas", "serio"],
  ["serio-importante", "Importante", "frases", "serio"],
  ["serio-atencao", "Atenção", "frases", "serio"],
  ["serio-novo-conteudo", "Novo conteúdo", "frases", "serio"],
  ["serio-dica-01", "Dica 01", "frases", "serio"],

  ["mod-diario", "Um pouco da minha rotina", "rotina", "moderno"],
  ["mod-status", "Status produtiva", "rotina", "moderno"],
  ["mod-descanso", "Dia de descanso", "rotina", "moderno"],
  ["mod-role", "Hoje tem rolê", "sair", "moderno"],
  ["mod-enfim-sexta", "Enfim sexta", "datas", "moderno"],
  ["mod-novo-ciclo", "Novo ciclo", "frases", "moderno"],
  ["mod-mood", "Mood", "frases", "moderno"],
  ["mod-meu-momento", "Meu momento", "frases", "moderno"],
  ["mod-bastidores", "Bastidores", "frases", "moderno"],
  ["mod-carimbo", "Carimbo feito com amor", "enfeite", "moderno"],

  ["cri-cafe", "Xícara de café", "rotina", "criativo"],
  ["cri-lembrete", "Lembrete", "rotina", "criativo"],
  ["cri-look", "Look do dia", "sair", "criativo"],
  ["cri-novo-post", "New post", "frases", "criativo"],
  ["cri-fita-rosa", "Fita rosa de bolinha", "enfeite", "criativo"],
  ["cri-fita-xadrez", "Fita xadrez", "enfeite", "criativo"],
  ["cri-fita-listras", "Fita listrada", "enfeite", "criativo"],
  ["cri-flores", "Florzinhas", "enfeite", "criativo"],
  ["cri-coracao", "Coração costurado", "enfeite", "criativo"],

  ["seta-dupla", "Seta dupla", "setas", "chamativo"],
  ["arrasta-pra-cima", "Arrasta pra cima", "acao", "chamativo"],
  ["toca-aqui", "Toca aqui", "acao", "chamativo"],
  ["corre-la", "Corre lá", "acao", "chamativo"],
  ["vota-aqui", "Vota aqui", "enquete", "chamativo"],
  ["responde-ai", "Responde aí", "enquete", "chamativo"],
  ["sair-partiu", "Partiu", "sair", "chamativo"],
  ["sextou", "Sextou", "datas", "chamativo"],
  ["chegou", "Chegou", "frases", "chamativo"],
  ["promo", "Promo", "frases", "chamativo"],
  ["cham-ultimas-vagas", "Últimas vagas", "frases", "chamativo"],
  ["cham-oferta", "Oferta", "frases", "chamativo"],
  ["cham-olha-isso", "Olha isso", "frases", "chamativo"],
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
  for (const [id, , tema, estilo] of FIGURINHAS) {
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
  for (const [id, nome, categoria, estilo] of FIGURINHAS) {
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
    lista.push({ id, nome, categoria, estilo, w: dim.w + 80, h: dim.h + 80 });
    process.stdout.write(".");
  }
  await nav.close();

  const linhaTs = (o) => "  " + JSON.stringify(o).replace(/"(\w+)":/g, "$1: ").replace(/,(?=\w+: )/g, ", ");
  const ts = `/* GERADO por scripts/figurinhas/gerar.mjs: não editar à mão.
   Figurinhas próprias do Cria (desenhadas em SVG no gerador), servidas como
   PNG transparente em /figurinhas/<id>.png. Walter, 24/12/2026. */

export type CategoriaFigurinha = ${CATEGORIAS.map((c) => JSON.stringify(c.id)).join(" | ")};

export type EstiloFigurinha = ${ESTILOS.map((c) => JSON.stringify(c.id)).join(" | ")};

export type Figurinha = { id: string; nome: string; categoria: CategoriaFigurinha; estilo: EstiloFigurinha; w: number; h: number };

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
