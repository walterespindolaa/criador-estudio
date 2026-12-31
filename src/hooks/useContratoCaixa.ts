/* CONTRATO DO CLIENTE NO CAIXA E RENOVAÇÃO (Walter, 29/12/2026: "sim").

   Nada aqui roda sozinho: cada função é o que acontece DEPOIS que a social
   mídia confirma na tela (ContratoNoCaixa). O Caixa do Cria já tem dois jeitos
   de mensalidade, e este arquivo reaproveita os dois em vez de criar um terceiro:

     * cliente da carteira: valor mensal, dia de pagamento e início ficam nos
       dados do cliente (crm_clients) e geram a mensalidade de cada mês
       (fin_monthly, useEnsureMonthly). É o caminho das "Mensalidades do mês".
     * contrato sem cliente da carteira: conta recorrente de entrada
       (fin_recurring), o mesmo registro do FinRecurringDialog.

   Atalho assumido: a ligação é um campo no contrato (crm_contracts.caixa_vinculo
   e fin_recurring_id), não uma tabela nova. Um contrato tem uma mensalidade só. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { mensagemHumana } from "@/hooks/useParceiro";
import type { CrmContract } from "@/hooks/useCrm";
import { hojeBR } from "@/lib/date-br";
import { diaNoCaixa, rascunhoDaRenovacao } from "@/lib/contratoVigencia";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbFrom = (t: string) => (supabase as any).from(t);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbRpc = (fn: string, args: Record<string, unknown>) => (supabase as any).rpc(fn, args) as Promise<{ data: unknown; error: { message: string } | null }>;

export type FimDasMensalidades = {
  /** id do cliente da carteira -> último dia em que a mensalidade é lançada. */
  clientes: Record<string, string>;
  /** id da conta recorrente -> idem. */
  recorrentes: Record<string, string>;
};
const SEM_FIM: FimDasMensalidades = { clientes: {}, recorrentes: {} };

/** Até quando cada mensalidade ligada a contrato é lançada (Walter, 31/12/2026:
 *  a mensalidade para sozinha no fim do contrato). Vem do banco por RPC porque
 *  quem tem só o Caixa não lê os contratos do CRM. Banco sem a migration
 *  20261231000230: devolve vazio e o Caixa segue como era. */
export function useFimDasMensalidades() {
  const { agencyOwnerId } = useActiveAccount();
  return useQuery<FimDasMensalidades>({
    queryKey: ["caixa-fim-mensalidades", agencyOwnerId],
    enabled: !!agencyOwnerId,
    // O contrato muda em outra tela (datas, status, renovação): ao abrir o
    // Caixa, sempre relê. O padrão global não refaz consulta ao montar.
    staleTime: 0, refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await sbRpc("caixa_fim_das_mensalidades", { _manager: agencyOwnerId });
      if (error || !data || typeof data !== "object") return SEM_FIM;
      const d = data as Partial<FimDasMensalidades>;
      return { clientes: d.clientes ?? {}, recorrentes: d.recorrentes ?? {} };
    },
  });
}

export type AcaoNoCaixa =
  /** Preenche a mensalidade nos dados do cliente (cria ou atualiza) e liga. */
  | { tipo: "mensalidade_do_cliente"; clienteId: string; valor: number; dia: number; inicio: string | null; manterInicio: boolean }
  /** Cria uma conta recorrente de entrada e liga. */
  | { tipo: "criar_recorrente"; descricao: string; valor: number; dia: number; inicio: string | null; fim: string | null }
  /** Só liga ao que já existe, sem mudar nada no Caixa. */
  | { tipo: "ligar_cliente" }
  | { tipo: "ligar_recorrente"; recorrenteId: string }
  /** Solta a ligação. A mensalidade continua no Caixa como está. */
  | { tipo: "desligar" };

