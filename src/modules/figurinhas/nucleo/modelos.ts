/* MODELOS EDITÁVEIS (Walter, 26/12/2026). Arte própria, inspirada nos kits que
   ele mandou (texto em composição, marcação clínica, quadros de informação),
   sem copiar desenho nem usar marca de produto. Cada modelo desenha em volta
   de (0,0), em px de desenho; o render recorta a sobra.
   Regra de cor: tinta = texto principal, destaque = bolinha/coração/manuscrito,
   fundo/textoFundo = etiqueta e cartão. Assim toda paleta (e a cor da marca)
   funciona em todo modelo. */
import { quebrarLinhas, type Desenho } from "./desenho";
import { F } from "./fontes";
import { marcaRotulo, type Curva, type Lado } from "./marcacao";
import { MODELOS_MOOD } from "./moods";
import { MODELOS_HOF } from "./hof";
import type { Campo, Ler, Modelo, Paleta } from "./tipos";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SIGLAS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const mesAtual = () => MESES[new Date().getMonth()] ?? "dezembro";

const campo = (id: string, rotulo: string, padrao: string, max = 24, extra: Partial<Campo> = {}): Campo => ({ id, rotulo, padrao, max, ...extra });

/* ───────────── FRASES (texto em composição) ───────────── */

const frases: Modelo[] = [
  {
    id: "txt-modo-ativado", nome: "Modo ativado", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Palavra grande", "blogueira", 14), campo("b", "Em cima", "modo", 10), campo("c", "Embaixo", "ativado", 12)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.serif, peso: 400, tam: 118, cor: p.tinta, y: 6 });
      d.texto(v("b"), { fonte: F.sora, peso: 500, tam: 30, espaco: 2, cor: p.tinta, alfa: 0.75, x: -w / 2 + w * 0.42, y: -64 });
      d.texto(v("c"), { fonte: F.sora, peso: 500, tam: 30, espaco: 2, cor: p.tinta, alfa: 0.75, x: w / 2, y: 74, ancora: "end" });
    },
  },
  {
    id: "txt-recebidos", nome: "Recebidos da semana", familia: "texto", nichos: ["geral", "moda", "beleza"],
    campos: [campo("a", "Em cima", "recebidos", 14), campo("b", "Manuscrito", "da", 8), campo("c", "Palavra forte", "semana.", 12)],
    desenhar(d, v, p) {
      const w = d.linhaMista([
        { s: v("b"), o: { fonte: F.vibes, peso: 400, tam: 120, cor: p.destaque, y: 6 } },
        { s: v("c"), o: { fonte: F.bric, peso: 800, tam: 92, cor: p.tinta } },
      ], { gap: 14 });
      d.texto(v("a").toLocaleUpperCase("pt-BR"), { fonte: F.sora, peso: 500, tam: 22, espaco: 9, cor: p.tinta, alfa: 0.8, x: w / 2, y: -62, ancora: "end" });
    },
  },
  {
    id: "txt-que-uso", nome: "Produtinhos que uso", familia: "texto", nichos: ["beleza", "geral"],
    campos: [campo("a", "Em cima", "produtinhos", 16), campo("b", "Forte", "que uso", 12), campo("c", "Manuscrito", "por aqui.", 12), campo("e", "Embaixo", "prepara o print", 22, { opcional: true })],
    desenhar(d, v, p) {
      const w = d.linhaMista([
        { s: v("b"), o: { fonte: F.bric, peso: 800, tam: 92, cor: p.tinta } },
        { s: v("c"), o: { fonte: F.allura, peso: 400, tam: 104, cor: p.tinta, y: 8 } },
      ], { gap: 16 });
      d.texto(v("a"), { fonte: F.sora, peso: 500, tam: 34, cor: p.tinta, alfa: 0.7, x: -w / 2 + 70, y: -66, ancora: "start" });
      if (v("e")) d.texto(v("e"), { fonte: F.sora, peso: 500, tam: 22, espaco: 4, cor: p.tinta, alfa: 0.85, y: 72 });
    },
  },
  {
    id: "txt-bastidores", nome: "Bastidores de hoje", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Palavra", "bastidores", 14), campo("b", "Manuscrito", "de hoje", 12)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.sora, peso: 500, tam: 84, cor: p.tinta, y: -20 });
      d.texto(v("b"), { fonte: F.doulaise, peso: 400, tam: 92, cor: p.destaque, x: w / 2 - 10, y: 56, ancora: "end" });
      d.traco(`M${w / 2 + 6} 44 Q${w / 2 + 24} 64 ${w / 2 + 44} 44`, p.tinta, 3.5);
    },
  },
  {
    id: "txt-mais-um-dia", nome: "Mais um dia", familia: "texto", nichos: ["saude", "beleza", "geral"],
    campos: [campo("a", "Título", "Mais um dia", 16), campo("b", "Manuscrito", "Realçando belezas.", 22)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.sora, peso: 500, tam: 78, espaco: 2, cor: p.tinta, y: -34 });
      const x0 = -w / 2 + 40;
      d.traco(`M${x0} 16 C ${x0 - 6} 48, ${x0 + 14} 62, ${x0 + 44} 62`, p.tinta, 2.5);
      d.ponta(x0 + 44, 62, 0, 9, p.tinta, 2.5);
      d.texto(v("b"), { fonte: F.allura, peso: 400, tam: 68, cor: p.tinta, x: x0 + 60, y: 62, ancora: "start" });
    },
  },
  {
    id: "txt-dia-de", nome: "Dia de produzir", familia: "texto", nichos: ["geral", "saude"],
    campos: [campo("a", "Em cima", "Dia de", 12), campo("b", "Linha 1", "PRODUZIR", 12, { alta: true }), campo("c", "Linha 2", "CONTEÚDOS", 12, { alta: true }), campo("e", "Embaixo", "por aqui.", 14)],
    desenhar(d, v, p) {
      const w = Math.max(d.medir(v("b"), { fonte: F.sora, peso: 700, tam: 76 }), d.medir(v("c"), { fonte: F.sora, peso: 700, tam: 76 }));
      d.texto(v("b"), { fonte: F.sora, peso: 700, tam: 76, cor: p.tinta, x: -w / 2, y: -40, ancora: "start" });
      d.texto(v("c"), { fonte: F.sora, peso: 700, tam: 76, cor: p.tinta, x: -w / 2, y: 40, ancora: "start" });
      d.traco(`M${-w / 2 + 20} -100 C ${-w / 2 + 18} -122, ${-w / 2 + 34} -132, ${-w / 2 + 54} -132`, p.tinta, 2.5);
      d.ponta(-w / 2 + 54, -132, 0, 8, p.tinta, 2.5);
      d.texto(v("a"), { fonte: F.sora, peso: 500, tam: 34, cor: p.tinta, x: -w / 2 + 64, y: -132, ancora: "start" });
      d.traco(`M${-w / 2 + 30} 92 C ${-w / 2 + 28} 116, ${-w / 2 + 44} 124, ${-w / 2 + 64} 124`, p.tinta, 2.5);
      d.ponta(-w / 2 + 64, 124, 0, 8, p.tinta, 2.5);
      d.texto(v("e"), { fonte: F.allura, peso: 400, tam: 58, cor: p.tinta, x: -w / 2 + 76, y: 124, ancora: "start" });
    },
  },
  {
    id: "txt-rotina", nome: "Rotina por aqui", familia: "texto", nichos: ["geral", "saude"],
    campos: [campo("a", "Palavra", "Rotina", 10), campo("b", "No arco", "Um pouco de", 14), campo("c", "Embaixo", "Por aqui.", 14)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.sora, peso: 500, tam: 156, cor: p.tinta });
      d.textoNoArco(v("b"), w / 2 + 6, -10, 70, -Math.PI / 2.6, { tam: 22, peso: 500, cor: p.tinta, espaco: 1 });
      const x0 = -w / 2 + 40;
      d.traco(`M${x0} 92 C ${x0 - 2} 110, ${x0 + 12} 118, ${x0 + 34} 118`, p.tinta, 2.5);
      d.ponta(x0 + 34, 118, 0, 8, p.tinta, 2.5);
      d.texto(v("c"), { fonte: F.sora, peso: 500, tam: 30, cor: p.tinta, x: x0 + 46, y: 118, ancora: "start" });
    },
  },
  {
    id: "txt-nos-detalhes", nome: "É nos detalhes", familia: "texto", nichos: ["saude", "beleza"],
    campos: [campo("a", "Manuscrito 1", "detalhes", 12), campo("b", "Forte", "beleza", 12), campo("c", "Manuscrito 2", "acontece", 12)],
    desenhar(d, v, p) {
      d.linhaMista([{ s: "É nos", o: { fonte: F.sora, peso: 500, tam: 48, cor: p.tinta } }, { s: v("a"), o: { fonte: F.delafield, peso: 400, tam: 96, cor: p.tinta, y: 4 } }], { y: -70, gap: 16, ancora: "start", x: -220 });
      d.linhaMista([{ s: "que a", o: { fonte: F.sora, peso: 500, tam: 48, cor: p.tinta } }, { s: v("b"), o: { fonte: F.sora, peso: 700, tam: 48, cor: p.tinta } }], { y: 0, gap: 14, ancora: "start", x: -220 });
      const w = d.texto(v("c"), { fonte: F.delafield, peso: 400, tam: 96, cor: p.tinta, x: 160, y: 74, ancora: "end" });
      d.coracao(172, 50, 11, p.destaque);
      void w;
    },
  },
  {
    id: "txt-minha-arte", nome: "Minha arte?", familia: "texto", nichos: ["saude", "beleza"],
    campos: [campo("a", "Manuscrito", "Minha arte?", 14), campo("b", "Embaixo", "Esculpir", 14), campo("c", "Embaixo, forte", "lábios perfeitos", 20)],
    desenhar(d, v, p) {
      d.texto(v("a"), { fonte: F.vibes, peso: 400, tam: 138, cor: p.tinta, y: -30 });
      const w = d.linhaMista([{ s: v("b"), o: { fonte: F.sora, peso: 500, tam: 32, cor: p.tinta } }, { s: v("c"), o: { fonte: F.sora, peso: 700, tam: 32, cor: p.tinta } }], { y: 62, gap: 9 });
      d.coracao(w / 2 + 22, 62, 10, p.destaque);
    },
  },
  {
    id: "txt-faixa", nome: "Faixa bom dia", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Texto", "bom dia, mundo!", 24)],
    desenhar(d, v, p) {
      const w = d.medir(v("a"), { tam: 30, peso: 700 }) + 70;
      d.retangulo(-w / 2, -26, w, 56, 4, { fundo: p.fundo });
      d.texto(v("a"), { tam: 30, peso: 700, cor: p.textoFundo, y: 2 });
      d.coracao(0, -46, 11, p.tinta);
    },
  },
  {
    id: "txt-oi-mes", nome: "Oi, mês", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Texto", `OI, ${mesAtual().toLocaleUpperCase("pt-BR")}`, 20, { alta: true })],
    desenhar(d, v, p) {
      const w = d.medir(v("a"), { tam: 28, peso: 700, espaco: 1 }) + 110;
      d.retangulo(-w / 2, -32, w, 64, 32, { fundo: p.fundo });
      d.coracao(-w / 2 + 42, 2, 12, p.destaque);
      d.texto(v("a"), { tam: 28, peso: 700, espaco: 1, cor: p.textoFundo, x: -w / 2 + 70, y: 2, ancora: "start" });
    },
  },
  {
    id: "txt-recortado", nome: "Letras recortadas", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Frase (até 3 palavras)", "fato sobre mim", 18)],
    desenhar(d, v, p) {
      // cada letra num pedaço de papel diferente (bilhete de revista), arte própria
      const fontes = [F.serif, F.bric, F.fraunces, F.sora];
      const fundos = [p.fundo, "#1E1B1A", p.destaque, "#FFFFFF"];
      const palavras = v("a").split(/\s+/).filter(Boolean).slice(0, 3);
      const tam = 70, lado = 78;
      palavras.forEach((pal, li) => {
        const letras = [...pal];
        const y = (li - (palavras.length - 1) / 2) * (lado + 14);
        const ultima = li === palavras.length - 1 && palavras.length > 1;
        letras.forEach((l, i) => {
          const x = (i - (letras.length - 1) / 2) * (lado - 6);
          const k = (li * 7 + i * 3) % 4;
          const fundo = fundos[k] ?? "#fff";
          const corL = fundo === "#1E1B1A" || fundo === p.destaque ? "#FFFFFF" : "#1E1B1A";
          d.ctx.save();
          d.ctx.translate(x, y);
          d.ctx.rotate((((i * 37 + li * 11) % 9) - 4) * 0.022);
          if (ultima) d.bola(0, 0, lado * 0.46, "#FFFFFF", 3, "#1E1B1A");
          else d.retangulo(-lado / 2 + 4, -lado / 2, lado - 8, lado, 4, { fundo });
          d.texto(l.toLocaleUpperCase("pt-BR"), { fonte: ultima ? F.sora : fontes[k], peso: ultima ? 700 : k === 1 ? 800 : k === 2 ? 800 : k === 3 ? 700 : 400, tam: ultima ? tam * 0.7 : tam, cor: ultima ? "#1E1B1A" : corL, y: 3 });
          d.ctx.restore();
        });
      });
    },
  },
  {
    id: "txt-best", nome: "Best moments", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Linha 1", "best", 10), campo("b", "Linha 2", "moments", 12)],
    desenhar(d, v, p) {
      const w = Math.max(d.medir(v("a"), { fonte: F.bric, peso: 800, tam: 96 }), d.medir(v("b"), { fonte: F.bric, peso: 800, tam: 96 }));
      d.ctx.save(); d.ctx.transform(1, 0, -0.12, 1, 0, 0);
      d.texto(v("a"), { fonte: F.bric, peso: 800, tam: 96, cor: p.tinta, x: -w / 2, y: -44, ancora: "start" });
      d.texto(v("b"), { fonte: F.bric, peso: 800, tam: 96, cor: p.tinta, x: -w / 2 + 20, y: 44, ancora: "start" });
      d.ctx.restore();
      d.brilho(w / 2 + 34, -66, 16, p.destaque);
    },
  },
  {
    id: "txt-criando", nome: "Criando conteúdo", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Em cima", "criando", 12, { alta: true }), campo("b", "Forte", "conteúdo", 12)],
    desenhar(d, v, p) {
      const w = d.texto(v("b"), { fonte: F.bric, peso: 800, tam: 96, cor: p.tinta, y: 30 });
      const wt = d.texto(v("a"), { fonte: F.sora, peso: 500, tam: 34, espaco: 6, cor: p.tinta, y: -40 });
      d.bola(-wt / 2 - 22, -40, 6, p.destaque);
      d.bola(wt / 2 + 22, -40, 6, p.destaque);
      d.bola(w / 2 + 18, 58, 9, p.destaque);
    },
  },
  {
    id: "txt-primeiro-cafe", nome: "Primeiro café", familia: "texto", nichos: ["geral", "rotina"],
    campos: [campo("a", "Linha 1", "primeiro", 12), campo("b", "Linha 2", "café do dia", 14)],
    desenhar(d, v, p) {
      const o = { fonte: F.nunito, peso: 800, tam: 82, cor: p.tinta, borda: 10, corBorda: p.destaque };
      const w = d.texto(v("a"), { ...o, y: -44 });
      d.texto(v("b"), { ...o, y: 40 });
      d.brilho(-w / 2 - 30, -84, 18, p.tinta);
      d.brilho(-w / 2 - 6, -54, 9, p.tinta);
      d.coracao(w / 2 + 40, -52, 14, p.destaque);
    },
  },
  {
    id: "txt-obsessoes", nome: "Minhas obsessões", familia: "texto", nichos: ["geral", "beleza"],
    campos: [campo("a", "Linha 1", "minhas", 12), campo("b", "Linha 2", "obsessões", 12), campo("c", "Linha 3", "recentes", 12)],
    desenhar(d, v, p) {
      const o = { fonte: F.nunito, peso: 800, tam: 62, cor: p.tinta };
      d.texto(v("a"), { ...o, y: -64 }); const w = d.texto(v("b"), { ...o, y: 0 }); d.texto(v("c"), { ...o, y: 64 });
      ([[-w / 2 - 40, -80, 16], [w / 2 + 36, -64, 13], [-w / 2 - 18, 50, 11], [w / 2 + 50, 34, 18], [w / 2 + 10, 108, 10], [-w / 2 + 30, -116, 9]] as const)
        .forEach(([x, y, s]) => d.brilho(x, y, s, p.destaque));
    },
  },
  {
    id: "txt-unboxing", nome: "Unboxing", familia: "texto", nichos: ["geral", "moda", "beleza"],
    campos: [campo("a", "Palavra", "unboxing", 12), campo("b", "Etiqueta", "dos recebidos", 18)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.bric, peso: 800, tam: 120, cor: p.tinta, y: -10 });
      d.bola(w / 2 + 16, 24, 10, p.destaque);
      const lb = d.medir(v("b"), { tam: 26, peso: 500 }) + 44;
      d.etiqueta(v("b"), { tam: 26, peso: 500, fundo: p.fundo, cor: p.textoFundo, px: 22, py: 6, x: w / 2 - lb / 2, y: 70 });
    },
  },
  {
    id: "txt-day-in-my-life", nome: "Day in my life", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Frase", "day in my life", 22)],
    desenhar(d, v, p) {
      const linhas = quebrarLinhas(v("a"), 6);
      const tam = 78, w = Math.max(...linhas.map((l) => d.medir(l, { fonte: F.bric, peso: 800, tam }))) + 90, h = linhas.length * tam * 0.98 + 90;
      d.ctx.save(); d.ctx.rotate(0.12);
      d.retangulo(-w / 2, -h / 2, w, h, 20, { contorno: p.destaque, wContorno: 8 });
      d.retangulo(-w / 2 + 18, -h / 2 + 18, w - 36, h - 36, 10, { contorno: p.destaque, wContorno: 2 });
      linhas.forEach((l, i) => d.texto(l, { fonte: F.bric, peso: 800, tam, cor: p.tinta, x: -w / 2 + 46, y: -((linhas.length - 1) * tam * 0.98) / 2 + i * tam * 0.98, ancora: "start" }));
      d.bola(-w / 2 + 6, -h / 2 + 6, 9, p.destaque); d.bola(w / 2 - 6, h / 2 - 6, 9, p.destaque);
      d.ctx.restore();
    },
  },
  {
    id: "txt-rec", nome: "Gravando", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Texto", "REC", 10, { alta: true })],
    desenhar(d, v, p) {
      const w = d.medir(v("a"), { tam: 40, peso: 700, espaco: 2 }) + 100;
      d.retangulo(-w / 2, -36, w, 72, 16, { fundo: p.fundo === "#FFFFFF" ? "#F7B6D2" : p.fundo });
      d.bola(-w / 2 + 38, 0, 11, "#E5242B");
      d.texto(v("a"), { tam: 40, peso: 700, espaco: 2, cor: p.textoFundo, x: -w / 2 + 62, y: 2, ancora: "start" });
    },
  },
  {
    id: "txt-amo-muito", nome: "Amo muito", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Linha 1", "amo", 10), campo("b", "Linha 2", "muito!", 12)],
    desenhar(d, v, p) {
      d.retangulo(-120, -120, 240, 240, 6, { fundo: p.fundo });
      d.coracao(0, -42, 30, p.destaque);
      d.texto(v("a"), { tam: 40, peso: 700, cor: p.textoFundo, y: 30 });
      d.texto(v("b"), { tam: 34, peso: 500, cor: p.textoFundo, y: 74 });
    },
  },
  {
    id: "txt-pov", nome: "Pov", familia: "texto", nichos: ["geral"],
    campos: [campo("a", "Frase", "você só faz", 28)],
    desenhar(d, v, p) {
      d.linhaMista([{ s: "Pov:", o: { tam: 50, peso: 700, cor: p.tinta } }, { s: v("a"), o: { tam: 50, peso: 500, cor: p.tinta } }], { gap: 14 });
    },
  },
  {
    id: "txt-voce-mais", nome: "Você + algo = amor", familia: "texto", nichos: ["saude", "beleza", "geral"],
    campos: [campo("a", "Depois do +", "BOTOX", 14, { alta: true })],
    desenhar(d, v, p) {
      const w = d.linhaMista([{ s: `VOCÊ + ${v("a")} =`, o: { tam: 52, peso: 700, cor: p.tinta } }], {});
      d.coracao(w / 2 + 40, 4, 22, p.destaque);
    },
  },
  {
    id: "txt-autocuidado", nome: "O autocuidado vence", familia: "texto", nichos: ["saude", "beleza"],
    campos: [campo("a", "Manuscrito", "O autocuidado", 16), campo("b", "Embaixo", "sempre vence.", 18)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { fonte: F.allura, peso: 400, tam: 112, cor: p.tinta, y: -14 });
      d.texto(v("b"), { fonte: F.sora, peso: 500, tam: 30, cor: p.tinta, x: w / 2 - 20, y: 60, ancora: "end" });
    },
  },
  {
    id: "txt-selo-giro", nome: "Selo que gira", familia: "texto", nichos: ["saude", "geral"],
    campos: [campo("a", "Texto do selo", "BOTOX DAY", 14, { alta: true })],
    desenhar(d, v, p) {
      const base = `${v("a")} • `;
      const r = 120, tam = 30;
      d.ctx.font = `700 ${tam}px ${F.sora}`;
      const vezes = Math.max(1, Math.floor((2 * Math.PI * r) / (d.medir(base, { tam, peso: 700, espaco: 3 }) + 3)));
      d.textoNoArco(base.repeat(vezes).trim(), 0, 0, r, -Math.PI / 2 + Math.PI, { tam, peso: 700, espaco: 3, cor: p.tinta });
      d.coracao(0, 2, 22, p.destaque);
    },
  },
  {
    id: "txt-data", nome: "Data especial", familia: "texto", nichos: ["geral", "saude"],
    campos: [campo("a", "Dia", "12", 3), campo("b", "Mês (manuscrito)", "junho.", 10), campo("c", "Legenda", "Feliz dia dos namorados.", 30, { opcional: true })],
    desenhar(d, v, p) {
      const w = d.linhaMista([
        { s: `${v("a")} de`, o: { tam: 82, peso: 500, cor: p.tinta } },
        { s: v("b"), o: { fonte: F.vibes, peso: 400, tam: 120, cor: p.tinta, y: 8 } },
      ], { gap: 18 });
      if (v("c")) {
        const lc = quebrarLinhas(v("c"), 16);
        lc.forEach((l, i) => d.texto(l, { tam: 22, peso: 500, cor: p.tinta, x: w / 2 - 34, y: 66 + i * 26, ancora: "end" }));
        d.coracao(w / 2 - 12, 66 + (lc.length - 1) * 26, 9, p.tinta, true);
      }
    },
  },
  {
    id: "txt-match", nome: "Meu match perfeito", familia: "texto", nichos: ["saude", "beleza"],
    campos: [campo("a", "Pergunta", "MEU MATCH PERFEITO?", 24, { alta: true }), campo("b", "Resposta", "Preenchimento labial em dia.", 32)],
    desenhar(d, v, p) {
      const w = d.texto(v("a"), { tam: 40, peso: 700, cor: p.tinta, y: -24, x: 0 });
      d.texto(v("b"), { tam: 32, peso: 500, cor: p.tinta, x: -w / 2, y: 26, ancora: "start" });
    },
  },
];

