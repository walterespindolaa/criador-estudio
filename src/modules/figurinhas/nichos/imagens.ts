/* IMAGENS DAS PINTADAS DENTRO DE UM DESENHO (Walter, 31/12/2026: lettering COM objeto, "isso junta
   os dois estilos"). O desenho das figurinhas é síncrono (canvas), e imagem só carrega com espera.
   Então quem baixa o segmento (catalogo.ts) pede aqui as pintadas que os letterings dele usam, e o
   desenho pega a imagem já pronta. Sem a imagem (teste sem navegador, falha de rede), o lettering
   sai só com o texto: não quebra. */
import { urlPintada } from "./pintadas";

type Img = HTMLImageElement;
const prontas = new Map<string, Img>();
const pedidos = new Map<string, Promise<void>>();

/** Quanto a gaveta espera pelas imagens antes de abrir sem elas. */
const ESPERA_MAX = typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent) ? 0 : 2500;

/** Baixa (uma vez) as pintadas pedidas. Nunca rejeita: imagem que falha só fica de fora. */
export function carregarPintadas(arqs: string[]): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  const tudo = Promise.all([...new Set(arqs)].map((arq) => {
    const ja = pedidos.get(arq);
    if (ja) return ja;
    const p = new Promise<void>((ok) => {
      const i = new Image();
      i.decoding = "async";
      i.onload = () => { prontas.set(arq, i); ok(); };
      // falhou: libera pra tentar de novo na próxima abertura
      i.onerror = () => { pedidos.delete(arq); ok(); };
      i.src = urlPintada(arq);
    });
    pedidos.set(arq, p);
    return p;
  }));
  // Rede lenta (ou ambiente que nunca avisa que a imagem chegou, como o jsdom dos testes) não pode
  // travar a gaveta: passado o limite a figurinha abre só com o texto e o objeto entra quando chegar.
  return Promise.race([tudo, new Promise<void>((ok) => setTimeout(ok, ESPERA_MAX))]).then(() => undefined);
}

/** A pintada já baixada, ou nada. */
export const pintadaPronta = (arq: string): Img | undefined => prontas.get(arq);
