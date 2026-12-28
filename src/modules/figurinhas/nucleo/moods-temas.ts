/* COLEÇÕES POR TEMA (Walter, 28/12/2026: "pesquisar no pinterest figurinhas fitness tambem,
   figurinhas de mood trabalho, figurinhas de viagem, figurinhas de ferias, figurinhas de vendas,
   figurinhas de outros estilos tbm"). A pesquisa (Cofre: Anotacoes/2026-12-28-figurinhas-por-tema)
   serviu só pra ler a linguagem dos packs que circulam: três vozes na mesma peça (caixa alta
   pesada, serifa, manuscrito), ícones de interface (chamada, interruptor, carregando, notificação)
   e etiqueta de preço. Desenho e frases são do Cria, nada copiado.
   Mesmas regras de moods.ts: desenha em volta de (0,0), tinta = texto principal, destaque =
   detalhe, fundo/textoFundo = cartão e pílula. */
import type { Desenho } from "./desenho";
import { F } from "./fontes";
import type { Campo, Modelo, Paleta } from "./tipos";

const campo = (id: string, rotulo: string, padrao: string, max = 24, extra: Partial<Campo> = {}): Campo => ({ id, rotulo, padrao, max, ...extra });
const ESCURO = "#1E1B1A";
/** Destaque que aparece em cima de fundo claro: na paleta branca o destaque rosa claro some, usa o rosa forte. */
const vivo = (p: Paleta) => (p.destaque === "#F4A9C8" ? "#FF5FA2" : p.destaque);
/** Texto que vai em cima do destaque. */
const sobreDestaque = (p: Paleta) => (["#E2B657", "#F4A9C8", "#8FA89A"].includes(p.destaque) ? ESCURO : "#FFFFFF");

function caminho(d: Desenho, s: string, cor: string, { borda = 0, contorno }: { borda?: number; contorno?: string } = {}) {
  const c = d.ctx, p = new Path2D(s);
  c.save();
  if (borda) { c.lineJoin = "round"; c.lineWidth = borda * 2; c.strokeStyle = contorno ?? "#fff"; c.stroke(p); }
  c.fillStyle = cor; c.fill(p);
  c.restore();
}

/** Interruptor do iPhone. */
function interruptor(d: Desenho, x: number, y: number, ligado: boolean, cor: string, w = 150) {
  const h = w * 0.56;
  d.retangulo(x - w / 2, y - h / 2, w, h, h / 2, { fundo: ligado ? cor : "rgba(205,205,205,0.95)", sombra: true });
  d.bola(ligado ? x + w / 2 - h / 2 : x - w / 2 + h / 2, y, h / 2 - 6, "#FFFFFF");
}

function halter(d: Desenho, x: number, y: number, s: number, cor: string) {
  d.retangulo(x - s, y - s * 0.09, s * 2, s * 0.18, s * 0.09, { fundo: cor });
  for (const lado of [-1, 1]) {
    d.retangulo(x + lado * s * 0.72 - s * 0.13, y - s * 0.5, s * 0.26, s, s * 0.08, { fundo: cor });
    d.retangulo(x + lado * s * 0.98 - s * 0.09, y - s * 0.34, s * 0.18, s * 0.68, s * 0.06, { fundo: cor });
  }
}

function garrafa(d: Desenho, x: number, y: number, s: number, cor: string) {
  d.retangulo(x - s * 0.18, y - s, s * 0.36, s * 0.2, s * 0.05, { fundo: cor });
  d.retangulo(x - s * 0.36, y - s * 0.74, s * 0.72, s * 1.74, s * 0.18, { fundo: cor });
  d.retangulo(x - s * 0.36, y - s * 0.1, s * 0.72, s * 0.34, 0, { fundo: "rgba(255,255,255,0.55)" });
}

function gota(d: Desenho, x: number, y: number, s: number, cor: string) {
  caminho(d, `M${x} ${y - s} C${x + s * 0.2} ${y - s * 0.55} ${x + s * 0.75} ${y - s * 0.05} ${x + s * 0.75} ${y + s * 0.4} A${s * 0.75} ${s * 0.75} 0 0 1 ${x - s * 0.75} ${y + s * 0.4} C${x - s * 0.75} ${y - s * 0.05} ${x - s * 0.2} ${y - s * 0.55} ${x} ${y - s}Z`, cor);
}

function check(d: Desenho, x: number, y: number, r: number, fundo: string, cor: string) {
  d.bola(x, y, r, fundo);
  d.traco(`M${x - r * 0.45} ${y + r * 0.02} L${x - r * 0.1} ${y + r * 0.36} L${x + r * 0.5} ${y - r * 0.32}`, cor, Math.max(3, r * 0.2));
}

function telefone(d: Desenho, x: number, y: number, r: number, fundo: string, desligar = false) {
  d.bola(x, y, r, fundo);
  const c = d.ctx;
  c.save(); c.translate(x, y); if (desligar) c.rotate((135 * Math.PI) / 180);
  d.traco(`M${-r * 0.42} ${-r * 0.3} Q${-r * 0.48} ${r * 0.1} ${-r * 0.1} ${r * 0.4} Q${r * 0.2} ${r * 0.58} ${r * 0.42} ${r * 0.4}`, "#FFFFFF", r * 0.26);
  c.restore();
}

