import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { gravarOuGuardar, linhaNoCache } from "@/lib/filaDeMudancas";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveAccount } from "@/contexts/AccountContext";
import { ritmoDaFila, useAoVivo, useSincroniaAoVivo } from "@/hooks/useSincroniaAoVivo";
import { confirmar } from "@/components/shared/Confirm";
import { proximoAjusteCobrado, textoDaConfirmacao, textoDaConfirmacaoSemCobrar } from "@/lib/contratoAjusteExtra";
import type { RegraRodadas } from "@/lib/contratoModelos";

/* ═══════════════════════════════════════════════════════════════════════════
   CRIA PARCEIROS, o lado de quem produz

   O designer, o editor e o copy não enxergam a tabela de posts: tudo passa
   pelas RPCs `parceiro_*` (migration 20260828000001), que conferem o vínculo
   com a agência e devolvem só o que é da pessoa. O motivo está documentado na
   migration: a policy restritiva de `posts` depende de uma função que não
   existe no repositório, então mexer nela seria reescrever segurança no escuro.
   ═══════════════════════════════════════════════════════════════════════════ */

// As RPCs novas ainda não estão no types.ts gerado; mesmo padrão dos outros hooks.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbRpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbFrom = (t: string) => (supabase as any).from(t);

/* ═══════════════════════════════════════════════════════════════════════════
   PARAR DE ENGOLIR ERRO (Walter, 14/09/2026)

   Este arquivo tinha onze consultas que faziam `return []` quando davam erro.
   Três engoliam QUALQUER erro, inclusive rede caída. As outras oito engoliam
   só "função não existe", que é o caso legítimo: a tela precisa abrir mesmo
   com a migration ainda não rodada.

   O problema é que as duas coisas viravam a MESMA imagem: tela vazia. Pro
   parceiro, tela vazia significa "nenhuma agência te mandou trabalho". Ele
   fecha o app e vai fazer outra coisa, sem saber que tinha entrega pra hoje.

   Agora só o erro de "ainda não existe no banco" devolve lista vazia. Todo o
   resto sobe, o react-query marca `isError`, e a tela mostra o aviso com o
   botão de tentar de novo (ErroAoCarregar). ═══════════════════════════════ */

/** Erro de objeto que ainda não existe no banco (migration pendente). É o
 *  único caso em que devolver vazio é honesto: a funcionalidade não existe. */
export const aindaNaoExisteNoBanco = (msg: string | undefined | null) =>
  /does not exist|schema cache|could not find the function/i.test(msg ?? "");

/* MENSAGEM QUE A PESSOA ENTENDE (Walter, 14/09/2026).

   Todo `onError` daqui fazia `toast.error(e.message || "...")`. O `e.message`
   do Supabase é inglês técnico: "new row violates row-level security policy for
   table posts", "JWT expired", "Failed to fetch". O designer lia isso no meio
   do trabalho e não tinha o que fazer com a informação, além de se assustar.

   Aqui os erros conhecidos viram frase em português com o PRÓXIMO PASSO junto.
   As mensagens que nós mesmos escrevemos ("Escreva o que precisa mudar...")
   passam intactas: já são humanas e são mais específicas que qualquer tradução
   genérica. */
export function mensagemHumana(e: unknown, padrao: string): string {
  /* O erro do Supabase (PostgrestError) é um objeto comum, não um Error: o
     String() dele virava "[object Object]" na tela (Walter, 06/10/2026, ao
     aceitar prazo). Lê o .message de qualquer objeto que tenha um. */
  const msg = e && typeof e === "object" && "message" in e ? (e as { message?: unknown }).message : undefined;
  const bruta = e instanceof Error ? e.message : typeof msg === "string" ? msg : typeof e === "string" ? e : "";
  if (!bruta) return padrao;
  // Nossa própria mensagem: sem inglês, sem jargão de banco. Passa direto.
  if (!/[a-z]+_[a-z]+|policy|violates|JWT|fetch|network|duplicate key|permission denied|payload|constraint/i.test(bruta)
      && /[áàâãéêíóôõúçA-ZÀ-Ú]/.test(bruta)) return bruta;

  if (/failed to fetch|network|networkerror|timeout|aborted/i.test(bruta))
    return "Sem conexão agora. Tente de novo quando a internet voltar: nada foi perdido.";
  if (/jwt|token|not authenticated|session/i.test(bruta))
    return "Sua sessão expirou. Entre de novo e refaça esta ação.";
  if (/row-level security|policy|permission denied|not authorized/i.test(bruta))
    return "Você não tem acesso a esta peça. Pode ser que a agência tenha pausado o seu vínculo.";
  if (/payload too large|body exceeded|413/i.test(bruta))
    return "O arquivo é grande demais pra subir aqui. Mande pelo link da pasta.";
  if (/duplicate key|already exists/i.test(bruta))
    return "Isso já estava salvo. Recarregue a tela pra ver como está agora.";
  if (aindaNaoExisteNoBanco(bruta))
    return "Esta parte ainda não está disponível na sua conta. Avise o suporte do Cria.";
  return padrao;
}

export type CardDaFila = {
  post_id: string;
  titulo: string;
  formato: string | null;
  plataforma: string | null;
  producao_status: "aguardando" | "em_producao" | "entregue" | "ajuste";
  prazo_producao: string | null;
  /** null = sem prazo · proposto = aguardando o aceite do parceiro ·
   *  negociando = parceiro sugeriu outra data · aceito = combinado. */
  prazo_status: "proposto" | "negociando" | "aceito" | null;
  prazo_sugerido: string | null;
  cache: number | null;
  publica_em: string | null;
  assigned_at: string | null;
  agencia_id: string;
  agencia_nome: string;
  cliente_nome: string;
  cliente_handle: string | null;
  cliente_cor: string | null;
  cliente_logo: string | null;
  etiquetas: string[];
  /** Id do cliente na carteira da agência: é o que casa o card com a ficha da
   *  marca (o "Infos Clientes" que a Gabriela mantém fixo no Trello). */
  external_client_id: string | null;
  /** Primeira mídia da peça (miniatura). É a capa do cartão no quadro por
   *  cliente: arte pronta aparecendo é o que faz o quadro ficar bonito de
   *  olhar, como no Trello (Walter, 09/09/2026). */
  capa: string | null;
  /** A social mídia marcou como prioridade (15/10/2026). Vem primeiro na fila. */
  urgente?: boolean;
  /** Motivo quando o parceiro sinalizou pausa esperando material ou briefing (09/11/2026). */
  impedimento?: string | null;
};

/** Uma peça já entregue, do jeito que `parceiro_entregues()` devolve. */
export type EntregueDoParceiro = {
  post_id: string;
  titulo: string;
  formato: string | null;
  entregue_em: string;
  publica_em: string | null;
  agencia_id: string;
  agencia_nome: string;
  cliente_nome: string;
  cliente_cor: string | null;
  cliente_logo: string | null;
  aprovacao: string | null;
  cache: number | null;
  external_client_id: string | null;
  capa: string | null;
};

export type CardAberto = {
  id: string;
  titulo: string;
  formato: string | null;
  plataforma: string | null;
  gancho: string | null;
  roteiro: string | null;
  /** Coluna cta do post. No CARROSSEL é o "Conteúdo dos slides" (slide 2 em
   *  diante + o CTA do último): sem ela o parceiro só via a capa. */
  cta?: string | null;
  legenda: string | null;
  arte: unknown;
  blocos: unknown;
  notas: string | null;
  pasta_drive: string | null;
  referencia: string | null;
  etiquetas: string[];
  producao_status: string;
  prazo_producao: string | null;
  prazo_status: "proposto" | "negociando" | "aceito" | null;
  prazo_sugerido: string | null;
  publica_em: string | null;
  /** Eixo de aprovação do CLIENTE, só leitura pro parceiro: depois de
   *  entregar, ele vê onde a peça está (pendente, aprovado, postado...). */
  aprovacao: string | null;
  /** Valor combinado pela social mídia. Vira despesa no Caixa dela quando a
   *  peça é entregue; o parceiro precisa ver o que vai receber. */
  cache: number | null;
  agencia: string;
  /** Id da agência dona do post: é a chave da cor que o parceiro escolheu pra ela. */
  agencia_id?: string | null;
  /** O que já está anexado nesta peça (referência da agência ou arquivo que o
   *  próprio parceiro subiu). Ele mandava e nunca mais via. */
  midias?: { id?: string; url: string | null; thumb: string | null; nome: string | null; tipo: string | null }[];
  /** Quantas vezes a peça voltou pra ajuste. Aparece no card dos dois lados:
   *  é o número que separa "cliente exigente" de "briefing ruim". */
  revisoes?: number;
  /** Quantos arquivos de entregas anteriores existem (o botão de histórico só
   *  aparece quando há o que mostrar). */
  versoes_antigas?: number;
  /** Elo com a ficha da marca: o card mostra os links do cliente por aqui. */
  external_client_id?: string | null;
  /** Ficha do cliente no CRM da agência (pra abrir o brandbook do lado dela). */
  crm_client_id?: string | null;
  /** CANAL DA MARCA (28/09/2026): o que a social mídia deixa fixo pro
   *  parceiro em todo card do cliente. Vem do banco igual pros dois lados. */
  canal_recado?: string | null;
  canal_pasta?: string | null;
  canal_links?: { label?: string | null; url: string }[] | null;
  /** A marca liberada pra este cliente (Canal da marca > O que o parceiro vê).
   *  Já vem filtrada do banco: o que está desligado nem chega. */
  marca_liberada?: MarcaLiberada | null;
  marca: {
    nome: string | null;
    handle: string | null;
    cor: string | null;
    logo: string | null;
    hashtags: string[] | null;
  };
  /** A conversa do card. Desde 15/09/2026 cada linha pode trazer um ALFINETE:
   *  o ponto exato da arte sobre o qual o recado foi escrito. */
  /** Prioridade marcada pela social mídia: faixa vermelha no topo do card. */
  urgente?: boolean;
  /** Motivo de pausa sinalizado pelo parceiro (09/11/2026). */
  impedimento?: string | null;
  comentarios: {
    id: string; texto: string; papel: string; em: string;
    midia_indice?: number | null; ancora_x?: number | null;
    ancora_y?: number | null; ancora_seg?: number | null;
  }[];
};

export type MarcaLiberada = {
  paleta?: string; fontes?: string; expressao_visual?: string;
  tom_de_voz?: string; personalidade?: string; estilo_comunicacao?: string; arquetipo?: string;
  publico?: string; segmento?: string;
  ideia_central?: string; promessa?: string; oferta?: string; temas?: string;
  evitar?: string; hashtags?: string[]; referencias?: { url: string | null; nota: string | null }[];
};

export type Parceiro = { member_id: string; nome: string; email: string | null; role: string };

