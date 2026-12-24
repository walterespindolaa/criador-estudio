import { useEffect, type CSSProperties } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageOff, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { StoryPreview } from "@/components/accounts/StoryPreview";
import { PortalAgenda, useAgendaDoToken } from "@/components/aprovar/PortalAgenda";
import { AssinaturaCria } from "@/components/publico/AssinaturaCria";
import { LogoMarca } from "@/components/publico/CabecalhoPublico";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";
import { useMidiaComTipoDrive } from "@/hooks/useMidiaComTipoDrive";
import type { FigurinhasStory } from "@/hooks/usePublicarInstagram";
import { hexToHsl } from "@/lib/applyTheme";
import { readableFg } from "@/lib/cor-legivel";
import type { PortalPost } from "@/pages/AprovarPortal";

/* ═══════════════════════════════════════════════════════════════════════════
   O LINK SÓ DOS STORIES (Walter, 14/12/2026)

   "Não fique aqui no link principal, eu preciso que gere um outro link com essa
   agenda de stories, em relação aos posts já tá tudo OK, e não misturar o link
   do Stories com o link de publicação."

   Sai do botão "Enviar pro cliente aprovar" da tela de Stories. O token é de
   outro tipo (approval_tokens.escopo = 'stories') e quem separa é o banco: aqui
   não chega post de feed, e no /aprovar não chega story.
   ═══════════════════════════════════════════════════════════════════════════ */

type AnyRpc = (fn: string, args?: Record<string, unknown>) => ReturnType<typeof supabase.rpc>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

type Cliente = { client_name: string; client_logo: string | null; manager_name: string | null; brand_color?: string | null; instagram_handle?: string | null };
// Cliente sem cor cadastrada: a mesma cor fixa do link de posts, nunca a do navegador.
const COR_PADRAO = "#EA4918";

function StoryGrande({ post, cliente, figurinhas }: { post: PortalPost; cliente: Cliente; figurinhas: FigurinhasStory | null }) {
  const media = useMidiaComTipoDrive(Array.isArray(post.media) ? post.media : []);
  return (
    <article className="overflow-hidden rounded-3xl shadow-[0_8px_30px_rgba(27,26,24,0.07)]">
      <StoryPreview media={media} handle={cliente.instagram_handle?.replace(/^@/, "") || "perfil"} avatarUrl={cliente.client_logo} figurinhas={figurinhas} />
    </article>
  );
}

function motivoErro(e: unknown, acao: string): string {
  const msg = String((e as { message?: string })?.message ?? e ?? "");
  console.error(`[stories-portal] ${acao} falhou:`, e);
  if (/fora do periodo/i.test(msg)) return "Este story não está mais neste link. Atualize a página ou peça um link novo.";
  if (/invalid_token/i.test(msg)) return "Este link expirou ou foi desativado. Peça um link novo pra sua social mídia.";
  if (/post_not_found/i.test(msg)) return "Este story não está mais disponível. Atualize a página.";
  return `${acao} falhou. Tente de novo.`;
}

