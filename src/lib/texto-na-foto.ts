/* ═══════════════════════════════════════════════════════════════════════════
   CRIA MANCHETE, antes Foto com frase (Walter, 16/12/2026: "precisamos ter varias estruturas,
   layouts diferentes ... a pessoa pode colocar a frase tambem se quiser e
   escolher o layout, pode vir automatico só com a foto").

   Desenha à mão no canvas 2D, igual a arte-semana.ts: a mesma função faz a
   prévia (canvas reduzido no CSS) e o arquivo final. Não usa html2canvas,
   que já falhou no Cria com var(), blur, gradiente e flex.

   O catálogo saiu do levantamento de 16/12/2026: cerca de 145 capas
   diferentes do cache do "O que bombou" e das referências salvas. O que mais
   aparece é a "legenda do app" (texto pequeno branco, cara de digitado no
   Instagram), depois manchete grande, print de post de texto e frase
   editorial. Layout muito "desenhado" aparece pouco. Os ids daqui são os
   mesmos que o robô capas-em-alta grava em escritas_alta.layout.
   ═══════════════════════════════════════════════════════════════════════════ */

export type LayoutId =
  | "legenda" | "destaque" | "caixa" | "manchete" | "editorial"
  | "contorno" | "marca" | "post" | "faixa" | "lista"
  | "canto" | "respiro" | "polaroid" | "sotexto"
  | "gigante" | "adesivo" | "bloco"
  | "revista" | "manuscrita" | "vidro";

/* FAMÍLIAS (Walter, 16/12/2026: "ter varias estruturas, mais minimalistas,
   mais chamativas, etc"). Nativo = cara de digitado no app (o que mais
   aparece nas capas em alta). Minimalista = pouco texto e muito respiro.
   Chamativo = letra grande, cor chapada, pra parar o dedo. Elegante = serifa
   e letra de mão, cara de revista. */
export type Familia = "nativo" | "minimalista" | "chamativo" | "elegante";
export const FAMILIAS: { id: Familia; nome: string }[] = [
  { id: "nativo", nome: "Nativo" },
  { id: "minimalista", nome: "Minimalista" },
  { id: "chamativo", nome: "Chamativo" },
  { id: "elegante", nome: "Elegante" },
];

/* Walter, 29/12/2026 (Cria Manchete): entrou o quadrado 1:1, que faltava pra
   carrossel e pra quem posta no feed antigo. A ordem é a da troca na tela. */
export type Proporcao = "4:5" | "1:1" | "9:16";
export const FORMATOS: { id: Proporcao; nome: string; uso: string; classe: string }[] = [
  { id: "4:5", nome: "Feed", uso: "1080 x 1350", classe: "aspect-[4/5]" },
  { id: "1:1", nome: "Quadrado", uso: "1080 x 1080", classe: "aspect-square" },
  { id: "9:16", nome: "Story e Reels", uso: "1080 x 1920", classe: "aspect-[9/16]" },
];

export const LAYOUTS: { id: LayoutId; nome: string; dica: string; maxPalavras: number; familia: Familia }[] = [
  { id: "legenda", nome: "Legenda do app", dica: "Texto pequeno branco, cara de digitado no Instagram", maxPalavras: 40, familia: "nativo" },
  { id: "destaque", nome: "Palavra em destaque", dica: "Legenda com uma palavra na sua cor. Marque com *asteriscos*", maxPalavras: 30, familia: "nativo" },
  { id: "caixa", nome: "Caixa branca", dica: "Cada linha numa caixa branca. Clássico do POV", maxPalavras: 30, familia: "nativo" },
  { id: "lista", nome: "Lista", dica: "Uma linha por item, cada uma numa caixa", maxPalavras: 40, familia: "nativo" },
  { id: "post", nome: "Print de post", dica: "A frase como post de texto, com seu nome e @", maxPalavras: 45, familia: "nativo" },
  { id: "canto", nome: "Canto discreto", dica: "Frase pequena no canto de baixo, sem caixa nem sombra pesada", maxPalavras: 18, familia: "minimalista" },
  { id: "respiro", nome: "Faixa de respiro", dica: "Foto em cima, faixa lisa embaixo com a frase", maxPalavras: 20, familia: "minimalista" },
  { id: "polaroid", nome: "Polaroid", dica: "Foto com moldura e a frase escrita embaixo", maxPalavras: 12, familia: "minimalista" },
  { id: "sotexto", nome: "Só texto", dica: "Fundo liso e a frase grande, sem foto", maxPalavras: 25, familia: "minimalista" },
  { id: "manchete", nome: "Manchete", dica: "Letra grande e estreita embaixo, com sombra", maxPalavras: 10, familia: "chamativo" },
  { id: "contorno", nome: "Contorno no meio", dica: "Frase grande com contorno, foto escurecida", maxPalavras: 14, familia: "chamativo" },
  { id: "marca", nome: "Marca-texto", dica: "Cada linha num marca-texto da sua cor", maxPalavras: 12, familia: "chamativo" },
  { id: "faixa", nome: "Faixa", dica: "Faixa colorida atravessada com a frase", maxPalavras: 7, familia: "chamativo" },
  { id: "gigante", nome: "Palavra gigante", dica: "Uma palavra ocupa a largura toda, o resto pequeno", maxPalavras: 14, familia: "chamativo" },
  { id: "adesivo", nome: "Adesivo", dica: "A frase em adesivos tortos da sua cor", maxPalavras: 9, familia: "chamativo" },
  { id: "bloco", nome: "Bloco de cor", dica: "Metade de baixo em cor chapada com a frase enorme", maxPalavras: 12, familia: "chamativo" },
  { id: "editorial", nome: "Editorial", dica: "Frase elegante embaixo, uma palavra em letra de mão", maxPalavras: 16, familia: "elegante" },
  { id: "revista", nome: "Capa de revista", dica: "Título com serifa no topo, como capa de revista", maxPalavras: 12, familia: "elegante" },
  { id: "manuscrita", nome: "Manuscrita", dica: "A frase em letra de mão no meio da foto", maxPalavras: 10, familia: "elegante" },
  { id: "vidro", nome: "Vidro", dica: "Painel transparente fosco, a foto aparece desfocada por trás", maxPalavras: 30, familia: "minimalista" },
];

export const LARGURA = 1080;
export const alturaDe = (p: Proporcao) => (p === "9:16" ? 1920 : p === "1:1" ? 1080 : 1350);

/** MARGEM SEGURA, em fração da altura e da largura. No 9:16 o Instagram cobre
 *  o topo (nome da conta) e a base (legenda e botões); no feed sobra só uma
 *  borda pra o texto não encostar. É a guia da prévia e o alvo dos botões
 *  Topo, Meio e Base. */
export function margemSegura(p: Proporcao): { topo: number; base: number; lado: number } {
  if (p === "9:16") return { topo: 0.14, base: 0.2, lado: 0.06 };
  return { topo: 0.06, base: 0.06, lado: 0.06 };
}

/** Onde o texto ficou no desenho, em pixels do canvas (já com o arraste). */
export type CaixaTexto = { topo: number; base: number };
export type Ancora = "topo" | "meio" | "base";

