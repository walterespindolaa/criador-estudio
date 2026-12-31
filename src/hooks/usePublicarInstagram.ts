import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { vibrar } from "@/lib/vibrar";
import { convidarNoMomento } from "@/lib/conviteAvisos";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { celebrar } from "@/components/conquista/celebrar";
import {
  avaliarPublicacao, liberarDisparo, podeTentarDeNovo, reservarDisparo, textoEspera,
  type LinhaPublicacao, type RespostaPublicar,
} from "@/lib/publicarSegundoPlano";

/* ═══════════════════════════════════════════════════════════════════════════
   PUBLICAR NO INSTAGRAM PELO CRIA (ciclo 5 do plano de publicar, 28/09/2026)

   Estado de publicação de UM post + as três ações: publicar agora, ligar ou
   desligar a publicação automática, e checar a mídia antes. Tudo pesado
   (token, conversão de mídia, API da Meta) fica no servidor: aqui só chamamos
   as funções e mostramos o resultado.
   ═══════════════════════════════════════════════════════════════════════════ */

// types.ts é travado: colunas novas de posts e as RPCs ainda não estão tipadas.
type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
type AnyRpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

export type PublishStatus = "na_fila" | "publicando" | "publicado" | "erro" | null;

/* "Saindo" (13/11/2026): o horário já chegou e o post ainda está na fila do
   robô, ou o Instagram está processando o vídeo e o Cria vai tentar de novo.
   Antes a tela seguia dizendo "Agendado, sai sozinho às 12:00" depois das 12:00
   e parecia que não tinha postado ("coloquei pra postar 12h e não postou"). */
export type Saindo = "fila" | "processando" | null;
export function saindoAgora(
  p: { publish_status?: string | null; auto_publish?: boolean | null; publicar_em?: string | null; publish_error?: string | null },
  agora: number = Date.now(),
): Saindo {
  if (p.publish_status !== "na_fila" || !p.auto_publish) return null;
  if (/processando/i.test(p.publish_error ?? "")) return "processando";
  if (p.publicar_em && new Date(p.publicar_em).getTime() <= agora) return "fila";
  return null;
}
export function horaBrCurta(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
}

/* Texto do "processando" (Walter, 16/12/2026). A tela dizia sempre "O Instagram
   está processando o vídeo... tenta às 12:00", mesmo quando quem processava era
   o Cria/Bunny (vídeo recém chegado do Drive) e mesmo depois das 12:00. Agora diz
   quem está processando e, com a hora vencida, "em instantes". */
export function textoProcessando(
  p: { publish_error?: string | null; publicar_em?: string | null },
  agora: number = Date.now(),
): { quem: string; quando: string } {
  const doInstagram = /instagram/i.test(p.publish_error ?? "");
  const vencido = !p.publicar_em || new Date(p.publicar_em).getTime() <= agora;
  return {
    // Carrossel de fotos também espera o Instagram (caso da Anna, 29/12/2026): não é só vídeo.
    quem: doInstagram ? (/carrossel/i.test(p.publish_error ?? "") ? "O Instagram está processando o carrossel." : /vídeo/i.test(p.publish_error ?? "") ? "O Instagram está processando o vídeo." : "O Instagram está processando a mídia.") : "O Cria está preparando o vídeo pra enviar.",
    quando: vencido ? "em instantes" : `às ${horaBrCurta(p.publicar_em)}`,
  };
}

export type EstadoPublicacao = {
  id: string;
  auto_publish: boolean;
  publish_status: PublishStatus;
  publish_error: string | null;
  publicar_em: string | null;
  ig_permalink: string | null;
  external_client_id: string | null;
  approval_status: string | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  published_at: string | null;
  format: string | null;
  // Conferência final e opções (28/10/2026).
  publish_conferido_por: string | null;
  publish_conferido_em: string | null;
  publish_sem_aprovacao_motivo: string | null;
  publish_aviso: string | null;
  ig_opcoes: OpcoesIg | null;
};

