import React from "react";
import { salvarArquivo } from "@/lib/salvarArquivo";

// Pontos onde o corte de página é seguro (em pixels do canvas, relativos ao topo
// do elemento). Lemos os filhos marcados com data-pdf-block: cada bloco declara
// "não me corte no meio". Elemento sem marcação nenhuma volta pro comportamento
// antigo (corte cego a cada altura de página).
function blockBoundaries(element: HTMLElement, scale: number): number[] {
  const blocks = Array.from(element.querySelectorAll<HTMLElement>("[data-pdf-block]"));
  if (blocks.length === 0) return [];
  const top = element.getBoundingClientRect().top;
  const out = new Set<number>();
  for (const b of blocks) {
    const r = b.getBoundingClientRect();
    // Fim do bloco + uma folga curta, pra não encostar a borda no texto.
    out.add(Math.round((r.bottom - top + 8) * scale));
  }
  return Array.from(out).sort((a, b) => a - b);
}

// Quebras de página OBRIGATÓRIAS: elementos marcados com data-pdf-break forçam o
// fim da página no TOPO deles (o que vem depois começa numa folha nova). É o que
// deixa a capa do relatório ser uma página inteira só dela.
function forcedBreaks(element: HTMLElement, scale: number): number[] {
  const marks = Array.from(element.querySelectorAll<HTMLElement>("[data-pdf-break]"));
  if (marks.length === 0) return [];
  const top = element.getBoundingClientRect().top;
  return marks
    .map((m) => Math.round((m.getBoundingClientRect().top - top) * scale))
    .filter((p) => p > 1)
    .sort((a, b) => a - b);
}

// Escolhe onde termina cada página respeitando os limites de bloco. Se um bloco
// for maior que a página inteira, aí não tem jeito e cortamos na altura cheia.
function pageCuts(boundaries: number[], forced: number[], totalPx: number, pagePx: number): number[] {
  const cuts: number[] = [];
  let start = 0;
  let guard = 0;
  while (totalPx - start > pagePx + 1 && guard++ < 200) {
    const limit = start + pagePx;
    // Quebra obrigatória dentro da página: corta nela, sem discussão (a capa
    // ocupa a folha inteira e o conteúdo desce pra próxima).
    const hardCut = forced.find((f) => f > start + 1 && f <= limit);
    if (hardCut) { cuts.push(hardCut); start = hardCut; continue; }
    // Preferência: um corte que preencha ao menos 35% da página, senão o PDF vira
    // um monte de folha quase vazia.
    const min = start + pagePx * 0.35;
    let cut = 0;
    for (const b of boundaries) if (b > min && b <= limit) cut = Math.max(cut, b);
    if (cut <= start) {
      // Não há limite de bloco na zona boa. Antes de cortar no meio, tenta QUALQUER
      // limite antes do fim da página: assim um bloco grande que começou no meio da
      // página é empurrado INTEIRO pra próxima em vez de sair partido (era o que
      // cortava cards ao meio). Só se não houver limite nenhum entre o começo e o
      // fim da página é que cortamos na altura cheia (bloco maior que uma página).
      let fallback = 0;
      for (const b of boundaries) if (b > start && b <= limit) fallback = Math.max(fallback, b);
      cut = fallback > start ? fallback : limit;
    }
    cuts.push(cut);
    start = cut;
  }
  cuts.push(totalPx);
  return cuts;
}

