import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard, PenLine, Lightbulb, ClipboardCheck, Grid3X3, ListTodo,
  CalendarRange, Kanban, Target, FolderOpen, Palette, BookOpen, BookMarked,
  Link2, Sparkles, BadgeDollarSign, BarChart3, Archive, GraduationCap,
  PlayCircle, Settings, LogOut, Instagram, ShieldCheck, Wand2, IdCard, TrendingUp, Clapperboard, Trash2, Gem, Video, Globe, UsersRound, Briefcase, type LucideIcon,
  Type, Sticker, Bot } from "lucide-react";
import { useAcessoCriakut } from "@/hooks/useCriakut";
import { useSouParceiro } from "@/hooks/useParceiro";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useCriaAI } from "@/contexts/CriaAIContext";
import { useProfile } from "@/hooks/useProfile";
import { useT } from "@/lib/i18n";
import { PlanTag } from "@/components/shared/PlanTag";
import { IconeComunidade, useAbrirComunidade } from "@/components/ComunidadeCria";
import { supabase } from "@/integrations/supabase/client";
import type { Tom } from "@/lib/visualCriador";
import { MenuLateral, type ItemDoMenu } from "@/components/menu/MenuLateral";

type NavChild = { label: string; icon: LucideIcon; to: string };
type NavNode = {
  id: string; label: string; icon: LucideIcon;
  to?: string; end?: boolean; children?: NavChild[];
  action?: "cria" | "logout"; featured?: boolean;
};

const TOP: NavNode[] = [
  { id: "dash", label: "nav.home", icon: LayoutDashboard, to: "/app", end: true },
  { id: "ia", label: "nav.criaAi", icon: Sparkles, action: "cria", featured: true },
  { id: "criar", label: "nav.create", icon: PenLine, children: [
    // Ordem pedida pelo Walter (31/08): Produção, Ideias, Tarefas.
    { label: "nav.inProduction", icon: Kanban, to: "/app/criando" },
    { label: "nav.ideas", icon: Lightbulb, to: "/app/ideias" },
    { label: "nav.tasks", icon: ListTodo, to: "/app/tarefas" },
  ]},
  // Cria Plano e Cria Stories saíram do CRIAR pro Mundo CRIA (pedido do
  // Walter, 31/08): é o grupo das ferramentas com cara de produto.
  { id: "mundo", label: "nav.world", icon: Globe, children: [
    // Walter, 24/12/2026: Tendências em primeiro no Mundo CRIA e nomes no padrão "Cria X".
    { label: "nav.trends", icon: TrendingUp, to: "/app/tendencias" },
    { label: "nav.criaPlan", icon: Wand2, to: "/app/autopilot" },
    { label: "nav.criaStories", icon: Clapperboard, to: "/app/stories" },
    { label: "nav.criaPrompter", icon: Video, to: "/app/prompter" },
    { label: "nav.fotoFrase", icon: Type, to: "/app/foto-com-frase" },
    { label: "nav.figurinhas", icon: Sticker, to: "/app/figurinhas" },
    // Walter, 24/12/2026: conector do Cria pro ChatGPT, Claude e Perplexity.
    { label: "nav.criaIA", icon: Bot, to: "/app/conectar-ia" },
  ]},
  { id: "planejar", label: "nav.plan", icon: CalendarRange, children: [
    { label: "nav.myFeed", icon: Grid3X3, to: "/app/feed" },
    { label: "nav.approvals", icon: ClipboardCheck, to: "/app/aprovacao" },
    { label: "nav.calendarGoals", icon: Target, to: "/app/metas" },
    { label: "nav.files", icon: FolderOpen, to: "/app/arquivos" },
  ]},
  { id: "marca", label: "nav.myBrand", icon: Palette, children: [
    { label: "nav.brandbook", icon: BookMarked, to: "/app/brandbook" },
    { label: "nav.linkInBio", icon: Link2, to: "/app/linkinbio" },
    { label: "nav.mediaKit", icon: IdCard, to: "/app/media-kit" },
    { label: "nav.library", icon: BookOpen, to: "/app/biblioteca" },
  ]},
  { id: "result", label: "nav.results", icon: BarChart3, children: [
    { label: "nav.insights", icon: Instagram, to: "/app/insights" },
    { label: "nav.reports", icon: BarChart3, to: "/app/relatorios" },
    { label: "nav.history", icon: Archive, to: "/app/historico" },
  ]},
  { id: "aprender", label: "nav.learn", icon: GraduationCap, children: [
    { label: "nav.courses", icon: BookMarked, to: "/app/aprender" },
    { label: "nav.tutorials", icon: PlayCircle, to: "/app/tutoriais" },
  ]},
  { id: "parcerias", label: "nav.partnerships", icon: BadgeDollarSign, to: "/app/collabs" },
];

