import { useMemo } from "react";
import { useExternalClients } from "@/hooks/useCriaPost";
import { useCrmClients } from "@/hooks/useCrm";
import { clienteInativo } from "@/lib/cliente-status";

/* PORTAIS DE CLIENTE INATIVO (Gabriela, 03/12/2026: "aqui ainda aparece cliente
   inativo Veltron, Lorem"). Mesma regra da central de Aprovações: a ficha do
   CRM manda (data de encerramento passada = inativo) e o portal desligado
   também conta. Devolve os ids de external_clients. */
export function useClientesInativos(): Set<string> {
  const { clients } = useExternalClients();
  const { data: crm = [] } = useCrmClients();
  return useMemo(() => {
    const fichas = new Set(crm.filter((c) => clienteInativo(c) || c.status === "inativo").map((c) => c.id));
    return new Set(clients.filter((c) => c.active === false || (!!c.crm_client_id && fichas.has(c.crm_client_id))).map((c) => c.id));
  }, [clients, crm]);
}