// O html2canvas fotografa o que já está pintado: imagem que ainda não terminou
// de carregar vira buraco branco no PDF. Antes de capturar, esperamos todas as
// <img> do bloco (logo do Cria, logo do cliente, thumbs do Instagram). O tempo
// limite existe pra uma imagem quebrada não travar o download pra sempre: nesse
// caso o PDF sai sem ela, que é melhor do que não sair.
async function waitForImages(element: HTMLElement, timeoutMs = 6000) {
  const imgs = Array.from(element.querySelectorAll("img"));
  if (imgs.length === 0) return;
  const pendentes = imgs.map((img) => {
    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      img.addEventListener("load", () => resolve(), { once: true });
      img.addEventListener("error", () => resolve(), { once: true });
    });
  });
  await Promise.race([
    Promise.all(pendentes),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

// Renderiza o elemento num jsPDF (html2canvas + paginação A4, agora fatiando o
// canvas por página em vez de deslocar a imagem inteira: assim cada página é só
// o pedaço dela e o corte cai entre blocos).
// Largura de uma folha A4 em pixels de CSS a 96dpi. É a largura em que o
// conteúdo precisa ser MEDIDO pra caber na página inteira, sem faixa branca de
// um lado e sem cortar do outro.
const A4_PX = 794;

/**
 * Captura com LARGURA FIXA: aplica a largura de folha no elemento, mede, e
 * depois devolve o estilo original. Sem isto, o html2canvas fotografa a largura
 * que o elemento tem NA TELA: no notebook estreito (ou no celular) o conteúdo
 * saía menor que a página, deixando a faixa branca à direita do PDF; e o layout
 * responsivo interno mudava, quebrando as colunas.
 */
function fixarLargura(element: HTMLElement, px: number) {
  const antes = {
    width: element.style.width,
    minWidth: element.style.minWidth,
    maxWidth: element.style.maxWidth,
  };
  element.style.width = `${px}px`;
  element.style.minWidth = `${px}px`;
  element.style.maxWidth = `${px}px`;
  // Força o navegador a recalcular o layout antes da foto.
  void element.offsetHeight;
  return () => {
    element.style.width = antes.width;
    element.style.minWidth = antes.minWidth;
    element.style.maxWidth = antes.maxWidth;
  };
}

/* PDF LEVE (pente fino do app, 29/11/2026): o PDF do Brandbook saía com 76,9 MB
   porque cada folha ia em PNG. Em JPEG (fundo sempre branco, sem transparência)
   fica uma fração disso e continua legível; dá pra mandar pelo WhatsApp. */
const QUALIDADE_JPEG = 0.85;

/* TEXTO SEM PÉ CORTADO NA FOTO (Walter, 01/12/2026, pente fino dos PDFs). O
   html2canvas pinta o texto um pouco mais baixo do que o navegador; numa caixa
   com overflow hidden e linha justa (truncate, text-overflow, leading-none) ele
   cortava a parte de baixo das letras ("Reels", "Sexta"). Só na cópia que vira
   PDF, essas caixas ganham uma folga embaixo. A tela não muda. */
const CSS_DA_FOTO = `
.report-editor:empty:before{content:none!important}
.truncate,[style*="text-overflow"],[style*="overflow: hidden"][style*="white-space: nowrap"]{padding-bottom:.14em!important;line-height:1.35!important}
`;
function prepararCopia(doc: Document) {
  const st = doc.createElement("style");
  st.textContent = CSS_DA_FOTO;
  doc.head.appendChild(st);
}

/* FOLHA QUE NUNCA CORTA (Walter, 01/12/2026: "ta cortando aqui tbm, precisa
   fazer um pente fino e redimensionavel"). Rede de segurança das folhas A4:
   cada área marcada com [data-pdf-cabe] tem altura fixa; se o conteúdo de
   dentro (o primeiro filho) passar dela, ele é reduzido em escala até caber
   inteiro acima do rodapé, em vez de sumir atrás dele. A largura é compensada
   (100/escala %) pro texto não ficar espremido. Quem quebra a lista em folhas é
   a paginação de cada relatório; isto só pega o que ainda sobrar. */
export function encaixarFolhas(raiz: ParentNode) {
  raiz.querySelectorAll<HTMLElement>("[data-pdf-cabe]").forEach((caixa) => {
    const dentro = caixa.firstElementChild as HTMLElement | null;
    if (!dentro) return;
    dentro.style.transform = "";
    dentro.style.width = "";
    const cs = getComputedStyle(caixa);
    const disponivel = caixa.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (disponivel <= 0) return;
    let altura = dentro.offsetHeight;
    if (altura <= disponivel + 1) return;
    let escala = disponivel / altura;
    for (let i = 0; i < 4; i++) {
      dentro.style.transformOrigin = "top left";
      dentro.style.width = `${100 / escala}%`;
      dentro.style.transform = `scale(${escala})`;
      altura = dentro.offsetHeight;
      if (altura * escala <= disponivel + 1) break;
      escala = disponivel / altura;
    }
  });
}

/* TEXTO NA ALTURA CERTA (02/12/2026). O html2canvas descobre a linha de base da
   fonte pondo uma <img> solta no fim da página; o CSS base do app deixa toda
   <img> em bloco, a conta sai errada e o texto inteiro desce alguns pixels (a
   bolinha do título ficava acima dele, a barra acima do rótulo). Só enquanto a
   foto é tirada, essa imagem de medida volta a ser inline. */
function corrigirLinhaDeBase() {
  const st = document.createElement("style");
  st.textContent = 'body > div[style*="visibility: hidden"] > img { display: inline !important; }';
  document.head.appendChild(st);
  return () => st.remove();
}

export async function buildPdf(element: HTMLElement, larguraFixa?: number, margemFolhaMm = 0) {
  const { default: html2canvas } = await import("html2canvas");
  const { default: jsPDF } = await import("jspdf");

  await waitForImages(element);
  // PDF sai sempre claro, mesmo com o app no modo escuro (29/11/2026): a ilha
  // [data-sempre-claro] do index.css devolve as cores do modo claro.
  const jaClaro = element.hasAttribute("data-sempre-claro");
  if (!jaClaro) element.setAttribute("data-sempre-claro", "");
  // Precisa vir ANTES de qualquer medição (blocos, altura, largura).
  const restaurar = larguraFixa ? fixarLargura(element, larguraFixa) : null;
  // Com a largura final da foto, nenhuma folha pode ter conteúdo passando do rodapé.
  encaixarFolhas(element);
  const devolverBase = corrigirLinhaDeBase();
  try {

  // MODO PAGINADO: quando o elemento é montado em folhas A4 reais
  // ([data-pdf-page], caso do relatório do cliente), fotografamos cada folha
  // separadamente e cada uma vira exatamente UMA página do PDF. Sem fatiar
  // canvas: sem compressão, sem corte no meio de texto e sem emenda.
  // data-pdf-skip="1" marca folha que aparece na prévia mas NÃO sai no PDF
  // (ex.: a página da análise enquanto está vazia).
  const pages = Array.from(element.querySelectorAll<HTMLElement>("[data-pdf-page]"))
    .filter((p) => p.getAttribute("data-pdf-skip") !== "1");
  if (pages.length > 0) {
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const w = pdf.internal.pageSize.getWidth();
    const h = pdf.internal.pageSize.getHeight();
    for (let i = 0; i < pages.length; i++) {
      const canvas = await html2canvas(pages[i], {
        scale: 2, useCORS: true, logging: false, backgroundColor: "#ffffff",
        // O placeholder do editor ("Escreva a análise...") é um ::before de CSS e
        // o html2canvas o renderizaria no PDF do cliente. Some no clone capturado.
        onclone: prepararCopia,
      });
      if (i > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", QUALIDADE_JPEG), "JPEG", 0, 0, w, h);
      // LINKS CLICÁVEIS: a página vira imagem, mas o jsPDF aceita anotação de
      // link por cima. Todo elemento com data-pdf-link ganha a área clicável
      // na mesma posição (ex.: "arquivos no Drive" de cada peça do relatório).
      const pageRect = pages[i].getBoundingClientRect();
      const fator = w / pageRect.width; // px -> mm
      for (const el of Array.from(pages[i].querySelectorAll<HTMLElement>("[data-pdf-link]"))) {
        const url = el.getAttribute("data-pdf-link");
        if (!url) continue;
        const r = el.getBoundingClientRect();
        // Base como y e altura negativa: o jsPDF nao normaliza o retangulo da
        // anotacao, e alguns leitores ignoram retangulo invertido (mesma
        // correcao do guia de gravacao, 20/09/2026).
        const topo = (r.top - pageRect.top) * fator;
        const alt = r.height * fator;
        pdf.link((r.left - pageRect.left) * fator, topo + alt, r.width * fator, -alt, { url });
      }
    }
    return pdf;
  }

  const fullHeight = Math.max(
    element.scrollHeight,
    element.offsetHeight,
    element.getBoundingClientRect().height,
  );
  // Largura de captura = a largura REAL do elemento (clientWidth), NÃO o scrollWidth.
  // scrollWidth incluía qualquer estouro horizontal (ex.: a capa full-bleed) e
  // deixava uma faixa branca à direita em todas as páginas (margem torta). Com
  // clientWidth o canvas tem a largura da página e as margens ficam simétricas.
  const fullWidth = element.clientWidth || element.offsetWidth;
  // Documento longo (brandbook, media kit) fotografado em escala 2 passava de
  // 70 MB. 1,6 continua nítido na tela do celular e corta o peso pela metade.
  const scale = 1.6;
  const boundaries = blockBoundaries(element, scale);
  const forced = forcedBreaks(element, scale);

  const canvas = await html2canvas(element, {
    scale,
    useCORS: true,
    logging: false,
    backgroundColor: "#ffffff",
    width: fullWidth,
    height: fullHeight,
    windowWidth: fullWidth,
    windowHeight: fullHeight,
    scrollX: 0,
    scrollY: 0,
    onclone: prepararCopia,
  });

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfPageHeight = pdf.internal.pageSize.getHeight();
  // Quantos pixels do canvas cabem numa página A4 mantendo a proporção.
  const pxPerMm = canvas.width / pdfWidth;
  /* MARGEM NAS FOLHAS SEGUINTES (Walter, 29/12/2026, pente fino do contrato).
     Documento de texto corrido (contrato) fatiado em folhas ficava com o texto
     colado na borda de cima da página 2 em diante e na de baixo de todas: só a
     primeira folha tinha o respiro do próprio elemento. Com margemFolhaMm cada
     folha perde essa faixa em cima e embaixo e a fatia é desenhada mais baixo.
     Padrão 0: os outros PDFs do app saem exatamente como antes. */
  const margemMm = Math.max(0, Math.min(40, margemFolhaMm));
  const pagePx = Math.floor((pdfPageHeight - 2 * margemMm) * pxPerMm);

  if (canvas.height <= pagePx + 1) {
    pdf.addImage(canvas.toDataURL("image/jpeg", QUALIDADE_JPEG), "JPEG", 0, 0, pdfWidth, canvas.height / pxPerMm);
    return pdf;
  }

  const cuts = pageCuts(boundaries, forced, canvas.height, pagePx);
  const slice = document.createElement("canvas");
  const ctx = slice.getContext("2d");
  let from = 0;
  cuts.forEach((to, i) => {
    const h = to - from;
    if (h <= 0) return;
    if (i > 0) pdf.addPage();
    if (!ctx) return;
    slice.width = canvas.width;
    slice.height = h;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(canvas, 0, from, canvas.width, h, 0, 0, canvas.width, h);
    // A primeira folha já tem o respiro de cima do próprio documento.
    pdf.addImage(slice.toDataURL("image/jpeg", QUALIDADE_JPEG), "JPEG", 0, i > 0 ? margemMm : 0, pdfWidth, h / pxPerMm);
    // Cobre a emenda no topo da página nova (o "risco preto" que aparecia entre
    // páginas era o antialias da fatia). O corte cai sempre em área branca, então
    // essa faixa fininha não come conteúdo.
    if (i > 0) { pdf.setFillColor(255, 255, 255); pdf.rect(0, 0, pdfWidth, 0.7, "F"); }
    from = to;
  });
  return pdf;
  } finally {
    devolverBase();
    restaurar?.();
    if (!jaClaro) element.removeAttribute("data-sempre-claro");
  }
}

export type PdfOpcoes = {
  /** Mede o conteúdo nesta largura (px) em vez da largura da tela. Use
   *  LARGURA_A4 pra documentos que devem preencher a folha inteira. */
  larguraFixa?: number;
  /** Respiro em cima e embaixo de cada folha, em mm, pra documento de texto
   *  corrido fatiado em páginas (contrato). Padrão 0. */
  margemFolhaMm?: number;
};

/** Largura de folha A4 em px de CSS: o padrão pra documento que enche a página. */
export const LARGURA_A4 = A4_PX;

export function usePdfExport() {
  const exportPdf = async (elementRef: React.RefObject<HTMLDivElement | null>, filename: string, op?: PdfOpcoes) => {
    const element = elementRef.current;
    if (!element) return;
    const pdf = await buildPdf(element, op?.larguraFixa, op?.margemFolhaMm);
    // pdf.save() é download por link, que não faz nada no app de loja. Lá abre
    // a folha de compartilhar (Walter, 29/11/2026).
    await salvarArquivo(pdf.output("blob"), `${filename}.pdf`, filename);
  };

  // Mesmo PDF, mas como Blob (pra publicar no Storage e compartilhar por link).
  const exportPdfBlob = async (elementRef: React.RefObject<HTMLDivElement | null>, op?: PdfOpcoes): Promise<Blob | null> => {
    const element = elementRef.current;
    if (!element) return null;
    const pdf = await buildPdf(element, op?.larguraFixa, op?.margemFolhaMm);
    return pdf.output("blob");
  };

  return { exportPdf, exportPdfBlob };
}