/* ───────────── MARCAÇÕES ───────────── */

const rotulo = (id: string, nome: string, lado: Lado, curva: Curva, l1: string, l2: string): Modelo => ({
  id, nome, familia: "marcacao", nichos: ["saude", "beleza", "moda", "imoveis", "fitness"],
  campos: [campo("a", "Linha 1", l1, 20, { alta: true }), campo("b", "Linha 2", l2, 20, { alta: true, opcional: true })],
  desenhar(d, v, p) { marcaRotulo(d, [v("a"), v("b")], { lado, curva, cor: p.tinta, ponta: p.destaque }); },
});

const marcacoes: Modelo[] = [
  rotulo("mar-ed-curva-baixo", "Rótulo com seta pra baixo", "dir", "baixo", "BIGODE", "CHINÊS"),
  rotulo("mar-ed-curva-cima", "Rótulo com seta pra cima", "esq", "cima", "OLHEIRA", ""),
  rotulo("mar-ed-reta", "Rótulo com seta reta", "dir", "reta", "LINHAS DE", "EXPRESSÃO"),
  rotulo("mar-ed-sobe", "Rótulo com seta subindo", "dir", "sobe", "RUGAS DA", "GLABELA"),
  rotulo("mar-ed-tripla", "Rótulo com três setas", "dir", "tripla", "PERDA DE", "SUSTENTAÇÃO"),
  {
    id: "mar-ed-leque", nome: "Leque de pontos", familia: "marcacao", nichos: ["saude"],
    campos: [campo("a", "Rótulo (opcional)", "", 22, { alta: true, opcional: true })],
    desenhar(d, v, p) {
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = -0.55 + (i / (n - 1)) * 1.25, L = 150 + (i % 2) * 18;
        const ex = Math.cos(a) * L, ey = Math.sin(a) * L;
        d.traco(`M0 0 L${ex} ${ey}`, p.tinta, 2.2);
        d.ponta(ex, ey, a, 10, p.tinta, 2.2);
      }
      d.bola(0, 0, 9, p.destaque, 3);
      if (v("a")) d.texto(v("a"), { tam: 22, peso: 700, espaco: 1.5, cor: p.tinta, x: -16, y: -26, ancora: "end" });
    },
  },
  {
    id: "mar-ed-circulo", nome: "Área circulada", familia: "marcacao", nichos: ["saude", "beleza", "imoveis"],
    campos: [campo("a", "Rótulo (opcional)", "ÁREA TRATADA", 20, { alta: true, opcional: true })],
    desenhar(d, v, p) {
      d.pontilhado("M0 -100 A100 100 0 1 1 -0.1 -100", p.tinta, 3.4);
      if (v("a")) d.textoNoArco(v("a"), 0, 0, 122, Math.PI / 2 - Math.PI, { tam: 22, peso: 700, espaco: 3, cor: p.tinta });
    },
  },
  {
    id: "mar-ed-medida", nome: "Medida na seta", familia: "marcacao", nichos: ["saude"],
    campos: [campo("a", "Medida", "1,0 ML", 10, { alta: true })],
    desenhar(d, v, p) {
      d.pontilhado("M-40 160 C -30 60, -20 -40, 10 -150", p.tinta, 4);
      d.ponta(10, -150, -1.33, 18, p.tinta, 4);
      d.ctx.save(); d.ctx.translate(40, 20); d.ctx.rotate(-1.42);
      d.texto(v("a"), { tam: 48, peso: 700, cor: p.tinta });
      d.ctx.restore();
    },
  },
  {
    id: "mar-ed-texto-curva", nome: "Texto na curva", familia: "marcacao", nichos: ["saude", "beleza", "geral"],
    campos: [campo("a", "Texto", "Esse contorno...", 22)],
    desenhar(d, v, p) {
      // seta e texto no mesmo círculo (centro 0,300), o texto um pouco por dentro
      const cx = 0, cy = 300, r = 330, a0 = -2.45, a1 = -0.72;
      const x0 = cx + Math.cos(a0) * r, y0 = cy + Math.sin(a0) * r, x1 = cx + Math.cos(a1) * r, y1 = cy + Math.sin(a1) * r;
      d.pontilhado(`M${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1}`, p.tinta, 4);
      d.ponta(x1, y1, a1 + Math.PI / 2, 18, p.tinta, 4);
      d.textoNoArco(v("a"), cx, cy, r - 40, (a0 + a1) / 2, { tam: 38, peso: 500, cor: p.tinta });
    },
  },
  {
    id: "mar-ed-perfil", nome: "Pontos do perfil", familia: "marcacao", nichos: ["saude"],
    campos: [
      campo("a", "Ponto 1", "DORSO NASAL", 22, { alta: true }), campo("b", "Ponto 2", "PONTA NASAL", 22, { alta: true }),
      campo("c", "Ponto 3", "ÂNGULO NASOLABIAL", 22, { alta: true }), campo("e", "Ponto 4", "ARCO DO CUPIDO", 22, { alta: true }),
      campo("f", "Ponto 5", "PROJEÇÃO LABIAL", 22, { alta: true, opcional: true }), campo("g", "Ponto 6", "PROJEÇÃO DO MENTO", 22, { alta: true, opcional: true }),
    ],
    desenhar(d, v, p) {
      const pts = ["a", "b", "c", "e", "f", "g"].map(v).filter(Boolean);
      d.traco("M-150 -250 L-40 -175", p.tinta, 2.4);
      d.traco(`M-40 -175 L-28 ${-175 + pts.length * 72}`, p.tinta, 2.4);
      d.bola(-150, -250, 5, p.tinta); d.bola(-40, -175, 5, p.tinta);
      pts.forEach((s, i) => {
        const y = -230 + i * 78, x = 30;
        // primeira palavra leve, o resto forte (como "DORSO **NASAL**")
        const [prim, ...resto] = s.split(" ");
        d.ctx.save(); d.ctx.translate(x, y); d.ctx.rotate(-0.3);
        if (resto.length) {
          d.texto(prim ?? "", { tam: 22, peso: 500, espaco: 2, cor: p.tinta, ancora: "start", y: -12 });
          d.texto(resto.join(" "), { tam: 22, peso: 700, espaco: 2, cor: p.tinta, ancora: "start", x: 0, y: 14 });
        } else d.texto(s, { tam: 22, peso: 700, espaco: 2, cor: p.tinta, ancora: "start" });
        d.ctx.restore();
      });
    },
  },
  {
    id: "mar-ed-tres-pontos", nome: "Curva de três pontos", familia: "marcacao", nichos: ["saude"],
    campos: [],
    desenhar(d, _v, p) {
      d.traco("M-130 -40 C -90 40, -10 70, 40 56 S 120 40, 140 46", p.tinta, 3);
      ([[-130, -40], [10, 64], [140, 46]] as const).forEach(([x, y]) => d.bola(x, y, 16, p.destaque, 4));
    },
  },
];

