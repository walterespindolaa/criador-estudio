import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useBrandContext } from "@/hooks/useBrandContext";
import { toast } from "sonner";
import { chaveDoSalvo, lerLink, precisaResolver } from "../../supabase/functions/_shared/referencias-regras";

type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;

export type SavedRef = {
  id: string;
  user_id: string;
  url: string;
  platform: string;
  author: string | null;
  caption: string | null;
  thumbnail_url: string | null;
  media_type: string | null;
  folder: string | null;
  note: string | null;
  status: "novo" | "usado";
  used_post_id: string | null;
  created_at: string;
  /** Análise por link guardada no salvo (Walter, 30/11/2026). Forma em useReferencias (AnaliseDoLink). */
  analise?: Record<string, unknown> | null;
};

/* O SERVIDOR TERMINA O SALVO (Walter, 29/12/2026). A capa, a legenda e a
   leitura rápida chegam sozinhas depois que o link é salvo (edge saved-fetch,
   modo "salvar"). A tela só precisa perguntar de novo enquanto o salvo é
   recente e ainda está incompleto. Sem estado local: funciona mesmo se a
   pessoa saiu do app e voltou. */
const JANELA_CHEGANDO_MS = 3 * 60 * 1000;
// Salvos antigos em que a pessoa tocou "buscar capa de novo" (id, até quando esperar).
const refazendo = new Map<string, number>();

export function salvoChegando(r: Pick<SavedRef, "id" | "url" | "thumbnail_url" | "created_at" | "analise">, agora = Date.now()): boolean {
  if (r.id.startsWith("temp-")) return true;
  const ate = refazendo.get(r.id);
  if (ate) {
    if (!r.thumbnail_url && agora < ate) return true;
    refazendo.delete(r.id);
  }
  const idade = agora - new Date(r.created_at).getTime();
  if (!(idade >= 0 && idade < JANELA_CHEGANDO_MS)) return false;
  // Falta a capa, ou a leitura rápida de um link que o Cria sabe ler.
  return !r.thumbnail_url || (!r.analise && (!!lerLink(r.url) || precisaResolver(r.url)));
}

