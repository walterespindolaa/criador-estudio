import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ehAppNativo } from "@/lib/nativo";
import { tratarVoltaDoApp } from "@/lib/oauthNativo";
import { rotaDoAtalho } from "@/lib/atalhosNativos";

/* Escuta o aparelho reabrindo o Cria por um endereço do app (26/11/2026): a
   volta do Google e os atalhos (ícone, Siri, app Atalhos, Android). Um ouvinte
   só, porque o endereço que abriu o app fechado é entregue uma vez, pro
   primeiro que escutar. Fora do app não faz nada. */
export function VoltaDoApp() {
  const navigate = useNavigate();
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
      if (!vivo) tirar();
    }).catch(() => { /* fora do app o plugin não existe */ });
    return () => { vivo = false; tirar?.(); };
  }, [navigate]);
  return null;
}
