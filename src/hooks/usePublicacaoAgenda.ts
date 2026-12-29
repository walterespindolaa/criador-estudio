import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PubDeRede } from "@/lib/publicacaoAgenda";

/* ═══════════════════════════════════════════════════════════════════════════
   PUBLICAR PELA AGENDA: os dados que a agenda precisa em lote.

   Walter, 29/12/2026: a agenda vira a fila de operação da social mídia. O card
   precisa mostrar o estado num relance (agendado com hora, na fila, publicado
   com link, erro com motivo) sem abrir post por post. Aqui são leituras em
   lote dos posts visíveis e o "agendar todos", que chama a MESMA RPC da
   conferência final (ig_conferir_publicacao), uma vez por post. Nada de fila
   paralela: o robô que publica é o de sempre.
   ═══════════════════════════════════════════════════════════════════════════ */

// types.ts é travado: colunas de publicação e RPCs passam pelos casts.
type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
type AnyRpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

export type EstadoIgDoCard = { publicar_em: string | null; publish_error: string | null; ig_permalink: string | null; publish_sem_aprovacao_motivo: string | null };
export type EstadoPublicacaoAgenda = { ig: Map<string, EstadoIgDoCard>; redes: Map<string, PubDeRede[]> };

// A lista de ids vai na URL: em pedaços pra não estourar o limite do endereço.
const PEDACO = 120;
function emPedacos<T>(l: T[]): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < l.length; i += PEDACO) r.push(l.slice(i, i + PEDACO));
  return r;
}

/** Estado de publicação dos posts visíveis na agenda.
 *  idsComIg: posts que já têm publish_status (só esses têm hora, link ou erro).
 *  idsTodos: posts do período (pra achar LinkedIn, YouTube e TikTok).
 *  A chave começa com "external-posts-all" de propósito: tudo que já invalida
 *  a agenda depois de agendar ou publicar (useInvalidarPublicacao,
 *  invalidatePostsEverywhere) atualiza estes selos junto. */
export function useEstadoPublicacaoAgenda(idsComIg: string[], idsTodos: string[]) {
  const kIg = [...idsComIg].sort();
  const kTodos = [...idsTodos].sort();
  return useQuery<EstadoPublicacaoAgenda>({
    queryKey: ["external-posts-all", "estado-publicacao", kIg, kTodos],
    enabled: kTodos.length > 0,
    staleTime: 30_000,
    // Tem post na fila: confere a cada minuto pra o card virar "Publicado" sozinho.
    refetchInterval: kIg.length > 0 ? 60_000 : false,
    queryFn: async () => {
      const ig = new Map<string, EstadoIgDoCard>();
      const redes = new Map<string, PubDeRede[]>();
      await Promise.all([
        ...emPedacos(kIg).map(async (ids) => {
          const { data } = await sbFrom("posts").select("id, publicar_em, publish_error, ig_permalink, publish_sem_aprovacao_motivo").in("id", ids);
          for (const r of ((data as unknown as Array<EstadoIgDoCard & { id: string }> | null) ?? [])) ig.set(r.id, r);
        }),
        ...emPedacos(kTodos).map(async (ids) => {
          // Sem acesso à tabela (RLS) = sem selo das outras redes; não é erro de tela.
          const { data } = await sbFrom("post_publicacoes").select("post_id, rede, status, permalink, erro").in("post_id", ids).neq("status", "cancelado");
          for (const r of ((data as unknown as Array<PubDeRede & { post_id: string }> | null) ?? [])) {
            (redes.get(r.post_id) ?? redes.set(r.post_id, []).get(r.post_id)!).push(r);
          }
        }),
      ]);
      return { ig, redes };
    },
  });
}

export type ConexaoIgDoPost = { post_id: string; username: string | null; pode_publicar: boolean; motivo: string | null };

/** Conexão do Instagram de vários posts de uma vez (mesma regra do
 *  ig_conexao_do_post: dono, equipe ativa ou agência; parceiro não). */
export function useConexoesIgDosPosts(ids: string[], ligado = true) {
  const k = [...ids].sort().slice(0, 300);
  return useQuery<Map<string, ConexaoIgDoPost>>({
    queryKey: ["publicacoes-status", k.join(",")],
    enabled: ligado && k.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("ig_status_publicacoes", { _post_ids: k });
      if (error) return new Map();
      return new Map(((data as ConexaoIgDoPost[] | null) ?? []).map((c) => [c.post_id, c]));
    },
  });
}

export type ResultadoDoLote = { id: string; ok: boolean; erro: string | null };

/** "Agendar todos nos horários marcados": confere e põe na fila um por um, pela
 *  mesma RPC do popup de conferência. Um que falha não derruba os outros; o
 *  banco recusa quem já está na fila ou publicado (não duplica). */
export async function agendarEmLote(ids: string[], rpc: AnyRpc): Promise<ResultadoDoLote[]> {
  const r: ResultadoDoLote[] = [];
  // Um por vez e sem repetir id: a mesma chamada do popup de conferência,
  // sempre no horário do post (_agora false) e sem motivo (só post aprovado).
  for (const id of [...new Set(ids)]) {
    try {
      const { error } = await rpc("ig_conferir_publicacao", { _post_id: id, _motivo: null, _agora: false });
      r.push({ id, ok: !error, erro: error?.message ?? null });
    } catch (e) {
      r.push({ id, ok: false, erro: e instanceof Error ? e.message : "Sem conexão. Tente de novo." });
    }
  }
  return r;
}

export function useAgendarEmLote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => agendarEmLote(ids, sbRpc),
    onSettled: () => {
      for (const k of ["posts", "cria-posts", "external-posts-all", "manager-calendar", "publicacoes", "ig-publicacao"]) {
        void qc.invalidateQueries({ queryKey: [k] });
      }
    },
  });
}