export function useSavedRefs() {
  const { activeAccountId } = useActiveAccount();
  const userId = activeAccountId;
  return useQuery<SavedRef[]>({
    queryKey: ["saved-refs", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await sbFrom("saved_refs")
        .select("*")
        .eq("user_id", userId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as SavedRef[];
    },
    // Só pergunta de novo enquanto tem salvo chegando; parado, não gasta nada.
    refetchInterval: (q) => ((q.state.data ?? []).some((r) => salvoChegando(r)) ? 4000 : false),
  });
}

export function useSavedFolders() {
  const { data: refs = [] } = useSavedRefs();
  return useMemo(() => {
    const set = new Set<string>();
    for (const r of refs) if (r.folder && r.folder.trim()) set.add(r.folder.trim());
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [refs]);
}

// Detecta a plataforma pelo link, sem depender de rede (regex client-side).
function detectPlatform(url: string): string {
  if (/tiktok\.com/i.test(url)) return "tiktok";
  if (/instagram\.com/i.test(url)) return "instagram";
  // 07/12/2026: links do LinkedIn e do YouTube compartilhados pro Cria.
  if (/linkedin\.com\/|\/\/lnkd\.in\//i.test(url)) return "linkedin";
  if (/youtube\.com\/|\/\/youtu\.be\//i.test(url)) return "youtube";
  return "outro";
}

type Previa = { platform?: string; thumbnail?: string | null; caption?: string | null; author?: string | null; media_type?: string | null };
type RespostaSalvar = Previa & { id?: string; url?: string; existente?: boolean; aceito?: boolean };
export type SalvoGuardado = { id: string; url: string; existente: boolean };

const statusDoErro = (e: unknown) => (e as { context?: { status?: number } } | null)?.context?.status;

/* SALVAR UM LINK (Walter, 29/12/2026). Uma chamada só: o servidor segue o link
   curto, confere se já estava salvo, grava e termina sozinho a capa, a legenda
   e a leitura rápida. O cartão aparece na hora (otimista) e se completa.
   Link repetido não salva de novo: devolve o salvo que já existe.
   Se a edge ainda for a antiga (sem o modo "salvar"), cai no jeito de antes:
   grava daqui com a prévia que ela devolveu. */
export function useAddSavedRef(opcoes?: { quieto?: boolean }) {
  const { activeAccountId } = useActiveAccount();
  const userId = activeAccountId;
  const qc = useQueryClient();
  const { brandContext } = useBrandContext();
  const marca = useRef("");
  marca.current = brandContext ?? "";
  const chave = ["saved-refs", userId];

  return useMutation<SalvoGuardado, Error, { url: string; folder?: string | null; note?: string | null }, { temp?: string }>({
    onMutate: (input) => {
      const url = input.url.trim();
      const atuais = qc.getQueryData<SavedRef[]>(chave) ?? [];
      if (!/^https?:\/\//i.test(url) || atuais.some((r) => chaveDoSalvo(r.url) === chaveDoSalvo(url))) return {};
      const temp = `temp-${Date.now()}`;
      qc.setQueryData<SavedRef[]>(chave, [{
        id: temp, user_id: userId ?? "", url, platform: detectPlatform(url), author: null, caption: null, thumbnail_url: null,
        media_type: null, folder: input.folder?.trim() || null, note: input.note?.trim() || null, status: "novo", used_post_id: null,
        created_at: new Date().toISOString(), analise: null,
      }, ...atuais]);
      return { temp };
    },
    mutationFn: async (input) => {
      if (!userId) throw new Error("Entre na sua conta pra salvar.");
      const url = input.url.trim();
      if (!/^https?:\/\//i.test(url)) throw new Error("Cole um link válido (começa com http).");
      const atuais = (qc.getQueryData<SavedRef[]>(chave) ?? []).filter((r) => !r.id.startsWith("temp-"));
      const igual = atuais.find((r) => chaveDoSalvo(r.url) === chaveDoSalvo(url));
      if (igual) return { id: igual.id, url: igual.url, existente: true };

      const folder = input.folder?.trim() || null;
      const note = input.note?.trim() || null;
      let previa: Previa = {};
      try {
        const { data, error } = await supabase.functions.invoke("saved-fetch", {
          body: { salvar: true, url, folder, note, accountId: userId, brandContext: marca.current },
        });
        if (error) {
          if (statusDoErro(error) === 429) throw new Error("Muitos links seguidos. Espere um minuto e tente de novo.");
        } else {
          const d = (data ?? {}) as RespostaSalvar;
          if (d.id) return { id: d.id, url: d.url ?? url, existente: d.existente === true };
          previa = d;
        }
      } catch (e) {
        if (e instanceof Error && e.message.startsWith("Muitos links")) throw e;
        // sem resposta do servidor: tenta gravar daqui, sem capa
      }
      const { data, error } = await sbFrom("saved_refs").insert({
        user_id: userId,
        url,
        platform: previa.platform || detectPlatform(url),
        author: previa.author ?? null,
        caption: previa.caption ?? null,
        thumbnail_url: previa.thumbnail ?? null,
        media_type: previa.media_type ?? null,
        folder,
        note,
        status: "novo",
      } as never).select("id").single();
      if (error) {
        if ((error as { code?: string }).code === "23505") throw new Error("Esse link já está nos seus salvos.");
        console.error("[salvos] insert", error.message);
        throw new Error("Não deu pra salvar agora. Confira a internet e tente de novo.");
      }
      return { id: (data as unknown as { id: string }).id, url, existente: false };
    },
    onSuccess: (r) => {
      if (!opcoes?.quieto) {
        if (r.existente) toast("Esse link já estava nos seus salvos.");
        else toast.success("Salvo. A capa e a leitura chegam em instantes.");
      }
    },
    onError: (e) => toast.error(e.message || "Não consegui salvar."),
    // Tira o cartão provisório e busca o de verdade (dando certo ou não).
    onSettled: () => qc.invalidateQueries({ queryKey: ["saved-refs"] }),
  });
}

export function useUpdateSavedRef() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Pick<SavedRef, "folder" | "note" | "status" | "used_post_id">> }) => {
      const { error } = await sbFrom("saved_refs").update(patch as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["saved-refs"] }),
    onError: () => toast.error("Não consegui atualizar."),
  });
}

// Resultado de uma tentativa de recuperar a capa de UM salvo.
// "rate-limited" = a edge devolveu 429 (estourou o limite de 20/min).
// "andando" = o servidor aceitou e termina sozinho (a lista se atualiza).
export type RefreshCoverResult = "ok" | "no-cover" | "rate-limited" | "andando";

/* BUSCAR A CAPA DE NOVO (29/12/2026). O servidor refaz a capa por conta
   própria (modo "completar"): a pessoa não precisa ficar com a tela aberta
   até 90 s. Edge antiga responde com a prévia e a gravação segue daqui. */
export async function refreshCoverOnce(r: Pick<SavedRef, "id" | "url">, accountId?: string | null): Promise<RefreshCoverResult> {
  let d: RespostaSalvar = {};
  try {
    const { data, error } = await supabase.functions.invoke("saved-fetch", { body: { url: r.url, completar: r.id, accountId: accountId ?? undefined } });
    // O supabase-js expõe a Response da edge em error.context; 429 = rate limit.
    if (error) return statusDoErro(error) === 429 ? "rate-limited" : "no-cover";
    d = (data ?? {}) as RespostaSalvar;
  } catch { return "no-cover"; }
  if (d.aceito) { refazendo.set(r.id, Date.now() + JANELA_CHEGANDO_MS); return "andando"; }
  if (!d.thumbnail) return "no-cover";
  const patch: Partial<SavedRef> = { thumbnail_url: d.thumbnail };
  if (d.media_type) patch.media_type = d.media_type;
  const { error } = await sbFrom("saved_refs").update(patch as never).eq("id", r.id);
  if (error) throw error;
  return "ok";
}

// Recaptura a capa de um salvo antigo (capa morta) via botão por card.
export function useRefreshSavedCover() {
  const qc = useQueryClient();
  const { activeAccountId } = useActiveAccount();
  return useMutation({
    mutationFn: async (r: Pick<SavedRef, "id" | "url">) => {
      const res = await refreshCoverOnce(r, activeAccountId);
      if (res === "rate-limited") throw new Error("Limite atingido, tenta de novo em 1 minuto.");
      if (res === "no-cover") throw new Error("Não consegui recuperar a capa.");
      return res;
    },
    onSuccess: (res) => { qc.invalidateQueries({ queryKey: ["saved-refs"] }); toast.success(res === "andando" ? "Buscando a capa. Ela aparece em instantes." : "Capa atualizada!"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não consegui atualizar a capa."),
  });
}

// Recupera EM LOTE as capas faltantes: processa uma a uma, em sequência, com um
// pequeno delay entre cada pra ficar abaixo de 20/min. Para gracioso no 429.
const RECOVER_DELAY_MS = 3200;

export function useRecoverMissingCovers() {
  const qc = useQueryClient();
  const { activeAccountId } = useActiveAccount();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const cancelRef = useRef(false);

  // Cancelamento simples: marca a flag e o loop para na próxima volta.
  const cancel = () => { cancelRef.current = true; };

  const recover = async (missing: Pick<SavedRef, "id" | "url">[]) => {
    if (running || missing.length === 0) return;
    cancelRef.current = false;
    setRunning(true);
    setProgress({ done: 0, total: missing.length });
    let hitLimit = false;
    try {
      for (let i = 0; i < missing.length; i++) {
        if (cancelRef.current) break;
        setProgress({ done: i + 1, total: missing.length }); // "X de N" (o que está processando)
        const res = await refreshCoverOnce(missing[i], activeAccountId);
        if (res === "rate-limited") { hitLimit = true; break; }
        // Delay só se ainda houver próximo e ninguém cancelou.
        if (i < missing.length - 1 && !cancelRef.current) {
          await new Promise((resolve) => setTimeout(resolve, RECOVER_DELAY_MS));
        }
      }
    } finally {
      setRunning(false);
      // As que deram certo já foram persistidas; recarrega pra as capas aparecerem.
      qc.invalidateQueries({ queryKey: ["saved-refs"] });
    }
    if (hitLimit) toast.error("Limite atingido, tenta de novo em 1 minuto.");
    else if (!cancelRef.current) toast.success("Pedido feito. As capas aparecem em instantes.");
  };

  return { running, progress, recover, cancel };
}

export function useDeleteSavedRef() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbFrom("saved_refs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["saved-refs"] }); toast.success("Removido dos salvos."); },
    onError: () => toast.error("Não consegui remover."),
  });
}