/** Novo deslocamento vertical pra o bloco de texto ir pro topo, meio ou base
 *  da área segura. `caixa` é o que desenhar() devolveu com `posAtual` aplicado. */
export function posPreset(caixa: CaixaTexto, p: Proporcao, alvo: Ancora, posAtual: { x: number; y: number }): { x: number; y: number } {
  const H = alturaDe(p), m = margemSegura(p);
  const de = alvo === "topo" ? caixa.topo : alvo === "base" ? caixa.base : (caixa.topo + caixa.base) / 2;
  const para = alvo === "topo" ? m.topo * H : alvo === "base" ? H * (1 - m.base) : H / 2;
  return limitarPos({ x: posAtual.x, y: posAtual.y + (para - de) / H });
}

/** Em qual âncora o texto está agora (pra acender o botão certo). Tolerância
 *  de 2% da altura; fora disso nenhuma acende (posição livre, arrastada). */
export function ancoraDe(caixa: CaixaTexto, p: Proporcao): Ancora | null {
  const H = alturaDe(p), m = margemSegura(p), perto = (a: number, b: number) => Math.abs(a - b) <= H * 0.02;
  if (perto(caixa.topo, m.topo * H)) return "topo";
  if (perto(caixa.base, H * (1 - m.base))) return "base";
  if (perto((caixa.topo + caixa.base) / 2, H / 2)) return "meio";
  return null;
}

/** Layouts em que a letra vai direto em cima da foto, sem caixa, faixa nem
 *  degradê próprio: são os que somem em foto clara. */
export const TEXTO_SOLTO = new Set<LayoutId>(["legenda", "destaque", "canto", "gigante", "revista"]);

/** CONTRASTE AUTOMÁTICO (Walter, 29/12/2026: texto tem que dar pra ler sem a
 *  pessoa pensar nisso). Quanto escurecer a foto (0 a 0.5) pra letra de
 *  luminância `luzTexto` ficar com contraste de pelo menos 3:1 em cima de um
 *  fundo de luminância `luzFundo`. Letra escura não ganha nada escurecendo. */
export function escurecerPraLer(luzFundo: number, luzTexto = 1): number {
  if (luzTexto < 0.5) return 0;
  const maxFundo = (luzTexto + 0.05) / 3 - 0.05;
  if (luzFundo <= maxFundo) return 0;
  // A camada preta com alfa `a` multiplica a cor por (1 - a); a luminância cai
  // com isso elevado a 2,2 (gama do sRGB). Arredonda pra cima de 5 em 5%.
  return Math.min(0.5, Math.ceil((1 - (maxFundo / luzFundo) ** (1 / 2.2)) * 20 - 1e-9) / 20);
}

/** Média da luminância das faixas que o texto cobre. `faixas` vem de
 *  luzDoFundo() (de cima pra baixo). Sem medida, assume foto média. */
export function luzSobTexto(faixas: number[], caixa: CaixaTexto | null, p: Proporcao): number {
  if (!faixas.length) return 0.5;
  if (!caixa) return faixas.reduce((a, b) => a + b, 0) / faixas.length;
  const H = alturaDe(p), n = faixas.length;
  const i0 = Math.max(0, Math.min(n - 1, Math.floor((caixa.topo / H) * n)));
  const i1 = Math.max(i0, Math.min(n - 1, Math.floor((caixa.base / H) * n)));
  const parte = faixas.slice(i0, i1 + 1);
  return parte.reduce((a, b) => a + b, 0) / parte.length;
}

/** Tamanho que a foto fica depois de reduzida (lado maior até `max`). Foto de
 *  câmera tem 12 MP ou mais: inteira, o canvas do iPhone estoura a memória. */
export function tamanhoReduzido(w: number, h: number, max = 2160): { w: number; h: number } {
  const maior = Math.max(w, h);
  if (!maior || maior <= max) return { w, h };
  const k = max / maior;
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/** Guia de tamanho da manchete: curta para o dedo, longa vira texto. */
export function avaliarFrase(t: string, maxPalavras: number): { palavras: number; nivel: "vazia" | "boa" | "longa" | "demais" } {
  const palavras = contarPalavras(t);
  if (!palavras) return { palavras, nivel: "vazia" };
  if (palavras > maxPalavras) return { palavras, nivel: "demais" };
  return { palavras, nivel: palavras <= 10 ? "boa" : "longa" };
}

/** Põe ou tira os *asteriscos* da palavra de número `indice` (contando as
 *  palavras na ordem). Só uma palavra fica marcada: tocar em outra troca. */
export function alternarDestaque(t: string, indice: number): string {
  const jaMarcada = separarPalavras(t).find((w) => w.indice === indice)?.destaque;
  const limpo = t.replace(/\*/g, "");
  if (jaMarcada) return limpo;
  let i = -1;
  return limpo.replace(/\S+/g, (w) => {
    i += 1;
    if (i !== indice) return w;
    // A pontuação colada fica fora do destaque: "*difícil*," e não "*difícil,*".
    const m = w.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
    return m && m[2] ? `${m[1]}*${m[2]}*${m[3]}` : `*${w}*`;
  });
}

/** Palavras da frase com o número de cada uma e se está em destaque. */
export function separarPalavras(t: string): { texto: string; indice: number; destaque: boolean }[] {
  const saida: { texto: string; indice: number; destaque: boolean }[] = [];
  let dentro = false, i = 0;
  for (const bruto of t.split(/\s+/).filter(Boolean)) {
    const abre = (bruto.match(/\*/g) ?? []).length;
    const texto = bruto.replace(/\*/g, "");
    if (!texto) { if (abre % 2) dentro = !dentro; continue; }
    const comeca = /^[^\p{L}\p{N}*]*\*/u.test(bruto);
    const destaque = dentro || comeca;
    if (abre % 2) dentro = !dentro;
    saida.push({ texto, indice: i, destaque });
    i += 1;
  }
  return saida;
}

/* ─── partes puras (testadas em texto-na-foto.test.ts) ─────────────────── */

export const contarPalavras = (t: string) => t.replace(/\*/g, "").trim().split(/\s+/).filter(Boolean).length;

/** Itens de lista: uma linha por item, tirando "1." / "1)" / "-" do começo. */
export function itensDaLista(t: string): string[] {
  return t.split("\n").map((l) => l.replace(/^\s*(\d+[.)]|[-•])\s*/, "").trim()).filter(Boolean);
}

/** Parece lista: 3 linhas ou mais, ou 2+ linhas já numeradas. */
export function pareceLista(t: string): boolean {
  const linhas = t.split("\n").map((l) => l.trim()).filter(Boolean);
  const numeradas = linhas.filter((l) => /^(\d+[.)]|[-•])\s/.test(l)).length;
  return numeradas >= 2 || linhas.length >= 3;
}

/** Ordem automática: regra do texto primeiro, depois o que está mais em alta.
 *  `ranking` vem de escritas_alta (layout mais visto primeiro). */
