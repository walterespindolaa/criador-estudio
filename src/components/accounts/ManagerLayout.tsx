import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useTravarRolagem } from "@/hooks/useTravarRolagem";
import { Navigate, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BroadcastBanner } from "@/components/BroadcastBanner";
import { FaixaConfirmarEmail } from "@/components/ConfirmarEmailAviso";
import { FaixaComunidade, IconeComunidade, useAbrirComunidade } from "@/components/ComunidadeCria";
import { NotificationNudge } from "@/components/NotificationNudge";
import { FeedbackButton, FeedbackDialog } from "@/components/FeedbackButton";
import {
  Home, Boxes, Briefcase, Handshake, DollarSign, Users, Layers, ListChecks, Menu, ChevronRight, Gift, PackageCheck, CalendarCheck, FileText,
  Settings as SettingsIcon, LogOut, Send, Users2, Wallet, Lock, Contact, Sparkles, CalendarDays, Camera, Trash2, UserPlus, Search, MessageSquarePlus, BarChart3, PlayCircle, type LucideIcon, UsersRound, Maximize2, Minimize2, Bot } from "lucide-react";
import { useCriandoNaTela } from "@/lib/criandoNaTela";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { useActiveAccount } from "@/contexts/AccountContext";
import { usePartner } from "@/hooks/usePartner";
import { useModules, type ModuleWithStatus } from "@/hooks/useModules";
import type { Trilha } from "@/hooks/useTutoriais";
import { MODULE_ICON, type ManagerOutletContext } from "./managerOutlet";
import { useHasHubCria } from "@/hooks/useHubCria";
import { useMyTeamPermissions } from "@/hooks/useTeam";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/shared/Logo";
import { definirBadge } from "@/lib/pwa";
import { ModulePopup } from "@/components/accounts/ModulePopup";
import { ClientSwitcher } from "@/components/accounts/ClientSwitcher";
import { AccountSwitcher, FotoQueTrocaConta } from "@/components/accounts/AccountSwitcher";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LoadingScreen } from "@/components/shared/LoadingScreen";
import { HeroBand } from "@/components/HeroBand";
import { TituloCriakut } from "@/components/criakut/TituloCriakut";
import { useFilaDoParceiro, useSouParceiro } from "@/hooks/useParceiro";
import { hojeBR } from "@/lib/date-br";
import { useAcessoCriakut } from "@/hooks/useCriakut";
import { useManagerApprovalOverview } from "@/hooks/useApprovals";
import { NotificationsBell } from "@/components/notifications/NotificationsBell";
import { GlobalSearch } from "@/components/shared/GlobalSearch";
import { applyTheme, applyHero } from "@/lib/applyTheme";
import { receberModoDoPerfil } from "@/lib/tema";
import { BgShapes } from "@/components/BgShapes";
import { TourProvider } from "@/components/tour/TourProvider";
import { VideoPublicConfirmProvider } from "@/contexts/VideoPublicConfirmContext";
import { HelpButton } from "@/components/tour/HelpButton";
import { applySidebarColor } from "@/lib/sidebarTheme";
import { applyThemeFont } from "@/components/settings/SettingsVisual";
import { LABELS } from "@/lib/labels";
import { useAtalhoMeuCria } from "@/hooks/useMeuPerfil";
import { useEntregasPraRevisar } from "@/hooks/useEntregasPraRevisar";
import { brlCentavos } from "@/lib/money";
import { IconeTom, FaixaModulo } from "@/components/visual/Criador";
import { TOM, TOM_DO_MODULO, tomDaRota, tomVars, type Tom } from "@/lib/visualCriador";

const brl = brlCentavos;
const MODULE_ROUTE: Record<string, string> = {
  aprovapost_externo: "/socialmidia/criapost",
  crm: "/socialmidia/criacrm",
  financeiro: "/socialmidia/criacaixa",
  // ISTO NÃO EXISTIA. Sem rota, o clique caía no `else` e abria o popup dizendo
  // "assinatura ativa", sem lugar nenhum pra ir. A pessoa pagava e não entrava.
  hub_cria: "/socialmidia/hubcria",
  // Cria Captação virou módulo pago: a PÁGINA é gated. Ela entra na seção
  // "Módulos" do menu como os outros (ativo abre a rota; sem o módulo abre o
  // popup pra ativar). Marcar captação na Agenda segue grátis, é outra coisa.
  cria_captacao: "/socialmidia/captacao",
};
// Mapeia o código do módulo (catálogo) → código de permissão de time.
const MODULE_TEAM_CODE: Record<string, string> = {
  aprovapost_externo: "cria_post",
  crm: "cria_gestao",
  financeiro: "cria_caixa",
  cria_captacao: "cria_captacao",
};

// Seção "Negócio" do rail (Equipe e Comissões têm tratamento próprio no render).
const BUSINESS_NAV = [
  // Relatório GERENCIAL da operação (31/08): produção + financeiro + carteira
  // num período com comparativo. É visão de dona de negócio, então mora aqui.
  { to: "/socialmidia/relatorio", label: "Relatório", icon: BarChart3 },
  { to: "/socialmidia/parceria", label: LABELS.indique, icon: Handshake },
  // Comissões saiu do menu (Walter, 19/10/2026): o extrato inteiro já mora
  // dentro do Indique e ganhe. A rota /socialmidia/comissoes continua viva.
  { to: "/socialmidia/contas", label: "Suas contas", icon: Users },
] as const;

// Títulos do HeroBand por rota (gestão)
const HERO_TITLES: Record<string, string> = {
  "/socialmidia/clientes": "Clientes",
  "/socialmidia/agenda": "Agenda",
  "/socialmidia/captacao": "Cria Captação",
  "/socialmidia/hubcria": "Cria Radar",
  "/socialmidia/criapost": "Cria Post",
  "/socialmidia/criacrm": "Cria Gestão",
  "/socialmidia/criacaixa": "Cria Caixa",
  "/socialmidia/relatorio": "Relatório da operação",
  "/socialmidia/parceria": LABELS.indique,
  "/socialmidia/comissoes": "Comissões",
  "/socialmidia/contas": "Suas contas",
  "/socialmidia/aprovacoes": "Aprovações",
  "/socialmidia/demandas": "Minhas demandas",
  "/socialmidia/minha-agenda": "Minha agenda",
  "/socialmidia/entregues": "Entregues",
  "/socialmidia/extrato": "Extrato do mês",
  "/socialmidia/marcas": "Marcas que atendo",
  "/socialmidia/caches": "Meus cachês",
  "/socialmidia/equipe": "Equipe",
  "/socialmidia/lixeira": "Lixeira",
  "/socialmidia/tutoriais": "Tutoriais",
  "/socialmidia/conectar-ia": "Cria na sua IA",
  "/socialmidia/configuracoes": "Configurações",
};

// useManagerOutlet / MODULE_ICON moram em managerOutlet.ts (arquivo leve) pra
// nenhuma tela puxar este layout inteiro só pra ler o contexto.

