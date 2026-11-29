import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { DragDropContext, type DropResult } from "@hello-pangea/dnd";
import { useQuery } from "@tanstack/react-query";
import { Grid3X3, ChevronUp } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { usePosts, type Post } from "@/hooks/usePosts";
import { useProfile, type Profile } from "@/hooks/useProfile";
import { useActiveAccount } from "@/contexts/AccountContext";
import { usePillars } from "@/hooks/usePillars";
import { useSocialConnection, useDailyMetrics, useMediaInsights } from "@/hooks/useSocialInsights";

// Subset do profile renderizado no header do feed; vem direto da conta ATIVA.
type FeedProfile = Pick<Profile, "name" | "avatar_url" | "niche" | "instagram_handle" | "bio">;
import { FeedProfileHeader, type AbaFeed } from "@/components/feed/FeedProfileHeader";
import { FeedEditProfileDialog } from "@/components/feed/FeedEditProfileDialog";
import { FeedAddSheet } from "@/components/feed/FeedAddSheet";
import { FeedGrid, GRID_DROPPABLE_ID } from "@/components/feed/FeedGrid";
import { FeedSidebar, SIDEBAR_DROPPABLE_ID, type FiltroMidia } from "@/components/feed/FeedSidebar";
import { cn } from "@/lib/utils";

const FEED_STATUSES = ["editando", "agendado", "publicado"] as const;
type FeedStatus = (typeof FEED_STATUSES)[number];

function isFeedStatus(status: string | null | undefined): status is FeedStatus {
  return !!status && (FEED_STATUSES as readonly string[]).includes(status);
}

function sortPublishedDesc(a: Post, b: Post): number {
  const aDate = a.published_at ?? a.created_at ?? "";
  const bDate = b.published_at ?? b.created_at ?? "";
  return bDate.localeCompare(aDate);
}

