import { toast } from "sonner";
import { useCollabs, COLLAB_STATUS_LABEL, type CollabStatus, type CollabWithDeliverables } from "@/hooks/useCollabs";
import { useCreateFinRecord } from "@/hooks/useFinance";
import { useModules } from "@/hooks/useModules";
import { hojeBR } from "@/lib/date-br";

/* AÇÕES DE UM TOQUE DAS COLLABS (Walter, 29/12/2026). Mover de etapa e marcar
   como pago estavam escritos três vezes (painel, formulário e arrastar), cada um
   de um jeito: arrastar pra "Pago" não lançava no Cria Caixa e o formulário
   usava a data em UTC (depois das 21h caía no dia seguinte). Agora é um lugar
   só, e todo movimento tem Desfazer. */
export function useCollabAcoes() {
  const { updateCollab } = useCollabs();
  const { modules } = useModules();
  const createFin = useCreateFinRecord();
  const temCaixa = modules.some((m) => m.code === "financeiro" && m.status === "active");

  const voltar = (c: CollabWithDeliverables) =>
    updateCollab.mutate({ id: c.id, status: c.status, updated_at: c.updated_at, _quieto: true });

  const mover = (c: CollabWithDeliverables, para: CollabStatus) => {
    if (para === c.status) return;
    if (para === "pago") { void receber(c); return; }
    updateCollab.mutate({ id: c.id, status: para, _quieto: true }, {
      onSuccess: () => toast.success(`${c.brand}: ${COLLAB_STATUS_LABEL[para]}`, {
        action: { label: "Desfazer", onClick: () => voltar(c) },
      }),
    });
  };

  const receber = async (c: CollabWithDeliverables) => {
    if (c.status === "pago") return;
    try {
      await updateCollab.mutateAsync({ id: c.id, status: "pago", _quieto: true });
    } catch { return; /* o aviso de erro já saiu no hook */ }
    let lancou = false;
    if (temCaixa && (c.value ?? 0) > 0) {
      try {
        await createFin.mutateAsync({
          type: "entrada", context: "pf", category: "Collabs",
          description: `Publi · ${c.brand}`, amount: c.value ?? 0,
          status: "pago", payment_method: "Pix", date: hojeBR(),
        });
        lancou = true;
      } catch { /* a collab já ficou paga; o lançamento a pessoa refaz no Caixa */ }
    }
    // Com lançamento no Caixa não tem Desfazer: voltar a etapa deixaria a entrada sobrando lá.
    toast.success(lancou ? `${c.brand}: recebido e lançado no Cria Caixa.` : `${c.brand}: recebido.`,
      lancou ? undefined : { action: { label: "Desfazer", onClick: () => voltar(c) } });
  };

  const arquivar = (c: CollabWithDeliverables) => {
    updateCollab.mutate({ id: c.id, archived: !c.archived, _quieto: true }, {
      onSuccess: () => toast.success(c.archived ? `${c.brand} voltou pro funil.` : `${c.brand} arquivada.`, {
        action: { label: "Desfazer", onClick: () => updateCollab.mutate({ id: c.id, archived: c.archived, _quieto: true }) },
      }),
    });
  };

  return { mover, receber, arquivar, temCaixa };
}