/** Opções do Instagram por post (gravadas por ig_salvar_opcoes). */
export type OpcoesIg = {
  collaborators?: string[];
  user_tags?: Array<{ username: string; x?: number; y?: number }>;
  alt_text?: string;
  trial?: "MANUAL" | "SS_PERFORMANCE";
  share_to_feed?: boolean;
  musica_celular?: boolean;
  /** Story com figurinha (enquete, caixinha, link...): sai pelo app. */
  pelo_celular?: boolean;
  /** O que vai na figurinha do story (29/10/2026). Qualquer uma liga pelo_celular. */
  figurinhas?: FigurinhasStory;
};

export type FigurinhasStory = {
  link?: { url: string; texto?: string };
  enquete?: { pergunta: string; opcoes?: string[] };
  caixinha?: { pergunta: string };
  musica?: { nome: string };
  local?: { nome: string };
};

/** Resumo curto ("link · enquete") pra cards e avisos. */
export function resumoFigurinhas(f: FigurinhasStory | null | undefined): string {
  if (!f) return "";
  return [f.link && "link", f.enquete && "enquete", f.caixinha && "caixinha", f.musica && "música", f.local && "local"].filter(Boolean).join(" · ");
}

export type ConexaoDoPost = {
  connection_id: string | null;
  origem: string | null;
  username: string | null;
  pode_publicar: boolean;
  motivo: string | null;
};

export type ResultadoChecagem = {
  ok: boolean;
  pendentes: number;
  erros: string[];
};

export function usePublicacaoDoPost(postId: string | null | undefined) {
  return useQuery<EstadoPublicacao | null>({
    queryKey: ["ig-publicacao", postId],
    enabled: !!postId,
    // Sempre rebusca ao abrir o post (o padrão do app guarda 5 min e o painel
    // mostrava a data antiga).
    staleTime: 0,
    // Enquanto publica, atualiza sozinho pra a pessoa ver o resultado.
    refetchInterval: (q) => {
      const d = q.state.data;
      if (d?.publish_status === "publicando") return 4000;
      // Na fila com o horário vencido: confere a cada 15 s até sair.
      if (d?.publish_status === "na_fila" && d.auto_publish) return saindoAgora(d) ? 15_000 : 60_000;
      return false;
    },
    queryFn: async () => {
      const { data, error } = await sbFrom("posts")
        .select("id,auto_publish,publish_status,publish_error,publicar_em,ig_permalink,external_client_id,approval_status,scheduled_date,scheduled_time,published_at,format,publish_conferido_por,publish_conferido_em,publish_sem_aprovacao_motivo,publish_aviso,ig_opcoes")
        .eq("id", postId!)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as EstadoPublicacao) ?? null;
    },
  });
}

export function useConexaoDoPost(postId: string | null | undefined) {
  return useQuery<ConexaoDoPost | null>({
    queryKey: ["ig-conexao-post", postId],
    enabled: !!postId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("ig_conexao_do_post", { _post_id: postId });
      // Sem permissão (ex.: parceiro) = não mostra nada, não é erro de tela.
      if (error) return null;
      return ((data as ConexaoDoPost[] | null) ?? [])[0] ?? null;
    },
  });
}

/* Chaves que mostram o selo do post: quadro do criador, quadro do cliente,
   agenda, calendário e Publicações. Só rebusca o que está aberto na tela. */
const CHAVES_DO_SELO = ["posts", "cria-posts", "external-posts-all", "manager-calendar", "publicacoes"];
function invalidarPublicacao(qc: QueryClient, postId: string | null | undefined) {
  qc.invalidateQueries({ queryKey: ["ig-publicacao", postId] });
  for (const k of CHAVES_DO_SELO) qc.invalidateQueries({ queryKey: [k] });
}

export function useInvalidarPublicacao(postId: string | null | undefined) {
  const qc = useQueryClient();
  return () => invalidarPublicacao(qc, postId);
}

