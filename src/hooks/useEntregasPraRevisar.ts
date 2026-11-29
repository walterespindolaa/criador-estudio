import { useMemo } from "react";
import { useCrmClients } from "@/hooks/useCrm";
import { useExternalClients } from "@/hooks/useCriaPost";
import { useMeusParceiros, usePecasComParceiros, usePedidosDoCliente, type PecaExterna, type PedidoDoCliente } from "@/hooks/useParceiro";
import { useActiveAccount } from "@/contexts/AccountContext";
import { hojeBR } from "@/lib/date-br";

/* ═══════════════════════════════════════════════════════════════════════════
   A PRODUÇÃO COM A EQUIPE, PRA FORA DO PAINEL DE EQUIPE (Walter, 29/11/2026;
   plano do Cria completo, fase 3, mockup aprovado)

   O Hoje do Início e a central de Aprovações precisam das mesmas duas listas
   que o painel Equipe > Produção já monta: as entregas esperando a social
   mídia revisar e as demandas com prazo vencido. A regra de "revisar" é a
   MESMA do painel (entregue e ainda não foi pro cliente, menos o que ela
   assumiu com "Eu resolvo"), pra as três telas nunca discordarem.
   Só posts: material revisa dentro do card dele, no painel de Produção.
   ═══════════════════════════════════════════════════════════════════════════ */

export type PecaDaEquipe = PecaExterna & {
  /** Nome do cliente, já resolvido (portal do Cria Post ou ficha do CRM). */
  clienteNome: string;
  clienteCrmId: string | null;
  parceiroNome: string | null;
  /** Rota que abre a peça certa. */
  to: string;
  /** Pedido de ajuste do cliente final ainda não tratado. */
  pedido: PedidoDoCliente | null;
};

export function useEntregasPraRevisar() {
  const { data: parceiros = [] } = useMeusParceiros();
  const { data: pecas = [], isLoading } = usePecasComParceiros(parceiros.length > 0);
  const { clients: extClients } = useExternalClients();
  const { data: crmClients = [] } = useCrmClients();
  const { agencyOwnerId } = useActiveAccount();

  const base = useMemo(() => {
    const nomeParceiro = new Map(parceiros.map((p) => [p.member_id, p.nome] as const));
    const extById = new Map(extClients.map((e) => [e.id, e] as const));
    return pecas.map((p) => {
      const ext = p.external_client_id ? extById.get(p.external_client_id) : undefined;
      // Post da conta Cria do cliente (sem portal): o cliente é a ficha ligada àquela conta.
      const fichaDaConta = !ext && p.user_id && p.user_id !== agencyOwnerId
        ? crmClients.find((c) => c.cria_owner_id === p.user_id) : undefined;
      const crmId = ext?.crm_client_id ?? fichaDaConta?.id ?? null;
      const to = ext?.crm_client_id
        ? `/socialmidia/clientes/${ext.crm_client_id}/posts?post=${p.id}`
        : fichaDaConta ? `/socialmidia/clientes/${fichaDaConta.id}/kanban-cliente`
        : `/socialmidia/equipe/producao?post=${p.id}`;
      return {
        ...p,
        clienteNome: ext?.name ?? fichaDaConta?.name ?? "Sem cliente",
        clienteCrmId: crmId,
        parceiroNome: nomeParceiro.get(p.assignee_id) ?? null,
        to,
      };
    });
  }, [pecas, parceiros, extClients, crmClients, agencyOwnerId]);

  const brutas = useMemo(
    () => base.filter((p) => p.producao_status === "entregue" && !["pendente", "aprovado", "postado", "arquivado"].includes(p.approval_status ?? "")),
    [base]);
  const { data: pedidos = {} } = usePedidosDoCliente(brutas.filter((p) => p.approval_status === "ajuste_solicitado").map((p) => p.id));

  return useMemo(() => {
    const praRevisar: PecaDaEquipe[] = brutas
      .map((p) => ({ ...p, pedido: pedidos[p.id] ?? null }))
      .filter((p) => {
        // "Eu resolvo" tira da fila até o parceiro entregar de novo ou o cliente pedir outro ajuste.
        const a = p.revisao_assumida_em;
        if (!a) return true;
        if (p.entregue_em && p.entregue_em > a) return true;
        return !!p.pedido && p.pedido.em > a;
      })
      .sort((a, b) => (a.entregue_em ?? "").localeCompare(b.entregue_em ?? ""));
    const hoje = hojeBR();
    const atrasadas: PecaDaEquipe[] = base
      .filter((p) => p.producao_status !== "entregue" && !!p.prazo_producao && p.prazo_producao < hoje && p.approval_status !== "arquivado")
      .map((p) => ({ ...p, pedido: null }));
    return { praRevisar, atrasadas, isLoading };
  }, [brutas, base, pedidos, isLoading]);
}
