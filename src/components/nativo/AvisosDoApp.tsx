import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { plataformaDoApp } from "@/lib/nativo";
import { pedirPushApp } from "@/lib/pushApp";

/* AVISOS NO APP DE LOJA (27/11/2026). O cartão de notificações do site ensina a
   "Adicionar à Tela de Início" (push da web no iPhone). Dentro do app isso é
   errado: os avisos do dia (post de hoje, aprovação esperando) saem do próprio
   aparelho, pelo AvisosDoDia. Aqui só mostra se a permissão está ligada e pede
   quando ainda dá pra pedir; negada, só o sistema religa. */
type Estado = "carregando" | "ligado" | "pedir" | "negado";

export function AvisosDoApp() {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [pedindo, setPedindo] = useState(false);

  const ler = async () => {
    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      const p = await LocalNotifications.checkPermissions();
      setEstado(p.display === "granted" ? "ligado" : p.display === "denied" ? "negado" : "pedir");
    } catch { setEstado("negado"); }
  };
  useEffect(() => { void ler(); }, []);

  const pedir = async () => {
    setPedindo(true);
    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      await LocalNotifications.requestPermissions();
      // No iPhone a permissão é uma só: já registra o aparelho pro push do sino.
      await pedirPushApp();
    } catch { /* segue pro estado que o sistema disser */ }
    await ler();
    setPedindo(false);
  };

  // Walter, 29/12/2026: no Android ainda não há push do servidor (falta o
  // Firebase), só os avisos que o próprio aparelho agenda. O texto prometia
  // "tudo que chega no sino" e não entregava.
  const oQueAvisa = plataformaDoApp() === "android"
    ? "O Cria avisa do post de hoje e do que espera aprovação."
    : "O Cria avisa do post de hoje, do que espera aprovação e de tudo que chega no sino.";
  const ajustes = plataformaDoApp() === "android" ? "Configurações do Android, em Apps, Cria, Notificações" : "Ajustes do iPhone, em Cria, Notificações";

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start gap-2.5">
        {estado === "ligado" ? <Bell className="h-4 w-4 text-primary shrink-0 mt-0.5" /> : <BellOff className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />}
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-display font-bold text-foreground">Avisos do dia</p>
          <p className="text-[12.5px] font-body text-muted-foreground leading-relaxed mt-1">
            {estado === "ligado" && `Ligados. ${oQueAvisa}`}
            {estado === "pedir" && oQueAvisa}
            {estado === "negado" && `Desligados. Pra ligar, abra ${ajustes}.`}
            {estado === "carregando" && "Conferindo..."}
          </p>
          {estado === "pedir" && (
            <Button size="sm" className="mt-3" onClick={() => void pedir()} disabled={pedindo}>
              {pedindo && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />} Ligar avisos
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