/* ── PUBLICAR SEM PRENDER A TELA (Walter, 31/12/2026) ────────────────────────
   "ta demorando mt pra fazer as postagens pelo Cria, a gabriela reclamou".
   A chamada da função leva de 17 s (foto) a quase 2 min (Reels, carrossel
   grande), e a tela esperava a resposta com um carregando. Agora a chamada
   sai e ninguém espera por ela: quem diz o que aconteceu é o banco
   (publish_status), lido a cada poucos segundos, do jeito que as redes fazem
   ("seu post está sendo enviado").

   POR QUE NÃO DUPLICA (defeito de 29/12/2026, post saindo 2 ou 3 vezes):
   nada aqui decide se publica. Quem decide é a trava do servidor
   (ig_travar_publicacao, um UPDATE atômico): de vários pedidos pro mesmo
   post, um só leva pra "publicando", os outros voltam "ocupado". Esta função
   manda UM pedido por toque e nunca repete sozinha: se a resposta se perder,
   ela só LÊ o banco. Toque duplo nem sai do aparelho (reservarDisparo).
   Fora de hook de propósito: o popup fecha e o acompanhamento continua. */
const ESPERA_ENTRE_LEITURAS_MS = 3000;

export function dispararPublicacao(
  postId: string,
  qc: QueryClient,
  opcoes: { roboAssume: boolean; formato?: string | null },
): boolean {
  if (!reservarDisparo(postId)) {
    toast.info("Este post já está sendo publicado. O Cria avisa quando sair.");
    return false;
  }
  const idAviso = `publicando-${postId}`;
  toast("Publicando no Instagram. Pode continuar usando o Cria.", {
    id: idAviso,
    description: opcoes.formato ? textoEspera(opcoes.formato) : "Foto sai em segundos. Reels e carrossel levam até 1 ou 2 minutos: o Instagram processa a mídia.",
    duration: 8000,
  });

  void (async () => {
    const inicio = Date.now();
    const ler = async (): Promise<LinhaPublicacao | null | undefined> => {
      try {
        const { data, error } = await sbFrom("posts")
          .select("publish_status,publish_error,publish_started_at,ig_permalink")
          .eq("id", postId).maybeSingle();
        // undefined = não deu pra ler agora (sem internet): tenta na próxima volta.
        return error ? undefined : ((data as unknown as LinhaPublicacao | null) ?? null);
      } catch { return undefined; }
    };

    // Retrato de antes do pedido: se publish_started_at mudar, a tentativa começou.
    const antes = await ler();
    const inicioAntes = antes?.publish_started_at ?? null;

    let resposta: RespostaPublicar = null;
    let falhouEm: number | null = null;
    let acordar: () => void = () => {};
    // UM pedido. Sem await: a tela não espera por ele.
    void supabase.functions.invoke("instagram-publish", { body: { post_id: postId, segundo_plano: true } })
      .then(async ({ data, error }) => {
        const d = (data ?? null) as RespostaPublicar;
        if (!error) { resposta = d ?? {}; return; }
        // O servidor respondeu com erro (sem permissão, por exemplo): o motivo
        // vem no corpo. Sem corpo nenhum, foi a rede que caiu.
        const ctx = (error as { context?: unknown }).context;
        if (ctx instanceof Response) {
          const corpo = await ctx.clone().json().catch(() => null) as { error?: string } | null;
          resposta = { error: corpo?.error || "Não deu pra publicar agora." };
        } else falhouEm = Date.now();
      })
      .catch(() => { falhouEm = Date.now(); })
      .finally(() => acordar());

    let viuPublicando = antes?.publish_status === "publicando";
    let avisouPublicando = false;
    try {
      for (;;) {
        // Dorme, mas acorda na hora se a resposta chegar.
        await new Promise<void>((res) => {
          const t = setTimeout(res, ESPERA_ENTRE_LEITURAS_MS);
          acordar = () => { clearTimeout(t); res(); };
        });
        acordar = () => {};
        const linha = await ler();
        if (linha === undefined) {
          // Sem leitura: só para se passou muito do tempo (o sino avisa depois).
          if (Date.now() - inicio > 6 * 60_000) { toast.dismiss(idAviso); return; }
          continue;
        }
        if (linha?.publish_status === "publicando") {
          viuPublicando = true;
          // O card passa de "saindo" pra "publicando": rebusca uma vez só.
          if (!avisouPublicando) { avisouPublicando = true; invalidarPublicacao(qc, postId); }
        }
        const d = avaliarPublicacao(linha, {
          inicioAntes, viuPublicando, resposta, roboAssume: opcoes.roboAssume,
          falhouHaMs: falhouEm === null ? null : Date.now() - falhouEm,
          decorridoMs: Date.now() - inicio,
        });
        if (!d.fim) continue;

        toast.dismiss(idAviso);
        if (d.tipo === "publicado") {
          toast.success("Publicado no Instagram!", d.permalink
            ? { action: { label: "Ver", onClick: () => { window.open(d.permalink!, "_blank", "noopener"); } } } : undefined);
          // Momento de conquista (Walter, 29/12/2026): uma vez por semana, junto do aviso.
          if (!celebrar("post_publicado")) vibrar("sucesso");
        } else if (d.tipo === "aguardando" || d.tipo === "demorando" || d.tipo === "ocupado") {
          toast.info(d.mensagem, { duration: 8000 });
        } else {
          const repetir = podeTentarDeNovo(d.mensagem);
          toast.error(d.mensagem, {
            duration: 12_000,
            // Só em erro passageiro. Passa pela mesma trava do servidor.
            ...(repetir ? { action: { label: "Tentar de novo", onClick: () => { dispararPublicacao(postId, qc, opcoes); } } } : {}),
          });
        }
        return;
      }
    } finally {
      liberarDisparo(postId);
      invalidarPublicacao(qc, postId);
    }
  })();
  return true;
}

