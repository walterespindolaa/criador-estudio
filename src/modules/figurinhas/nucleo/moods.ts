/* COLEÇÕES DE TEMPORADA E AVISOS (Walter, 27/12/2026: "mais ideias de figurinhas...
   mood verão... mood inverno... veja tudo q enviei"). Ele mandou prints de um app de
   figurinhas pra clínica; daqui sai a ideia de linguagem (tipografia editorial misturando
   serifa, manuscrito e caixa alta pequena, cartão de embarque, dias da semana marcados,
   texto em volta de um sol, etiquetas), com desenho e frases próprios. Nada copiado.
   Mesmas regras dos outros modelos: desenha em volta de (0,0), tinta = texto principal,
   destaque = detalhe, fundo/textoFundo = cartão e pílula. */
import { quebrarLinhas, type Desenho, type OpTexto } from "./desenho";
import { F } from "./fontes";
import type { Campo, Modelo, Paleta } from "./tipos";
import { COLECOES_TEMAS, MODELOS_TEMAS } from "./moods-temas";

const campo = (id: string, rotulo: string, padrao: string, max = 24, extra: Partial<Campo> = {}): Campo => ({ id, rotulo, padrao, max, ...extra });
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesAtual = () => MESES[new Date().getMonth()] ?? "dezembro";

/** Texto repetido em volta de um círculo inteiro ("verão • verão • ..."). */
function anel(d: Desenho, s: string, cx: number, cy: number, r: number, o: OpTexto) {
  const peca = `${s.trim()}  •  `;
  const larg = d.medir(peca, o);
  const voltas = Math.max(1, Math.floor((Math.PI * 2 * r) / Math.max(1, larg)));
  // cada repetição ocupa a mesma fatia do círculo, então o espaço fecha sem sobra
  for (let i = 0; i < voltas; i++) d.textoNoArco(peca.trimEnd(), cx, cy, r, -Math.PI / 2 + (i * Math.PI * 2) / voltas, o);
}

function sol(d: Desenho, cx: number, cy: number, r: number, cor: string) {
  d.bola(cx, cy, r, cor);
  let raios = "";
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6, r1 = r * 1.3, r2 = r * (i % 2 ? 1.55 : 1.75);
    raios += `M${cx + Math.cos(a) * r1} ${cy + Math.sin(a) * r1} L${cx + Math.cos(a) * r2} ${cy + Math.sin(a) * r2} `;
  }
  d.traco(raios, cor, Math.max(3, r * 0.12));
}

function floco(d: Desenho, cx: number, cy: number, r: number, cor: string, w = 4) {
  let s = "";
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    s += `M${cx} ${cy} L${x} ${y} `;
    const mx = cx + Math.cos(a) * r * 0.58, my = cy + Math.sin(a) * r * 0.58;
    for (const lado of [-1, 1]) {
      const b = a + lado * 0.7;
      s += `M${mx} ${my} L${mx + Math.cos(b) * r * 0.3} ${my + Math.sin(b) * r * 0.3} `;
    }
  }
  d.traco(s, cor, w);
}

function aviao(d: Desenho, x: number, y: number, s: number, cor: string) {
  const c = d.ctx;
  c.save(); c.translate(x, y); c.fillStyle = cor;
  c.fill(new Path2D(`M${-s} ${-s * 0.12} L${s * 0.55} ${-s * 0.12} L${s} 0 L${s * 0.55} ${s * 0.12} L${-s} ${s * 0.12}Z M${-s * 0.1} ${-s * 0.1} L${s * 0.25} ${-s * 0.75} L${s * 0.4} ${-s * 0.75} L${s * 0.3} ${-s * 0.1}Z M${-s * 0.1} ${s * 0.1} L${s * 0.25} ${s * 0.75} L${s * 0.4} ${s * 0.75} L${s * 0.3} ${s * 0.1}Z M${-s} ${-s * 0.1} L${-s * 0.85} ${-s * 0.45} L${-s * 0.7} ${-s * 0.45} L${-s * 0.7} ${-s * 0.1}Z`));
  c.restore();
}

/* ───────────── MOOD VERÃO ───────────── */

