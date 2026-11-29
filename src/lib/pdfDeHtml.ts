import { buildPdf, LARGURA_A4 } from "@/hooks/usePdfExport";
import { salvarArquivo } from "@/lib/salvarArquivo";

/* PDF DE UM HTML PRONTO (Walter, 29/11/2026, plano do app: "botões mortos").
   O resumo do cronograma e o fechamento de terceiro abriam uma janela nova e
   chamavam a impressão do navegador. No app de loja não existe janela nova nem
   impressão, e o botão não fazia nada. Agora o mesmo HTML é montado num quadro
   escondido, fotografado em folhas A4 (mesma rotina do relatório do cliente) e
   sai como arquivo: download no site, folha de compartilhar no app. */

// Pedaços que não devem ser cortados no meio da página.
const BLOCOS = "h1, h2, tr, li, p, .cab, .ev, .tot, .bar, .leg, .rod";

export async function pdfDeHtml(html: string, nomeArquivo: string): Promise<void> {
  const limpo = html.replace(/<script[\s\S]*?<\/script>/gi, "");
  const quadro = document.createElement("iframe");
  quadro.setAttribute("aria-hidden", "true");
  quadro.tabIndex = -1;
  Object.assign(quadro.style, {
    position: "fixed", left: "-10000px", top: "0", width: `${LARGURA_A4}px`, height: "1123px",
    border: "0", visibility: "hidden",
  });
  document.body.appendChild(quadro);
  try {
    await new Promise<void>((resolve) => {
      quadro.onload = () => resolve();
      quadro.srcdoc = limpo;
    });
    const doc = quadro.contentDocument;
    if (!doc?.body) throw new Error("quadro do PDF não abriu");
    // Fundo branco e cor escura sempre, mesmo com o app no modo escuro.
    doc.documentElement.style.background = "#ffffff";
    doc.body.style.background = "#ffffff";
    doc.querySelectorAll(BLOCOS).forEach((el) => el.setAttribute("data-pdf-block", ""));
    quadro.style.height = `${Math.max(doc.body.scrollHeight, 1123)}px`;
    const pdf = await buildPdf(doc.body);
    await salvarArquivo(pdf.output("blob"), `${nomeArquivo}.pdf`, nomeArquivo);
  } finally {
    quadro.remove();
  }
}

/** Nome de arquivo seguro: sem acento, sem espaço, sem barra. */
export function nomeDeArquivo(...partes: (string | null | undefined)[]): string {
  return partes
    .filter(Boolean)
    .join("-")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 80) || "documento";
}
