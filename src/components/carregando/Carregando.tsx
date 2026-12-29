import { useLayoutEffect } from "react";
import { telaCheiaEntrou } from "./abertura";

type Props = {
  /** tela: ocupa a tela toda (abertura, guarda de rota).
   *  secao: área de conteúdo, entre uma página e outra.
   *  linha: pedaço pequeno (um card, uma aba). */
  tamanho?: "tela" | "secao" | "linha";
  label?: string;
};

/* CARREGANDO DO CRIA (Walter, 29/12/2026: "se não dá pra ser mais bonita e
   animada, mas sempre priorizando usabilidade, interface e rapidez").

   A logo oficial (só a escrita, laranja) respira e três bolinhas nas cores da
   marca quicam embaixo. O desenho e a animação são CSS puro e moram no <style>
   do index.html, pra abertura e este componente serem a MESMA coisa e não
   custarem nada no pacote. A logo é o arquivo de sempre (/logo-cria.png) usado
   como máscara: um arquivo só serve pro claro, pro escuro e pro laranja do app
   de loja.

   "secao" e "linha" só aparecem depois de 200 ms (animation-delay no CSS):
   carga rápida não pisca nada na tela. "tela" aparece na hora, porque continua
   a abertura do index.html sem emenda. */
export function Carregando({ tamanho = "tela", label }: Props) {
  // Tela cheia segura a abertura do index.html por cima (ver abertura.ts).
  useLayoutEffect(() => (tamanho === "tela" ? telaCheiaEntrou() : undefined), [tamanho]);

  return (
    <div className={`cc cc-${tamanho}`} role="status" aria-label={label ?? "Carregando"}>
      <div className="cc-miolo">
        <span className="cc-logo" />
        <span className="cc-pontos" aria-hidden="true"><i /><i /><i /></span>
      </div>
      {label && <p className="cc-texto">{label}</p>}
    </div>
  );
}