export function ordemAutomatica(frase: string, temFoto: boolean, ranking: string[] = [], familia?: Familia | null): LayoutId[] {
  const t = frase.trim();
  const n = contarPalavras(t);
  const daFamilia = (id: LayoutId) => !familia || LAYOUTS.find((l) => l.id === id)?.familia === familia;
  // Sem foto, layout que depende da foto vira só um fundo liso: fica pro fim.
  const pedeFoto = new Set<LayoutId>(["polaroid", "respiro", "manuscrita", "canto", "vidro"]);
  const cabe = (id: LayoutId) => daFamilia(id) && (temFoto || !pedeFoto.has(id)) && n <= (LAYOUTS.find((l) => l.id === id)?.maxPalavras ?? 99);
  const primeiro: LayoutId[] = [];
  if (pareceLista(t)) primeiro.push("lista");
  if (/^pov\b/i.test(t)) primeiro.push("caixa");
  if (!temFoto) primeiro.push("post", "sotexto", "marca", "bloco");
  if (/\*[^*]+\*/.test(t)) primeiro.push("destaque");
  // Sem ranking ainda (robô não rodou): a ordem do levantamento de 16/12.
  const base: LayoutId[] = ["legenda", "manchete", "post", "editorial", "caixa", "destaque", "canto", "gigante", "respiro",
    "vidro", "contorno", "revista", "marca", "bloco", "adesivo", "polaroid", "manuscrita", "sotexto", "faixa", "lista"];
  const validos = new Set(LAYOUTS.map((l) => l.id as string));
  const doRanking = ranking.filter((r) => validos.has(r)) as LayoutId[];
  const ordem: LayoutId[] = [];
  for (const id of [...primeiro, ...doRanking, ...base]) {
    if (!ordem.includes(id) && cabe(id)) ordem.push(id);
  }
  if (ordem.length) return ordem;
  // Nada coube (frase longa demais pra família): devolve a família inteira.
  const todos = LAYOUTS.filter((l) => daFamilia(l.id)).map((l) => l.id);
  return todos.length ? todos : ["legenda"];
}

export type Pedaco = { texto: string; destaque: boolean };

/** "o *difícil* é decidir" → pedaços com a palavra marcada. Sem asterisco,
 *  `autoDestaque` marca a palavra mais longa (pro layout de destaque não sair
 *  sem destaque). */
export function separarDestaque(t: string, autoDestaque = false): Pedaco[] {
  if (/\*[^*]+\*/.test(t)) {
    return t.split(/(\*[^*]+\*)/).filter(Boolean).map((p) =>
      p.startsWith("*") && p.endsWith("*") ? { texto: p.slice(1, -1), destaque: true } : { texto: p, destaque: false });
  }
  const limpo = t.replace(/\*/g, "");
  if (!autoDestaque) return [{ texto: limpo, destaque: false }];
  const palavras = limpo.split(/(\s+)/);
  let maior = -1;
  palavras.forEach((p, i) => { if (/\S/.test(p) && (maior < 0 || p.replace(/[^\p{L}]/gu, "").length > palavras[maior].replace(/[^\p{L}]/gu, "").length)) maior = i; });
  return palavras.map((p, i) => ({ texto: p, destaque: i === maior })).filter((p) => p.texto.length > 0);
}

type Palavra = { texto: string; destaque: boolean; colado?: boolean };

const juntar = (l: Palavra[]) => l.map((p, i) => (i > 0 && !p.colado ? " " : "") + p.texto).join("");

/** Quebra em linhas que cabem em `maxW`. `medir` é injetado (canvas na tela,
 *  número fixo no teste). Quebra de linha digitada pela pessoa é respeitada. */
export function quebrarLinhas(pedacos: Pedaco[], maxW: number, medir: (s: string) => number): Palavra[][] {
  const linhas: Palavra[][] = [[]];
  const larguraDa = (l: Palavra[]) => medir(juntar(l));
  let fimSemEspaco = false;
  for (const ped of pedacos) {
    const partes = ped.texto.split("\n");
    partes.forEach((parte, ip) => {
      if (ip > 0) { linhas.push([]); fimSemEspaco = false; }
      const palavras = parte.split(/\s+/).filter(Boolean);
      palavras.forEach((w, iw) => {
        const atual = linhas[linhas.length - 1];
        // "*sorte*." : o ponto vem colado na palavra destacada, sem espaço.
        const colado = iw === 0 && ip === 0 && fimSemEspaco && !/^\s/.test(parte) && atual.length > 0;
        const nova = { texto: w, destaque: ped.destaque, colado };
        if (atual.length && !colado && larguraDa([...atual, nova]) > maxW) linhas.push([{ ...nova, colado: false }]);
        else atual.push(nova);
      });
      fimSemEspaco = parte.length > 0 && !/\s$/.test(parte);
    });
  }
  return linhas.filter((l) => l.length > 0);
}

/* ─── desenho ──────────────────────────────────────────────────────────── */

export type Entrada = {
  layout: LayoutId;
  proporcao: Proporcao;
  frase: string;
  foto: HTMLImageElement | null;
  /** Cor de destaque (da marca). */
  cor: string;
  /** Pro print de post. */
  nome?: string;
  arroba?: string;
  /** Cor do texto por cima da foto (padrão branco). Nos layouts de caixa
   *  (caixa, lista, print de post) é a cor da caixa, e a letra se ajusta. */
  corTexto?: string;
  /** TRANSPARÊNCIA (Walter, 16/12/2026: "por efeito transparente e tal").
   *  0 = caixa, faixa e bloco sólidos; até 0.8 = quase só o contorno da cor.
   *  No layout Vidro é o quanto o painel deixa a foto aparecer. */
  transparencia?: number;
  /** 0 a 0.7: quanto escurecer a foto. */
  escurecer?: number;
  /** POSIÇÃO (Walter, 16/12/2026: "ajustar onde é para aparecer o texto e
   *  pela propria foto"). Deslocamento do texto em fração da largura/altura,
   *  a partir do lugar padrão do layout. */
  posTexto?: { x: number; y: number };
  /** Enquadramento da foto: zoom (1 a 3) e x/y de -1 a 1 (quanto da sobra
   *  da foto aparece de cada lado; 0 = centro). */
  enquadre?: { zoom: number; x: number; y: number };
  /** TAMANHO DA LETRA (Walter, 29/12/2026): multiplica o tamanho que o layout
   *  escolheria. 1 = padrão; de 0.7 a 1.4. */
  escala?: number;
  /** FAIXA DE LEITURA (Walter, 29/12/2026): sombra suave só atrás do texto,
   *  em vez de escurecer a foto inteira. topo e base em pixels do canvas (a
   *  caixa que desenhar() devolveu); forca de 0 a 0.5. Só vale com foto. */
  leitura?: { topo: number; base: number; forca: number };
};

/** Layouts em que o texto mora numa faixa ou moldura fixa: o texto não se
 *  move sozinho (ficaria fora da faixa). A foto continua ajustável. */
export const TEXTO_FIXO = new Set<LayoutId>(["respiro", "bloco", "polaroid"]);

export const limitarPos = (p: { x: number; y: number }) => ({
  x: Math.max(-0.45, Math.min(0.45, p.x)),
  y: Math.max(-0.8, Math.min(0.8, p.y)),
});