function pino(d: Desenho, x: number, y: number, s: number, cor: string) {
  caminho(d, `M${x} ${y} C${x - s * 0.2} ${y - s * 0.5} ${x - s * 0.7} ${y - s * 0.85} ${x - s * 0.7} ${y - s * 1.35} A${s * 0.7} ${s * 0.7} 0 0 1 ${x + s * 0.7} ${y - s * 1.35} C${x + s * 0.7} ${y - s * 0.85} ${x + s * 0.2} ${y - s * 0.5} ${x} ${y}Z`, cor);
  d.bola(x, y - s * 1.35, s * 0.28, "#FFFFFF");
}

function aviaozinho(d: Desenho, x: number, y: number, s: number, ang: number, cor: string) {
  const c = d.ctx;
  c.save(); c.translate(x, y); c.rotate(ang);
  caminho(d, `M${s} 0 L${-s} ${-s * 0.7} L${-s * 0.45} 0 L${-s} ${s * 0.7}Z`, cor);
  c.restore();
}

function caminhao(d: Desenho, x: number, y: number, s: number, cor: string) {
  d.retangulo(x - s, y - s * 0.55, s * 1.2, s * 0.85, s * 0.08, { fundo: cor });
  caminho(d, `M${x + s * 0.28} ${y - s * 0.3} L${x + s * 0.68} ${y - s * 0.3} L${x + s} ${y + s * 0.02} L${x + s} ${y + s * 0.3} L${x + s * 0.28} ${y + s * 0.3}Z`, cor);
  for (const px of [x - s * 0.6, x + s * 0.62]) { d.bola(px, y + s * 0.36, s * 0.2, cor, s * 0.08, "#FFFFFF"); }
  for (let i = 0; i < 3; i++) d.traco(`M${x - s * 1.7} ${y - s * 0.3 + i * s * 0.28} L${x - s * 1.2 + (i % 2) * s * 0.15} ${y - s * 0.3 + i * s * 0.28}`, cor, s * 0.08);
}

/** Estrela de muitas pontas (explosão de promoção). */
function explosao(d: Desenho, r: number, pontas: number, cor: string, borda = 0) {
  let s = "";
  for (let i = 0; i < pontas * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / pontas, rr = i % 2 ? r * 0.8 : r;
    s += `${i ? "L" : "M"}${Math.cos(a) * rr} ${Math.sin(a) * rr} `;
  }
  caminho(d, `${s}Z`, cor, { borda });
}

/** Flor de borda ondulada (selo retrô). */
function florSelo(d: Desenho, r: number, ondas: number, cor: string, borda = 0) {
  let s = "";
  const passos = ondas * 12;
  for (let i = 0; i <= passos; i++) {
    const a = (i / passos) * Math.PI * 2, rr = r * (0.9 + 0.1 * Math.cos(a * ondas));
    s += `${i ? "L" : "M"}${Math.cos(a) * rr} ${Math.sin(a) * rr} `;
  }
  caminho(d, `${s}Z`, cor, { borda });
}

/* ───────────── MOOD FITNESS ───────────── */

