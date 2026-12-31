/* QR CODE DO ENDEREÇO DA BIO (Walter, 31/12/2026: "QR Code do link pode ser").
   Pra negócio local e prestador imprimir em cardápio, cartão, embalagem,
   vitrine e placa de balcão, e pra mostrar na tela do celular num evento.

   Decisões:
   - Preto sobre branco e sem logo no meio: contraste máximo, lê em qualquer
     câmera e em impressão ruim.
   - Correção de erro "Q" (recupera cerca de 25%): aguenta dobra, mancha e
     risco de papel sem deixar o desenho denso demais pra um endereço curto.
   - Margem branca de 4 módulos, o mínimo que a norma do QR pede em volta.
   - O gerador (qrcode-generator 2.0.4, zero dependências, avaliado em
     Recursos/ferramentas/repositorios-avaliados do Cofre) só é baixado quando
     o popup abre: import sob demanda, fora do carregamento da tela. */

/** Margem branca em volta, em módulos. A norma pede 4. */
export const MARGEM_QR = 4;
/** Lado mínimo do PNG baixado, em pixels (pedido: pronto pra imprimir). */
export const LADO_MINIMO_QR = 1024;

/** Tira o que não pode ir num endereço: espaço, barra, maiúscula. */
function slugLimpo(slug: string | null | undefined): string {
  return (slug ?? "").trim().toLowerCase().replace(/^\/+|\/+$/g, "");
}

/** Endereço que o QR abre. Sempre o domínio curto, com https, sem barra no fim.
 *  Devolve null sem endereço salvo: QR de link que não existe é pior que nada. */
export function enderecoDoQr(slug: string | null | undefined): string | null {
  const s = slugLimpo(slug);
  return s ? `https://criaclub.bio/${encodeURIComponent(s)}` : null;
}

/** O mesmo endereço do jeito que se lê e se escreve embaixo do QR. */
export function enderecoEscrito(slug: string | null | undefined): string {
  const s = slugLimpo(slug);
  return s ? `criaclub.bio/${s}` : "";
}

/** Nome do arquivo baixado: só letra, número e hífen, pra não quebrar em
 *  nenhum aparelho nem no WhatsApp. */
export function nomeDoArquivoQr(slug: string | null | undefined): string {
  const s = slugLimpo(slug)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `qr-code-${s || "minha-pagina"}.png`;
}

/** Pixels por módulo pra o PNG passar do lado mínimo. Inteiro de propósito:
 *  módulo com meio pixel sai borrado e a impressão perde a borda. */
export function pixelsPorModulo(modulos: number, ladoMinimo = LADO_MINIMO_QR, margem = MARGEM_QR): number {
  return Math.max(1, Math.ceil(ladoMinimo / (modulos + margem * 2)));
}

/** Matriz do QR: true é módulo preto. Linha por linha, sem a margem. */
export async function matrizDoQr(texto: string): Promise<boolean[][]> {
  const { default: qrcode } = await import("qrcode-generator");
  const qr = qrcode(0, "Q");
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, l) => Array.from({ length: n }, (_, c) => qr.isDark(l, c)));
}

/** Desenha a matriz num PNG quadrado, com a margem branca, e devolve o arquivo. */
export async function pngDoQr(texto: string, ladoMinimo = LADO_MINIMO_QR): Promise<Blob> {
  const matriz = await matrizDoQr(texto);
  const n = matriz.length;
  const px = pixelsPorModulo(n, ladoMinimo);
  const lado = (n + MARGEM_QR * 2) * px;
  const tela = document.createElement("canvas");
  tela.width = lado;
  tela.height = lado;
  const ctx = tela.getContext("2d");
  if (!ctx) throw new Error("Este aparelho não conseguiu desenhar o QR code.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, lado, lado);
  ctx.fillStyle = "#000000";
  for (let l = 0; l < n; l++) {
    for (let c = 0; c < n; c++) {
      if (matriz[l][c]) ctx.fillRect((c + MARGEM_QR) * px, (l + MARGEM_QR) * px, px, px);
    }
  }
  return new Promise<Blob>((resolve, reject) => {
    tela.toBlob((b) => (b ? resolve(b) : reject(new Error("Não consegui gerar a imagem do QR code."))), "image/png");
  });
}