const BOTTOM: NavNode[] = [
  { id: "lixeira", label: "nav.trash", icon: Trash2, to: "/app/lixeira" },
  // PLANOS. Não existia NENHUM lugar no sistema pra pessoa ver o plano que tem,
  // comparar, ou fazer upgrade. Quem quisesse pagar mais não tinha por onde.
  { id: "planos", label: "Planos", icon: Gem, to: "/app/assinar" },
  { id: "cfg", label: "nav.settings", icon: Settings, to: "/app/configuracoes" },
  { id: "out", label: "nav.signOut", icon: LogOut, action: "logout" },
];

// Cor de cada área, a mesma do menu do celular (BottomBar), pro painel lateral.
const TOM_DA_AREA: Record<string, Tom> = {
  criar: "laranja", mundo: "rosa", planejar: "azul", marca: "amarelo", result: "verde", aprender: "lilas",
};

type AppRailProps = {
  // Fixado: o menu fica sempre aberto e a página abre espaço pra ele (o pai
  // AppLayout guarda esse estado, porque a margem do conteúdo depende dele).
  pinned?: boolean;
  onTogglePin?: () => void;
};

/* MENU DO CRIADOR. A casca (cartão, painel ao lado, fixar e recolher) mora em
   components/menu/MenuLateral, a mesma da social mídia e do parceiro (Walter,
   29/12/2026: "o menu do criador ta diferente do de social media, tem que
   padronizar"). Aqui fica só o que é do criador: quais itens, em que ordem,
   com que cor e pra quem aparecem. */
export function AppRail({ pinned = false, onTogglePin }: AppRailProps) {
  const t = useT();
  const navigate = useNavigate();
  const { openCria } = useCriaAI();
  const { profile } = useProfile();
  const isAdmin = profile?.role === "admin";
  const { temAcesso: temCriakut } = useAcessoCriakut();
  /* PORTA DE VOLTA DO PARCEIRO (teste de 18/10/2026). A designer que também é
     criadora entrava no Cria dela e não tinha como voltar pros clientes e pras
     demandas sem digitar o endereço. No Meu perfil e no Cria de cliente quem
     leva de volta é a faixa do topo, então aqui é só na conta da própria. */
  const { data: souParceiro } = useSouParceiro();
  const comunidade = useAbrirComunidade();
  const { isManaging } = useActiveAccount();

  const paraItem = (n: NavNode): ItemDoMenu => ({
    id: n.id,
    label: t(n.label),
    icon: n.icon,
    to: n.to,
    end: n.end,
    tom: TOM_DA_AREA[n.id],
    destaque: n.featured ? "cheio" : undefined,
    onClick: n.action === "cria" ? () => openCria()
      : n.action === "logout" ? () => { void supabase.auth.signOut().then(() => navigate("/login")); }
      : undefined,
    // Parcerias (Collabs) é item de 1º nível e é do Studio: passava sem selo.
    selo: n.to && !n.children ? <PlanTag to={n.to} /> : undefined,
    /* O selo sai do mapa de planos, não de um booleano na mão: antes SÓ o Cria
       Plano e o Stories tinham marcação, e Insights / Tendências / Media Kit /
       Relatórios apareciam como se fossem de todo mundo. */
    telas: n.children?.map((c) => ({ id: c.to + c.label, label: t(c.label), icon: c.icon, to: c.to, selo: <PlanTag to={c.to} /> })),
  });

  const topo: ItemDoMenu[] = [
    ...(souParceiro && !isManaging ? [{ id: "bancada", label: "Clientes e demandas", icon: Briefcase, to: "/socialmidia/dashboard" }] : []),
    ...TOP.map(paraItem),
    // CRIAKUT: só aparece pra quem tem acesso (convidados até abrir).
    ...(temCriakut ? [{ id: "criakut", label: "Criakut", icon: UsersRound, to: "/app/criakut" }] : []),
  ];
  const rodape: ItemDoMenu[] = [
    ...(isAdmin ? [{ id: "admin", label: "Admin", icon: ShieldCheck, to: "/app/cf-admin-panel" }] : []),
    // COMUNIDADE fixa no rodapé do menu (mockup aprovado 19/11/2026).
    ...(comunidade.url ? [{ id: "comunidade", label: "Comunidade", icon: IconeComunidade as unknown as LucideIcon, onClick: comunidade.abrir, destaque: "verde" as const }] : []),
    ...BOTTOM.map(paraItem),
  ];

  return <MenuLateral topo={topo} rodape={rodape} pinned={pinned} onTogglePin={onTogglePin} />;
}

export default AppRail;