const verao: Modelo[] = [
  {
    id: "ver-dias-de-sol", nome: "Dias de sol", familia: "texto", colecao: "verao", nichos: ["saude", "beleza", "geral"],
    campos: [campo("p", "Em cima", "temporada aberta", 22), campo("a", "Título", "dias de sol", 14), campo("b", "Manuscrito", "e pele protegida", 20)],
    desenhar(d, v, p) {
      d.texto(`(${v("p").toLocaleUpperCase("pt-BR")})`, { tam: 20, peso: 500, espaco: 6, cor: p.tinta, alfa: 0.8, y: -88 });
      const w = d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 112, cor: p.tinta, y: -12 });
      d.texto(v("b"), { fonte: F.allura, peso: 400, tam: 76, cor: p.destaque, x: w / 2 - 10, y: 72, ancora: "end" });
      sol(d, -w / 2 - 6, -86, 14, p.destaque);
    },
  },
  {
    id: "ver-embarque", nome: "Cartão de embarque", familia: "quadro", colecao: "verao", nichos: ["geral", "saude", "beleza"],
    campos: [campo("a", "De", "ROTINA", 9, { alta: true }), campo("b", "Pra", "PRAIA", 9, { alta: true }), campo("c", "Saída", "hoje", 12), campo("e", "Chegada", "sem pressa", 14)],
    desenhar(d, v, p) {
      const W = 640, H = 210;
      d.retangulo(-W / 2, -H / 2, W, H, 26, { fundo: "#FFFFFF", sombra: true });
      d.traco(`M${W / 2 - 150} ${-H / 2 + 18} L${W / 2 - 150} ${H / 2 - 18}`, "#1E1B1A", 1.5, { tracejado: [6, 7], alfa: 0.35 });
      const xa = -W / 2 + 34, xb = W / 2 - 184;
      const wa = d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 44, cor: "#1E1B1A", x: xa, y: -40, ancora: "start" });
      const wb = d.texto(v("b"), { fonte: F.serif, peso: 400, tam: 44, cor: "#1E1B1A", x: xb, y: -40, ancora: "end" });
      const meio = (xa + wa + xb - wb) / 2;
      d.traco(`M${xa + wa + 16} -40 L${meio - 22} -40 M${meio + 22} -40 L${xb - wb - 16} -40`, p.destaque === "#FFFFFF" ? "#1E1B1A" : p.destaque, 2.5, { tracejado: [6, 7] });
      aviao(d, meio, -40, 16, "#1E1B1A");
      d.texto("SAÍDA", { tam: 14, peso: 700, espaco: 3, cor: "#8A8580", x: -W / 2 + 34, y: 30, ancora: "start" });
      d.texto(v("c"), { tam: 24, peso: 700, cor: "#1E1B1A", x: -W / 2 + 34, y: 60, ancora: "start" });
      d.texto("CHEGADA", { tam: 14, peso: 700, espaco: 3, cor: "#8A8580", x: -40, y: 30, ancora: "start" });
      d.texto(v("e"), { tam: 24, peso: 700, cor: "#1E1B1A", x: -40, y: 60, ancora: "start" });
      // canhoto com código de barras
      for (let i = 0; i < 22; i++) {
        const x = W / 2 - 128 + i * 5;
        d.retangulo(x, -42, i % 3 === 0 ? 3 : 1.6, 84, 0, { fundo: "#1E1B1A" });
      }
    },
  },
  {
    id: "ver-semana", nome: "Dia marcado na semana", familia: "quadro", colecao: "verao", nichos: ["geral", "saude"],
    campos: [campo("d", "Qual dia (1 a 7)", "5", 1), campo("a", "Escrito embaixo", "fériasss", 14)],
    desenhar(d, v, p) {
      const dias = ["D", "S", "T", "Q", "Q", "S", "S"];
      const n = Math.min(7, Math.max(1, parseInt(v("d"), 10) || 5)) - 1;
      const passo = 82, x0 = -passo * 3;
      dias.forEach((l, i) => {
        const x = x0 + i * passo, on = i === n;
        d.bola(x, -40, 30, on ? p.tinta : "rgba(0,0,0,0)", 3, p.tinta);
        d.texto(l, { tam: 28, peso: 500, cor: on ? (p.tinta === "#FFFFFF" ? "#1E1B1A" : "#FFFFFF") : p.tinta, x, y: -38 });
      });
      const xs = x0 + n * passo;
      d.traco(`M${xs} -6 L${xs} 64`, p.tinta, 2.5);
      d.bola(xs, 64, 6, p.destaque);
      d.texto(v("a"), { fonte: F.sora, peso: 500, tam: 40, cor: p.tinta, x: xs, y: 112 });
    },
  },
  {
    id: "ver-anel-sol", nome: "Sol com texto em volta", familia: "texto", colecao: "verao", nichos: ["geral", "saude", "beleza"],
    campos: [campo("a", "Texto em volta", "clima de verão", 18, { alta: true })],
    desenhar(d, v, p) {
      sol(d, 0, 0, 62, p.destaque === "#FFFFFF" ? "#F2C14E" : p.destaque);
      anel(d, v("a"), 0, 0, 168, { tam: 30, peso: 500, espaco: 7, cor: p.tinta });
    },
  },
  {
    id: "ver-fps", nome: "Clube do protetor", familia: "texto", colecao: "verao", nichos: ["saude", "beleza"],
    campos: [campo("p", "Em cima", "temporada aberta", 22), campo("a", "Grande", "FPS 50", 8, { alta: true }), campo("b", "Pílula", "reaplica a cada 2h", 22), campo("c", "Manuscrito", "e sorri", 12)],
    desenhar(d, v, p) {
      d.texto(`(${v("p").toLocaleUpperCase("pt-BR")})`, { tam: 18, peso: 500, espaco: 6, cor: p.tinta, alfa: 0.85, y: -96 });
      const w = d.texto(v("a"), { fonte: F.fraunces, peso: 800, tam: 120, cor: p.tinta, y: -20 });
      d.etiqueta(v("b"), { tam: 24, peso: 500, cor: p.tinta, contorno: p.tinta, px: 20, py: 8, y: 66, x: -40 });
      d.texto(v("c"), { fonte: F.vibes, peso: 400, tam: 64, cor: p.destaque, x: w / 2 + 10, y: 70, ancora: "end" });
    },
  },
  {
    id: "ver-rumo", nome: "Rumo ao mar", familia: "texto", colecao: "verao", nichos: ["geral"],
    campos: [campo("a", "Saída", "consultório", 14), campo("b", "Chegada", "praia", 12), campo("c", "Em cima", "próxima parada:", 18), campo("e", "Manuscrito", "pé na areia.", 16)],
    desenhar(d, v, p) {
      d.traco("M-190 -40 Q 0 -170 190 -60", p.tinta, 2.5, { tracejado: [2, 10], alfa: 0.85 });
      d.bola(-190, -40, 6, p.tinta); d.bola(190, -60, 8, "rgba(0,0,0,0)", 2.5, p.tinta);
      aviao(d, 40, -118, 16, p.tinta);
      d.texto(v("a"), { tam: 18, peso: 500, cor: p.tinta, alfa: 0.85, x: -190, y: -12 });
      d.texto(v("b"), { tam: 18, peso: 500, cor: p.tinta, alfa: 0.85, x: 190, y: -32 });
      d.texto(v("c"), { tam: 44, peso: 500, cor: p.tinta, y: 34 });
      d.texto(v("e"), { fonte: F.allura, peso: 400, tam: 96, cor: p.tinta, y: 106 });
    },
  },
  {
    id: "ver-pilulas", nome: "Três pílulas", familia: "quadro", colecao: "verao", nichos: ["geral", "saude", "beleza"],
    campos: [campo("a", "Pílula 1", "sol", 12), campo("b", "Pílula 2", "mar", 12), campo("c", "Pílula 3", "descanso", 14), campo("t", "Frase do meio", "Pausa pra recarregar.", 26)],
    desenhar(d, v, p) {
      const ls = quebrarLinhas(v("t"), 13);
      ls.forEach((l, i) => d.texto(l, { tam: 70, peso: 700, cor: p.tinta, y: (i - (ls.length - 1) / 2) * 76 }));
      const topo = -((ls.length - 1) / 2) * 76 - 58, base = ((ls.length - 1) / 2) * 76 + 58;
      const pil = { tam: 20, peso: 500, cor: p.tinta, contorno: p.tinta, px: 14, py: 6 };
      d.etiqueta(v("a"), { ...pil, x: -40, y: topo });
      d.etiqueta(v("b"), { ...pil, x: -230, y: 4 });
      d.etiqueta(v("c"), { ...pil, x: 200, y: base });
    },
  },
  {
    id: "ver-golden", nome: "Golden hour", familia: "texto", colecao: "verao", nichos: ["beleza", "saude", "geral"],
    campos: [campo("p", "Em cima", "golden hour", 16), campo("a", "Título", "PELE DE VERÃO", 14, { alta: true }), campo("b", "Linha", "luz boa, protetor em dia.", 30), campo("c", "Manuscrito", "fim de tarde", 14)],
    desenhar(d, v, p) {
      d.texto(`(${v("p").toLocaleUpperCase("pt-BR")})`, { tam: 18, peso: 500, espaco: 6, cor: p.tinta, alfa: 0.85, y: -92 });
      d.texto(v("a"), { tam: 72, peso: 700, cor: p.destaque === "#F4A9C8" ? "#F2C14E" : p.destaque, y: -36 });
      d.texto(v("b"), { tam: 28, peso: 500, cor: p.tinta, y: 18 });
      d.texto(v("c"), { fonte: F.delafield, peso: 400, tam: 84, cor: p.tinta, y: 82 });
    },
  },
];