// Deslocamento do desenho em andamento. desenhar() é síncrono, então guardar
// aqui é seguro e evita passar dx/dy por todas as funções de fundo.
let deslocamento = { dx: 0, dy: 0 };
let enquadreAtual: Entrada["enquadre"];
let escalaAtual = 1;
// Só o quadrado limita o texto pela altura: é o formato mais baixo e os
// layouts foram medidos no 4:5 e no 9:16 (que continuam iguais).
let alturaLimite = Infinity;

/** Desenha a foto cobrindo o retângulo, respeitando zoom e enquadramento. */
function cobrir(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const q = enquadreAtual ?? { zoom: 1, x: 0, y: 0 };
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight) * Math.max(1, Math.min(3, q.zoom || 1));
  const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
  const sobraX = iw - w, sobraY = ih - h;
  ctx.drawImage(img, x - sobraX / 2 - (q.x || 0) * sobraX / 2, y - sobraY / 2 - (q.y || 0) * sobraY / 2, iw, ih);
}

const FONTES = {
  app: "Roboto, Arial, sans-serif",
  estreita: "Anton, 'Roboto Condensed', Impact, sans-serif",
  serifa: "'Playfair Display', Georgia, serif",
  mao: "'Grand Hotel', cursive",
};

/** Garante as fontes antes de desenhar (canvas não espera a fonte sozinho). */
export async function prepararFontes() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    document.fonts.load(`500 48px Roboto`), document.fonts.load(`700 48px Roboto`), document.fonts.load(`900 48px Roboto`),
    document.fonts.load(`400 48px Anton`), document.fonts.load(`600 48px "Playfair Display"`),
    document.fonts.load(`400 48px "Grand Hotel"`),
  ].map((p) => p.catch(() => null)));
}

export function luz(hex: string) {
  const c = hex.replace("#", "");
  if (c.length !== 6) return 1;
  const v = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
const textoSobre = (hex: string) => (luz(hex) > 0.5 ? "#0A0A0A" : "#FFFFFF");

function fundo(ctx: CanvasRenderingContext2D, W: number, H: number, e: Entrada) {
  // A foto não anda junto com o texto: desfaz o deslocamento só aqui.
  ctx.save(); ctx.translate(-deslocamento.dx, -deslocamento.dy);
  if (e.foto && e.foto.naturalWidth) cobrir(ctx, e.foto, 0, 0, W, H);
  else { ctx.fillStyle = e.cor; ctx.fillRect(0, 0, W, H); }
  const esc = e.escurecer ?? 0;
  if (esc > 0) { ctx.fillStyle = `rgba(10,10,10,${esc})`; ctx.fillRect(0, 0, W, H); }
  const l = e.leitura;
  if (l && l.forca > 0 && e.foto && l.base > l.topo) {
    // Degradê que nasce transparente, fica cheio na altura do texto e some de
    // novo. Encostado na borda da imagem, não precisa nascer: já começa cheio.
    const folga = (l.base - l.topo) * 0.5 + 80;
    const y0 = Math.max(0, l.topo - folga), y1 = Math.min(H, l.base + folga);
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    const cheio = `rgba(10,10,10,${Math.min(0.5, l.forca)})`, nada = "rgba(10,10,10,0)";
    const em = (y: number) => Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
    g.addColorStop(0, y0 <= 0 ? cheio : nada);
    g.addColorStop(em(l.topo), cheio); g.addColorStop(em(l.base), cheio);
    g.addColorStop(1, y1 >= H ? cheio : nada);
    ctx.fillStyle = g; ctx.fillRect(0, y0, W, y1 - y0);
  }
  ctx.restore();
}

function degradeEmbaixo(ctx: CanvasRenderingContext2D, W: number, H: number, ate = 0.55, forca = 0.75) {
  // Faixa que escurece até a borda e clareia de novo abaixo dela. Parado, só a
  // metade de cima aparece (igual antes). Com o texto arrastado pra cima, a faixa
  // sobe junto e a parte de baixo da foto volta ao normal, em vez de ficar toda escura.
  const g = ctx.createLinearGradient(0, H * (1 - ate), 0, H * (1 + ate * 0.6));
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.62, `rgba(0,0,0,${forca})`); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, H * (1 - ate), W, H * ate * 1.6);
}

/** Acha o maior tamanho (de `max` pra baixo) em que o texto cabe em `maxLinhas`. */
function ajustar(ctx: CanvasRenderingContext2D, pedacos: Pedaco[], fonte: (px: number) => string, maxW: number, max: number, min: number, maxLinhas: number) {
  max = Math.round(max * escalaAtual); min = Math.round(min * Math.min(1, escalaAtual));
  let px = max;
  for (; px > min; px -= 4) {
    ctx.font = fonte(px);
    const l = quebrarLinhas(pedacos, maxW, (s) => ctx.measureText(s).width);
    if (l.length <= maxLinhas && l.length * px * 1.25 <= alturaLimite) return { px, linhas: l };
  }
  ctx.font = fonte(min);
  return { px: min, linhas: quebrarLinhas(pedacos, maxW, (s) => ctx.measureText(s).width) };
}


/** Escreve uma linha palavra por palavra (pra pintar a palavra em destaque). */
function linhaColorida(ctx: CanvasRenderingContext2D, l: Palavra[], x: number, y: number, alinhar: "left" | "center", cor: string, corDestaque: string, contorno?: number) {
  const espaco = ctx.measureText(" ").width;
  const total = ctx.measureText(juntar(l)).width;
  let cx = alinhar === "center" ? x - total / 2 : x;
  ctx.textAlign = "left";
  for (const [i, p] of l.entries()) {
    if (i > 0 && p.colado) cx -= espaco;
    if (contorno) { ctx.lineWidth = contorno; ctx.strokeStyle = "#0A0A0A"; ctx.lineJoin = "round"; ctx.strokeText(p.texto, cx, y); }
    ctx.fillStyle = p.destaque ? corDestaque : cor;
    ctx.fillText(p.texto, cx, y);
    cx += ctx.measureText(p.texto).width + espaco;
  }
}