export const ROTULO_PAPEL: Record<string, string> = {
  designer: "Designer",
  editor_video: "Editor de vídeo",
  copy: "Copy",
  trafego: "Tráfego",
  filmmaker: "Captação / filmmaker",
};

/* SINCRONIA ENTRE DOIS LADOS (auditoria 04/09): o cache global fica 5 min sem
   revalidar e não refaz ao focar a janela. Quem delega de um lado e quem
   entrega do outro estão em sessões diferentes: sem isto, a demanda nova só
   aparecia com F5.
   Desde 29/11/2026 (Walter, fase 3 do plano) a atualização vem pelo Realtime
   (useSincroniaAoVivo). As queries abaixo ligam o canal e mantêm um polling de
   reserva: 45 s se o tempo real cair, 5 min com ele de pé. */
function useSincronia() {
  useSincroniaAoVivo();
  return ritmoDaFila(useAoVivo());
}

/* ── A FILA DO PARCEIRO (todas as agências de uma vez) ──────────────────── */
export function useFilaDoParceiro() {
  const { user } = useAuth();
  return useQuery<CardDaFila[]>({
    queryKey: ["parceiro-fila", user?.id],
    enabled: !!user,
    ...useSincronia(),
    queryFn: async () => {
      const [{ data, error }, { data: impData }] = await Promise.all([
        sbRpc("parceiro_minha_fila"),
        Promise.resolve(sbRpc("parceiro_meus_impedimentos")).catch(() => ({ data: null })),
      ]);
      if (error) {
        // Migration ainda não rodou: fila vazia em vez de tela quebrada.
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      const mapaImp = new Map<string, string>();
      for (const r of (impData ?? []) as { post_id: string; impedimento: string }[]) {
        if (r?.post_id && r?.impedimento) mapaImp.set(r.post_id, r.impedimento);
      }
      return ((data ?? []) as CardDaFila[]).map((c) => ({
        ...c,
        impedimento: c.impedimento ?? mapaImp.get(c.post_id) ?? null,
      }));
    },
  });
}

/* ── O QUE JÁ SAIU DA MÃO DELE ──────────────────────────────────────────────
   Mesma chave que a tela Entregues usa desde a fase 1, de propósito: o quadro
   e a tela compartilham o cache em vez de consultar duas vezes. */
export function useEntreguesDoParceiro() {
  const { user } = useAuth();
  return useQuery<EntregueDoParceiro[]>({
    queryKey: ["parceiro-entregues", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_entregues");
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as EntregueDoParceiro[];
    },
  });
}

/* ── O HISTÓRICO DE VERSÕES ─────────────────────────────────────────────────
   Walter, 14/09/2026: "a parte de v1, v2, v3 do post poderia ter só uma opção
   de um botão de histórico pra ver as outras versões". Então a tela mostra a
   versão atual e nada mais; as antigas só são buscadas quando ele abre o
   histórico (enabled: !!postId). */
export type VersaoDaPeca = {
  id: string;
  rodada: number;
  nome: string | null;
  tipo: string | null;
  url: string | null;
  thumb: string | null;
  atual: boolean;
  em: string;
};

export function useVersoesDaPeca(postId: string | null) {
  return useQuery<VersaoDaPeca[]>({
    queryKey: ["parceiro-versoes", postId],
    enabled: !!postId,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_versoes_da_peca", { _post_id: postId });
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as VersaoDaPeca[];
    },
  });
}

/* ── ANEXOS QUE O PARCEIRO AINDA PODE TIRAR (Walter, 30/09/2026) ─────────
   A designer subiu a arte no post errado e não tinha como apagar. Só entram
   aqui os arquivos que ELE entregou nesta rodada, enquanto a peça não foi
   marcada como entregue: depois disso, quem mexe é a social mídia. A lista
   é de URLs porque o card do parceiro (parceiro_abrir_card) não traz o id. */
export function useEntregasRemoviveis(postId: string | null, ativo: boolean) {
  return useQuery<string[]>({
    queryKey: ["parceiro-removiveis", postId],
    enabled: !!postId && ativo,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_entregas_da_rodada", { _post_id: postId });
      if (error) {
        // SQL ainda não rodou: sem X nos arquivos, o resto do card segue igual.
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return ((data ?? []) as { url: string | null }[]).map((r) => r.url).filter((u): u is string => !!u);
    },
  });
}

/* ── O CARD ABERTO ──────────────────────────────────────────────────────── */
export function useCardDoParceiro(postId: string | null) {
  return useQuery<CardAberto | null>({
    queryKey: ["parceiro-card", postId],
    enabled: !!postId,
    ...useSincronia(),
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_abrir_card", { _post_id: postId });
      if (error) throw error;
      return (data ?? null) as CardAberto | null;
    },
  });
}

/* ── AÇÕES DO PARCEIRO ──────────────────────────────────────────────────── */
export function useAcoesDoParceiro(postId: string | null) {
  const qc = useQueryClient();
  const invalidar = () => {
    void qc.invalidateQueries({ queryKey: ["parceiro-fila"] });
    // Entregou: o card sai da fila e ENTRA em Entregues; sem invalidar aqui ele
    // "sumia" até o cache vencer (auditoria 04/09).
    void qc.invalidateQueries({ queryKey: ["parceiro-entregues"] });
    void qc.invalidateQueries({ queryKey: ["parceiro-agencias"] });
    if (postId) void qc.invalidateQueries({ queryKey: ["parceiro-card", postId] });
    if (postId) void qc.invalidateQueries({ queryKey: ["parceiro-removiveis", postId] });
  };

  const marcar = useMutation({
    // Entregar aceita o link da versão final: é o antídoto do "qual arquivo é
    // o final?" que apareceu em toda pesquisa de fluxo com freelancer.
    // Walter e Agatha, 09/11/2026: também aceita 'aguardando' pra devolver o
    // post pra coluna Novo quando pausar pra priorizar outro.
    // SEM INTERNET (Walter, 29/11/2026, plano do app, fase 4): marcar entrega
    // sem rede fica guardado no aparelho e sobe quando a conexão volta. Se a
    // peça mudou depois, vale a mais recente, com aviso (lib/filaDeMudancas).
    networkMode: "always",
    mutationFn: async (v: { status: "aguardando" | "em_producao" | "entregue"; link?: string }) => {
      if (!postId) throw new Error("Sem peça.");
      const args = { _post_id: postId, _status: v.status, _link: v.link?.trim() || null };
      const naTela = linhaNoCache<{ id: string; updated_at?: string | null; title?: string | null }>(
        [...qc.getQueriesData({ queryKey: ["parceiro-fila"] }), ...qc.getQueriesData({ queryKey: ["parceiro-card", postId] }).map(([k, d]) => [k, [d]] as [unknown, unknown])],
        postId,
      );
      const gravou = await gravarOuGuardar(
        { tabela: "posts", linha: postId, patch: {}, rpc: { nome: "parceiro_marcar", args }, base: naTela?.updated_at ?? null, rotulo: `a peça "${naTela?.title ?? ""}"` },
        async () => {
          const { error } = await sbRpc("parceiro_marcar", args);
          if (error) throw error;
        },
      );
      return { status: v.status, gravou };
    },
    onSuccess: ({ status, gravou }) => {
      invalidar();
      if (!gravou) { toast.message("Sem internet: ficou guardado no aparelho", { description: "Sobe sozinho quando a conexão voltar." }); return; }
      toast.success(status === "entregue"
        ? "Entregue! A social mídia recebeu o aviso."
        : status === "aguardando"
        ? "Post devolvido para Novo."
        : "Marcado como em produção.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui atualizar.")),
  });

  /* SINALIZAR PAUSA OU IMPEDIMENTO (Walter e Agatha, 09/11/2026: "mostrar que
     está com algum impedimento, esperando as fotos"). Fica visível no card pros
     dois lados e avisa a social mídia na conversa. */
  const impedimento = useMutation({
    mutationFn: async (motivo: string | null) => {
      const limpo = motivo?.trim() || null;
      const { error } = await sbRpc("parceiro_impedimento", {
        _post_id: postId, _motivo: limpo,
      });
      if (error) throw error;
      return limpo;
    },
    onSuccess: (m) => {
      invalidar();
      void qc.invalidateQueries({ queryKey: ["pecas-com-parceiros"] });
      toast.success(m
        ? "Pausa registrada. A social mídia foi avisada."
        : "Impedimento resolvido.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui atualizar o impedimento.")),
  });

  const comentar = useMutation({
    mutationFn: async (texto: string) => {
      const { error } = await sbRpc("parceiro_comentar", { _post_id: postId, _texto: texto });
      if (error) throw error;
    },
    onSuccess: () => { invalidar(); },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui comentar.")),
  });

  /* Responder ao prazo proposto: topar fecha o combinado; sugerir outra data
     manda a contraproposta pra social mídia, com o motivo na conversa do
     card. Negociar data não trava o trabalho: o card segue produzível. */
  const responderPrazo = useMutation({
    mutationFn: async (v: { aceita: boolean; sugestao?: string; motivo?: string }) => {
      const { error } = await sbRpc("parceiro_responder_prazo", {
        _post_id: postId, _aceita: v.aceita,
        _sugestao: v.sugestao || null, _motivo: v.motivo?.trim() || null,
      });
      if (error) throw error;
      return v.aceita;
    },
    onSuccess: (aceitou) => {
      invalidar();
      toast.success(aceitou ? "Prazo combinado!" : "Sugestão enviada. A social mídia recebe agora.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui responder o prazo.")),
  });

  /* ENTREGA COM ARQUIVO (fase 3). O parceiro não enxerga external_media_refs
     do dono (RLS), então: sobe no bucket `media` dentro da PRÓPRIA pasta (a
     policy do bucket permite) e registra o anexo no post do dono pela RPC
     security definer parceiro_anexar_entrega, que confere o card. */
  const anexar = useMutation({
    mutationFn: async (v: { arquivo: File; marcarEntregue?: boolean; naConversa?: boolean; legenda?: string }) => {
      if (!postId) throw new Error("Sem card.");
      const { data: sess } = await supabase.auth.getUser();
      const uid = sess.user?.id;
      if (!uid) throw new Error("Faça login de novo.");
      const MAX = 80 * 1024 * 1024;
      if (v.arquivo.size > MAX) throw new Error("Arquivo acima de 80 MB: entregue pelo link da pasta.");
      const safe = v.arquivo.name.replace(/[^\w.-]+/g, "_").slice(-80);
      const caminho = `${uid}/entregas/${Date.now()}-${safe}`;
      const { error: upErr } = await supabase.storage.from("media")
        .upload(caminho, v.arquivo, { contentType: v.arquivo.type || undefined, upsert: false, cacheControl: "31536000" });
      if (upErr) throw new Error(upErr.message);
      const { data: pub } = supabase.storage.from("media").getPublicUrl(caminho);
      const { error } = await sbRpc("parceiro_anexar_entrega", {
        _post_id: postId, _view_url: pub.publicUrl, _file_name: v.arquivo.name,
        _file_type: v.arquivo.type || null, _file_size: v.arquivo.size, _thumbnail_url: null,
      });
      if (error) throw error;
      if (v.marcarEntregue) {
        const { error: e2 } = await sbRpc("parceiro_marcar", { _post_id: postId, _status: "entregue", _link: null });
        if (e2) throw e2;
      }
      /* MANDAR A ARTE NA CONVERSA (Walter, 09/09/2026): no Trello a designer
         solta a imagem no próprio comentário e todo mundo vê a peça ali, sem
         abrir anexo. Aqui o arquivo continua indo pro card, e a URL vira um
         comentário: o chat renderiza imagem quando o texto é um link de
         imagem. */
      if (v.naConversa) {
        const legenda = v.legenda?.trim();
        const { error: e3 } = await sbRpc("parceiro_comentar", {
          _post_id: postId,
          _texto: legenda ? `${legenda}\n${pub.publicUrl}` : pub.publicUrl,
        });
        if (e3) throw e3;
      }
      return { entregou: v.marcarEntregue ?? false, naConversa: v.naConversa ?? false };
    },
    onSuccess: (r) => {
      invalidar();
      toast.success(r.entregou ? "Arquivo anexado e card entregue!"
        : r.naConversa ? "Enviado na conversa." : "Arquivo anexado ao card.");
      void qc.invalidateQueries({ queryKey: ["parceiro-removiveis", postId] });
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui anexar.")),
  });

  /* TIRAR O ANEXO ERRADO. A RPC confere card, rodada e se ainda não foi
     entregue, apaga a referência e deixa "Arquivo removido" na conversa.
     O arquivo em si mora na pasta do próprio parceiro no bucket `media`:
     tenta apagar lá também, mas se a policy não deixar, não trava nada. */
  const remover = useMutation({
    mutationFn: async (url: string) => {
      if (!postId) throw new Error("Sem card.");
      const { error } = await sbRpc("parceiro_remover_entrega", { _post_id: postId, _url: url });
      if (error) {
        if (/ja_entregue/.test(error.message)) throw new Error("A peça já foi entregue. Peça pra social mídia tirar o arquivo.");
        if (/nao_removivel/.test(error.message)) throw new Error("Esse arquivo não é da sua entrega atual, então quem tira é a social mídia.");
        throw error;
      }
      const { data: sess } = await supabase.auth.getUser();
      const uid = sess.user?.id;
      const marca = "/object/public/media/";
      const i = url.indexOf(marca);
      const caminho = i >= 0 ? decodeURIComponent(url.slice(i + marca.length)) : "";
      if (uid && caminho.startsWith(`${uid}/`)) {
        await supabase.storage.from("media").remove([caminho]).catch(() => undefined);
      }
    },
    onSuccess: () => {
      invalidar();
      void qc.invalidateQueries({ queryKey: ["parceiro-removiveis", postId] });
      toast.success("Arquivo removido do card.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui remover o arquivo.")),
  });

  return { marcar, impedimento, comentar, responderPrazo, anexar, remover };
}

/* ── CACHÊS (fase 3) ─────────────────────────────────────────────────────── */
export type CacheDaAgencia = {
  manager_id: string; agencia: string; pendente: number; pago: number; pendente_qtd: number; ultimo_pago: string | null;
};

/** Lado parceiro: quanto cada agência deve e já pagou (fin_records ligado a mim). */
export function useMeusCaches() {
  const { user } = useAuth();
  return useQuery<CacheDaAgencia[]>({
    queryKey: ["parceiro-caches", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_meus_caches");
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as CacheDaAgencia[];
    },
  });
}

export type CacheDoParceiro = {
  id: string; assignee_id: string; amount: number; status: string; date: string; description: string; post_id: string | null;
  material_id?: string | null;
  pago_em?: string | null;
  recebido_em?: string | null;
  recebido_contestado_em?: string | null;
};

/** Lado social mídia: cachês lançados (despesas do Caixa ligadas a parceiro). */
export function useCachesDosParceiros(managerId: string | null) {
  return useQuery<CacheDoParceiro[]>({
    queryKey: ["caches-parceiros", managerId],
    enabled: !!managerId,
    queryFn: async () => {
      const { data, error } = await sbFrom("fin_records")
        .select("id, assignee_id, amount, status, date, description, post_id, material_id, pago_em, recebido_em, recebido_contestado_em")
        .eq("manager_id", managerId)
        .not("assignee_id", "is", null)
        .order("date", { ascending: false })
        .limit(300);
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as CacheDoParceiro[];
    },
  });
}

/* ═══ A CONVERSA DE PRODUÇÃO TEM CANAL PRÓPRIO (Walter, 29/09/2026) ═══
   Designer e cliente conversam na mesma tabela, e a social mídia escreve com
   o mesmo papel nas duas. O que separa é `canal` (migration 20260929000001):
   tudo que a social mídia escreve PRO PARCEIRO vai marcado 'parceiro'. Se a
   migration ainda não rodou, grava sem a coluna em vez de quebrar a conversa. */
/** Apaga uma fala SUA no chat do card (Gabriela, 30/11/2026). O banco só
 *  deixa apagar mensagem do próprio autor no canal do parceiro. */
export function useApagarMensagem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbRpc("apagar_minha_mensagem", { _id: id });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ predicate: (q) => /parceiro-card|conversa/.test(String(q.queryKey[0] ?? "")) });
      toast.success("Mensagem apagada.");
    },
    onError: (e: Error) => toast.error(e.message || "Não consegui apagar."),
  });
}

