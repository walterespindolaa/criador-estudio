import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";

// Leitura gestor→cliente CRIA via RPCs SECURITY DEFINER (vínculo validado em
// account_members, mesmo padrão da manager_client_posts). types.ts é travado,
// cast padrão do projeto (ver src/lib/tours/progress.ts / useKanbanImport).
const sbRpc = supabase.rpc.bind(supabase) as unknown as (
  fn: string, args?: Record<string, unknown>
) => Promise<{ data: unknown; error: { message: string } | null }>;

// ===================== Foto/perfil dos clientes que usam o CRIA =====================
export type CriaClientProfile = {
  cria_owner_id: string;
  name: string | null;
  avatar_url: string | null;
  niche: string | null;
};

// Mapa cria_owner_id → profile (avatar sempre atual, sem depender do sync manual
// que gravava o logo no crm_clients só quando alguém abria a ficha do CRM).
export function useCriaClientProfiles() {
  const { agencyOwnerId } = useActiveAccount();
  return useQuery<Record<string, CriaClientProfile>>({
    queryKey: ["cria-client-profiles", agencyOwnerId],
    enabled: !!agencyOwnerId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sbRpc("manager_clients_cria_profiles");
      if (error) throw new Error(error.message);
      const map: Record<string, CriaClientProfile> = {};
      ((data as CriaClientProfile[] | null) ?? []).forEach((p) => { map[p.cria_owner_id] = p; });
      return map;
    },
  });
}

// ===================== Instagram do cliente (dados já sincronizados) =====================
export type CriaClientIgDaily = {
  date: string;
  followers: number | null;
  reach: number | null;
  profile_views: number | null;
  total_interactions: number | null;
};
export type CriaClientIgMedia = {
  id: string;
  media_type: string | null;
  caption: string | null;
  permalink: string | null;
  thumbnail_url: string | null;
  posted_at: string | null;
  metrics: Record<string, number> | null;
  post_id?: string | null;   // vínculo com o post do Cria Post (se houver)
};
export type CriaClientIgAudience = {
  metric: "followers" | "engaged";
  dimension: "age" | "gender" | "city" | "country";
  breakdown_value: string;
  value: number;
};
export type CriaClientIgStory = {
  external_story_id: string;
  media_type: string | null;
  permalink: string | null;
  thumbnail_url: string | null;
  media_url: string | null;
  posted_at: string | null;
  metrics: Record<string, number> | null;  // reach, replies, total_interactions, navigation
};
export type CriaClientInstagram = {
  connected: boolean;
  username?: string | null;
  profile_picture_url?: string | null;
  last_sync?: string | null;
  daily?: CriaClientIgDaily[];
  media?: CriaClientIgMedia[];
  audience?: CriaClientIgAudience[];   // demografia de audiência
  stories?: CriaClientIgStory[];       // snapshot de stories
  // Dono dos dados do Instagram (pra sugestões de ligar post ↔ publicação).
  conta?: string | null;
  crm?: string | null;
};

export function useCriaClientInstagram(criaOwnerId: string | null | undefined) {
  return useQuery<CriaClientInstagram>({
    queryKey: ["cria-client-instagram", criaOwnerId],
    enabled: !!criaOwnerId,
    queryFn: async () => {
      const { data, error } = await sbRpc("manager_client_instagram", { client_owner_id: criaOwnerId! });
      if (error) throw new Error(error.message);
      return (data as CriaClientInstagram | null) ?? { connected: false };
    },
  });
}

// ===================== Instagram GERENCIADO (cliente sem conta Cria) =====================
// A social mídia conectou o Instagram do cliente na conta DELA (social_connections
// com crm_client_id). Os dados vivem nas mesmas tabelas do pipeline, separados
// pelo crm_client_id, e a leitura é direta por RLS (user_id = ela). Devolve o
// MESMO shape do RPC do cliente-com-Cria pra reaproveitar o painel inteiro.
type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;

