import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { gravarOuGuardar, linhaNoCache } from "@/lib/filaDeMudancas";
import type { Database } from "@/integrations/supabase/types";

export type Task = Database["public"]["Tables"]["tasks"]["Row"];
type TaskInsert = Database["public"]["Tables"]["tasks"]["Insert"];

export type CreateTaskInput = Pick<
  TaskInsert,
  "title" | "priority" | "status" | "due_date" | "post_id" | "description"
>;
export type UpdateTaskStatusInput = { id: string; status: string };

export function useTasks(options?: { limit?: number }) {
  const { activeAccountId } = useActiveAccount();
  const queryClient = useQueryClient();
  const userId = activeAccountId;
  const limit = options?.limit;
  const queryKey = ["tasks", userId, limit ?? null] as const;

  const {
    data: tasks = [],
    isLoading,
    error,
  } = useQuery<Task[]>({
    queryKey,
    queryFn: async () => {
      let query = supabase
        .from("tasks")
        .select("*")
        .eq("user_id", userId!);
      if (limit) query = query.limit(limit);
      const { data, error } = await query.order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Task[];
    },
    enabled: !!userId,
  });

  const createTask = useMutation({
    mutationFn: async (input: CreateTaskInput): Promise<Task> => {
      if (!userId) throw new Error("Not authenticated");
      const { data, error } = await supabase
        .from("tasks")
        .insert({ ...input, user_id: userId })
        .select()
        .single();
      if (error) throw error;
      return data as Task;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks", userId] }),
  });

  // SEM INTERNET (29/11/2026): as duas edições de tarefa rodam offline e
  // guardam a mudança no aparelho (lib/filaDeMudancas).
  const tarefaNaTela = (id: string) => linhaNoCache<Task>(queryClient.getQueriesData({ queryKey: ["tasks", userId] }), id);

  const updateTaskStatus = useMutation({
    networkMode: "always",
    mutationFn: async ({ id, status }: UpdateTaskStatusInput): Promise<Task> => {
      const naTela = tarefaNaTela(id);
      let salvo: Task | null = null;
      await gravarOuGuardar(
        { tabela: "tasks", linha: id, patch: { status }, base: naTela?.updated_at ?? null, rotulo: `a tarefa "${naTela?.title ?? ""}"` },
        async () => {
          const { data, error } = await supabase
            .from("tasks")
            .update({ status, updated_at: new Date().toISOString() })
            .eq("id", id)
            .select()
            .single();
          if (error) throw error;
          salvo = data as Task;
        },
      );
      return salvo ?? ({ ...(naTela ?? {}), status, id } as Task);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks", userId] }),
  });

  // Editar a tarefa inteira. Antes só existia troca de STATUS: pra corrigir um
  // título ou um prazo a pessoa tinha que apagar e criar de novo.
  const updateTask = useMutation({
    networkMode: "always",
    mutationFn: async ({ id, ...patch }: { id: string } & Partial<Pick<Task, "title" | "description" | "priority" | "status" | "due_date" | "post_id">>): Promise<void> => {
      const naTela = tarefaNaTela(id);
      await gravarOuGuardar(
        { tabela: "tasks", linha: id, patch, base: naTela?.updated_at ?? null, rotulo: `a tarefa "${patch.title ?? naTela?.title ?? ""}"` },
        async () => {
          const { error } = await supabase.from("tasks").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
          if (error) throw error;
        },
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks", userId] }),
  });

  const deleteTask = useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const { error } = await supabase.from("tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks", userId] }),
  });

  return { tasks, isLoading, error, createTask, updateTask, updateTaskStatus, deleteTask };
}