async function inserirNaConversaDoParceiro(linha: Record<string, unknown>) {
  /* AUTOR SEMPRE PREENCHIDO (Walter, 06/10/2026). A regra de insert da tabela
     (pac_insert) exige author_id = auth.uid(). "Prazo combinado", "Ajuste:" e
     "Entrega aprovada" eram gravados sem author_id e o banco recusava: o
     Aceitar prazo dava erro e o Pedir ajuste parava no comentário. */
  if (!linha.author_id) {
    const { data } = await supabase.auth.getUser();
    if (data.user?.id) linha = { ...linha, author_id: data.user.id };
  }
  const { error } = await sbFrom("post_approval_comments").insert({ ...linha, canal: "parceiro" });
  if (error && /canal/i.test(error.message ?? "")) {
    const { error: e2 } = await sbFrom("post_approval_comments").insert(linha);
    return { error: e2 };
  }
  return { error };
}

/** OBSERVAÇÃO PRO PARCEIRO NO "ENVIAR PARA" (Walter, 19/10/2026). É o mesmo
 *  campo `notes` que o board da social mídia chama de "Observações" e que o
 *  card do parceiro já mostra. Assim não existem dois recados diferentes. */
export function useObsDoPost(postId: string | null) {
  return useQuery({
    queryKey: ["obs-do-post", postId],
    enabled: !!postId,
    queryFn: async () => {
      const { data } = await sbFrom("posts").select("notes").eq("id", postId).maybeSingle();
      return ((data as { notes?: string | null } | null)?.notes ?? "") as string;
    },
  });
}

export async function salvarObsDoPost(postId: string, notes: string) {
  const { error } = await sbFrom("posts").update({ notes: notes.trim() || null }).eq("id", postId);
  if (error) toast.error("O card foi enviado, mas a observação não salvou. Tenta de novo em Enviar para.");
}

/** Faz parte da conversa com o parceiro? Com a coluna, decide o canal; sem
 *  ela (banco antigo), vale o papel como antes. */
function daConversaDoParceiro(c: { author_role: string; canal?: string | null }) {
  if (c.canal) return c.canal === "parceiro";
  return c.author_role === "parceiro" || c.author_role === "social_media";
}

/* ── CONVERSA DO CARD (lado social mídia) ──────────────────────────────────
   O parceiro já conversa pela RPC. A dona lê e escreve direto na thread
   (post_approval_comments), que a RLS dela permite. Só os papéis do time
   entram aqui: o que é do cliente externo fica no portal dele. */
export type MensagemCard = { id: string; author_role: string; content: string; created_at: string };

export function useConversaDoCard(postId: string | null) {
  const qc = useQueryClient();
  const chave = ["conversa-card", postId] as const;
  const lista = useQuery<MensagemCard[]>({
    queryKey: chave,
    ...useSincronia(),
    enabled: !!postId,
    queryFn: async () => {
      // select("*") traz `canal` quando existe, sem quebrar quando não existe.
      const { data, error } = await sbFrom("post_approval_comments")
        .select("*")
        .eq("post_id", postId)
        .in("author_role", ["parceiro", "social_media"])
        .order("created_at", { ascending: true })
        .limit(300);
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return ((data ?? []) as (MensagemCard & { canal?: string | null })[]).filter(daConversaDoParceiro);
    },
  });
  const enviar = useMutation({
    mutationFn: async (texto: string) => {
      const { data: sess } = await supabase.auth.getUser();
      const { error } = await inserirNaConversaDoParceiro({
        post_id: postId, author_id: sess.user?.id ?? null, author_role: "social_media", content: texto.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: chave }); },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui enviar a mensagem. Ela continua escrita aqui: tente de novo.")),
  });
  /* MANDAR ARQUIVO NA CONVERSA, LADO DA AGÊNCIA (Walter, 20/09/2026: "não
     consigo adicionar anexo nos comentários, se eu quiser mandar exemplo,
     referência"). Sobe pro mesmo bucket e vira um comentário com a URL, que o
     chat já renderiza como imagem. Não entra nas entregas do card: referência
     que a social mídia manda não é versão da peça. */
  const mandarImagem = useMutation({
    mutationFn: async (v: { arquivo: File; legenda?: string }) => {
      if (!postId) throw new Error("Sem card.");
      const { data: sess } = await supabase.auth.getUser();
      const uid = sess.user?.id;
      if (!uid) throw new Error("Faça login de novo.");
      const MAX = 80 * 1024 * 1024;
      if (v.arquivo.size > MAX) throw new Error("Arquivo acima de 80 MB: mande pelo link da pasta.");
      const safe = v.arquivo.name.replace(/[^\w.-]+/g, "_").slice(-80);
      const caminho = `${uid}/conversa/${Date.now()}-${safe}`;
      const { error: upErr } = await supabase.storage.from("media")
        .upload(caminho, v.arquivo, { contentType: v.arquivo.type || undefined, upsert: false, cacheControl: "31536000" });
      if (upErr) throw new Error(upErr.message);
      const { data: pub } = supabase.storage.from("media").getPublicUrl(caminho);
      const legenda = v.legenda?.trim();
      const { error } = await inserirNaConversaDoParceiro({
        post_id: postId, author_id: uid, author_role: "social_media",
        content: legenda ? `${legenda}\n${pub.publicUrl}` : pub.publicUrl,
      });
      if (error) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: chave }); toast.success("Enviado na conversa."); },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui anexar.")),
  });
  return { mensagens: lista.data ?? [], carregando: lista.isLoading, enviar, mandarImagem };
}