export function useManagedClientInstagram(crmClientId: string | null | undefined) {
  const { agencyOwnerId } = useActiveAccount();
  return useQuery<CriaClientInstagram>({
    queryKey: ["managed-client-instagram", agencyOwnerId, crmClientId],
    enabled: !!crmClientId && !!agencyOwnerId,
    queryFn: async () => {
      /* Mesma fonte do relatório (ciclo 5 dos dados, 28/09/2026). Antes lia
         direto as tabelas filtrando por user_id = dono da agência: quando quem
         conectou o Instagram do cliente foi um MEMBRO da equipe, os dados
         ficavam no nome dele e a aba mostrava "não conectado". A função acha
         a conexão pelo cliente, seja quem for que clicou. 90 dias de histórico
         e até 500 posts (antes 48). */
      const agora = Date.now();
      const { data, error } = await (supabase.rpc as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>)(
        "ig_relatorio_cliente",
        { _crm_client_id: crmClientId, _since: new Date(agora - 90 * 86400000).toISOString(), _until: new Date(agora + 86400000).toISOString() },
      );
      if (error) throw error;
      const d = (data ?? {}) as Record<string, unknown>;
      if (!d.connected) return { connected: false };
      return {
        connected: true,
        username: (d.username as string | null) ?? null,
        profile_picture_url: (d.profile_picture_url as string | null) ?? null,
        last_sync: (d.last_sync as string | null) ?? null,
        conta: (d.conta as string | null) ?? null,
        crm: (d.crm as string | null) ?? null,
        daily: (d.daily ?? []) as unknown as CriaClientIgDaily[],
        media: (d.media ?? []) as unknown as CriaClientIgMedia[],
        audience: (d.audience ?? []) as unknown as CriaClientIgAudience[],
        stories: (d.stories ?? []) as unknown as CriaClientIgStory[],
      };
    },
  });
}

// Vínculo mídia↔post do Cria no modo GERENCIADO: as linhas de social_insights
// são da própria social mídia, então é um update direto (RLS user_id = ela).
export function useLinkManagedMedia(crmClientId: string | null | undefined) {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ mediaId, postId }: { mediaId: string; postId: string | null }) => {
      const { error } = await sbFrom("social_insights").update({ post_id: postId } as never).eq("id", mediaId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["managed-client-instagram", agencyOwnerId, crmClientId] });
      qc.invalidateQueries({ queryKey: ["cria-posts"] });
    },
  });
}

// Dispara o sync do Instagram DESTE cliente e recarrega o painel dele.
// Walter, 07/12/2026: antes a edge rodava todas as conexões da social mídia em
// fila e estourava o tempo antes de chegar no cliente da tela. Agora manda o
// crm_client_id e a edge sincroniza só ele.
export function useSyncManagedInstagram(crmClientId: string | null | undefined) {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("instagram-sync", crmClientId ? { body: { crm_client_id: crmClientId } } : undefined);
      if (error) throw error;
      return data as { reconnect?: boolean } | null;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["managed-client-instagram", agencyOwnerId, crmClientId] });
      qc.invalidateQueries({ queryKey: ["social-connection-client", crmClientId] });
      if (data?.reconnect) return;
    },
  });
}

// Social mídia desconecta o Instagram do cliente que foi conectado pela agência
// (link de convite). Vai por RPC porque a conexão fica em nome de quem clicou
// (dono ou membro da equipe) e a RLS só deixa cada um apagar a própria linha.
// Os números já puxados ficam salvos e voltam quando o cliente conectar de novo.
export function useDesconectarInstagramCliente(crmClientId: string | null | undefined) {
  const { agencyOwnerId } = useActiveAccount();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!crmClientId) throw new Error("Cliente não encontrado.");
      const { error } = await (supabase.rpc as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>)(
        "ig_desconectar_cliente",
        { _crm_client_id: crmClientId },
      );
      if (error) throw new Error(error.message ?? "Não foi possível desconectar.");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["managed-client-instagram", agencyOwnerId, crmClientId] });
      qc.invalidateQueries({ queryKey: ["social-connection-client", crmClientId] });
      qc.invalidateQueries({ queryKey: ["ig-conexao-post"] });
    },
  });
}