function retRedondo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function desenhar(ctx: CanvasRenderingContext2D, e: Entrada): CaixaTexto | null {
  const W = LARGURA, H = alturaDe(e.proporcao);
  /* Anota onde cada pedaço de texto caiu, pra tela saber a caixa do texto
     (botões Topo, Meio e Base e o contraste automático) sem cada um dos 20
     layouts ter que devolver a própria conta. Walter, 29/12/2026. */
  let topoTx = Infinity, baseTx = -Infinity;
  const anotar = (y: number) => {
    const px = Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? 0);
    const m = ctx.getTransform?.();
    const k = m ? Math.hypot(m.b, m.d) || 1 : 1;
    const yy = m ? m.f + m.d * y : y;
    topoTx = Math.min(topoTx, yy - px * 0.8 * k); baseTx = Math.max(baseTx, yy + px * 0.22 * k);
  };
  const escreve = ctx.fillText, contorna = ctx.strokeText;
  ctx.fillText = function (t: string, x: number, y: number, mw?: number) { anotar(y); return mw === undefined ? escreve.call(ctx, t, x, y) : escreve.call(ctx, t, x, y, mw); };
  ctx.strokeText = function (t: string, x: number, y: number, mw?: number) { anotar(y); return mw === undefined ? contorna.call(ctx, t, x, y) : contorna.call(ctx, t, x, y, mw); };
  const base0 = ctx.getTransform?.();
  escalaAtual = Math.max(0.7, Math.min(1.4, e.escala ?? 1));
  alturaLimite = e.proporcao === "1:1" ? H * 0.66 : Infinity;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  const frase = e.frase.trim() || "Escreva sua frase";
  const cor = e.cor || "#FFCF03";
  // Walter, 16/12/2026: "poder trocar as cores tambem é pertinente".
  const tx = e.corTexto || "#FFFFFF";
  const caixaCor = e.corTexto || "#FFFFFF";
  const caixaTx = textoSobre(caixaCor);
  // Opacidade das formas de cor (caixa, faixa, bloco, marca-texto, adesivo, print).
  const opaco = 1 - Math.min(0.8, Math.max(0, e.transparencia ?? 0));
  const comAlfa = (pintar: () => void) => { const a = ctx.globalAlpha; ctx.globalAlpha = a * opaco; pintar(); ctx.globalAlpha = a; };
  // Área segura do 9:16: o Instagram cobre o topo (nome) e a base (legenda/botões).
  const topo = e.proporcao === "9:16" ? H * 0.16 : H * 0.1;
  const pos = TEXTO_FIXO.has(e.layout) ? { x: 0, y: 0 } : limitarPos(e.posTexto ?? { x: 0, y: 0 });
  deslocamento = { dx: pos.x * W, dy: pos.y * H };
  enquadreAtual = e.enquadre;
  ctx.translate(deslocamento.dx, deslocamento.dy);

  switch (e.layout) {
    case "legenda":
    case "destaque": {
      fundo(ctx, W, H, e);
      const dest = e.layout === "destaque";
      const ped = separarDestaque(frase, dest);
      const peso = dest ? 800 : 500;
      const { px, linhas } = ajustar(ctx, ped, (p) => `${peso} ${p}px ${FONTES.app}`, W * 0.8, dest ? 64 : 50, 30, 7);
      ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = px * 0.35; ctx.shadowOffsetY = 2;
      const lh = px * 1.25;
      linhas.forEach((l, i) => linhaColorida(ctx, l, W / 2, topo + px + i * lh, "center", tx, cor, dest ? px * 0.12 : 0));
      break;
    }
    case "caixa": {
      fundo(ctx, W, H, e);
      const ped = separarDestaque(frase);
      const { px, linhas } = ajustar(ctx, ped, (p) => `600 ${p}px ${FONTES.app}`, W * 0.76, 48, 30, 7);
      const lh = px * 1.5, pad = px * 0.4;
      linhas.forEach((l, i) => {
        const w = ctx.measureText(juntar(l)).width;
        const y = topo + i * (lh - 2);
        ctx.fillStyle = caixaCor;
        retRedondo(ctx, W / 2 - w / 2 - pad, y, w + pad * 2, lh, px * 0.22); comAlfa(() => ctx.fill());
        ctx.fillStyle = caixaTx; ctx.textAlign = "center";
        ctx.fillText(juntar(l), W / 2, y + lh * 0.7);
      });
      break;
    }
    case "manchete": {
      fundo(ctx, W, H, e);
      degradeEmbaixo(ctx, W, H, 0.6, 0.85);
      const ped = separarDestaque(frase.toUpperCase());
      const { px, linhas } = ajustar(ctx, ped, (p) => `400 ${p}px ${FONTES.estreita}`, W * 0.86, 170, 64, 4);
      const lh = px * 1.02;
      const base = H - (e.proporcao === "9:16" ? H * 0.2 : H * 0.08);
      linhas.forEach((l, i) => linhaColorida(ctx, l, W * 0.07, base - (linhas.length - 1 - i) * lh, "left", tx, cor));
      break;
    }
    case "editorial": {
      fundo(ctx, W, H, e);
      degradeEmbaixo(ctx, W, H, 0.55, 0.7);
      const ped = separarDestaque(frase, true);
      const { px, linhas } = ajustar(ctx, ped, (p) => `600 ${p}px ${FONTES.serifa}`, W * 0.8, 92, 44, 5);
      const lh = px * 1.15;
      const base = H - (e.proporcao === "9:16" ? H * 0.2 : H * 0.09);
      ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 12;
      linhas.forEach((l, i) => {
        const y = base - (linhas.length - 1 - i) * lh;
        const espaco = ctx.measureText(" ").width;
        let x = W * 0.1;
        for (const [i, p] of l.entries()) {
          if (i > 0 && p.colado) x -= espaco;
          ctx.font = p.destaque ? `400 ${px * 1.25}px ${FONTES.mao}` : `600 ${px}px ${FONTES.serifa}`;
          ctx.fillStyle = p.destaque ? cor : tx; ctx.textAlign = "left";
          ctx.fillText(p.texto, x, y);
          x += ctx.measureText(p.texto).width + espaco;
        }
      });
      break;
    }
    case "contorno": {
      fundo(ctx, W, H, { ...e, escurecer: Math.max(e.escurecer ?? 0, 0.3) });
      const ped = separarDestaque(frase.toUpperCase());
      const { px, linhas } = ajustar(ctx, ped, (p) => `900 ${p}px ${FONTES.app}`, W * 0.86, 104, 48, 6);
      const lh = px * 1.08;
      const y0 = H / 2 - ((linhas.length - 1) * lh) / 2 + px * 0.35;
      linhas.forEach((l, i) => linhaColorida(ctx, l, W / 2, y0 + i * lh, "center", tx, cor, px * 0.14));
      break;
    }
    case "marca": {
      fundo(ctx, W, H, e);
      const ped = separarDestaque(frase.toUpperCase());
      const { px, linhas } = ajustar(ctx, ped, (p) => `900 ${p}px ${FONTES.app}`, W * 0.8, 76, 40, 6);
      const lh = px * 1.38, pad = px * 0.25;
      const base = H - (e.proporcao === "9:16" ? H * 0.22 : H * 0.1);
      const fg = textoSobre(cor);
      linhas.forEach((l, i) => {
        const y = base - (linhas.length - 1 - i) * lh;
        const w = ctx.measureText(juntar(l)).width;
        ctx.fillStyle = cor; comAlfa(() => ctx.fillRect(W * 0.07 - pad, y - px * 0.92, w + pad * 2, px * 1.16));
        ctx.fillStyle = fg; ctx.textAlign = "left"; ctx.fillText(juntar(l), W * 0.07, y);
      });
      break;
    }
    case "post": {
      if (e.foto) { ctx.filter = "blur(28px)"; fundo(ctx, W, H, { ...e, escurecer: 0 }); ctx.filter = "none"; ctx.fillStyle = "rgba(10,10,10,.35)"; ctx.fillRect(0, 0, W, H); }
      else { ctx.fillStyle = cor; ctx.fillRect(0, 0, W, H); }
      const cw = W * 0.86, cx = (W - cw) / 2, pad = 56;
      const ped = separarDestaque(frase);
      const { px, linhas } = ajustar(ctx, ped, (p) => `400 ${p}px ${FONTES.app}`, cw - pad * 2, 54, 32, 12);
      const lh = px * 1.38;
      const ch = pad + 96 + 36 + linhas.length * lh + pad * 0.6;
      const cy = (H - ch) / 2;
      ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12;
      ctx.fillStyle = caixaCor; retRedondo(ctx, cx, cy, cw, ch, 36); comAlfa(() => ctx.fill());
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      // Avatar: a própria foto recortada em círculo, ou a inicial na cor da marca.
      const ax = cx + pad, ay = cy + pad, ar = 48;
      ctx.save(); ctx.beginPath(); ctx.arc(ax + ar, ay + ar, ar, 0, Math.PI * 2); ctx.clip();
      if (e.foto && e.foto.naturalWidth) {
        const s = Math.max((ar * 2) / e.foto.naturalWidth, (ar * 2) / e.foto.naturalHeight);
        ctx.drawImage(e.foto, ax + ar - (e.foto.naturalWidth * s) / 2, ay + ar - (e.foto.naturalHeight * s) / 2, e.foto.naturalWidth * s, e.foto.naturalHeight * s);
      } else {
        ctx.fillStyle = luz(cor) > 0.85 ? "#0A0A0A" : cor; ctx.fillRect(ax, ay, ar * 2, ar * 2);
        ctx.fillStyle = "#FFFFFF"; ctx.font = `700 44px ${FONTES.app}`; ctx.textAlign = "center";
        ctx.fillText((e.nome || "C").trim().charAt(0).toUpperCase(), ax + ar, ay + ar + 16);
      }
      ctx.restore();
      ctx.textAlign = "left";
      ctx.fillStyle = caixaTx; ctx.font = `700 38px ${FONTES.app}`; ctx.fillText(e.nome || "Seu nome", ax + ar * 2 + 24, ay + 42);
      ctx.fillStyle = caixaTx === "#FFFFFF" ? "#D0D0D0" : "#6B6B6B"; ctx.font = `400 32px ${FONTES.app}`; ctx.fillText(e.arroba ? `@${e.arroba.replace(/^@/, "")}` : "@seuarroba", ax + ar * 2 + 24, ay + 84);
      ctx.font = `400 ${px}px ${FONTES.app}`;
      linhas.forEach((l, i) => linhaColorida(ctx, l, cx + pad, ay + 96 + 36 + px + i * lh, "left", caixaTx, luz(cor) > 0.6 && caixaTx !== "#FFFFFF" ? "#B8350C" : cor));
      break;
    }
    case "faixa": {
      fundo(ctx, W, H, e);
      const ped = separarDestaque(frase.toUpperCase());
      const { px, linhas } = ajustar(ctx, ped, (p) => `400 ${p}px ${FONTES.estreita}`, W * 0.84, 120, 56, 2);
      const lh = px * 1.05, altura = linhas.length * lh + px * 0.6;
      const cy = H * (e.proporcao === "9:16" ? 0.6 : 0.62);
      ctx.save(); ctx.translate(W / 2, cy); ctx.rotate(-3 * Math.PI / 180);
      ctx.fillStyle = cor; comAlfa(() => ctx.fillRect(-W * 0.6, -altura / 2, W * 1.2, altura));
      const fg = textoSobre(cor);
      linhas.forEach((l, i) => linhaColorida(ctx, l, 0, -altura / 2 + px * 0.3 + px * 0.9 + i * lh, "center", fg, fg));
      ctx.restore();
      break;
    }
    case "lista": {
      fundo(ctx, W, H, e);
      const itens = itensDaLista(frase);
      const linhasItens = (itens.length ? itens : [frase]).slice(0, 7).map((t, i) => `${i + 1}. ${t}`);
      let px = 48;
      for (; px > 28; px -= 2) { ctx.font = `500 ${px}px ${FONTES.app}`; if (linhasItens.every((t) => ctx.measureText(t).width < W * 0.78)) break; }
      ctx.font = `500 ${px}px ${FONTES.app}`;
      const lh = px * 1.7, pad = px * 0.45;
      const y0 = H * 0.55 - (linhasItens.length * (lh + 14)) / 2;
      linhasItens.forEach((t, i) => {
        const w = Math.min(ctx.measureText(t).width, W * 0.8);
        const y = y0 + i * (lh + 14);
        ctx.fillStyle = caixaCor; comAlfa(() => ctx.fillRect(W * 0.1 - pad, y, w + pad * 2, lh));
        ctx.fillStyle = caixaTx; ctx.textAlign = "left"; ctx.fillText(t, W * 0.1, y + lh * 0.66, W * 0.8);
      });
      break;
    }
    case "canto": {
      fundo(ctx, W, H, e);
      degradeEmbaixo(ctx, W, H, 0.35, 0.45);
      const ped = separarDestaque(frase.toLowerCase());
      const { px, linhas } = ajustar(ctx, ped, (p) => `400 ${p}px ${FONTES.app}`, W * 0.62, 46, 30, 5);
      const lh = px * 1.35;
      const base = H - (e.proporcao === "9:16" ? H * 0.2 : H * 0.07);
      ctx.fillStyle = tx; ctx.fillRect(W * 0.07, base - (linhas.length - 1) * lh - px * 1.9, 56, 4);
      ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 8;
      linhas.forEach((l, i) => linhaColorida(ctx, l, W * 0.07, base - (linhas.length - 1 - i) * lh, "left", tx, tx));
      break;
    }
    case "respiro": {
      const faixaH = H * (e.proporcao === "9:16" ? 0.3 : 0.32);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, opaco < 1 ? H : H - faixaH); ctx.clip();
      if (e.foto && e.foto.naturalWidth) {
        cobrir(ctx, e.foto, 0, 0, W, opaco < 1 ? H : H - faixaH);
      } else { ctx.fillStyle = "#D9D4C3"; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
      ctx.fillStyle = cor; comAlfa(() => ctx.fillRect(0, H - faixaH, W, faixaH));
      const fg = textoSobre(cor);
      const ped = separarDestaque(frase);
      const { px, linhas } = ajustar(ctx, ped, (p) => `500 ${p}px ${FONTES.app}`, W * 0.84, 60, 32, 4);
      const lh = px * 1.3;
      const y0 = H - faixaH / 2 - ((linhas.length - 1) * lh) / 2 + px * 0.35;
      linhas.forEach((l, i) => linhaColorida(ctx, l, W * 0.08, y0 + i * lh, "left", fg, fg));
      break;
    }
    case "polaroid": {
      ctx.fillStyle = "#F5F3E7"; ctx.fillRect(0, 0, W, H);
      const m = W * 0.08, fw = W - m * 2, fh = Math.min(fw * 1.05, H * 0.66);
      const fy = (H - fh) / 2 - H * 0.07;
      ctx.shadowColor = "rgba(0,0,0,.18)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(m - 24, fy - 24, fw + 48, fh + H * 0.17);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.save(); ctx.beginPath(); ctx.rect(m, fy, fw, fh); ctx.clip();
      if (e.foto && e.foto.naturalWidth) {
        cobrir(ctx, e.foto, m, fy, fw, fh);
      } else { ctx.fillStyle = cor; ctx.fillRect(m, fy, fw, fh); }
      ctx.restore();
      const ped = separarDestaque(frase);
      const { px, linhas } = ajustar(ctx, ped, (p) => `400 ${p}px ${FONTES.mao}`, fw, 84, 44, 2);
      ctx.fillStyle = "#0A0A0A"; ctx.textAlign = "center";
      linhas.forEach((l, i) => ctx.fillText(juntar(l), W / 2, fy + fh + px * 1.1 + i * px));
      break;
    }
    case "sotexto": {
      ctx.fillStyle = e.foto ? "#F5F3E7" : cor; ctx.fillRect(0, 0, W, H);
      const fg = e.foto ? "#0A0A0A" : textoSobre(cor);
      const ped = separarDestaque(frase, true);
      const { px, linhas } = ajustar(ctx, ped, (p) => `600 ${p}px ${FONTES.serifa}`, W * 0.8, 110, 48, 8);
      const lh = px * 1.15;
      const y0 = H / 2 - ((linhas.length - 1) * lh) / 2 + px * 0.3;
      const realce = e.foto ? (luz(cor) > 0.6 ? "#B8350C" : cor) : fg;
      linhas.forEach((l, i) => linhaColorida(ctx, l, W * 0.1, y0 + i * lh, "left", fg, realce));
      break;
    }
    case "gigante": {
      fundo(ctx, W, H, e);
      degradeEmbaixo(ctx, W, H, 0.6, 0.7);
      const ped = separarDestaque(frase, true);
      const grande = (ped.find((p) => p.destaque)?.texto ?? frase).replace(/[^\p{L}\p{N}%!?]/gu, "").toUpperCase();
      const resto = ped.filter((p) => !p.destaque).map((p) => p.texto).join("").replace(/\s+/g, " ").trim();
      let px = 400;
      for (; px > 60; px -= 8) { ctx.font = `400 ${px}px ${FONTES.estreita}`; if (ctx.measureText(grande).width <= W * 0.88) break; }
      const base = H - (e.proporcao === "9:16" ? H * 0.2 : H * 0.08);
      ctx.font = `500 44px ${FONTES.app}`;
      const linhasResto = resto ? quebrarLinhas([{ texto: resto, destaque: false }], W * 0.86, (t) => ctx.measureText(t).width).slice(0, 3) : [];
      ctx.font = `400 ${px}px ${FONTES.estreita}`; ctx.fillStyle = cor; ctx.textAlign = "left";
      ctx.fillText(grande, W * 0.06, base);
      ctx.font = `500 44px ${FONTES.app}`; ctx.fillStyle = tx;
      const topoGrande = base - px * 0.78;
      linhasResto.forEach((l, i) => ctx.fillText(juntar(l), W * 0.06, topoGrande - 28 - (linhasResto.length - 1 - i) * 56));
      break;
    }
    case "adesivo": {
      fundo(ctx, W, H, e);
      const ped = separarDestaque(frase);
      ctx.font = `900 82px ${FONTES.app}`;
      const linhas = quebrarLinhas(ped, W * 0.74, (t) => ctx.measureText(t).width).slice(0, 4);
      const fg = textoSobre(cor);
      const giro = [-4, 3, -2, 4];
      let y = H * (e.proporcao === "9:16" ? 0.56 : 0.58) - (linhas.length * 128) / 2;
      linhas.forEach((l, i) => {
        const t = juntar(l), w = ctx.measureText(t).width + 64;
        ctx.save(); ctx.translate(W / 2 + (i % 2 ? 40 : -40), y + 46); ctx.rotate(giro[i % 4] * Math.PI / 180);
        ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
        ctx.fillStyle = i % 2 ? "#FFFFFF" : cor; retRedondo(ctx, -w / 2, -58, w, 116, 58); comAlfa(() => ctx.fill());
        ctx.shadowColor = "transparent";
        ctx.fillStyle = i % 2 ? "#0A0A0A" : fg; ctx.textAlign = "center"; ctx.fillText(t, 0, 29);
        ctx.restore();
        y += 128;
      });
      break;
    }
    case "bloco": {
      const bH = H * 0.46;
      if (opaco < 1) fundo(ctx, W, H, e);
      else { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H - bH + 2); ctx.clip(); fundo(ctx, W, H - bH, e); ctx.restore(); }
      ctx.fillStyle = cor; comAlfa(() => ctx.fillRect(0, H - bH, W, bH));
      const fg = textoSobre(cor);
      const ped = separarDestaque(frase.toUpperCase());
      // Walter, 29/12/2026: o texto não pode passar da altura do bloco (no quadrado saía cortado embaixo).
      alturaLimite = Math.min(alturaLimite, bH * 0.9 * 1.25);
      const { px, linhas } = ajustar(ctx, ped, (p) => `400 ${p}px ${FONTES.estreita}`, W * 0.86, 190, 60, 4);
      const lh = px * 1.0;
      const y0 = H - bH + (bH - linhas.length * lh) / 2 + px * 0.85;
      linhas.forEach((l, i) => linhaColorida(ctx, l, W * 0.07, y0 + i * lh, "left", fg, fg === "#FFFFFF" ? "#0A0A0A" : "#FFFFFF"));
      break;
    }
    case "revista": {
      fundo(ctx, W, H, e);
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.5);
      g.addColorStop(0, "rgba(0,0,0,.6)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(0, -H, W, H * 1.5);
      ctx.fillStyle = tx; ctx.font = `700 26px ${FONTES.app}`; ctx.textAlign = "left";
      const selo = (e.arroba ? `@${e.arroba.replace(/^@/, "")}` : "edição da semana").toUpperCase();
      ctx.fillText(selo.split("").join(String.fromCharCode(8202)), W * 0.08, topo);
      ctx.fillRect(W * 0.08, topo + 18, W * 0.84, 2);
      const ped = separarDestaque(frase, true);
      const { px, linhas } = ajustar(ctx, ped, (p) => `600 ${p}px ${FONTES.serifa}`, W * 0.84, 120, 52, 4);
      const lh = px * 1.14;
      linhas.forEach((l, i) => {
        const y = topo + 40 + px + i * lh;
        let x = W * 0.08; const esp = ctx.measureText(" ").width;
        for (const [i, p] of l.entries()) {
          if (i > 0 && p.colado) x -= esp;
          ctx.font = p.destaque ? `italic 600 ${px}px ${FONTES.serifa}` : `600 ${px}px ${FONTES.serifa}`;
          ctx.fillStyle = p.destaque ? cor : tx; ctx.fillText(p.texto, x, y);
          x += ctx.measureText(p.texto).width + esp;
        }
      });
      break;
    }
    case "vidro": {
      fundo(ctx, W, H, e);
      // Painel fosco: a mesma foto, desfocada, recortada no retângulo do painel.
      const ped = separarDestaque(frase);
      const pw = W * 0.84, px0 = (W - pw) / 2, pad = 56;
      const { px, linhas } = ajustar(ctx, ped, (p) => `500 ${p}px ${FONTES.app}`, pw - pad * 2, 60, 32, 8);
      const lh = px * 1.32, ph = linhas.length * lh + pad * 1.6;
      const py = H * (e.proporcao === "9:16" ? 0.62 : 0.6) - ph / 2;
      ctx.save();
      retRedondo(ctx, px0, py, pw, ph, 40); ctx.clip();
      ctx.filter = "blur(24px)"; fundo(ctx, W, H, { ...e, escurecer: 0 }); ctx.filter = "none";
      const claro = luz(tx) < 0.5; // texto escuro pede vidro claro
      ctx.fillStyle = claro ? `rgba(255,255,255,${0.55 * opaco + 0.1})` : `rgba(255,255,255,${0.22 * opaco + 0.06})`;
      ctx.fillRect(px0, py, pw, ph);
      ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 2;
      retRedondo(ctx, px0, py, pw, ph, 40); ctx.stroke();
      ctx.font = `500 ${px}px ${FONTES.app}`;
      linhas.forEach((l, i) => linhaColorida(ctx, l, px0 + pad, py + pad * 0.8 + px + i * lh, "left", tx, cor));
      break;
    }
    case "manuscrita": {
      fundo(ctx, W, H, { ...e, escurecer: Math.max(e.escurecer ?? 0, 0.25) });
      const ped = separarDestaque(frase);
      const { px, linhas } = ajustar(ctx, ped, (p) => `400 ${p}px ${FONTES.mao}`, W * 0.84, 200, 72, 4);
      const lh = px * 0.95;
      const y0 = H / 2 - ((linhas.length - 1) * lh) / 2 + px * 0.3;
      ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 16;
      linhas.forEach((l, i) => linhaColorida(ctx, l, W / 2, y0 + i * lh, "center", tx, cor));
      break;
    }
  }
  ctx.restore();
  deslocamento = { dx: 0, dy: 0 };
  enquadreAtual = undefined;
  escalaAtual = 1; alturaLimite = Infinity;
  // Devolve o canvas com os métodos originais (os de cima eram só desta chamada).
  delete (ctx as unknown as { fillText?: unknown }).fillText;
  delete (ctx as unknown as { strokeText?: unknown }).strokeText;
  if (!Number.isFinite(topoTx)) return null;
  // As miniaturas desenham reduzidas: devolve sempre na medida do canvas cheio.
  const red = base0 ? base0.d || 1 : 1, f0 = base0 ? base0.f : 0;
  return { topo: (topoTx - f0) / red, base: (baseTx - f0) / red };
}

