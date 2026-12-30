/* A ARTE DA PRÉVIA (1200x630), parte escrita na hora.

   Walter, 30/12/2026 ("melhore as imagens quando enviar o link do cria no
   whatsapp... mais bonitos e criativos na pegada do cria"): o desenho inteiro
   (cor da marca, frase na Fleur Porta, adesivos, pílula) já vem pronto em
   public/og/base/<arte>.png, feito por scripts/gerar-previas.mjs. Aqui só
   entra o que muda de link pra link, por cima da base:
     · no topo, quem enviou (logo e nome da agência ou da criadora);
     · embaixo da frase, a linha do envio (cliente, mês, contagem).
   A letra dessa parte é a Nunito, que já mora em public/fonts: a Fleur Porta
   é paga e não pode ser servida pra função desenhar na hora.

   Monta a árvore de elementos que o satori (@vercel/og) desenha, sem JSX, pra
   rodar igual na função da Vercel e no script da galeria de conferência. */
import type { Previa } from "./previa-link";
import { ARTES, MEDIDAS, PALETA, tintaDoFundo } from "./previa-temas";

type El = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}): El =>
  ({ type, props: { style, ...extra, ...(children !== undefined ? { children } : {}) } });

/** `base` é o endereço (ou data URI) do PNG de public/og/base da arte. */
export function arteDaPrevia(p: Previa, base: string): El {
  const a = p.arte;
  const tema = ARTES[a.imagem];
  const tinta = tintaDoFundo(tema.fundo);
  const { largura, altura, topoY, topoAltura, linhaY, linhaAltura } = MEDIDAS;
  const marca = "marcaDeQuemEnvia" in tema && tema.marcaDeQuemEnvia ? a.marca : null;
  const inicial = (marca ?? "C").trim().charAt(0).toUpperCase() || "C";
  // Linha comprida desce de tamanho pra não encostar nos adesivos dos lados.
  const n = (a.linha ?? "").length;
  const tamLinha = n > 58 ? 26 : n > 46 ? 29 : 33;
  const faixa = (top: number, alt: number) => ({
    position: "absolute", left: 0, top, width: largura, height: alt,
    display: "flex", alignItems: "center", justifyContent: "center",
  });

  return h("div", {
    width: largura, height: altura, display: "flex", position: "relative", overflow: "hidden",
    background: PALETA[tema.fundo], fontFamily: "Nunito", color: tinta.texto,
  }, [
    h("img", { position: "absolute", left: 0, top: 0, width: largura, height: altura }, undefined, { src: base, width: largura, height: altura }),
    ...(marca ? [h("div", { ...faixa(topoY, topoAltura), gap: 16 }, [
      a.logo
        ? h("img", { width: 64, height: 64, borderRadius: 999, objectFit: "cover", border: `4px solid ${PALETA.creme}` }, undefined, { src: a.logo, width: 64, height: 64 })
        : h("div", { width: 64, height: 64, borderRadius: 999, background: PALETA.preto, color: PALETA.creme, border: `4px solid ${PALETA.creme}`,
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 800 }, inicial),
      h("div", { fontSize: 40, fontWeight: 800, letterSpacing: -0.5 }, marca),
    ])] : []),
    ...(a.linha ? [h("div", { ...faixa(linhaY, linhaAltura), fontSize: tamLinha, fontWeight: 800 }, a.linha)] : []),
  ]);
}

export const LARGURA = MEDIDAS.largura;
export const ALTURA = MEDIDAS.altura;