const fitness: Modelo[] = [
  {
    id: "fit-chamando", nome: "Chamando o treino", familia: "quadro", colecao: "fitness", nichos: ["fitness", "geral"],
    campos: [campo("p", "Em cima", "chamando...", 16), campo("a", "Quem chama", "TREINO DE HOJE", 16, { alta: true })],
    desenhar(d, v) {
      const o = { tam: 34, peso: 700 };
      const W = Math.max(380, d.medir(v("a"), o) + 220), H = 110;
      d.retangulo(-W / 2, -H / 2, W, H, H / 2, { fundo: "rgba(40,38,38,0.92)", sombra: true });
      d.texto(v("p"), { tam: 18, peso: 500, cor: "#FFFFFF", alfa: 0.7, x: -W / 2 + 44, y: -18, ancora: "start" });
      d.texto(v("a"), { ...o, cor: "#FFFFFF", x: -W / 2 + 44, y: 16, ancora: "start" });
      telefone(d, W / 2 - 140, 0, 30, "#34C759");
      telefone(d, W / 2 - 62, 0, 30, "#FF3B30", true);
    },
  },
  {
    id: "fit-finalizado", nome: "Treino finalizado", familia: "texto", colecao: "fitness", nichos: ["fitness"],
    campos: [campo("a", "Grande", "Treino", 12), campo("b", "Meio", "finalizado", 14), campo("c", "Embaixo", "com sucesso", 16)],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.bric, peso: 800, tam: 120, cor: p.tinta, y: -70 });
      d.texto(v("b"), { tam: 66, peso: 500, cor: p.tinta, y: 20 });
      const w = d.texto(v("c"), { tam: 34, peso: 700, cor: vivo(p), x: -24, y: 84 });
      check(d, -24 + w / 2 + 34, 84, 22, vivo(p), sobreDestaque(p));
    },
  },
  {
    id: "fit-mood", nome: "Mood treino", familia: "quadro", colecao: "fitness", nichos: ["fitness", "geral"],
    campos: [campo("a", "Palavra", "MOOD:", 10, { alta: true })],
    desenhar(d, v) {
      const w = d.medir(v("a"), { tam: 44, peso: 800, fonte: F.bric });
      const W = w + 330, H = 120;
      d.retangulo(-W / 2, -H / 2, W, H, 28, { fundo: "#FFFFFF", sombra: true });
      d.texto(v("a"), { tam: 44, peso: 800, fonte: F.bric, cor: ESCURO, x: -W / 2 + 40, y: 2, ancora: "start" });
      const x0 = -W / 2 + 70 + w;
      halter(d, x0 + 60, 4, 44, ESCURO);
      garrafa(d, x0 + 160, 8, 38, ESCURO);
      d.coracao(x0 + 232, 6, 24, "#FF5FA2");
    },
  },
  {
    id: "fit-check", nome: "Treino check", familia: "texto", colecao: "fitness", nichos: ["fitness"],
    campos: [campo("p", "Manuscrito", "mais um dia", 16), campo("a", "Linha 1", "TREINO", 8, { alta: true }), campo("b", "Linha 2", "CHECK.", 8, { alta: true })],
    desenhar(d, v, p) {
      d.texto(v("p"), { fonte: F.mueller, peso: 400, tam: 96, cor: vivo(p), x: -40, y: -122 });
      const w = d.texto(v("a"), { fonte: F.bric, peso: 800, tam: 116, cor: p.tinta, y: -32 });
      d.texto(v("b"), { fonte: F.bric, peso: 800, tam: 116, cor: p.tinta, y: 68 });
      d.retangulo(w / 2 + 20, -72, 70, 70, 16, { contorno: p.tinta, wContorno: 6 });
      d.traco(`M${w / 2 + 34} -40 L${w / 2 + 52} -22 L${w / 2 + 104} -86`, vivo(p), 10);
    },
  },
  {
    id: "fit-agua", nome: "Já bebeu água?", familia: "texto", colecao: "fitness", nichos: ["fitness", "saude"],
    campos: [campo("a", "Linha 1", "já bebeu", 12), campo("b", "Linha 2", "água?", 10)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.nunito, peso: 800, tam: 96, cor: p.tinta, x: -20, y: -50 });
      d.texto(v("b"), { fonte: F.nunito, peso: 800, tam: 96, cor: p.tinta, x: -20, y: 40 });
      gota(d, -20 + w / 2 + 50, -76, 46, p.destaque === "#FFFFFF" ? "#5AB4F0" : vivo(p));
      gota(d, -20 + w / 2 + 96, -30, 22, p.destaque === "#FFFFFF" ? "#5AB4F0" : vivo(p));
    },
  },
  {
    id: "fit-constancia", nome: "Constância", familia: "texto", colecao: "fitness", nichos: ["fitness", "saude", "geral"],
    campos: [campo("a", "Linha 1", "CONS", 6, { alta: true }), campo("b", "Linha 2", "TÂNCIA", 8, { alta: true }), campo("c", "Embaixo", "é o que traz resultado", 26)],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.fraunces, peso: 800, tam: 120, cor: p.tinta, y: -100 });
      const w = d.texto(v("b"), { fonte: F.fraunces, peso: 800, tam: 120, cor: p.tinta, y: 16 });
      d.traco(`M${-w / 2} 84 L${w / 2} 84`, vivo(p), 4);
      d.texto(v("c"), { tam: 26, peso: 500, cor: p.tinta, y: 118 });
    },
  },
];

/* ───────────── MOOD TRABALHO ───────────── */

