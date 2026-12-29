import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { msgErroCriakut, rpcCriakut } from "@/hooks/useCriakut";
import type { Conversa, Mensagem } from "@/lib/criakut";
import {
  PAGINA_CHAT, alternarReacao, aplicarMudancaAoVivo, chatNovo, definirReacao, mesclarMensagens, trocarMensagem,
  type LinhaMensagemAoVivo,
} from "@/lib/criakutChat";

/* CONVERSA ESTILO TELEGRAM (Walter, 29/12/2026). Este arquivo liga a conversa
   da proposta ao tempo real do Supabase e às portas novas do banco (reagir,
   editar, apagar, marcar como lida, buscar mensagens antigas).

   Dois canais por conversa, abertos só enquanto ela está na tela:
     · criakut-dados:<id>  mudanças das tabelas (mensagens, reações, leituras).
       Quem recebe é decidido pela RLS de cada tabela.
     · criakut-chat:<id>   canal PRIVADO só pro "digitando" (broadcast). O banco
       só deixa entrar quem é da conversa. Se não conectar, só não tem "digitando".
   Com o canal de dados de pé a conversa para de perguntar pro banco de 15 em 15
   segundos. Se o canal cair, o ritmo antigo volta sozinho (ver useConversa). */

const ESPERA_REVALIDAR_MS = 150;
const DIGITANDO_ENVIA_A_CADA_MS = 2500;
const DIGITANDO_SOME_EM_MS = 4500;

const sufixo = () => Math.random().toString(36).slice(2, 8);

type LinhaReacaoAoVivo = { mensagem_id: string; user_id: string; emoji: string | null };
type Carga<T> = { new: T | Record<string, never> };

/** Guarda tudo que a tela já viu da conversa (as 50 últimas que o banco manda,
 *  mais as páginas antigas que a pessoa foi buscando) e mantém isso em dia. */