export function usePublicarAgora(postId: string | null | undefined, formato?: string | null) {
  const qc = useQueryClient();
  return useMutation({
    // Resolve na hora: o botão não fica girando (Walter, 31/12/2026).
    mutationFn: async () => {
      if (!postId) throw new Error("Post não encontrado.");
      // Post agendado pra depois não está na fila vencida: se o pedido se
      // perder, o robô NÃO assume, e a tela diz que não saiu.
      return dispararPublicacao(postId, qc, { roboAssume: false, formato });
    },
    onSuccess: () => invalidarPublicacao(qc, postId),
    onError: (e: Error) => { toast.error(e.message || "Não deu pra publicar agora."); invalidarPublicacao(qc, postId); },
  });
}

export function useAgendarPublicacao(postId: string | null | undefined) {
  const invalidar = useInvalidarPublicacao(postId);
  return useMutation({
    mutationFn: async (ligar: boolean) => {
      const { error } = await sbRpc("ig_agendar_publicacao", { _post_id: postId, _ligar: ligar });
      if (error) throw new Error(error.message);
      return ligar;
    },
    onSuccess: (ligar) => {
      toast.success(ligar ? "Publicação automática ligada." : "Publicação automática desligada.");
      invalidar();
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useChecarMidia(postId: string | null | undefined) {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("instagram-preparar-midia", { body: { post_id: postId } });
      if (error) throw new Error((data as { error?: string } | null)?.error ?? error.message);
      return data as ResultadoChecagem;
    },
  });
}

/* ── Conferência final (Walter, 28/10/2026) ──────────────────────────────────
   Post só entra na fila depois que alguém confere o perfil, a mídia e a
   legenda. Sem aprovação do cliente, precisa do motivo (fica registrado). */
export function useConferirPublicacao(postId: string | null | undefined) {
  const invalidar = useInvalidarPublicacao(postId);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ motivo, agora, formato }: { motivo?: string | null; agora?: boolean; formato?: string | null }) => {
      const { data, error } = await sbRpc("ig_conferir_publicacao", { _post_id: postId, _motivo: motivo ?? null, _agora: !!agora });
      if (error) throw new Error(error.message);
      const linha = ((data as Array<{ publicar_em: string }> | null) ?? [])[0];
      if (agora && postId) {
        /* Publica já, sem esperar o robô do próximo minuto, e SEM prender o
           popup (Walter, 31/12/2026). A conferência acabou de deixar o post na
           fila com a hora de agora: se este pedido se perder (internet caiu),
           o robô de cada minuto publica. A trava do servidor garante que só um
           dos dois publica. */
        dispararPublicacao(postId, qc, { roboAssume: true, formato });
      }
      return { agora: !!agora, publicar_em: linha?.publicar_em ?? null };
    },
    onSuccess: (r) => {
      if (!r.agora) {
        vibrar("sucesso");
        toast.success("Conferido. Sai sozinho no horário.");
        // Walter, 29/12/2026: acabou de agendar, é a hora em que o aviso faz sentido.
        void convidarNoMomento("agendou");
      }
      invalidar();
    },
    onError: (e: Error) => { toast.error(e.message || "Não deu pra conferir."); invalidar(); },
  });
}

