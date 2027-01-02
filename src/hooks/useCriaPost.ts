import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { gravarOuGuardar, linhaNoCache } from "@/lib/filaDeMudancas";

/* O post como está em qualquer tela do Cria Post (pra base do conflito). */
function postNaTela(qc: QueryClient, id: string) {
  return linhaNoCache<{ id: string; updated_at?: string | null; title?: string | null }>(qc.getQueriesData({ queryKey: ["cria-posts"] }), id);
}
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useAuth } from "@/contexts/AuthContext";
import { anexarImagemNoPost, subirImagem } from "@/hooks/useCriaPostMedia";
import { uploadVideoFileToBunny } from "@/lib/bunny-upload";
import { ehVideoArquivo } from "@/lib/agendaCliente";
import { toast } from "sonner";
import { hojeBR, parseDateOnly, toISODateBR } from "@/lib/date-br";
import { origemPublica } from "@/lib/nativo";

type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;

const PORTAL_ORIGIN =
  ((import.meta.env as Record<string, string | undefined>).VITE_CRIAPOST_ORIGIN) ?? origemPublica();

// Último reenvio gravado por post nesta aba (evita o aviso triplicado).
const ultimoReenvio = new Map<string, number>();
// Coluna de onde o post saiu no último mover (o cache otimista já mostra a nova).
const antesDoMover = new Map<string, string>();

/* REENVIO NO HISTÓRICO (Gabriela, 28/12/2026: "foi ajustado e enviado p
   cliente mas nao aparece mais o historico ali"). Antes o aviso só nascia no
   "Salvar e reenviar" e com o id do DONO como autor, que a regra do banco
   recusa pra quem entra pela equipe. Agora vale pra qualquer caminho que leva
   o post de Ajuste pra Aguardando (salvar, arrastar, mover, envio em lote) e o
   autor é sempre quem está logado. Best-effort: falhar não trava o post. */
async function registrarReenvio(ids: string[], autorId: string | null | undefined) {
  if (!autorId) return;
  const agora = Date.now();
  const novos = ids.filter((id) => agora - (ultimoReenvio.get(id) ?? 0) > 5000);
  if (!novos.length) return;
  for (const id of novos) ultimoReenvio.set(id, agora);
  await sbFrom("post_approval_comments").insert(novos.map((id) => ({
    post_id: id, author_id: autorId, author_role: "social_media",
    content: "Ajustado e reenviado pro cliente.",
  })) as never).then(undefined, () => undefined);
}

/* O que o cliente pediu da última vez e quantas vezes pediu, por post. Fica
   no post mesmo depois do reenvio, pro card e o editor não "esquecerem" o
   ajuste quando o post volta pra Aguardando (Gabriela, 28/12/2026). */
function resumoDosComentarios(lista: { post_id: string; content: string; author_role: string }[]) {
  const ultimo: Record<string, { content: string; author_role: string }> = {};
  const ajuste: Record<string, { texto: string; n: number }> = {};
  for (const c of lista) {
    if (!ultimo[c.post_id]) ultimo[c.post_id] = { content: c.content, author_role: c.author_role };
    if (c.author_role === "cliente_externo" || c.author_role === "cliente") {
      const a = ajuste[c.post_id];
      if (a) a.n += 1; else ajuste[c.post_id] = { texto: c.content, n: 1 };
    }
  }
  return { ultimo, ajuste };
}

// Abas extras do portal do cliente. O portal já sabe renderizar as duas;
// isto aqui é o interruptor que a gestora liga por cliente.
// show_missed (Gabriela, 14/12/2026): a agenda do link marca o que não saiu na data.
export type PortalSettings = { show_calendar?: boolean; show_report?: boolean; show_missed?: boolean };

export type ExternalClient = {
  id: string; manager_id: string; name: string; logo_url: string | null;
  instagram_handle: string | null; notes: string | null; active: boolean; created_at: string;
  color: string | null; crm_client_id: string | null; brand_color: string | null;
  portal_settings: PortalSettings | null;
};
// crm_client_id: vincular a um cliente já existente no cadastro central.
// Se vier null/undefined, criamos um novo cliente central automaticamente.
// logo_url + brand_color personalizam o portal público de aprovação do cliente.
// portal_settings decide se o link do cliente mostra Calendário e Relatório.
export type ExternalClientInput = { name: string; instagram_handle?: string | null; notes?: string | null; color?: string | null; crm_client_id?: string | null; logo_url?: string | null; brand_color?: string | null; portal_settings?: PortalSettings | null };

