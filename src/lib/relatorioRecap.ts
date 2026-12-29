/* ═══════════════════════════════════════════════════════════════════════════
   RESUMO PRA COMPARTILHAR (Walter, 29/12/2026: relatório mais útil).

   Uma imagem 9:16 (1080x1920) com os números do período, pra mandar no
   WhatsApp ou postar no story. Desenhada direto no canvas, sem html2canvas:
   é mais leve, não depende de imagem de fora (capa do Instagram trava o
   canvas por CORS) e sai igual em qualquer aparelho. Quem salva é o
   salvarArquivo, que no app de loja abre a folha de compartilhar.

   Visual: fundo creme (a marca não usa fundo escuro), verde dos Resultados e
   as fontes do próprio app. Sem logo desenhada: só o nome escrito no rodapé.
   ═══════════════════════════════════════════════════════════════════════════ */

export type DadosRecap = {
  /** "Últimos 30 dias" */
  periodo: string;
  /** "30/11 a 29/12" */
  intervalo: string;
  nome?: string | null;
  posts: number;
  /** "3 a mais que nos 30 dias anteriores" */
  comparacao?: string | null;
  /** Até 3 números de apoio. */
  numeros: { rotulo: string; valor: string; nota?: string | null }[];
  destaque?: { titulo: string; motivo: string } | null;
  sequencia: number;
};

const L = 1080;
const A = 1920;
const VERDE = "#01A652";
const CREME = "#F5F3E7";
const TINTA = "#0A0A0A";
const TITULO = "'Baloo 2', 'Plus Jakarta Sans', sans-serif";
const TEXTO = "'Nunito Sans', sans-serif";

function caixa(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, cor: string) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
  c.fillStyle = cor;
  c.fill();
}

/** Quebra o texto na largura e devolve as linhas (corta com "..." no limite). */
export function quebrar(medir: (t: string) => number, texto: string, largura: number, maxLinhas: number): string[] {
  const palavras = texto.split(/\s+/).filter(Boolean);
  const linhas: string[] = [];
  let atual = "";
  for (const p of palavras) {
    const tenta = atual ? `${atual} ${p}` : p;
    if (medir(tenta) <= largura || !atual) atual = tenta;
    else { linhas.push(atual); atual = p; }
  }
  if (atual) linhas.push(atual);
  if (linhas.length <= maxLinhas) return linhas;
  const corte = linhas.slice(0, maxLinhas);
  let ultima = corte[maxLinhas - 1];
  while (ultima.length > 1 && medir(`${ultima}...`) > largura) ultima = ultima.slice(0, -1);
  corte[maxLinhas - 1] = `${ultima.trimEnd()}...`;
  return corte;
}

export async function gerarRecap(d: DadosRecap): Promise<Blob> {
  // As fontes do app podem não ter sido usadas nesses pesos ainda.
  try {
    await Promise.all([
      document.fonts.load(`800 200px ${TITULO}`),
      document.fonts.load(`700 40px ${TEXTO}`),
      document.fonts.load(`400 40px ${TEXTO}`),
    ]);
  } catch { /* sem a fonte o canvas usa a reserva, o resumo sai do mesmo jeito */ }

  const canvas = document.createElement("canvas");
  canvas.width = L;
  canvas.height = A;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("sem canvas");
  const medir = (t: string) => c.measureText(t).width;
  const M = 80;

  c.fillStyle = CREME;
  c.fillRect(0, 0, L, A);

  // Bloco do topo: o número que importa.
  caixa(c, M, 120, L - 2 * M, 760, 64, VERDE);
  c.fillStyle = "#FFFFFF";
  c.textBaseline = "alphabetic";
  c.font = `800 38px ${TEXTO}`;
  c.fillText(`${d.nome ? `${d.nome.toUpperCase()} · ` : ""}MEU RESUMO`.slice(0, 40), M + 56, 216);
  c.font = `700 44px ${TEXTO}`;
  c.fillText(`${d.periodo} · ${d.intervalo}`, M + 56, 280);
  c.font = `800 340px ${TITULO}`;
  c.fillText(d.posts.toLocaleString("pt-BR"), M + 48, 610);
  c.font = `800 72px ${TITULO}`;
  c.fillText(d.posts === 1 ? "post publicado" : "posts publicados", M + 56, 710);
  if (d.comparacao) {
    c.font = `700 40px ${TEXTO}`;
    quebrar(medir, d.comparacao, L - 2 * M - 112, 2).forEach((l, i) => c.fillText(l, M + 56, 780 + i * 50));
  }

  // Números de apoio.
  let y = 940;
  const n = d.numeros.slice(0, 3);
  if (n.length > 0) {
    const vao = 24;
    const w = (L - 2 * M - vao * (n.length - 1)) / n.length;
    n.forEach((x, i) => {
      const cx = M + i * (w + vao);
      caixa(c, cx, y, w, 260, 44, "#FFFFFF");
      c.fillStyle = TINTA;
      // Número grande encolhe até caber no cartão ("12,3 mil" estourava com três cartões).
      let tam = n.length === 3 ? 76 : 96;
      c.font = `800 ${tam}px ${TITULO}`;
      while (medir(x.valor) > w - 64 && tam > 40) { tam -= 4; c.font = `800 ${tam}px ${TITULO}`; }
      c.fillText(x.valor, cx + 32, y + 112);
      c.font = `700 30px ${TEXTO}`;
      quebrar(medir, x.rotulo, w - 64, 2).forEach((l, k) => c.fillText(l, cx + 32, y + 160 + k * 36));
      if (x.nota) {
        c.fillStyle = VERDE;
        c.font = `800 28px ${TEXTO}`;
        c.fillText(quebrar(medir, x.nota, w - 64, 1)[0] ?? "", cx + 32, y + 236);
      }
    });
    y += 260 + 40;
  }

  // O que mais funcionou.
  if (d.destaque) {
    caixa(c, M, y, L - 2 * M, 360, 44, "#FFFFFF");
    c.fillStyle = VERDE;
    c.font = `800 30px ${TEXTO}`;
    c.fillText("O QUE MAIS FUNCIONOU", M + 40, y + 70);
    c.fillStyle = TINTA;
    c.font = `800 56px ${TITULO}`;
    const linhas = quebrar(medir, d.destaque.titulo, L - 2 * M - 80, 2);
    linhas.forEach((l, i) => c.fillText(l, M + 40, y + 146 + i * 64));
    c.font = `700 34px ${TEXTO}`;
    c.fillStyle = "#4A4A52";
    quebrar(medir, d.destaque.motivo, L - 2 * M - 80, 2).forEach((l, i) => c.fillText(l, M + 40, y + 146 + linhas.length * 64 + 16 + i * 44));
    y += 360 + 40;
  }

  // Sequência.
  if (d.sequencia > 0) {
    caixa(c, M, y, L - 2 * M, 150, 44, "#FFCF03");
    c.fillStyle = TINTA;
    c.font = `800 44px ${TITULO}`;
    c.fillText(`${d.sequencia} ${d.sequencia === 1 ? "semana" : "semanas"} seguidas batendo a meta`, M + 40, y + 94);
  }

  c.fillStyle = "#4A4A52";
  c.font = `700 34px ${TEXTO}`;
  c.fillText("Feito com o Cria", M, A - 90);

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("não deu pra gerar a imagem"))), "image/png"));
}
