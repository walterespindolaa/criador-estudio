/* CONTRATOS COM ACEITE (Walter, 29/12/2026). Um motor só pra social mídia e
   prestador. A tabela contratos_aceite não abre por select: tudo passa pelas
   RPCs da migration 20261229000900 (types.ts é travado, por isso o cast). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveAccount } from "@/contexts/AccountContext";
import { aindaNaoExisteNoBanco, mensagemHumana } from "@/hooks/useParceiro";
import {
  normalizarDocumento,
  type DocumentoContrato, type RegraRodadas, type StatusContrato,
} from "@/lib/contratoModelos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbRpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbFrom = (t: string) => (supabase as any).from(t);

export type OrigemContrato = "cliente_crm" | "demanda" | "proposta" | "avulso";
export type PapelNoContrato = "emissor" | "contraparte" | "equipe" | "publico";

export type ResumoContrato = {
  id: string;
  tipo: "social_media" | "prestador";
  origem: OrigemContrato;
  titulo: string;
  modelo: string;
  status: StatusContrato;
  emissor_papel: "contratante" | "contratado";
  emissor_nome: string | null;
  contraparte_nome: string;
  valor_centavos: number | null;
  prazo: string | null;
  rodadas_incluidas: number | null;
  ajuste_extra_centavos: number | null;
  criado_em: string;
  enviado_em: string | null;
  aceito_em: string | null;
  expira_em: string | null;
  post_id: string | null;
  proposta_id: string | null;
  crm_contract_id: string | null;
  crm_client_id: string | null;
  conteudo_hash: string;
  eu_sou: PapelNoContrato;
  posso_responder: boolean;
  /** Só vem pra quem emitiu, e só quando a outra parte aceita por link. */
  token: string | null;
};

export type Assinatura = { nome: string | null; documento: string | null; ip?: string | null; agente?: string | null; hash?: string | null; em: string | null };

export type ContratoAberto = {
  id: string | null;
  tipo: "social_media" | "prestador";
  origem: OrigemContrato;
  titulo: string;
  documento: DocumentoContrato;
  conteudo_hash: string;
  status: StatusContrato | "precisa_entrar" | "indisponivel";
  modelo: string;
  valor_centavos: number | null;
  prazo: string | null;
  rodadas_incluidas: number | null;
  ajuste_extra_centavos: number | null;
  expira_em: string | null;
  enviado_em: string | null;
  visto_em: string | null;
  aceito_em: string | null;
  recusado_em: string | null;
  cancelado_em: string | null;
  recusa_motivo: string | null;
  emissor_papel: "contratante" | "contratado";
  contraparte_nome: string;
  post_id: string | null;
  proposta_id: string | null;
  emissor: Assinatura;
  aceite: Assinatura | null;
  eu_sou: PapelNoContrato;
  posso_responder: boolean;
  token: string | null;
};

export type DadosDoContrato = {
  origem: OrigemContrato;
  post_id?: string | null;
  proposta_id?: string | null;
  manager_id?: string | null;
  crm_client_id?: string | null;
  crm_contract_id?: string | null;
  contraparte_nome?: string | null;
  contraparte_email?: string | null;
  modelo: string;
  clausulas_editadas?: boolean;
  documento: DocumentoContrato;
  valor_centavos?: number | null;
  prazo?: string | null;
  rodadas_incluidas?: number | null;
  ajuste_extra_centavos?: number | null;
};

/** Endereço público do contrato (quem não tem conta aceita por aqui). */
export function linkDoContrato(token: string): string {
  const base = typeof window !== "undefined" && /^https?:/.test(window.location.origin)
    ? window.location.origin : "https://criasocialclub.com.br";
  return `${base}/contrato/${token}`;
}

function invalidar(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ["contratos"] });
  void qc.invalidateQueries({ queryKey: ["contrato"] });
  void qc.invalidateQueries({ queryKey: ["contratos-das-pecas"] });
  // O aceite do contrato de cliente fecha a linha do CRM.
  void qc.invalidateQueries({ queryKey: ["crm-contracts"] });
}

/** Meus contratos, com filtro opcional por peça, proposta, agência ou tipo. */
export function useContratos(f?: { postId?: string | null; propostaId?: string | null; managerId?: string | null; tipo?: "social_media" | "prestador"; ativo?: boolean }) {
  const { user } = useAuth();
  return useQuery<ResumoContrato[]>({
    queryKey: ["contratos", user?.id, f?.postId ?? null, f?.propostaId ?? null, f?.managerId ?? null, f?.tipo ?? null],
    enabled: !!user?.id && (f?.ativo ?? true),
    queryFn: async () => {
      const { data, error } = await sbRpc("contratos_listar", {
        _post: f?.postId ?? null, _proposta: f?.propostaId ?? null, _manager: f?.managerId ?? null, _tipo: f?.tipo ?? null,
      });
      if (error) {
        // Migration ainda não rodada: a tela abre vazia em vez de quebrar.
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as ResumoContrato[];
    },
  });
}

/** Um contrato aberto por dentro do app (por id). */
export function useContrato(id: string | null) {
  const { user } = useAuth();
  return useQuery<ContratoAberto | null>({
    queryKey: ["contrato", "id", id, user?.id],
    enabled: !!id && !!user?.id,
    queryFn: async () => {
      const { data, error } = await sbRpc("contrato_ver", { _token: null, _id: id });
      if (error) throw error;
      return (data ?? null) as ContratoAberto | null;
    },
  });
}

/** O contrato do link público (por token). Funciona sem conta. */
export function useContratoPublico(token: string | undefined) {
  return useQuery<ContratoAberto | null>({
    queryKey: ["contrato", "token", token],
    enabled: !!token,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await sbRpc("contrato_ver", { _token: token, _id: null });
      if (error) throw error;
      return (data ?? null) as ContratoAberto | null;
    },
  });
}

