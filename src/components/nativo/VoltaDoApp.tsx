import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ehAppNativo } from "@/lib/nativo";
import { tratarVoltaDoApp } from "@/lib/oauthNativo";

/* Escuta o aparelho reabrindo o Cria por um endereço do app (26/11/2026), hoje
   só a volta do Google. Fora do app não faz nada. */
export function VoltaDoApp() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!ehAppNativo()) return;
    let tirar: (() => void) | undefined;
    let vivo = true;
    import("@capacitor/app").then(({ App }) => {
      const h = App.addListener("appUrlOpen", ({ url }) => {
        void tratarVoltaDoApp(url).then((destino) => { if (destino && vivo) navigate(destino, { replace: true }); });
      });
      tirar = () => { void h.then((x) => x.remove()); };
      if (!vivo) tirar();
    }).catch(() => { /* fora do app o plugin não existe */ });
    return () => { vivo = false; tirar?.(); };
  }, [navigate]);
  return null;
}