/* ═══════════════════════════════════════════════════════════════════════════
   A CAIXA DE ENTRADA DAS CONVERSAS (Walter, 28/09/2026: "tem que ter um campo
   único de visualização da conversa entre a social media e os prestadores")

   Uma linha por card que tem conversa, a mais recente em cima, com quantas
   falas do parceiro ela ainda não leu. "Lido" é carimbado quando ela abre a
   conversa (aqui ou no card), pela RPC marcar_conversa_lida.
   ═══════════════════════════════════════════════════════════════════════════ */
export type ConversaResumo = {
  post_id: string;
  titulo: string | null;
  formato: string | null;
  external_client_id: string | null;
  assignee_id: string;
  producao_status: string;
  ultima_texto: string;
  ultima_papel: string;
  ultima_em: string;
  total: number;
  nao_lidas: number;
};

export function useConversasComParceiros(ativo: boolean) {
  const { user } = useAuth();
  // Mesma regra do useMeusParceiros: agindo como equipe, as conversas são as
  // da agência aberta (e só com a chave ligada pela dona).
  const { actingAsTeam, agencyOwnerId } = useActiveAccount();
  return useQuery<ConversaResumo[]>({
    queryKey: ["conversas-parceiros", user?.id, actingAsTeam ? agencyOwnerId : "proprias"],
    enabled: !!user && ativo && (!actingAsTeam || !!agencyOwnerId),
    ...useSincronia(),
    queryFn: async () => {
      const { data, error } = actingAsTeam
        ? await sbRpc("conversas_com_parceiros_da_conta", { _manager: agencyOwnerId })
        : await sbRpc("conversas_com_parceiros");
      if (error) {
        // Migration 20260928000013 ainda não rodou: caixa vazia, tela de pé.
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as ConversaResumo[];
    },
  });
}

export function useMarcarConversaLida() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (postId: string) => {
      const { error } = await sbRpc("marcar_conversa_lida", { _post_id: postId });
      // Carimbo de leitura é conveniência: se falhar, a conversa continua
      // aberta e legível. Não vale um toast de erro.
      if (error && !aindaNaoExisteNoBanco(error.message)) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["conversas-parceiros"] }); },
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   PROPOR OUTRA DATA, LADO DA AGÊNCIA (Walter, 20/09/2026: "botão para trocar
   data, ou se a pessoa já aceitou, negociar, de ambos os lados")

   A social mídia é dona do post: grava direto. A data volta pra "proposto",
   que é o estado em que o parceiro topa ou sugere outra. O motivo entra na
   conversa, como do lado dele, pra ninguém precisar perguntar "por quê?".
   ═══════════════════════════════════════════════════════════════════════════ */
export function useProporPrazo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { postId: string; data: string; motivo?: string }) => {
      const { data: sess } = await supabase.auth.getUser();
      const uid = sess.user?.id ?? null;
      const { data, error } = await sbFrom("posts")
        .update({ prazo_producao: v.data, prazo_status: "proposto", prazo_sugerido: null } as never)
        .eq("id", v.postId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Não consegui trocar o prazo. Recarregue e tente de novo.");
      const [a, m, d] = v.data.split("-");
      let txt = `Prazo: propôs ${d}/${m}/${a}`;
      if (v.motivo?.trim()) txt += ` (${v.motivo.trim().slice(0, 300)})`;
      await inserirNaConversaDoParceiro({ post_id: v.postId, author_id: uid, author_role: "social_media", content: txt });
      return v.postId;
    },
    onSuccess: (postId) => {
      void qc.invalidateQueries({ queryKey: ["parceiro-card", postId] });
      void qc.invalidateQueries({ queryKey: ["pecas-com-parceiros"] });
      void qc.invalidateQueries({ queryKey: ["conversa-card", postId] });
      toast.success("Data proposta. O parceiro topa ou sugere outra.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui propor a data.")),
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   A COR QUE O PARCEIRO DÁ A CADA AGÊNCIA (profiles.cores_agencias)
   ═══════════════════════════════════════════════════════════════════════════ */
export function useCoresDasAgencias() {
  const { user } = useAuth();
  return useQuery<Record<string, string>>({
    queryKey: ["cores-agencias", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await sbFrom("profiles").select("cores_agencias").eq("id", user!.id).maybeSingle();
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return {};
        throw error;
      }
      const raw = (data as { cores_agencias?: unknown } | null)?.cores_agencias;
      return raw && typeof raw === "object" ? (raw as Record<string, string>) : {};
    },
  });
}

export function useSalvarCorDaAgencia() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { agenciaId: string; cor: string | null }) => {
      const atual = qc.getQueryData<Record<string, string>>(["cores-agencias", user?.id]) ?? {};
      const novo = { ...atual };
      if (v.cor) novo[v.agenciaId] = v.cor; else delete novo[v.agenciaId];
      const { error } = await sbFrom("profiles").update({ cores_agencias: novo } as never).eq("id", user!.id);
      if (error) throw error;
      return novo;
    },
    onSuccess: (novo) => { qc.setQueryData(["cores-agencias", user?.id], novo); },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui salvar a cor.")),
  });
}

export type AgenciaDoParceiro = {
  agencia_id: string;
  agencia_nome: string;
  meu_papel: string;
  vinculo_status: string;
  abertos: number;
  entregues_30d: number;
};

/** As agências que me acoplaram, com quanto está na minha mão em cada uma e o
 *  que entreguei nos últimos 30 dias. A contagem de entregas é a semente do
 *  "quanto cada agência me deve" da fase 3. */
export function useMinhasAgencias() {
  const { user } = useAuth();
  return useQuery<AgenciaDoParceiro[]>({
    queryKey: ["parceiro-agencias", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_minhas_agencias");
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as AgenciaDoParceiro[];
    },
  });
}

/* ── A FICHA DA MARCA ───────────────────────────────────────────────────── */

/** Uma marca que eu atendo, com tudo que serve pra PRODUZIR.
 *  A identidade vinha repetida dentro de cada card de peça; ela não é
 *  informação de peça, é de cliente (Walter, 09/09/2026, olhando o Trello da
 *  Gabriela: lá existe um card fixo "Infos Clientes" por cliente). */
export type MarcaDoParceiro = {
  external_client_id: string;
  nome: string;
  handle: string | null;
  logo: string | null;
  cor: string | null;
  hashtags: string[] | null;
  agencia_id: string;
  agencia_nome: string;
  abertos: number;
  entregues_30d: number;
  paleta: string | null;
  fontes: string | null;
  expressao_visual: string | null;
  tom_de_voz: string | null;
  personalidade: string | null;
  estilo_comunicacao: string | null;
  arquetipo: string | null;
  temas: string | null;
  ideia_central: string | null;
  promessa: string | null;
  publico: string | null;
  oferta: string | null;
  evitar: string | null;
  /** Sempre null desde 14/09/2026: nota interna da agência não sai daqui. */
  observacoes: string | null;
  segmento: string | null;
  /** Os links que a agência guarda na ficha: Drive, Pinterest, site, fotos. */
  links: { label: string; url: string }[] | null;
  referencias: { url: string; nota: string | null }[] | null;
};

/** As marcas de quem eu já peguei peça, com a identidade e as regras delas.
 *  Vínculo com a agência não basta pra aparecer aqui: seria abrir a carteira
 *  inteira do gestor pra quem foi contratado pra três posts. */
export function useMinhasMarcas() {
  const { user } = useAuth();
  return useQuery<MarcaDoParceiro[]>({
    queryKey: ["parceiro-marcas", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_minhas_marcas");
      if (error) {
        // Migration ainda não rodou: lista vazia em vez de tela quebrada.
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as MarcaDoParceiro[];
    },
  });
}

/** Uma linha de cachê: uma entrega que virou dinheiro a receber. */
export type CacheDetalhe = {
  id: string;
  valor: number;
  status: string;
  data: string;
  descricao: string | null;
  post_id: string | null;
  post_titulo: string | null;
  cliente_nome: string | null;
  cliente_logo: string | null;
  cliente_cor: string | null;
  agencia_id: string;
  agencia_nome: string;
};

/** O cachê PEÇA A PEÇA. O total por agência não respondia "de quais entregas
 *  vem esse valor", que é a pergunta que ele faz na hora de cobrar. */
export function useMeusCachesDetalhe() {
  const { user } = useAuth();
  return useQuery<CacheDetalhe[]>({
    queryKey: ["parceiro-caches-detalhe", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_meus_caches_detalhe");
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as CacheDetalhe[];
    },
  });
}

/* ── O CACHÊ QUE ELE LANÇA NA MÃO ───────────────────────────────────────── */

/** Anotação do próprio parceiro: pacote fechado, agência que não usa o Cria,
 *  valor combinado no WhatsApp. Não é o Caixa, é o caderninho dele. */
export type LancamentoDoParceiro = {
  id: string;
  cliente: string;
  descricao: string | null;
  valor: number;
  valor_pago: number;
  forma_pagamento: string | null;
  data: string;
};

export function useMeusLancamentos() {
  const { user } = useAuth();
  return useQuery<LancamentoDoParceiro[]>({
    queryKey: ["parceiro-lancamentos", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await sbFrom("parceiro_lancamentos")
        .select("id, cliente, descricao, valor, valor_pago, forma_pagamento, data")
        .order("data", { ascending: false })
        .limit(300);
      if (error) {
        // Migration ainda não rodou: lista vazia em vez de tela quebrada.
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as LancamentoDoParceiro[];
    },
  });
}

export function useAcoesLancamento() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const invalidar = () => void qc.invalidateQueries({ queryKey: ["parceiro-lancamentos", user?.id] });

  const salvar = useMutation({
    mutationFn: async (v: Partial<LancamentoDoParceiro> & { cliente: string }) => {
      const linha = {
        member_id: user?.id,
        cliente: v.cliente.trim(),
        descricao: v.descricao?.trim() || null,
        valor: Number(v.valor ?? 0),
        valor_pago: Number(v.valor_pago ?? 0),
        forma_pagamento: v.forma_pagamento?.trim() || null,
        data: v.data,
      };
      const { error } = v.id
        ? await sbFrom("parceiro_lancamentos").update(linha as never).eq("id", v.id)
        : await sbFrom("parceiro_lancamentos").insert(linha as never);
      if (error) throw error;
    },
    onSuccess: () => { invalidar(); toast.success("Cachê salvo."); },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui salvar este cachê. Tente de novo em instantes.")),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbFrom("parceiro_lancamentos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { invalidar(); toast.success("Cachê excluído."); },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui excluir agora. Tente de novo em instantes.")),
  });

  return { salvar, excluir };
}

/* ── O LADO DA SOCIAL MÍDIA ─────────────────────────────────────────────── */

/** Os parceiros ativos da agência, pro botão "Enviar para".
 *
 *  DA CONTA ABERTA (09/10/2026). Antes era sempre meus_parceiros(), que filtra
 *  auth.uid(): a colaboradora dentro da conta de outra agência via os parceiros
 *  DELA no "Enviar para" e podia mandar peça da agência pra quem não é parceiro
 *  de lá. Agora, agindo como equipe, a lista vem de parceiros_da_conta(), que
 *  só responde se a dona ligou "Gerenciar produção com parceiros" pra ela.
 *  Desligado, a lista vem vazia e o "Enviar para" some, como deve. */
export function useMeusParceiros() {
  const { user } = useAuth();
  const { actingAsTeam, agencyOwnerId } = useActiveAccount();
  return useQuery<Parceiro[]>({
    queryKey: ["meus-parceiros", user?.id, actingAsTeam ? agencyOwnerId : "proprios"],
    enabled: !!user && (!actingAsTeam || !!agencyOwnerId),
    queryFn: async () => {
      const { data, error } = actingAsTeam
        ? await sbRpc("parceiros_da_conta", { _manager: agencyOwnerId })
        : await sbRpc("meus_parceiros");
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as Parceiro[];
    },
  });
}

/* ── CARTÃO DO PARCEIRO NA EQUIPE (25/10/2026) ─────────────────────────────
   Foto, WhatsApp, cidade e portfólio que o prestador preenche no onboarding
   dele. Só os parceiros da PRÓPRIA agência (RPC parceiros_contato, migration
   20261025000002). Colaboradora agindo pela agência não carrega: a lista de
   Pessoas é da dona. */
export type ContatoParceiro = {
  member_id: string; avatar_url: string | null; phone: string | null; cidade: string | null;
  instagram_handle: string | null; portfolio_url: string | null;
};

export function useContatosParceiros(ativo = true) {
  const { user } = useAuth();
  return useQuery<Map<string, ContatoParceiro>>({
    queryKey: ["parceiros-contato", user?.id],
    enabled: !!user && ativo,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiros_contato");
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return new Map();
        throw error;
      }
      return new Map(((data ?? []) as ContatoParceiro[]).map((c) => [c.member_id, c]));
    },
  });
}

