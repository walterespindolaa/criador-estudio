import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ehAppNativo, plataformaDoApp } from "@/lib/nativo";
import { tratarVoltaDoApp } from "@/lib/oauthNativo";
import { rotaDoAtalho } from "@/lib/atalhosNativos";
import { useVoltaDaConexao } from "@/hooks/usePublicarRedes";

/* Escuta o aparelho reabrindo o Cria por um endereço do app (26/11/2026): a
   volta do Google e os atalhos (ícone, Siri, app Atalhos, Android). Um ouvinte
   só, porque o endereço que abriu o app fechado é entregue uma vez, pro
   primeiro que escutar. Fora do app não faz nada. */
export function VoltaDoApp() {
  const navigate = useNavigate();
  // Volta do login de uma rede (Walter, 29/12/2026): termina a conexão e avisa
  // o resultado em qualquer tela. Vale no site também, por isso fica antes da
  // trava "só no app" abaixo; este é o único componente montado no app inteiro.
  useVoltaDaConexao();
  useEffect(() => {
    if (!ehAppNativo()) return;
    let tirar: (() => void) | undefined;
    let vivo = true;
    import("@capacitor/app").then(({ App }) => {
      const h = App.addListener("appUrlOpen", ({ url }) => {
        void (async () => {
          const atalho = await rotaDoAtalho(url);
          if (atalho) { if (vivo) navigate(atalho); return; }
          const destino = await tratarVoltaDoApp(url);
          if (destino && vivo) navigate(destino, { replace: true });
        })();
      });
      tirar = () => { void h.then((x) => x.remove()); };
      // Android com o app fechado: o atalho e o widget chegam como endereço de
      // abertura. Walter, 29/12/2026: a volta do Google também, quando o
      // Android matou o app enquanto a pessoa escolhia a conta (antes o login
      // se perdia e ela caía de novo na tela de entrar).
      let tirarVoltar: (() => void) | undefined;
      if (plataformaDoApp() === "android") {
        void App.getLaunchUrl().then(async (r) => {
          if (!r?.url) return;
          const atalho = await rotaDoAtalho(r.url);
          if (atalho) { if (vivo) navigate(atalho); return; }
          const destino = await tratarVoltaDoApp(r.url);
          if (destino && vivo) navigate(destino, { replace: true });
        }).catch(() => {});
        // Botão voltar do Android (Walter, 29/12/2026). O padrão do Capacitor
        // só volta o histórico: não fechava janela, folha nem menu, e na
        // primeira tela não fazia nada. Agora: fecha o que estiver aberto por
        // cima (Esc, que é como o Radix fecha), senão volta, senão minimiza.
        const v = App.addListener("backButton", ({ canGoBack }) => {
          const aberto = document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [data-vaul-drawer][data-state="open"]');
          if (aberto) {
            document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            return;
          }
          if (canGoBack) window.history.back();
          else void App.minimizeApp();
        });
        tirarVoltar = () => { void v.then((x) => x.remove()); };
      }
      const tirarUrl = tirar;
      tirar = () => { tirarUrl?.(); tirarVoltar?.(); };
      if (!vivo) tirar();
    }).catch(() => { /* fora do app o plugin não existe */ });
    return () => { vivo = false; tirar?.(); };
  }, [navigate]);
  return null;
}
