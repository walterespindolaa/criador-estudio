import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAoVivo, useSincroniaAoVivo } from "@/hooks/useSincroniaAoVivo";
import { aindaNaoExisteNoBanco } from "@/hooks/useParceiro";
import { juntarCaixa, totalPraLer, type ConversaDaDemanda, type PropostaNaCaixa } from "@/lib/caixaMensagens";

/* ═══════════════════════════════════════════════════════════════════════════
   CAIXA DE MENSAGENS DO PRESTADOR (Walter, 29/12/2026)

   Duas origens, uma lista: as conversas dos cards (com a agência) e as
   propostas do Criakut. O banco continua sendo o mesmo de cada uma: aqui só
   se lê. Escrever segue pelos ganchos que já existiam (parceiro_comentar no
   card, criakut_mensagem na proposta), então não nasce um segundo chat.

   types.ts é travado: RPC nova passa pelo cast, como no useParceiro.
   ═══════════════════════════════════════════════════════════════════════════ */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbRpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args);

type Conversas = {
  linhas: ConversaDaDemanda[];
  /** false = a migration 20261229000800 ainda não rodou: a tela cai no modo
   *  antigo (lista as peças abertas, sem prévia nem contador). */
  disponivel: boolean;
};

/** As conversas dos cards do prestador, com o que ele ainda não leu. */
export function useConversasDoParceiro(ativo = true) {
  const { user } = useAuth();
  useSincroniaAoVivo();
  const aoVivo = useAoVivo();
  return useQuery<Conversas>({
    /* Começa com "conversas-parceiros" de propósito: o tempo real
       (useSincroniaAoVivo) e o carimbo de leitura (useMarcarConversaLida) já
       revalidam tudo que começa com essa chave. */
    queryKey: ["conversas-parceiros", "do-prestador", user?.id],
    enabled: !!user && ativo,
    refetchInterval: aoVivo ? 5 * 60_000 : 45_000,
    staleTime: 20_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_minhas_conversas");
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return { linhas: [], disponivel: false };
        throw error;
      }
      return { linhas: (data ?? []) as ConversaDaDemanda[], disponivel: true };
    },
  });
}

/** As propostas do Criakut na mesma chave do useMinhasPropostas (divide o
 *  cache com a tela de Propostas), só com o ritmo escolhido por quem chama: o
 *  selo do menu pergunta devagar, a caixa aberta pergunta mais rápido. Se o
 *  Criakut falhar, a caixa segue de pé só com as agências. */
export function usePropostasDaCaixa(ritmoMs: number, ativo = true) {
  const { user } = useAuth();
  return useQuery<PropostaNaCaixa[]>({
    queryKey: ["criakut-propostas", user?.id],
    enabled: !!user?.id && ativo,
    refetchInterval: ritmoMs,
    staleTime: 20_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("criakut_minhas_propostas");
      if (error) return [];
      return (data ?? []) as PropostaNaCaixa[];
    },
  });
}

/** A caixa inteira: peças e Criakut juntos, a mais recente em cima. */
export function useCaixaDoParceiro(ritmoCriakutMs = 30_000, ativo = true) {
  const conversas = useConversasDoParceiro(ativo);
  const propostas = usePropostasDaCaixa(ritmoCriakutMs, ativo);
  const linhas = conversas.data?.linhas;
  const fios = useMemo(() => juntarCaixa(linhas ?? [], propostas.data ?? []), [linhas, propostas.data]);
  return {
    fios,
    conversas: linhas ?? [],
    /** A caixa de peças já existe no banco? */
    disponivel: conversas.data?.disponivel ?? true,
    carregando: conversas.isLoading || propostas.isLoading,
    erro: conversas.isError,
    tentarDeNovo: () => { void conversas.refetch(); void propostas.refetch(); },
    tentando: conversas.isFetching,
  };
}

/** O número do selo "Mensagens" no menu do prestador. Pergunta pouco (2 min
 *  no Criakut; as peças vêm pelo tempo real) pra não pesar em toda tela. */
export function useMensagensPraLer(ativo: boolean): number {
  const { fios } = useCaixaDoParceiro(120_000, ativo);
  return useMemo(() => totalPraLer(fios), [fios]);
}

/** Até quando o outro lado leu a conversa do card ("visto"). Sem a migration,
 *  devolve null e a tela simplesmente não mostra o visto. */
export function useVistoPeloOutro(postId: string | null, qtdFalas: number) {
  return useQuery<string | null>({
    queryKey: ["conversas-parceiros", "visto", postId, qtdFalas],
    enabled: !!postId,
    staleTime: 15_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("conversa_vista_pelo_outro", { _post_id: postId });
      if (error) return null;
      return (data ?? null) as string | null;
    },
  });
}