/** Luminância da foto (como está enquadrada) em `n` faixas de cima pra baixo.
 *  Canvas minúsculo: custa quase nada e roda só quando a foto ou o corte muda. */
export function luzDoFundo(e: Pick<Entrada, "foto" | "proporcao" | "enquadre">, n = 12): number[] {
  if (!e.foto || !e.foto.naturalWidth || typeof document === "undefined") return [];
  const W = LARGURA, H = alturaDe(e.proporcao), k = 1 / 30;
  const c = document.createElement("canvas");
  c.width = Math.round(W * k); c.height = Math.round(H * k);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  try {
    ctx.setTransform(k, 0, 0, k, 0, 0);
    enquadreAtual = e.enquadre;
    cobrir(ctx, e.foto, 0, 0, W, H);
    enquadreAtual = undefined;
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const lin = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
    const soma = new Array(n).fill(0), qtd = new Array(n).fill(0);
    for (let y = 0; y < c.height; y++) {
      const f = Math.min(n - 1, Math.floor((y / c.height) * n));
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        soma[f] += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]); qtd[f] += 1;
      }
    }
    return soma.map((v, i) => (qtd[i] ? v / qtd[i] : 0.5));
  } catch {
    // Foto de outro domínio sem CORS trava a leitura: segue sem contraste automático.
    enquadreAtual = undefined;
    return [];
  } finally { c.width = 0; c.height = 0; }
}

