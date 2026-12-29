import { Suspense, useEffect, useState } from "react";
import { Outlet, Navigate, useLocation, useNavigate } from "react-router-dom";
import { LoadingScreen } from "@/components/shared/LoadingScreen";
import { BottomBar } from "@/components/BottomBar";
import { BroadcastBanner } from "@/components/BroadcastBanner";
import { NotificationNudge } from "@/components/NotificationNudge";
import { FeedbackButton } from "@/components/FeedbackButton";
import { Logo } from "@/components/shared/Logo";
import { PWAInstallBanner } from "@/components/shared/PWAInstallBanner";
import { NotificationsBell } from "@/components/notifications/NotificationsBell";
import { GlobalSearch } from "@/components/shared/GlobalSearch";
import { PlanBadge } from "@/components/shared/PlanBadge";
import { AppFooter } from "@/components/shared/AppFooter";
import {
  Lightbulb, Plus, Home, ChevronRight, CheckCircle2, LayoutGrid, ListChecks, Kanban, Target,
  FolderOpen, BookOpen, BookMarked, Link2, Handshake, BarChart3, FileBarChart, History, GraduationCap,
  PlayCircle, Settings, Gem, IdCard, Trash2, CalendarRange, Mic, Clapperboard, TrendingUp, Bot, Users, Shield, Sparkles,
  Type, type LucideIcon, Sticker } from "lucide-react";
import { useProfile } from "@/hooks/useProfile";
import { useSouParceiro } from "@/hooks/useParceiro";
import { deriveTier } from "@/hooks/useTier";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { applyTheme, applyHero } from "@/lib/applyTheme";
import { receberModoDoPerfil } from "@/lib/tema";
import { BgShapes } from "@/components/BgShapes";
import { TourProvider } from "@/components/tour/TourProvider";
import { HelpButton } from "@/components/tour/HelpButton";
import { applySidebarColor } from "@/lib/sidebarTheme";
import { applyThemeFont } from "@/components/settings/SettingsVisual";
import ContaPausada from "@/pages/ContaPausada";
import { AppSidebar } from "@/components/AppSidebar";
import { AppRail } from "@/components/AppRail";
import { useMenuFixado } from "@/hooks/useMenuFixado";
import { BarraSuperior, CartaoInicioMobile } from "@/components/BarraSuperior";
import { CapturaRapidaDialog } from "@/components/dashboard/CapturaRapidaDialog";
import { ehAppNativo } from "@/lib/nativo";
import { TituloCriakut } from "@/components/criakut/TituloCriakut";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ARO_INSTA } from "@/lib/visualCriador";
import { SidebarProvider } from "@/components/ui/sidebar";
import { CriaAIProvider } from "@/contexts/CriaAIContext";
import { VideoPublicConfirmProvider } from "@/contexts/VideoPublicConfirmContext";
import { CriaAIPanel } from "@/components/ai/CriaAIPanel";
import { TrialBanner } from "@/components/TrialBanner";
import { FaixaConfirmarEmail } from "@/components/ConfirmarEmailAviso";
import { FaixaComunidade } from "@/components/ComunidadeCria";
import { FaixaCupomCampanha } from "@/components/FaixaCupomCampanha";
import { StorageWarningBanner } from "@/components/StorageWarningBanner";
import { ManagingBanner } from "@/components/accounts/ManagingBanner";
import { FotoQueTrocaConta } from "@/components/accounts/AccountSwitcher";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useLastSeen } from "@/hooks/useLastSeen";
import { installOverflowDetector } from "@/lib/overflow-detector";
import { UploadProgressProvider } from "@/contexts/UploadProgressContext";
import { UploadProgressIndicator } from "@/components/UploadProgressIndicator";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";


/* PÁGINAS DO CRIADOR NA BARRA SUPERIOR (Walter, 08/11/2026, mockup aprovado):
   título, ícone e uma frase curta do que a página faz. Sai o emoji da
   saudação (Walter não quer emoji nem ícone padrão do sistema). */