/* ───────────── MOOD INVERNO ───────────── */

const inverno: Modelo[] = [
  {
    id: "inv-modo", nome: "Modo inverno", familia: "texto", colecao: "inverno", nichos: ["geral", "saude", "beleza"],
    campos: [campo("a", "Em cima", "modo", 10), campo("b", "Palavra grande", "inverno", 12), campo("c", "Manuscrito", "ligado", 12)],
    desenhar(d, v, p) {
      const w = d.texto(v("b"), { fonte: F.serif, peso: 400, tam: 128, cor: p.tinta, y: 4 });
      d.texto(v("a"), { tam: 30, peso: 500, espaco: 3, cor: p.tinta, alfa: 0.8, x: -w / 2 + 8, y: -70, ancora: "start" });
      d.texto(v("c"), { fonte: F.vibes, peso: 400, tam: 80, cor: p.destaque, x: w / 2 + 6, y: 80, ancora: "end" });
      floco(d, w / 2 + 14, -64, 22, p.tinta, 3);
    },
  },
  {
    id: "inv-cafe", nome: "Café e skincare", familia: "texto", colecao: "inverno", nichos: ["beleza", "saude", "geral"],
    campos: [campo("a", "Linha 1", "café,", 12), campo("b", "Linha 2", "manta", 12), campo("c", "Manuscrito", "e skincare", 14), campo("e", "Embaixo", "nessa ordem.", 18, { opcional: true })],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 92, cor: p.tinta, x: -150, y: -84, ancora: "start" });
      d.texto(v("b"), { fonte: F.serif, peso: 400, tam: 92, cor: p.tinta, x: -110, y: -4, ancora: "start" });
      d.texto(v("c"), { fonte: F.allura, peso: 400, tam: 96, cor: p.tinta, x: -70, y: 80, ancora: "start" });
      if (v("e")) d.texto(v("e"), { tam: 20, peso: 500, cor: p.tinta, alfa: 0.85, x: 170, y: 132, ancora: "end" });
      d.brilho(-176, -122, 14, p.destaque); d.coracao(-96, 92, 10, p.destaque);
    },
  },
  {
    id: "inv-termometro", nome: "Termômetro", familia: "quadro", colecao: "inverno", nichos: ["geral", "saude", "beleza"],
    campos: [campo("a", "Temperatura", "12°", 5), campo("b", "Frase", "dia de cuidar da pele", 26)],
    desenhar(d, v, p) {
      d.retangulo(-210, -110, 40, 170, 20, { contorno: p.tinta, wContorno: 4 });
      d.bola(-190, 82, 34, p.destaque, 4, p.tinta);
      d.retangulo(-198, -40, 16, 110, 8, { fundo: p.destaque });
      [-80, -50, -20].forEach((y) => d.traco(`M-166 ${y} L-152 ${y}`, p.tinta, 3));
      d.texto(v("a"), { fonte: F.fraunces, peso: 800, tam: 120, cor: p.tinta, x: -120, y: -26, ancora: "start" });
      quebrarLinhas(v("b"), 14).forEach((l, i) => d.texto(l, { tam: 30, peso: 500, cor: p.tinta, x: -116, y: 54 + i * 36, ancora: "start" }));
    },
  },
  {
    id: "inv-anel", nome: "Floco com texto em volta", familia: "texto", colecao: "inverno", nichos: ["geral", "saude", "beleza"],
    campos: [campo("a", "Texto em volta", "dias frios, pele em dia", 24, { alta: true })],
    desenhar(d, v, p) {
      floco(d, 0, 0, 70, p.tinta, 5);
      d.bola(0, 0, 8, p.destaque);
      anel(d, v("a"), 0, 0, 160, { tam: 26, peso: 500, espaco: 6, cor: p.tinta });
    },
  },
  {
    id: "inv-checklist", nome: "Checklist de inverno", familia: "quadro", colecao: "inverno", nichos: ["saude", "beleza"],
    campos: [campo("t", "Título", "rotina de inverno", 20), campo("a", "Item 1", "hidratar duas vezes", 24), campo("b", "Item 2", "protetor mesmo nublado", 24), campo("c", "Item 3", "beber água sem sede", 24)],
    desenhar(d, v, p) {
      const W = 480, H = 270;
      d.retangulo(-W / 2, -H / 2, W, H, 26, { fundo: p.fundo, sombra: true });
      d.texto(v("t").toLocaleUpperCase("pt-BR"), { tam: 18, peso: 700, espaco: 5, cor: p.textoFundo, alfa: 0.7, x: -W / 2 + 34, y: -H / 2 + 42, ancora: "start" });
      [v("a"), v("b"), v("c")].forEach((s, i) => {
        const y = -H / 2 + 100 + i * 56;
        d.bola(-W / 2 + 48, y, 15, p.destaque);
        d.traco(`M${-W / 2 + 41} ${y} L${-W / 2 + 47} ${y + 6} L${-W / 2 + 56} ${y - 6}`, "#FFFFFF", 3);
        d.texto(s, { tam: 26, peso: 500, cor: p.textoFundo, x: -W / 2 + 80, y, ancora: "start" });
      });
    },
  },
  {
    id: "inv-pele", nome: "Pele de inverno", familia: "texto", colecao: "inverno", nichos: ["saude", "beleza"],
    campos: [campo("a", "Título", "PELE DE INVERNO", 16, { alta: true }), campo("b", "Linha", "hidratação em dobro", 24), campo("c", "Manuscrito", "todo dia", 12)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { tam: 64, peso: 700, cor: p.tinta, y: -30 });
      d.texto(v("b"), { tam: 30, peso: 500, cor: p.tinta, alfa: 0.9, x: -w / 2, y: 26, ancora: "start" });
      d.texto(v("c"), { fonte: F.delafield, peso: 400, tam: 84, cor: p.destaque, x: w / 2, y: 70, ancora: "end" });
    },
  },
];

