/* GUARDAR A CONTA DE QUANTO SOBRA NO CAIXA (Walter, 30/11/2026).
   Grava nas tabelas que o Caixa já usa, sem tabela nova:
   - o cliente (crm_clients) com a mensalidade;
   - o custo de quem entrega como despesa fixa ligada a ele (fin_recurring) e
     já o lançamento deste mês (fin_records), porque a tela de rentabilidade só
     conta o que foi lançado;
   - o regime de imposto no perfil (manager_profiles.fin_settings), só quando a
     pessoa ainda não tinha configurado. Regime que já existe nunca é trocado.
   A dona grava mesmo sem o módulo ativo: a regra do banco libera quem é dona
   da linha, e o cadeado do Caixa é só na tela. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useManagerProfile, type FinSettings } from "@/hooks/useModules";
import { msgErroCliente, type CrmClient } from "@/hooks/useCrm";
import { descricaoDoCusto } from "@/lib/quantoSobra";
import { hojeBR } from "@/lib/date-br";
import { toast } from "sonner";

// types.ts é travado: tabela fora dele passa por este cast (igual useFinance).
type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;

export type GuardarQuantoSobra = {
  /** Cliente que já existe. Sem ele, cria um com `nome`. */
  clienteId?: string | null;
  nome: string;
  recebe: number;
  custo: number;
  /** Regime escolhido na conta. null = a pessoa já tinha regime, não mexe. */
  finNovo: FinSettings | null;
};

const CATEGORIA = "Edição / Freelancer";

export function useGuardarQuantoSobra() {
  const { agencyOwnerId } = useActiveAccount();
  const { profile, save, isLoading: perfilCarregando } = useManagerProfile();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (v: GuardarQuantoSobra): Promise<{ clienteId: string; nome: string }> => {
      if (!agencyOwnerId) throw new Error("Sem sessão");
      const hoje = hojeBR();
      const dia = Math.min(Number(hoje.slice(8, 10)) || 1, 28);

      // 1. Cliente. Mensalidade de cliente que já tinha valor não é trocada:
      //    a conta é uma simulação, o contrato de verdade está na ficha.
      let clienteId = v.clienteId ?? null;
      let nome = v.nome.trim();
      if (clienteId) {
        const { data, error } = await sbFrom("crm_clients").select("*").eq("id", clienteId).maybeSingle();
        if (error) throw error;
        const c = data as unknown as CrmClient | null;
        if (!c) throw new Error("Cliente não encontrado.");
        nome = c.display_name || c.name;
        if (!(Number(c.monthly_value) > 0)) {
          const muda: Record<string, unknown> = { monthly_value: v.recebe };
          // Sem dia de pagamento nem início de contrato a mensalidade não conta
          // em lugar nenhum (ver mensalidadeAtivaNoMes).
          if (c.payment_day == null && c.contract_date == null) { muda.payment_day = dia; muda.contract_date = hoje; }
          const { error: e2 } = await sbFrom("crm_clients").update(muda as never).eq("id", clienteId);
          if (e2) throw e2;
        }
      } else {
        if (!nome) throw new Error("Escreva o nome do cliente.");
        const { data, error } = await sbFrom("crm_clients")
          .insert({ name: nome, monthly_value: v.recebe, payment_day: dia, contract_date: hoje, status: "ativo", manager_id: agencyOwnerId } as never)
          .select("id").single();
        if (error) throw error;
        clienteId = (data as unknown as { id: string }).id;
      }

      // 2. Custo de quem entrega. Refazer a conta do mesmo cliente atualiza a
      //    mesma despesa em vez de empilhar outra.
      if (v.custo > 0) {
        const descricao = descricaoDoCusto(nome);
        const { data: ja } = await sbFrom("fin_recurring").select("id")
          .eq("manager_id", agencyOwnerId).eq("crm_client_id", clienteId).eq("description", descricao).limit(1);
        let recId = ((ja ?? []) as unknown as { id: string }[])[0]?.id ?? null;
        if (recId) {
          const { error } = await sbFrom("fin_recurring").update({ amount: v.custo, active: true } as never).eq("id", recId);
          if (error) throw error;
        } else {
          const { data, error } = await sbFrom("fin_recurring").insert({
            manager_id: agencyOwnerId, context: "pj", type: "despesa", description: descricao, category: CATEGORIA,
            amount: v.custo, due_day: dia, crm_client_id: clienteId, active: true, start_date: hoje,
          } as never).select("id").single();
          if (error) throw error;
          recId = (data as unknown as { id: string }).id;
        }
        const mes = hoje.slice(0, 7);
        const { data: lanc } = await sbFrom("fin_records").select("id, date")
          .eq("manager_id", agencyOwnerId).eq("recurring_id", recId);
        const doMes = ((lanc ?? []) as unknown as { id: string; date: string }[]).find((l) => String(l.date).slice(0, 7) === mes);
        if (doMes) {
          const { error } = await sbFrom("fin_records").update({ amount: v.custo } as never).eq("id", doMes.id);
          if (error) throw error;
        } else {
          const { error } = await sbFrom("fin_records").insert({
            manager_id: agencyOwnerId, context: "pj", type: "despesa", description: descricao, category: CATEGORIA,
            amount: v.custo, status: "pendente", crm_client_id: clienteId, recurring_id: recId, date: hoje,
          } as never);
          if (error) throw error;
        }
      }

      // 3. Regime de imposto, só se ainda não havia um. Por último: se falhar,
      //    o cliente e o custo já estão guardados e a conta não se perde.
      if (v.finNovo && !perfilCarregando && !profile?.fin_settings?.regime) {
        const p = profile;
        await save.mutateAsync({
          full_name: p?.full_name ?? null, business_name: p?.business_name ?? null, tax_id: p?.tax_id ?? null,
          whatsapp: p?.whatsapp ?? null, billing_email: p?.billing_email ?? null,
          instagram_handle: p?.instagram_handle ?? null, niche: p?.niche ?? null, client_range: p?.client_range ?? null,
          fin_settings: { ...(p?.fin_settings ?? {}), ...v.finNovo },
        }).catch(() => { /* o aviso de erro já saiu no save */ });
      }

      return { clienteId: clienteId!, nome };
    },
    onSuccess: () => {
      // "all": a home e a ficha do cliente guardam janelas inativas desses dados.
      qc.invalidateQueries({ queryKey: ["crm-clients", agencyOwnerId], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["fin-recurring", agencyOwnerId], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["fin-records", agencyOwnerId], refetchType: "all" });
    },
    onError: (e: unknown) => toast.error(msgErroCliente(e, "Não deu pra guardar. Tenta de novo.")),
  });
}