export default function ManagerLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signOut } = useAuth();
  const { profile, isLoading } = useProfile();
  const { hasManagedAccounts, actingAsTeam, agencyOwnerId, accountsLoading, teamLoading, isCollaborator } = useActiveAccount();
  const { isPartner } = usePartner();
  const { modules: allModules, isLoading: modulosCarregando } = useModules();
  const { allowed: hasHubCriaRaw } = useHasHubCria();
  const { data: teamPerms } = useMyTeamPermissions(actingAsTeam ? agencyOwnerId : null);

  /* ROLAR ATÉ A ÂNCORA. O react-router não rola pro #hash sozinho, e os itens
     de menu que apontam pra um pedaço da página ("Meus cachês" -> #caches,
     "Módulos do Cria" -> #modulos) largavam a pessoa no topo, sem pista do
     porquê de ter mudado de tela (Walter, 09/09/2026). O timeout de um quadro
     é pra dar tempo do conteúdo da rota montar antes de procurar o elemento. */
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const t = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(t);
  }, [location.hash, location.pathname]);

  // Gate de módulo pro colaborador: só vê o que o gestor liberou. Gestor vê tudo.
  const canTeam = (code: string) => !actingAsTeam || (teamPerms?.has(code) ?? false);
  /* Equipe dentro da conta da agência: só pra colaboradora que a dona liberou
     em "Gerenciar produção com parceiros" (e com Cria Post). Na própria conta,
     sempre (09/10/2026). */
  // "Pode gerenciar a equipe" (19/10/2026) também abre a Equipe, na aba Pessoas.
  const veEquipe = !actingAsTeam || (canTeam("cria_post") && canTeam("parceiros_producao")) || canTeam("gerenciar_equipe");
  const modules = actingAsTeam
    ? allModules.filter((m) => MODULE_TEAM_CODE[m.code] && canTeam(MODULE_TEAM_CODE[m.code]))
    : allModules;
  const hasHubCria = hasHubCriaRaw && canTeam("hub_cria");
  const canAgenda = canTeam("agenda");
  const canClients = !actingAsTeam || canTeam("cria_gestao") || canTeam("cria_post");

  /* CONFIGURAÇÕES VIRARAM PÁGINA (06/11/2026, mockup aprovado). A engrenagem
     leva pra /socialmidia/configuracoes em vez de abrir a janela antiga. */
  const abrirConfiguracoes = () => navigate("/socialmidia/configuracoes");
  const [railHovered, setRailHovered] = useState(false);
  // Tocou num item no tablet: a tela troca e o menu aberto por cima fecha.
  useEffect(() => { setRailHovered(false); }, [location.pathname]);
  /* SEM PRETO NA SOCIAL MÍDIA (Walter, 01/12/2026: "quase todos pretos do
     sistema para visao social media" não combinam). Marca o <html> e guarda a
     cor da tela (--ctx-*): o index.css troca todo "selecionado" preto (aba,
     filtro, pílula) pela cor clara do módulo, também nas janelas abertas por
     cima, que moram fora deste layout. Sai ao deixar a social mídia. */
  useEffect(() => {
    const raiz = document.documentElement;
    const t = TOM[tomDaRota(location.pathname)];
    raiz.dataset.visualSm = "";
    raiz.style.setProperty("--ctx-forte", t.forte);
    raiz.style.setProperty("--ctx-claro", t.claro);
    return () => {
      delete raiz.dataset.visualSm;
      raiz.style.removeProperty("--ctx-forte");
      raiz.style.removeProperty("--ctx-claro");
    };
  }, [location.pathname]);
  const [selectedModule, setSelectedModule] = useState<ModuleWithStatus | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  useTravarRolagem(moreOpen);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  // Tema: managers agora escolhem o próprio accent (igual usuário normal). Sem trava de roxo.
  useEffect(() => {
    // Modo (sistema, claro, escuro) é da pessoa, vem do PRÓPRIO perfil, mesmo
    // gerenciando cliente (Walter, 29/11/2026).
    receberModoDoPerfil((profile as { theme_mode?: string | null } | null | undefined)?.theme_mode);
    if (profile?.theme_preset) {
      applyTheme(profile.theme_preset, profile.theme_accent || "#EA4918");
    }
    applySidebarColor(profile?.theme_sidebar || null);
    applyHero((profile as { theme_hero?: string | null } | null | undefined)?.theme_hero ?? null);
    if (profile?.theme_font) applyThemeFont(profile.theme_font);
  }, [profile]);


  const isActive = (to: string) =>
    to === "/socialmidia/dashboard"
      ? location.pathname === to || location.pathname === "/socialmidia"
      : location.pathname.startsWith(to);

  const openModule = (m: ModuleWithStatus) => {
    const active = m.status === "active" || m.status === "past_due";
    const route = MODULE_ROUTE[m.code];
    if (active && route) navigate(route);
    else setSelectedModule(m);
  };

  const handleSignOut = async () => { await signOut(); navigate("/"); };
  const comunidade = useAbrirComunidade();
  // O Indique e ganhe já mostra as comissões de quem é parceira aprovada.
  const onNavComissoes = () => navigate("/socialmidia/parceria");

  // Item do rail flutuante. Expande com o nome quando o rail está em hover.
  const railNode = (
    Icon: LucideIcon,
    label: string,
    opts: { active?: boolean; onClick: () => void; corner?: ReactNode; tipBadge?: ReactNode; dataTour?: string; verde?: boolean; tom?: Tom },
  ) => (
    <button
      key={label}
      type="button"
      onClick={opts.onClick}
      aria-label={label}
      data-tour={opts.dataTour}
      style={opts.tom && opts.active ? tomVars(opts.tom) : undefined}
      className={cn(
        "relative flex h-10 w-full items-center rounded-2xl transition-colors",
        railHovered ? "gap-3 px-2.5 justify-start" : "justify-center",
        opts.verde
          ? "bg-[#D9F2E0] text-[#0A0A0A] ring-2 ring-inset ring-[#01A652] hover:brightness-[0.98]"
          : opts.active
          // Item ativo na cor clara do próprio módulo, texto escuro e o
          // quadradinho na cor cheia (Walter, 01/12/2026: o preto "não tá legal").
          ? (opts.tom ? "item-ativo-tom" : "bg-primary/15 text-primary")
          : opts.tom ? "text-[hsl(var(--sidebar-foreground))] hover:bg-muted" : "text-[hsl(var(--sidebar-foreground))] hover:bg-primary/10 hover:text-primary",
        opts.tom && "h-[42px]",
      )}
    >
      {/* Ícone no quadradinho com a cor da área (visual criador, Walter,
          01/12/2026). Itens sem tom (Comunidade e o rodapé) seguem soltos. */}
      {opts.tom ? (
        <span className="relative shrink-0">
          <IconeTom tom={opts.tom} ativo={opts.active}><Icon className="h-4 w-4" /></IconeTom>
          {opts.corner}
        </span>
      ) : (
        <span className="relative grid h-6 w-6 shrink-0 place-items-center">
          <Icon className="h-[18px] w-[18px]" />
          {opts.corner}
        </span>
      )}
      {railHovered && (
        <span className={cn("flex min-w-0 flex-1 items-center gap-2 overflow-hidden whitespace-nowrap text-sm font-body", opts.tom ? "font-extrabold" : "font-medium")}>
          <span className="truncate">{label}</span>{opts.tipBadge}
        </span>
      )}
      {opts.active && !railHovered && !opts.tom && <span className="absolute -left-2 top-1/2 h-4 w-1 -translate-y-1/2 rounded bg-primary" />}
    </button>
  );

  // ATENÇÃO: todo hook precisa ficar ACIMA das guardas abaixo (os returns de
  // LoadingScreen/Navigate). Hook chamado depois de um return condicional roda
  // em um render e não roda no outro, e o React derruba a tela com o erro #310.
  const { overview } = useManagerApprovalOverview();
  // O parceiro (designer/editor/copy) usa ESTA mesma casca: a área dele é uma
  // seção do menu, não outro mundo (toque do Walter, 31/08: "ele já está no
  // modo gestão, só que para parceiros"). Fila alimenta o badge vermelho.
  const { data: souParceiro, isFetched: parceiroConferido } = useSouParceiro();
  const { data: filaParceiro = [] } = useFilaDoParceiro();
  /* DEMANDAS À VISTA (Walter, 19/10/2026: "precisa ficar mais visível").
     Atrasada = prazo antes de hoje (fuso BR). Vermelho = atrasadas, roxo = abertas. */
  const hojeDemandas = hojeBR();
  const atrasadasParceiro = filaParceiro.filter((c) => !!c.prazo_producao && c.prazo_producao < hojeDemandas).length;
  const atalhoMeuCria = useAtalhoMeuCria();
  /* ENTREGAS À VISTA NO DOCK (Walter, 29/11/2026; fase 3 do plano): a revisão da
     equipe agora mora na central de Aprovações, então o "Aprov." do dock mostra
     quantas entregas esperam ela. Sem parceiros na equipe, as peças nem são buscadas. */
  const { praRevisar: entregasPraRevisar } = useEntregasPraRevisar();
  // VOLTA DO STRIPE (auditoria 07/09): a compra de módulo devolvia pra
  // /app/modulos, uma tela da área de criador. O parceiro puro nem chega lá
  // (é redirecionado) e perdia o "contratado!". Agora o Stripe volta pra cá,
  // avisa e recarrega os módulos, então o rail completo aparece sem F5.
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const criandoNaTela = useCriandoNaTela();
  const visaoGeral = searchParams.get("view") === "overview";
  const alternarVisaoGeral = () => {
    const next = new URLSearchParams(searchParams);
    if (visaoGeral) next.delete("view"); else next.set("view", "overview");
    setSearchParams(next, { replace: true });
  };
  useEffect(() => {
    const c = searchParams.get("checkout");
    if (!c) return;
    if (c === "success") {
      toast.success("Módulo contratado! Pode levar alguns segundos pra liberar.");
      void queryClient.invalidateQueries({ queryKey: ["modules"] });
      setTimeout(() => void queryClient.invalidateQueries({ queryKey: ["modules"] }), 8000);
    } else if (c === "cancel") toast("Checkout cancelado.");
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams, queryClient]);
  /* PARCEIRO "PURO" (pedido do Walter, 31/08: "menu lateral infinito, lapidar").
     Quem só produz pras agências (designer/filmmaker) não tem operação própria:
     nenhum módulo ativo, nenhuma conta gerenciada, não é colaborador. Pra essa
     pessoa o rail vira a BANCADA dela (Início, fila, entregues, marcas,
     comissões) e os módulos viram UMA entrada só, em vez da fileira de cadeados.
     No dia em que ela ativar qualquer módulo, o rail completo volta sozinho. */
  const temModuloAtivo = modules.some((m) => m.status === "active" || m.status === "past_due");
  const parceiroPuro = !!souParceiro && !temModuloAtivo && !hasManagedAccounts && !isCollaborator && !actingAsTeam;
  /* PAPEL DECIDIDO (tour do prestador, 27/11/2026). Até as consultas voltarem,
     parceiroPuro é falso e o Início mostra a home da social mídia por um
     instante. O tour escolhia o roteiro nesse instante e o prestador ganhava o
     tour da social mídia. O tour espera este marcador antes de escolher. */
  const papelDefinido = parceiroConferido && !modulosCarregando && !accountsLoading && !teamLoading;
  /* Vídeo do "?" só da trilha de quem está vendo: o prestador recebia o vídeo
     do Início da social mídia, que nem abria na tela Tutoriais dele. */
  const trilhasDoVideo: Trilha[] = parceiroPuro ? ["parceiro"] : souParceiro ? ["social_midia", "parceiro"] : ["social_midia"];
  /* CRIAKUT: a comunidade (achar e contratar gente). Só pra quem tem acesso. */
  const { temAcesso: temCriakut } = useAcessoCriakut();
  const travados = overview.reduce((s, r) => s + (r.pendentes ?? 0), 0);
  // Bolinha com número no ícone do app (PWA instalado). A pessoa bate o olho na
  // tela do celular e vê "3 posts esperando o cliente", sem abrir nada.
  useEffect(() => { definirBadge(travados); }, [travados]);

  // Guards
  // No F5 o profile chega ANTES das contas (managed/time). Se a gente decidisse o
  // redirect agora, hasManagedAccounts/actingAsTeam ainda seriam false e o gestor
  // seria jogado pro /app (e de lá pro dashboard), perdendo a rota do cliente.
  // Então esperamos as contas carregarem antes de decidir quem pode ver o hub.
  if (isLoading || accountsLoading || teamLoading) return <LoadingScreen />;
  if (profile?.must_change_password === true) return <Navigate to="/app/trocar-senha" replace />;
  // criadores (não-manager) não entram no hub, exceto quem gerencia contas ou é
  // colaborador de alguma agência (a conta de time é restaurada só no próximo render).
  if (profile && profile.account_type !== "manager" && !hasManagedAccounts && !actingAsTeam && !isCollaborator && !souParceiro) return <Navigate to="/app" replace />;

  const ctx: ManagerOutletContext = { openModule, openSettings: abrirConfiguracoes, parceiroPuro };

  // ═══ FAIXA DO TOPO ═══
  // Antes ela repetia "Bom dia, Gabriela" a MESMA saudação que já está no card
  // logo abaixo. Era um espaço órfão: nas outras telas a faixa mostra o nome do
  // módulo, e no dashboard não havia nada pra mostrar, então enfiaram a saudação.
  //
  // Agora a faixa é sempre CONTEXTO: onde você está (nome do módulo) ou, no
  // dashboard, o dia de hoje e a única coisa que está te travando. A saudação
  // fica só no card, que é onde ela tem companhia (foto, números, atalhos).
  const isDash = location.pathname === "/socialmidia" || location.pathname === "/socialmidia/dashboard";

  const firstName = (profile?.name ?? "").trim().split(" ")[0] || "você";

  const hoje = new Date();
  const dataHoje = hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const dataCap = dataHoje.charAt(0).toUpperCase() + dataHoje.slice(1);

  /* FAIXA DO MÓDULO (visual criador, Walter, 01/12/2026, mockup aprovado).
     Toda tela da social mídia abre com a faixa grande na cor da área. As telas
     que já escrevem o próprio título (Início, Clientes e a ficha, Agenda, Radar,
     ficha do CRM, Aprovações, Contas, Comissões, Indique, Configurações e os
     módulos com ModuleHero: Cria Post, Gestão, Caixa, Equipe, Tutoriais) pintam
     a faixa delas; nas outras, o layout pinta com o nome da tela. O Criakut
     segue com a faixa própria dele. */
  const p = location.pathname;
  const naCriakut = p.startsWith("/socialmidia/criakut");
  const paginaComFaixaPropria = isDash || naCriakut
    || /^\/socialmidia\/(clientes|agenda|hubcria|aprovacoes|contas|comissoes|parceria|configuracoes|criapost|criacrm|criacaixa|equipe|tutoriais)(\/|$)/.test(p)
    || /^\/socialmidia\/criacrm\/[^/]+/.test(p);
  const tomDaTela = tomDaRota(p);

  const heroTitle = isDash
    ? dataCap
    : location.pathname.startsWith("/socialmidia/criakut") ? <TituloCriakut />
    : (Object.entries(HERO_TITLES).find(([k]) => location.pathname.startsWith(k))?.[1] ?? "Gestão");

  // A linha de cima (eyebrow): o alarme. Se não tem nada travado, fica quieta.
  // Colaboradora na conta da agência: nada de alarme de posts (ela pode nem ter
  // o Cria Post liberado e o número confundia, 28/09).
  const heroEyebrow = isDash && !actingAsTeam
    ? (travados > 0
        ? `${travados} ${travados === 1 ? "post aguardando" : "posts aguardando"} o cliente`
        : "Nada travado por aqui")
    : undefined;
  const avatarNode = isDash ? (
    <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-white/40 bg-white/20 font-display font-bold text-white shadow-sm">
      {profile?.avatar_url
        ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
        : firstName.charAt(0).toUpperCase()}
    </div>
  ) : null;

  return (
    <VideoPublicConfirmProvider>
    <TourProvider>
    <div className="min-h-screen app-canvas relative" data-visual="criador" data-parceiro-puro={parceiroPuro ? "" : undefined} data-papel-definido={papelDefinido ? "" : undefined} style={{ ["--active-font-display" as string]: "'Bricolage Grotesque', 'Plus Jakarta Sans', sans-serif" }}>
      <BgShapes styleKey={(profile as { theme_bg?: string | null } | null | undefined)?.theme_bg} />
      {/* Rail flutuante (desktop), expande no hover mostrando os nomes */}
      {/* Tablet: aberto por cima, com fundo que fecha ao tocar (29/11/2026). */}
      {railHovered && (
        <div aria-hidden className="fixed inset-0 z-30 hidden bg-foreground/20 md:block xl:hidden" onClick={() => setRailHovered(false)} />
      )}
      <nav
        onMouseEnter={() => setRailHovered(true)}
        onMouseLeave={() => setRailHovered(false)}
        className={cn(
          "fixed left-3 xl:left-5 top-[calc(50%+0.75rem)] z-40 hidden max-h-[calc(100vh-2.5rem)] supports-[height:100dvh]:max-h-[calc(100dvh-2.5rem)] -translate-y-1/2 flex-col overflow-hidden rounded-[24px] border border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-background))] py-2.5 shadow-[0_22px_60px_-22px_rgba(35,25,70,0.3)] backdrop-blur-xl transition-[width] duration-200 md:flex",
          railHovered ? "w-[240px] items-stretch" : "w-[64px] items-stretch",
        )}
      >
        <div className={cn("mx-2 mb-2 flex shrink-0 items-center gap-2", railHovered ? "px-1" : "justify-center")}>
          {railHovered ? <Logo pequeno className="h-7 w-auto" /> : <Logo icon pequeno className="h-[38px] w-[38px] rounded-[12px]" />}
        </div>
        {/* MIOLO QUE ROLA (Walter, 06/10/2026). No iPad deitado a tela tem
            ~740px úteis e o rail passou disso: centralizado, cortava em cima e
            embaixo sem rolar. Agora o cartão tem teto na altura visível (dvh,
            que desconta as barras do Safari) e só o miolo rola. O px-2 mora
            aqui dentro pra marca de "ativo" (-left-2) não ser cortada. */}
        <div className="cria-rail-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-2">
        <div className="flex w-full flex-col items-stretch gap-1">
          {railHovered && <p className="px-2 pt-1 text-[0.625rem] font-semibold uppercase tracking-wider text-muted-foreground">Dia a dia</p>}
          {railNode(Home, "Início", { active: isActive("/socialmidia/dashboard"), onClick: () => navigate("/socialmidia/dashboard"), tom: "laranja" })}
          {/* MINHAS DEMANDAS no topo (19/10/2026, mockup aprovado). Antes ficava
              no bloco "Parceiro" lá embaixo e só se lia passando o mouse. */}
          {souParceiro && (
            <button
              key="minhas-demandas"
              type="button"
              onClick={() => navigate("/socialmidia/demandas")}
              aria-label={`Minhas demandas${atrasadasParceiro ? `, ${atrasadasParceiro} atrasada(s)` : ""}`}
              title={!railHovered ? "Minhas demandas" : undefined}
              className={cn(
                "relative flex min-h-10 w-full items-center rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-pink-50 text-foreground transition-colors hover:from-violet-100 hover:to-pink-100",
                railHovered ? "gap-3 px-2.5 py-1.5 justify-start" : "justify-center py-2",
                isActive("/socialmidia/demandas") && "ring-2 ring-violet-300",
              )}
            >
              <span className="relative grid h-6 w-6 shrink-0 place-items-center text-violet-600">
                <Briefcase className="h-[18px] w-[18px]" />
                {!railHovered && filaParceiro.length > 0 && (
                  <span className={cn("absolute -right-2.5 -top-2 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[0.625rem] font-bold text-white ring-2 ring-[hsl(var(--sidebar-background))]",
                    atrasadasParceiro > 0 ? "bg-red-600" : "bg-violet-600")}>
                    {atrasadasParceiro > 0 ? atrasadasParceiro : filaParceiro.length}
                  </span>
                )}
              </span>
              {railHovered && (
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="truncate text-sm font-body font-bold">Minhas demandas</span>
                  <span className="ml-auto flex shrink-0 gap-1">
                    {atrasadasParceiro > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-[0.65625rem] font-bold text-white" title="atrasadas">{atrasadasParceiro}</span>}
                    {filaParceiro.length > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-violet-600 px-1.5 text-[0.65625rem] font-bold text-white" title="abertas">{filaParceiro.length}</span>}
                  </span>
                </span>
              )}
            </button>
          )}
          {/* MEU CRIA (18/10/2026): atalho pro lado criador, só com plano ou teste valendo. */}
          {atalhoMeuCria && (
            <button
              key="meu-cria"
              type="button"
              onClick={atalhoMeuCria.abrir}
              aria-label="Meu Cria"
              title={!railHovered ? "Meu Cria" : undefined}
              className={cn(
                "relative flex h-10 w-full items-center rounded-2xl bg-gradient-to-r from-primary/10 to-pink-500/10 text-[hsl(var(--sidebar-foreground))] transition-colors hover:from-primary/15 hover:to-pink-500/15",
                railHovered ? "gap-3 px-2.5 justify-start" : "justify-center",
              )}
            >
              <span className="relative grid h-6 w-6 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-primary via-pink-500 to-violet-500 font-display text-[0.6875rem] font-extrabold text-white">
                {(atalhoMeuCria.nome.trim().charAt(0) || "C").toUpperCase()}
                {atalhoMeuCria.avatar && (
                  <img src={atalhoMeuCria.avatar} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute inset-0 h-full w-full object-cover" />
                )}
              </span>
              {railHovered && (
                <span className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden whitespace-nowrap text-sm font-body font-medium">
                  <span className="truncate">Meu Cria</span>
                  <span className={cn("ml-auto shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-extrabold",
                    atalhoMeuCria.pilula.pago ? "bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white" : "bg-primary/12 text-primary")}>
                    {atalhoMeuCria.pilula.texto}
                  </span>
                </span>
              )}
            </button>
          )}
          {/* VISÃO AMPLA DO PARCEIRO (Walter, 18/10/2026, mockup aprovado). Antes
             o parceiro puro não via Clientes, Agenda nem Aprovações (31/08: "menu
             infinito"). Agora a designer também atende cliente próprio e tem o
             Meu perfil: uma conta, dois papéis. A bancada dela vira a seção
             "Parceiro" logo abaixo. A home continua a dela (ParceiroHome). */}
          {canClients && railNode(Contact, "Clientes", { active: isActive("/socialmidia/clientes"), onClick: () => navigate("/socialmidia/clientes"), tom: "rosa" })}
          {canAgenda && railNode(CalendarDays, "Agenda", { active: isActive("/socialmidia/agenda"), onClick: () => navigate("/socialmidia/agenda"), tom: "azul" })}
          {/* Cria Captação NÃO é mais item fixo: virou módulo pago e entra na
              seção "Módulos" abaixo (pelo loop de `modules`), com cadeado/preço
              pra quem não tem e ponto verde pra quem ativou. */}
          {/* Contador amarelo (01/12/2026): o mesmo número do "Aprov." do dock. */}
          {railNode(ListChecks, "Aprovações", {
            active: isActive("/socialmidia/aprovacoes"),
            onClick: () => navigate("/socialmidia/aprovacoes"),
            tom: "amarelo",
            corner: !railHovered && entregasPraRevisar.length > 0
              ? <span className="absolute -right-2 -top-1.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-[#FFCF03] px-1 text-[0.59375rem] font-extrabold text-[#0A0A0A]">{entregasPraRevisar.length}</span>
              : undefined,
            tipBadge: entregasPraRevisar.length > 0
              ? <span className="ml-auto rounded-full bg-[#FFCF03] px-2 py-0.5 text-[0.6875rem] font-extrabold text-[#0A0A0A]">{entregasPraRevisar.length}</span>
              : undefined,
          })}
          {/* CRIAKUT MAIS VISÍVEL (Walter, 18/10/2026). Morava no meio de
             "Negócio". Subiu pra cá. Pro parceiro, que é quem mais ganha sendo
             achado, vira um cartão em destaque com o menu aberto (e bolinha com
             o menu fechado). Pra social mídia, item normal: "não precisa dar
             tanta ênfase". Continua valendo só pra quem tem acesso. */}
          {temCriakut && (souParceiro && railHovered ? (
            <button
              key="criakut-destaque"
              type="button"
              onClick={() => navigate("/socialmidia/criakut")}
              className={cn(
                "my-1 w-full rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 to-pink-500/10 p-3 text-left transition-colors hover:from-primary/15 hover:to-pink-500/15",
                isActive("/socialmidia/criakut") && "ring-2 ring-primary/40",
              )}
            >
              <span className="block font-display text-[0.9375rem] font-bold leading-tight text-foreground">Criakut</span>
              <span className="mt-0.5 block font-body text-[0.71875rem] leading-snug text-muted-foreground">Ache social mídia, designer, editor e filmmaker. E seja achado.</span>
              <span className="mt-2 inline-flex rounded-full bg-primary px-2.5 py-0.5 font-body text-[0.6875rem] font-bold text-primary-foreground">Abrir comunidade</span>
            </button>
          ) : railNode(UsersRound, "Criakut", {
            tom: "areia",
            active: isActive("/socialmidia/criakut"),
            onClick: () => navigate("/socialmidia/criakut"),
            corner: souParceiro ? <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-pink-500 ring-2 ring-[hsl(var(--sidebar-background))]" /> : undefined,
          }))}
          {/* ── PARCEIRO: quem produz pras agências tem a fila AQUI dentro,
              na mesma casca da própria operação. Uma conta, dois papéis. ── */}
          {souParceiro && railHovered && <p className="px-2 pt-2 text-[0.625rem] font-semibold uppercase tracking-wider text-muted-foreground">Parceiro</p>}
          {souParceiro && railNode(CalendarCheck, "Minha agenda", { active: isActive("/socialmidia/minha-agenda"), onClick: () => navigate("/socialmidia/minha-agenda"), tom: "azul" })}
          {souParceiro && railNode(PackageCheck, "Entregues", { active: isActive("/socialmidia/entregues"), onClick: () => navigate("/socialmidia/entregues"), tom: "verde" })}
          {souParceiro && railNode(FileText, "Extrato do mês", { active: isActive("/socialmidia/extrato"), onClick: () => navigate("/socialmidia/extrato"), tom: "areia" })}
          {souParceiro && railNode(Layers, "Marcas que atendo", { active: isActive("/socialmidia/marcas"), onClick: () => navigate("/socialmidia/marcas"), tom: "rosa" })}
          {/* Meus cachês mora na bancada (antes ficava em "Negócio"): é o
             dinheiro do trabalho de parceiro, junto do extrato. */}
          {souParceiro && railNode(DollarSign, "Meus cachês", {
            tom: "verde",
            active: isActive("/socialmidia/caches"),
            onClick: () => navigate("/socialmidia/caches"),
          })}
          {railHovered && (modules.length > 0 || hasHubCria) && <p className="px-2 pt-2 text-[0.625rem] font-semibold uppercase tracking-wider text-muted-foreground">Módulos</p>}
          {/* O PARCEIRO VÊ CADA MÓDULO NO MENU (Walter, 09/09/2026). Antes ele
             tinha UMA porta ("Módulos do Cria") que levava pra vitrine na home,
             pra não enfileirar cadeados. Só que assim os módulos existiam só
             como card no rodapé de uma página: ninguém descobre um produto que
             mora escondido. Agora cada um é um item, com o cadeado, e o clique
             abre a mesma apresentação com preço que o resto do app usa. Quem
             assina, o item vira destino de verdade. */}
          {modules
            // hub_extra é PACOTE DE CRÉDITO, não é módulo nem destino: ele não
            // pode virar item de menu (a pessoa clica esperando abrir algo).
            .filter((m) => m.code !== "hub_extra")
            .map((m) => {
            const Icon = (MODULE_ICON[m.code] ?? Boxes) as LucideIcon;
            const active = m.status === "active" || m.status === "past_due";
            const route = MODULE_ROUTE[m.code];
            const corner = active
              ? <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-[hsl(var(--sidebar-background))]" />
              : (
                // Selinho de cadeado com fundo sólido (espelha a bolinha verde do
                // ativo): o ícone solto cinza-claro parecia bug de renderização.
                <span className="absolute right-0 top-0 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-foreground/75 ring-2 ring-[hsl(var(--sidebar-background))]">
                  <Lock className="h-2 w-2 text-background" strokeWidth={3} />
                </span>
              );
            const tipBadge = (
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold",
                active ? "bg-emerald-500/12 text-emerald-600 ring-1 ring-inset ring-emerald-500/25" : m.coming_soon ? "bg-foreground/[0.07] text-muted-foreground" : "bg-primary/12 text-primary ring-1 ring-inset ring-primary/20")}>
                {active && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                {active ? "Ativo" : m.coming_soon ? "Em breve" : brl(m.price_cents)}
              </span>
            );
            return railNode(Icon, m.name, { active: !!route && isActive(route), onClick: () => openModule(m), corner, tipBadge, tom: TOM_DO_MODULO[m.code] ?? "areia" });
          })}
          <div className="my-2 h-px w-full bg-border" />
          {railHovered && <p className="px-2 pb-0.5 text-[0.625rem] font-semibold uppercase tracking-wider text-muted-foreground">Negócio</p>}
          {veEquipe && !parceiroPuro && railNode(UserPlus, "Equipe", { active: isActive("/socialmidia/equipe"), onClick: () => navigate("/socialmidia/equipe"), tom: "lilas" })}
          {/* Parceiro puro: do bloco Negócio só as Comissões interessam
             (Relatório/Parceria/Contas são coisa de quem tem operação). */}
          {/* Comissões é o programa de AFILIADO (cupom Stripe), não o cachê do
             parceiro. O item "Meus cachês" apontava pra MESMA tela de "Marcas
             que atendo", com active:false: dois itens abrindo a mesma coisa e
             nenhum acendendo (Walter, 09/09/2026). Agora vai com âncora, a
             tela rola até o bloco de cachês e o item acende. */}
          {/* O ITEM SUMIA NA HORA DE PAGAR (Walter, 14/09/2026). Isto aqui era
             `parceiroPuro &&`, ou seja: o parceiro perdia o acesso ao que tem a
             receber no instante em que assinava qualquer módulo do Cria. A tela
             do dinheiro dele é de QUEM É PARCEIRO, não de quem não comprou
             nada. Agora acompanha `souParceiro`, igual aos outros três itens da
             seção (demandas, entregues, marcas). */}
          {/* PARCERIA e LIXEIRA faltavam pro parceiro (Walter, 09/09/2026).
             Indicar o CRIA e ganhar comissão vale pra ele igual, e apagar sem
             ter como recuperar é o tipo de porta que não pode faltar. */}
          {BUSINESS_NAV.map((n) => {
            const onClick = () => navigate(n.to);
            return railNode(n.icon as LucideIcon, n.label, { active: isActive(n.to), onClick, tom: tomDaRota(n.to) });
          })}
        </div>
        <div className="flex-1" />
        <div className="my-2 h-px w-full bg-border" />
        <div className="flex w-full flex-col items-stretch gap-1">
          {/* COMUNIDADE fixa no rodapé do menu (mockup aprovado 19/11/2026). */}
          {comunidade.url && railNode(IconeComunidade as unknown as LucideIcon, "Comunidade", { onClick: comunidade.abrir, verde: true })}
          {/* Conector do Cria (Walter, 24/12/2026): vale pra dona, equipe e parceiro. */}
          {railNode(Bot, "Cria na sua IA", { active: isActive("/socialmidia/conectar-ia"), onClick: () => navigate("/socialmidia/conectar-ia"), tom: "lilas" })}
          {railNode(PlayCircle, "Tutoriais", { active: isActive("/socialmidia/tutoriais"), onClick: () => navigate("/socialmidia/tutoriais") })}
          {railNode(Trash2, "Lixeira", { active: isActive("/socialmidia/lixeira"), onClick: () => navigate("/socialmidia/lixeira") })}
          {railNode(SettingsIcon, "Configurações", { active: isActive("/socialmidia/configuracoes"), onClick: abrirConfiguracoes, dataTour: "nav-config" })}
          {railNode(LogOut, "Sair", { onClick: handleSignOut })}
        </div>
        </div>
      </nav>

      {/* Tablet (768 a 1279): rail fino e menos recuo (29/11/2026). */}
      <div className="flex min-h-screen flex-col md:pl-[88px] xl:pl-[104px]">
        {/* HeroBand (desktop), sangra full-width por trás do rail */}
        <div className="hidden md:block md:-ml-[88px] md:w-[calc(100%+88px)] xl:-ml-[104px] xl:w-[calc(100%+104px)]">
          {/* Fora do Início e do Criakut o nome da tela mora na faixa do módulo,
              logo abaixo; aqui ele fica só pro leitor de tela. */}
          <HeroBand eyebrow={heroEyebrow} title={isDash || naCriakut ? heroTitle : <span className="sr-only">{heroTitle}</span>} avatar={avatarNode}>
            {/* Indique e ganhe: sempre visível. Parceira vai direto pras comissões. */}
            <button type="button" onClick={onNavComissoes}
              title={isPartner ? "Ver suas comissões" : "Indique o CRIA e ganhe comissão recorrente"}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-body font-semibold text-white backdrop-blur transition-colors hover:bg-white/25">
              <Gift className="h-3.5 w-3.5" /> Indique e ganhe
            </button>
            {/* Suas contas (minha, equipes, conta de criadora). Some sozinho
                quando não há pra onde trocar nem conta pra ligar. */}
            <AccountSwitcher hero />
            <div className="flex items-center gap-2 rounded-2xl bg-white/15 px-2 py-1 backdrop-blur">
              <GlobalSearch />
              {canClients && <ClientSwitcher />}
              <HelpButton light trilhas={trilhasDoVideo} />
              <FeedbackButton origin="gestor" />
              <NotificationsBell />
            </div>
          </HeroBand>
        </div>

        {/* HEADER MOBILE DA SOCIAL MÍDIA não existia.
            O sino de notificações morava SÓ dentro da HeroBand, que é `hidden md:block`.
            Ou seja: no celular, o gestor não tinha como ver notificação nenhuma -
            nem aprovação de cliente, nem lead. Todo o sistema de push apontava pra
            uma tela que ele não conseguia abrir.
            Mesma estrutura do lado do criador: 2 à esquerda, logo no centro, 2 à direita. */}
        <header
          className="min-h-14 sticky top-[var(--topo-app)] z-40 grid grid-cols-[1fr_auto_1fr] items-center px-3 bg-background border-b border-border md:hidden"
        >
          <div className="flex items-center gap-0.5 justify-self-start">
            <GlobalSearch />
            <HelpButton trilhas={trilhasDoVideo} />
            {/* Enviar feedback também no celular (antes só existia na HeroBand
                do desktop, então o gestor mobile não tinha o botão). */}
            <FeedbackButton origin="gestor" />
          </div>

          {/* A logo central sobe a página atual pro topo (não navega pra home).
              Selo em vez da marca escrita, mesmo motivo do topo do criador: o
              traço fino some quando a assinatura é desenhada com 24px. */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex items-center justify-self-center px-2"
            aria-label="Subir ao topo"
          >
            <Logo icon pequeno className="h-8 w-8" />
          </button>

          <div className="flex items-center gap-0.5 justify-self-end">
            {canClients && <ClientSwitcher />}
            <NotificationsBell />
            {/* A foto no lugar da engrenagem (Walter, 29/12/2026, troca de conta no
                padrão do Instagram): com uma conta só leva pras Configurações; com
                mais de uma (Kollab, conta de criadora) abre "Suas contas". */}
            <FotoQueTrocaConta onConfiguracoes={abrirConfiguracoes} label="Configurações">
              <Avatar className="h-8 w-8">
                <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="bg-primary font-display text-sm font-bold text-primary-foreground">
                  {firstName.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </FotoQueTrocaConta>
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
        {/* 26/09/2026: some onde a própria tela já escreve o título grande
            (Início com a saudação, Clientes e a ficha, Agenda, Radar, ficha do
            CRM). Nas outras continua, porque elas não têm nome próprio. */}
        {/* 01/12/2026: nas outras telas o nome foi pra faixa do módulo, que
            aparece no celular e no computador. A versão magra fica no Criakut. */}
        {naCriakut && (
          <div className="md:hidden px-4 py-2.5 bg-background border-b border-border">
            <h1 className="font-display font-extrabold text-[1.0625rem] text-foreground leading-tight truncate">
              {heroTitle}
            </h1>
          </div>
        )}

        {/* max-w-6xl (1152px) deixava metade da tela vazia num monitor grande e o
            conteúdo espremido numa coluna no meio. 1600px usa a tela de trabalho
            de verdade; acima disso o texto ficaria longo demais pra ler. */}
        <main className="relative z-[1] flex-1 px-4 py-7 pb-[96px] sm:px-8 sm:py-10 md:pb-10 overflow-x-hidden">
          <div className="mx-auto w-full max-w-[1600px]">
            <FaixaConfirmarEmail semMargem />
            {/* Comunidade só no Início (Walter, 23/11/2026). */}
            {isDash && <FaixaComunidade semMargem />}
            <BroadcastBanner audience="social" />
            <NotificationNudge />
            {!paginaComFaixaPropria && (
              <FaixaModulo tom={tomDaTela} claro={tomDaTela === "areia" || tomDaTela === "amarelo"} titulo={heroTitle} className="mb-5 sm:mb-6" />
            )}
            <Suspense fallback={<LoadingScreen compact />}>
              <Outlet context={ctx} />
            </Suspense>
            {isDash && <FaixaComunidade lugar="rodape" />}
          </div>
        </main>
      </div>

      {/* Dock flutuante mobile, estilo pessoa física */}
      {(() => {
        /* DOCK NO VISUAL CRIADOR (Walter, 01/12/2026, mockup aprovado): mesmo
           item e mesma ordem, ícone no quadradinho com a cor da área, item
           ativo na cor clara do módulo (o preto saiu, Walter 01/12/2026) e
           contador amarelo (vermelho segue pra atrasada). */
        const dockItem = (active: boolean, Icon: typeof Home, label: string, onClick: () => void, badge?: { n: number; vermelho: boolean }, tom: Tom = "areia") => (
          <button key={label} type="button" onClick={onClick} style={active ? tomVars(tom) : undefined}
            className={cn("relative flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-1 rounded-[18px] px-2 py-1.5 transition-colors",
              active ? "item-ativo-tom" : "text-foreground")}>
            <span className="relative">
              <IconeTom tom={tom} ativo={active} tamanho={28}><Icon className="h-4 w-4" strokeWidth={2} /></IconeTom>
              {badge && badge.n > 0 && (
                <span className={cn("absolute -right-2.5 -top-1.5 grid h-[17px] min-w-[17px] place-items-center rounded-full px-1 text-[0.59375rem] font-extrabold",
                  badge.vermelho ? "bg-red-600 text-white" : "bg-[#FFCF03] text-[#0A0A0A]")}>{badge.n}</span>
              )}
            </span>
            <span className="text-[0.65625rem] font-body font-extrabold leading-none">{label}</span>
          </button>
        );
        // MENU "MAIS" no mesmo padrão do cliente final (BottomBar.tsx):
        // gaveta que sobe do rodapé, com SEÇÕES, uma linha por item, ícone em
        // quadradinho, descrição do que aquilo faz e chevron. A grade de ícones
        // secos que existia aqui não dizia o que cada coisa era.
        const moreSections: { title: string; items: { label: string; desc?: string; icon: LucideIcon; onClick: () => void; ativo?: boolean; tom?: Tom }[] }[] = [
          // Meu Cria em primeiro no celular (mesma regra do rail: só com plano ou teste).
          ...(atalhoMeuCria ? [{
            title: "Meu Cria",
            items: [{ label: "Abrir meu Cria", desc: `O seu lado criador · ${atalhoMeuCria.pilula.texto}`, icon: Sparkles as LucideIcon, onClick: atalhoMeuCria.abrir }],
          }] : []),
          // Criakut subiu pro topo (18/10/2026): mais visível, igual ao rail.
          ...(temCriakut ? [{
            title: "Comunidade",
            items: [{ label: "Criakut", desc: "Ache e contrate social mídia, designer, editor e filmmaker", icon: UsersRound as LucideIcon, tom: "areia" as Tom, onClick: () => navigate("/socialmidia/criakut") }],
          }] : []),
          // Bancada do parceiro no celular: o dock só leva Demandas.
          ...(souParceiro ? [{
            title: "Parceiro",
            items: [
              { label: "Minhas demandas", desc: "O que as agências te pediram", icon: Briefcase as LucideIcon, onClick: () => navigate("/socialmidia/demandas") },
              { label: "Minha agenda", desc: "Prazos de entrega no calendário", icon: CalendarCheck as LucideIcon, onClick: () => navigate("/socialmidia/minha-agenda") },
              { label: "Entregues", desc: "O que você já entregou", icon: PackageCheck as LucideIcon, onClick: () => navigate("/socialmidia/entregues") },
              { label: "Extrato do mês", desc: "Peças e valores do período", icon: FileText as LucideIcon, onClick: () => navigate("/socialmidia/extrato") },
              { label: "Marcas que atendo", desc: "As marcas de cada agência", icon: Layers as LucideIcon, onClick: () => navigate("/socialmidia/marcas") },
              { label: "Meus cachês", desc: "O que você tem a receber, entrega por entrega", icon: DollarSign as LucideIcon, onClick: () => navigate("/socialmidia/caches") },
            ],
          }] : []),
          // Cria Captação saiu do "Dia a dia": agora é módulo pago e aparece na
          // seção "Módulos" (pelo loop de `modules`), igual aos outros.
          {
            title: "Módulos",
            // O parceiro tinha UMA entrada aqui ("Módulos do Cria") que levava
            // pra vitrine na home. Agora vê cada módulo, igual a todo mundo, com
            // o cadeado e a apresentação com preço no clique (Walter, 09/09).
            items: [
              // O CRIA RADAR APARECIA TRÊS VEZES no menu do celular:
              //   1. o módulo hub_cria, vindo do banco;
              //   2. o "Pacote Extra" (hub_extra), que também é uma linha em `modules`
              //      mas ele NÃO é um lugar pra abrir, é um pacote de créditos;
              //   3. um item fixo, escrito na mão logo abaixo.
              // Some com os dois primeiros: o Radar entra uma vez só, no item de baixo,
              // que é o que realmente leva pra tela dele.
              ...modules
                .filter((m) => m.code !== "hub_extra" && !(hasHubCria && m.code === "hub_cria"))
                .map((m) => ({
                  label: m.name,
                  desc: (m.status === "active" || m.status === "past_due") ? "Toque para abrir" : m.coming_soon ? "Em breve" : "Conhecer o módulo",
                  icon: (MODULE_ICON[m.code] ?? Boxes) as LucideIcon,
                  ativo: m.status === "active" || m.status === "past_due",
                  tom: TOM_DO_MODULO[m.code],
                  onClick: () => openModule(m),
                })),
              ...(hasHubCria ? [{ label: "Cria Radar", desc: "Espiar os concorrentes dos seus clientes", icon: Search as LucideIcon, ativo: true, tom: "amarelo" as Tom, onClick: () => navigate("/socialmidia/hubcria") }] : []),
            ],
          },
          {
            title: "Negócio",
            // Visão ampla (18/10/2026): parceiro vê o Negócio inteiro. Os cachês
            // foram pra seção Parceiro. Equipe continua só pra quem opera agência.
            items: [
              ...(veEquipe && !parceiroPuro ? [{ label: "Equipe", desc: actingAsTeam ? "Produção e conversas com parceiros" : "Produção, conversas e pessoas", icon: UserPlus as LucideIcon, tom: "lilas" as Tom, onClick: () => navigate("/socialmidia/equipe") }] : []),
              { label: "Relatório da operação", desc: "Produção, financeiro e carteira no período", icon: BarChart3 as LucideIcon, tom: "verde" as Tom, onClick: () => navigate("/socialmidia/relatorio") },
              { label: souParceiro ? LABELS.indique : "Parceria", desc: "Indique o CRIA e ganhe comissão", icon: Handshake as LucideIcon, tom: "amarelo" as Tom, onClick: () => navigate("/socialmidia/parceria") },
              { label: "Suas contas", desc: "Assentos e clientes do plano", icon: Users as LucideIcon, onClick: () => navigate("/socialmidia/contas") },
            ],
          },
          {
            title: "Sistema",
            items: [
              ...(comunidade.url ? [{ label: "Comunidade do Cria", desc: "Dicas e cupons no WhatsApp", icon: IconeComunidade as unknown as LucideIcon, onClick: comunidade.abrir }] : []),
              { label: "Cria na sua IA", desc: "Seu Cria no ChatGPT e no Claude", icon: Bot as LucideIcon, tom: "lilas" as Tom, onClick: () => navigate("/socialmidia/conectar-ia") },
              { label: "Tutoriais", desc: "Vídeos curtos de cada tela", icon: PlayCircle as LucideIcon, onClick: () => navigate("/socialmidia/tutoriais") },
              { label: "Enviar feedback", desc: "Uma ideia ou um problema no app", icon: MessageSquarePlus as LucideIcon, onClick: () => setFeedbackOpen(true) },
              { label: "Lixeira", desc: "Recuperar o que você excluiu", icon: Trash2 as LucideIcon, onClick: () => navigate("/socialmidia/lixeira") },
              { label: "Configurações", desc: "Perfil, visual e integrações", icon: SettingsIcon as LucideIcon, onClick: abrirConfiguracoes },
            ],
          },
        ];
        return (
          <>
            {moreOpen && (
              <>
                {/* Véu escuro. A faixa de baixo, que ele não alcança no iPhone instalado, ganha um remendo em useTravarRolagem. */}
                <div className="fixed inset-0 z-40 md:hidden bg-foreground/20 backdrop-blur-sm touch-none" onClick={() => setMoreOpen(false)} />
              </>
            )}
            {moreOpen && (
              <div
                className="fixed left-0 right-0 z-40 md:hidden bg-card border-t border-border rounded-t-[28px] shadow-warm-lg overflow-hidden flex flex-col"
                style={{ bottom: 0, maxHeight: "82vh", paddingBottom: "calc(96px + env(safe-area-inset-bottom, 0px))" }}
              >
                <div className="px-5 pt-3 pb-2 shrink-0">
                  <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/25" />
                  <h2 className="text-xl font-display font-extrabold text-foreground">Menu</h2>
                </div>

                {/* min-h-0: sem ele o filho de um flex-col cresce até o tamanho do conteúdo, é
              cortado pelo pai (overflow-hidden) e nunca rola; o dedo então rolava a
              página de trás. overscroll-contain: ao chegar no fim, não passa pra trás. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2">
                  {moreSections.filter((s) => s.items.length > 0).map((sec) => (
                    <div key={sec.title} className="mb-2">
                      <p className="text-[0.6875rem] uppercase tracking-wider font-bold text-muted-foreground/70 px-3 pt-2.5 pb-1">{sec.title}</p>
                      <div className="space-y-0.5">
                        {sec.items.map((item) => (
                          <button key={sec.title + item.label} type="button"
                            onClick={() => { setMoreOpen(false); item.onClick(); }}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl active:bg-muted/60 transition-colors text-left">
                            <IconeTom tom={item.tom ?? "areia"} tamanho={40} className="rounded-xl">
                              <item.icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                            </IconeTom>
                            <div className="min-w-0 flex-1">
                              <span className="block text-[0.9375rem] font-body font-semibold text-foreground truncate">{item.label}</span>
                              {item.desc && <span className="block text-[0.71875rem] font-body text-muted-foreground truncate mt-0.5">{item.desc}</span>}
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground/50 shrink-0" strokeWidth={2} />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}

                  <button type="button" onClick={() => { setMoreOpen(false); handleSignOut(); }}
                    className="mt-2 mb-1 w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl active:bg-destructive/10 transition-colors">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-destructive/10 text-destructive">
                      <LogOut className="h-[18px] w-[18px]" strokeWidth={1.8} />
                    </span>
                    <span className="text-[0.9375rem] font-body font-semibold text-destructive">Sair</span>
                  </button>
                </div>
              </div>
            )}
            <div className="barra-de-baixo fixed bottom-0 left-0 right-0 z-50 md:hidden pointer-events-none"
                 style={{ paddingBottom: "calc(14px + env(safe-area-inset-bottom, 0px))" }}>
              <div className="flex items-center justify-center gap-2.5 px-3 pointer-events-auto">
                <div className="dock-pill flex items-center gap-0.5 rounded-[30px] p-1.5">
                  {dockItem(isActive("/socialmidia/dashboard"), Home, "Início", () => navigate("/socialmidia/dashboard"), undefined, "laranja")}
                  {/* Dock do parceiro (visão ampla, 18/10/2026): clientes dela,
                     a fila de demandas (o que mais usa no celular) e aprovações.
                     O resto da bancada está no menu "Mais", seção Parceiro. */}
                  {souParceiro ? (
                    <>
                      {canClients && dockItem(isActive("/socialmidia/clientes"), Contact, "Clientes", () => navigate("/socialmidia/clientes"), undefined, "rosa")}
                      {dockItem(isActive("/socialmidia/demandas"), Briefcase, "Demandas", () => navigate("/socialmidia/demandas"),
                        { n: atrasadasParceiro > 0 ? atrasadasParceiro : filaParceiro.length, vermelho: atrasadasParceiro > 0 }, "lilas")}
                      {dockItem(isActive("/socialmidia/aprovacoes"), ListChecks, "Aprov.", () => navigate("/socialmidia/aprovacoes"), { n: entregasPraRevisar.length, vermelho: false }, "amarelo")}
                    </>
                  ) : (
                    <>
                      {canClients && dockItem(isActive("/socialmidia/clientes"), Contact, "Clientes", () => navigate("/socialmidia/clientes"), undefined, "rosa")}
                      {canAgenda && dockItem(isActive("/socialmidia/agenda"), CalendarDays, "Agenda", () => navigate("/socialmidia/agenda"), undefined, "azul")}
                      {dockItem(isActive("/socialmidia/aprovacoes"), ListChecks, "Aprov.", () => navigate("/socialmidia/aprovacoes"), { n: entregasPraRevisar.length, vermelho: false }, "amarelo")}
                    </>
                  )}
                </div>
                {/* Visão geral do kanban do cliente (05/11/2026): mesmo botão do
                    dock do criador, só aparece com o Criando aberto no cliente. */}
                {criandoNaTela && (
                  <button type="button" onClick={alternarVisaoGeral} aria-label={visaoGeral ? "Sair da visão geral" : "Visão geral"}
                    className={cn("h-[52px] w-[52px] rounded-full flex items-center justify-center active:scale-95 transition-transform",
                      visaoGeral ? "bg-gradient-to-br from-primary to-pink-400 shadow-lg shadow-primary/30" : "dock-pill")}>
                    {visaoGeral ? <Minimize2 className="h-5 w-5 text-white" strokeWidth={2} />
                                : <Maximize2 className="h-5 w-5 text-muted-foreground" strokeWidth={1.9} />}
                  </button>
                )}
                {/* Hambúrguer, igual ao do cliente final. A seta pra cima sugeria
                    "expandir a tela", não "abrir o menu". */}
                <button type="button" onClick={() => setMoreOpen(!moreOpen)} aria-label="Menu"
                  className="dock-pill h-[52px] w-[52px] rounded-full flex items-center justify-center active:scale-95 transition-transform">
                  <IconeTom tom="areia" ativo={moreOpen} tamanho={32}><Menu className="h-[18px] w-[18px]" strokeWidth={2} /></IconeTom>
                </button>
              </div>
            </div>
          </>
        );
      })()}

      <ModulePopup module={selectedModule} onClose={() => setSelectedModule(null)} />
      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} origin="gestor" />
    </div>
    </TourProvider>
    </VideoPublicConfirmProvider>
  );
}