/** Link do WhatsApp a partir dos dígitos gravados (DDD + número, sem 55). */
export function linkWhatsApp(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
}

/** Parceiros que atendem o cliente deste post (Equipe > Pessoas > Editar,
 *  19/10/2026). Null enquanto carrega ou se o RPC falhar: aí ninguém some. */
export function useParceirosAptos(postId: string | null) {
  return useQuery<Set<string> | null>({
    queryKey: ["parceiros-aptos", postId],
    enabled: !!postId,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiros_aptos_post", { _post: postId });
      if (error) return null;
      const ids = (data ?? []) as unknown[];
      return new Set(ids.map((r) => (typeof r === "string" ? r : String((r as Record<string, unknown>).parceiros_aptos_post ?? ""))));
    },
  });
}

/* ── PRODUÇÃO EXTERNA (lado da social mídia) ────────────────────────────── */

export type PecaExterna = {
  id: string;
  title: string | null;
  format: string | null;
  producao_status: "aguardando" | "em_producao" | "entregue" | "ajuste" | null;
  prazo_producao: string | null;
  prazo_status: "proposto" | "negociando" | "aceito" | null;
  prazo_sugerido: string | null;
  approval_status: string | null;
  scheduled_date: string | null;
  assignee_id: string;
  external_client_id: string | null;
  updated_at: string | null;
  /** Valor combinado com o parceiro. Nulo = ninguém combinou, e a peça não
   *  entra no Caixa quando for entregue. */
  cache_parceiro: number | null;
  /** Quando a peça foi marcada como entregue. Coluna própria desde 14/09/2026:
   *  `updated_at` mudava a cada edição da agência e bagunçava a cobrança. */
  entregue_em: string | null;
  /** Quantas vezes esta peça voltou pra ajuste. Três ou mais é conversa de
   *  escopo, não de capricho. */
  revisoes: number | null;
  /** Preenchido quando a "peça" é um MATERIAL (client_materials: apresentação,
   *  flyer...) e não um post. O painel de Produção mostra os dois juntos
   *  (Walter, 12/10/2026), mas abre cada um no card certo. */
  material?: { tipo: string | null } | null;
  /** Prioridade marcada no "Enviar pra produção" (15/10/2026). */
  urgente?: boolean | null;
  /** Dono do post. Diferente da agência = post da conta Cria do cliente. */
  user_id?: string | null;
  /** Quando a social mídia tocou "Eu resolvo" (27/10/2026): ela assumiu o
   *  ajuste e a peça sai de "Pra você revisar" até o parceiro entregar de novo
   *  ou o cliente pedir outro ajuste. */
  revisao_assumida_em?: string | null;
  /** Motivo de pausa sinalizado pelo parceiro quando está esperando material (09/11/2026). */
  producao_impedimento?: string | null;
};

/** Tudo que está na mão de parceiros: a matéria-prima do painel "Com
 *  parceiros". Ela é dona dos posts, então é consulta direta (a RLS dela já
 *  cobre, inclusive colaborador via acts_for). */
export function usePecasComParceiros(temParceiros: boolean) {
  const { user } = useAuth();
  /* SÓ AS PEÇAS DA CONTA ABERTA (Gabriela, 09/10/2026). Sem este filtro a
     consulta trazia todo post com parceiro que o RLS deixa ver, e quem é
     equipe de outra agência via as peças de lá misturadas com as suas, como
     "Sem cliente" (o cliente é da outra conta) e somadas nos cachês. O dono
     do post externo é sempre a agência (posts.user_id). */
  const { agencyOwnerId } = useActiveAccount();
  return useQuery<PecaExterna[]>({
    queryKey: ["pecas-com-parceiros", user?.id, agencyOwnerId],
    ...useSincronia(),
    enabled: !!user && !!agencyOwnerId && temParceiros,
    queryFn: async () => {
      const COLUNAS = "id, title, format, producao_status, prazo_producao, prazo_status, prazo_sugerido, approval_status, scheduled_date, assignee_id, external_client_id, updated_at, cache_parceiro, entregue_em, revisoes, user_id";
      /* Também os posts da conta Cria de clientes que ESTA agência delegou
         (agencia_id, 19/10/2026). O RLS deixa ler porque ela é membro da
         conta do cliente. */
      const buscar = (colunas: string) => sbFrom("posts")
        .select(colunas)
        .or(`user_id.eq.${agencyOwnerId},agencia_id.eq.${agencyOwnerId}`)
        .not("assignee_id", "is", null)
        // Post na lixeira não é produção em andamento (revisão 28/09).
        .is("deleted_at", null)
        // Post arquivado também não (Gabriela, 30/11/2026: arquivou o
        // "Calendário Datas Comemorativas", já entregue e pago, e ele voltou
        // pra "Pra você revisar" como se ela não tivesse dado ok). Dois .or()
        // viram dois filtros somados (E) no PostgREST.
        .or("approval_status.is.null,approval_status.neq.arquivado")
        .order("prazo_producao", { ascending: true, nullsFirst: false })
        .limit(300);
      // `urgente` (15/10/2026) e `producao_impedimento` (09/11/2026): se a coluna
      // ainda não existir, busca sem ela em vez de esvaziar o painel inteiro.
      let { data, error } = await buscar(`${COLUNAS}, urgente, revisao_assumida_em, producao_impedimento`);
      if (error && /urgente|revisao_assumida_em|producao_impedimento/i.test(error.message ?? "")) ({ data, error } = await buscar(COLUNAS));
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return (data ?? []) as PecaExterna[];
    },
  });
}

/** A social mídia responde à sugestão de prazo do parceiro. Aceitar fecha o
 *  combinado na data sugerida; ela também pode manter/propor outra data pelo
 *  "Enviar para" (que reabre como proposto). Dona do post = update direto. */

/* A chave ["external-posts"] não existe em nenhuma query (o quadro do Cria Post
   usa ["cria-posts", clientId]). Invalidar só ela deixava o card e o editor com
   o post antigo: o parceiro era gravado no banco mas sumia da tela até um F5, e
   a social mídia escolhia de novo (Gabriela, 08/10/2026). Prefixos pegam todos
   os clientes de uma vez. */
function invalidarQuadrosDePost(qc: QueryClient) {
  for (const k of ["cria-posts", "external-posts-all", "external-pending", "operation-posts", "manager-calendar"]) {
    void qc.invalidateQueries({ queryKey: [k] });
  }
}

export function useResolverPrazoSugerido() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { postId: string; dataAceita: string }) => {
      const { data, error } = await sbFrom("posts").update({
        prazo_producao: v.dataAceita,
        prazo_status: "aceito",
        prazo_sugerido: null,
      } as never).eq("id", v.postId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Não consegui fechar o prazo. Recarregue e tente de novo.");
      // O prazo já valeu no update acima. O recado na conversa é cortesia: se
      // falhar, não pode aparecer erro pra quem acabou de aceitar com sucesso.
      const [a, m, d] = v.dataAceita.split("-");
      const { error: cErr } = await inserirNaConversaDoParceiro({
        post_id: v.postId, content: `Prazo combinado: ${d}/${m}/${a}`, author_role: "social_media",
      });
      if (cErr) console.warn("[prazo] recado na conversa não gravou", cErr);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pecas-com-parceiros"] });
      invalidarQuadrosDePost(qc);
      toast.success("Prazo combinado. O parceiro é avisado.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui fechar o prazo.")),
  });
}

/** A pessoa desistiu na confirmação. Quem chama com mutateAsync pode conferir
 *  com `instanceof` pra não tratar como falha. */
export class PedidoCancelado extends Error {
  constructor() { super("Pedido cancelado."); this.name = "PedidoCancelado"; }
}

/** Pedir ajuste (lado da social mídia). A pesquisa é unânime: rodada de
 *  revisão sem feedback CONSOLIDADO vira pingado de "aumenta a fonte" por
 *  áudio, e o freelancer perde a conta do que mudou. Por isso o motivo é
 *  obrigatório e entra na conversa do card, com a voz da social mídia. */