// Gestor vincula (ou desvincula, postId null) uma mídia do IG do cliente a um
// post que ele fez no Cria Post. O resultado real volta pro post no banco.
export function useLinkClientMedia(criaOwnerId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ mediaId, postId }: { mediaId: string; postId: string | null }) => {
      const { error } = await sbRpc("manager_link_client_media", {
        client_owner_id: criaOwnerId, media_id: mediaId, link_post_id: postId,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cria-client-instagram", criaOwnerId] });
      qc.invalidateQueries({ queryKey: ["cria-posts"] });
      qc.invalidateQueries({ queryKey: ["client-cria-kanban-posts", criaOwnerId] });
    },
  });
}

// Posts do KANBAN do cliente que usa o Cria (16/11/2026). O "Vincular ao post
// do Cria" só listava os posts do Cria Post (aprovação por link). Cliente que
// é criador e produz no próprio kanban ficava com a lista vazia ("não consigo
// vincular o post ao Cria, porque tô no kanban de criador"). O gestor lê por
// RLS, igual à Agenda.
export type ClientKanbanPost = { id: string; title: string; format: string; hook: string | null; scheduled_date: string | null };
export function useClientKanbanPosts(criaOwnerId: string | null | undefined) {
  return useQuery<ClientKanbanPost[]>({
    queryKey: ["client-cria-kanban-posts", criaOwnerId],
    enabled: !!criaOwnerId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("posts")
        .select("id, title, format, hook, scheduled_date")
        .eq("user_id", criaOwnerId as string)
        .is("external_client_id", null)
        .is("deleted_at", null)
        .order("scheduled_date", { ascending: false, nullsFirst: false })
        .limit(300);
      if (error) throw new Error(error.message);
      return ((data as unknown as Array<Partial<ClientKanbanPost>> | null) ?? []).map((p) => ({
        id: String(p.id), title: p.title ?? "", format: p.format ?? "", hook: p.hook ?? null, scheduled_date: p.scheduled_date ?? null,
      }));
    },
  });
}

// ===================== Posts do Cria do cliente pra AGENDA da social mídia =====================
// Os posts REAIS que o cliente tem no Cria DELE (tabela `posts`, user_id = conta do
// cliente), já "prontos" em diante e COM data agendada. O gestor lê direto por RLS
// (is_account_member: ele é membro ativo da conta do cliente), numa query só pra
// todos os clientes vinculados de uma vez, pra não pesar. NÃO é post de aprovação por
// link (esses vivem em `posts.external_client_id`); é o kanban pessoal do criador.

// Estados do kanban do cliente (Criando.tsx) que valem pra Agenda quando o post
// TEM data marcada. Antes so aceitava editando/agendado/publicado ("prontos em
// diante"), mas o criador pode marcar uma data com o post ainda em coluna
// anterior (ideia/planejamento/produzindo). O calendario do PROPRIO cliente
// mostra QUALQUER post com scheduled_date (ver UpcomingPosts / Dashboard), entao
// a Agenda do gestor sumia com posts que o cliente ja agendou pra um dia so
// porque nao estavam em "Pronto". Agora todo post COM data aparece pro gestor,
// igual o cliente ve. O filtro que importa e ter scheduled_date, nao a coluna.
export const CLIENT_CRIA_READY_STATUSES = ["ideia", "roteiro", "gravando", "editando", "agendado", "publicado"] as const;

export type ClientCriaAgendaPost = {
  id: string;
  user_id: string;
  title: string | null;
  status: string | null;
  platform: string | null;
  format: string | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  // A social mídia precisa da LEGENDA e do LINK DO MATERIAL sem sair da Agenda:
  // é o que ela copia pra publicar. Sem isso o card virava só um lembrete.
  caption: string | null;
  drive_folder_url: string | null;
  reference_url: string | null;
  crm_client_id: string | null;   // resolvido no map (pra abrir o kanban do cliente)
  client_name: string | null;
  client_color: string | null;
};

export type ClientCriaLink = { criaOwnerId: string; crmClientId: string; name: string; color: string | null };

