/* ═══════════════════════════════════════════════════════════════════════════
   PDF → IMAGENS (no navegador)

   Um moodboard é IMAGEM, não texto. A paleta e a tipografia moram no desenho
   da página extrair só o texto do PDF pegaria metade, e a metade menos
   importante. Por isso a gente renderiza as páginas e manda pra um modelo que
   ENXERGA.

   A renderização acontece AQUI, no navegador da pessoa:
   · o PDF nunca sobe inteiro pro servidor (é mais rápido e mais barato);
   · a gente controla o tamanho do que sai (limite de payload da edge function);
   · o pdfjs entra por import dinâmico quem nunca sobe brandbook não paga
     nem 1 byte por essa biblioteca no bundle.
   ═══════════════════════════════════════════════════════════════════════════ */

import { farejarTipo } from "../../supabase/functions/_shared/brandbook-leitura";

/** Páginas que a gente lê. Brandbook útil está sempre nas primeiras. */
export const MAX_PAGINAS = 8;
/** Walter, 29/12/2026 (pente fino do leitor de PDF): o teto do PDF subiu de
 *  10 pra 30 MB. Manual de marca de agência passa fácil de 10 MB e o arquivo
 *  NÃO sobe: ele é aberto no aparelho e só as primeiras páginas, já reduzidas,
 *  vão pra leitura. O teto existe pra não travar a memória do celular. */
export const MAX_BYTES = 30 * 1024 * 1024;
/** Imagem solta é decodificada inteira na memória: teto menor. */
export const MAX_BYTES_IMAGEM = 15 * 1024 * 1024;
/** Altura máxima de uma página renderizada. PDF de "página infinita" (LP
 *  exportada, infográfico) gerava uma imagem gigante que estourava o pedido. */
const ALTURA_MAX = 2600;
/** Largura de render. Suficiente pra ler hex e nome de fonte, leve pra trafegar. */
const LARGURA = 1100;

/** Erro com frase PRONTA pra pessoa (em português, dizendo o que fazer). A
 *  tela só mostra a mensagem crua quando o erro é deste tipo; qualquer outro
 *  (pdfjs, navegador, rede) é em inglês e vira a frase genérica. */
export class ErroDeLeitura extends Error {
  constructor(mensagem: string, public causa?: unknown) {
    super(mensagem);
    this.name = "ErroDeLeitura";
  }
}
const GENERICO = "Não consegui abrir esse arquivo. Exporte de novo como PDF (ou mande um print das páginas) e tente outra vez.";

/** `total` é quantas páginas o arquivo tem ao todo (pra tela dizer "li 8 de 60"). */
export type PaginaLida = { dataUrl: string; n: number; total?: number };

function mb(bytes: number): string {
  return (bytes / 1048576).toFixed(1).replace(".", ",");
}

function canvasParaJpeg(canvas: HTMLCanvasElement): string {
  // JPEG a 0.72: uma página de moodboard fica em ~120-180 KB. 8 páginas ≈ 1 MB,
  // que passa folgado no limite de corpo da edge function. PNG estouraria.
  return canvas.toDataURL("image/jpeg", 0.72);
}

async function imagemParaDataUrl(file: File, heic = false): Promise<PaginaLida[]> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (e) {
    // Foto HEIC do iPhone: o Safari abre sozinho, Chrome e o WebView do
    // Android não. Mesmo caminho do upload do post: converte com o heic2any,
    // que só é baixado aqui, quando precisa.
    if (!heic) throw e;
    const heic2any = (await import("heic2any")).default;
    const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.85 });
    bitmap = await createImageBitmap((Array.isArray(out) ? out[0] : out) as Blob);
  }
  const escala = Math.min(1, LARGURA / bitmap.width, ALTURA_MAX / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não consegui processar a imagem.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return [{ dataUrl: canvasParaJpeg(canvas), n: 1, total: 1 }];
}

/* Walter, 29/12/2026 (pente fino do leitor de PDF): o pdfjs 4 "moderno" usa
   Promise.withResolvers, que só existe a partir do iOS 17.4 e do WebView 119
   do Android. Em aparelho mais antigo a leitura morria com um erro em inglês
   antes de abrir a primeira página. O build "legacy" do MESMO pacote traz os
   remendos embutidos e é o que a própria Mozilla indica pra esse caso.

   O worker precisa vir do MESMO pacote e do MESMO build. O `?url` é a forma
   que o Vite entende: ele copia o arquivo pro bundle e devolve o caminho
   final (new URL() com nome de pacote funciona no dev e QUEBRA no build). */
async function carregarPdfjs() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const worker = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  return pdfjs;
}

/** Quantas páginas o arquivo tem (imagem conta 1). Usado pra repartir o teto
 *  de páginas entre dois arquivos antes de renderizar. */
