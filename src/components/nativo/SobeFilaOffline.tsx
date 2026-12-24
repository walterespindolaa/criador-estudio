import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { ehAppNativo } from "@/lib/nativo";
import { subirFila } from "@/lib/filaOffline";

/* Sobe as ideias guardadas sem internet (lib/filaOffline) ao abrir o app, ao
   voltar pra ele e quando a internet volta. Fora do app não faz nada. */
export function SobeFilaOffline() {
  const { user } = useAuth();
  const qc = useQueryClient();
  useEffect(() => {
    if (!ehAppNativo() || !user) return;
    let rodando = false;
    const subir = async () => {
      if (rodando) return;
      rodando = true;
      try {
        const n = await subirFila();
        if (n > 0) {
          void qc.invalidateQueries({ queryKey: ["ideas"] });
          toast.success(n === 1 ? "A ideia que você guardou sem internet subiu." : `${n} ideias guardadas sem internet subiram.`);
        }
      } finally { rodando = false; }
    };
    void subir();
    window.addEventListener("online", subir);
    const tirar: (() => void)[] = [() => window.removeEventListener("online", subir)];
    import("@capacitor/app").then(({ App }) => {
      const h = App.addListener("resume", () => { void subir(); });
      tirar.push(() => { void h.then((x) => x.remove()); });
    }).catch(() => {});
    return () => tirar.forEach((t) => t());
  }, [user, qc]);
  return null;
}