export function useClientCriaAgendaPosts(links: ClientCriaLink[], from: string, to: string) {
  // Deduplica por conta Cria (o mesmo owner pode aparecer em teoria) e ordena a chave.
  const byOwner = new Map(links.map((l) => [l.criaOwnerId, l]));
  const owners = Array.from(byOwner.keys()).sort();
  return useQuery<ClientCriaAgendaPost[]>({
    queryKey: ["client-cria-agenda-posts", owners, from, to],
    enabled: owners.length > 0 && !!from && !!to,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("posts")
        .select("id, user_id, title, status, platform, format, scheduled_date, scheduled_time, caption, drive_folder_url, reference_url")
        .in("user_id", owners)
        .not("scheduled_date", "is", null)
        .gte("scheduled_date", from)
        .lte("scheduled_date", to)
        .in("status", CLIENT_CRIA_READY_STATUSES as unknown as string[])
        .is("deleted_at", null)
        .is("external_client_id", null);   // só o kanban pessoal do criador, não os de aprovação
      if (error) throw new Error(error.message);
      type RawPost = Omit<ClientCriaAgendaPost, "crm_client_id" | "client_name" | "client_color">;
      return (((data as unknown as RawPost[] | null) ?? [])).map((p) => {
        const link = byOwner.get(p.user_id);
        return {
          ...p,
          crm_client_id: link?.crmClientId ?? null,
          client_name: link?.name ?? null,
          client_color: link?.color ?? null,
        };
      });
    },
  });
}

// Marca/desmarca como PUBLICADO um post do Cria DO CLIENTE, direto da Agenda.
// Vai por RPC (manager_publish_client_post) porque o post pertence à conta do
// cliente e a escrita do gestor precisa da validação de vínculo no servidor.
export function useManagerPublishClientPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ postId, publicado }: { postId: string; publicado: boolean }) => {
      const { error } = await sbRpc("manager_publish_client_post", { _post_id: postId, _publicado: publicado });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["client-cria-agenda-posts"] });
    },
  });
}

// Remarca DATA e HORA de um post do Cria DO CLIENTE, direto da Agenda.
// O card não é arrastável (fica fora do índice do dnd), então sem isto a social
// mídia não tinha como remexer a data de um post do cliente sem entrar no Cria
// dele. Vai por RPC porque o post pertence à conta do cliente.
export function useManagerRescheduleClientPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ postId, data, hora }: { postId: string; data: string; hora: string | null }) => {
      const { error } = await sbRpc("manager_reschedule_client_post", { _post_id: postId, _data: data, _hora: hora });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["client-cria-agenda-posts"] });
    },
  });
}

// ===================== Brandbook do cliente (modo leitura) =====================
export type CriaClientBrandItem = { type: string; name: string; value: string | null };
export type CriaClientPersona = {
  name: string | null;
  age_range: string | null;
  gender: string | null;
  location: string | null;
  pain_points: string[] | null;
  desires: string[] | null;
  interests: string[] | null;
  how_you_help: string | null;
};
export type CriaClientMoodboardEntry = { section: string; question_key: string; answer: string | null };
/* O pilar deixou de ser texto solto (circuito 13, 16/09/2026): agora vem com a
   descrição que o criador escreveu e a cor dele. O tipo aceita `string` também
   porque, antes da migration rodar, a RPC antiga ainda devolve nomes crus e a
   ficha não pode quebrar por isso. */
export type CriaClientPillar = { name: string; descricao?: string | null; color?: string | null };
export type CriaClientBrandbook = {
  profile: { name: string | null; niche: string | null; avatar_url: string | null } | null;
  pillars: (CriaClientPillar | string)[];
  brand_items: CriaClientBrandItem[];
  personas: CriaClientPersona[];
  moodboard: CriaClientMoodboardEntry[];
};

export function useCriaClientBrandbook(criaOwnerId: string | null | undefined) {
  return useQuery<CriaClientBrandbook>({
    queryKey: ["cria-client-brandbook", criaOwnerId],
    enabled: !!criaOwnerId,
    queryFn: async () => {
      const { data, error } = await sbRpc("manager_client_brandbook", { client_owner_id: criaOwnerId! });
      if (error) throw new Error(error.message);
      const d = (data as Partial<CriaClientBrandbook> | null) ?? {};
      return {
        profile: d.profile ?? null,
        pillars: d.pillars ?? [],
        brand_items: d.brand_items ?? [],
        personas: d.personas ?? [],
        moodboard: d.moodboard ?? [],
      };
    },
  });
}