type InfoPagina = { titulo: string; frase?: string; icone: LucideIcon };
const PAGINAS: Record<string, InfoPagina> = {
  ideias: { titulo: "Ideias", frase: "anota agora, organiza depois", icone: Lightbulb },
  aprovacao: { titulo: "Aprovações", frase: "o que está esperando o seu ok", icone: CheckCircle2 },
  feed: { titulo: "Meu Feed", frase: "como o seu perfil vai ficar", icone: LayoutGrid },
  tarefas: { titulo: "Tarefas", frase: "o que precisa sair hoje, sem esquecer nada", icone: ListChecks },
  criando: { titulo: "Criando", frase: "da ideia ao post publicado", icone: Kanban },
  metas: { titulo: "Metas", frase: "onde você quer chegar", icone: Target },
  arquivos: { titulo: "Arquivos", frase: "tudo que você subiu, num lugar só", icone: FolderOpen },
  biblioteca: { titulo: "Biblioteca", frase: "o que você guardou pra usar depois", icone: BookOpen },
  brandbook: { titulo: "Brandbook", frase: "quem você é, do jeito que a Cria IA precisa saber", icone: BookMarked },
  linkinbio: { titulo: "Link in Bio", frase: "a porta de entrada do seu perfil", icone: Link2 },
  collabs: { titulo: "Collabs", frase: "parcerias, propostas e cachê", icone: Handshake },
  insights: { titulo: "Insights", frase: "o que o seu Instagram anda dizendo", icone: BarChart3 },
  relatorios: { titulo: "Relatórios", frase: "o mês em números", icone: FileBarChart },
  historico: { titulo: "Histórico", frase: "tudo o que já saiu", icone: History },
  aprender: { titulo: "Aprender", frase: "cursos pra crescer criando", icone: GraduationCap },
  tutoriais: { titulo: "Tutoriais", frase: "o Cria explicado em vídeos curtos", icone: PlayCircle },
  configuracoes: { titulo: "Configurações", frase: "conta, marca e preferências", icone: Settings },
  assinar: { titulo: "Planos", frase: "escolha até onde o Cria vai com você", icone: Gem },
  "media-kit": { titulo: "Media Kit", frase: "seu portfólio pra fechar publi", icone: IdCard },
  lixeira: { titulo: "Lixeira", frase: "o que foi apagado nos últimos dias", icone: Trash2 },
  plano: { titulo: "Cria Plano", frase: "o mês inteiro montado, post a post", icone: CalendarRange },
  prompter: { titulo: "Cria Prompter", frase: "grave com o roteiro rolando na tela", icone: Mic },
  stories: { titulo: "Cria Stories", frase: "a semana de stories com roteiro", icone: Clapperboard },
  tendencias: { titulo: "Tendências", frase: "o que está em alta no seu nicho", icone: TrendingUp },
  // Walter, 29/12/2026: faltava esta tela na lista e a barra de cima do
  // computador mostrava só "Cria" com a estrela.
  "conectar-ia": { titulo: "Cria na sua IA", frase: "seu Cria dentro do ChatGPT, do Claude e do Perplexity", icone: Bot },
  "foto-com-frase": { titulo: "Cria Manchete", frase: "a frase que para o dedo, em cima da sua foto", icone: Type },
  figurinhas: { titulo: "Cria Figurinhas", frase: "toca numa e cola no story", icone: Sticker },
  criakut: { titulo: "Criakut", icone: Users },
  "cf-admin-panel": { titulo: "Admin", icone: Shield },
};
const paginaDaRota = (path: string): InfoPagina | null => {
  const seg = path.replace(/^\/app\/?/, "").split("/")[0];
  return seg ? PAGINAS[seg] ?? null : null;
};
// Frase curta do Início por período do dia (sem consulta nova).
const fraseDoDia = (h: number) =>
  h < 12 ? "um post de cada vez, bora começar" : h < 18 ? "segue o ritmo, o dia ainda rende" : "o amanhã agradece o que você planejar hoje";

