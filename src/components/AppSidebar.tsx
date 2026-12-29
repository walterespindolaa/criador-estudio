import {
  Lightbulb,
  Kanban,
  TrendingUp,
  LayoutDashboard,
  BookOpen,
  Archive,
  Settings,
  GraduationCap,
  FolderOpen,
  ListTodo,
  BookMarked,
  LogOut,
  Grid3X3,
  Sparkles,
  BarChart3,
  Shield,
  Link2,
  IdCard,
  Handshake,
  ClipboardCheck,
  Package,
  Target,
  Clapperboard,
  Video,
  Wand2,
  Instagram,
  Briefcase,
  PlayCircle,
  Type, Sticker, Bot } from "lucide-react";
import { cn } from "@/lib/utils";
import { NavLink } from "@/components/NavLink";
import { useNavigate, Link } from "react-router-dom";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/contexts/AuthContext";
import { useCriaAI } from "@/contexts/CriaAIContext";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Logo } from "@/components/shared/Logo";
import { AiUsageBadge } from "@/components/shared/AiUsageBadge";
import { useTier } from "@/hooks/useTier";
import { useSouParceiro } from "@/hooks/useParceiro";
import { useTemSocialMidia } from "@/hooks/useTemSocialMidia";
import { FEATURES, tierAtLeast, type FeatureKey } from "@/lib/plans";
import { AccountSwitcher } from "@/components/accounts/AccountSwitcher";

