import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveAccount } from "@/contexts/AccountContext";
import { toast } from "sonner";

export type CollabStatus = "lead" | "negociando" | "fechado" | "entregue" | "pago";
export const COLLAB_STATUSES: CollabStatus[] = ["lead", "negociando", "fechado", "entregue", "pago"];
export const COLLAB_STATUS_LABEL: Record<CollabStatus, string> = {
  lead: "Lead", negociando: "Negociando", fechado: "Fechado", entregue: "Entregue", pago: "Pago",
};

export type ProposalStatus = "none" | "enviada" | "vista" | "aceita" | "recusada" | "ajuste";
export const PROPOSAL_LABEL: Record<ProposalStatus, string> = {
  none: "Sem orçamento", enviada: "Enviada", vista: "Vista",
  aceita: "Aceita", recusada: "Recusada", ajuste: "Ajuste pedido",
};
export type Collab = {
  id: string;
  user_id: string;
  brand: string;
  contact: string | null;
  value: number | null;
  status: CollabStatus;
  deadline: string | null;
  objective: string | null;
  briefing_url: string | null;
  notes: string | null;
  archived: boolean;
  proposal_token: string | null;
  proposal_status: "none" | "enviada" | "vista" | "aceita" | "recusada" | "ajuste";
  proposal_terms: string | null;
  proposal_valid_until: string | null;
  proposal_sent_at: string | null;
  proposal_viewed_at: string | null;
  proposal_responded_at: string | null;
  proposal_client_comment: string | null;
  proposal_decline_reason: string | null;
  proposal_decline_note: string | null;
  created_at: string;
  updated_at: string;
};

export type CollabDeliverable = {
  id: string;
  collab_id: string;
  user_id: string;
  label: string;
  format: string | null;
  published: boolean;
  published_at: string | null;
  post_id: string | null;
  sort_order: number;
  created_at: string;
};

export type CollabWithDeliverables = Collab & {
  deliverables: CollabDeliverable[];
  total: number;
  done: number;
  /** Só no cache, durante uma mudança otimista (ver updateCollab). */
  _etapaAntes?: CollabStatus;
};

export type CollabInput = {
  brand: string;
  contact?: string | null;
  value?: number | null;
  status?: CollabStatus;
  deadline?: string | null;
  objective?: string | null;
  briefing_url?: string | null;
  notes?: string | null;
};

export type DeliverableInput = {
  collab_id: string;
  label: string;
  format?: string | null;
  sort_order?: number;
};

// types.ts não tem collabs/collab_deliverables, cast (padrão useBioLeads/usePartner).
type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;