export function usePedirAjuste() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { postId: string; motivo: string; prazo?: string | null }) => {
      const motivo = v.motivo.trim();
      if (!motivo) throw new Error("Escreva o que precisa mudar, consolidado num texto só.");

      /* AJUSTE EXTRA COBRADO (Walter, 29/12/2026: "precisa explicar pro usuario
         o que vai acontecer"). Se a peça tem contrato aceito e este pedido passa
         das rodadas incluídas, o banco soma o preço combinado ao cachê. Antes
         de qualquer gravação a social mídia vê quanto sobe e confirma. Fica
         aqui, e não em cada botão, pra valer nos três lugares que pedem ajuste.
         Sem contrato (ou migration ainda não rodada) segue direto. */
      const { data: combinado } = await sbRpc("contratos_das_pecas", { _posts: [v.postId] });
      const peca = ((combinado ?? []) as { revisoes?: number; cache?: number | null; aceito?: RegraRodadas | null }[])[0];
      const extra = peca ? proximoAjusteCobrado(peca.revisoes, peca.aceito, peca.cache) : null;
      if (extra) {
        /* QUEM COBRA (Walter, 31/12/2026). Só a dona, ou quem tem a chave
           "Gerenciar produção com parceiros" com editar ou total, dispara a
           cobrança. Os outros pedem o ajuste e o extra fica aguardando a
           confirmação: a tela diz isso ANTES, em vez de prometer um cachê que
           não vai subir. Banco sem a migration 20261231000210 devolve erro e
           cai no texto antigo, que é o comportamento antigo. */
        const { data: euCobro, error: eCobro } = await sbRpc("contrato_ajuste_eu_cobro", { _post: v.postId });
        const texto = !eCobro && euCobro === false ? textoDaConfirmacaoSemCobrar(extra) : textoDaConfirmacao(extra);
        if (!(await confirmar({ ...texto, destrutivo: false }))) throw new PedidoCancelado();
      }

      /* O COMENTÁRIO VEM PRIMEIRO (Walter, 14/09/2026).
         O gatilho `notify_parceiro_fluxo` monta o aviso de ajuste lendo o
         ÚLTIMO comentário da social mídia. Quando o status era gravado antes,
         esse último comentário ainda era o da rodada ANTERIOR: o parceiro
         recebia o motivo velho e refazia a coisa errada. Gravando o motivo
         primeiro, o gatilho lê o texto certo. */
      const { error: cErr } = await inserirNaConversaDoParceiro({
        post_id: v.postId, content: `Ajuste: ${motivo}`.slice(0, 4000), author_role: "social_media",
      });
      if (cErr) throw cErr;

      /* AJUSTE DEPOIS DA APROVAÇÃO (Walter, 12/10/2026: "o cliente aprovou mas
         pediu alteração no whats"). Se a peça já estava com o cliente
         (pendente) ou aprovada, a aprovação antiga não vale pra arte nova:
         reabre como ajuste_solicitado. Sem isso, a nova entrega do parceiro
         não voltava pra "Pra você revisar" e a peça seguia "aprovada" com uma
         arte que o cliente nunca viu. Postado fica como está. */
      const { data: atual } = await sbFrom("posts").select("approval_status").eq("id", v.postId).maybeSingle();
      const reabrir = ["pendente", "aprovado"].includes((atual as { approval_status?: string | null } | null)?.approval_status ?? "");
      const patch: Record<string, unknown> = { producao_status: "ajuste" };
      /* PRAZO DO AJUSTE (Walter, 16/12/2026: "quem define é a designer ou
         social media o prazo de ajuste"). A social mídia pode escolher a nova
         data junto do motivo; vai como proposta e a designer topa ou sugere
         outra, no mesmo fluxo do prazo da 1ª entrega. Sem data, o banco
         (ajuste_abre_prazo_novo) propõe hoje + 2 dias quando o prazo antigo
         já venceu, pra não ficar "atrasou" em quem entregou em dia. */
      if (v.prazo) {
        patch.prazo_producao = v.prazo;
        patch.prazo_status = "proposto";
        patch.prazo_sugerido = null;
      }
      if (reabrir) {
        patch.approval_status = "ajuste_solicitado";
        patch.approval_updated_at = new Date().toISOString();
      }
      const { data, error } = await sbFrom("posts")
        .update(patch as never)
        .eq("id", v.postId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Não consegui pedir o ajuste. Recarregue e tente de novo.");
      if (v.prazo) {
        const [a, m, d] = v.prazo.split("-");
        await inserirNaConversaDoParceiro({ post_id: v.postId, author_role: "social_media", content: `Prazo do ajuste: propôs ${d}/${m}/${a}` });
      }
    },
    onSuccess: () => {
      invalidarQuadrosDePost(qc);
      void qc.invalidateQueries({ queryKey: ["pecas-com-parceiros"] });
      void qc.invalidateQueries({ queryKey: ["parceiro-card"] });
      // O contador de rodadas e o registro do ajuste extra mudam junto.
      void qc.invalidateQueries({ queryKey: ["contratos-das-pecas"] });
      void qc.invalidateQueries({ queryKey: ["contrato-ajustes"] });
      toast.success("Ajuste pedido. O parceiro recebe o card de volta com o motivo.");
    },
    // Desistir na confirmação do ajuste extra não é erro: nada foi gravado.
    onError: (e: Error) => { if (!(e instanceof PedidoCancelado)) toast.error(mensagemHumana(e, "Não consegui pedir o ajuste.")); },
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   O QUE O CLIENTE PEDIU (Walter, 02/10/2026)

   Quando o cliente final pede ajuste numa peça que o parceiro já entregou, a
   peça cai em "Pra você revisar" da social mídia, mas sem o texto do cliente:
   ela tinha que abrir o post pra descobrir o que era. E o parceiro via só um
   selo "Cliente pediu ajuste", sem o pedido (o card dele lê a conversa de
   produção, canal 'parceiro'; o pedido mora no canal 'cliente').

   Decisão do Walter: a SOCIAL MÍDIA filtra. Ela lê o pedido aqui e escolhe:
   mandar pro parceiro (vira o motivo do ajuste, já preenchido) ou resolver
   ela mesma (ex.: só legenda). O parceiro não vê nada até ela mandar.

   Só conta pedido escrito DEPOIS da última entrega: um pedido mais antigo já
   foi tratado numa rodada anterior.
   ═══════════════════════════════════════════════════════════════════════════ */
const PAPEIS_CLIENTE = ["cliente", "cliente_externo", "cliente_externo_aprovacao"];
export type PedidoDoCliente = { texto: string; em: string };

export function usePedidosDoCliente(postIds: string[]) {
  const ids = [...new Set(postIds)].sort();
  return useQuery<Record<string, PedidoDoCliente>>({
    queryKey: ["pedidos-do-cliente", ids.join(",")],
    enabled: ids.length > 0,
    ...useSincronia(),
    queryFn: async () => {
      const [{ data: posts, error: e1 }, { data: coms, error: e2 }] = await Promise.all([
        sbFrom("posts").select("id, entregue_em").in("id", ids),
        sbFrom("post_approval_comments").select("post_id, content, author_role, created_at, canal")
          .in("post_id", ids).in("author_role", PAPEIS_CLIENTE)
          .order("created_at", { ascending: false }).limit(200),
      ]);
      if (e1) throw e1;
      if (e2) {
        if (aindaNaoExisteNoBanco(e2.message)) return {};
        throw e2;
      }
      const entrega = new Map((posts ?? []).map((p: { id: string; entregue_em: string | null }) => [p.id, p.entregue_em]));
      const out: Record<string, PedidoDoCliente> = {};
      for (const c of (coms ?? []) as { post_id: string; content: string; created_at: string; canal?: string | null }[]) {
        if (out[c.post_id] || (c.canal && c.canal !== "cliente")) continue;
        const ent = entrega.get(c.post_id);
        if (ent && c.created_at < ent) continue;
        if (!(c.content ?? "").trim()) continue;
        out[c.post_id] = { texto: c.content.trim(), em: c.created_at };
      }
      return out;
    },
  });
}

/** EDITAR O PEDIDO DE AJUSTE (Walter, 26/10/2026: "um botão que eu edito a
 *  solicitação de ajuste pra designer"). Não reescreve o comentário antigo:
 *  grava a versão nova na conversa ("Ajuste (atualizado): ..."). O card mostra
 *  sempre o pedido mais recente, o parceiro é avisado como em qualquer recado,
 *  e o histórico do que mudou fica na conversa. */
export function useEditarAjuste() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { postId: string; texto: string }) => {
      const texto = v.texto.trim();
      if (!texto) throw new Error("Escreva o que precisa mudar.");
      const { error } = await inserirNaConversaDoParceiro({
        post_id: v.postId, content: `Ajuste (atualizado): ${texto}`.slice(0, 4000), author_role: "social_media",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["parceiro-card"] });
      toast.success("Pedido atualizado. O parceiro recebe a versão nova.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui atualizar o pedido.")),
  });
}

/** "EU RESOLVO" (27/10/2026). Antes o botão só levava ao post e a peça ficava
 *  em "Pra você revisar" pra sempre. Agora ele carimba que a social mídia
 *  assumiu o ajuste: a peça sai da fila e continua na coluna Ajuste do quadro
 *  do cliente, onde ela resolve e reenvia. */
export function useAssumirRevisao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (postId: string) => {
      const { data, error } = await sbFrom("posts")
        .update({ revisao_assumida_em: new Date().toISOString() } as never)
        .eq("id", postId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Não consegui marcar. Recarregue e tente de novo.");
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["pecas-com-parceiros"] }); },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui marcar que você resolve.")),
  });
}

/** APROVAR A ENTREGA DO PARCEIRO (Walter, 29/09/2026: "tá pra eu revisar, mas
 *  não tem onde eu dar check que tá ok").
 *
 *  A lista "Pra você revisar" é: entregue pelo parceiro e ainda NÃO foi pro
 *  cliente (approval_status fora de pendente/aprovado/postado). Então "tá ok"
 *  tem que tirar a peça dali, e o jeito que já existe no fluxo é o próximo
 *  passo dela:
 *   - `cliente`: vai pra "Aguardando cliente" (pendente), igual a mover o card
 *     no quadro do Cria Post. É o caminho normal.
 *   - `direto`: cliente que não aprova peça a peça. Vai direto pra "Aprovado".
 *  Nenhuma coluna nova: o que marca "revisei" é a peça andar no quadro.
 *  O recado entra na conversa com o parceiro, pra ele saber que fechou. */
/* ENTREGA SEM ARQUIVO (Walter, 19/11/2026). A Agatha entregou só o link do
   Canva num comentário, o "Tá ok" mandou pro cliente um post sem imagem e o
   cliente aprovou sem ver a arte. Aqui a gente descobre, por post, se ele tem
   alguma mídia anexada e qual foi o último link que o parceiro mandou na
   conversa, pra a revisão e o quadro avisarem antes de ir pro cliente. */