export function useChatCriakut(id: string, conversa: Conversa | null | undefined, aoMudarVivo: (v: boolean) => void) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const qc = useQueryClient();
  const novo = chatNovo(conversa?.chat);
  const chave = useMemo(() => ["criakut-conversa", userId, id] as const, [userId, id]);

  /* extras: o que já passou pela tela e pode não estar mais nas 50 últimas. */
  const [extras, setExtras] = useState<Mensagem[]>([]);
  const [temMaisAntigas, setTemMaisAntigas] = useState<boolean | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [outroDigitando, setOutroDigitando] = useState(false);
  const cabeca = conversa?.mensagens;
  const mensagens = useMemo(() => mesclarMensagens(extras, cabeca ?? []), [extras, cabeca]);
  useEffect(() => { if (cabeca) setExtras((a) => mesclarMensagens(a, cabeca)); }, [cabeca]);
  const temMais = novo && (temMaisAntigas ?? !!conversa?.chat?.tem_mais);

  /** Muda uma mensagem nas duas memórias (a da tela e a do React Query). */
  const remendar = useCallback((msgId: string, mudar: (m: Mensagem) => Mensagem) => {
    setExtras((a) => trocarMensagem(a, msgId, mudar));
    qc.setQueryData<Conversa | null>(chave, (c) => {
      if (!c) return c;
      const lista = trocarMensagem(c.mensagens, msgId, mudar);
      return lista === c.mensagens ? c : { ...c, mensagens: lista };
    });
  }, [qc, chave]);

  const revalidar = useCallback(() => {
    void qc.invalidateQueries({ queryKey: chave });
    void qc.invalidateQueries({ queryKey: ["criakut-propostas"] });
  }, [qc, chave]);

  /* ── TEMPO REAL ─────────────────────────────────────────────────────────── */
  const canalDigitando = useRef<RealtimeChannel | null>(null);
  const digitandoPronto = useRef(false);
  const ultimoAviso = useRef(0);
  useEffect(() => {
    if (!novo || !userId) return;
    let espera: ReturnType<typeof setTimeout> | null = null;
    let some: ReturnType<typeof setTimeout> | null = null;
    let jaConectou = false;
    const revalidarDepois = () => {
      if (espera) clearTimeout(espera);
      espera = setTimeout(() => { espera = null; revalidar(); }, ESPERA_REVALIDAR_MS);
    };
    const filtro = `proposta_id=eq.${id}`;
    /* Sufixo único no nome: o cliente do Supabase devolve o MESMO canal pra um
       nome repetido, e reabrir a conversa antes do canal anterior terminar de
       fechar pegaria um canal morrendo. */
    const dados = supabase
      .channel(`criakut-dados:${id}:${sufixo()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "criakut_mensagens", filter: filtro }, (p: Carga<LinhaMensagemAoVivo>) => {
        const linha = p.new as LinhaMensagemAoVivo;
        // Edição, apagar ou moderação de mensagem antiga (fora das 50 últimas) não volta na revalidação: aplica direto.
        if (linha?.id) setExtras((a) => aplicarMudancaAoVivo(a, linha));
        revalidarDepois();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "criakut_reacoes", filter: filtro }, (p: Carga<LinhaReacaoAoVivo>) => {
        const r = p.new as LinhaReacaoAoVivo;
        if (r?.mensagem_id) setExtras((a) => trocarMensagem(a, r.mensagem_id, (m) => ({ ...m, reacoes: definirReacao(m.reacoes, r.emoji, r.user_id === userId) })));
        revalidarDepois();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "criakut_leituras", filter: filtro }, revalidarDepois)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          // Voltou depois de cair: busca o que pode ter passado enquanto estava fora.
          if (jaConectou) revalidar();
          jaConectou = true;
          aoMudarVivo(true);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") aoMudarVivo(false);
      });

    /* O nome deste canal é fixo (os dois lados precisam do mesmo e a policy do
       banco confere o formato). Se der erro ao abrir, a conversa só fica sem o
       "digitando". */
    let digitando: RealtimeChannel | null = null;
    try {
      digitando = supabase
        .channel(`criakut-chat:${id}`, { config: { private: true } })
        .on("broadcast", { event: "digitando" }, () => {
          setOutroDigitando(true);
          if (some) clearTimeout(some);
          some = setTimeout(() => setOutroDigitando(false), DIGITANDO_SOME_EM_MS);
        })
        .subscribe((status) => { digitandoPronto.current = status === "SUBSCRIBED"; });
    } catch { digitando = null; }
    canalDigitando.current = digitando;

    return () => {
      if (espera) clearTimeout(espera);
      if (some) clearTimeout(some);
      canalDigitando.current = null;
      digitandoPronto.current = false;
      setOutroDigitando(false);
      aoMudarVivo(false);
      void supabase.removeChannel(dados);
      if (digitando) void supabase.removeChannel(digitando);
    };
  }, [novo, userId, id, revalidar, aoMudarVivo]);

  /* Chegou mensagem da outra pessoa: ela parou de digitar. */
  const ultimaId = mensagens[mensagens.length - 1]?.id;
  useEffect(() => { setOutroDigitando(false); }, [ultimaId]);

  /** Avisa a outra pessoa que estou escrevendo, no máximo uma vez a cada 2,5 s. */
  const avisarDigitando = useCallback(() => {
    const agora = Date.now();
    if (!digitandoPronto.current || agora - ultimoAviso.current < DIGITANDO_ENVIA_A_CADA_MS) return;
    ultimoAviso.current = agora;
    void canalDigitando.current?.send({ type: "broadcast", event: "digitando", payload: {} });
  }, []);

  /* ── MENSAGENS ANTIGAS ──────────────────────────────────────────────────── */
  const buscandoRef = useRef(false);
  const maisAntiga = mensagens[0];
  const carregarAntigas = useCallback(async (): Promise<Mensagem[]> => {
    if (!temMais || buscandoRef.current || !maisAntiga) return [];
    buscandoRef.current = true; setBuscando(true);
    try {
      const r = await rpcCriakut<{ mensagens: Mensagem[]; tem_mais: boolean } | null>("criakut_conversa_antigas", {
        _proposta: id, _antes: maisAntiga.criado_em, _antes_id: maisAntiga.id, _limite: PAGINA_CHAT });
      const pagina = r?.mensagens ?? [];
      setExtras((a) => mesclarMensagens(a, pagina));
      setTemMaisAntigas(!!r?.tem_mais);
      return pagina;
    } catch (e) {
      toast.error(msgErroCriakut(e, "Não consegui buscar as mensagens antigas."));
      return [];
    } finally {
      buscandoRef.current = false; setBuscando(false);
    }
  }, [temMais, maisAntiga, id]);

  /* ── AÇÕES ──────────────────────────────────────────────────────────────── */
  const reagir = useMutation({
    mutationFn: (d: { mensagem: string; emoji: string }) => rpcCriakut<{ emoji: string | null }>("criakut_reagir", { _mensagem: d.mensagem, _emoji: d.emoji }),
    // Aparece na hora; se o banco recusar, a revalidação desfaz.
    onMutate: (d) => remendar(d.mensagem, (m) => ({ ...m, reacoes: alternarReacao(m.reacoes, d.emoji) })),
    onError: (e) => { toast.error(msgErroCriakut(e, "Não consegui reagir.")); revalidar(); },
    onSettled: (_r, _e, d) => {
      // Mensagem antiga (fora das 50 últimas) não volta na revalidação: confirma com o que o banco respondeu.
      if (_r) remendar(d.mensagem, (m) => ({ ...m, reacoes: definirReacao(m.reacoes, _r.emoji, true) }));
    },
  });

  const editar = useMutation({
    mutationFn: (d: { mensagem: string; texto: string }) => rpcCriakut<{ aviso_contato: boolean; mudou: boolean }>("criakut_mensagem_editar", { _mensagem: d.mensagem, _texto: d.texto }),
    onSuccess: (r, d) => {
      if (r?.mudou) remendar(d.mensagem, (m) => ({ ...m, texto: d.texto || null, editado_em: new Date().toISOString(), tem_contato: m.tem_contato || !!r.aviso_contato }));
      revalidar();
    },
    onError: (e) => toast.error(msgErroCriakut(e, "Não consegui editar.")),
  });

  const apagar = useMutation({
    mutationFn: (mensagem: string) => rpcCriakut<void>("criakut_mensagem_apagar", { _mensagem: mensagem }),
    onSuccess: (_r, mensagem) => {
      setExtras((a) => aplicarMudancaAoVivo(a, { id: mensagem, texto: null, anexo_url: null, anexo_nome: null, editado_em: null, apagado_em: new Date().toISOString(), tem_contato: false }));
      revalidar();
    },
    onError: (e) => toast.error(msgErroCriakut(e, "Não consegui apagar.")),
  });

  /** Marca que li até agora. Erro aqui não vira aviso: é só o tique da outra pessoa. */
  const marcarLida = useCallback(async () => {
    if (!novo) return;
    try {
      await rpcCriakut<void>("criakut_conversa_lida", { _proposta: id });
      void qc.invalidateQueries({ queryKey: ["criakut-propostas"] });
    } catch { /* tenta de novo na próxima mensagem */ }
  }, [novo, id, qc]);

  return { novo, mensagens, temMais, buscando, carregarAntigas, outroDigitando, avisarDigitando, reagir, editar, apagar, marcarLida };
}

/** Lista de propostas ao vivo: mensagem nova ou leitura em qualquer conversa
 *  minha atualiza a lista e o contador de não lidas. A RLS das tabelas garante
 *  que só chegam as minhas. Só liga quando o banco já tem o chat novo. */
export function useListaPropostasAoVivo(ligado: boolean, aoMudarVivo: (v: boolean) => void) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const qc = useQueryClient();
  useEffect(() => {
    if (!ligado || !userId) return;
    let espera: ReturnType<typeof setTimeout> | null = null;
    let jaConectou = false;
    const revalidarDepois = () => {
      if (espera) clearTimeout(espera);
      espera = setTimeout(() => { espera = null; void qc.invalidateQueries({ queryKey: ["criakut-propostas"] }); }, 400);
    };
    const canal = supabase
      .channel(`criakut-lista:${userId}:${sufixo()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "criakut_mensagens" }, revalidarDepois)
      .on("postgres_changes", { event: "*", schema: "public", table: "criakut_leituras", filter: `user_id=eq.${userId}` }, revalidarDepois)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          if (jaConectou) revalidarDepois();
          jaConectou = true;
          aoMudarVivo(true);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") aoMudarVivo(false);
      });
    return () => {
      if (espera) clearTimeout(espera);
      aoMudarVivo(false);
      void supabase.removeChannel(canal);
    };
  }, [ligado, userId, qc, aoMudarVivo]);
}