const trabalho: Modelo[] = [
  {
    id: "tra-working", nome: "Working, carregando", familia: "quadro", colecao: "trabalho", nichos: ["geral"],
    campos: [campo("a", "Em cima", "working", 14), campo("b", "Porcentagem (0 a 100)", "70", 3), campo("c", "Manuscrito", "quase lá", 14)],
    desenhar(d, v, p) {
      const n = Math.min(100, Math.max(0, parseInt(v("b"), 10) || 70)) / 100;
      d.texto(v("a"), { tam: 52, peso: 700, cor: p.tinta, x: -200, y: -66, ancora: "start" });
      d.texto(`${Math.round(n * 100)}%`, { tam: 30, peso: 700, cor: p.tinta, alfa: 0.85, x: 200, y: -62, ancora: "end" });
      d.retangulo(-200, -20, 400, 40, 20, { contorno: p.tinta, wContorno: 4 });
      if (n > 0) d.retangulo(-192, -12, Math.max(24, 384 * n), 24, 12, { fundo: vivo(p) });
      d.texto(v("c"), { fonte: F.allura, peso: 400, tam: 72, cor: p.tinta, x: 196, y: 64, ancora: "end" });
    },
  },
  {
    id: "tra-foco", nome: "Modo foco ligado", familia: "quadro", colecao: "trabalho", nichos: ["geral"],
    campos: [campo("a", "Modo", "modo foco", 14), campo("b", "Embaixo", "responder depois", 20)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { tam: 58, peso: 700, cor: p.tinta, x: -60, y: -30 });
      interruptor(d, -60 + w / 2 + 100, -30, true, p.destaque === "#FFFFFF" ? "#34C759" : vivo(p), 130);
      d.texto(v("b"), { fonte: F.serif, peso: 400, italico: true, tam: 44, cor: p.tinta, alfa: 0.9, y: 50 });
    },
  },
  {
    id: "tra-aviso", nome: "Aviso de reunião", familia: "quadro", colecao: "trabalho", nichos: ["geral"],
    campos: [campo("t", "App", "AGENDA", 12, { alta: true }), campo("a", "Título", "Reunião em 5 min", 24), campo("b", "Texto", "pega o café e vem", 30)],
    desenhar(d, v, p) {
      const W = 560, H = 140;
      d.retangulo(-W / 2, -H / 2, W, H, 32, { fundo: "rgba(255,255,255,0.94)", sombra: true });
      d.retangulo(-W / 2 + 26, -32, 64, 64, 16, { fundo: vivo(p) === "#FFFFFF" ? ESCURO : vivo(p) });
      d.texto("31", { tam: 30, peso: 700, cor: "#FFFFFF", x: -W / 2 + 58, y: 2 });
      d.texto(v("t"), { tam: 16, peso: 700, espaco: 2, cor: "#8A8580", x: -W / 2 + 112, y: -34, ancora: "start" });
      d.texto("agora", { tam: 16, peso: 500, cor: "#8A8580", x: W / 2 - 28, y: -34, ancora: "end" });
      d.texto(v("a"), { tam: 28, peso: 700, cor: ESCURO, x: -W / 2 + 112, y: 0, ancora: "start" });
      d.texto(v("b"), { tam: 24, peso: 500, cor: "#4A4644", x: -W / 2 + 112, y: 34, ancora: "start" });
    },
  },
  {
    id: "tra-lista", nome: "Lista de hoje", familia: "quadro", colecao: "trabalho", nichos: ["geral", "saude", "beleza"],
    campos: [campo("t", "Título", "hoje", 12), campo("a", "Item 1", "responder clientes", 22), campo("b", "Item 2", "gravar conteúdo", 22), campo("c", "Item 3", "fechar a semana", 22)],
    desenhar(d, v, p) {
      d.texto(v("t"), { fonte: F.serif, peso: 400, italico: true, tam: 76, cor: p.tinta, x: -190, y: -120, ancora: "start" });
      ["a", "b", "c"].forEach((k, i) => {
        const y = -36 + i * 64, feito = i < 2;
        d.retangulo(-190, y - 20, 40, 40, 10, { contorno: p.tinta, wContorno: 4, fundo: feito ? p.tinta : undefined });
        if (feito) d.traco(`M-180 ${y} L-172 ${y + 9} L-158 ${y - 9}`, p.tinta === "#FFFFFF" ? ESCURO : "#FFFFFF", 5);
        const w = d.texto(v(k), { tam: 32, peso: 500, cor: p.tinta, alfa: feito ? 0.75 : 1, x: -130, y, ancora: "start" });
        if (feito) d.traco(`M-134 ${y + 2} L${-126 + w} ${y + 2}`, vivo(p), 4);
      });
    },
  },
  {
    id: "tra-cafe", nome: "Café, foco e entrega", familia: "texto", colecao: "trabalho", nichos: ["geral"],
    campos: [campo("a", "Em cima", "café, foco e", 16), campo("b", "Manuscrito", "entrega.", 12)],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 84, cor: p.tinta, y: -40 });
      d.texto(v("b"), { fonte: F.vibes, peso: 400, tam: 120, cor: vivo(p), x: 30, y: 52 });
    },
  },
];

/* ───────────── MOOD VIAGEM ───────────── */