/** Desenha num canvas novo do tamanho final e devolve o JPEG (o Instagram só
 *  aceita JPEG). Um canvas por vez, pra não estourar memória no iPhone. */
export async function gerarArquivo(e: Entrada): Promise<File> {
  await prepararFontes();
  const c = document.createElement("canvas");
  c.width = LARGURA; c.height = alturaDe(e.proporcao);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Seu navegador não conseguiu desenhar a imagem.");
  desenhar(ctx, e);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.92));
  c.width = 0; c.height = 0;
  if (!blob) throw new Error("Não deu pra gerar a imagem.");
  return new File([blob], `cria-manchete-${e.proporcao.replace(":", "x")}-${Date.now()}.jpg`, { type: "image/jpeg" });
}

const EH_HEIC = /\.(heic|heif)$/i;

function abrirImagem(src: string, externa: boolean): Promise<HTMLImageElement> {
  return new Promise((ok, falha) => {
    const img = new Image();
    if (externa) img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => falha(new Error("abrir"));
    img.src = src;
  });
}

/** Carrega a foto pro canvas. Arquivo do celular vira blob local; foto do
 *  bucket público precisa de crossOrigin pra o canvas poder exportar.

 *  Walter, 29/12/2026 (Cria Manchete): foto de câmera chega com 12 a 48 MP e
 *  travava a prévia no iPhone. Agora a foto é reduzida pra no máximo 2160 px
 *  de lado antes de entrar no editor (o arquivo final tem 1080 de largura, então
 *  ainda sobra pra dar zoom). O endereço temporário do arquivo é liberado
 *  assim que a foto abre: antes ficava preso na memória a cada foto trocada.
 *  A orientação do EXIF vem certa porque o navegador já gira a <img> sozinho. */
