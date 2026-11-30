import { useEffect } from "react";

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
export function UpdatePrompt() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    let novaVersaoPronta = false;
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
      if (!novaVersaoPronta || !ficouFora) return;
      if (!podeRecarregar()) return;
      novaVersaoPronta = false;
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
              novaVersaoPronta = true;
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
