/* FIGURINHAS DE CONSULTÓRIO (Walter, 28/12/2026: collab Vetor x Cria). Arte própria a partir
   do que aparece nos stories de HOF que ele mandou: planejamento facial (zona sombreada, ml,
   contorno de lábio, linha do sorriso), título de procedimento com lista, localização,
   barra de reação e balão de pergunta. Sem copiar peça de ninguém nem usar marca de produto.
   Desenha em volta de (0,0); o render recorta a sobra. */
import { quebrarLinhas, type Desenho } from "./desenho";
import { F } from "./fontes";
import type { Campo, Modelo } from "./tipos";

const campo = (id: string, rotulo: string, padrao: string, max = 24, extra: Partial<Campo> = {}): Campo => ({ id, rotulo, padrao, max, ...extra });

/** Pino de localização (gota com furo) com a ponta em (x, y). */
function pino(d: Desenho, x: number, y: number, s: number, cor: string) {
  const c = d.ctx;
  c.save();
  c.fillStyle = cor;
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x - s * 0.9, y - s * 0.9, x - s, y - s * 1.6, x, y - s * 2);
  c.bezierCurveTo(x + s, y - s * 1.6, x + s * 0.9, y - s * 0.9, x, y);
  c.fill();
  c.globalCompositeOperation = "destination-out";
  c.beginPath(); c.arc(x, y - s * 1.35, s * 0.36, 0, Math.PI * 2); c.fill();
  c.restore();
}

/** Área preenchida meio transparente (zona tratada). */
function zona(d: Desenho, caminho: string, cor: string, alfa = 0.55) {
  const c = d.ctx;
  c.save(); c.globalAlpha = alfa; c.fillStyle = cor; c.fill(new Path2D(caminho)); c.restore();
}

