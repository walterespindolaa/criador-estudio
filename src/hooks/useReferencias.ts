import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useSavedRefs, type SavedRef } from "@/hooks/useSavedRefs";
import { toast } from "sonner";
import type { PostComMedia, Rede } from "../../supabase/functions/_shared/referencias-regras";

/* MINHAS REFERÊNCIAS (Walter, 30/11/2026: "Aprovo, constrói").
   A lista é livre pra todos e vive no banco com RLS (creator_refs). Tudo que
   custa (o que bombou, virar ideia, análise por link) passa pela edge
   `referencias`, que confere plano e limite. types.ts é travado: tabela nova
   vai pelo cast, como em useParceiro. */
type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;

export type Motivo = "tom" | "formato" | "estetica" | "nicho" | "quero";

export type CreatorRef = {
  id: string;
  user_id: string;
  network: Rede;
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
  motivos: Motivo[];
  note: string | null;
  status: "ativo" | "ignorado";
  created_at: string;
};

export type PerfilBombou = {
  display_name: string | null;
  avatar_url: string | null;
  followers: number | null;
  metrica: "views" | "engajamento" | null;
  media: number | null;
  fetched_at: string;
  posts: PostComMedia[];
};
export type RespostaBombou = {
  status: "ok" | "buscando" | "sem_saldo" | "erro" | "bloqueado" | "fase2" | "sem_leitura";
  usados?: number;
  limite?: number;
  perfil?: PerfilBombou | null;
  message?: string;
};
export type IdeiaDoPerfil = { post: number; titulo: string; gancho: string; formato: string; porque: string };

export type LeituraRapida = { gancho: string; formato: string; porque: string };
export type LeituraAudio = { gancho_falado: string; segundos_gancho: number | null; partes: string[]; cta: string; leitura: string };
export type AnaliseDoLink = {
  rapida?: LeituraRapida;
  sua_versao?: string;
  autor?: string | null;
  stats?: { views?: number | null; likes?: number; comments?: number; duracao?: number | null; formato?: string; multiplo?: number } | null;
  audio?: LeituraAudio | null;
  profunda?: unknown;
  lido_em?: string;
};

/** Chama a edge e devolve o corpo mesmo quando ela responde com erro (a mensagem vem nele). */
export async function chamarReferencias<T>(acao: string, accountId: string | null, extra: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("referencias", { body: { acao, accountId, ...extra } });
  if (error) {
    let corpo: { message?: string; error?: string } | null = null;
    try { corpo = await (error as { context?: Response }).context?.json(); } catch { /* sem corpo */ }
    throw new Error(corpo?.message || "Não consegui agora. Tente de novo.");
  }
  return data as T;
}

export function useCreatorRefs() {
  const { activeAccountId } = useActiveAccount();
  return useQuery<CreatorRef[]>({
    queryKey: ["creator-refs", activeAccountId],
    enabled: !!activeAccountId,
    queryFn: async () => {
      const { data, error } = await sbFrom("creator_refs").select("*").eq("user_id", activeAccountId!).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as CreatorRef[];
    },
  });
}

/** O @ que vem nos salvos ("ownerUsername" do Instagram) normalizado. */
export const autorDoSalvo = (r: Pick<SavedRef, "author">) => (r.author ?? "").trim().replace(/^@/, "").toLowerCase();
const redeDoSalvo = (r: Pick<SavedRef, "platform">): Rede | null =>
  r.platform === "instagram" ? "instagram" : r.platform === "tiktok" ? "tiktok" : r.platform === "youtube" ? "youtube" : null;

/** Quantos salvos são de cada perfil + os autores dos salvos que ainda não
 *  viraram referência (sugestões, confirmadas com um toque). */
export function useSalvosPorPerfil() {
  const { data: salvos = [] } = useSavedRefs();
  const { data: refs = [] } = useCreatorRefs();
  return useMemo(() => {
    const conta = new Map<string, number>();
    for (const s of salvos) {
      const rede = redeDoSalvo(s);
      const a = autorDoSalvo(s);
      // Só @ de verdade: o saved-fetch às vezes devolve o nome completo.
      if (!rede || !a || !/^[a-z0-9._]{1,40}$/.test(a)) continue;
      conta.set(`${rede}:${a}`, (conta.get(`${rede}:${a}`) ?? 0) + 1);
    }
    const ja = new Set(refs.map((r) => `${r.network}:${r.handle}`));
    const sugestoes = [...conta.entries()]
      .filter(([k]) => !ja.has(k))
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => { const [network, handle] = k.split(":"); return { network: network as Rede, handle, salvos: n }; });
    return { contagem: conta, sugestoes };
  }, [salvos, refs]);
}

