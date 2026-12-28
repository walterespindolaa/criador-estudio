/* ═══════════════════════════════════════════════════════════════════════════
   DADOS DO ADMIN NOVO (Walter, 28/12/2026)

   Uma fonte por pergunta, pra os números baterem entre a Simplificada e a
   Completa. Antes "ativos" e "novos" apareciam com valores diferentes em quatro
   abas, e o Início chamava cortesia de assinatura.

     · admin_contas    quem é quem: pagando, cortesia, em teste, teste acabou
     · admin_ia_uso    Cria IA pela tabela ia_chamadas (a mesma do Piloto)
     · admin-billing   dinheiro de verdade, direto do Stripe
     · admin_robos     robôs e quando falharam
   RPCs novas passam pelo cast (types.ts é travado).
   ═══════════════════════════════════════════════════════════════════════════ */
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type AnyRpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

export type Situacao = "pagando" | "cortesia" | "em_teste" | "teste_acabou" | "suspensa";
export type TipoConta = "criador" | "social_midia" | "parceiro";
export type FiltroContas = "todas" | Situacao | "travou" | "sumiu";

export type LinhaConta = {
  id: string; nome: string | null; email: string | null; instagram: string | null; avatar_url: string | null;
  tipo: TipoConta; plano: string; situacao: Situacao; onboarding: boolean; travou: boolean; sumiu: boolean;
  ultimo_uso: string | null; criado_em: string; trial_ends_at: string | null; access_expires_at: string | null; papel: string;
};
export type ContasResposta = {
  total: number;
  contagens: Record<"todas" | Situacao | "travou" | "sumiu", number>;
  tipos: Record<TipoConta, number>;
  linhas: LinhaConta[];
};

// Rótulos em português pra tela. Antes saía "trial", "user", "moderator" cru.
export const SITUACAO: Record<Situacao, { rotulo: string; claro: string; texto: string }> = {
  pagando: { rotulo: "Pagando", claro: "#E6F7EE", texto: "#017A3D" },
  cortesia: { rotulo: "Cortesia", claro: "#EEEDFF", texto: "#4B3FA8" },
  em_teste: { rotulo: "Em teste", claro: "#EAF1FF", texto: "#0047B3" },
  teste_acabou: { rotulo: "Teste acabou", claro: "#F0F0F4", texto: "#4A4A52" },
  suspensa: { rotulo: "Suspensa", claro: "#FDECEC", texto: "#B42318" },
};
export const TIPO: Record<TipoConta, string> = { criador: "Criador", social_midia: "Social mídia", parceiro: "Parceiro" };
export const PLANO: Record<string, string> = {
  free: "Grátis", trial: "Teste", essencial: "Essencial", pro: "Pro", studio: "Studio", agency: "Agência",
};

export function useAdminContas(p: { filtro: FiltroContas; tipo: TipoConta | null; busca: string; ordem: "recente" | "uso" | "nome"; pagina: number; porPagina: number }) {
  return useQuery<ContasResposta>({
    queryKey: ["admin-contas", p],
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("admin_contas", {
        _filtro: p.filtro, _tipo: p.tipo, _busca: p.busca || null, _ordem: p.ordem,
        _limite: p.porPagina, _offset: p.pagina * p.porPagina,
      });
      if (error) throw new Error(error.message);
      return data as ContasResposta;
    },
  });
}

export type IaUso = {
  chamadas: number; falhas: number; contas: number; custo_usd: number;
  top: { id: string; nome: string | null; plano: string | null; chamadas: number; custo_usd: number }[];
};
export function useIaUso(dias: number) {
  return useQuery<IaUso>({
    queryKey: ["admin-ia-uso", dias],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("admin_ia_uso", { _dias: dias });
      if (error) throw new Error(error.message);
      return data as IaUso;
    },
  });
}

export type Billing = {
  active: number; trialing: number; converted?: number; pastDue?: number; canceled30?: number;
  mrr: number; currency: string;
};
/** Mesma chave da tela de Faturamento: abrir uma aproveita o que a outra já leu. */
export function useBilling() {
  return useQuery<Billing>({
    queryKey: ["admin-billing"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("admin-billing");
      if (error) throw error;
      const err = (data as { error?: string })?.error;
      if (err) throw new Error(err);
      return data as Billing;
    },
  });
}

export type Robo = {
  jobname: string; nome: string; ativo: boolean | null; ultima_execucao: string | null; ultimo_status: string | null;
  resultado_ok: boolean | null; resultado_em: string | null; resultado_detalhe: string | null;
};
export function useRobos() {
  return useQuery<Robo[]>({
    queryKey: ["admin-robos"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("admin_robos");
      if (error) throw new Error(error.message);
      return (data as Robo[] | null) ?? [];
    },
  });
}

/** Quando a Meta foi lida pela última vez (a leitura roda às 8h e 20h). */
export function useMetaLida() {
  return useQuery<string | null>({
    queryKey: ["admin-meta-lida"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("admin_trafego_painel", { _dias: 7 });
      if (error) return null;
      return ((data as { meta_atualizado_em?: string | null } | null)?.meta_atualizado_em) ?? null;
    },
  });
}

/** Dispara um robô agora (mesma RPC do botão em Saúde > Robôs). */
export function useRodarRobo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (jobname: string) => {
      const { error } = await sbRpc("admin_rodar_robo", { _jobname: jobname });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin-robos"] }); },
  });
}

export type EmailInvalido = { id: string; nome: string | null; email: string; evento: "bounced" | "complained" | "suppressed"; quando: string };
/** Contas cujo e-mail volta (Walter, 28/12/2026). O banco já não manda mais
 *  nada pra elas; aqui é pra pedir o endereço certo pelo WhatsApp ou Instagram. */
export function useEmailsInvalidos() {
  return useQuery<EmailInvalido[]>({
    queryKey: ["admin-emails-invalidos"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("admin_emails_invalidos");
      if (error) throw new Error(error.message);
      return (data as EmailInvalido[] | null) ?? [];
    },
  });
}

function invalidarContas(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ["admin-contas"] });
  void qc.invalidateQueries({ queryKey: ["piloto-resumo"] });
}

/** +N dias de teste pra várias contas. Quem paga ou tem cortesia fica de fora. */
export function useEstenderTeste() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, dias }: { ids: string[]; dias: number }) => {
      const { data, error } = await sbRpc("admin_estender_teste", { _ids: ids, _dias: dias });
      if (error) throw new Error(error.message);
      return Number(data ?? 0);
    },
    onSuccess: () => invalidarContas(qc),
  });
}

/** Ação da edge admin-user-actions em várias contas, uma por vez (a edge é por conta). */
export function useAcaoEmLote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, corpo }: { ids: string[]; corpo: Record<string, unknown> }) => {
      let ok = 0;
      const falhas: string[] = [];
      for (const id of ids) {
        const { data, error } = await supabase.functions.invoke("admin-user-actions", { body: { ...corpo, user_id: id } });
        const err = (data as { error?: string } | null)?.error ?? (error ? "erro" : null);
        if (err) falhas.push(err); else ok += 1;
      }
      return { ok, falhas };
    },
    onSuccess: () => invalidarContas(qc),
  });
}

export const haQuanto = (iso: string | null | undefined): string => {
  if (!iso) return "nunca";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d <= 0) return "hoje";
  if (d === 1) return "ontem";
  if (d < 30) return `há ${d} dias`;
  const m = Math.floor(d / 30);
  return m === 1 ? "há 1 mês" : `há ${m} meses`;
};
export const dataCurta = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "-";

export function iniciais(nome: string | null | undefined) {
  if (!nome) return "?";
  return nome.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
}