export const MODELOS_HOF: Modelo[] = [
  /* ── marcações de planejamento facial ── */
  {
    id: "hof-zona-testa", nome: "Zona da testa", familia: "marcacao", nichos: ["saude"], paleta: "rosa",
    campos: [campo("a", "Texto (opcional)", "", 18, { alta: true, opcional: true })],
    desenhar(d, v, p) {
      zona(d, "M-330 -90 L330 -90 L250 90 L-250 90 Z", p.destaque);
      d.texto(v("a"), { tam: 30, peso: 700, cor: p.tinta, espaco: 2, y: 0 });
    },
  },
  {
    id: "hof-zona-olheira", nome: "Zona da olheira", familia: "marcacao", nichos: ["saude"], paleta: "rosa",
    campos: [campo("a", "Texto (opcional)", "", 14, { alta: true, opcional: true })],
    desenhar(d, v, p) {
      zona(d, "M-200 -40 C -120 -70, 120 -70, 200 -40 C 150 80, -150 80, -200 -40 Z", p.destaque);
      d.texto(v("a"), { tam: 26, peso: 700, cor: p.tinta, espaco: 2, y: 5 });
    },
  },
  {
    id: "hof-labio-ml", nome: "Contorno do lábio", familia: "marcacao", nichos: ["saude"],
    campos: [campo("a", "Medida", "2,5 ML", 8, { alta: true })],
    desenhar(d, v, p) {
      // arco do cupido em cima, curva cheia embaixo, tudo em bolinhas
      d.pontilhado("M-260 0 C -190 -40, -110 -95, -40 -70 L0 -45 L40 -70 C 110 -95, 190 -40, 260 0 C 180 110, -180 110, -260 0 Z", p.tinta, 4);
      d.texto(v("a"), { tam: 30, peso: 700, cor: p.tinta, y: 25 });
    },
  },
  {
    id: "hof-medida-ml", nome: "Medida em ml", familia: "marcacao", nichos: ["saude"],
    campos: [campo("a", "Medida", "0,25 ML", 8, { alta: true }), campo("b", "Lado da linha", "esquerda", 9, { opcional: true })],
    desenhar(d, v, p) {
      const dir = /dir/i.test(v("b"));
      const w = d.texto(v("a"), { tam: 56, peso: 700, cor: p.tinta, x: dir ? -20 : 20, ancora: dir ? "end" : "start" });
      d.traco(dir ? "M10 0 L170 0" : "M-10 0 L-170 0", p.tinta, 3);
      d.bola(dir ? 170 : -170, 0, 7, p.destaque);
      void w;
    },
  },
  {
    id: "hof-sorriso", nome: "Linhas do sorriso", familia: "marcacao", nichos: ["saude"],
    campos: [campo("a", "Linha de cima", "Linha do sorriso", 20), campo("b", "Linha do meio", "Linha média", 16)],
    desenhar(d, v, p) {
      d.traco("M0 -260 L0 260", p.tinta, 3);
      d.traco("M-300 80 L300 80", p.tinta, 2);
      d.ponta(-300, 80, Math.PI, 12, p.tinta, 2); d.ponta(300, 80, 0, 12, p.tinta, 2);
      d.pontilhado("M-330 -40 C -200 70, 200 70, 330 -40", p.destaque, 5);
      d.ctx.save(); d.ctx.translate(-250, -10); d.ctx.rotate(0.55);
      d.texto(v("a"), { tam: 22, peso: 500, cor: p.tinta }); d.ctx.restore();
      d.ctx.save(); d.ctx.translate(22, 200); d.ctx.rotate(Math.PI / 2);
      d.texto(v("b"), { tam: 20, peso: 500, cor: p.tinta }); d.ctx.restore();
    },
  },
  {
    id: "hof-ponto-texto", nome: "Ponto com palavra", familia: "marcacao", nichos: ["saude", "beleza"],
    campos: [campo("a", "Começo (fino)", "Lumino", 14), campo("b", "Fim (forte)", "sidade", 14, { opcional: true })],
    desenhar(d, v, p) {
      d.bola(-20, 0, 18, p.tinta);
      d.bola(-20, 0, 6, p.fundo === p.tinta ? "#1E1B1A" : p.fundo);
      d.linhaMista([{ s: v("a"), o: { tam: 60, peso: 500, cor: p.tinta } }, { s: v("b"), o: { tam: 60, peso: 700, cor: p.tinta } }], { x: 20, gap: 0, ancora: "start" });
    },
  },

  /* ── textos de consultório ── */
  {
    id: "hof-procedimento", nome: "Procedimento com lista", familia: "texto", nichos: ["saude"],
    campos: [
      campo("a", "Procedimento", "BIOESTIMULADOR", 16, { alta: true }),
      campo("b", "Linha fina", "faça bioestimulador de colágeno", 40, { alta: true, opcional: true }),
      campo("c", "Tópico 1", "Rejuvenescimento da pele", 30),
      campo("e", "Tópico 2", "Redução da flacidez", 30, { opcional: true }),
      campo("f", "Tópico 3", "Contorno facial definido", 30, { opcional: true }),
    ],
    desenhar(d, v, p) {
      const nome = v("a");
      // nome comprido quebra em duas linhas (BIOESTIMU / LADOR), como nos stories
      const partes = nome.length > 10 ? [nome.slice(0, Math.ceil(nome.length / 2)), nome.slice(Math.ceil(nome.length / 2))] : [nome];
      partes.forEach((t, i) => d.texto(t, { fonte: F.serif, peso: 400, tam: 120, cor: p.tinta, x: -330, y: -170 + i * 115, ancora: "start" }));
      const yb = -170 + partes.length * 115 - 50;
      d.texto(v("b"), { tam: 17, peso: 700, espaco: 2, cor: p.tinta, x: -330, y: yb, ancora: "start" });
      const itens = [v("c"), v("e"), v("f")].filter(Boolean);
      d.traco(`M-250 ${yb + 50} C -270 ${yb + 110}, -240 ${yb + 140}, -140 ${yb + 140}`, p.tinta, 2);
      itens.forEach((t, i) => {
        const y = yb + 60 + i * 40;
        d.bola(-100, y, 5, p.destaque);
        d.texto(t, { tam: 26, peso: 500, cor: p.tinta, x: -84, y, ancora: "start" });
      });
    },
  },
  {
    id: "hof-palavra-assinatura", nome: "Palavra com assinatura", familia: "texto", nichos: ["saude", "beleza"],
    campos: [campo("a", "Palavra", "love", 10), campo("b", "Assinatura", "lips", 12)],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 230, cor: p.tinta, y: -40 });
      d.ctx.save(); d.ctx.translate(60, 90); d.ctx.rotate(-0.12);
      d.texto(v("b"), { fonte: F.vibes, peso: 400, tam: 150, cor: p.destaque });
      d.ctx.restore();
    },
  },
  {
    id: "hof-caixa-depois", nome: "Caixa antes ou depois", familia: "texto", nichos: ["saude", "beleza"],
    campos: [campo("a", "Palavra", "depois", 12)],
    desenhar(d, v, p) {
      const w = d.medir(v("a"), { tam: 90, peso: 500 }) + 70;
      d.retangulo(-w / 2, -70, w, 140, 18, { contorno: p.tinta, wContorno: 3 });
      d.texto(v("a"), { tam: 90, peso: 500, cor: p.tinta, y: 4 });
    },
  },

  /* ── quadros de interação ── */
  {
    id: "hof-localizacao", nome: "Localização", familia: "quadro", nichos: ["saude", "beleza", "geral"],
    campos: [campo("a", "Lugar", "Clínica", 24)],
    desenhar(d, v, p) {
      const o = { tam: 40, peso: 700, cor: p.textoFundo };
      const w = d.medir(v("a"), o) + 130;
      d.retangulo(-w / 2, -42, w, 84, 42, { fundo: p.fundo, sombra: true });
      pino(d, -w / 2 + 50, 20, 22, p.textoFundo);
      d.texto(v("a"), { ...o, x: -w / 2 + 88, ancora: "start", y: 2 });
    },
  },
  {
    id: "hof-reacao", nome: "Barra de reação", familia: "quadro", nichos: ["geral", "saude", "beleza"],
    campos: [campo("a", "Emojis", "💉 ✨ 💋 🤍 🌿", 20), campo("b", "Frase de cima", "Toque e segure pra reagir", 30, { opcional: true })],
    desenhar(d, v, p) {
      const em = [...v("a").replace(/\s+/g, "")].filter((ch) => !/[\uFE0F\u200D]/.test(ch)).slice(0, 6);
      const w = em.length * 78 + 140;
      d.retangulo(-w / 2, -60, w, 120, 60, { fundo: "#FFFFFF", sombra: true });
      d.texto(v("b"), { tam: 17, peso: 500, cor: "#6B6B6B", y: -34 });
      em.forEach((ch, i) => d.texto(ch, { fonte: "system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif", peso: 400, tam: 50, cor: "#000", x: -w / 2 + 70 + i * 78 + 39, y: 12 }));
      d.texto("+", { tam: 44, peso: 500, cor: "#6B6B6B", x: w / 2 - 50, y: 10 });
      void p;
    },
  },
  {
    id: "hof-pergunta-resposta", nome: "Pergunta e resposta", familia: "quadro", nichos: ["saude"],
    campos: [campo("a", "Pergunta", "Doutora, quando eu volto?", 34), campo("b", "Resposta", "Em geral, entre 4 e 6 meses. Seu rosto mostra o momento certo.", 90)],
    desenhar(d, v, p) {
      const o = { tam: 32, peso: 700, cor: p.textoFundo };
      const w = Math.min(640, d.medir(v("a"), o) + 70);
      d.retangulo(-320, -110, w, 76, 38, { fundo: p.fundo });
      d.ctx.save(); d.ctx.fillStyle = p.fundo; d.ctx.beginPath(); d.ctx.moveTo(-290, -40); d.ctx.lineTo(-300, -12); d.ctx.lineTo(-262, -40); d.ctx.fill(); d.ctx.restore();
      d.texto(v("a"), { ...o, x: -285, y: -72, ancora: "start" });
      quebrarLinhas(v("b"), 34).slice(0, 4).forEach((l, i) => d.texto(l, { tam: 28, peso: 500, cor: p.tinta, x: -300, y: 14 + i * 38, ancora: "start" }));
    },
  },
  {
    id: "hof-balao-destaque", nome: "Balão de destaque", familia: "quadro", nichos: ["saude", "beleza"],
    campos: [campo("a", "Linha 1", "Estética planejada,", 24), campo("b", "Linha 2", "sem excessos.", 24, { opcional: true })],
    desenhar(d, v, p) {
      const o = { tam: 34, peso: 700, cor: p.textoFundo };
      const w = Math.max(d.medir(v("a"), o), d.medir(v("b"), o)) + 70, h = v("b") ? 120 : 80;
      d.retangulo(-w / 2, -h / 2, w, h, 14, { fundo: p.fundo, sombra: true });
      d.ctx.save(); d.ctx.fillStyle = p.fundo; d.ctx.beginPath(); d.ctx.moveTo(-18, h / 2 - 1); d.ctx.lineTo(0, h / 2 + 22); d.ctx.lineTo(18, h / 2 - 1); d.ctx.fill(); d.ctx.restore();
      if (v("b")) { d.texto(v("a"), { ...o, y: -20 }); d.texto(v("b"), { ...o, y: 22 }); } else d.texto(v("a"), { ...o, y: 2 });
    },
  },
];