/** Salva o rascunho (novo ou existente). Devolve o id. */
export function useSalvarContrato() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id?: string | null; dados: DadosDoContrato }): Promise<string> => {
      const dados = { ...v.dados, documento: normalizarDocumento(v.dados.documento) };
      const { data, error } = await sbRpc("contrato_salvar", { _id: v.id ?? null, _dados: dados });
      if (error) throw error;
      return (data as { id: string }).id;
    },
    onSuccess: () => invalidar(qc),
    onError: (e: unknown) => toast.error(mensagemHumana(e, "Não consegui salvar o contrato.")),
  });
}

/** Envia: é aqui que quem emite assina (nome e documento). */
export function useEnviarContrato() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; nome: string; documento: string }): Promise<{ token: string | null }> => {
      const { data, error } = await sbRpc("contrato_enviar", { _id: v.id, _nome: v.nome, _documento: v.documento });
      if (error) throw error;
      return { token: (data as { token?: string | null })?.token ?? null };
    },
    onSuccess: () => invalidar(qc),
    onError: (e: unknown) => toast.error(mensagemHumana(e, "Não consegui enviar o contrato.")),
  });
}

/** Aceitar ou recusar. Por dentro do app usa o id; no link público, o token. */
export function useResponderContrato() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { token?: string | null; id?: string | null; aceita: boolean; nome?: string; documento?: string; motivo?: string }) => {
      const { data, error } = await sbRpc("contrato_responder", {
        _token: v.token ?? null, _id: v.id ?? null, _aceita: v.aceita,
        _nome: v.nome ?? null, _documento: v.documento ?? null, _motivo: v.motivo ?? null,
      });
      if (error) throw error;
      return data as { status: "aceito" | "recusado"; hash?: string };
    },
    onSuccess: () => invalidar(qc),
    onError: (e: unknown) => toast.error(mensagemHumana(e, "Não consegui registrar a resposta.")),
  });
}

export function useCancelarContrato() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbRpc("contrato_cancelar", { _id: id });
      if (error) throw error;
    },
    onSuccess: () => { invalidar(qc); toast.success("Contrato cancelado."); },
    onError: (e: unknown) => toast.error(mensagemHumana(e, "Não consegui cancelar o contrato.")),
  });
}

/* ── O combinado de cada peça (selo de ajuste extra) ────────────────────── */

export type ContratoDaPeca = {
  post_id: string;
  revisoes: number;
  cache: number | null;
  prazo: string | null;
  /** O que pede atenção agora: em aberto, senão o aceito mais novo. */
  contrato: {
    id: string; status: StatusContrato; titulo: string;
    rodadas_incluidas: number | null; ajuste_extra_centavos: number | null; revisoes_base: number;
    valor_centavos: number | null; aceito_em: string | null;
    eu_sou: PapelNoContrato; posso_responder: boolean;
  } | null;
  /** A regra que vale: o contrato ACEITO mais recente da peça. */
  aceito: (RegraRodadas & { id: string; aceito_em: string | null }) | null;
};

export function useContratosDasPecas(postIds: string[], ativo = true) {
  const { user } = useAuth();
  const ids = Array.from(new Set(postIds.filter(Boolean))).sort();
  return useQuery<Map<string, ContratoDaPeca>>({
    queryKey: ["contratos-das-pecas", user?.id, ids.join(",")],
    enabled: !!user?.id && ativo && ids.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("contratos_das_pecas", { _posts: ids });
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return new Map();
        throw error;
      }
      return new Map(((data ?? []) as ContratoDaPeca[]).map((l) => [l.post_id, l]));
    },
  });
}

/* ── Linha do CRM que acompanha o contrato da social mídia ───────────────── */

/** Cria a linha em crm_contracts e devolve o id (o gancho antigo, em useCrm,
 *  não devolvia: sem o id não dá pra ligar o aceite à linha do CRM). */
export function useCriarLinhaDoCrm() {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { title: string; crm_client_id: string | null; monthly_value: number; sent_date: string }): Promise<string> => {
      if (!agencyOwnerId) throw new Error("Sem sessão");
      const { data, error } = await sbFrom("crm_contracts")
        .insert({ ...v, contract_value: v.monthly_value, status: "enviado", manager_id: agencyOwnerId })
        .select("id").single();
      if (error) throw error;
      return (data as { id: string }).id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["crm-contracts", agencyOwnerId] }),
    onError: (e: unknown) => toast.error(mensagemHumana(e, "Não consegui registrar o contrato no CRM.")),
  });
}