/* ───────────── QUADROS DE INFORMAÇÃO ───────────── */

const quadros: Modelo[] = [
  {
    id: "qd-escala", nome: "Escala de três tipos", familia: "quadro", nichos: ["saude", "beleza", "nutricao"],
    campos: [campo("t", "Título 1", "Nem toda", 16), campo("u", "Título 2 (itálico)", "olheira é igual.", 22),
      campo("a", "Tipo 1", "Pigmentar", 12), campo("b", "Tipo 2", "Vascular", 12), campo("c", "Tipo 3", "Estrutural", 12),
      campo("n", "Nota", "O tratamento depende do tipo.", 34, { opcional: true })],
    desenhar(d, v, p) {
      d.texto(v("t"), { fonte: F.serif, peso: 400, tam: 64, cor: p.tinta, y: -120 });
      d.texto(v("u"), { fonte: F.serif, peso: 400, italico: true, tam: 64, cor: p.tinta, y: -52 });
      d.traco("M-260 50 L260 50", p.tinta, 2, { alfa: 0.6 });
      (["a", "b", "c"] as const).forEach((k, i) => {
        const x = -240 + i * 240;
        d.texto(v(k), { tam: 22, peso: 500, cor: p.tinta, x, y: 18 });
        d.bola(x, 50, 8, i === 1 ? p.destaque : p.tinta);
      });
      if (v("n")) d.texto(v("n"), { tam: 22, peso: 700, cor: p.tinta, y: 104 });
    },
  },
  {
    id: "qd-medidor", nome: "Medidor", familia: "quadro", nichos: ["saude", "fitness", "nutricao", "geral"],
    campos: [campo("t", "Título", "Olheiras", 16), campo("n", "Número", "3", 4), campo("u", "Depois do número", "/tipos", 10),
      campo("s", "Pílula", "Avaliação individual", 24, { opcional: true }), campo("l", "Legenda", "Pigmentar · Vascular · Estrutural", 40, { opcional: true })],
    desenhar(d, v, p) {
      const c = d.ctx;
      c.save();
      const g = c.createLinearGradient(-150, 0, 150, 0); g.addColorStop(0, p.tinta); g.addColorStop(0.7, p.tinta); g.addColorStop(1, p.destaque);
      c.lineWidth = 7; c.lineCap = "round"; c.strokeStyle = g;
      c.beginPath(); c.arc(0, 30, 160, Math.PI * 0.98, Math.PI * 2.02); c.stroke();
      c.restore();
      d.texto(v("t"), { tam: 26, peso: 500, cor: p.tinta, y: -64 });
      d.linhaMista([{ s: v("n"), o: { tam: 130, peso: 700, cor: p.tinta } }, { s: v("u"), o: { tam: 44, peso: 500, cor: p.tinta, y: 20 } }], { y: 16, gap: 4 });
      if (v("s")) d.etiqueta(v("s"), { tam: 22, peso: 500, contorno: p.tinta, cor: p.tinta, px: 24, py: 6, y: 106 });
      if (v("l")) d.texto(v("l"), { tam: 22, peso: 500, cor: p.tinta, y: 160 });
    },
  },
  {
    id: "qd-calendario", nome: "Calendário com dia marcado", familia: "quadro", nichos: ["geral", "saude"],
    campos: [campo("m", "Mês", mesAtual(), 10), campo("d", "Dia marcado", String(new Date().getDate()), 2)],
    desenhar(d, v, p) {
      const iMes = Math.max(0, MESES.indexOf(v("m").toLowerCase().trim()));
      const ano = new Date().getFullYear();
      const prim = new Date(ano, iMes, 1).getDay(), dias = new Date(ano, iMes + 1, 0).getDate();
      const marcado = Number(v("d")) || 0;
      const linhas = Math.ceil((prim + dias) / 7);
      const cw = 64, ch = 50, W = cw * 7 + 40, H = ch * linhas + 110;
      d.retangulo(-W / 2, -H / 2, W, H, 22, { contorno: p.tinta, wContorno: 2.5 });
      d.texto((MESES[iMes] ?? "").toLocaleUpperCase("pt-BR"), { tam: 20, peso: 700, espaco: 6, cor: p.tinta, y: -H / 2 + 32 });
      ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].forEach((s, i) => d.texto(s, { tam: 16, peso: 700, cor: p.tinta, x: -W / 2 + 20 + cw / 2 + i * cw, y: -H / 2 + 70 }));
      for (let n = 1; n <= dias; n++) {
        const pos = prim + n - 1, col = pos % 7, lin = Math.floor(pos / 7);
        const x = -W / 2 + 20 + cw / 2 + col * cw, y = -H / 2 + 108 + lin * ch;
        if (n === marcado) { d.ctx.save(); d.ctx.beginPath(); d.ctx.ellipse(x, y, 30, 20, -0.15, 0, Math.PI * 2); d.ctx.lineWidth = 3; d.ctx.strokeStyle = p.destaque; d.ctx.stroke(); d.ctx.restore(); }
        d.texto(String(n).padStart(2, "0"), { tam: 20, peso: n === marcado ? 700 : 500, cor: p.tinta, x, y });
      }
    },
  },
  {
    id: "qd-meses", nome: "Manutenção ao longo do ano", familia: "quadro", nichos: ["saude", "beleza", "fitness"],
    campos: [campo("t", "Em cima", "Toxina botulínica · Manutenção", 34, { opcional: true }), campo("u", "Título", "Manutenção ao longo do ano", 30),
      campo("m", "Meses marcados", "jan, mai, set", 40)],
    desenhar(d, v, p) {
      const marc = new Set(v("m").toLowerCase().split(/[\s,;]+/).map((s) => s.slice(0, 3)).filter(Boolean));
      if (v("t")) d.texto(v("t"), { tam: 18, peso: 500, cor: p.tinta, x: -240, y: -118, ancora: "start", alfa: 0.85 });
      const tl = quebrarLinhas(v("u"), 16);
      tl.forEach((l, i) => d.texto(l, { tam: 38, peso: 700, cor: p.tinta, x: -240, y: -78 + i * 44, ancora: "start" }));
      const y0 = -78 + tl.length * 44 + 18;
      d.traco(`M-240 ${y0 - 10} L240 ${y0 - 10}`, p.tinta, 1.5, { alfa: 0.5 });
      SIGLAS.forEach((s, i) => {
        const col = i % 6, lin = Math.floor(i / 6);
        const x = -240 + col * 82, y = y0 + 8 + lin * 50;
        const on = marc.has(s.toLowerCase());
        d.retangulo(x, y, 70, 38, 4, on ? { fundo: p.destaque } : { contorno: p.tinta, wContorno: 1.5 });
        d.texto(s, { tam: 17, peso: 700, cor: on ? "#FFFFFF" : p.tinta, x: x + 35, y: y + 20 });
      });
    },
  },
  {
    id: "qd-agenda", nome: "Compromisso na agenda", familia: "quadro", nichos: ["saude", "geral"],
    campos: [campo("f", "Frase", "Não posso, tenho compromisso hoje:", 40), campo("e", "Compromisso", "Full face com a minha paciente", 34), campo("h", "Hora", "11:00", 8)],
    desenhar(d, v, p) {
      quebrarLinhas(v("f"), 22).forEach((l, i, a) => d.texto(l, { tam: 34, peso: 500, cor: p.tinta, y: -100 + (i - (a.length - 1)) * 40 }));
      d.retangulo(-250, -54, 500, 150, 22, { fundo: "#FFFFFF", sombra: true });
      d.texto("8 AM", { tam: 15, peso: 500, cor: "#8A8580", x: -226, y: -24, ancora: "start" });
      d.texto("9 AM", { tam: 15, peso: 500, cor: "#8A8580", x: -226, y: 70, ancora: "start" });
      d.retangulo(-170, -32, 6, 76, 3, { fundo: p.destaque === "#F4A9C8" ? "#B98AF2" : p.destaque });
      const el = quebrarLinhas(v("e"), 24);
      el.forEach((l, i) => d.texto(l, { fonte: F.serif, peso: 400, tam: 26, cor: "#1E1B1A", x: -150, y: -14 + i * 30, ancora: "start" }));
      d.texto(v("h"), { tam: 16, peso: 500, cor: "#6B6560", x: -150, y: -14 + el.length * 30 + 4, ancora: "start" });
    },
  },
  {
    id: "qd-balao", nome: "Balão de mensagem", familia: "quadro", nichos: ["geral", "saude"],
    campos: [campo("a", "Mensagem", "Amei o resultado, ficou natural demais!", 70)],
    desenhar(d, v, p) {
      const ls = quebrarLinhas(v("a"), 22);
      const w = Math.max(...ls.map((l) => d.medir(l, { tam: 28, peso: 500 }))) + 56, h = ls.length * 36 + 40;
      d.bola(-w / 2 - 34, h / 2 - 22, 22, p.destaque, 4);
      d.retangulo(-w / 2, -h / 2, w, h, 26, { fundo: "#FFFFFF", sombra: true });
      d.ctx.save(); d.ctx.fillStyle = "#FFFFFF"; d.ctx.fill(new Path2D(`M${-w / 2 + 6} ${h / 2 - 30} L${-w / 2 - 12} ${h / 2 + 2} L${-w / 2 + 30} ${h / 2 - 6}Z`)); d.ctx.restore();
      ls.forEach((l, i) => d.texto(l, { tam: 28, peso: 500, cor: "#1E1B1A", x: -w / 2 + 28, y: -h / 2 + 38 + i * 36, ancora: "start" }));
    },
  },
  {
    id: "qd-velha", nome: "Jogo da velha", familia: "quadro", nichos: ["geral"],
    campos: [],
    desenhar(d, _v, p) {
      const s = 90;
      d.traco(`M${-s / 2} ${-s * 1.5} L${-s / 2 + 4} ${s * 1.5} M${s / 2} ${-s * 1.5} L${s / 2 - 4} ${s * 1.5} M${-s * 1.5} ${-s / 2} L${s * 1.5} ${-s / 2 + 4} M${-s * 1.5} ${s / 2} L${s * 1.5} ${s / 2 - 4}`, p.tinta, 6);
      const x = (cx: number, cy: number) => d.traco(`M${cx - 22} ${cy - 22} L${cx + 22} ${cy + 22} M${cx + 22} ${cy - 22} L${cx - 22} ${cy + 22}`, p.tinta, 6);
      x(-s, -s); x(s, 0); x(0, s); x(-s, s);
      d.coracao(0, 0, 22, p.destaque); d.coracao(s, -s, 22, p.destaque); d.coracao(-s, 0, 22, p.destaque); d.coracao(s, s, 22, p.destaque);
    },
  },
  {
    id: "qd-antes-depois", nome: "Antes e depois", familia: "quadro", nichos: ["saude", "beleza", "fitness", "imoveis"],
    campos: [campo("a", "Esquerda", "ANTES", 12, { alta: true }), campo("b", "Direita", "DEPOIS", 12, { alta: true })],
    desenhar(d, v, p) {
      d.texto(v("a"), { tam: 30, peso: 700, espaco: 8, cor: p.tinta, x: -40, ancora: "end" });
      d.traco("M0 -34 L0 34", p.tinta, 2.5);
      d.texto(v("b"), { tam: 30, peso: 700, espaco: 8, cor: p.tinta, x: 40, ancora: "start" });
      d.bola(0, -44, 5, p.destaque); d.bola(0, 44, 5, p.destaque);
    },
  },
];

// As de temporada vêm primeiro: são as que a pessoa mais procura na época.
// HOF primeiro em cada aba: consultório é o público do Vetor e do estilo Saúde do Cria.
export const MODELOS: Modelo[] = [...MODELOS_MOOD, ...MODELOS_HOF.filter((m) => m.familia === "texto"), ...frases, ...MODELOS_HOF.filter((m) => m.familia === "marcacao"), ...marcacoes, ...MODELOS_HOF.filter((m) => m.familia === "quadro"), ...quadros];

export const FAMILIAS: { id: Modelo["familia"]; nome: string }[] = [
  { id: "texto", nome: "Frases" },
  { id: "marcacao", nome: "Marcações" },
  { id: "quadro", nome: "Quadros" },
];

export function acharModelo(id: string): Modelo | undefined {
  return MODELOS.find((m) => m.id === id);
}

export type { Ler, Paleta };