export async function carregarFoto(origem: File | string): Promise<HTMLImageElement> {
  const externa = typeof origem === "string";
  const url = externa ? origem : URL.createObjectURL(origem);
  let img: HTMLImageElement;
  try { img = await abrirImagem(url, externa); }
  catch {
    if (!externa) URL.revokeObjectURL(url);
    const heic = !externa && (EH_HEIC.test(origem.name) || /heic|heif/i.test(origem.type));
    throw new Error(heic
      ? "Este navegador não abre foto HEIC. Tire um print da foto ou salve como JPG e tente de novo."
      : "Não deu pra abrir essa foto. Tente outra ou tire um print dela.");
  }
  const { w, h } = tamanhoReduzido(img.naturalWidth, img.naturalHeight);
  if (w === img.naturalWidth) {
    // Foto pequena fica como veio. O blob só pode ser liberado depois de decodificado.
    if (!externa) { try { await img.decode(); } catch { /* já carregou */ } URL.revokeObjectURL(url); }
    return img;
  }
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) { if (!externa) URL.revokeObjectURL(url); return img; }
  ctx.drawImage(img, 0, 0, w, h);
  if (!externa) URL.revokeObjectURL(url);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.9));
  c.width = 0; c.height = 0;
  if (!blob) return img;
  const menor = URL.createObjectURL(blob);
  try {
    const pronta = await abrirImagem(menor, false);
    try { await pronta.decode(); } catch { /* já carregou */ }
    return pronta;
  } finally { URL.revokeObjectURL(menor); }
}