const viagem: Modelo[] = [
  {
    id: "via-mala", nome: "Mala pronta", familia: "texto", colecao: "viagem", nichos: ["geral"],
    campos: [campo("a", "Linha 1", "MALA", 8, { alta: true }), campo("b", "Linha 2", "PRONTA", 8, { alta: true })],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 110, cor: p.tinta, x: -50, y: -66 });
      d.coracao(-50 - w / 2 - 34, -70, 16, vivo(p));
      d.texto(v("b"), { fonte: F.serif, peso: 400, tam: 110, cor: p.tinta, x: 30, y: 30 });
    },
  },
  {
    id: "via-rota", nome: "Rota até o destino", familia: "marcacao", colecao: "viagem", nichos: ["geral"],
    campos: [campo("a", "Destino", "próximo destino", 20)],
    desenhar(d, v, p) {
      d.traco("M-220 90 C -120 110 -150 -10 -40 10 S 60 -120 170 -80", p.tinta, 4, { tracejado: [12, 12] });
      aviaozinho(d, -240, 88, 22, Math.PI * 0.02, p.tinta);
      pino(d, 186, -78, 40, vivo(p));
      d.texto(v("a"), { fonte: F.allura, peso: 400, tam: 64, cor: p.tinta, x: 60, y: 120 });
    },
  },
  {
    id: "via-carimbo", nome: "Carimbo de passaporte", familia: "quadro", colecao: "viagem", nichos: ["geral"],
    campos: [campo("a", "Destino", "PRAIA", 9, { alta: true }), campo("b", "Em volta", "DESTINO CONFIRMADO", 22, { alta: true }), campo("c", "Data", "2027", 10)],
    desenhar(d, v, p) {
      const cor = p.destaque === "#FFFFFF" || p.destaque === "#F4A9C8" ? "#2F6FE0" : p.destaque;
      const c = d.ctx;
      c.save(); c.rotate(-0.12);
      d.bola(0, 0, 150, "rgba(255,255,255,0.92)");
      d.bola(0, 0, 138, "rgba(0,0,0,0)", 6, cor);
      d.bola(0, 0, 100, "rgba(0,0,0,0)", 3, cor);
      d.textoNoArco(v("b"), 0, 0, 118, -Math.PI / 2, { tam: 20, peso: 700, espaco: 3, cor });
      d.texto(v("a"), { fonte: F.bric, peso: 800, tam: v("a").length > 6 ? 40 : 54, cor, y: -4 });
      d.texto(v("c"), { tam: 22, peso: 700, espaco: 2, cor, y: 44 });
      aviaozinho(d, 0, 118, 14, 0, cor);
      c.restore();
    },
  },
  {
    id: "via-janela", nome: "Céu na janela", familia: "texto", colecao: "viagem", nichos: ["geral"],
    campos: [campo("a", "Em cima", "céu na", 12), campo("b", "Manuscrito", "janela", 12)],
    desenhar(d, v, p) {
      d.texto(v("a"), { tam: 54, peso: 700, cor: p.tinta, x: -60, y: -50 });
      d.texto(v("b"), { fonte: F.allura, peso: 400, tam: 130, cor: p.tinta, x: 20, y: 34 });
      d.brilho(150, -70, 18, vivo(p));
    },
  },
  {
    id: "via-mundo", nome: "O mundo chama", familia: "texto", colecao: "viagem", nichos: ["geral"],
    campos: [campo("a", "Em cima", "o mundo", 12), campo("b", "Grande", "CHAMA", 8, { alta: true }), campo("c", "Embaixo", "e eu atendo", 16)],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.serif, peso: 400, italico: true, tam: 56, cor: p.tinta, x: -80, y: -76 });
      const w = d.texto(v("b"), { fonte: F.bric, peso: 800, tam: 124, cor: p.tinta, y: 4 });
      d.etiqueta(v("c"), { tam: 24, peso: 500, cor: p.textoFundo, fundo: p.fundo, px: 18, py: 7, x: w / 2 - 90, y: 82 });
    },
  },
  {
    id: "via-gps", nome: "GPS?", familia: "texto", colecao: "viagem", nichos: ["geral"],
    campos: [campo("a", "Grande", "GPS?", 8), campo("b", "Manuscrito", "eu vou no instinto", 20)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.bric, peso: 800, tam: 130, cor: p.tinta, y: -30 });
      d.texto(v("b"), { fonte: F.mueller, peso: 400, tam: 92, cor: vivo(p), x: w / 2 + 30, y: 70, ancora: "end" });
      pino(d, -w / 2 - 40, -10, 30, vivo(p));
    },
  },
];

/* ───────────── MOOD FÉRIAS ───────────── */

