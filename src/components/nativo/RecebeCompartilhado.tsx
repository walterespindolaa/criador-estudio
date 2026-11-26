import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ehAppNativo } from "@/lib/nativo";
import { buscarCompartilhado, ouvirCompartilhado, temPacote } from "@/lib/compartilhadoNativo";
import { useAuth } from "@/contexts/AuthContext";

/* Confere se chegou algo pelo Compartilhar (26/11/2026): ao abrir o app, ao
   voltar pra ele, quando a extensão do iPhone reabre o Cria e quando o Android
   avisa. Se chegou, leva pra Ideias, onde o cartão "Você compartilhou isto com
   o Cria" mostra e salva. Deslogada, espera o login. Fora do app não faz nada. */
export function RecebeCompartilhado() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Chegou com a pessoa deslogada: o pacote espera o login e aí abre Ideias.
  useEffect(() => {
    if (ehAppNativo() && user && temPacote()) navigate("/app/ideias?compartilhado=1");
  }, [user, navigate]);
  useEffect(() => {
    if (!ehAppNativo()) return;
    let vivo = true;
    const conferir = () => {
      void buscarCompartilhado().then((tem) => {
        if (tem && vivo) navigate("/app/ideias?compartilhado=1");
      });
    };
    conferir();
    const tirar: (() => void)[] = [];
    void ouvirCompartilhado(conferir).then((t) => tirar.push(t));
    import("@capacitor/app").then(({ App }) => {
      const a = App.addListener("resume", conferir);
      const b = App.addListener("appUrlOpen", ({ url }) => { if (/\/\/compartilhar/.test(url)) conferir(); });
      tirar.push(() => { void a.then((h) => h.remove()); void b.then((h) => h.remove()); });
    }).catch(() => {});
    return () => { vivo = false; tirar.forEach((t) => t()); };
  }, [navigate]);
  return null;
}