export function useContratoNoCaixa() {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ contratoId, acao }: { contratoId: string; acao: AcaoNoCaixa }) => {
      if (!agencyOwnerId) throw new Error("Sem sessão");
      let vinculo: "mensalidade_cliente" | "recorrente" | null = null;
      let recorrenteId: string | null = null;

      if (acao.tipo === "mensalidade_do_cliente") {
        const patch: Record<string, unknown> = { monthly_value: acao.valor, payment_day: diaNoCaixa(acao.dia, "cliente") };
        // A data de início do cliente só é preenchida quando estava vazia: a
        // mensalidade de quem já paga não volta a contar de outra data.
        if (!acao.manterInicio) patch.contract_date = acao.inicio ?? hojeBR();
        const { error } = await sbFrom("crm_clients").update(patch).eq("id", acao.clienteId);
        if (error) throw error;
        vinculo = "mensalidade_cliente";
      } else if (acao.tipo === "criar_recorrente") {
        const { data, error } = await sbFrom("fin_recurring").insert({
          manager_id: agencyOwnerId, context: "pj", type: "entrada", category: "Mensalidade",
          description: acao.descricao.slice(0, 200), amount: acao.valor, due_day: diaNoCaixa(acao.dia, "recorrente"),
          active: true, start_date: acao.inicio ?? hojeBR(), end_date: acao.fim,
        }).select("id").single();
        if (error) throw error;
        vinculo = "recorrente"; recorrenteId = (data as { id: string }).id;
      } else if (acao.tipo === "ligar_cliente") {
        vinculo = "mensalidade_cliente";
      } else if (acao.tipo === "ligar_recorrente") {
        vinculo = "recorrente"; recorrenteId = acao.recorrenteId;
      }

      const { error: e2 } = await sbFrom("crm_contracts").update({
        caixa_vinculo: vinculo, fin_recurring_id: recorrenteId,
        caixa_vinculado_em: vinculo ? new Date().toISOString() : null,
      }).eq("id", contratoId);
      if (e2) throw e2;
      return acao.tipo;
    },
    onSuccess: (tipo) => {
      void qc.invalidateQueries({ queryKey: ["crm-contracts", agencyOwnerId] });
      void qc.invalidateQueries({ queryKey: ["crm-clients"] });
      void qc.invalidateQueries({ queryKey: ["crm-client"] });
      void qc.invalidateQueries({ queryKey: ["fin-recurring", agencyOwnerId] });
      void qc.invalidateQueries({ queryKey: ["fin-monthly", agencyOwnerId] });
      void qc.invalidateQueries({ queryKey: ["caixa-fim-mensalidades", agencyOwnerId] });
      toast.success(
        tipo === "desligar" ? "Contrato solto do Caixa. A mensalidade continua como estava."
          : tipo === "mensalidade_do_cliente" ? "Mensalidade no Caixa, ligada a este contrato."
          : tipo === "criar_recorrente" ? "Conta recorrente criada no Caixa, ligada a este contrato."
          : "Contrato ligado à mensalidade que já existia.");
    },
    onError: (e: unknown) => toast.error(mensagemHumana(e, "Não consegui ligar o contrato ao Caixa.")),
  });
}

/** Renovar: nasce um contrato NOVO com as datas seguintes, ligado ao antigo
 *  (renovado_de). O antigo fica exatamente como está. Devolve a linha criada. */
export function useRenovarContrato() {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (antigo: CrmContract): Promise<CrmContract> => {
      if (!agencyOwnerId) throw new Error("Sem sessão");
      const { data, error } = await sbFrom("crm_contracts")
        .insert({ ...rascunhoDaRenovacao(antigo, hojeBR()), manager_id: agencyOwnerId })
        .select("*").single();
      if (error) throw error;
      return data as CrmContract;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crm-contracts", agencyOwnerId] });
      // A renovação herda a ligação com o Caixa (gatilho no banco): o fim da mensalidade andou.
      void qc.invalidateQueries({ queryKey: ["caixa-fim-mensalidades", agencyOwnerId] });
    },
    onError: (e: unknown) => toast.error(mensagemHumana(e, "Não consegui criar a renovação.")),
  });
}
