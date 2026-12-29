import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import type { Post } from "@/hooks/usePosts";
import type { MetricasIg } from "@/lib/historico";

/* Dados do Histórico: TODOS os posts publicados da conta (as contas do
   período e do ranking precisam do conjunto inteiro, não da página de 40) e a
   leitura mais recente do Instagram de cada um. */

// social_insights e a RPC nova não estão no types.ts gerado pelo Lovable.
const sb = supabase as unknown as {
  from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
};

export type LeituraIg = { post_id: string; metrics: MetricasIg; captured_at: string; permalink: string | null; thumbnail_url: string | null; media_type: string | null };

/* Walter, 29/12/2026 ("precisa ser todo aplicativo RAPIDO e FLUIDO"): a lista
   pedia select("*") de TODOS os posts publicados. Cada post carrega roteiro,
   seções e mídias em jsonb, então uma conta com centenas de posts baixava
   megabytes pra mostrar título e número. Agora vêm só as colunas que o
   Histórico e o Relatórios usam. O Reaproveitar só lê título, legenda,
   formato, rede e pilar, que estão aqui. */
const COLUNAS = "id,user_id,title,format,platform,pillar_id,status,published_at,cover_url,ig_permalink,hook,caption,result_reach,result_views,result_saves,result_shares,result_comments";

export type PostHistorico = Pick<Post,
  "id" | "user_id" | "title" | "format" | "platform" | "pillar_id" | "status" | "published_at" | "cover_url" | "ig_permalink"
  | "hook" | "caption" | "result_reach" | "result_views" | "result_saves" | "result_shares" | "result_comments">;

export function useHistoricoPosts() {
  const { activeAccountId: userId } = useActiveAccount();
  return useQuery<PostHistorico[]>({
    queryKey: ["historico-posts", userId],
    enabled: !!userId,
    refetchOnMount: "always",
    queryFn: async () => {
      const todos: PostHistorico[] = [];
      for (let de = 0; de < 5000; de += 1000) {
        const { data, error } = await supabase
          .from("posts").select(COLUNAS)
          .eq("user_id", userId!).eq("status", "publicado").is("deleted_at", null)
          .order("published_at", { ascending: false })
          .range(de, de + 999);
        if (error) throw error;
        todos.push(...((data ?? []) as unknown as PostHistorico[]));
        if (!data || data.length < 1000) break;
      }
      return todos;
    },
  });
}

export function useLeiturasIg(ids: string[]) {
  const { activeAccountId: userId } = useActiveAccount();
  return useQuery<Map<string, LeituraIg>>({
    // A chave era a lista inteira de ids colada (dezenas de KB refeitos a cada
    // render). Conta, quantidade e as duas pontas dizem a mesma coisa.
    queryKey: ["historico-ig", userId, ids.length, ids[0] ?? null, ids[ids.length - 1] ?? null],
    enabled: ids.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const m = new Map<string, LeituraIg>();
      for (let i = 0; i < ids.length; i += 150) {
        const { data, error } = await sb.from("social_insights")
          .select("post_id,metrics,captured_at,permalink,thumbnail_url,media_type")
          .in("post_id", ids.slice(i, i + 150));
        if (error) throw error;
        for (const r of (data ?? []) as LeituraIg[]) {
          const atual = m.get(r.post_id);
          if (!atual || (r.captured_at ?? "") > (atual.captured_at ?? "")) m.set(r.post_id, r);
        }
      }
      return m;
    },
  });
}

/* Quantos posts estão em criação agora (só a contagem, sem baixar os posts).
   O Relatórios usa pra sugerir "termine 1 dos N posts em criação". */
export function usePostsEmCriacao() {
  const { activeAccountId: userId } = useActiveAccount();
  return useQuery<number>({
    queryKey: ["posts-em-criacao", userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("posts").select("id", { count: "exact", head: true })
        .eq("user_id", userId!).is("deleted_at", null).not("is_draft", "is", true)
        .neq("status", "publicado");
      if (error) throw error;
      return count ?? 0;
    },
  });
}

/* JUNTAR PILARES REPETIDOS. A RPC (migração 20261107093000_juntar_pilares.sql)
   move posts e ideias pro pilar que fica e apaga o outro. Chamada com _ficar
   nulo ela não faz nada e só responde se existe: o botão some sem ela. */
export function useJuntarPilaresDisponivel() {
  const { activeAccountId: userId } = useActiveAccount();
  return useQuery<boolean>({
    queryKey: ["juntar-pilares-existe", userId],
    enabled: !!userId,
    staleTime: 30 * 60_000,
    retry: false,
    queryFn: async () => {
      const { error } = await sb.rpc("juntar_pilares", { _ficar: null, _sair: [] });
      return !error;
    },
  });
}

export function useJuntarPilares() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (grupos: { fica: string; saem: string[] }[]) => {
      let movidos = 0;
      for (const g of grupos) {
        const { data, error } = await sb.rpc("juntar_pilares", { _ficar: g.fica, _sair: g.saem });
        if (error) throw new Error(error.message ?? "erro");
        movidos += Number(data ?? 0);
      }
      return movidos;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pillars"] });
      void qc.invalidateQueries({ queryKey: ["historico-posts"] });
      void qc.invalidateQueries({ queryKey: ["ideas"] });
    },
  });
}
