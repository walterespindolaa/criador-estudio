import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import {
  LayoutDashboard, PenLine, Lightbulb, ClipboardCheck, Grid3X3, ListTodo,
  CalendarRange, Kanban, Target, FolderOpen, Palette, BookOpen, BookMarked,
  Link2, Sparkles, BadgeDollarSign, BarChart3, Archive, GraduationCap,
  PlayCircle, Settings, LogOut, Instagram, ShieldCheck, ChevronRight, ChevronsLeft,
  ChevronsRight, Wand2, IdCard, TrendingUp, Clapperboard, Trash2, Gem, Video, Globe, UsersRound, Briefcase, type LucideIcon,
  Type, Sticker, Bot } from "lucide-react";
import { useAcessoCriakut } from "@/hooks/useCriakut";
import { useSouParceiro } from "@/hooks/useParceiro";
import { useActiveAccount } from "@/contexts/AccountContext";
import { cn } from "@/lib/utils";
import { useTelaLarga } from "@/hooks/useTelaLarga";
import { useCriaAI } from "@/contexts/CriaAIContext";
import { useProfile } from "@/hooks/useProfile";
import { useT } from "@/lib/i18n";
import { PlanTag } from "@/components/shared/PlanTag";
import { Logo } from "@/components/shared/Logo";
import { IconeComunidade, useAbrirComunidade } from "@/components/ComunidadeCria";
import { supabase } from "@/integrations/supabase/client";
import { tomVars, type Tom } from "@/lib/visualCriador";