const ferias: Modelo[] = [
  {
    id: "fer-interruptor", nome: "Trabalho off, férias on", familia: "quadro", colecao: "ferias", nichos: ["geral"],
    campos: [campo("a", "Desligado", "trabalho off", 18), campo("b", "Ligado", "férias on", 18)],
    desenhar(d, v, p) {
      d.texto(v("a"), { tam: 30, peso: 500, cor: p.tinta, y: -134 });
      interruptor(d, 0, -64, false, "", 190);
      d.texto(v("b"), { tam: 30, peso: 500, cor: p.tinta, y: 30 });
      interruptor(d, 0, 100, true, p.destaque === "#FFFFFF" ? "#F2C230" : vivo(p), 190);
    },
  },
  {
    id: "fer-estou", nome: "Estou de férias", familia: "texto", colecao: "ferias", nichos: ["geral"],
    campos: [campo("a", "Em cima", "estou de", 12), campo("b", "Manuscrito", "férias", 10), campo("c", "Pílula", "volto dia 15", 18, { opcional: true })],
    desenhar(d, v, p) {
      d.texto(v("a"), { tam: 44, peso: 700, cor: p.tinta, x: -70, y: -82, espaco: 2 });
      const w = d.texto(v("b"), { fonte: F.allura, peso: 400, tam: 170, cor: p.tinta, y: 10 });
      d.brilho(w / 2 + 10, -70, 22, vivo(p));
      d.brilho(w / 2 + 44, -30, 12, vivo(p));
      if (v("c").trim()) d.etiqueta(v("c"), { tam: 24, peso: 700, cor: p.textoFundo, fundo: p.fundo, px: 20, py: 8, x: 40, y: 108 });
    },
  },
  {
    id: "fer-contagem", nome: "Contagem pras férias", familia: "quadro", colecao: "ferias", nichos: ["geral"],
    campos: [campo("p", "Em cima", "faltam", 10), campo("n", "Número", "7", 3), campo("a", "Embaixo", "dias pras férias", 20)],
    desenhar(d, v, p) {
      d.texto(v("p"), { fonte: F.serif, peso: 400, italico: true, tam: 54, cor: p.tinta, y: -130 });
      d.bola(0, -10, 86, p.fundo);
      d.texto(v("n"), { fonte: F.fraunces, peso: 800, tam: v("n").length > 2 ? 76 : 104, cor: p.textoFundo, y: -6 });
      d.texto(v("a"), { tam: 34, peso: 700, cor: p.tinta, y: 112 });
    },
  },
  {
    id: "fer-status", nome: "Status: ausente", familia: "quadro", colecao: "ferias", nichos: ["geral"],
    campos: [campo("a", "Status", "status: ausente", 18), campo("b", "Embaixo", "respondo depois do mar", 26)],
    desenhar(d, v) {
      const w = Math.max(d.medir(v("a"), { tam: 32, peso: 700 }), d.medir(v("b"), { tam: 24, peso: 500 })) + 120;
      d.retangulo(-w / 2, -66, w, 132, 30, { fundo: "rgba(255,255,255,0.94)", sombra: true });
      d.bola(-w / 2 + 50, -20, 12, "#F2A33A");
      d.texto(v("a"), { tam: 32, peso: 700, cor: ESCURO, x: -w / 2 + 78, y: -20, ancora: "start" });
      d.texto(v("b"), { tam: 24, peso: 500, cor: "#5C5856", x: -w / 2 + 78, y: 22, ancora: "start" });
    },
  },
  {
    id: "fer-fora", nome: "Fora do escritório", familia: "texto", colecao: "ferias", nichos: ["geral"],
    campos: [campo("a", "Em cima", "fora do", 10), campo("b", "Grande", "escritório", 12), campo("c", "Manuscrito", "e dentro do mar", 18)],
    desenhar(d, v, p) {
      d.texto(v("a"), { tam: 40, peso: 500, cor: p.tinta, alfa: 0.9, x: -120, y: -82 });
      const w = d.texto(v("b"), { fonte: F.serif, peso: 400, tam: 104, cor: p.tinta, y: -12 });
      d.texto(v("c"), { fonte: F.delafield, peso: 400, tam: 80, cor: vivo(p), x: w / 2, y: 72, ancora: "end" });
    },
  },
];

/* ───────────── VENDAS ───────────── */

