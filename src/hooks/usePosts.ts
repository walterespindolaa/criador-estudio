import { useMutation, useQuery, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { toast } from "sonner";
import { gravarOuGuardar, linhaNoCache } from "@/lib/filaDeMudancas";
import type { Database } from "@/integrations/supabase/types";

export type Post = Database["public"]["Tables"]["posts"]["Row"];
type PostInsert = Database["public"]["Tables"]["posts"]["Insert"];
type PostUpdate = Database["public"]["Tables"]["posts"]["Update"];

export type CreatePostInput = Omit<PostInsert, "user_id" | "id" | "created_at" | "updated_at">;
export type UpdatePostInput = { id: string; updates: PostUpdate };

// Teto padrão pra não puxar histórico infinito (perf). Páginas que pedem menos passam um limit menor.
const DEFAULT_POSTS_CAP = 1000;

export function usePosts(options?: { limit?: number; enabled?: boolean }) {
  const { activeAccountId } = useActiveAccount();
  const queryClient = useQueryClient();
  const userId = activeAccountId;
  const limit = options?.limit ?? DEFAULT_POSTS_CAP;
  const queryKey = ["posts", userId, limit] as const;

  const {
    data: posts = [],
    isLoading,
    error,
  } = useQuery<Post[]>({
    queryKey,
    queryFn: async () => {
      // Pega os N mais recentes (desc + limit) e reverte pra ascendente,
      // preservando a ordem que as telas já esperavam.
      const { data, error } = await supabase
        .from("posts")
        .select("*")
        .eq("user_id", userId!)
        .is("deleted_at", null)
        .not("is_draft", "is", true)   // rascunhos do Cria Post não poluem o kanban pessoal
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      // Ordena pela ordem manual do kanban (board_order asc), created_at como desempate.
      return ((data ?? []) as Post[]).slice().sort((a, b) => {
        const ao = (a as { board_order?: number }).board_order ?? 0;
        const bo = (b as { board_order?: number }).board_order ?? 0;
        if (ao !== bo) return ao - bo;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });
    },
    // `enabled: false` deixa o hook montado sem buscar (painel da IA fechado).
    enabled: !!userId && options?.enabled !== false,
  });

  const createPost = useMutation({
    mutationFn: async (input: CreatePostInput): Promise<Post> => {
      if (!userId) throw new Error("Not authenticated");
      const { data, error } = await supabase
        .from("posts")
        .insert({ ...input, user_id: userId })
        .select()
        .single();
      if (error) throw error;
      return data as Post;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["posts", userId] }),
  });

  const updatePost = useMutation({
    // SEM INTERNET (29/11/2026): roda mesmo offline e guarda a mudança no
    // aparelho (lib/filaDeMudancas), que sobe quando a rede volta.
    networkMode: "always",
    mutationFn: async ({ id, updates }: UpdatePostInput): Promise<Post> => {
      const naTela = linhaNoCache<Post>(queryClient.getQueriesData({ queryKey: ["posts", userId] }), id);
      let salvo: Post | null = null;
      await gravarOuGuardar(
        { tabela: "posts", linha: id, patch: updates as Record<string, unknown>, base: naTela?.updated_at ?? null, rotulo: `o post "${naTela?.title ?? "sem título"}"` },
        async () => {
          const { data, error } = await supabase
            .from("posts")
            .update(updates)
            .eq("id", id)
            .select()
            .single();
          if (error) throw error;
          salvo = data as Post;
        },
      );
      return salvo ?? ({ ...(naTela ?? {}), ...updates, id } as Post);
    },
    // OTIMISTA: o cache é atualizado ANTES do servidor responder. É o que tira
    // o delay do kanban em "Por data" (mover de coluna usa updatePost, e o card
    // voltava pra origem enquanto o await rodava) e do arrastar no calendário.
    // Erro reverte pro snapshot; onSettled reconcilia com o servidor.
    onMutate: async ({ id, updates }: UpdatePostInput) => {
      await queryClient.cancelQueries({ queryKey: ["posts", userId] });
      const snapshot = queryClient.getQueriesData<Post[]>({ queryKey: ["posts", userId] });
      queryClient.setQueriesData<Post[]>({ queryKey: ["posts", userId] }, (old) =>
        Array.isArray(old) ? old.map((p) => (p.id === id ? ({ ...p, ...updates } as Post) : p)) : old,
      );
      return { snapshot };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.snapshot) for (const [key, data] of ctx.snapshot) queryClient.setQueryData(key, data);
    },
    onSettled: (_d, _e, vars) => {
      queryClient.invalidateQueries({ queryKey: ["posts", userId] });
      // O painel "Publicar no Instagram" lê data e hora do banco: sem isto, salvar
      // a data não liberava o "Publicar automaticamente" até recarregar a página.
      if (vars?.id) queryClient.invalidateQueries({ queryKey: ["ig-publicacao", vars.id] });
    },
  });

  const deletePost = useMutation({
    mutationFn: async (id: string): Promise<void> => {
      // Soft-delete: vai pra Lixeira (recuperável por 30 dias).
      const { error } = await supabase.from("posts").update({ deleted_at: new Date().toISOString() } as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["posts", userId] }),
  });

  // Reorder do kanban com UPDATE OTIMISTA: a UI move o card na hora (patch + re-sort
  // do cache), e a persistência roda em segundo plano. Sem isso o card "voltava e
  // pulava" depois do refetch.
  // Retorna true só quando TODOS os updates persistiram. Quem chama (confetti/audit
  // ao publicar) deve aguardar esse retorno antes de comemorar.
  const reorderPosts = async (changes: { id: string; board_order: number; status?: string; published_at?: string }[]): Promise<boolean> => {
    if (!changes.length) return true;
    const byId = new Map(changes.map((c) => [c.id, c]));
    // Snapshot pra rollback. O client do Supabase NÃO rejeita a promise em erro:
    // devolve { error }. Sem checar isso, uma falha (RLS/rede) deixava o card movido
    // na tela mas sem persistir, sumindo no próximo refetch e sem aviso nenhum.
    const snapshot = queryClient.getQueriesData<Post[]>({ queryKey: ["posts", userId] });
    queryClient.setQueriesData<Post[]>({ queryKey: ["posts", userId] }, (old) => {
      if (!Array.isArray(old)) return old;
      const next = old.map((p) => {
        const c = byId.get(p.id);
        return c ? ({ ...p, board_order: c.board_order, ...(c.status ? { status: c.status } : {}), ...(c.published_at ? { published_at: c.published_at } : {}) } as Post) : p;
      });
      next.sort((a, b) => {
        const ao = (a as { board_order?: number }).board_order ?? 0;
        const bo = (b as { board_order?: number }).board_order ?? 0;
        if (ao !== bo) return ao - bo;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });
      return next;
    });
    const results = await Promise.all(changes.map((c) =>
      supabase.from("posts").update({ board_order: c.board_order, ...(c.status ? { status: c.status } : {}), ...(c.published_at ? { published_at: c.published_at } : {}) } as never).eq("id", c.id),
    ));
    const failed = results.find((r) => r.error);
    if (failed) {
      // Reverte o cache pro estado de antes e avisa, em vez de mentir pra pessoa.
      for (const [key, data] of snapshot) queryClient.setQueryData(key, data);
      toast.error("Não consegui salvar a ordem. Tente de novo.");
      queryClient.invalidateQueries({ queryKey: ["posts", userId] });
      return false;
    }
    return true;
  };

  return { posts, isLoading, error, createPost, updatePost, deletePost, reorderPosts };
}

