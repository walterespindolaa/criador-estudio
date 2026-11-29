import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/* ═══════════════════════════════════════════════════════════════════════════
   SOCIAL MÍDIA E PRESTADOR EM TEMPO REAL (Walter, 29/11/2026)

   Plano "Cria completo nos três papéis", fase 3. Antes, as filas do prestador
   e o painel da social mídia perguntavam ao banco a cada 45 segundos. Agora
   escutam o Supabase Realtime e atualizam na hora.

   O que se escuta:
     * demanda_acompanhamento: uma linha por peça delegada, que os gatilhos do
       banco tocam a cada mudança que aparece no card (status, prazo, urgência,
       aprovação, recado no canal do prestador). A RLS dela só deixa passar o
       prestador da peça (com vínculo ativo) e quem age pela agência. O prestador
       não pode escutar `posts` direto: a RLS de posts não deixa ele ler, e ela
       não muda (migration 20261129000020).
     * notifications do próprio usuário: o sino atualiza sozinho e, de quebra,
       quem perdeu uma peça (delegação removida) refaz a fila.

   Um canal só por pessoa, por mais telas que usem o gancho (contagem de quem
   está usando). Se o canal cair, `useAoVivo()` vira false e as consultas
   voltam a perguntar a cada 45 s; com o canal de pé, a pergunta vira de 5 min,
   só como rede de segurança.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Chaves do react-query que dependem do que acontece numa peça delegada. */
const CHAVES_DA_PECA = [
  "parceiro-fila", "parceiro-entregues", "parceiro-card", "pecas-com-parceiros",
  "demanda-acompanhamento", "conversa-card", "conversas-parceiros", "pedidos-do-cliente",
  "post-urgente", "cria-posts", "operation-posts", "external-pending",
];

let canal: RealtimeChannel | null = null;
let donoDoCanal: string | null = null;
let usuarios = 0;
let aoVivo = false;
let espera: ReturnType<typeof setTimeout> | null = null;
const ouvintes = new Set<() => void>();

function avisarOuvintes(v: boolean) {
  if (aoVivo === v) return;
  aoVivo = v;
  for (const f of ouvintes) f();
}

/** Junta rajadas (vários gatilhos numa ação só) numa revalidação. */
function revalidarDepois(qc: QueryClient, chaves: string[]) {
  if (espera) clearTimeout(espera);
  espera = setTimeout(() => {
    espera = null;
    for (const k of chaves) void qc.invalidateQueries({ queryKey: [k] });
  }, 400);
}

function abrir(qc: QueryClient, userId: string) {
  if (canal && donoDoCanal === userId) return;
  fechar();
  donoDoCanal = userId;
  canal = supabase
    .channel(`ao-vivo-${userId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "demanda_acompanhamento" },
      () => revalidarDepois(qc, CHAVES_DA_PECA))
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
      () => revalidarDepois(qc, ["notifications", "notifications-unread", ...CHAVES_DA_PECA]))
    .subscribe((status) => {
      if (status === "SUBSCRIBED") avisarOuvintes(true);
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") avisarOuvintes(false);
    });
}

function fechar() {
  if (canal) void supabase.removeChannel(canal);
  canal = null;
  donoDoCanal = null;
  avisarOuvintes(false);
}

/** Liga o tempo real enquanto a tela estiver montada. Pode ser chamado por
 *  quantas telas quiser: o canal é um só. */
export function useSincroniaAoVivo() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    usuarios += 1;
    abrir(qc, userId);
    return () => {
      usuarios -= 1;
      // Espera um pouco: trocar de tela desmonta e monta de novo na sequência.
      setTimeout(() => { if (usuarios <= 0) fechar(); }, 1500);
    };
  }, [qc, userId]);
}

/** O canal está de pé? Decide o ritmo do polling de reserva. */
export function useAoVivo(): boolean {
  return useSyncExternalStore(
    (f) => { ouvintes.add(f); return () => ouvintes.delete(f); },
    () => aoVivo,
    () => false,
  );
}

/** Ritmo de revalidação das filas: 45 s sem tempo real, 5 min com ele. */
export function ritmoDaFila(vivo: boolean) {
  return {
    staleTime: 20_000,
    refetchInterval: vivo ? 5 * 60_000 : 45_000,
    refetchOnWindowFocus: true,
  } as const;
}