export function useSalvaRef() {
  const { activeAccountId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (r: { network: Rede; handle: string; motivos?: Motivo[]; note?: string | null; display_name?: string | null; avatar_url?: string | null; status?: "ativo" | "ignorado" }) => {
      if (!activeAccountId) throw new Error("Sem conta ativa.");
      const { error } = await sbFrom("creator_refs").upsert({
        user_id: activeAccountId, network: r.network, handle: r.handle,
        motivos: r.motivos ?? [], note: r.note?.trim() || null,
        display_name: r.display_name ?? null, avatar_url: r.avatar_url ?? null, status: r.status ?? "ativo",
      } as never, { onConflict: "user_id,network,handle" });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ["creator-refs"] });
      if ((v.status ?? "ativo") === "ativo") toast.success(`@${v.handle} nas suas referências.`);
    },
    onError: (e: unknown) => {
      // Teto de perfis por plano (trigger ref_conferir_limite_perfis, 30/11/2026).
      const m = String((e as { message?: string })?.message ?? "").match(/limite_perfis:(\d+)/);
      if (m) toast.error(`Seu plano guarda até ${m[1]} perfis de referência. Tire um da lista pra entrar outro.`);
      else toast.error("Não consegui guardar o perfil.");
    },
  });
}

export function useAtualizaRef() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Pick<CreatorRef, "motivos" | "note">> }) => {
      const { error } = await sbFrom("creator_refs").update(patch as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["creator-refs"] }),
    onError: () => toast.error("Não consegui atualizar."),
  });
}

export function useRemoveRef() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbFrom("creator_refs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["creator-refs"] }); toast.success("Perfil tirado das referências."); },
    onError: () => toast.error("Não consegui tirar."),
  });
}

/** "O que bombou": abrir o perfil chama a edge; ela decide se usa o cache. */
export function useBombou(network: Rede | null, handle: string | null, ligado: boolean) {
  const { activeAccountId } = useActiveAccount();
  const qc = useQueryClient();
  return useQuery<RespostaBombou>({
    queryKey: ["ref-bombou", activeAccountId, network, handle],
    enabled: ligado && !!network && !!handle && !!activeAccountId,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const r = await chamarReferencias<RespostaBombou>("bombou", activeAccountId, { network, handle });
      if (r.status === "ok") qc.invalidateQueries({ queryKey: ["creator-refs"] });
      return r;
    },
    // Outra pessoa está buscando o mesmo perfil: pergunta de novo em 8 s.
    refetchInterval: (q) => (q.state.data?.status === "buscando" ? 8000 : false),
  });
}

/** "Atualizar agora" do O que bombou (30/11/2026): pede a busca mesmo com o
 *  cache valendo; o servidor só aceita com 3 dias ou mais de leitura. */
export function useAtualizarBombou() {
  const { activeAccountId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { network: Rede; handle: string }) =>
      chamarReferencias<RespostaBombou>("bombou", activeAccountId, { ...v, forcar: true }),
    onSuccess: (r, v) => {
      qc.setQueryData(["ref-bombou", activeAccountId, v.network, v.handle], r);
      if (r.status === "ok") qc.invalidateQueries({ queryKey: ["creator-refs"] });
    },
  });
}

export function useIdeiasDoPerfil() {
  const { activeAccountId } = useActiveAccount();
  return useMutation({
    mutationFn: (v: { network: Rede; handle: string; brandContext: string }) =>
      chamarReferencias<{ ideias: IdeiaDoPerfil[] }>("ideias", activeAccountId, v),
    onError: (e) => toast.error(e instanceof Error ? e.message : "A IA não respondeu."),
  });
}

/** Contador do mês da conta (o mesmo que a edge debita). */
export function useUsoDoMes() {
  const { activeAccountId } = useActiveAccount();
  return useQuery<Record<string, number>>({
    queryKey: ["ref-uso", activeAccountId],
    enabled: !!activeAccountId,
    queryFn: async () => {
      const mes = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7);
      const { data } = await sbFrom("ref_uso_mensal").select("tipo, n").eq("user_id", activeAccountId!).eq("mes", mes);
      const out: Record<string, number> = {};
      for (const r of (data ?? []) as unknown as { tipo: string; n: number }[]) out[r.tipo] = r.n;
      return out;
    },
  });
}