export type ExternalPost = {
  id: string; title: string; platform: string; format: string;
  caption: string | null; hook: string | null;
  approval_status: "em_producao" | "pendente" | "ajuste_solicitado" | "aprovado" | "postado" | "arquivado" | null;
  /** Post arquivado (27/11/2026): pronto mas não vai ao ar. Motivo é obrigatório. */
  arquivado_motivo?: string | null;
  arquivado_em?: string | null;
  arquivado_de?: string | null;
  // Publicação pelo Cria no Instagram (ciclo 5 do plano de publicar).
  publish_status?: string | null; auto_publish?: boolean | null;
  /** Opções do Instagram (figurinhas do story, pelo celular...). */
  ig_opcoes?: import("@/hooks/usePublicarInstagram").OpcoesIg | null;
  scheduled_date: string | null; created_at: string;
  approval_mode: string; script: string | null;
  approval_updated_at: string | null;
  last_comment: string | null; last_comment_role: string | null;
  /** Último ajuste pedido pelo cliente e quantos foram (fica depois do reenvio). */
  ultimo_ajuste?: string | null; ajustes?: number;
  // Link de ideia/referência (Drive, post, Pinterest...). Coluna nova em posts, ver SQL.
  reference_url: string | null;
  // Link da PASTA do Drive com os materiais do post (distinto da referência/ideia).
  // Coluna nova em posts (ver SQL). Aparece como atalho na aprovação do cliente.
  drive_folder_url: string | null;
  /* Observação da social mídia pro card. É o que o parceiro lê como
     "observações da social mídia" no card dele; sem campo no formulário ela
     não tinha onde escrever (Gabriela, 09/09/2026). */
  notes: string | null;
  /** Cria Parceiros: quem está produzindo esta peça (designer/editor/copy). */
  assignee_id: string | null;
  producao_status: string | null;
  prazo_producao: string | null;
  /** Prazo negociado (fase 3a) e cachê combinado (fase 3). Opcionais na
   *  leitura pra não quebrar antes do SQL rodar. */
  prazo_status?: string | null;
  prazo_sugerido?: string | null;
  cache_parceiro?: number | null;
  /** Linha editorial do cliente (id em editorial_lines). Etiqueta do post do
   *  cronograma até publicar; o catálogo mora na estratégia do cliente. */
  editorial_line_id: string | null;
};
export type ExternalPostInput = { title: string; platform: string; format: string; caption?: string | null; hook?: string | null; script?: string | null; notes?: string | null; approval_mode?: "fast" | "flow" | "both"; scheduled_date?: string | null; scheduled_time?: string | null; reference_url?: string | null; drive_folder_url?: string | null; editorial_line_id?: string | null };

// Colunas usadas no board/card, no calendário e no editor do Cria Post. Trocamos o
// select("*") por esta lista pra NÃO rebaixar todas as colunas (e as futuras) a cada
// refetch. É o suficiente pro editor abrir; mídia pesada já vem por query própria sob
// demanda. Mantém board_order (ordenação), scheduled_time e external_client_id (usados
// via cast pelas telas que consomem estas queries).
const POST_BOARD_COLUMNS =
  "id, title, platform, format, caption, hook, approval_status, scheduled_date, scheduled_time, created_at, approval_mode, script, notes, approval_updated_at, reference_url, drive_folder_url, board_order, external_client_id, assignee_id, producao_status, prazo_producao, prazo_status, prazo_sugerido, cache_parceiro, editorial_line_id, publish_status, auto_publish, ig_opcoes, arquivado_motivo, arquivado_em, arquivado_de";

// Invalida TODAS as queries que renderizam um mesmo post externo em telas diferentes.
// O mesmo post aparece no kanban do cliente (cria-posts), na Agenda + painel de
// Aprovacoes (external-posts-all), no badge de pendentes (external-pending), na home
// copiloto (operation-posts) e no calendario do gestor (manager-calendar). Cada mutation
// de post externo (criar/editar/mover/aprovar/excluir/importar/converter) deve chamar
// isto pra que a UICP reflita na hora em todas elas, sem depender de reload.
// clientId: se vier, mira so o kanban daquele cliente (["cria-posts", clientId]); se nao
// vier, invalida todos os kanbans (["cria-posts"]). manager-calendar vai sem id de
// proposito: a chave real usa o user.id do gestor, entao invalidamos o prefixo inteiro.
export function invalidatePostsEverywhere(
  qc: QueryClient,
  agencyOwnerId: string | null | undefined,
  clientId?: string | null,
) {
  qc.invalidateQueries({ queryKey: clientId ? ["cria-posts", clientId] : ["cria-posts"] });
  qc.invalidateQueries({ queryKey: ["external-posts-all", agencyOwnerId] });
  qc.invalidateQueries({ queryKey: ["external-pending", agencyOwnerId] });
  qc.invalidateQueries({ queryKey: ["operation-posts", agencyOwnerId] });
  qc.invalidateQueries({ queryKey: ["manager-calendar"] });
}

/* O "último comentário" do card é o da conversa com o CLIENTE (29/09/2026):
   a conversa com o designer mora na mesma tabela, e o card mostrava "Prazo
   combinado" como se fosse o pedido do cliente. Com a coluna `canal`
   (migration 20260929000001) filtra no banco; sem ela, cai no filtro por papel. */
async function comentariosDoCliente(ids: string[]): Promise<{ post_id: string; content: string; author_role: string }[]> {
  type Linha = { post_id: string; content: string; author_role: string; canal?: string | null };
  const r = await sbFrom("post_approval_comments").select("post_id, content, author_role, created_at, canal")
    .in("post_id", ids).eq("canal", "cliente").order("created_at", { ascending: false });
  if (!r.error) return (r.data as Linha[]) ?? [];
  const r2 = await sbFrom("post_approval_comments").select("post_id, content, author_role, created_at")
    .in("post_id", ids).order("created_at", { ascending: false });
  return ((r2.data as Linha[]) ?? []).filter((c) => c.author_role !== "parceiro");
}

