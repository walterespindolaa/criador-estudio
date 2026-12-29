import { useEffect, useState } from "react";
import { Bell, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { estadoDosAvisos, ligarAvisos } from "@/lib/conviteAvisos";
import { useProfile } from "@/hooks/useProfile";
import { useSouParceiro } from "@/hooks/useParceiro";

/* TEXTO POR PAPEL (Walter, 29/12/2026). O convite prometia "leads, aprovações
   de cliente" pra todo mundo. Criador não tem cliente pra aprovar e prestador
   não recebe lead: cada um lê o que de fato vai chegar no aparelho dele. */
const TEXTO = {
  criador: { convite: "O post do dia, a hora boa de postar e o aviso de quando ele sair.", ligou: "Avisos ligados. Te aviso do post do dia e de quando ele sair." },
  social: { convite: "Cliente aprovou, pediu ajuste ou comentou, lead novo e entrega de parceiro.", ligou: "Avisos ligados. Te aviso de aprovação, ajuste, lead e entrega." },
  parceiro: { convite: "Demanda nova, pedido de ajuste, prazo e cachê pago.", ligou: "Avisos ligados. Te aviso de demanda nova, ajuste, prazo e cachê." },
} as const;

const COUNT_KEY = "push_nudge_count";
const DISMISS_KEY = "push_nudge_dismissed";
const SESSION_KEY = "push_nudge_counted";
const MAX_SHOWS = 3;

/**
 * Banner discreto que aparece no topo do conteúdo nas 3 primeiras vezes que a
 * pessoa entra no app SEM ter ativado as notificações. Some quando ela ativa
 * ou fecha. Conta uma vez por sessão (não a cada re-render).
 */
export function NotificationNudge() {
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const { profile } = useProfile();
  const { data: souParceiro } = useSouParceiro();
  const tipo = (profile as { account_type?: string | null } | null)?.account_type;
  // Prestador puro primeiro: ele também entra pela área da social mídia.
  const papel = tipo === "parceiro" || (souParceiro && tipo !== "manager") ? "parceiro" : tipo === "manager" ? "social" : "criador";
  const texto = TEXTO[papel];

  useEffect(() => {
    let active = true;
    (async () => {
      if (localStorage.getItem(DISMISS_KEY) === "1") return;
      /* NÃO NA PRIMEIRA SESSÃO (Walter, 26/11/2026). Quem acabou de sair do
         onboarding já tem os Primeiros passos pra ler, e o pedido de aviso
         caía por cima, antes de a pessoa saber pra que serve. Essa sessão nem
         conta nas 3 vezes: o pedido começa na próxima visita. */
      try { if (sessionStorage.getItem("cria.tour-adiado") === "1") return; } catch { /* ok */ }
      /* Walter, 29/12/2026: o banner só existia pro push da web, então dentro
         do app de loja ninguém era convidado depois do cadastro (o pedido caía
         sozinho ao abrir, sem explicação). Agora o estado vem de um lugar só
         (lib/conviteAvisos) e vale pro app, pro PWA e pro navegador.
         "fora" cobre o iPhone em aba: lá a Apple só libera aviso pro app
         instalado, e quem fala é o InstallPrompt, que ensina a instalar antes. */
      if ((await estadoDosAvisos()) !== "pedir") return;

      let count = parseInt(localStorage.getItem(COUNT_KEY) || "0", 10);
      // conta só uma vez por sessão (aba aberta)
      if (!sessionStorage.getItem(SESSION_KEY)) {
        sessionStorage.setItem(SESSION_KEY, "1");
        count += 1;
        localStorage.setItem(COUNT_KEY, String(count));
      }
      if (count <= MAX_SHOWS && active) setShow(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setShow(false);
  };

  const activate = async () => {
    if (!user || busy) return;
    setBusy(true);
    try {
      const res = await ligarAvisos(user.id);
      if (res.ok) {
        toast.success(texto.ligou);
        localStorage.setItem(DISMISS_KEY, "1");
        setShow(false);
      } else if (res.motivo === "negado") {
        toast.error("Permissão negada. Pra ligar depois, abra os ajustes do aparelho, na parte de notificações do Cria.");
        // Negou no sistema: o banner não tem mais o que pedir.
        localStorage.setItem(DISMISS_KEY, "1");
        setShow(false);
      } else if (res.motivo === "sem_suporte") {
        toast.error("Este navegador não suporta notificações.");
      } else if (res.motivo === "sw_timeout") {
        toast.error("Demorou pra preparar os avisos. Recarrega a página e tenta de novo.");
      } else {
        toast.error("Não deu pra ligar agora. Tenta de novo.");
      }
    } catch (e) {
      console.error("activate push failed", e);
      toast.error("Não deu pra ligar os avisos. Tenta de novo.");
    } finally {
      setBusy(false);
    }
  };

  if (!show) return null;

  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
        <Bell className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-body font-semibold text-foreground">Ligue os avisos</p>
        <p className="text-xs font-body text-muted-foreground">
          {texto.convite}
        </p>
      </div>
      <button
        type="button"
        onClick={activate}
        disabled={busy}
        className="shrink-0 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
      >
        {busy ? "Ligando…" : "Ligar"}
      </button>
      <button
        type="button"
        onClick={dismiss}
        className="shrink-0 rounded-lg p-1 text-muted-foreground/60 transition hover:text-foreground"
        aria-label="Dispensar"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