// Lista paginada de posts publicados (Histórico), carrega em lotes com "Carregar mais".
export function usePublishedPostsInfinite(pageSize = 40) {
  const { activeAccountId } = useActiveAccount();
  const userId = activeAccountId;
  return useInfiniteQuery({
    queryKey: ["posts-published-infinite", userId, pageSize] as const,
    enabled: !!userId,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const from = (pageParam as number) * pageSize;
      const to = from + pageSize - 1;
      const { data, error } = await supabase
        .from("posts")
        .select("*")
        .eq("user_id", userId!)
        .eq("status", "publicado")
        .is("deleted_at", null)
        .order("published_at", { ascending: false })
        .range(from, to);
      if (error) throw error;
      return (data ?? []) as Post[];
    },
    getNextPageParam: (lastPage, allPages) => (lastPage.length === pageSize ? allPages.length : undefined),
  });
}

// Contagem total de posts publicados (pro cabeçalho do Histórico ficar exato).
export function usePublishedPostsCount() {
  const { activeAccountId } = useActiveAccount();
  const userId = activeAccountId;
  return useQuery<number>({
    queryKey: ["posts-published-count", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("posts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId!)
        .eq("status", "publicado")
        .is("deleted_at", null);
      if (error) throw error;
      return count ?? 0;
    },
  });
}