export function useExternalClients() {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();

  const clientsQ = useQuery({
    queryKey: ["external-clients", agencyOwnerId],
    enabled: !!agencyOwnerId,
    queryFn: async () => {
      const { data, error } = await sbFrom("external_clients").select("*").eq("manager_id", agencyOwnerId!).order("created_at", { ascending: false });
      if (error) throw error;
      return (data as ExternalClient[]) ?? [];
    },
  });

  const pendingQ = useQuery({
    queryKey: ["external-pending", agencyOwnerId],
    enabled: !!agencyOwnerId,
    staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await sbFrom("posts").select("external_client_id, approval_status")
        .eq("user_id", agencyOwnerId!).not("external_client_id", "is", null).in("approval_status", ["pendente", "ajuste_solicitado"]);
      if (error) throw error;
      const map: Record<string, number> = {};
      // Quantos desses estão em AJUSTE (esperando a social mídia, não o
      // cliente). O selo do cliente dizia "2 posts aguardando o cliente"
      // quando os 2 eram ajuste pedido (28/12/2026).
      const ajuste: Record<string, number> = {};
      for (const r of (data as { external_client_id: string; approval_status: string }[]) ?? []) {
        map[r.external_client_id] = (map[r.external_client_id] ?? 0) + 1;
        if (r.approval_status === "ajuste_solicitado") ajuste[r.external_client_id] = (ajuste[r.external_client_id] ?? 0) + 1;
      }
      return { map, ajuste };
    },
  });

  const create = useMutation({
    mutationFn: async (input: ExternalClientInput) => {
      const { crm_client_id: linkId, ...rest } = input;
      // Vincula a um cliente central existente ou cria um novo no hub (crm_clients).
      let crmId = linkId ?? null;
      if (!crmId) {
        const { data: crm, error: e0 } = await sbFrom("crm_clients").insert({
          manager_id: agencyOwnerId!, name: rest.name,
          instagram: rest.instagram_handle ?? null, notes: rest.notes ?? null,
        }).select("id").single();
        if (e0) throw e0;
        crmId = (crm as { id: string }).id;
      }
      // DEDUP: se esse cliente já tem vínculo no Cria Post, REUSA (não cria outra
      // linha). Sem isso, "Ativar Cria Post" 2x criava "2 Anna" e o conteúdo antigo
      // sumia (o .find pegava a linha nova).
      if (crmId) {
        const { data: existing } = await sbFrom("external_clients")
          .select("*").eq("manager_id", agencyOwnerId!).eq("crm_client_id", crmId)
          .order("created_at", { ascending: true }).limit(1).maybeSingle();
        if (existing) {
          // Garante que está ativo de novo (caso tenha sido desativado).
          if (!(existing as ExternalClient).active) {
            await sbFrom("external_clients").update({ active: true }).eq("id", (existing as ExternalClient).id);
          }
          return existing as ExternalClient;
        }
      }
      const { data, error } = await sbFrom("external_clients")
        .insert({ manager_id: agencyOwnerId!, ...rest, crm_client_id: crmId }).select().single();
      if (error) throw error; return data as ExternalClient;
    },
    onSuccess: () => {
      toast.success("Cliente criado!");
      qc.invalidateQueries({ queryKey: ["external-clients", agencyOwnerId] });
      qc.invalidateQueries({ queryKey: ["crm-clients", agencyOwnerId] });
    },
    onError: () => toast.error("Erro ao criar cliente."),
  });

  const update = useMutation({
    mutationFn: async ({ id, crm_client_id: linkId, ...input }: ExternalClientInput & { id: string }) => {
      const { error } = await sbFrom("external_clients").update({ ...input, crm_client_id: linkId ?? null }).eq("id", id);
      if (error) throw error;
      // Mantém o cadastro central em sincronia com o básico.
      // COR: crm_clients.color é a FONTE DE VERDADE (a agenda, a lista, o kanban e o
      // cockpit leem de lá). Editar a cor por aqui grava lá também, senão o cliente
      // ficaria com duas cores diferentes ao mesmo tempo. O caminho de volta (mudou na
      // ficha, espelha no external) é um gatilho no banco, que não depende de tela aberta.
      if (linkId) {
        await sbFrom("crm_clients").update({
          name: input.name, instagram: input.instagram_handle ?? null, notes: input.notes ?? null,
          color: input.color ?? null,
        }).eq("id", linkId);
      }
    },
    onSuccess: () => {
      toast.success("Cliente atualizado!");
      qc.invalidateQueries({ queryKey: ["external-clients", agencyOwnerId] });
      qc.invalidateQueries({ queryKey: ["crm-clients", agencyOwnerId] });
    },
    onError: () => toast.error("Erro ao atualizar."),
  });

  const setActive = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await sbFrom("external_clients").update({ active }).eq("id", id); if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["external-clients", agencyOwnerId] }),
  });

  // EXCLUI o cliente do Cria Post (portal/link de aprovação) MANTENDO a ficha
  // no Cria Gestão. A função no banco (excluir_cliente_do_portal, ver migration)
  // apaga numa transação só: posts do portal (com comentários e mídias), links
  // de aprovação e cronogramas; os materiais só perdem o vínculo. Devolve a
  // contagem do que saiu. Não tem lixeira: as queries/RPCs públicas do portal
  // não filtram deleted_at, então soft delete deixaria o portal meio vivo.
  const removeFromPost = useMutation({
    mutationFn: async (id: string) => {
      // types.ts é travado (não regenerar): cast do rpc, mesmo padrão do sbFrom.
      const rpc = supabase.rpc.bind(supabase) as unknown as (
        fn: string, args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: { message: string } | null }>;
      const { data, error } = await rpc("excluir_cliente_do_portal", { _external_client_id: id });
      if (error) throw error;
      return data as { posts: number; links_de_aprovacao: number; cronogramas: number; materiais_desvinculados: number };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["external-clients", agencyOwnerId] });
      qc.invalidateQueries({ queryKey: ["crm-clients", agencyOwnerId] });
      // Tira os posts do portal de TODAS as telas que os mostram (agenda, home...).
      invalidatePostsEverywhere(qc, agencyOwnerId);
    },
    onError: () => toast.error("Não consegui excluir o cliente do Cria Post."),
  });

  // Link de aprovação. Sem período = manda TUDO (comportamento padrão).
  // Com período = gera um link novo que só mostra os posts daquele intervalo.
  // Retorna a URL pra quem quiser abrir o portal em nova aba além de copiar.
  /* `destino`: "aprovar" e o portal completo; "materiais" e a pagina so de
     pedidos de material (mesmo token, rota diferente). "stories" tem link
     PRÓPRIO, de outro escopo: "não misturar o link do Stories com o link de
     publicação" (Walter, 14/12/2026). Por isso toda busca aqui filtra o escopo,
     senão um link reaproveitaria o token do outro. */
  /* Gera ou reaproveita o link SEM copiar (o "Ver prévia" do WhatsApp usa isto). */
  const resolverLink = async (clientId: string, period?: { start: string; end: string } | null, destino: "aprovar" | "materiais" | "stories" = "aprovar"): Promise<string | undefined> => {
    const escopo = destino === "stories" ? "stories" : "posts";
    let token: string | undefined;
    if (period?.start && period?.end) {
      // Mandar a mesma semana duas vezes reaproveita o link ligado daquele
      // período: o cliente fica com um só, e a lista de links não enche (14/12/2026).
      const { data: igual } = await sbFrom("approval_tokens")
        .select("token").eq("external_client_id", clientId).eq("escopo", escopo).eq("active", true).is("expires_at", null)
        .eq("period_start", period.start).eq("period_end", period.end)
        .order("created_at", { ascending: false }).limit(1);
      token = (igual as { token: string }[] | null)?.[0]?.token;
      if (!token) {
        const { data: created, error } = await sbFrom("approval_tokens")
          .insert({ manager_id: agencyOwnerId!, external_client_id: clientId, period_start: period.start, period_end: period.end, escopo })
          .select("token").single();
        if (error || !created) { toast.error("Erro ao gerar o link do período."); return; }
        token = (created as { token: string }).token;
      }
    } else {
      const { data: existing, error: e1 } = await sbFrom("approval_tokens")
        .select("token").eq("external_client_id", clientId).eq("escopo", escopo).eq("active", true)
        .is("period_start", null).order("created_at", { ascending: false }).limit(1);
      if (e1) { toast.error("Erro ao gerar link."); return; }
      token = (existing as { token: string }[] | null)?.[0]?.token;
      if (!token) {
        const { data: created, error: e2 } = await sbFrom("approval_tokens").insert({ manager_id: agencyOwnerId!, external_client_id: clientId, escopo }).select("token").single();
        if (e2 || !created) { toast.error("Erro ao gerar link."); return; }
        token = (created as { token: string }).token;
      }
    }
    return `${PORTAL_ORIGIN}/${destino}/${token}`;
  };

  const copyLink = async (clientId: string, period?: { start: string; end: string } | null, destino: "aprovar" | "materiais" = "aprovar"): Promise<string | undefined> => {
    const url = await resolverLink(clientId, period, destino);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(destino === "materiais" ? "Link de pedidos copiado!" : period ? "Link do período copiado!" : "Link de aprovação copiado!");
    }
    catch { toast.message(url); }
    return url;
  };

  return { clients: clientsQ.data ?? [], isLoading: clientsQ.isLoading, pending: pendingQ.data?.map ?? {}, emAjuste: pendingQ.data?.ajuste ?? {}, create, update, setActive, removeFromPost, copyLink, resolverLink };
}