const vendas: Modelo[] = [
  {
    id: "ven-loja", nome: "Loja aberta", familia: "texto", colecao: "vendas", nichos: ["geral", "beleza"],
    campos: [campo("a", "Título", "Loja aberta", 14), campo("b", "Horário", "até as 18h30", 18)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 104, cor: p.tinta, y: -30 });
      const wb = d.texto(v("b"), { tam: 30, peso: 700, cor: p.tinta, x: w / 2 - 10, y: 50, ancora: "end" });
      d.coracao(w / 2 - 10 - wb - 26, 50, 10, vivo(p));
      d.coracao(w / 2 + 16, 50, 10, vivo(p));
    },
  },
  {
    id: "ven-pedidos", nome: "Separando pedidos", familia: "texto", colecao: "vendas", nichos: ["geral", "beleza"],
    campos: [campo("a", "Título", "Separando", 12), campo("b", "Embaixo", "pedidos", 12)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 104, cor: p.tinta, y: -34 });
      const wb = d.texto(v("b"), { tam: 48, peso: 700, cor: p.tinta, x: w / 2 - 40, y: 48, ancora: "end" });
      d.coracao(w / 2 - 40 + 26, 46, 14, vivo(p));
      d.traco(`M${w / 2 - 40 - wb} 82 L${w / 2 - 40} 82`, vivo(p), 3);
    },
  },
  {
    id: "ven-entrega", nome: "Saindo pra entrega", familia: "texto", colecao: "vendas", nichos: ["geral"],
    campos: [campo("a", "Manuscrito", "saindo para", 14), campo("b", "Grande", "Entrega", 10)],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.allura, peso: 400, tam: 76, cor: p.tinta, x: -40, y: -64 });
      const w = d.texto(v("b"), { fonte: F.serif, peso: 400, tam: 124, cor: p.tinta, y: 24 });
      caminhao(d, w / 2 - 30, -66, 34, vivo(p));
    },
  },
  {
    id: "ven-etiqueta", nome: "Etiqueta de preço", familia: "quadro", colecao: "vendas", nichos: ["geral", "beleza"],
    campos: [campo("a", "Em cima", "PAGAMENTO", 12, { alta: true }), campo("b", "Preço", "R$ 99,90", 10), campo("c", "Embaixo", "ÚNICO", 12, { alta: true })],
    desenhar(d, v, p) {
      const fundo = p.fundo === "#FFFFFF" ? vivo(p) : p.fundo === "#1E1B1A" ? "#FF5FA2" : vivo(p);
      const txt = sobreDestaque(p);
      const w = Math.max(250, d.medir(v("b"), { tam: 66, peso: 800, fonte: F.bric }) + 120), h = 190;
      const c = d.ctx;
      c.save(); c.rotate(-0.1);
      caminho(d, `M${-w / 2 + 60} ${-h / 2} L${w / 2} ${-h / 2} L${w / 2} ${h / 2} L${-w / 2 + 60} ${h / 2} L${-w / 2} 0Z`, fundo, { borda: 7 });
      d.bola(-w / 2 + 52, 0, 12, "#FFFFFF");
      const x = 30;
      d.texto(v("a"), { tam: 22, peso: 700, espaco: 3, cor: txt, x, y: -54 });
      d.texto(v("b"), { fonte: F.bric, peso: 800, tam: 66, cor: txt, x, y: 4 });
      d.texto(v("c"), { tam: 22, peso: 700, espaco: 3, cor: txt, x, y: 58 });
      d.traco(`M${-w / 2 + 52} -12 Q${-w / 2 + 10} -80 ${-w / 2 - 30} -110`, txt === "#FFFFFF" ? "#FFFFFF" : ESCURO, 3);
      c.restore();
    },
  },
  {
    id: "ven-esgota", nome: "Esgota rápido", familia: "texto", colecao: "vendas", nichos: ["geral", "beleza"],
    campos: [campo("a", "Em cima", "esse produto", 16), campo("b", "Forte", "ESGOTA RÁPIDO", 14, { alta: true }), campo("c", "Manuscrito", "garanta o seu", 16)],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 64, cor: p.tinta, y: -80 });
      const w = d.texto(v("b"), { fonte: F.bric, peso: 800, tam: 76, cor: p.tinta, y: -8 });
      d.texto(v("c"), { fonte: F.mueller, peso: 400, tam: 92, cor: vivo(p), x: w / 2, y: 64, ancora: "end" });
      d.traco("M-30 124 L0 152 L30 124", p.tinta, 10);
    },
  },
  {
    id: "ven-spoiler", nome: "Spoiler", familia: "texto", colecao: "vendas", nichos: ["geral", "beleza"],
    campos: [campo("a", "Manuscrito", "Spoiler", 12), campo("b", "Embaixo", "novidade chegando!", 22)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.vibes, peso: 400, tam: 150, cor: p.tinta, y: -20 });
      d.texto(v("b"), { tam: 30, peso: 700, cor: p.tinta, x: w / 2 - 20, y: 66, ancora: "end" });
      d.brilho(-w / 2 + 6, -78, 16, vivo(p));
    },
  },
];

/* ───────────── RETRÔ (outros estilos: selos coloridos de borda branca) ───────────── */

