/* COPIAR E COMPARTILHAR QUE FUNCIONAM NO APP DE LOJA (Walter, 29/12/2026,
   lapidada do Media Kit e da Biblioteca: "copiar que não faz nada no app").
   O navigator.clipboard some ou recusa em três casos reais: WebView antigo do
   Android, página sem foco logo depois de um await e iPhone com o gesto já
   gasto. Aqui a ordem é: área de transferência nova, depois o jeito antigo
   (campo escondido + execCommand), e só então diz que não deu. Compartilhar:
   no app de loja abre a folha nativa (plugin importado sob demanda, como em
   salvarArquivo.ts); no navegador usa o compartilhar dele; sem nenhum dos
   dois, copia o link. */
import { dentroDoAppDeLoja } from "@/lib/salvarArquivo";

function copiarDoJeitoAntigo(texto: string): boolean {
  if (typeof document === "undefined") return false;
  const campo = document.createElement("textarea");
  campo.value = texto;
  campo.setAttribute("readonly", "");
  // Fora da tela e com 16px: o iPhone não dá zoom nem rola a página.
  campo.style.cssText = "position:fixed;top:0;left:-9999px;font-size:16px;opacity:0";
  document.body.appendChild(campo);
  const ativo = document.activeElement as HTMLElement | null;
  try {
    campo.select();
    campo.setSelectionRange(0, texto.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    campo.remove();
    ativo?.focus?.({ preventScroll: true });
  }
}

/** Copia o texto. Devolve se copiou de verdade (pra tela só dizer "Copiado" quando é verdade). */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch { /* cai pro jeito antigo */ }
  return copiarDoJeitoAntigo(texto);
}

const cancelou = (e: unknown) =>
  (e as { name?: string })?.name === "AbortError" || /cancel/i.test(String((e as { message?: string })?.message ?? ""));

export type ResultadoCompartilhar = "compartilhou" | "copiou" | "cancelou" | "falhou";

/** Abre a folha de compartilhar com um link. Sem folha, copia o link. */
export async function compartilharLink(o: { titulo: string; texto?: string; url: string }): Promise<ResultadoCompartilhar> {
  if (dentroDoAppDeLoja()) {
    try {
      const { Share } = await import("@capacitor/share");
      await Share.share({ title: o.titulo, text: o.texto, url: o.url, dialogTitle: o.titulo });
      return "compartilhou";
    } catch (e) {
      if (cancelou(e)) return "cancelou";
    }
  }
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: o.titulo, text: o.texto, url: o.url });
      return "compartilhou";
    } catch (e) {
      if (cancelou(e)) return "cancelou";
    }
  }
  return (await copiarTexto(o.url)) ? "copiou" : "falhou";
}
