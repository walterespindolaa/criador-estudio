import { useEffect, useState } from "react";
import { Bell, Check, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { ehAppNativo } from "@/lib/nativo";
import { pedirPushApp } from "@/lib/pushApp";
import { enablePush, isPushEnabled, pushSupported } from "@/lib/push";
import { podePedirPushAgora } from "@/lib/pwa";
import { COR } from "@/components/onboarding/Pecas";

/* CONVITE PROS AVISOS NO FIM DO CADASTRO (Walter, 29/12/2026). O pedido de
   notificação do sistema só aparece uma vez: negou, só religa nos Ajustes. Ele
   caía solto, dias depois, sem a pessoa saber pra quê. Aqui o Cria explica
   antes ("te aviso amanhã às 9h") e só chama o pedido do sistema quando a
   pessoa toca em "Ligar avisos". Dá pra seguir sem ligar: o botão do rodapé
   não depende deste cartão.
   No app de loja pede a permissão do aparelho (uma só no iPhone, vale pros
   avisos do dia e pro push do sino). No site e no PWA liga o push da web. Onde
   não dá pra pedir (iPhone no Safari sem instalar, navegador sem suporte) ou
   já está ligado, o cartão não aparece. */
type Estado = "conferindo" | "pedir" | "ligado" | "negado" | "fora";

export function CartaoAvisos({ titulo, texto }: { titulo: string; texto: string }) {
  const { user } = useAuth();
  const [estado, setEstado] = useState<Estado>("conferindo");
  const [pedindo, setPedindo] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        if (ehAppNativo()) {
          const { LocalNotifications } = await import("@capacitor/local-notifications");
          const p = await LocalNotifications.checkPermissions();
          // Já decidiu antes (ligou ou negou): não tem o que pedir aqui.
          if (vivo) setEstado(p.display === "prompt" || p.display === "prompt-with-rationale" ? "pedir" : "fora");
          return;
        }
        if (!pushSupported() || !podePedirPushAgora() || Notification.permission === "denied" || (await isPushEnabled())) {
          if (vivo) setEstado("fora");
          return;
        }
        if (vivo) setEstado("pedir");
      } catch { if (vivo) setEstado("fora"); }
    })();
    return () => { vivo = false; };
  }, []);

  const ligar = async () => {
    if (pedindo) return;
    setPedindo(true);
    try {
      if (ehAppNativo()) {
        const { LocalNotifications } = await import("@capacitor/local-notifications");
        const p = await LocalNotifications.requestPermissions();
        // No iPhone a permissão é a mesma: já registra o aparelho pro push do sino.
        if (p.display === "granted") await pedirPushApp().catch(() => false);
        setEstado(p.display === "granted" ? "ligado" : "negado");
      } else if (user) {
        const r = await enablePush(user.id);
        setEstado(r.ok ? "ligado" : r.reason === "denied" ? "negado" : "pedir");
      }
    } catch { setEstado("pedir"); }
    setPedindo(false);
  };

  if (estado === "conferindo" || estado === "fora") return null;

  return (
    <div className="mt-2.5 flex items-center gap-3 rounded-[20px] border-2 px-3.5 py-3" style={{ background: COR.papel, borderColor: estado === "ligado" ? COR.verde : COR.borda }}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px]" style={{ background: COR.amarelo }}>
        <Bell className="h-[18px] w-[18px]" strokeWidth={2.4} />
      </span>
      <p className="m-0 min-w-0 flex-1 text-[0.8125rem] leading-snug">
        <b className="font-display">{estado === "ligado" ? "Avisos ligados" : titulo}</b>
        <span className="block" style={{ color: COR.apagado }}>
          {estado === "negado" ? "Ficou desligado. Dá pra ligar depois, em Configurações." : texto}
        </span>
      </p>
      {estado === "pedir" && (
        <button type="button" onClick={() => void ligar()} disabled={pedindo}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 font-display text-sm font-bold disabled:opacity-60"
          style={{ background: COR.tinta, color: COR.papel }}>
          {pedindo && <Loader2 className="h-4 w-4 animate-spin" />} Ligar avisos
        </button>
      )}
      {estado === "ligado" && (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: COR.verde }}>
          <Check className="h-4 w-4 text-white" strokeWidth={3.5} />
        </span>
      )}
    </div>
  );
}