export type MidiaDaEntrega = { temMidia: boolean; link: string | null };
export function useMidiaDaEntrega(postIds: string[]) {
  const ids = [...new Set(postIds.filter(Boolean))].sort();
  return useQuery({
    queryKey: ["midia-da-entrega", ids],
    enabled: ids.length > 0,
    staleTime: 15_000,
    queryFn: async (): Promise<Record<string, MidiaDaEntrega>> => {
      const out: Record<string, MidiaDaEntrega> = {};
      ids.forEach((id) => { out[id] = { temMidia: false, link: null }; });
      for (let i = 0; i < ids.length; i += 150) {
        const lote = ids.slice(i, i + 150);
        const [{ data: midias }, { data: coments }] = await Promise.all([
          sbFrom("external_media_refs").select("post_id").in("post_id", lote).or("substituida.is.null,substituida.eq.false"),
          sbFrom("post_approval_comments").select("post_id, content, created_at").in("post_id", lote)
            .eq("author_role", "parceiro").ilike("content", "%http%").order("created_at", { ascending: false }),
        ]);
        for (const m of (midias ?? []) as { post_id: string }[]) if (out[m.post_id]) out[m.post_id].temMidia = true;
        for (const c of (coments ?? []) as { post_id: string; content: string }[]) {
          if (!out[c.post_id] || out[c.post_id].link) continue;
          const url = c.content.match(/https?:\/\/\S+/)?.[0] ?? null;
          if (url) out[c.post_id].link = url.replace(/[).,]+$/, "");
        }
      }
      return out;
    },
  });
}

export function useAprovarEntrega() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { postId: string; destino: "cliente" | "direto" }) => {
      const status = v.destino === "cliente" ? "pendente" : "aprovado";
      const { data, error } = await sbFrom("posts")
        .update({ approval_status: status, approval_updated_at: new Date().toISOString() } as never)
        .eq("id", v.postId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Não consegui aprovar. Recarregue e tente de novo.");
      // Recado é cortesia: se falhar, a aprovação já valeu e não desfaz.
      await inserirNaConversaDoParceiro({
        post_id: v.postId,
        content: v.destino === "cliente" ? "Entrega aprovada ✅ Seguiu pro cliente aprovar." : "Entrega aprovada ✅",
        author_role: "social_media",
      });
      return v;
    },
    onSuccess: (v) => {
      invalidarQuadrosDePost(qc);
      void qc.invalidateQueries({ queryKey: ["pecas-com-parceiros"] });
      void qc.invalidateQueries({ queryKey: ["parceiro-card"] });
      toast.success(v.destino === "cliente" ? "Aprovada. A peça foi pra \"Aguardando cliente\"." : "Aprovada.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui aprovar.")),
  });
}

/** SÓ O CACHÊ (Walter, 29/09/2026: "acabei não colocando de uns, queria
 *  revisar todos"). Mexe numa coluna só, de propósito: o "Enviar para"
 *  regrava parceiro e prazo junto, e aqui ela só quer acertar o valor sem
 *  arriscar reabrir o combinado. O gatilho `lancar_cache_parceiro` cuida do
 *  Caixa: corrige a despesa que existe e, desde a migration de 29/09, lança
 *  a que faltava quando a peça já tinha sido entregue sem valor. */
export function useAtualizarCache() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { postId: string; cache: number | null }) => {
      const valor = v.cache && v.cache > 0 ? Math.round(v.cache * 100) / 100 : null;
      const { data, error } = await sbFrom("posts")
        .update({ cache_parceiro: valor } as never)
        .eq("id", v.postId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Não consegui salvar o cachê. Recarregue e tente de novo.");
      return valor;
    },
    onSuccess: (valor) => {
      invalidarQuadrosDePost(qc);
      void qc.invalidateQueries({ queryKey: ["pecas-com-parceiros"] });
      void qc.invalidateQueries({ queryKey: ["caches-parceiros"] });
      void qc.invalidateQueries({ queryKey: ["parceiro-card"] });
      toast.success(valor ? "Cachê salvo." : "Cachê removido.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui salvar o cachê.")),
  });
}

/** Logo e cor de cada cliente, lidas da FICHA do CRM (Walter, 29/09/2026: "dá
 *  pra deixar o ícone com a logo?"). O portal (external_clients) quase nunca
 *  tem logo própria: quem tem é a ficha. Uma consulta pra todos os clientes
 *  do quadro, pelo id do CRM. */
export function useMarcaDosClientes(crmIds: string[]) {
  const ids = [...new Set(crmIds.filter(Boolean))].sort();
  return useQuery<Map<string, { logo: string | null; color: string | null }>>({
    queryKey: ["marca-dos-clientes", ids],
    enabled: ids.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await sbFrom("crm_clients").select("id, logo, color").in("id", ids);
      if (error) throw error;
      const m = new Map<string, { logo: string | null; color: string | null }>();
      for (const r of (data ?? []) as { id: string; logo: string | null; color: string | null }[]) m.set(r.id, { logo: r.logo, color: r.color });
      return m;
    },
  });
}

/** Delegar um card: quem escreve é a DONA do post, então aqui é update direto
 *  na tabela (a RLS dela já permite). `assignee_id` null remove a delegação.
 *
 *  CORRIGIR O COMBINADO NÃO APAGA A ENTREGA (Walter, 14/09/2026).
 *  O mesmo popover que delega é o único lugar onde se ajusta o cachê. Antes ele
 *  reescrevia o fluxo inteiro em todo "Atualizar": a peça entregue voltava pra
 *  "aguardando", o prazo aceito virava proposto de novo e o parceiro via o card
 *  ressuscitar na fila. Ou seja, arrumar o valor custava a entrega.
 *
 *  Agora o estado da produção só é reiniciado quando o RESPONSÁVEL muda, que é
 *  quando faz sentido: outra pessoa, outro trabalho. Mesmo parceiro = só data e
 *  valor mudam, e o prazo volta a "proposto" apenas se a data mudou de fato,
 *  porque data nova é combinado novo. */
export function useDelegarPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { postId: string; assigneeId: string | null; prazo: string | null; nomeParceiro?: string; cache?: number | null; urgente?: boolean; agenciaId?: string }) => {
      // Lê o estado atual em vez de confiar no que a tela achava que era: o
      // popover pode estar aberto desde antes do parceiro entregar.
      const { data: atual, error: lerErro } = await sbFrom("posts")
        .select("assignee_id, prazo_producao, producao_status")
        .eq("id", v.postId).maybeSingle();
      if (lerErro) throw lerErro;
      const anterior = (atual ?? null) as { assignee_id: string | null; prazo_producao: string | null; producao_status: string | null } | null;
      const mesmoParceiro = !!v.assigneeId && anterior?.assignee_id === v.assigneeId;
      const prazoMudou = (anterior?.prazo_producao ?? null) !== (v.prazo || null);

      const patch: Record<string, unknown> = {
        assignee_id: v.assigneeId,
        // Cachê combinado (fase 3): vira despesa no Caixa quando entregar, e o
        // gatilho corrige a despesa se o valor mudar antes da baixa.
        cache_parceiro: v.assigneeId ? (v.cache ?? null) : null,
        prazo_producao: v.assigneeId ? v.prazo : null,
        prazo_sugerido: null,
      };
      /* Post da conta do cliente (19/10/2026): carimba quem delegou. O banco
         confere que o cliente é da carteira dessa agência e limpa sozinho
         quando o parceiro sai. */
      if (v.agenciaId) patch.agencia_id = v.assigneeId ? v.agenciaId : null;

      if (mesmoParceiro) {
        // Data nova pede aceite novo. Data igual não mexe em nada do prazo.
        if (prazoMudou) patch.prazo_status = v.prazo ? "proposto" : null;
        // producao_status e assigned_at ficam como estão: a entrega é dele.
      } else {
        // Prazo nasce PROPOSTO: o parceiro topa ou sugere outra data. Sem
        // data, não há o que aceitar (fica "a combinar").
        patch.prazo_status = v.assigneeId && v.prazo ? "proposto" : null;
        patch.producao_status = v.assigneeId ? "aguardando" : null;
        patch.assigned_at = v.assigneeId ? new Date().toISOString() : null;
      }

      const { data, error } = await sbFrom("posts").update(patch as never)
        .eq("id", v.postId).select("id").maybeSingle();
      if (error) throw error;
      // Bloqueio de RLS devolve zero linhas sem erro; sem isto a tela diria
      // "enviado" sem ter enviado.
      if (!data) throw new Error("Não consegui delegar. Recarregue e tente de novo.");
      /* URGENTE (15/10/2026) vai num update à parte: se a coluna ainda não
         existir no banco, a delegação não pode falhar por causa dela. Tirar o
         parceiro também tira a urgência. */
      if (v.urgente !== undefined || !v.assigneeId) {
        const { error: eUrg } = await sbFrom("posts")
          .update({ urgente: v.assigneeId ? !!v.urgente : false } as never).eq("id", v.postId);
        if (eUrg && !aindaNaoExisteNoBanco(eUrg.message)) throw eUrg;
      }
      return { ...v, mesmoParceiro };
    },
    onSuccess: (v) => {
      invalidarQuadrosDePost(qc);
      void qc.invalidateQueries({ queryKey: ["pecas-com-parceiros"] });
      void qc.invalidateQueries({ queryKey: ["post-urgente", v.postId] });
      // Kanban do cliente (posts da conta dele).
      if (v.agenciaId) void qc.invalidateQueries({ queryKey: ["posts"] });
      if (!v.assigneeId) { toast.success("Delegação removida."); return; }
      toast.success(v.mesmoParceiro
        ? "Combinado atualizado. A entrega e o histórico continuam como estavam."
        : `Enviado pra ${v.nomeParceiro ?? "o parceiro"}. Ele recebe o aviso na hora.`);
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui delegar.")),
  });
}

/** Lê a urgência de um post. À parte do quadro de posts de propósito: se a
 *  coluna ainda não existir no banco, só isto fica falso, o quadro segue. */
export function useUrgenteDoPost(postId: string | null) {
  return useQuery<boolean>({
    queryKey: ["post-urgente", postId],
    enabled: !!postId,
    queryFn: async () => {
      const { data, error } = await sbFrom("posts").select("urgente").eq("id", postId!).maybeSingle();
      if (error) return false;
      return !!(data as { urgente?: boolean } | null)?.urgente;
    },
  });
}

/** Liga/desliga a urgência sem mexer no resto do combinado (botão "tirar
 *  urgência" na faixa do card, lado da social mídia). */
export function useMarcarUrgente() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { postId: string; urgente: boolean }) => {
      const { error } = await sbFrom("posts").update({ urgente: v.urgente } as never).eq("id", v.postId);
      if (error) throw error;
      return v;
    },
    onSuccess: (v) => {
      invalidarQuadrosDePost(qc);
      void qc.invalidateQueries({ queryKey: ["pecas-com-parceiros"] });
      void qc.invalidateQueries({ queryKey: ["parceiro-card", v.postId] });
      void qc.invalidateQueries({ queryKey: ["post-urgente", v.postId] });
      toast.success(v.urgente ? "Marcada como urgente." : "Urgência tirada.");
    },
    onError: (e: Error) => toast.error(mensagemHumana(e, "Não consegui mudar a urgência.")),
  });
}