export default function StoriesPortal() {
  const { token } = useParams<{ token: string }>();
  const qc = useQueryClient();
  useForceLightTheme();

  const escopoQ = useQuery({
    queryKey: ["portal-escopo", token], enabled: !!token, staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await sbRpc("escopo_by_token", { _token: token });
      if (error) throw error;
      return typeof data === "string" ? data : null;
    },
  });
  const eDeStories = escopoQ.data === "stories";
  const clientQ = useQuery({
    queryKey: ["portal-client", token], enabled: eDeStories,
    queryFn: async () => {
      const { data, error } = await sbRpc("get_external_client_by_token", { _token: token });
      if (error) throw error;
      return ((data as Cliente[]) ?? [])[0] ?? null;
    },
  });
  const periodQ = useQuery({
    queryKey: ["portal-period", token], enabled: eDeStories,
    queryFn: async () => {
      const { data, error } = await sbRpc("get_token_period", { _token: token });
      if (error) throw error;
      return (data as { period_start: string | null; period_end: string | null }[] | null)?.[0] ?? { period_start: null, period_end: null };
    },
  });
  const agendaQ = useAgendaDoToken(token, eDeStories);
  // A mídia completa de cada story (a agenda só traz a primeira, pra miniatura).
  const postsQ = useQuery({
    queryKey: ["portal-posts", token], enabled: eDeStories,
    queryFn: async () => {
      const { data, error } = await sbRpc("list_posts_by_token", { _token: token });
      if (error) throw error;
      return (data as PortalPost[]) ?? [];
    },
  });
  // Figurinhas planejadas. Sem a função no banco, segue sem elas.
  const figurinhasQ = useQuery({
    queryKey: ["portal-figurinhas", token], enabled: eDeStories,
    queryFn: async (): Promise<Record<string, FigurinhasStory>> => {
      const { data, error } = await sbRpc("story_figurinhas_by_token", { _token: token });
      if (error) return {};
      const m: Record<string, FigurinhasStory> = {};
      for (const r of (data as { post_id: string; figurinhas: FigurinhasStory | null }[]) ?? []) if (r.figurinhas) m[r.post_id] = r.figurinhas;
      return m;
    },
  });

  useEffect(() => {
    if (token && eDeStories) sbRpc("portal_mark_viewed", { _token: token }).then(() => undefined, () => undefined);
  }, [token, eDeStories]);

  const atualizar = () => Promise.all([
    qc.invalidateQueries({ queryKey: ["portal-posts", token] }),
    qc.invalidateQueries({ queryKey: ["portal-agenda", token] }),
  ]);
  const aprovar = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbRpc("approve_post_by_token", { _token: token, _post_id: id, _comment: null });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Aprovado!"); void atualizar(); },
    onError: (e) => toast.error(motivoErro(e, "Aprovar")),
  });
  const ajustar = useMutation({
    mutationFn: async ({ id, texto }: { id: string; texto: string }) => {
      const { error } = await sbRpc("request_adjustment_by_token", { _token: token, _post_id: id, _comment: texto });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Pedido enviado!"); void atualizar(); },
    onError: (e) => toast.error(motivoErro(e, "Enviar o pedido")),
  });

  // Link de posts aberto no endereço dos stories: volta pra página dele.
  if (escopoQ.data === "posts") return <Navigate to={`/aprovar/${token}`} replace />;

  const consultas = [escopoQ, clientQ, periodQ, agendaQ, postsQ];
  const falhou = consultas.some((q) => q.isError);
  if (!falhou && (escopoQ.isLoading || (eDeStories && consultas.some((q) => q.isLoading)))) {
    return <div className="grid min-h-screen place-items-center bg-background"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }
  if (falhou) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6 text-center">
        <div>
          <p className="font-display text-lg font-bold text-foreground">Não consegui carregar seus stories</p>
          <p className="mb-5 mt-1 text-sm font-body text-muted-foreground">Verifique sua internet e tente de novo.</p>
          <Button onClick={() => consultas.forEach((q) => { if (q.isError) void q.refetch(); })}><RotateCcw className="mr-2 h-4 w-4" /> Tentar de novo</Button>
        </div>
      </div>
    );
  }
  const c = clientQ.data;
  if (!token || !eDeStories || !c) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6 text-center">
        <div className="max-w-sm">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-muted"><ImageOff className="h-6 w-6 text-muted-foreground" /></div>
          <h1 className="font-display text-lg font-bold text-foreground">Link inválido ou expirado</h1>
          <p className="mt-1 text-sm font-body text-muted-foreground">Peça um novo link dos stories pra quem cuida do seu conteúdo.</p>
        </div>
      </div>
    );
  }

  const brand = c.brand_color || COR_PADRAO;
  const coresDaMarca = { "--primary": hexToHsl(brand), "--ring": hexToHsl(brand), "--primary-foreground": readableFg(brand) } as CSSProperties;
  const itens = agendaQ.data ?? [];
  // list_posts_by_token não devolve o horário; a agenda devolve.
  const horaDe = new Map(itens.map((i) => [i.post_id, i.scheduled_time]));
  const posts = (postsQ.data ?? []).map((p) => ({ ...p, scheduled_time: horaDe.get(p.post_id) ?? null }));
  const p = periodQ.data;

  return (
    <div className="min-h-screen bg-background" style={coresDaMarca}>
      <AssinaturaCria variante="topo" tom="claro" />
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 lg:px-8">
          <LogoMarca src={c.client_logo} nome={c.client_name} tamanho="sm" comFallback formato="avatar" cor={brand} fundo="#ffffff" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display font-bold leading-tight text-foreground">{c.client_name}</p>
            {c.manager_name && <p className="truncate text-[0.75rem] font-body text-muted-foreground">conteúdo por {c.manager_name}</p>}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 lg:px-8 lg:py-10">
        <div className="mb-6 text-center">
          <h1 className="font-display text-xl font-extrabold text-foreground lg:text-2xl">Seus stories, dia por dia</h1>
          <p className="mt-1 text-sm font-body text-muted-foreground">Aprove, peça mudança ou comente no dia.</p>
        </div>
        <PortalAgenda token={token} itens={itens} posts={posts} brand={brand}
          periodo={p?.period_start && p?.period_end ? { inicio: p.period_start, fim: p.period_end } : null}
          desenhar={(post) => <StoryGrande post={post} cliente={c} figurinhas={figurinhasQ.data?.[post.post_id] ?? null} />}
          ocupado={aprovar.isPending || ajustar.isPending}
          onAprovar={(id) => aprovar.mutateAsync(id)}
          onAjustar={(id, texto) => ajustar.mutateAsync({ id, texto })}
          motivoErro={motivoErro} coresDaMarca={coresDaMarca} />
        <AssinaturaCria variante="rodape" tom="claro" style={{ paddingTop: 32, paddingBottom: 40 }} />
      </main>
    </div>
  );
}
