import { useEffect, useState } from "react";

/* TABLET x COMPUTADOR (Walter, 29/11/2026, plano do app: iPad na 1ª versão).
   De 768 a 1279px (iPad em pé e deitado, tela dividida larga) o menu lateral
   aberto fica POR CIMA do conteúdo e fecha ao tocar fora; só a partir de
   1280px "fixar o menu" empurra o conteúdo, como no computador. */
export const LARGURA_COMPUTADOR = 1280;

export function useTelaLarga(min = LARGURA_COMPUTADOR): boolean {
  const consulta = `(min-width: ${min}px)`;
  const [larga, setLarga] = useState(() => typeof window !== "undefined" && window.matchMedia(consulta).matches);
  useEffect(() => {
    const mql = window.matchMedia(consulta);
    const mudou = () => setLarga(mql.matches);
    mudou();
    mql.addEventListener("change", mudou);
    return () => mql.removeEventListener("change", mudou);
  }, [consulta]);
  return larga;
}