/** Sou parceiro? Decide se o item "Minhas demandas" aparece e se o login cai
 *  direto na fila.
 *
 *  DUAS ORIGENS desde 09/09/2026. Antes só valia o VÍNCULO: papel de parceiro
 *  em algum manager_members ativo. Isso deixava de fora quem se cadastra como
 *  parceiro por conta própria e ainda não foi acoplado por ninguém, que caía na
 *  casca da gestão como se fosse uma agência vazia. Agora o tipo da conta
 *  (`account_type = 'parceiro'`) também vale, e o vínculo continua valendo
 *  sozinho pra não quebrar quem já entrou por convite. */
const PAPEIS_PARCEIRO = ["designer", "editor_video", "copy", "trafego", "filmmaker"];

/** Vínculos de produção desta pessoa, ATIVOS E PAUSADOS, mais o tipo da conta.
 *  Base das duas perguntas que o app faz: "sou parceiro?" e "me pausaram?". */
export function useVinculosDeParceiro() {
  const { user } = useAuth();
  return useQuery<{ contaParceiro: boolean; ativos: number; pausados: number }>({
    queryKey: ["parceiro-vinculos", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [perfil, vinculos] = await Promise.all([
        sbFrom("profiles").select("account_type").eq("id", user!.id).maybeSingle(),
        sbFrom("manager_members").select("role, status").eq("member_id", user!.id),
      ]);
      /* ERRO AQUI NÃO PODE VIRAR "NÃO É PARCEIRO" (Walter, 14/09/2026).
         Antes era `if (error) return false`, e a resposta falsa desmontava a
         conta inteira dele: o menu de parceiro sumia e o ProtectedRoute mandava
         pra tela de assinar. Um piscar de internet transformava o designer em
         visitante. Deixando subir, o react-query tenta de novo e a tela segue
         em carregamento, que é a verdade. */
      if (vinculos.error && !aindaNaoExisteNoBanco(vinculos.error.message)) throw vinculos.error;
      const contaParceiro = (perfil.data as { account_type?: string | null } | null)?.account_type === "parceiro";
      const linhas = ((vinculos.data ?? []) as { role?: string | null; status?: string | null }[])
        .filter((v) => PAPEIS_PARCEIRO.includes(v.role ?? ""));
      return {
        contaParceiro,
        ativos: linhas.filter((v) => v.status === "ativo").length,
        pausados: linhas.filter((v) => v.status !== "ativo").length,
      };
    },
  });
}

/** Sou parceiro? Decide se o item "Minhas demandas" aparece e se o login cai
 *  direto na fila.
 *
 *  DUAS ORIGENS desde 09/09/2026: o tipo da conta (`account_type = 'parceiro'`)
 *  e o vínculo com papel de produção.
 *
 *  PAUSADO CONTINUA SENDO PARCEIRO (Walter, 14/09/2026). Antes só o vínculo
 *  'ativo' contava. Quando a última agência pausava o vínculo, ele deixava de
 *  ser parceiro aos olhos do app: perdia o menu, as entregas passadas e a tela
 *  de cachês, justo quando ainda tinha dinheiro a receber. Pausar é pausar o
 *  trabalho novo, não apagar o histórico de quem trabalhou. */
export function useSouParceiro() {
  const q = useVinculosDeParceiro();
  return { ...q, data: q.data ? q.data.contaParceiro || q.data.ativos > 0 || q.data.pausados > 0 : undefined };
}

/** Todas as agências pausaram o vínculo: ele não recebe demanda nova, mas o
 *  que já é dele continua no lugar. Merece tela própria, não silêncio. */
export function usePausadoEmTudo() {
  const { data } = useVinculosDeParceiro();
  return !!data && data.ativos === 0 && data.pausados > 0;
}

/* ═══ O OK DO PARCEIRO NO PAGAMENTO (Walter, 18/10/2026) ═══
   "dar um check que ja paguei ... e ela dar um OK la tbm". Quem marca pago
   continua sendo só o dono (Caixa ou popup do fechamento). Aqui o parceiro vê
   cada pagamento (tudo que a agência pagou no mesmo dia) e confirma que recebeu,
   ou avisa que não recebeu. Tudo pela RPC, que só mexe no que é dele e já está
   pago (migration 20261018000001). */
export type PagamentoRecebido = {
  manager_id: string; agencia: string; pago_em: string; total: number; qtd: number;
  de: string; ate: string; recebido_em: string | null; contestado_em: string | null;
};

export function useMeusPagamentos() {
  const { user } = useAuth();
  return useQuery<PagamentoRecebido[]>({
    queryKey: ["parceiro-pagamentos", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await sbRpc("parceiro_meus_pagamentos");
      if (error) {
        if (aindaNaoExisteNoBanco(error.message)) return [];
        throw error;
      }
      return ((data ?? []) as PagamentoRecebido[]).map((p) => ({ ...p, total: Number(p.total) }));
    },
  });
}

export function useConfirmarPagamento() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ manager_id, pago_em, recebi }: { manager_id: string; pago_em: string; recebi: boolean }) => {
      const { data, error } = await sbRpc("parceiro_confirmar_pagamento", { _manager: manager_id, _pago_em: pago_em, _recebi: recebi });
      if (error) throw error;
      return { n: Number(data ?? 0), recebi };
    },
    onSuccess: ({ n, recebi }) => {
      qc.invalidateQueries({ queryKey: ["parceiro-pagamentos", user?.id] });
      if (n === 0) toast.error("Esse pagamento mudou. Atualize a página.");
      else toast.success(recebi ? "Confirmado. A agência foi avisada." : "Avisamos a agência que você não recebeu.");
    },
    onError: (e: unknown) => toast.error((e as Error)?.message ?? "Não consegui registrar."),
  });
}

/* SEM CACHÊ COMBINADO, "ESTOU CIENTE" (Gabriela, 24/11/2026). Peça entregue
   sem valor ficava no aviso pra sempre, mesmo quando ela e o parceiro
   combinaram que não tem cobrança, ou quando o editor ganha valor fixo.
   Tabela cache_dispensado: com peca_id só aquela peça sai do aviso; sem
   peca_id, todo o parceiro. Só esconde o lembrete, não mexe em Caixa. */
export function useCacheDispensado() {
  const { agencyOwnerId } = useActiveAccount();
  return useQuery<{ pecas: Set<string>; parceiros: Set<string> }>({
    queryKey: ["cache-dispensado", agencyOwnerId],
    enabled: !!agencyOwnerId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sbFrom("cache_dispensado")
        .select("peca_id, member_id")
        .eq("agencia_id", agencyOwnerId);
      // Tabela ainda não criada no banco: segue sem nada dispensado.
      if (error) return { pecas: new Set(), parceiros: new Set() };
      const linhas = (data ?? []) as { peca_id: string | null; member_id: string | null }[];
      return {
        pecas: new Set(linhas.filter((l) => l.peca_id).map((l) => l.peca_id!)),
        parceiros: new Set(linhas.filter((l) => !l.peca_id && l.member_id).map((l) => l.member_id!)),
      };
    },
  });
}

export function useDispensarCache() {
  const qc = useQueryClient();
  const { agencyOwnerId } = useActiveAccount();
  return useMutation({
    mutationFn: async (v: { pecaId?: string; memberId?: string; desfazer?: boolean }) => {
      if (!agencyOwnerId) throw new Error("Conta não carregada");
      if (v.desfazer) {
        let q = sbFrom("cache_dispensado").delete().eq("agencia_id", agencyOwnerId);
        q = v.pecaId ? q.eq("peca_id", v.pecaId) : q.is("peca_id", null).eq("member_id", v.memberId);
        const { error } = await q;
        if (error) throw error;
        return;
      }
      const { error } = await sbFrom("cache_dispensado").insert({
        agencia_id: agencyOwnerId,
        peca_id: v.pecaId ?? null,
        member_id: v.memberId ?? null,
      });
      // 23505: já estava dispensado, tudo certo.
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cache-dispensado"] }),
    onError: () => toast.error("Não deu pra salvar agora. Tente de novo."),
  });
}

/* ── VISTO PELO PRESTADOR E DECISÃO DO CLIENTE (Walter, 29/11/2026) ──────────
   Tabela demanda_acompanhamento (migration 20261129000020): uma linha por peça
   delegada. A RLS só mostra ao prestador a peça que é dele (vínculo ativo) e à
   agência as peças dela. Os dois lados leem daqui:
     * a social mídia vê "visto às 14:20" no card;
     * o prestador vê "Cliente aprovou" na peça que já entregou. */
export type Acompanhamento = {
  post_id: string;
  visto_em: string | null;
  cliente_decisao: "aprovado" | "ajuste_solicitado" | null;
  cliente_decisao_em: string | null;
};

export function useAcompanhamento(postIds: string[]) {
  const ids = [...new Set(postIds.filter(Boolean))].sort();
  return useQuery<Map<string, Acompanhamento>>({
    queryKey: ["demanda-acompanhamento", ids.join(",")],
    enabled: ids.length > 0,
    staleTime: 20_000,
    queryFn: async () => {
      const mapa = new Map<string, Acompanhamento>();
      for (let i = 0; i < ids.length; i += 150) {
        const { data, error } = await sbFrom("demanda_acompanhamento")
          .select("post_id, visto_em, cliente_decisao, cliente_decisao_em")
          .in("post_id", ids.slice(i, i + 150));
        if (error) {
          // Migration ainda não rodou: sem selo, a tela segue igual.
          if (aindaNaoExisteNoBanco(error.message)) return mapa;
          throw error;
        }
        for (const r of (data ?? []) as Acompanhamento[]) mapa.set(r.post_id, r);
      }
      return mapa;
    },
  });
}

/** O prestador abriu a peça: grava o "visto" (só a primeira vez da rodada). */
export function useMarcarVisto() {
  return useMutation({
    mutationFn: async (postId: string) => {
      const { error } = await sbRpc("parceiro_marcar_visto", { _post_id: postId });
      // Carimbo é cortesia: falhar aqui nunca pode atrapalhar abrir a peça.
      if (error && !aindaNaoExisteNoBanco(error.message)) console.warn("[visto]", error.message);
    },
  });
}

/** "visto hoje às 14:20" / "visto em 28/11 às 09:10". */
export function rotuloVisto(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const mesmoDia = d.toDateString() === new Date().toDateString();
  return mesmoDia ? `visto hoje às ${hora}` : `visto em ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${hora}`;
}