export async function contarPaginas(file: File): Promise<number> {
  const conf = await conferirConteudo(file);
  if ("erro" in conf) throw new ErroDeLeitura(conf.erro);
  if (conf.tipo !== "pdf") return 1;
  try {
    const pdfjs = await carregarPdfjs();
    const doc = await pdfjs.getDocument({ data: await lerBytes(file) }).promise;
    const n = doc.numPages;
    await doc.destroy();
    return n;
  } catch (e) {
    throw new ErroDeLeitura(traduzirErroDeLeitura(e) ?? GENERICO, e);
  }
}

function ehPdfPeloNome(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

async function pdfParaDataUrls(
  file: File,
  onProgresso?: (lidas: number, total: number) => void,
  maxPaginas: number = MAX_PAGINAS,
): Promise<PaginaLida[]> {
  const pdfjs = await carregarPdfjs();
  const buffer = await lerBytes(file);
  const doc = await pdfjs.getDocument({ data: buffer }).promise;
  const total = Math.min(doc.numPages, maxPaginas);
  const paginas: PaginaLida[] = [];

  for (let n = 1; n <= total; n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(LARGURA / base.width, ALTURA_MAX / base.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não consegui renderizar o PDF.");
    await page.render({ canvasContext: ctx, viewport }).promise;
    paginas.push({ dataUrl: canvasParaJpeg(canvas), n, total: doc.numPages });
    // Solta a memória do canvas já: no WebView do celular oito canvases de
    // página inteira vivos ao mesmo tempo derrubam a aba.
    canvas.width = 0; canvas.height = 0;
    page.cleanup();
    onProgresso?.(n, total);
  }
  await doc.destroy();
  return paginas;
}

/** Texto que já vem escrito dentro do PDF (a "camada de texto"), de TODAS as
 *  páginas até o teto, com a marca [página N] pra leitura dizer de onde saiu.
 *  Walter, 30/12/2026: as imagens cobrem só as 8 primeiras páginas; num manual
 *  de 60 o tom de voz e o público ficavam de fora. O texto é leve e vai junto.
 *  PDF escaneado não tem essa camada: volta vazio e as imagens dão conta.
 *  Falha aqui nunca derruba a leitura (o chamador segue só com as imagens). */
export async function extrairTextoPdf(
  file: File,
  maxChars: number,
  maxPaginas = 120,
): Promise<{ texto: string; paginasComTexto: number }> {
  const pdfjs = await carregarPdfjs();
  const doc = await pdfjs.getDocument({ data: await lerBytes(file) }).promise;
  const partes: string[] = [];
  let tamanho = 0;
  let paginasComTexto = 0;
  try {
    const total = Math.min(doc.numPages, maxPaginas);
    for (let n = 1; n <= total && tamanho < maxChars; n++) {
      const page = await doc.getPage(n);
      const tc = await page.getTextContent();
      let linha = "";
      for (const item of tc.items as { str?: string; hasEOL?: boolean }[]) {
        if (typeof item.str !== "string") continue;
        linha += item.str;
        linha += item.hasEOL ? "\n" : " ";
      }
      page.cleanup();
      const txt = linha.replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").trim();
      // Página só com número ou rodapé não conta como página com texto.
      if (txt.replace(/\s+/g, "").length < 20) continue;
      paginasComTexto++;
      partes.push(`[página ${n}]\n${txt}`);
      tamanho += txt.length;
    }
  } finally {
    await doc.destroy();
  }
  return { texto: partes.join("\n\n"), paginasComTexto };
}

export type ArquivoInvalido = { erro: string };

export function validarArquivo(file: File): ArquivoInvalido | null {
  const nome = file.name.toLowerCase();
  const ehPdf = file.type === "application/pdf" || nome.endsWith(".pdf");
  // HEIC do iPhone às vezes chega sem tipo declarado: vale a extensão também.
  const ehImg = file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|heic|heif)$/.test(nome);
  if (file.size === 0) return { erro: "Esse arquivo está vazio. Confere se ele baixou inteiro e manda de novo." };
  if (ehPdf && file.size > MAX_BYTES) {
    return { erro: `O PDF tem ${mb(file.size)} MB e o limite é 30 MB. Exporte em qualidade menor ou mande só as páginas de paleta, fontes e tom de voz.` };
  }
  if (!ehPdf && ehImg && file.size > MAX_BYTES_IMAGEM) {
    return { erro: `A imagem tem ${mb(file.size)} MB e o limite é 15 MB. Mande um print ou exporte menor.` };
  }
  if (nome.endsWith(".docx") || nome.endsWith(".doc")) {
    // Honestidade > falsa compatibilidade: ler .docx exigiria outra biblioteca
    // e o resultado seria pior (o Word perde o layout, que é o que interessa).
    // Exportar como PDF leva 5 segundos e a leitura fica muito melhor.
    return { erro: "Word não dá pra ler direito (o layout se perde). Exporte como PDF fica bem melhor." };
  }
  if (/\.(pptx?|key|ai|psd|indd|fig|zip|rar)$/.test(nome)) {
    return { erro: "Esse tipo de arquivo não abre aqui. Exporte como PDF e mande de novo." };
  }
  if (!ehPdf && !ehImg) return { erro: "Mande um PDF ou uma imagem do moodboard." };
  return null;
}

/** Blob.arrayBuffer() não existe em WebView antigo; o FileReader existe em todos. */
export function lerBytes(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((ok, falha) => {
    const fr = new FileReader();
    fr.onload = () => ok(fr.result as ArrayBuffer);
    fr.onerror = () => falha(fr.error ?? new Error("leitura falhou"));
    fr.readAsArrayBuffer(blob);
  });
}

/** Confere o arquivo pelo CONTEÚDO (primeiros bytes), não só pelo nome.
 *  Walter, 29/12/2026: sem isto, um arquivo qualquer renomeado pra .pdf ia
 *  até o pdfjs e voltava um erro em inglês. Devolve o tipo de verdade pra
 *  quem vai abrir saber se é PDF ou imagem. */
export async function conferirConteudo(
  file: File,
): Promise<{ erro: string } | { tipo: "pdf" | "imagem"; heic: boolean }> {
  let cabeca: Uint8Array;
  try {
    cabeca = new Uint8Array(await lerBytes(file.slice(0, 1024)));
  } catch {
    return { erro: "Não consegui abrir esse arquivo no aparelho. Tente escolher de novo." };
  }
  const tipo = farejarTipo(cabeca);
  if (tipo === "pdf") return { tipo: "pdf", heic: false };
  if (tipo === "heic") return { tipo: "imagem", heic: true };
  if (tipo !== "desconhecido") return { tipo: "imagem", heic: false };
  return {
    erro: ehPdfPeloNome(file)
      ? "Esse arquivo tem nome de PDF mas não é um PDF de verdade (ou está corrompido). Exporte de novo e mande."
      : "Não reconheci esse arquivo como PDF nem como imagem. Mande um PDF, JPG ou PNG.",
  };
}

/** Troca o erro cru do pdfjs ou do navegador (em inglês) por uma frase que a
 *  pessoa entende e sabe o que fazer. Devolve null quando não reconhece. */
export function traduzirErroDeLeitura(e: unknown, opcoes?: { heic?: boolean }): string | null {
  const nome = (e as { name?: string } | null)?.name ?? "";
  const msg = e instanceof Error ? e.message : String(e ?? "");
  if (nome === "PasswordException" || /password/i.test(msg)) {
    return "Esse PDF tem senha. Abra, salve uma cópia sem senha e mande de novo.";
  }
  if (nome === "InvalidPDFException" || /invalid pdf|pdf structure|bad xref|unexpected (server )?response/i.test(msg)) {
    return "Esse PDF está corrompido ou incompleto. Exporte de novo e mande.";
  }
  if (nome === "MissingPDFException") return "Não consegui abrir esse PDF. Tente escolher o arquivo de novo.";
  if (opcoes?.heic) {
    return "Essa foto está em HEIC (formato do iPhone) e este navegador não abre. Tire um print dela ou mande em JPG.";
  }
  if (nome === "InvalidStateError" || nome === "EncodingError" || /could not be decoded|decode|createImageBitmap/i.test(msg)) {
    return "Não consegui abrir essa imagem. Mande em JPG ou PNG.";
  }
  if (nome === "RangeError" || /out of memory|allocation|canvas/i.test(msg)) {
    return "O arquivo é pesado demais pra este aparelho abrir. Mande só as páginas de paleta, fontes e tom de voz.";
  }
  if (/worker|importScripts|dynamically imported module|Failed to fetch/i.test(msg)) {
    return "O leitor de PDF não carregou. Confere a internet e tenta de novo.";
  }
  return null;
}

export async function lerPaginas(
  file: File,
  onProgresso?: (lidas: number, total: number) => void,
  maxPaginas: number = MAX_PAGINAS,
): Promise<PaginaLida[]> {
  // O conteúdo decide (um PDF salvo como "manual.jpg" ainda é PDF). Se não
  // der pra farejar, vale o nome, como era antes.
  const conf = await conferirConteudo(file);
  if ("erro" in conf) throw new ErroDeLeitura(conf.erro);
  try {
    return conf.tipo === "pdf"
      ? await pdfParaDataUrls(file, onProgresso, maxPaginas)
      : await imagemParaDataUrl(file, conf.heic);
  } catch (e) {
    console.error("[pdfPages] leitura", e);
    throw new ErroDeLeitura(traduzirErroDeLeitura(e, { heic: conf.heic }) ?? GENERICO, e);
  }
}
