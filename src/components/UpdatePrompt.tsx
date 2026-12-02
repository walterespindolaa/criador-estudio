import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { mudancasNaFila } from "@/lib/filaDeMudancas";

/* ═══════════════════════════════════════════════════════════════════════════
   ATUALIZAÇÃO AUTOMÁTICA E SILENCIOSA

   Antes isto abria um card feio "Nova versão disponível / Atualizar" e ficava
   esperando a pessoa clicar. Ela não sabe o que é "versão", e o popup atrapalha.

   Agora é invisível: quando o service worker instala uma versão nova (ele já
   ativa sozinho, via skipWaiting no sw.js), a gente recarrega SÓ quando o app
   volta do segundo plano depois de 60 s fora e não tem nada sendo digitado. Assim a pessoa nunca vê o
   processo e nunca perde o que estava escrevendo, ela só abre o app e ele já
   está atualizado.
   ═══════════════════════════════════════════════════════════════════════════ */
/** Tempo mínimo entre uma troca de versão e outra ao mudar de tela: em dia de
 *  vários deploys, a pessoa não pega um carregamento atrás do outro. */
const INTERVALO_MIN_MS = 30 * 60 * 1000;

export function UpdatePrompt() {
  const novaVersao = useRef(false);
  const abertoEm = useRef(Date.now());
  const { pathname } = useLocation();
  const qc = useQueryClient();
  const telaAnterior = useRef(pathname);

  /* APP ABERTO O DIA TODO (Gabriela, 02/12/2026: "acabei de extrair de novo,
     ainda ta igual"). No aplicativo do computador a janela quase nunca fica
     "escondida" pro navegador (basta um pedaço aparecer atrás das outras), então
     a troca na volta do segundo plano não acontecia: ela gerou o PDF às 13h52
     com a versão do dia anterior, e a correção estava no ar desde as 8h. Agora a
     versão nova também entra quando a pessoa MUDA DE TELA, que já é um momento
     de carregar. Nunca com arquivo subindo, sem internet ou alteração na fila. */
  useEffect(() => {
    if (telaAnterior.current === pathname) return;
    telaAnterior.current = pathname;
    if (!novaVersao.current || Date.now() - abertoEm.current < INTERVALO_MIN_MS) return;
    // Espera 1,5 s: a tela que saiu pode estar terminando de salvar um rascunho.
    const t = window.setTimeout(() => {
      const el = document.activeElement as HTMLElement | null;
      const digitando = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      const ocupado = digitando || !!document.querySelector('[role="dialog"]') || !navigator.onLine
        || mudancasNaFila() > 0 || qc.isMutating() > 0 || /\benvio-/.test(document.documentElement.className);
      if (ocupado) return; // tenta de novo na próxima troca de tela
      novaVersao.current = false;
      window.location.reload();
    }, 1500);
    return () => window.clearTimeout(t);
  }, [pathname, qc]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    let interval: ReturnType<typeof setInterval> | undefined;

    // Nunca recarrega no meio de uma edição: se há um campo em foco (post,
    // legenda, comentário), esperamos. Perder texto pra "atualizar" é o pior
    // dos mundos.
    const podeRecarregar = () => {
      const el = document.activeElement;
      const digitando = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || (el as HTMLElement).isContentEditable);
      return !digitando;
    };

    /* SÓ NA VOLTA, NUNCA NA CARA DA PESSOA (Walter, 30/11/2026: "o sistema
       volta e meia da umas quebras e carrega de novo, isso é uma pessima
       experiencia"). Antes, a versão nova recarregava a tela assim que
       instalava, com a pessoa olhando (bastava não estar digitando). Em dia de
       vários deploys, isso era um recarregamento atrás do outro. Agora só
       recarrega quando o app volta do segundo plano depois de pelo menos 60 s
       fora (ela nem vê), ou no próximo abrir do app. */
    let escondidoDesde: number | null = null;
    const recarregarSePuder = () => {
      if (document.visibilityState === "hidden") { escondidoDesde = Date.now(); return; }
      const ficouFora = escondidoDesde != null && Date.now() - escondidoDesde >= 60_000;
      escondidoDesde = null;
      if (!novaVersao.current || !ficouFora) return;
      if (!podeRecarregar()) return;
      novaVersao.current = false;
      window.location.reload();
    };

    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        // Procura versão nova de hora em hora e sempre que o app ganha foco.
        interval = setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            // Instalou uma versão nova por cima de uma que já rodava.
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              // Fica pronta e espera a pessoa sair e voltar (ver recarregarSePuder).
              novaVersao.current = true;
            }
          });
        });
      })
      .catch(() => {});

    // Quando o app volta pro foco, aproveita pra checar update e aplicar o que já baixou.
    const onFocus = () => {
      navigator.serviceWorker.getRegistration().then((r) => r?.update().catch(() => {}));
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", recarregarSePuder);

    return () => {
      if (interval) clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", recarregarSePuder);
    };
  }, []);

  return null;
}
