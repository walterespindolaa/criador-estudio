/* PARCEIRO PRO: leitura e ações (Walter, 31/12/2026).
   Tudo passa por RPC ou pela edge parceiro-pro-checkout: a tela nunca decide
   sozinha quem é Pro, quanto resta de Destaque nem qual cliente tem cadeado. */
import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { aindaNaoExisteNoBanco } from "@/hooks/useParceiro";
import { mensagemDoPro, type MeuParceiroPro } from "@/lib/parceiroPro";

// As RPCs novas ainda não estão no types.ts gerado (travado); mesmo padrão dos outros hooks.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbRpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args);

const CHAVE_MEU = "parceiro-pro-meu";

/** O estado do plano de quem está logado. Antes da migration, devolve null
 *  (ninguém é Pro) em vez de erro, pra tela antiga não quebrar. */
export function useMeuParceiroPro() {
  const { user } = useAuth();
  return useQuery<MeuParceiroPro | null>({
    queryKey: [CHAVE_MEU, user?.id],
    enabled: !!user?.id,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_pro_meu");
      if (error) { if (aindaNaoExisteNoBanco(error.message)) return null; throw error; }
      return (data ?? null) as MeuParceiroPro | null;
    },
  });
}

/** Sou Pro? `undefined` enquanto carrega: quem trava tela espera a resposta. */
export function useSouParceiroPro(): boolean | undefined {
  const q = useMeuParceiroPro();
  if (q.isLoading) return undefined;
  return q.data?.eh_pro === true;
}

/** Quem é Pro agora, pra desenhar o selo ao lado do nome (Criakut, equipe). */
export function useParceiroProIds(): Set<string> {
  const { user } = useAuth();
  const q = useQuery<string[]>({
    queryKey: ["parceiro-pro-ids"],
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_pro_ids");
      // Selo é enfeite: se a lista falhar, a tela segue sem ele.
      if (error) return [];
      return ((data ?? []) as (string | { parceiro_pro_ids: string })[])
        .map((x) => (typeof x === "string" ? x : x.parceiro_pro_ids));
    },
  });
  return useMemo(() => new Set(q.data ?? []), [q.data]);
}

/** Clientes com cadeado (excedentes de quem saiu do Pro). `conta` é a dona da
 *  carteira aberta; sem ela, a própria pessoa. */
export function useClientesComCadeado(conta?: string | null): Set<string> {
  const { user } = useAuth();
  const q = useQuery<string[]>({
    queryKey: ["parceiro-pro-cadeados", conta ?? user?.id],
    enabled: !!user?.id,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_pro_clientes_travados", { _manager: conta ?? null });
      if (error) { if (aindaNaoExisteNoBanco(error.message)) return []; throw error; }
      return ((data ?? []) as (string | { parceiro_pro_clientes_travados: string })[])
        .map((x) => (typeof x === "string" ? x : x.parceiro_pro_clientes_travados));
    },
  });
  return useMemo(() => new Set(q.data ?? []), [q.data]);
}

export type AcaoDoPro = "assinar" | "pix" | "avulso" | "cancelar" | "reativar" | "gerenciar";

/** Compra, cancelamento e portal. Compra e portal saem pro Stripe; cancelar e
 *  reativar respondem na hora e a tela recarrega o estado. */
export function useAcaoDoPro() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (acao: AcaoDoPro) => {
      const { data, error } = await supabase.functions.invoke("parceiro-pro-checkout", { body: { acao } });
      if (error) {
        const ctx = (error as { context?: Response }).context;
        const corpo = ctx && typeof ctx.json === "function" ? await ctx.json().catch(() => null) : null;
        throw new Error((corpo as { error?: string } | null)?.error ?? error.message);
      }
      const r = (data ?? {}) as { url?: string; ok?: boolean; error?: string };
      if (r.url) { window.location.href = r.url; return acao; }
      if (!r.ok) throw new Error(r.error ?? "sem_url");
      return acao;
    },
    onSuccess: (acao) => {
      if (acao === "cancelar") toast.success("Cancelado. Você segue Pro até o fim do período que já pagou.");
      if (acao === "reativar") toast.success("Pronto, a assinatura continua.");
      void qc.invalidateQueries({ queryKey: [CHAVE_MEU] });
    },
    onError: (e) => toast.error(mensagemDoPro((e as { message?: string })?.message)),
  });
}

/** Liga ou desliga o anúncio do mês no Criakut. */
export function useAnuncioDoPro() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ligar: boolean) => {
      const { error } = await sbRpc(ligar ? "parceiro_destaque_ligar" : "parceiro_destaque_desligar");
      if (error) throw new Error(error.message);
      return ligar;
    },
    onSuccess: (ligou) => {
      toast.success(ligou ? "Anúncio ligado. Você aparece primeiro na busca." : "Anúncio desligado. Os dias inteiros que sobraram ficam guardados neste mês.");
      void qc.invalidateQueries({ queryKey: [CHAVE_MEU] });
      void qc.invalidateQueries({ queryKey: ["criakut-destaques-ids"] });
      void qc.invalidateQueries({ queryKey: ["criakut-meu-destaque"] });
      void qc.invalidateQueries({ queryKey: ["criakut-pagina"] });
    },
    onError: (e) => toast.error(mensagemDoPro((e as { message?: string })?.message)),
  });
}

/** Recarrega o estado do plano (volta do Stripe: o webhook leva uns segundos). */
export function useRecarregarPro() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: [CHAVE_MEU] });
    void qc.invalidateQueries({ queryKey: ["parceiro-pro-ids"] });
    void qc.invalidateQueries({ queryKey: ["parceiro-pro-cadeados"] });
    void qc.invalidateQueries({ queryKey: ["client-limit"] });
  };
}