export function useDesfazerConferencia(postId: string | null | undefined) {
  const invalidar = useInvalidarPublicacao(postId);
  return useMutation({
    mutationFn: async () => {
      const { error } = await sbRpc("ig_desfazer_conferencia", { _post_id: postId });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Conferência desfeita. O post não sai sozinho."); invalidar(); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSalvarOpcoesIg(postId: string | null | undefined) {
  const invalidar = useInvalidarPublicacao(postId);
  return useMutation({
    mutationFn: async (opcoes: OpcoesIg) => {
      const { data, error } = await sbRpc("ig_salvar_opcoes", { _post_id: postId, _opcoes: opcoes });
      if (error) throw new Error(error.message);
      return data as OpcoesIg;
    },
    onSuccess: () => invalidar(),
    onError: (e: Error) => toast.error(e.message),
  });
}

/** Cota de publicações pela API nas últimas 24 h da conta do post. */
export function useCotaIg(postId: string | null | undefined, ligado = true) {
  return useQuery<{ usado: number; total: number } | null>({
    queryKey: ["ig-cota", postId],
    enabled: !!postId && ligado,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("instagram-publish", { body: { cota_post_id: postId } });
      if (error) return null;
      return ((data as { cota?: { usado: number; total: number } | null } | null)?.cota) ?? null;
    },
  });
}

/** Card de stories ("story" no banco; "stories" por garantia). Desde
 *  28/10/2026 o Cria publica story (1 imagem ou 1 vídeo de até 60 s, sem
 *  figurinha, enquete, link nem música: limite da API da Meta). */
export function ehStory(formato: string | null | undefined): boolean {
  const f = (formato ?? "").trim().toLowerCase();
  return f === "story" || f === "stories";
}

/* PUBLICAR DE NOVO (Walter, 29/10/2026): o post saiu e foi apagado no
   Instagram. A edge confere no Instagram antes de liberar (não duplica). */
export type ResultadoRepublicar = { ok: boolean; motivo?: "no_ar" | "sem_conferir" | "nao_publicado"; situacao?: string };
export function useRepublicar(postId: string | null | undefined) {
  const invalidar = useInvalidarPublicacao(postId);
  return useMutation({
    mutationFn: async (forcar: boolean): Promise<ResultadoRepublicar> => {
      const { data, error } = await supabase.functions.invoke("instagram-publish", { body: { republicar_post_id: postId, forcar } });
      if (error) throw new Error("Não consegui liberar agora. Tente de novo.");
      return (data ?? { ok: false }) as ResultadoRepublicar;
    },
    onSuccess: (r) => { if (r.ok) { invalidar(); toast.success("Pronto: o post voltou pra \"Pronto pra sair\". Agende ou publique de novo."); } },
  });
}