export function useExternalPosts(clientId: string | null) {
  const { agencyOwnerId, actingAsTeam, activeAccountId } = useActiveAccount();
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ["cria-posts", clientId];

  const postsQ = useQuery({
    queryKey: key,
    enabled: !!agencyOwnerId && !!clientId,
    // Revalida ao focar (cliente aprova por link e o kanban precisa refletir), mas com
    // janela de 30s pra não rebaixar tudo a cada montagem/foco. As mutações já invalidam
    // quando algo muda de verdade. refetchOnMount:true (respeita o staleTime de 30s):
    // abrir a tela busca de novo se o dado tiver >30s, pra o celular (PWA, onde o
    // "focus" quase nao dispara) nao ficar preso num dado velho de outra sessao/aparelho.
    staleTime: 30_000, refetchOnWindowFocus: true, refetchOnMount: true,
    queryFn: async () => {
      // Rascunhos (is_draft) NÃO aparecem no kanban/calendário nem vão pro cliente.
      const { data, error } = await sbFrom("posts").select(POST_BOARD_COLUMNS).eq("external_client_id", clientId!)
        .not("is_draft", "is", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const posts = (data as ExternalPost[]) ?? [];
      const ids = posts.map((p) => p.id);
      const { ultimo: comments, ajuste } = ids.length ? resumoDosComentarios(await comentariosDoCliente(ids)) : { ultimo: {}, ajuste: {} } as ReturnType<typeof resumoDosComentarios>;
      return posts.map((p) => ({ ...p, last_comment: comments[p.id]?.content ?? null, last_comment_role: comments[p.id]?.author_role ?? null, ultimo_ajuste: ajuste[p.id]?.texto ?? null, ajustes: ajuste[p.id]?.n ?? 0 }))
        // Ordem manual do kanban (board_order asc); created_at desc como desempate.
        .sort((a, b) => {
          const ao = (a as { board_order?: number }).board_order ?? 0;
          const bo = (b as { board_order?: number }).board_order ?? 0;
          if (ao !== bo) return ao - bo;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });
    },
  });

  const create = useMutation({
    mutationFn: async (input: ExternalPostInput): Promise<ExternalPost> => {
      const { approval_mode, ...rest } = input;
      const { data, error } = await sbFrom("posts").insert({
        user_id: agencyOwnerId!, external_client_id: clientId, status: "editando",
        approval_status: "em_producao", approval_mode: approval_mode ?? "fast", ...rest,
      }).select().single();
      if (error) throw error;
      return data as unknown as ExternalPost;
    },
    onSuccess: () => { invalidatePostsEverywhere(qc, agencyOwnerId, clientId); },
    onError: () => toast.error("Erro ao criar post."),
  });

  // Rascunho: cria o post JÁ ao abrir o "Novo post", pra liberar o upload de mídia na hora
  // (o storage precisa do post.id). Se o usuário cancelar, o rascunho é apagado.
  const createDraft = useMutation({
    mutationFn: async (input: Partial<ExternalPostInput> & { scheduled_date?: string | null }): Promise<ExternalPost> => {
      // external_client_id fica NULL no rascunho: assim ele não aparece no kanban nem
      // no portal do cliente. O vínculo só acontece quando o post é publicado.
      // COLABORADORA (Kollab, 19/10/2026): a permissão dela no banco só aceita
      // post JÁ ligado a um cliente, então o rascunho sem cliente era recusado e
      // aparecia "Não consegui abrir o post." Pra ela o rascunho nasce com o
      // cliente e "em_producao" (o portal só lista pendente/ajuste/aprovado e o
      // kanban filtra is_draft), então continua invisível até publicar.
      const comCliente = actingAsTeam && !!clientId;
      const { data, error } = await sbFrom("posts").insert({
        user_id: agencyOwnerId!, external_client_id: comCliente ? clientId : null, status: "editando",
        approval_status: comCliente ? "em_producao" : "pendente", approval_mode: "fast", is_draft: true,
        title: "", platform: "instagram", format: "reels",
        scheduled_date: input.scheduled_date ?? null,
      }).select().single();
      if (error) throw error;
      return data as unknown as ExternalPost;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key, refetchType: "none" }),
    onError: () => toast.error("Não consegui abrir o post."),
  });

  const update = useMutation({
    networkMode: "always",
    mutationFn: async ({ id, resend, publish, ...input }: ExternalPostInput & { id: string; resend?: boolean; publish?: boolean }) => {
      const patch: Record<string, unknown> = { ...input };
      if (resend) { patch.approval_status = "pendente"; patch.approval_updated_at = new Date().toISOString(); }
      // publish = sai de rascunho e VINCULA o cliente, mas nasce EM PRODUÇÃO
      // (não vai pro cliente ainda). A social mídia libera pro "Aguardando cliente".
      if (publish) {
        patch.is_draft = false;
        patch.external_client_id = clientId;
        patch.approval_status = "em_producao";
        patch.approval_updated_at = new Date().toISOString();
      }
      // SEM INTERNET (29/11/2026): o post fica guardado no aparelho e sobe
      // quando a rede volta; vale a mais recente pelo updated_at, com aviso.
      const naTela = postNaTela(qc, id);
      const gravou = await gravarOuGuardar(
        { tabela: "posts", linha: id, patch, base: naTela?.updated_at ?? null, rotulo: `o post "${(input as { title?: string }).title ?? naTela?.title ?? ""}"` },
        async () => { const { error } = await sbFrom("posts").update(patch).eq("id", id); if (error) throw error; },
      );
      // false = ficou guardada no aparelho (sem rede). Quem chamou decide o aviso.
      if (!gravou) return false;
      // Reenvio após ajuste: grava um evento no histórico de aprovação pra não perder
      // o "vai e volta" com o cliente (cada pedido de ajuste dele + cada reenvio nosso
      // ficam registrados em post_approval_comments). Best-effort: se falhar, não trava
      // o save do post. author_role "social_media" = nós (o card do cliente é "cliente_externo").
      /* Um aviso por reenvio (25/11/2026): o reenvio da Gabi gravou três
         "Ajustado e reenviado" no mesmo segundo (o save corre mais de uma vez
         no mesmo clique) e a cliente via o recado repetido no histórico. */
      if (resend) await registrarReenvio([id], user?.id);
      return true;
    },
    onSuccess: (gravou, vars) => {
      /* Walter, 02/01/2027: sem rede o aviso dizia "Post atualizado!" e "Post
         criado!" pra uma mudança que só estava guardada no aparelho. */
      if (gravou === false) toast.warning("Sem internet agora", { description: "A mudança ficou guardada neste aparelho e sobe sozinha quando a rede voltar. Não limpe os dados do navegador até lá.", duration: 9000 });
      else toast.success("Post atualizado!");
      invalidatePostsEverywhere(qc, agencyOwnerId, clientId);
      // Atualiza o histórico aberto no editor (a aba de Histórico lê essa chave).
      qc.invalidateQueries({ queryKey: ["approval-comments", vars.id] });
    },
    onError: () => toast.error("Erro ao atualizar."),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await sbFrom("posts").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Post removido."); invalidatePostsEverywhere(qc, agencyOwnerId, clientId); },
    onError: () => toast.error("Erro ao remover o post."),
  });

  // Move o status de aprovação manualmente (gestora arrastando no kanban).
  // ANTES: só invalidava no onSuccess. O card voltava pra coluna de origem e
  // "pulava" pra nova depois do round-trip + refetch. No 4G isso são segundos.
  // AGORA: update otimista, o card fica onde a pessoa soltou, na hora.
  const moveStatus = useMutation({
    networkMode: "always",
    mutationFn: async ({ id, approval_status }: { id: string; approval_status: ExternalPost["approval_status"] }) => {
      const patch = { approval_status, approval_updated_at: new Date().toISOString() };
      const naTela = postNaTela(qc, id);
      // O onMutate roda antes e já trocou o cache: a coluna de origem ficou guardada nele.
      const vinhaDeAjuste = antesDoMover.get(id) === "ajuste_solicitado";
      antesDoMover.delete(id);
      const gravou = await gravarOuGuardar(
        { tabela: "posts", linha: id, patch, base: naTela?.updated_at ?? null, rotulo: `o post "${naTela?.title ?? ""}"` },
        async () => { const { error } = await sbFrom("posts").update(patch).eq("id", id); if (error) throw error; },
      );
      if (gravou && vinhaDeAjuste && approval_status === "pendente") await registrarReenvio([id], user?.id);
    },
    onMutate: async ({ id, approval_status }) => {
      await qc.cancelQueries({ queryKey: key });
      const anterior = qc.getQueryData<ExternalPost[]>(key);
      const origem = anterior?.find((p) => p.id === id)?.approval_status;
      if (origem) antesDoMover.set(id, origem);
      qc.setQueryData<ExternalPost[]>(key, (old) =>
        (old ?? []).map((p) => (p.id === id ? { ...p, approval_status } : p)),
      );
      return { anterior };
    },
    onError: (_e, _v, ctx) => {
      // Deu errado? Devolve o card pra onde estava, em vez de mentir pra pessoa.
      if (ctx?.anterior) qc.setQueryData(key, ctx.anterior);
      toast.error("Erro ao mover o post.");
    },
    onSettled: () => {
      // Mantem o card onde a pessoa soltou (o cache otimista ja bate com o servidor),
      // e propaga pro resto das telas. cria-posts refaz sem "pular" porque o valor
      // otimista e o do banco sao iguais apos o sucesso.
      invalidatePostsEverywhere(qc, agencyOwnerId, clientId);
    },
  });

  /* Manda vários rascunhos pro cliente numa gravação só (Gabriela, 14/12/2026:
     a semana ou o mês inteiro de stories). Um por um, um mês de 40 stories eram
     40 idas ao banco. O filtro de status protege quem o cliente já respondeu;
     "reenviar" abre pra ajuste pedido, quando ela marcou o card na mão. */
  const enviarVarios = useMutation({
    mutationFn: async ({ ids, reenviar }: { ids: string[]; reenviar: boolean }): Promise<number> => {
      // Os que estavam em ajuste ganham o "reenviado" no histórico (28/12/2026).
      const emAjuste = reenviar ? (qc.getQueryData<ExternalPost[]>(key) ?? []).filter((p) => ids.includes(p.id) && p.approval_status === "ajuste_solicitado").map((p) => p.id) : [];
      const { data, error } = await sbFrom("posts")
        .update({ approval_status: "pendente", approval_updated_at: new Date().toISOString() })
        .in("id", ids).or(`approval_status.is.null,approval_status.in.(em_producao${reenviar ? ",ajuste_solicitado" : ""})`).select("id");
      if (error) throw error;
      if (emAjuste.length) await registrarReenvio(emAjuste, user?.id);
      return (data as unknown[] | null)?.length ?? 0;
    },
    onSettled: () => invalidatePostsEverywhere(qc, agencyOwnerId, clientId),
  });

  /* UM ARQUIVO = UM STORY (Walter, 14/12/2026: "se eu conseguir selecionar no dia
     mais de uma, duas ou três fotos, ele já criar separado também"). Nasce em
     produção, com a arte dentro. A imagem sobe antes de o post existir; se a arte
     não entrar, o post sai, pra não sobrar story vazio na grade. */
  const criarStoryComArquivo = async (dia: string, arquivo: File, titulo: string): Promise<string> => {
    const owner = activeAccountId || user?.id;
    if (!owner || !agencyOwnerId || !clientId) throw new Error("Sessão expirada. Entre de novo.");
    const video = ehVideoArquivo(arquivo);
    const img = video ? null : await subirImagem(arquivo, owner);
    const { data, error } = await sbFrom("posts").insert({
      user_id: agencyOwnerId, external_client_id: clientId, status: "editando", approval_status: "em_producao",
      approval_mode: "fast", title: titulo, platform: "instagram", format: "story", scheduled_date: dia,
    }).select("id").single();
    if (error) throw error;
    const id = (data as unknown as { id: string }).id;
    try {
      if (img) await anexarImagemNoPost(id, img); else await uploadVideoFileToBunny(arquivo, id);
    } catch (e) {
      await sbFrom("posts").delete().eq("id", id);
      throw e;
    } finally { invalidatePostsEverywhere(qc, agencyOwnerId, clientId); }
    return id;
  };

  // Muda a DATA do post (arrastar no calendário / escolher no card). Otimista pra ser instantâneo.
  const setDate = useMutation({
    networkMode: "always",
    mutationFn: async ({ id, scheduled_date }: { id: string; scheduled_date: string | null }) => {
      const naTela = postNaTela(qc, id);
      await gravarOuGuardar(
        { tabela: "posts", linha: id, patch: { scheduled_date }, base: naTela?.updated_at ?? null, rotulo: `o post "${naTela?.title ?? ""}"` },
        async () => { const { error } = await sbFrom("posts").update({ scheduled_date }).eq("id", id); if (error) throw error; },
      );
    },
    onMutate: async ({ id, scheduled_date }: { id: string; scheduled_date: string | null }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<ExternalPost[]>(key);
      qc.setQueryData<ExternalPost[]>(key, (old) =>
        Array.isArray(old) ? old.map((p) => (p.id === id ? { ...p, scheduled_date } : p)) : old);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      const c = ctx as { prev?: ExternalPost[] } | undefined;
      if (c?.prev) qc.setQueryData(key, c.prev);
      toast.error("Não consegui mudar a data.");
    },
    onSettled: () => invalidatePostsEverywhere(qc, agencyOwnerId, clientId),
  });

  // Reorder OTIMISTA do kanban do Cria Post (dentro da coluna e entre colunas):
  // move o card na hora (patch + re-sort do cache) e persiste em segundo plano.
  const reorderExternalPosts = async (changes: { id: string; board_order: number; approval_status?: string; approval_updated_at?: string }[]): Promise<boolean> => {
    if (!changes.length) return true;
    const byId = new Map(changes.map((c) => [c.id, c]));
    // Snapshot pra rollback. O client do Supabase NÃO rejeita a promise em erro (devolve
    // { error }), então o .catch nunca rodava: numa falha o card ficava movido na tela
    // mas não persistia, sumindo no próximo refetch sem aviso. Agora checamos cada erro.
    const snapshot = qc.getQueryData<ExternalPost[]>(key);
    qc.setQueryData<ExternalPost[]>(key, (old) => {
      if (!Array.isArray(old)) return old;
      const next = old.map((p) => {
        const c = byId.get(p.id);
        return c ? ({ ...p, board_order: c.board_order, ...(c.approval_status ? { approval_status: c.approval_status } : {}), ...(c.approval_updated_at ? { approval_updated_at: c.approval_updated_at } : {}) } as ExternalPost) : p;
      });
      next.sort((a, b) => {
        const ao = (a as { board_order?: number }).board_order ?? 0;
        const bo = (b as { board_order?: number }).board_order ?? 0;
        if (ao !== bo) return ao - bo;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
      return next;
    });
    const results = await Promise.all(changes.map((c) =>
      sbFrom("posts").update({ board_order: c.board_order, ...(c.approval_status ? { approval_status: c.approval_status } : {}), ...(c.approval_updated_at ? { approval_updated_at: c.approval_updated_at } : {}) } as never).eq("id", c.id),
    ));
    const failed = results.find((r) => (r as { error?: unknown }).error);
    // Arrastar de Ajuste pra Aguardando também é reenvio (28/12/2026).
    if (!failed) {
      const reenviados = changes.filter((c) => c.approval_status === "pendente" && snapshot?.find((p) => p.id === c.id)?.approval_status === "ajuste_solicitado").map((c) => c.id);
      if (reenviados.length) void registrarReenvio(reenviados, user?.id);
    }
    if (failed) {
      // Reverte pro estado de antes e avisa, em vez de deixar o card "voltar" calado.
      if (snapshot) qc.setQueryData(key, snapshot);
      toast.error("Não consegui salvar a ordem. Tente de novo.");
      qc.invalidateQueries({ queryKey: key });
      return false;
    }
    qc.invalidateQueries({ queryKey: ["external-pending", agencyOwnerId] });
    return true;
  };

  return { posts: postsQ.data ?? [], isLoading: postsQ.isLoading, create, createDraft, update, remove, moveStatus, setDate, enviarVarios, criarStoryComArquivo, reorderExternalPosts };
}

// Todos os posts de aprovação por link, de todos os clientes externos, num query só.
// Alimenta o painel de aprovações do Cria Post (visão do fluxo por status).
export type ExternalPostWithClient = ExternalPost & { external_client_id: string };
export function useAllExternalPosts() {
  const { agencyOwnerId } = useActiveAccount();
  return useQuery({
    queryKey: ["external-posts-all", agencyOwnerId],
    enabled: !!agencyOwnerId,
    // O cliente aprova por link; revalida ao focar pra o painel sair do "pendente",
    // mas com janela de 30s pra não rebaixar todos os posts a cada montagem/foco.
    // refetchOnMount:true: abrir a Agenda busca de novo se o dado tiver >30s (o
    // "focus" da PWA mobile e instavel; senao a agenda fica presa num dado velho).
    staleTime: 30_000, refetchOnWindowFocus: true, refetchOnMount: true,
    queryFn: async () => {
      const { data, error } = await sbFrom("posts").select(POST_BOARD_COLUMNS)
        .eq("user_id", agencyOwnerId!)
        .not("external_client_id", "is", null)
        .not("is_draft", "is", true)
        // Arquivado (27/11/2026) não entra na Agenda, nas Aprovações nem no Início.
        .or("approval_status.is.null,approval_status.neq.arquivado")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const posts = (data as ExternalPostWithClient[]) ?? [];
      // Último comentário só pros posts em ajuste (é o que a gestora precisa ver de cara).
      const ids = posts.filter((p) => p.approval_status === "ajuste_solicitado").map((p) => p.id);
      const comments: Record<string, { content: string; author_role: string }> = {};
      if (ids.length) {
        for (const c of await comentariosDoCliente(ids)) if (!comments[c.post_id]) comments[c.post_id] = { content: c.content, author_role: c.author_role };
      }
      return posts.map((p) => ({ ...p, last_comment: comments[p.id]?.content ?? p.last_comment ?? null, last_comment_role: comments[p.id]?.author_role ?? p.last_comment_role ?? null }));
    },
  });
}

// Posts ENXUTOS pro motor de sinais da home (useOperationSignals). Diferente do
// useAllExternalPosts (que alimenta o board/painel e precisa de TODOS os posts com
// as colunas do card), aqui buscamos só o que os sinais leem e só a janela que
// importa pra "precisa de você hoje", pra não crescer com o histórico:
//  - external_client_id: agrupar posts por cliente
//  - approval_status: sinais de aprovação parada / ajuste pendente
//  - approval_updated_at (+ created_at de fallback): idade do sinal
//  - scheduled_date: silêncio (sem post agendado nos próximos 7 dias)
// Janela: pega TODOS os pendentes/em ajuste (independe de data) + qualquer post
// agendado/criado nos últimos 60 dias (o que também cobre os agendados futuros,
// que são >= hoje). Nenhum sinal atual varre "post antigo há muito tempo", então
// a janela não quebra nada. Se surgir um sinal desse tipo, ampliar a janela aqui.
// id, title, format, scheduled_time e auto_publish (Walter, 29/11/2026): o Hoje
// do Início abre o post exato e mostra o horário do que sai hoje.
export type OperationPost = {
  id: string;
  title: string | null;
  format: string | null;
  external_client_id: string;
  approval_status: ExternalPost["approval_status"];
  approval_updated_at: string | null;
  created_at: string;
  scheduled_date: string | null;
  scheduled_time: string | null;
  auto_publish: boolean | null;
};
const OPERATION_POST_COLUMNS =
  "id, title, format, external_client_id, approval_status, approval_updated_at, created_at, scheduled_date, scheduled_time, auto_publish";
export function useOperationPosts() {
  const { agencyOwnerId } = useActiveAccount();
  return useQuery({
    queryKey: ["operation-posts", agencyOwnerId],
    enabled: !!agencyOwnerId,
    // Mesma cadência do painel: cliente aprova por link, revalida ao focar, com janela
    // de 30s pra não rebaixar tudo a cada montagem/foco.
    // refetchOnMount:true (respeita staleTime 30s): abrir a home busca de novo se
    // o dado tiver >30s, pra o celular nao ficar com sinais velhos.
    staleTime: 30_000, refetchOnWindowFocus: true, refetchOnMount: true,
    queryFn: async () => {
      // Corte da janela: hoje menos 60 dias, no fuso BR.
      const cutoffDate = parseDateOnly(hojeBR());
      cutoffDate.setDate(cutoffDate.getDate() - 60);
      const cutoff = toISODateBR(cutoffDate);
      const { data, error } = await sbFrom("posts").select(OPERATION_POST_COLUMNS)
        .eq("user_id", agencyOwnerId!)
        .not("external_client_id", "is", null)
        .not("is_draft", "is", true)
        .or(`approval_status.in.(pendente,ajuste_solicitado),scheduled_date.gte.${cutoff},created_at.gte.${cutoff}`)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return (data as OperationPost[]) ?? [];
    },
  });
}

// Capa (primeira mídia) de VÁRIOS posts numa ÚNICA query, pra mostrar no card da
// agenda estilo Trello sem cair em N+1 (uma query por card seria pesado na grade).
// Recebe os ids dos posts VISÍVEIS e devolve um mapa post_id -> primeira mídia
// (menor position). Quem consome monta a URL exibível com getThumbnailUrl.
export type PostCoverMedia = {
  post_id: string; provider: string | null; external_file_id: string | null;
  file_type: string | null; file_name: string | null;
  view_url: string | null; thumbnail_url: string | null; bunny_video_id: string | null;
};
export function useExternalPostCovers(postIds: string[]) {
  const { agencyOwnerId } = useActiveAccount();
  // Chave estável: ids ordenados (a ordem de entrada varia por dia/render).
  const idsKey = [...postIds].sort();
  return useQuery({
    queryKey: ["external-post-covers", agencyOwnerId, idsKey],
    enabled: !!agencyOwnerId && idsKey.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sbFrom("external_media_refs")
        .select("post_id, provider, external_file_id, file_type, file_name, view_url, thumbnail_url, bunny_video_id, position")
        .in("post_id", idsKey)
        .eq("substituida", false) // capa nunca é a arte de uma versão substituída
        .order("position", { ascending: true, nullsFirst: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      const map = new Map<string, PostCoverMedia>();
      for (const row of (data as (PostCoverMedia & { position: number | null })[]) ?? []) {
        // Como vem ordenado por position asc, a PRIMEIRA linha de cada post é a capa.
        if (!map.has(row.post_id)) map.set(row.post_id, row);
      }
      return map;
    },
  });
}

// Edita campos de um post (de qualquer cliente) direto da Agenda, sem navegar.
export function useUpdateExternalPost() {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => {
      const { error } = await sbFrom("posts").update(patch as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidatePostsEverywhere(qc, agencyOwnerId);
    },
    onError: () => toast.error("Não consegui salvar o post."),
  });
}

// Move a data de um post (de qualquer cliente) usado na Agenda ao arrastar.
// Reprograma no Cria Post e reflete no kanban/calendário do cliente.
export function useMoveExternalPostDate() {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, scheduled_date }: { id: string; scheduled_date: string | null }) => {
      const { error } = await sbFrom("posts").update({ scheduled_date }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidatePostsEverywhere(qc, agencyOwnerId);
    },
  });
}

// Última vez que o cliente abriu o portal de aprovação (last_viewed_at do token ativo).
export function usePortalActivity(clientId: string | null) {
  return useQuery({
    queryKey: ["portal-activity", clientId],
    enabled: !!clientId,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await sbFrom("approval_tokens")
        .select("last_viewed_at")
        .eq("external_client_id", clientId!)
        // Só o link de posts: um de stories recém-gerado e ainda fechado
        // apagava o "visto" daqui.
        .eq("escopo", "posts")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      const row = (data as { last_viewed_at: string | null }[] | null)?.[0];
      return row?.last_viewed_at ?? null;
    },
  });
}