export function useCollabs() {
  const { user } = useAuth();
  /* DONO DA COLLAB = A CONTA ABERTA (18/10/2026, "Meu perfil"). Era sempre quem
     estava logado: a social mídia abrindo o próprio perfil (ou uma cliente) via
     as collabs DELA, e o que criava ia pra conta errada. Agora é a conta ativa;
     o banco só deixa a dona do perfil próprio mexer (policy perfil_proprio_tudo). */
  const { activeAccountId } = useActiveAccount();
  const dono = activeAccountId ?? user?.id ?? null;
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["collabs"] });

  const query = useQuery({
    queryKey: ["collabs", dono],
    enabled: !!dono,
    queryFn: async (): Promise<CollabWithDeliverables[]> => {
      const [c, d] = await Promise.all([
        sbFrom("collabs").select("*").eq("user_id", dono!).order("created_at", { ascending: false }),
        sbFrom("collab_deliverables").select("*").eq("user_id", dono!).order("sort_order", { ascending: true }),
      ]);
      if (c.error) throw c.error;
      if (d.error) throw d.error;
      const collabs = (c.data ?? []) as Collab[];
      const delivs = (d.data ?? []) as CollabDeliverable[];
      return collabs.map((col) => {
        const ds = delivs.filter((x) => x.collab_id === col.id);
        return { ...col, deliverables: ds, total: ds.length, done: ds.filter((x) => x.published).length };
      });
    },
  });

  const createCollab = useMutation({
    mutationFn: async (input: CollabInput) => {
      if (!user) throw new Error("no user");
      const { data, error } = await sbFrom("collabs")
        .insert({ ...input, user_id: dono ?? user.id } as never)
        .select().single();
      if (error) throw error;
      return data as Collab;
    },
    onSuccess: () => { invalidate(); toast.success("Collab criada."); },
    onError: () => toast.error("Erro ao criar collab."),
  });

  /* Walter, 29/12/2026 (lapidada das Collabs):
     1. a tela muda NA HORA (cache otimista) e volta se o banco recusar: mover de
        etapa no celular esperava a rede e parecia travado;
     2. updated_at só anda quando a ETAPA muda. Ele é a data usada em "pago em",
        "fechado no mês" e no histórico por mês; antes, arquivar ou corrigir uma
        nota de uma collab paga em outubro jogava o dinheiro pra dezembro;
     3. `_quieto` cala o aviso padrão quando quem chama mostra o próprio (com
        Desfazer). */
  const updateCollab = useMutation({
    mutationFn: async ({ id, _quieto: _q, ...updates }: Partial<Collab> & { id: string; _quieto?: boolean }) => {
      const atual = qc.getQueryData<CollabWithDeliverables[]>(["collabs", dono])?.find((c) => c.id === id);
      const mudouEtapa = updates.status !== undefined && updates.status !== atual?._etapaAntes;
      const { error } = await sbFrom("collabs")
        // updated_at explícito (o Desfazer devolve a data antiga) ganha do automático.
        .update({ ...(mudouEtapa ? { updated_at: new Date().toISOString() } : {}), ...updates } as never)
        .eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, _quieto: _q, ...updates }) => {
      await qc.cancelQueries({ queryKey: ["collabs", dono] });
      const antes = qc.getQueryData<CollabWithDeliverables[]>(["collabs", dono]);
      qc.setQueryData<CollabWithDeliverables[]>(["collabs", dono], (lista) => (lista ?? []).map((c) => {
        if (c.id !== id) return c;
        const mudou = updates.status !== undefined && updates.status !== c.status;
        // _etapaAntes guarda a etapa que estava no banco, pra mutationFn saber se mudou.
        return { ...c, ...(mudou ? { updated_at: new Date().toISOString() } : {}), ...updates, _etapaAntes: c._etapaAntes ?? c.status };
      }));
      return { antes };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.antes) qc.setQueryData(["collabs", dono], ctx.antes);
      toast.error("Não deu pra salvar. Tente de novo.");
    },
    onSuccess: (_d, v) => { if (!v._quieto) toast.success("Collab atualizada."); },
    onSettled: () => invalidate(),
  });

  const deleteCollab = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbFrom("collabs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast.success("Collab excluída."); },
    onError: () => toast.error("Erro ao excluir."),
  });

  const createDeliverable = useMutation({
    mutationFn: async (input: DeliverableInput) => {
      if (!user) throw new Error("no user");
      const { error } = await sbFrom("collab_deliverables").insert({ ...input, user_id: dono ?? user.id } as never);
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
    onError: () => toast.error("Erro ao adicionar entregável."),
  });

  const updateDeliverable = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<CollabDeliverable> & { id: string }) => {
      const { error } = await sbFrom("collab_deliverables").update(updates as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
    onError: () => toast.error("Erro ao atualizar entregável."),
  });

  const togglePublished = useMutation({
    mutationFn: async ({ id, published }: { id: string; published: boolean }) => {
      const { error } = await sbFrom("collab_deliverables")
        .update({ published, published_at: published ? new Date().toISOString() : null } as never)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
    onError: () => toast.error("Erro ao marcar entregável."),
  });

  const deleteDeliverable = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbFrom("collab_deliverables").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
    onError: () => toast.error("Erro ao remover entregável."),
  });

  const generateProposal = useMutation({
    mutationFn: async ({ collabId, validUntil, terms }:
      { collabId: string; brand: string; validUntil?: string | null; terms?: string | null }) => {
      // Token de proposta: entropia FORTE (256 bits) e SEM prefixo derivado de dado
      // conhecido (nome da marca). O antigo `${slugify(brand)}-<8 hex>` dava só ~32 bits
      // de aleatoriedade com prefixo adivinhável, permitindo brute force nas RPCs
      // grant-to-anon (get/accept/reject/request_change_by_token). O token e buscado
      // por igualdade exata, entao o formato aqui e livre.
      const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
      const { error } = await sbFrom("collabs").update({
        proposal_token: token,
        proposal_status: "enviada",
        proposal_sent_at: new Date().toISOString(),
        proposal_valid_until: validUntil ?? null,
        proposal_terms: terms ?? null,
        proposal_client_comment: null,
        updated_at: new Date().toISOString(),
      } as never).eq("id", collabId);
      if (error) throw error;
      return token;
    },
    onSuccess: () => { invalidate(); toast.success("Orçamento gerado. Link pronto pra enviar."); },
    onError: () => toast.error("Erro ao gerar orçamento."),
  });

  const revokeProposal = useMutation({
    mutationFn: async (collabId: string) => {
      const { error } = await sbFrom("collabs").update({
        proposal_token: null, proposal_status: "none",
        updated_at: new Date().toISOString(),
      } as never).eq("id", collabId);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast.success("Orçamento revogado."); },
    onError: () => toast.error("Erro ao revogar."),
  });

  return {
    collabs: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    createCollab, updateCollab, deleteCollab,
    createDeliverable, updateDeliverable, togglePublished, deleteDeliverable,
    generateProposal, revokeProposal,
  };
}

// ---------- Lembretes (derivados) ----------
export type CollabReminder = {
  id: string;
  kind: "atrasado" | "pendente" | "objetivo";
  collab: CollabWithDeliverables;
  title: string;
  meta: string;
};

function daysUntil(dateStr: string): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(dateStr + "T00:00:00");
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

function formatBR(dateStr: string): string {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function collabReminders(list: CollabWithDeliverables[]): CollabReminder[] {
  const out: CollabReminder[] = [];
  for (const c of list) {
    if (c.archived) continue;
    const pending = c.total - c.done;

    if (c.total > 0 && pending === 0 && c.status !== "pago") {
      out.push({ id: c.id + "-obj", kind: "objetivo", collab: c,
        title: `${c.brand}, objetivo atingido`,
        meta: `${c.done}/${c.total} publicações feitas · hora de enviar o relatório e cobrar` });
      continue;
    }
    if (pending > 0 && c.deadline) {
      const dd = daysUntil(c.deadline);
      if (dd < 0) {
        out.push({ id: c.id + "-late", kind: "atrasado", collab: c,
          title: `${c.brand}, ${pending} ${pending === 1 ? "entrega atrasada" : "entregas atrasadas"}`,
          meta: `Venceu em ${formatBR(c.deadline)} · ${c.done}/${c.total} feitas` });
      } else if (dd <= 5) {
        out.push({ id: c.id + "-soon", kind: "pendente", collab: c,
          title: `${c.brand}, faltam ${pending} ${pending === 1 ? "publicação" : "publicações"}`,
          meta: `Prazo ${dd === 0 ? "hoje" : `em ${dd} ${dd === 1 ? "dia" : "dias"}`} (${formatBR(c.deadline)}) · ${c.done}/${c.total} feitas` });
      }
    }
  }
  const rank = { atrasado: 0, pendente: 1, objetivo: 2 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
}
