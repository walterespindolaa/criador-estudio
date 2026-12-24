import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";

/* RECADOS DO DIA (Gabriela, 14/12/2026: "o cliente pode deixar comentários nos
   dias, fazer solicitações"). O cliente escreve pelo link de aprovação; aqui a
   social mídia lê, responde e marca como resolvido. Só vale pro cliente que
   aprova por link: quem tem o Cria comenta dentro do Cria dele. */

// types.ts é travado: tabela nova passa por cast.
type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;

export type RecadoDia = {
  id: string; dia: string; autor: "cliente" | "equipe"; tipo: "comentario" | "pedido";
  texto: string; resolvido_em: string | null; created_at: string;
};

export function useRecadosDia(externalClientId: string | null) {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  const key = ["recados-dia", externalClientId];

  const q = useQuery({
    queryKey: key,
    enabled: !!externalClientId && !!agencyOwnerId,
    staleTime: 30_000,
    queryFn: async (): Promise<RecadoDia[]> => {
      const { data, error } = await sbFrom("portal_recados_dia")
        .select("id, dia, autor, tipo, texto, resolvido_em, created_at")
        .eq("external_client_id", externalClientId!)
        .order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return ((data ?? []) as unknown as RecadoDia[]).reverse();
    },
  });

  const responder = useMutation({
    mutationFn: async ({ dia, texto }: { dia: string; texto: string }) => {
      const { error } = await sbFrom("portal_recados_dia").insert({
        manager_id: agencyOwnerId!, external_client_id: externalClientId!, dia, autor: "equipe", texto,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Resposta no link do cliente."); void qc.invalidateQueries({ queryKey: key }); },
    onError: () => toast.error("Não consegui enviar a resposta. Tente de novo."),
  });

  const resolver = useMutation({
    mutationFn: async ({ id, resolvido }: { id: string; resolvido: boolean }) => {
      const { error } = await sbFrom("portal_recados_dia")
        .update({ resolvido_em: resolvido ? new Date().toISOString() : null } as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
    onError: () => toast.error("Não consegui marcar. Tente de novo."),
  });

  return { recados: q.data ?? [], responder, resolver };
}