const Feed = () => {
  const { user } = useAuth();
  const { activeAccountId } = useActiveAccount();
  const { posts, isLoading: postsLoading } = usePosts();
  const { profile: selfProfile } = useProfile();
  const { pillars } = usePillars();

  // Feed mostra a conta ATIVA, não a sessão. Quando manager gerencia outro,
  // o perfil exibido (avatar/nome/handle) vem da conta gerenciada.
  const ownerId = activeAccountId || user?.id || "";
  const isOwnAccount = !!user?.id && ownerId === user.id;
  const { data: managedProfile } = useQuery<FeedProfile | null>({
    queryKey: ["feed-profile", ownerId],
    enabled: !!ownerId && !isOwnAccount,
    queryFn: async () => {
      // Caminho seguro: RPC SECURITY DEFINER devolve SO colunas nao sensiveis
      // (sem stripe/pix/subscription). Funciona pro dono e pro membro ativo.
      // Nao esta tipada em types.ts, entao usamos o cast padrao.
      const { data, error } = await (supabase.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: unknown }>)("get_managed_profile", { _owner: ownerId });
      if (error) throw error;
      const row = Array.isArray(data) ? (data[0] ?? null) : null;
      return row as FeedProfile | null;
    },
  });
  const profile = isOwnAccount ? selfProfile : (managedProfile as typeof selfProfile);

  const feedPosts = useMemo(() => posts.filter((p) => isFeedStatus(p.status)), [posts]);

  /* FEED REAL (Walter, 04/09): com o Instagram conectado, a tela deixa de ser
     maquete e vira espelho: foto, @, seguidores e os posts JA publicados vem
     do sync. Os posts planejados entram POR CIMA desse pano de fundo, entao a
     pessoa ve exatamente como o feed vai ficar quando eles sairem. */
  const { data: igConn, isLoading: igConnLoading } = useSocialConnection();
  const { data: dailyMetrics = [] } = useDailyMetrics(30);
  const { data: igMedia = [] } = useMediaInsights();
  const igConnected = !!igConn;
  const igFollowers = useMemo(() => {
    for (let i = dailyMetrics.length - 1; i >= 0; i--) {
      const f = dailyMetrics[i]?.followers;
      if (typeof f === "number") return f;
    }
    return null;
  }, [dailyMetrics]);

  const [gridPosts, setGridPosts] = useState<Post[]>([]);
  const [availablePosts, setAvailablePosts] = useState<Post[]>([]);
  const [filtroLista, setFiltroLista] = useState<FiltroMidia>("todos");
  const [aba, setAba] = useState<AbaFeed>("grade");
  // Esconder sem mídia: mostra só o que vai aparecer de fato no perfil.
  const [esconderSemMidia, setEsconderSemMidia] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    if (postsLoading) return;
    // Espera saber se o IG esta conectado: o padrao de montagem muda (abaixo).
    if (igConnLoading) return;
    if (feedPosts.length === 0) {
      initializedRef.current = true;
      return;
    }

    let savedOrder: string[] = [];
    try {
      const raw = localStorage.getItem("feed_grid_order");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) savedOrder = parsed.filter((v): v is string => typeof v === "string");
      }
    } catch {
      savedOrder = [];
    }

    const postsById = new Map(feedPosts.map((p) => [p.id, p]));

    if (savedOrder.length > 0) {
      const grid: Post[] = [];
      const usedIds = new Set<string>();
      for (const id of savedOrder) {
        const post = postsById.get(id);
        if (post && !usedIds.has(id)) {
          grid.push(post);
          usedIds.add(id);
        }
      }
      const available = feedPosts.filter((p) => !usedIds.has(p.id));
      setGridPosts(grid);
      setAvailablePosts(available);
    } else if (igConnected) {
      // Com IG conectado, quem faz o papel de "ja publicado" sao as midias REAIS
      // do sync. Os posts planejados (editando/agendado) entram no topo do grid;
      // os "publicado" do CRIA ficam na lateral pra nao duplicar com o IG.
      const planejados = feedPosts.filter((p) => p.status !== "publicado");
      const publicados = feedPosts.filter((p) => p.status === "publicado").sort(sortPublishedDesc);
      setGridPosts(planejados);
      setAvailablePosts(publicados);
    } else {
      const published = feedPosts.filter((p) => p.status === "publicado").sort(sortPublishedDesc);
      const others = feedPosts.filter((p) => p.status !== "publicado");
      setGridPosts(published);
      setAvailablePosts(others);
    }
    initializedRef.current = true;
  }, [postsLoading, feedPosts, igConnLoading, igConnected]);

  useEffect(() => {
    if (!initializedRef.current) return;
    try {
      localStorage.setItem("feed_grid_order", JSON.stringify(gridPosts.map((p) => p.id)));
    } catch {
      /* localStorage unavailable, ignore */
    }
  }, [gridPosts]);

  useEffect(() => {
    if (!initializedRef.current) return;
    const gridIds = new Set(gridPosts.map((p) => p.id));
    const known = new Set([...gridIds, ...availablePosts.map((p) => p.id)]);
    const incoming = feedPosts.filter((p) => !known.has(p.id));
    const stillValidIds = new Set(feedPosts.map((p) => p.id));

    if (incoming.length === 0) {
      const filteredGrid = gridPosts.filter((p) => stillValidIds.has(p.id));
      const filteredAvail = availablePosts.filter((p) => stillValidIds.has(p.id) && !gridIds.has(p.id));
      if (filteredGrid.length !== gridPosts.length) setGridPosts(filteredGrid);
      if (filteredAvail.length !== availablePosts.length) setAvailablePosts(filteredAvail);
      return;
    }
    setAvailablePosts((prev) => {
      const merged = [...incoming, ...prev.filter((p) => stillValidIds.has(p.id) && !gridIds.has(p.id))];
      const seen = new Set<string>();
      return merged.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
    });
    setGridPosts((prev) => prev.filter((p) => stillValidIds.has(p.id)));
  }, [feedPosts, gridPosts, availablePosts]);

  // Midias reais do IG pro grid: mais recente primeiro (a query ja ordena).
  // Se a midia esta vinculada a um post do CRIA que TAMBEM esta no grid, sai
  // daqui: senao o mesmo conteudo aparecia duas vezes.
  const igGridPosts = useMemo(() => {
    if (!igConnected) return [];
    const noGrid = new Set(gridPosts.map((p) => p.id));
    return igMedia
      .filter((m) => !(m.post_id && noGrid.has(m.post_id)))
      .map((m) => ({
        id: m.id,
        thumb: m.thumbnail_url,
        permalink: m.permalink,
        mediaType: m.media_type,
      }));
  }, [igConnected, igMedia, gridPosts]);

  const relevantPostIds = useMemo(() => feedPosts.map((p) => p.id), [feedPosts]);

  const { data: thumbnails = {} } = useQuery<Record<string, string | null>>({
    queryKey: ["feed-thumbnails", ownerId, relevantPostIds.sort().join(",")],
    enabled: !!ownerId && relevantPostIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("external_media_refs")
        .select("post_id, thumbnail_url, created_at, position")
        .eq("user_id", ownerId)
        .in("post_id", relevantPostIds)
        .eq("substituida", false) // capa nunca é a arte de uma versão substituída
        // Capa = PRIMEIRA da tira (position), não a mais antiga (27/09/2026: a
        // Gabriela reordenou o carrossel e o feed seguia mostrando o 2º slide).
        .order("position", { ascending: true, nullsFirst: true })
        .order("created_at");
      if (error) throw error;
      const map: Record<string, string | null> = {};
      for (const row of data ?? []) {
        if (!row.post_id) continue;
        if (map[row.post_id]) continue;
        map[row.post_id] = row.thumbnail_url ?? null;
      }
      return map;
    },
  });

  // Prévia: primeira mídia do post; sem mídia, a capa do Reels (cover_url).
  const thumbs = useMemo(() => {
    const m: Record<string, string | null> = { ...thumbnails };
    for (const p of feedPosts) if (!m[p.id] && p.cover_url) m[p.id] = p.cover_url;
    return m;
  }, [thumbnails, feedPosts]);

  const ehReels = (formato: string | null | undefined) => formato === "reels" || formato === "video";
  const gradeVisivel = useMemo(() => {
    let lista = gridPosts;
    if (aba === "reels") lista = lista.filter((p) => ehReels(p.format));
    if (esconderSemMidia) lista = lista.filter((p) => !!thumbs[p.id]);
    return lista;
  }, [gridPosts, aba, esconderSemMidia, thumbs]);
  const igVisivel = useMemo(
    () => (aba === "reels" ? igGridPosts.filter((m) => m.mediaType === "VIDEO" || m.mediaType === "REELS") : igGridPosts),
    [aba, igGridPosts],
  );
  // Com filtro ligado o índice da tela não é o da lista inteira: arrastar desliga.
  const podeArrastar = aba === "grade" && !esconderSemMidia;

  const handleDragEnd = (result: DropResult) => {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    const postId = draggableId.replace(/^(grid|sidebar)-/, "");

    if (source.droppableId === GRID_DROPPABLE_ID && destination.droppableId === GRID_DROPPABLE_ID) {
      setGridPosts((prev) => {
        const next = [...prev];
        const [moved] = next.splice(source.index, 1);
        next.splice(destination.index, 0, moved);
        return next;
      });
      return;
    }

    if (source.droppableId === SIDEBAR_DROPPABLE_ID && destination.droppableId === SIDEBAR_DROPPABLE_ID) {
      setAvailablePosts((prev) => {
        const next = [...prev];
        const [moved] = next.splice(source.index, 1);
        next.splice(destination.index, 0, moved);
        return next;
      });
      return;
    }

    if (source.droppableId === SIDEBAR_DROPPABLE_ID && destination.droppableId === GRID_DROPPABLE_ID) {
      const post = availablePosts.find((p) => p.id === postId);
      if (!post) return;
      setAvailablePosts((prev) => prev.filter((p) => p.id !== postId));
      setGridPosts((prev) => {
        if (prev.some((p) => p.id === post.id)) return prev;
        const next = [...prev];
        next.splice(destination.index, 0, post);
        return next;
      });
      return;
    }

    if (source.droppableId === GRID_DROPPABLE_ID && destination.droppableId === SIDEBAR_DROPPABLE_ID) {
      const post = gridPosts.find((p) => p.id === postId);
      if (!post) return;
      setGridPosts((prev) => prev.filter((p) => p.id !== postId));
      setAvailablePosts((prev) => {
        if (prev.some((p) => p.id === post.id)) return prev;
        const next = [...prev];
        next.splice(destination.index, 0, post);
        return next;
      });
    }
  };

  const removeFromGrid = (postId: string) => {
    const post = gridPosts.find((p) => p.id === postId);
    if (!post) return;
    setGridPosts((prev) => prev.filter((p) => p.id !== postId));
    setAvailablePosts((prev) => {
      if (prev.some((p) => p.id === post.id)) return prev;
      return [post, ...prev];
    });
  };

  // Mobile: adicionar em lote pelo bottom sheet (a ordem da seleção vira a
  // ordem no feed). O drawer lateral de lista morreu no celular no dedo,
  // escolher post é visual, não textual.
  const addManyToGrid = (postIds: string[]) => {
    const toAdd = postIds
      .map((id) => availablePosts.find((p) => p.id === id))
      .filter((p): p is Post => !!p);
    if (!toAdd.length) return;
    const addIds = new Set(toAdd.map((p) => p.id));
    setAvailablePosts((prev) => prev.filter((p) => !addIds.has(p.id)));
    setGridPosts((prev) => {
      const have = new Set(prev.map((p) => p.id));
      return [...prev, ...toAdd.filter((p) => !have.has(p.id))];
    });
  };

  const sidebarPanel = (
    <FeedSidebar
      posts={availablePosts}
      thumbnails={thumbs}
      filtro={filtroLista}
      onFiltro={setFiltroLista}
      searchFilter={searchFilter}
      onSearchFilterChange={setSearchFilter}
      onAdd={(id) => addManyToGrid([id])}
    />
  );

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="pb-44 md:pb-0">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <div className="flex items-center justify-between mb-4 gap-3 md:hidden">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-sm shrink-0">
                <Grid3X3 className="h-5 w-5 text-white" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-display font-extrabold text-foreground tracking-tight">Meu Feed</h1>
              </div>
            </div>
            <FeedAddSheet
              open={mobileSidebarOpen}
              onOpenChange={setMobileSidebarOpen}
              posts={availablePosts}
              thumbnails={thumbs}
              onAddMany={addManyToGrid}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-4 md:gap-6">
            <aside data-tour="feed-sidebar" className="hidden md:flex flex-col h-[calc(100vh-180px)] sticky top-4 bg-card rounded-2xl border-2 border-foreground shadow-[4px_4px_0_hsl(var(--foreground))] overflow-hidden">
              <div className="px-3 pt-3">
                <p className="font-display font-extrabold text-[1rem] text-foreground leading-tight">Pra montar o feed</p>
                <p className="text-[0.71875rem] font-body text-muted-foreground">Arraste pra grade ou toque no +.</p>
              </div>
              {sidebarPanel}
            </aside>

            <section data-tour="feed-grid" className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center gap-2 max-w-[470px] mx-auto">
                <button type="button" aria-pressed={esconderSemMidia} onClick={() => setEsconderSemMidia((v) => !v)}
                  className={cn("rounded-full border-2 border-foreground px-3 py-1 text-[0.75rem] font-body font-bold transition-colors",
                    esconderSemMidia ? "bg-foreground text-background" : "bg-card text-foreground")}>
                  {esconderSemMidia ? "Mostrar sem mídia" : "Esconder sem mídia"}
                </button>
                <span className="text-[0.75rem] font-body text-muted-foreground">
                  {podeArrastar ? "Arraste pra reordenar. O selo com data ainda vai sair." : "Com filtro ligado a ordem não muda."}
                </span>
              </div>
              <div className="max-w-[470px] mx-auto overflow-hidden bg-card dark:bg-black rounded-[22px] border-2 border-foreground shadow-[5px_5px_0_hsl(var(--foreground))] pb-0.5">
              <FeedProfileHeader
                profile={profile}
                postCount={gridPosts.length + igGridPosts.length}
                ig={igConnected ? {
                  username: igConn?.username ?? null,
                  avatarUrl: igConn?.profile_picture_url ?? null,
                  // Contador da conexao (sync) tem prioridade; serie diaria e o reserva.
                  followers: igConn?.followers_count ?? igFollowers,
                  following: igConn?.follows_count ?? null,
                } : null}
                onEdit={isOwnAccount ? () => setEditProfileOpen(true) : undefined}
                aba={aba}
                onAba={setAba}
              />
              {aba === "marcados" ? (
                <div className="py-14 px-6 text-center text-muted-foreground dark:text-[#A8A8A8]">
                  <p className="text-[0.9375rem] font-semibold text-[#000] dark:text-[#F5F5F5]">Fotos e vídeos com você</p>
                  <p className="text-[0.8125rem] mt-1">As marcações vêm do Instagram e não entram na montagem do feed.</p>
                </div>
              ) : (
                <FeedGrid
                  posts={gradeVisivel}
                  pillars={pillars}
                  thumbnails={thumbs}
                  igPosts={igVisivel}
                  onRemove={removeFromGrid}
                  reels={aba === "reels"}
                  podeArrastar={podeArrastar}
                />
              )}
              </div>
              {feedPosts.length === 0 && !postsLoading && (
                <div className="mt-6 text-center py-10 px-4 rounded-2xl border border-dashed border-border bg-card">
                  <p className="text-sm font-body text-muted-foreground">
                    Você ainda não tem posts em <span className="font-semibold">Editando</span>,{" "}
                    <span className="font-semibold">Agendado</span> ou{" "}
                    <span className="font-semibold">Publicado</span>. Comece criando posts em "Estou Criando".
                  </p>
                </div>
              )}
            </section>
          </div>
        </motion.div>
      </div>

      {/* CELULAR: a lista vira uma gaveta embaixo com as miniaturas; toque abre a
          escolha (a ordem do toque é a ordem na grade). */}
      <button type="button" data-tour="feed-adicionar" onClick={() => setMobileSidebarOpen(true)}
        className="md:hidden fixed inset-x-3 z-30 rounded-2xl border-2 border-foreground bg-card shadow-[3px_3px_0_hsl(var(--foreground))] px-3 py-2 text-left"
        style={{ bottom: "calc(88px + env(safe-area-inset-bottom, 0px))" }}>
        <span className="flex items-center gap-2">
          <span className="text-[0.8125rem] font-display font-extrabold text-foreground">Pra montar o feed · {availablePosts.length}</span>
          <ChevronUp className="ml-auto h-4 w-4 text-muted-foreground" />
        </span>
        {availablePosts.length > 0 && (
          <span className="mt-1.5 flex gap-1.5 overflow-hidden">
            {availablePosts.slice(0, 6).map((p) => (
              <span key={p.id} className={cn("h-10 w-8 shrink-0 overflow-hidden rounded-md",
                thumbs[p.id] ? "border border-foreground/20 bg-muted" : "border border-dashed border-foreground/40 bg-muted/50")}>
                {thumbs[p.id] && <img src={thumbs[p.id]!} alt="" className="h-full w-full object-cover" loading="lazy" />}
              </span>
            ))}
          </span>
        )}
      </button>

      {isOwnAccount && (
        <FeedEditProfileDialog open={editProfileOpen} onOpenChange={setEditProfileOpen} />
      )}
    </DragDropContext>
  );
};

export default Feed;