type NavChild = { label: string; icon: LucideIcon; to: string };
type NavNode = {
  id: string; label: string; icon: LucideIcon;
  to?: string; end?: boolean; children?: NavChild[];
  action?: "cria" | "logout" | "comunidade"; featured?: boolean;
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

export function AppRail({ pinned = false, onTogglePin }: AppRailProps) {
  const t = useT();
  const navigate = useNavigate();
  const { pathname } = useLocation();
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
  // SEM ABRIR AO PASSAR O MOUSE (Walter, 29/12/2026: "me incomoda eu passar o
  // mouse e toda hora ficar expandindo"). Igual ao HUB da Zephyr: o menu fica
  // recolhido (só ícones) ou aberto, e quem decide é o botão de fixar. As
  // telas de cada área saem no painel ao lado nos dois jeitos.
  // No tablet o "fixado" não prende o menu aberto por cima da tela (29/11/2026).
  const computador = useTelaLarga();
  const expanded = pinned && computador;

  // ── O CLIQUE NA ÁREA ABRE AS TELAS DELA AO LADO (Walter, 29/12/2026: "eu
  // gosto muito do menu que fizemos para o HUB da Zephyr, você clica e aí ele
  // aparece já as opções que tem dentro daquele menu"). Antes cada área era
  // uma seção que abria e fechava dentro do menu e empurrava o resto pra
  // baixo. Agora o menu fica curto (uma linha por área) e a lista sai num
  // painel ao lado, com o menu aberto ou recolhido. Fecha ao escolher, ao
  // clicar fora, no Esc, ao rolar o menu ou clicando na área de novo.
  // SUBSTITUI as seções com memória por aparelho (cria_rail_grupos_abertos_v2).
  const navRef = useRef<HTMLElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  const [areaAberta, setAreaAberta] = useState<{ id: string; topo: number; esquerda: number; teclado: boolean } | null>(null);
  const noAreaAberta = areaAberta ? TOP.find((n) => n.id === areaAberta.id) ?? null : null;
  const clicarArea = (n: NavNode, e: React.MouseEvent<HTMLButtonElement>) => {
    if (areaAberta?.id === n.id) { setAreaAberta(null); return; }
    const caixa = e.currentTarget.getBoundingClientRect();
    const menu = navRef.current?.getBoundingClientRect();
    setAreaAberta({ id: n.id, topo: caixa.top, esquerda: (menu?.right ?? caixa.right) + 12, teclado: e.detail === 0 });
  };
  useLayoutEffect(() => {
    const el = painelRef.current;
    if (!areaAberta || !el) return;
    // Perto do pé da tela, o painel sobe o que precisar pra caber inteiro.
    el.style.top = `${Math.max(12, Math.min(areaAberta.topo - 8, window.innerHeight - el.offsetHeight - 12))}px`;
    if (areaAberta.teclado) el.querySelector<HTMLElement>("button")?.focus();
  }, [areaAberta]);
  useEffect(() => {
    if (!areaAberta) return;
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (navRef.current?.contains(alvo) || painelRef.current?.contains(alvo)) return;
      setAreaAberta(null);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAreaAberta(null);
      navRef.current?.querySelector<HTMLElement>(`[data-area="${areaAberta.id}"]`)?.focus();
    };
    const fechar = () => setAreaAberta(null);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    window.addEventListener("resize", fechar);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("resize", fechar);
    };
  }, [areaAberta]);
  // Trocou de tela ou fixou/soltou o menu: o painel fecha.
  useEffect(() => { setAreaAberta(null); }, [pathname, pinned]);

  const matchTo = (to?: string, end?: boolean) =>
    !!to && (end ? pathname === to : pathname === to || pathname.startsWith(to + "/"));
  const nodeActive = (n: NavNode) =>
    matchTo(n.to, n.end) || (n.children?.some((c) => matchTo(c.to)) ?? false);

  const handleClick = (n: NavNode) => {
    if (n.action === "cria") { openCria(); return; }
    if (n.action === "comunidade") { comunidade.abrir(); return; }
    if (n.action === "logout") { void supabase.auth.signOut().then(() => navigate("/login")); return; }
    if (n.to) navigate(n.to);
  };

  const renderChild = (c: NavChild) => {
    const CIcon = c.icon;
    const cActive = matchTo(c.to);
    // Item travado NAVEGA. Antes abria um popup genérico de "assine o Studio";
    // agora a pessoa cai na própria tela, onde o UpgradeGate mostra o que ELA
    // ganharia ali. Clicou porque queria.
    return (
      <button
        key={c.to + c.label}
        type="button"
        onClick={() => { setAreaAberta(null); navigate(c.to); }}
        aria-current={cActive ? "page" : undefined}
        className={cn(
          "flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors",
          cActive ? "bg-primary/10 font-semibold text-primary" : "text-foreground/75 hover:bg-muted hover:text-foreground",
        )}
      >
        <CIcon className="h-4 w-4 shrink-0" />
        <span className="flex-1 truncate">{t(c.label)}</span>
        {/* O selo sai do mapa de planos, não de um booleano na mão:
            antes SÓ o Cria Plano e o Stories tinham marcação, e
            Insights / Tendências / Media Kit / Relatórios apareciam
            como se fossem de todo mundo. */}
        <PlanTag to={c.to} />
      </button>
    );
  };

  const renderNode = (n: NavNode) => {
    const Icon = n.icon;
    const active = nodeActive(n);

    // Área com telas dentro: uma linha só (aberto) ou só o ícone (recolhido).
    // O clique abre o painel ao lado com as telas dela.
    if (n.children) {
      const naLista = areaAberta?.id === n.id;
      return (
        <button
          key={n.id}
          type="button"
          data-area={n.id}
          onClick={(e) => clicarArea(n, e)}
          aria-expanded={naLista}
          aria-haspopup="menu"
          title={!expanded ? t(n.label) : undefined}
          aria-label={t(n.label)}
          className={cn(
            "relative flex items-center transition-colors",
            expanded ? "h-10 w-full gap-3 rounded-xl px-3" : "mx-auto h-10 w-10 justify-center rounded-2xl",
            active ? "bg-primary/15 text-primary" : naLista ? "bg-primary/10 text-primary" : "text-[hsl(var(--sidebar-foreground))] hover:bg-primary/10 hover:text-primary",
          )}
        >
          <Icon className="h-[18px] w-[18px] shrink-0" />
          {expanded && <span className="flex-1 truncate text-left text-sm font-medium">{t(n.label)}</span>}
          {expanded && <ChevronRight className={cn("h-4 w-4 shrink-0 opacity-40 transition-transform", naLista && "translate-x-0.5 opacity-80")} />}
          {!expanded && active && (
            <span className="absolute -left-2 top-1/2 h-4 w-1 -translate-y-1/2 rounded bg-primary" />
          )}
        </button>
      );
    }

    // Item simples, ou grupo com o rail recolhido (só o ícone, com tooltip).
    return (
      <button
        key={n.id}
        type="button"
        onClick={() => handleClick(n)}
        title={!expanded ? t(n.label) : undefined}
        aria-label={t(n.label)}
        className={cn(
          "relative flex items-center transition-colors",
          expanded ? "h-10 w-full gap-3 rounded-xl px-3" : "mx-auto h-10 w-10 justify-center rounded-2xl",
          n.action === "comunidade"
            ? "bg-[#D9F2E0] text-[#0A0A0A] ring-2 ring-inset ring-[#01A652] hover:brightness-[0.98]"
            : n.featured
            ? "bg-primary text-primary-foreground shadow-lg hover:brightness-105"
            : active
            ? "bg-primary/15 text-primary"
            : "text-[hsl(var(--sidebar-foreground))] hover:bg-primary/10 hover:text-primary",
        )}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        {expanded && <span className="flex-1 truncate text-left text-sm font-medium">{t(n.label)}</span>}
        {/* Parcerias (Collabs) é item de 1º nível e é do Studio passava sem selo. */}
        {expanded && n.to && !n.children && <PlanTag to={n.to} />}
        {!expanded && active && !n.featured && (
          <span className="absolute -left-2 top-1/2 h-4 w-1 -translate-y-1/2 rounded bg-primary" />
        )}
      </button>
    );
  };

  return (
    <>
    <nav
      ref={navRef}
      className={cn(
        // Um CARTÃO inteiro: overflow-hidden aqui garante os 4 cantos redondos
        // sempre; quem rola é o miolo lá embaixo, nunca o cartão (era isso que
        // deixava o lado direito "quadrado" com a barra grudada na borda).
        "cria-rail-capsule fixed left-3 xl:left-5 top-[calc(50%+0.75rem)] z-40 hidden max-h-[92vh] supports-[height:100dvh]:max-h-[calc(100dvh-2.5rem)] -translate-y-1/2 flex-col items-stretch overflow-hidden rounded-[24px] border border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-background))] shadow-[0_22px_60px_-22px_rgba(35,25,70,0.3)] backdrop-blur-xl transition-[width] duration-200 md:flex",
        expanded ? "w-[248px]" : "w-[64px]",
      )}
    >
      {/* A MARCA + O PIN. Cabeçalho de altura fixa FORA da área de rolagem
          (logo e pin nunca somem nem brigam com o canto). Aberto, a logo
          alinha na coluna dos ícones dos itens e o pin encosta na folga
          direita; recolhido, só o ícone da logo centrado. */}
      <div className={cn("flex h-[52px] shrink-0 items-center", expanded ? "pl-[22px] pr-2.5" : "justify-center")}>
        {expanded ? (
          <>
            {/* h-7 e não h-6: com 24px a assinatura fica cinzenta de tão fina. */}
            <Logo pequeno className="h-7 w-auto" />
            <div className="flex-1" />
            <button
              type="button"
              onClick={() => onTogglePin?.()}
              aria-pressed={pinned}
              title="Recolher o menu"
              aria-label="Recolher o menu"
              className={cn(
                "grid h-7 w-7 shrink-0 place-items-center rounded-lg transition-colors",
                pinned
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-primary/10 hover:text-primary",
              )}
            >
              {pinned ? <ChevronsLeft className="h-4 w-4" /> : <ChevronsRight className="h-4 w-4" />}
            </button>
          </>
        ) : (
          <Logo icon pequeno className="h-[38px] w-[38px] rounded-[12px]" />
        )}
      </div>
      {/* Recolhido no computador: o botão de abrir fica logo abaixo da logo. */}
      <div className={cn("flex shrink-0 justify-center pb-1", (expanded || !computador) && "hidden")}>
        <button type="button" onClick={() => onTogglePin?.()} title="Abrir o menu" aria-label="Abrir o menu"
          className="grid h-7 w-10 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary">
          <ChevronsRight className="h-4 w-4" />
        </button>
      </div>

      {/* O MIOLO ROLÁVEL. A margem direita afasta a scrollbar (fina, ver
          .cria-rail-scroll no index.css) da borda arredondada do cartão. */}
      <div
        onScroll={() => setAreaAberta(null)}
        className={cn(
          "cria-rail-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-2.5",
          expanded ? "mr-1.5 pl-2.5 pr-1" : "px-0",
        )}
      >
        <div className="flex w-full flex-col items-stretch gap-1">
          {souParceiro && !isManaging && renderNode({ id: "bancada", label: "Clientes e demandas", icon: Briefcase, to: "/socialmidia/dashboard" })}
          {TOP.map(renderNode)}
          {/* CRIAKUT: só aparece pra quem tem acesso (convidados até abrir). */}
          {temCriakut && renderNode({ id: "criakut", label: "Criakut", icon: UsersRound, to: "/app/criakut" })}
        </div>
        <div className="mx-auto my-2 h-px w-8 bg-border" />
        <div className="flex w-full flex-col items-stretch gap-1">
          {isAdmin && renderNode({ id: "admin", label: "Admin", icon: ShieldCheck, to: "/app/cf-admin-panel" })}
          {/* COMUNIDADE fixa no rodapé do menu (mockup aprovado 19/11/2026). */}
          {comunidade.url && renderNode({ id: "comunidade", label: "Comunidade", icon: IconeComunidade as unknown as LucideIcon, action: "comunidade" })}
          {BOTTOM.map(renderNode)}
        </div>
      </div>
    </nav>
    {noAreaAberta?.children && createPortal(
      <div
        ref={painelRef}
        role="menu"
        aria-label={`Telas de ${t(noAreaAberta.label)}`}
        style={{ top: areaAberta!.topo, left: areaAberta!.esquerda, ...tomVars(TOM_DA_AREA[noAreaAberta.id] ?? "areia") }}
        className="fixed z-50 hidden max-h-[calc(100dvh-24px)] w-[264px] overflow-y-auto rounded-2xl border border-border bg-card p-1.5 text-foreground shadow-[0_22px_60px_-22px_rgba(35,25,70,0.35)] animate-in fade-in-0 slide-in-from-left-1 duration-150 md:block"
      >
        <div className="flex items-center gap-2 px-2 pb-1.5 pt-1.5">
          <span className="tom-forte grid h-7 w-7 shrink-0 place-items-center rounded-[9px]">
            <noAreaAberta.icon className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span className="font-display text-[0.9375rem] font-extrabold">{t(noAreaAberta.label)}</span>
        </div>
        <div className="flex flex-col gap-0.5">{noAreaAberta.children.map(renderChild)}</div>
      </div>,
      document.body,
    )}
    </>
  );
}

export default AppRail;