// Mesma linha de raciocínio do menu mobile (BottomBar): CRIAR -> PLANEJAR ->
// RESULTADOS -> MINHA MARCA -> MUNDO CRIA -> APRENDER -> MAIS. Ordem e grupos
// batem com o celular pra a pessoa achar tudo no mesmo lugar nos dois lados.
const groups = [
  {
    label: "Criar",
    items: [
      // Dashboard/Início continua sendo a porta de entrada, no topo do primeiro grupo.
      { title: "Dashboard", url: "/app", icon: LayoutDashboard, end: true },
      // Ordem pedida pelo Walter (31/08): Produção primeiro, depois Ideias e Tarefas.
      { title: "Criando", url: "/app/criando", icon: Kanban },
      { title: "Ideias", url: "/app/ideias", icon: Lightbulb },
      { title: "Tarefas", url: "/app/tarefas", icon: ListTodo },
    ],
  },
  {
    // Mundo CRIA subiu pra logo depois de Criar (Walter, 04/09): as ferramentas
    // com cara de produto ficam na mao, antes do planejamento.
    label: "Mundo CRIA",
    items: [
      // Walter, 24/12/2026: Tendências em primeiro no Mundo CRIA e nomes no padrão "Cria X".
      { title: "Tendências", url: "/app/tendencias", icon: TrendingUp, feature: "tendencias" },
      { title: "Cria Plano", url: "/app/autopilot", icon: Wand2, feature: "cria-plano" },
      { title: "Cria Stories", url: "/app/stories", icon: Clapperboard, feature: "stories" },
      { title: "Cria Prompter", url: "/app/prompter", icon: Video, feature: "prompter" },
      { title: "Cria Manchete", url: "/app/foto-com-frase", icon: Type },
      { title: "Cria Figurinhas", url: "/app/figurinhas", icon: Sticker },
      // Walter, 24/12/2026: conector do Cria pro ChatGPT, Claude e Perplexity.
      { title: "Cria na sua IA", url: "/app/conectar-ia", icon: Bot },
    ],
  },
  {
    label: "Planejar",
    items: [
      { title: "Meu Feed", url: "/app/feed", icon: Grid3X3, feature: "feed" },
      // So aparece quando a conta TEM social midia vinculada: e ela quem aprova
      // por ali. Pro criador solo a aba era um corredor vazio (Walter, 04/09).
      { title: "Aprovações", url: "/app/aprovacao", icon: ClipboardCheck, soComSocialMidia: true },
      { title: "Metas", url: "/app/metas", icon: Target },
      { title: "Arquivos", url: "/app/arquivos", icon: FolderOpen },
    ],
  },
  {
    label: "Resultados",
    items: [
      // Insights também estava fora do menu do desktop, existindo só no celular.
      // Vem primeiro do grupo: é a tela com os números reais do Instagram.
      { title: "Insights", url: "/app/insights", icon: Instagram, feature: "insights" },
      { title: "Relatórios", url: "/app/relatorios", icon: BarChart3, feature: "relatorios" },
      { title: "Histórico", url: "/app/historico", icon: Archive, feature: "historico" },
    ],
  },
  {
    label: "Minha marca",
    items: [
      { title: "Brandbook", url: "/app/brandbook", icon: BookMarked },
      { title: "Link in Bio", url: "/app/linkinbio", icon: Link2 },
      { title: "Media Kit", url: "/app/media-kit", icon: IdCard, feature: "media-kit" },
      { title: "Biblioteca", url: "/app/biblioteca", icon: BookOpen, feature: "biblioteca" },
    ],
  },
  {
    label: "Aprender",
    items: [
      { title: "Aprender", url: "/app/aprender", icon: GraduationCap },
      { title: "Tutoriais", url: "/app/tutoriais", icon: PlayCircle },
    ],
  },
  {
    label: "Mais",
    items: [
      { title: "Collabs", url: "/app/collabs", icon: Handshake, feature: "collabs" },
      // Módulos segue restrito a manager. A flag saiu do grupo e virou de item,
      // filtrada na renderização, pra não vazar pra quem não é agência.
      { title: "Módulos", url: "/app/modulos", icon: Package, managerOnly: true },
      { title: "Configurações", url: "/app/configuracoes", icon: Settings },
    ],
  },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const navigate = useNavigate();
  const { profile } = useProfile();
  const { signOut } = useAuth();
  const { openCria } = useCriaAI();
  const { tier } = useTier();
  /* Sou parceiro de alguma agência? Aí "Minhas demandas" entra no topo do menu.
     É consulta cacheada 5 min: quem não é parceiro não paga nada por isto. */
  const { data: souParceiro } = useSouParceiro();
  const { temSocialMidia } = useTemSocialMidia();

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const initial = profile?.name?.charAt(0)?.toUpperCase() || "C";

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <div className="flex items-center justify-center px-2 py-4 border-b border-sidebar-border/50">
        <Link to="/app" className="block transition-opacity hover:opacity-80" aria-label="Ir pra home">
          {collapsed ? (
            <Logo icon pequeno className="h-8 w-8" />
          ) : (
            <Logo pequeno className="h-9 w-auto" />
          )}
        </Link>
      </div>

      {!collapsed && (
        <div className="px-3 pt-3">
          <AccountSwitcher />
        </div>
      )}

      <button
        onClick={() => navigate("/app")}
        className={cn(
          "flex items-center gap-3 mb-2 w-full text-left",
          collapsed ? "justify-center p-3" : "p-4"
        )}
      >
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary via-purple-500 to-pink-500 p-[2px] overflow-hidden shrink-0">
          <div className="w-full h-full rounded-full bg-card overflow-hidden flex items-center justify-center">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" loading="lazy" />
            ) : (
              <span className="text-primary font-display font-bold text-sm">{initial}</span>
            )}
          </div>
        </div>
        {!collapsed && (
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-display font-semibold text-foreground truncate">
              {profile?.name || "Criador"}
            </span>
            {profile?.instagram_handle && (
              <span className="text-[0.6875rem] text-muted-foreground truncate">
                @{profile.instagram_handle.replace(/^@/, "")}
              </span>
            )}
          </div>
        )}
      </button>

      <SidebarContent className="px-2">
        {/* A porta do parceiro fica acima dos grupos: pra quem só produz, é a
            tela inteira dele; pra quem também é social mídia, é um atalho. */}
        {souParceiro && (
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="Minhas demandas">
                    <NavLink to="/app/demandas"
                      className="flex items-center gap-3 rounded-xl px-3 py-2 font-body font-semibold hover:bg-sidebar-accent"
                      activeClassName="bg-violet-100 text-violet-800 hover:bg-violet-100">
                      <Briefcase className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                      {!collapsed && <span>Minhas demandas</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {groups
          .filter((group) => !(group as { managerOnly?: boolean }).managerOnly || profile?.account_type === "manager")
          .map((group) => (
          <SidebarGroup key={group.label}>
            {!collapsed && (
              <SidebarGroupLabel className="mt-5 mb-2 px-1"><span className="inline-flex items-center rounded-lg bg-primary/10 px-2.5 py-1 text-[0.6875rem] font-display font-extrabold uppercase tracking-[0.1em] text-primary">
                {group.label}</span>
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items
                  .filter((item) => !(item as { managerOnly?: boolean }).managerOnly || profile?.account_type === "manager")
                  .filter((item) => !(item as { soComSocialMidia?: boolean }).soComSocialMidia || temSocialMidia)
                  .map((item) => {
                  // O item TRAVADO continua clicável, de propósito. Antes ele jogava
                  // a pessoa em /app/assinar (uma tabela de preços genérica). Agora
                  // ele abre a própria tela, onde o UpgradeGate mostra o que ela
                  // ganharia ALI. Ela clicou naquilo porque queria aquilo.
                  const fk = (item as { feature?: FeatureKey }).feature;
                  const min = fk ? FEATURES[fk]?.minimo : undefined;
                  const travado = !!min && min !== "admin" && !tierAtLeast(tier, min);
                  const selo = min === "studio" ? "Studio" : min === "pro" ? "Pro" : null;
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton asChild tooltip={item.title}>
                        <NavLink
                          to={item.url}
                          end={(item as { end?: boolean }).end}
                          className="group relative rounded-xl px-3 py-2.5 text-muted-foreground hover:bg-accent hover:text-foreground transition-all duration-150"
                          activeClassName="bg-primary/10 text-primary font-semibold before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-1 before:h-5 before:bg-primary before:rounded-r-full before:content-['']"
                        >
                          <item.icon className="h-5 w-5 flex-shrink-0" strokeWidth={1.5} />
                          {!collapsed && (
                            <>
                              <span className="font-body text-sm">{item.title}</span>
                              {travado && selo && (
                                <span className="ml-auto text-[0.625rem] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                                  {selo}
                                </span>
                              )}
                            </>
                          )}
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {profile?.role === "admin" && (
          <SidebarGroup>
            {!collapsed && (
              <SidebarGroupLabel className="mt-5 mb-2 px-1"><span className="inline-flex items-center rounded-lg bg-primary/10 px-2.5 py-1 text-[0.6875rem] font-display font-extrabold uppercase tracking-[0.1em] text-primary">
                Admin</span>
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="Admin">
                    <NavLink
                      to="/app/cf-admin-panel"
                      className="group relative rounded-xl px-3 py-2.5 text-muted-foreground hover:bg-accent hover:text-foreground transition-all duration-150"
                      activeClassName="bg-red-500/10 text-red-500 font-semibold before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-1 before:h-5 before:bg-red-500 before:rounded-r-full before:content-['']"
                    >
                      <Shield className="h-5 w-5 flex-shrink-0 text-red-500" strokeWidth={1.5} />
                      {!collapsed && <span className="font-body text-sm">Admin</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="mt-auto">
        {!collapsed && <AiUsageBadge />}
        <div className={cn("border-t border-border", collapsed ? "p-2" : "p-3")}>
          <button
            type="button"
            onClick={() => openCria()}
            className={cn(
              "w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-primary transition-all group",
              "bg-gradient-to-r from-primary/10 via-purple-500/10 to-pink-500/10",
              "hover:from-primary/15 hover:via-purple-500/15 hover:to-pink-500/15",
              collapsed && "justify-center px-2"
            )}
            aria-label="cria"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary to-pink-400 flex items-center justify-center shadow-sm group-hover:shadow-glow transition-shadow flex-shrink-0">
              <Sparkles className="h-3.5 w-3.5 text-white" strokeWidth={2} />
            </div>
            {!collapsed && <span className="text-sm font-display font-semibold">cria</span>}
          </button>
        </div>
        <div className={cn(collapsed ? "px-2 pb-3" : "px-3 pb-3")}>
          <button
            type="button"
            onClick={handleSignOut}
            className={cn(
              "w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-all",
              collapsed && "justify-center px-2"
            )}
            aria-label="Sair"
          >
            <LogOut className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} />
            {!collapsed && <span className="text-sm font-body">Sair</span>}
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