const AppLayout = () => {
  const { profile, isLoading } = useProfile();
  const { data: souParceiro, isLoading: carregandoPapelParceiro } = useSouParceiro();
  const { isManaging, activeAccountId, managedAccounts, teamAccounts, meuPerfil, ehMeuPerfil } = useActiveAccount();
  // Meu perfil: o onboarding que vale é o do PERFIL aberto, não o da sessão.
  const { profile: perfilAtivo, isLoading: perfilAtivoCarregando } = useActiveProfile();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Menu fixado aberto (por aparelho). O estado mora aqui, e não no AppRail,
  // porque a margem do conteúdo depende dele. O gancho é o mesmo da social
  // mídia (Walter, 29/12/2026, menu padronizado): fixou num lado, vale no outro.
  const [railPinned, toggleRailPin] = useMenuFixado();

  useLastSeen();
  // Janela de captura do botão "Nova ideia" (topo do dashboard).
  const [capturaAberta, setCapturaAberta] = useState(false);
  // App de loja (26/11/2026): atalho do ícone, Siri e Android abrem a mesma
  // janela por ?captura=1 (Nova ideia) ou ?captura=voz (já ouvindo).
  const [capturaVoz, setCapturaVoz] = useState(false);
  // Walter, 29/12/2026: a ação "Nova ideia" do app Atalhos pode mandar um texto.
  const [capturaTexto, setCapturaTexto] = useState("");
  useEffect(() => {
    if (!ehAppNativo()) return;
    const q = new URLSearchParams(location.search);
    const c = q.get("captura");
    if (!c) return;
    setCapturaVoz(c === "voz");
    setCapturaTexto((q.get("texto") ?? "").slice(0, 300));
    setCapturaAberta(true);
    q.delete("captura");
    q.delete("texto");
    navigate({ pathname: location.pathname, search: q.toString() ? `?${q}` : "" }, { replace: true });
  }, [location.search, location.pathname, navigate]);

  // ── Compra direta pela LP (Payment Link): quem pagou ANTES de criar a conta
  //    tem a assinatura esperando em pending_purchases. No primeiro load logado
  //    da sessão, o claim-purchase entrega: pelo session_id guardado no
  //    navegador ou, sem ele, pelo e-mail da conta. Roda uma vez por sessão. ──
  useEffect(() => {
    if (!profile?.id) return;
    if (profile.subscription_status === "active") return;
    if (sessionStorage.getItem("cria_claim_tentado")) return;
    sessionStorage.setItem("cria_claim_tentado", "1");
    const sid = localStorage.getItem("cria_plink_session");
    void supabase.functions.invoke("claim-purchase", {
      body: { action: "claim", session_id: sid ?? undefined },
    }).then(({ data }) => {
      if ((data as { claimed?: boolean } | null)?.claimed) {
        localStorage.removeItem("cria_plink_session");
        queryClient.invalidateQueries({ queryKey: ["profile", profile.id] });
        toast.success("Pagamento confirmado e plano ativado. Bem-vindo(a) ao CRIA!");
      }
    }).catch(() => { /* sem compra pendente, segue o jogo */ });
  }, [profile?.id, profile?.subscription_status, queryClient]);

  useEffect(() => {
    installOverflowDetector();
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void import("@/pages/app/Ideias");
      void import("@/pages/app/Criando");
      void import("@/pages/app/Plano");
      void import("@/pages/app/Tarefas");
    }, 1200);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    // Modo (sistema, claro, escuro) é da pessoa, vem do PRÓPRIO perfil, mesmo
    // gerenciando cliente (Walter, 29/11/2026).
    receberModoDoPerfil((profile as { theme_mode?: string | null } | null | undefined)?.theme_mode);
    if (profile?.theme_preset) {
      // Accent personalizado vale pra todos (inclusive managers); fallback no laranja da marca.
      applyTheme(profile.theme_preset, profile.theme_accent || '#EA4918');
    }
    // Apply sidebar color override AFTER theme (so it wins)
    applySidebarColor(profile?.theme_sidebar || null);
    const heroDaSessao = (profile as { theme_hero?: string | null } | null | undefined)?.theme_hero ?? null;
    applyHero(heroDaSessao);
    if (profile?.theme_font) applyThemeFont(profile.theme_font);
    // Cacheia o tema pro próximo boot aplicar na hora (sem flash do padrão).
    try {
      if (profile?.theme_preset) localStorage.setItem("theme_preset", profile.theme_preset);
      if (profile?.theme_accent) localStorage.setItem("theme_accent", profile.theme_accent);
      if (profile?.theme_sidebar) localStorage.setItem("theme_sidebar", profile.theme_sidebar);
      else localStorage.removeItem("theme_sidebar");
      if (profile?.theme_font) localStorage.setItem("theme_font", profile.theme_font);
      if (heroDaSessao) localStorage.setItem("theme_hero", heroDaSessao);
      else localStorage.removeItem("theme_hero");
    } catch { /* ignore */ }
  }, [profile]);

  // Ao GERENCIAR a conta de um cliente, o tema/cor tem que ser o DELE, não o seu.
  // (o useProfile fica no SEU id de propósito, por causa do gate de plano/acesso;
  // por isso aqui buscamos o perfil do cliente à parte só pra pintar a interface.)
  // Roda depois do efeito acima, então vence e sobrescreve a cor da social mídia.
  useEffect(() => {
    if (!isManaging || !activeAccountId) return;
    let alive = true;
    // Caminho seguro: RPC SECURITY DEFINER traz so colunas nao sensiveis do
    // perfil da conta gerenciada (sem stripe/pix). Devolve array; pega [0].
    void (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown }>)("get_managed_profile", { _owner: activeAccountId })
      .then(({ data }) => {
        if (!alive || !Array.isArray(data) || !data[0]) return;
        const t = data[0] as { theme_preset?: string | null; theme_accent?: string | null; theme_sidebar?: string | null; theme_font?: string | null };
        if (t.theme_preset) applyTheme(t.theme_preset, t.theme_accent || "#EA4918");
        applySidebarColor(t.theme_sidebar || null);
        if (t.theme_font) applyThemeFont(t.theme_font);
      });
    // Faixa do topo da conta ativa (get_managed_profile não tem essa coluna).
    void (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown }>)("tema_hero_da_conta", { _owner: activeAccountId })
      .then(({ data }) => {
        if (!alive) return;
        applyHero(typeof data === "string" ? data : null);
      });
    return () => { alive = false; };
  }, [isManaging, activeAccountId]);

  if (!isLoading && profile?.must_change_password === true && location.pathname !== "/app/trocar-senha") {
    return <Navigate to="/app/trocar-senha" replace />;
  }

  // Conta de criadora pausada pela agência (inventário): bloqueia o uso.
  if (!isLoading && !isManaging && profile?.subscription_status === "parked") {
    return <ContaPausada />;
  }

  // Social media (manager) sem cliente ativo: vai pra área dedicada /socialmidia
  if (!isLoading && profile?.account_type === "manager" && !isManaging) {
    return <Navigate to="/socialmidia/dashboard" replace />;
  }

  /* MEU PERFIL NASCE SEM ONBOARDING (Walter, 18/10/2026). Na primeira vez que
     a dona abre o perfil, ela passa pelo onboarding de criadora, e tudo grava
     no perfil (Onboarding.tsx usa a conta ativa). Conta de cliente nunca cai
     aqui: o desvio é só pro Meu perfil. */
  // Espera o perfil chegar: sem isto o Dashboard montava antes do desvio e
  // guardava no cache as telas VAZIAS do perfil (ideias sumidas no teste de 18/10).
  if (ehMeuPerfil && perfilAtivoCarregando) return <LoadingScreen />;
  if (ehMeuPerfil && perfilAtivo?.onboarding_completed === false && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }

  if (!isLoading && profile && profile.onboarding_completed === false && profile.account_type !== "manager") {
    /* Parceiro (designer, editor, copy) SEM plano de criador não faz o
       onboarding de criador: a área dele é /parceiro. Sem isto, o PeJota
       redefiniu a senha e caiu no wizard "Sobre o que você cria?". As duas
       exceções: a página de planos (é como o parceiro COMPRA o lado criador)
       e o parceiro que já assinou (aí o onboarding vale, ele virou criador).
       Espera o papel carregar antes de decidir, senão manda pro lugar errado. */
    if (carregandoPapelParceiro) return <LoadingScreen />;
    const parceiroSemPlano = souParceiro && deriveTier(profile) === "none";
    /* Sem exceção nenhuma: parceiro sem plano não entra no /app nem pra ver
       planos (o Walter pegou o PeJota vendo a página de assinatura EMBRULHADA
       no menu de criador). Os módulos do parceiro vivem na área de gestão
       (/socialmidia), dentro da casca dele. */
    if (parceiroSemPlano) {
      return <Navigate to="/socialmidia/demandas" replace />;
    }
    if (location.pathname !== "/onboarding") {
      return <Navigate to="/onboarding" replace />;
    }
  }

  const hour = new Date().getHours();
  const greetWord = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  // Gerenciando a conta de um cliente: a saudação e o avatar são do CLIENTE, não do gestor logado.
  const managedAccount = isManaging
    ? [...managedAccounts, ...teamAccounts, ...(meuPerfil ? [meuPerfil] : [])].find((a) => a.owner_id === activeAccountId) ?? null
    : null;
  const displayName = managedAccount?.name ?? profile?.name ?? "";
  const displayAvatarUrl = managedAccount ? managedAccount.avatar_url : profile?.avatar_url;
  const firstName = displayName.trim().split(" ")[0] || "criador";
  const isDash = location.pathname === "/app";
  const pagina = isDash ? null : paginaDaRota(location.pathname);
  const IconePagina = pagina?.icone ?? Sparkles;
  const heroTitle = isDash
    ? firstName
    : location.pathname.startsWith("/app/criakut") ? <TituloCriakut />
    : (pagina?.titulo ?? "Cria");
  const tituloCurto = isDash ? "Início" : (pagina?.titulo ?? "Cria");
  const fraseTopo = isDash ? fraseDoDia(hour) : pagina?.frase;
  const dataHoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const topoEsquerda = isDash ? (
    <span className="first-letter:uppercase">{dataHoje}</span>
  ) : (
    <nav aria-label="Caminho" className="flex items-center gap-1.5">
      <button type="button" onClick={() => navigate("/app")} className="inline-flex items-center gap-1.5 hover:text-foreground">
        <Home className="h-3.5 w-3.5" /> Início
      </button>
      <ChevronRight className="h-3.5 w-3.5" />
      <b className="font-bold text-foreground">{tituloCurto}</b>
    </nav>
  );
  const heroEyebrow = isDash ? `${greetWord},` : undefined;
  // Topo do dashboard (mockup aprovado 19/10/2026): @ e nicho principal embaixo do nome.
  const displayHandle = (managedAccount ? managedAccount.instagram_handle : profile?.instagram_handle)?.replace(/^@/, "").trim();
  const displayNiche = ((managedAccount ? managedAccount.niche : profile?.niche) ?? "").split(",")[0]?.trim();
  const heroMeta = isDash && (displayHandle || displayNiche) ? (
    <>
      {displayHandle && <span>@{displayHandle}</span>}
      {displayNiche && <span className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[0.71875rem] font-bold text-foreground">{displayNiche}</span>}
    </>
  ) : undefined;
  const avatarNode = isDash ? (
    <Avatar className="h-[62px] w-[62px] shrink-0 border border-border bg-primary p-[3px] [&>img]:rounded-full [&>img]:border-2 [&>img]:border-white">
      <AvatarImage src={displayAvatarUrl ?? undefined} alt={firstName} />
      <AvatarFallback className="bg-primary font-display text-2xl font-bold text-primary-foreground">
        {firstName.charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  ) : null;

  const quickActions = isDash ? (
    <>
      <button onClick={() => setCapturaAberta(true)} data-tour="dash-captura"
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-[0.84375rem] font-extrabold text-foreground transition hover:-translate-y-px">
        <Lightbulb className="h-4 w-4" /> Nova ideia
      </button>
      <button onClick={() => navigate("/app/criando")}
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-primary px-4 py-2 text-[0.84375rem] font-extrabold text-primary-foreground transition hover:-translate-y-px">
        <Plus className="h-4 w-4" /> Novo post
      </button>
    </>
  ) : null;

  return (
    <TourProvider>
    <CriaAIProvider>
    <VideoPublicConfirmProvider>
    <UploadProgressProvider>
    <SidebarProvider>
      <div className="min-h-screen flex w-full app-canvas relative">
        <BgShapes styleKey={(profile as { theme_bg?: string | null } | null | undefined)?.theme_bg} />
        <div className="flex flex-1 w-full min-h-0 relative z-[1]">
          <PWAInstallBanner />
          <CriaAIPanel />

          <div className="hidden">
            <AppSidebar />
          </div>
          <AppRail pinned={railPinned} onTogglePin={toggleRailPin} />

          {/* Fixado, o menu ocupa 248px + folgas: o conteúdo abre espaço (não
              fica coberto). Solto, volta pros 104px do rail de ícones. */}
          <div
            className={cn(
              "flex-1 flex flex-col min-w-0 md:transition-[padding-left] md:duration-200",
              // Tablet (768 a 1279): rail fino de 64px e conteúdo com 88px; o menu
              // aberto fica por cima. Fixado só empurra no computador (29/11/2026).
              railPinned ? "md:pl-[88px] xl:pl-[288px]" : "md:pl-[88px] xl:pl-[104px]",
            )}
          >
            {/* TOPO MOBILE: o banner de impersonação e o header ficam GRUDADOS e
                sticky juntos, respeitando a safe-area do topo do celular. No desktop
                o wrapper vira fluxo normal (md:static) e só o banner aparece, já que
                o header é md:hidden. */}
            <div className="sticky top-[var(--topo-app)] z-40 md:static md:z-auto">
              <ManagingBanner />

              {/* HEADER MOBILE: 3 zonas, logo no centro (2 à esquerda, logo centrado,
                  2 à direita). Quando está gerenciando (banner laranja em cima), o
                  header NÃO repete a safe-area: quem trata o notch é o banner, e as
                  duas barras ficam coladas, sem gap. Sem banner, o próprio header
                  respeita a safe-area do topo. */}
              {/* TOPO DO CELULAR VOLTA AO DE ANTES (Walter, 09/11/2026: "não tinha
                  essa barra superior antes... ficava a logo reduzida do Cria
                  centralizada... por isso tá duplicando tudo"). A barra de 08/11
                  escrevia o nome da tela e uma frase, e cada tela já escreve o
                  próprio título logo abaixo: o nome aparecia duas vezes.
                  Volta o selo do Cria no meio (sobe a página ao tocar), busca,
                  ajuda e sugestão à esquerda, e avisos e Configurações à direita.

                  NO CELULAR VAI O SELO, NÃO A ASSINATURA (Walter, 21/09/2026): o
                  desenho escrito da marca tem traço fino e, reduzido, vira marca
                  d'água ao lado de ícones nítidos. O selo é forma cheia e aguenta
                  ser pequeno. */}
              <header className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center border-b border-border bg-background px-3 md:hidden">
                {/* TOPO ENXUTO NO CELULAR (Walter, 12/11/2026, mockup em tela real
                    aprovado). Eram cinco botões. A foto à esquerda leva pras
                    Configurações (no lugar da engrenagem); tour, busca e avisos
                    ficam à direita. O feedback já mora no fim do Menu. */}
                {/* Com mais de uma conta, a foto abre "Suas contas" e é por ela que a
                    Gabriela volta pra social mídia ou pra Kollab (Walter, 29/12/2026). */}
                <div className="justify-self-start">
                  <FotoQueTrocaConta onConfiguracoes={() => navigate("/app/configuracoes")}>
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={displayAvatarUrl ?? undefined} alt="" />
                      <AvatarFallback className="bg-primary font-display text-sm font-bold text-primary-foreground">
                        {firstName.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </FotoQueTrocaConta>
                </div>
                <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                  className="flex items-center justify-self-center px-2" aria-label="Subir ao topo">
                  <Logo icon pequeno className="h-8 w-8" />
                </button>
                <div className="flex items-center gap-0.5 justify-self-end">
                  <UploadProgressIndicator />
                  <PlanBadge onlyUrgent compact />
                  <HelpButton />
                  <GlobalSearch />
                  <NotificationsBell />
                </div>
              </header>

        {/* ── O NOME DA TELA, NO CELULAR (circuito 10, 15/09/2026) ──────────
            A HeroBand carrega o título de cada tela e é `hidden md:block`. No
            celular, portanto, NENHUMA tela tinha nome: o header mostra só busca,
            logo e atalhos. E as próprias telas deixaram de escrever o título
            ("o título mora na faixa do topo do layout"), contando com uma faixa
            que não existe ali. Resultado: a pessoa abre o app no celular e não
            sabe em que tela está.
            Esta é a versão magra da HeroBand: só o nome, grudada embaixo do
            header, e só no celular. */}
        {/* 26/09/2026 (Walter): as telas já têm título próprio no celular (ícone
            colorido + nome grande), e a faixa repetia o nome logo em cima. A
            faixa agora só aparece no Início, onde ela é a saudação. */}
            </div>
        {/* 19/10/2026 (Walter, mockup aprovado): no Início do celular a saudação
            vira o cartão-faixa (fora do topo grudado, rola junto com a página), com foto, @, nicho, ações e o período. */}
        {isDash && (
          <CartaoInicioMobile
            avatar={
              <span className="shrink-0 rounded-full p-[3px]" style={{ background: ARO_INSTA }}>
                <Avatar className="h-14 w-14 border-[2.5px] border-background">
                  <AvatarImage src={displayAvatarUrl ?? undefined} alt={firstName} />
                  <AvatarFallback className="bg-primary font-display text-2xl font-bold text-primary-foreground">
                    {firstName.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </span>
            }
            eyebrow={`${greetWord},`}
            title={heroTitle}
            meta={heroMeta}
            slotId="cria-hero-slot-mobile"
          />
        )}

            <FaixaConfirmarEmail />
            {/* Comunidade só no Início (Walter, 23/11/2026): no topo de toda página atrapalhava. */}
            {isDash && <FaixaComunidade />}
            <FaixaCupomCampanha />
            <TrialBanner />
            <StorageWarningBanner />
            {/* BARRA SUPERIOR DO COMPUTADOR (Walter, 08/11/2026, mockup aprovado):
                papel creme dentro da área do conteúdo, com a busca larga e
                ajuda, sugestão e avisos numa pílula só. */}
            <div
              // A barra começa depois do menu lateral, solto ou fixado (Walter,
              // 12/11/2026). Substitui o "até a borda esquerda" de 08/11: por
              // baixo do menu ela escondia a foto e, com o menu fixado, ficava estranha.
              className="hidden md:block"
            >
              <div className="max-w-screen-2xl mx-auto px-8 pt-4">
                <BarraSuperior
                  eyebrow={heroEyebrow}
                  title={heroTitle}
                  avatar={avatarNode}
                  icone={isDash ? undefined : <IconePagina />}
                  frase={fraseTopo}
                  topoEsquerda={topoEsquerda}
                  actions={quickActions}
                  meta={heroMeta}
                  destaque={isDash}
                >
                  <div className="w-[300px] max-w-[30vw] [&>button]:w-full [&>button]:rounded-full [&>button]:border-2 [&>button]:border-foreground [&>button]:bg-card [&>button]:">
                    <GlobalSearch />
                  </div>
                  <UploadProgressIndicator />
                  <div className="flex items-center rounded-full border border-border bg-card p-[3px] text-foreground [&_button]:rounded-full">
                    <HelpButton />
                    <FeedbackButton origin="usuario" />
                    <NotificationsBell />
                  </div>
                  <PlanBadge />
                </BarraSuperior>
              </div>
            </div>

            {/* overflow-x CLIP, não hidden. Com `hidden` o navegador transforma este
                <main> num contêiner de rolagem, e todo `position: sticky` lá dentro
                para de grudar: era por isso que a pré-visualização do Link na bio
                ficava cravada no topo em vez de acompanhar a rolagem. `clip` trava
                o arrasto lateral do mesmo jeito, sem virar contêiner de rolagem. */}
            <main className="flex-1 pb-[96px] md:pb-0 w-full overflow-x-clip">
              <div className="max-w-screen-2xl mx-auto px-4 py-4 md:px-8 md:py-6">
                <BroadcastBanner audience="criadora" />
                {/* Walter, 29/12/2026: o convite de avisos saiu do topo de todas as
                    telas e ficou só no Início. Em toda tela ele virou ruído (5 de
                    73 pessoas ligaram) e empurrava o conteúdo. O pedido com
                    contexto agora mora no fim do onboarding. */}
                {/^\/app\/?(dashboard)?$/.test(location.pathname) && <NotificationNudge />}
                <Suspense fallback={<LoadingScreen compact />}>
                  <Outlet />
                </Suspense>
                {isDash && <FaixaComunidade lugar="rodape" />}
              </div>
              <AppFooter />
            </main>

            <BottomBar />
          </div>
        </div>
      </div>
      {/* O + flutuante do celular saiu em 09/11/2026 (Walter: "no criador de
          conteúdo não tem necessidade"). Nova ideia e Novo post seguem nas
          próprias telas (Ideias, Estou Criando) e no topo do computador. */}
      <CapturaRapidaDialog open={capturaAberta} vozAoAbrir={capturaVoz} textoInicial={capturaTexto}
        onOpenChange={(v) => { setCapturaAberta(v); if (!v) { setCapturaVoz(false); setCapturaTexto(""); } }} />
    </SidebarProvider>
    </UploadProgressProvider>
    </VideoPublicConfirmProvider>
    </CriaAIProvider>
    </TourProvider>
  );
};

export default AppLayout;
