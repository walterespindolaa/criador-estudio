/* ═══════════════════════════════════════════════════════════════════════════
   O QUE ENTRA NO LEITOR DO BRANDBOOK, ALÉM DE PDF E IMAGEM

   Walter, 30/12/2026: "lapide o leitor de PDF pra ele ler PDF, conversa
   compactada de IA, etc etc etc para ser bem funcional". Aqui mora a parte do
   aparelho: descobrir o tipo do arquivo pelo conteúdo, ler arquivo de texto
   (.txt, .md) e tirar o texto de um .docx.

   Pergunta do caminho menor: precisa de biblioteca nova pra .docx? Não. Um
   .docx é um zip com um XML dentro, e o jszip já está no projeto (é usado pra
   baixar mídias). O layout se perde, mas pra texto de briefing é o que basta.
   O jszip entra por import dinâmico: quem não sobe .docx não paga por ele.
   ═══════════════════════════════════════════════════════════════════════════ */

import { detectarEntrada, type TipoEntrada } from "../../supabase/functions/_shared/brandbook-leitura";
import { ErroDeLeitura, MAX_BYTES, MAX_BYTES_IMAGEM, lerBytes } from "./pdfPages";

/** Arquivo de texto: 2 MB é um livro inteiro. Acima disso não é briefing. */
export const MAX_BYTES_TEXTO = 2 * 1024 * 1024;
/** .docx carrega imagem embutida, então o arquivo pesa mais que o texto dele. */
export const MAX_BYTES_DOCX = 15 * 1024 * 1024;
/** Teto do XML do .docx já aberto. Protege o aparelho de um zip que incha. */
const MAX_BYTES_XML_DOCX = 25 * 1024 * 1024;

function mb(bytes: number): string {
  return (bytes / 1048576).toFixed(1).replace(".", ",");
}

export type EntradaConferida = { tipo: Exclude<TipoEntrada, "desconhecido"> } | { erro: string };

/** Confere UM arquivo: tipo pelo conteúdo, tamanho pelo tipo, e uma frase que
 *  diz o que fazer quando não dá. É a porta única do importador. */
export async function conferirEntrada(file: File): Promise<EntradaConferida> {
  const nome = file.name.toLowerCase();
  if (file.size === 0) return { erro: "Esse arquivo está vazio. Confere se ele baixou inteiro e manda de novo." };
  let cabeca: Uint8Array;
  try {
    cabeca = new Uint8Array(await lerBytes(file.slice(0, 1024)));
  } catch {
    return { erro: "Não consegui abrir esse arquivo no aparelho. Tente escolher de novo." };
  }
  const tipo = detectarEntrada(cabeca, nome);
  if (tipo === "pdf") {
    return file.size > MAX_BYTES
      ? { erro: `O PDF tem ${mb(file.size)} MB e o limite é 30 MB. Exporte em qualidade menor ou mande só as páginas de paleta, fontes e tom de voz.` }
      : { tipo };
  }
  if (tipo === "imagem" || tipo === "heic") {
    return file.size > MAX_BYTES_IMAGEM
      ? { erro: `A imagem tem ${mb(file.size)} MB e o limite é 15 MB. Mande um print ou exporte menor.` }
      : { tipo };
  }
  if (tipo === "docx") {
    return file.size > MAX_BYTES_DOCX
      ? { erro: `O Word tem ${mb(file.size)} MB e o limite é 15 MB. Exporte em PDF e mande de novo.` }
      : { tipo };
  }
  if (tipo === "texto") {
    if (/\.(rtf|csv|xml|svg)$/.test(nome)) {
      return { erro: "Esse tipo de arquivo não lê bem aqui. Exporte em PDF ou copie o texto e use Colar texto." };
    }
    return file.size > MAX_BYTES_TEXTO
      ? { erro: `O arquivo de texto tem ${mb(file.size)} MB e o limite é 2 MB. Copie só a parte que importa e use Colar texto.` }
      : { tipo };
  }
  if (/\.(doc|rtf|odt|pages)$/.test(nome)) {
    return { erro: "Esse formato de documento não abre aqui. Salve como .docx ou exporte em PDF e mande de novo." };
  }
  if (/\.(pptx?|key|ai|psd|indd|fig|zip|rar|xlsx?)$/.test(nome)) {
    return { erro: "Esse tipo de arquivo não abre aqui. Exporte como PDF e mande de novo." };
  }
  return {
    erro: nome.endsWith(".pdf")
      ? "Esse arquivo tem nome de PDF mas não é um PDF de verdade (ou está corrompido). Exporte de novo e mande."
      : "Não reconheci esse arquivo. Mande PDF, imagem (JPG, PNG), Word (.docx) ou texto (.txt, .md), ou use Colar texto.",
  };
}

/** Lê arquivo de texto. Tenta UTF-8; se vier cheio de caractere trocado é
 *  porque foi salvo no Bloco de Notas antigo (Windows-1252), e aí relê nele.
 *  Sem isto toda palavra com acento chegava quebrada e a leitura saía torta. */
export async function lerArquivoDeTexto(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await lerBytes(file));
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  const trocados = (utf8.match(/\uFFFD/g) ?? []).length;
  if (trocados === 0) return utf8;
  try {
    return new TextDecoder("windows-1252").decode(bytes);
  } catch {
    return utf8;
  }
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Tira o texto do word/document.xml de um .docx. Parágrafo vira linha,
 *  tabulação e quebra manual são respeitadas, o resto das marcas some. É pura
 *  (recebe o XML já aberto), por isso tem teste. */
export function textoDoDocumentXml(xml: string): string {
  return xml
    // Texto apagado com controle de alterações não é mais do documento.
    .replace(/<w:del\b[\s\S]*?<\/w:del>/g, "")
    .replace(/<w:tab\b[^>]*\/>/g, "\t")
    .replace(/<w:(br|cr)\b[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<\/w:tc>/g, " | ")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16) || 32))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10) || 32))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => ENTIDADES[e])
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Abre o .docx (zip) e devolve o texto do corpo do documento. */
export async function lerDocx(file: Blob): Promise<string> {
  const JSZip = (await import("jszip")).default;
  let zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try {
    zip = await JSZip.loadAsync(await lerBytes(file));
  } catch (e) {
    throw new ErroDeLeitura("Esse Word está corrompido ou protegido por senha. Exporte em PDF e mande de novo.", e);
  }
  const corpo = zip.file("word/document.xml");
  if (!corpo) {
    throw new ErroDeLeitura("Esse arquivo tem nome de Word mas não é um .docx de verdade. Exporte em PDF e mande de novo.");
  }
  // O jszip guarda o tamanho aberto no cabeçalho do zip (campo interno, por
  // isso a conferência de tipo): dá pra recusar antes de inflar na memória.
  const aberto = (corpo as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
  if (typeof aberto === "number" && aberto > MAX_BYTES_XML_DOCX) {
    throw new ErroDeLeitura("Esse Word é grande demais pra abrir aqui. Exporte em PDF e mande de novo.");
  }
  return textoDoDocumentXml(await corpo.async("string"));
}