/* ───────────── AGENDA E AVISOS ───────────── */

const agenda: Modelo[] = [
  {
    id: "ag-aberta", nome: "Agenda aberta", familia: "texto", colecao: "agenda", nichos: ["saude", "beleza", "geral"],
    campos: [campo("a", "Linha 1", "agenda", 10), campo("b", "Linha 2", "aberta", 10), campo("c", "Pílula", "reserve seu horário", 26)],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 124, cor: p.tinta, x: -30, y: -86 });
      d.texto(v("b"), { fonte: F.serif, peso: 400, tam: 124, cor: p.tinta, x: 20, y: 4 });
      d.etiqueta(v("c"), { tam: 24, peso: 500, cor: p.tinta, contorno: p.tinta, px: 22, py: 9, y: 98 });
    },
  },
  {
    id: "ag-resultado", nome: "O resultado está chegando", familia: "texto", colecao: "agenda", nichos: ["saude", "beleza", "fitness"],
    campos: [campo("a", "Linha leve", "o resultado está", 20), campo("b", "Forte", "chegando.", 12), campo("c", "Manuscrito", "confia no processo", 20)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { tam: 58, peso: 500, cor: p.tinta, y: -54 });
      d.texto(v("b"), { tam: 72, peso: 700, cor: p.tinta, y: 10 });
      const ls = quebrarLinhas(v("c"), 10);
      ls.forEach((l, i) => d.texto(l, { fonte: F.mueller, peso: 400, tam: 72, cor: p.destaque, x: w / 2 - 10, y: 78 + i * 52, ancora: "end" }));
    },
  },
  {
    id: "ag-vagas", nome: "Últimas vagas do mês", familia: "texto", colecao: "agenda", nichos: ["saude", "beleza", "geral"],
    campos: [campo("a", "Título", "últimas vagas", 16), campo("b", "Pílula", mesAtual(), 12), campo("c", "Embaixo", "chama no direct", 20)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 104, cor: p.tinta, y: -30 });
      const e = d.etiqueta(v("b"), { tam: 26, peso: 700, cor: p.textoFundo, fundo: p.fundo, px: 20, py: 8, x: -w / 2 + 70, y: 56 });
      d.traco(`M${-w / 2 + 70 + e.w / 2 + 14} 56 L${-w / 2 + 70 + e.w / 2 + 70} 56`, p.tinta, 2.5);
      d.ponta(-w / 2 + 70 + e.w / 2 + 70, 56, 0, 10, p.tinta, 2.5);
      d.texto(v("c"), { tam: 26, peso: 500, cor: p.tinta, x: -w / 2 + 70 + e.w / 2 + 86, y: 56, ancora: "start" });
    },
  },
  {
    id: "ag-volto", nome: "Volto em breve", familia: "texto", colecao: "agenda", nichos: ["saude", "beleza", "geral"],
    campos: [campo("p", "Em cima", "por aqui, o momento é de", 30), campo("a", "Grande", "pausa", 10), campo("b", "Manuscrito", "descanso", 12), campo("c", "Embaixo", "volto em breve, com a agenda aberta", 40)],
    desenhar(d, v, p) {
      d.texto(v("p"), { tam: 24, peso: 500, cor: p.tinta, alfa: 0.9, y: -112 });
      d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 120, cor: p.destaque, y: -44 });
      d.texto(v("b"), { fonte: F.serif, peso: 400, italico: true, tam: 96, cor: p.tinta, y: 52 });
      quebrarLinhas(v("c"), 40).forEach((l, i) => d.texto(l, { tam: 22, peso: 500, cor: p.tinta, y: 124 + i * 28 }));
    },
  },
  {
    id: "ag-tags", nome: "Quatro etiquetas", familia: "quadro", colecao: "agenda", nichos: ["saude", "beleza"],
    campos: [campo("a", "Etiqueta 1", "BIOESTIMULADOR", 16, { alta: true }), campo("b", "Etiqueta 2", "SKINBOOSTER", 16, { alta: true }), campo("c", "Etiqueta 3", "PREENCHIMENTO", 16, { alta: true }), campo("e", "Etiqueta 4", "TOXINA", 16, { alta: true })],
    desenhar(d, v, p) {
      const pil = (s: string, x: number, y: number, cheia: boolean) => {
        const o = { tam: 20, peso: 500, espaco: 1, px: 22, py: 9 };
        const w = d.medir(s, o) + 44;
        d.etiqueta(s, { ...o, x: x + w / 2, y, cor: cheia ? p.textoFundo : p.tinta, fundo: cheia ? p.fundo : undefined, contorno: cheia ? undefined : p.tinta });
        return w;
      };
      const w1 = pil(v("a"), -260, -30, true);
      pil(v("b"), -260 + w1 + 14, -30, false);
      const w3 = pil(v("c"), -240, 30, false);
      pil(v("e"), -240 + w3 + 14, 30, false);
    },
  },
];

export const MODELOS_MOOD: Modelo[] = [...verao, ...inverno, ...agenda, ...MODELOS_TEMAS];

/** Coleções (filtro "Coleção" na galeria editável). A ordem é a da tela. */
export const COLECOES: { id: NonNullable<Modelo["colecao"]>; nome: string }[] = [
  { id: "verao", nome: "Mood verão" },
  { id: "inverno", nome: "Mood inverno" },
  { id: "agenda", nome: "Agenda e avisos" },
  // Walter, 28/12/2026: fitness, trabalho, viagem, férias, vendas e retrô (moods-temas.ts)
  ...COLECOES_TEMAS,
];

export type { Paleta };