const retro: Modelo[] = [
  {
    id: "ret-explosao", nome: "Explosão de promo", familia: "quadro", colecao: "retro", nichos: ["geral", "beleza"], paleta: "ouro",
    campos: [campo("a", "Grande", "PROMO", 8, { alta: true }), campo("b", "Embaixo", "só hoje", 12)],
    desenhar(d, v, p) {
      explosao(d, 170, 16, p.destaque === "#FFFFFF" ? "#F2C230" : p.destaque, 8);
      const txt = sobreDestaque(p);
      d.texto(v("a"), { fonte: F.bric, peso: 800, tam: v("a").length > 6 ? 58 : 72, cor: txt, y: -14 });
      d.texto(v("b"), { fonte: F.mueller, peso: 400, tam: 56, cor: txt, y: 50 });
    },
  },
  {
    id: "ret-flor", nome: "Flor com bom dia", familia: "quadro", colecao: "retro", nichos: ["geral"], paleta: "rosa",
    campos: [campo("a", "Linha 1", "bom", 6), campo("b", "Linha 2", "dia", 6)],
    desenhar(d, v, p) {
      florSelo(d, 150, 8, p.destaque === "#FFFFFF" ? "#FF5FA2" : vivo(p), 8);
      const txt = sobreDestaque(p);
      d.texto(v("a"), { fonte: F.bric, peso: 800, tam: 70, cor: txt, y: -32 });
      d.texto(v("b"), { fonte: F.bric, peso: 800, tam: 70, cor: txt, y: 34 });
    },
  },
  {
    id: "ret-selo", nome: "Selo picotado", familia: "quadro", colecao: "retro", nichos: ["geral"], paleta: "lilas",
    campos: [campo("a", "Linha 1", "DIA", 8, { alta: true }), campo("b", "Linha 2", "BOM", 8, { alta: true })],
    desenhar(d, v, p) {
      const W = 250, H = 290;
      d.retangulo(-W / 2 - 8, -H / 2 - 8, W + 16, H + 16, 10, { fundo: "#FFFFFF", sombra: true });
      d.retangulo(-W / 2 + 14, -H / 2 + 14, W - 28, H - 28, 6, { fundo: p.fundo === "#FFFFFF" ? vivo(p) : p.fundo });
      for (let i = 0; i <= 10; i++) {
        const x = -W / 2 - 8 + (i * (W + 16)) / 10;
        d.ctx.save(); d.ctx.globalCompositeOperation = "destination-out";
        d.bola(x, -H / 2 - 8, 7, "#000"); d.bola(x, H / 2 + 8, 7, "#000");
        d.ctx.restore();
      }
      const txt = p.fundo === "#FFFFFF" ? sobreDestaque(p) : p.textoFundo;
      d.texto(v("a"), { fonte: F.fraunces, peso: 800, tam: 76, cor: txt, y: -40 });
      d.texto(v("b"), { fonte: F.fraunces, peso: 800, tam: 76, cor: txt, y: 40 });
    },
  },
  {
    id: "ret-balao", nome: "Balão kkkk", familia: "quadro", colecao: "retro", nichos: ["geral"],
    campos: [campo("a", "Texto", "kkkkkk", 12)],
    desenhar(d, v, p) {
      const cor = p.destaque === "#FFFFFF" || p.destaque === "#F4A9C8" ? "#2F6FE0" : vivo(p);
      const w = d.medir(v("a"), { fonte: F.nunito, peso: 800, tam: 72 }) + 90, h = 130;
      caminho(d, `M${-w / 2 + 40} ${h / 2 - 2} L${-w / 2 + 18} ${h / 2 + 42} L${-w / 2 + 90} ${h / 2 - 2}Z`, cor, { borda: 8 });
      d.retangulo(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16, (h + 16) / 2, { fundo: "#FFFFFF" });
      caminho(d, `M${-w / 2 + 40} ${h / 2 - 2} L${-w / 2 + 18} ${h / 2 + 42} L${-w / 2 + 90} ${h / 2 - 2}Z`, cor);
      d.retangulo(-w / 2, -h / 2, w, h, h / 2, { fundo: cor });
      d.texto(v("a"), { fonte: F.nunito, peso: 800, tam: 72, cor: sobreDestaque({ ...p, destaque: cor }), y: 2 });
    },
  },
  {
    id: "ret-ingresso", nome: "Ingresso", familia: "quadro", colecao: "retro", nichos: ["geral"], paleta: "ouro",
    campos: [campo("a", "Em cima", "INGRESSO PRA", 14, { alta: true }), campo("b", "Manuscrito", "um dia leve", 14), campo("c", "Número", "Nº 001", 8)],
    desenhar(d, v, p) {
      const W = 540, H = 200;
      d.retangulo(-W / 2 - 8, -H / 2 - 8, W + 16, H + 16, 22, { fundo: "#FFFFFF", sombra: true });
      d.retangulo(-W / 2, -H / 2, W, H, 16, { fundo: p.fundo === "#FFFFFF" ? "#F3E3BC" : p.fundo });
      const c = d.ctx;
      c.save(); c.globalCompositeOperation = "destination-out";
      d.bola(-W / 2 - 8, 0, 26, "#000"); d.bola(W / 2 + 8, 0, 26, "#000");
      c.restore();
      const txt = p.fundo === "#FFFFFF" ? "#4A3712" : p.textoFundo;
      d.traco(`M${W / 2 - 120} ${-H / 2 + 16} L${W / 2 - 120} ${H / 2 - 16}`, txt, 2.5, { tracejado: [8, 8], alfa: 0.6 });
      d.texto(v("a"), { tam: 22, peso: 700, espaco: 4, cor: txt, x: -70, y: -46 });
      d.texto(v("b"), { fonte: F.allura, peso: 400, tam: 78, cor: txt, x: -70, y: 22 });
      c.save(); c.translate(W / 2 - 60, 0); c.rotate(-Math.PI / 2);
      d.texto(v("c"), { tam: 24, peso: 700, espaco: 2, cor: txt });
      c.restore();
    },
  },
];

export const MODELOS_TEMAS: Modelo[] = [...fitness, ...trabalho, ...viagem, ...ferias, ...vendas, ...retro];

export const COLECOES_TEMAS: { id: NonNullable<Modelo["colecao"]>; nome: string }[] = [
  { id: "fitness", nome: "Mood fitness" },
  { id: "trabalho", nome: "Mood trabalho" },
  { id: "viagem", nome: "Mood viagem" },
  { id: "ferias", nome: "Mood férias" },
  { id: "vendas", nome: "Vendas" },
  { id: "retro", nome: "Retrô" },
];

