import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { definirTrocaPendente, reactMontou } from "./abertura";
import { telaTrocou } from "./telas";

/* TROCA DE TELA SEM LOGO NO MEIO (Walter, 29/12/2026: "precisa ser todo
   aplicativo RÁPIDO e FLUIDO, sem travas").

   O roteador já troca de tela como transição: enquanto o arquivo da próxima
   tela não chega, a tela atual CONTINUA na tela (nada de logo no meio). O que
   faltava era o sinal de que o toque valeu quando a rede demora: sem ele a
   pessoa toca de novo achando que travou. Esta barrinha fina no topo aparece
   só se a troca passar de 200 ms; troca rápida não mostra nada.

   Como saber que há troca pendente sem mexer em cada link: o roteador muda o
   endereço do navegador NA HORA e só depois pinta. Endereço do navegador
   diferente do endereço pintado = troca em andamento. */

const AVISO = "cria:endereco";

// Uma vez só: pushState e replaceState passam a avisar quando o endereço muda.
if (typeof window !== "undefined" && !(window as Window & { __criaEndereco?: boolean }).__criaEndereco) {
  (window as Window & { __criaEndereco?: boolean }).__criaEndereco = true;
  for (const nome of ["pushState", "replaceState"] as const) {
    const original = window.history[nome];
    window.history[nome] = function (this: History, ...args: Parameters<History["pushState"]>) {
      const r = original.apply(this, args);
      window.dispatchEvent(new Event(AVISO));
      return r;
    };
  }
  window.addEventListener("popstate", () => window.dispatchEvent(new Event(AVISO)));
}

const ATRASO_MS = 200;
// Se algo fora do roteador mudar o endereço, a barra não pode ficar pra sempre.
const TETO_MS = 10_000;

export function BarraDeTroca() {
  const { pathname } = useLocation();
  const pintado = useRef(pathname);
  const [visivel, setVisivel] = useState(false);
  const relogio = useRef<ReturnType<typeof setTimeout>>();
  const teto = useRef<ReturnType<typeof setTimeout>>();

  // A tela nova pintou: some a barra, libera a abertura e agenda a pré-carga.
  useLayoutEffect(() => {
    pintado.current = pathname;
    if (relogio.current) clearTimeout(relogio.current);
    setVisivel(false);
    definirTrocaPendente(window.location.pathname !== pathname);
    telaTrocou();
    // Guarda a casca em uso: na próxima abertura o main.tsx já baixa a certa.
    try {
      if (pathname.startsWith("/socialmidia")) localStorage.setItem("cria.ultima_casca", "socialmidia");
      else if (pathname.startsWith("/app")) localStorage.setItem("cria.ultima_casca", "app");
    } catch { /* sem localStorage, a abertura usa o palpite padrão */ }
  }, [pathname]);

  useEffect(() => {
    // Primeira árvore no ar: a abertura do index.html já pode sair quando der.
    reactMontou();
    const aoMudar = () => {
      const pendente = window.location.pathname !== pintado.current;
      definirTrocaPendente(pendente);
      if (relogio.current) clearTimeout(relogio.current);
      if (!pendente) { setVisivel(false); return; }
      relogio.current = setTimeout(() => {
        if (window.location.pathname !== pintado.current) setVisivel(true);
      }, ATRASO_MS);
      if (teto.current) clearTimeout(teto.current);
      teto.current = setTimeout(() => { setVisivel(false); definirTrocaPendente(false); }, TETO_MS);
    };
    window.addEventListener(AVISO, aoMudar);
    return () => {
      window.removeEventListener(AVISO, aoMudar);
      if (relogio.current) clearTimeout(relogio.current);
      if (teto.current) clearTimeout(teto.current);
    };
  }, []);

  if (!visivel) return null;
  return <div className="cc-barra" role="progressbar" aria-label="Abrindo a tela"><i /></div>;
}
