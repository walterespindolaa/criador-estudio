import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { BroadcastBanner } from "@/components/BroadcastBanner";
import { FaixaConfirmarEmail } from "@/components/ConfirmarEmailAviso";
import { FaixaComunidade, IconeComunidade, useAbrirComunidade } from "@/components/ComunidadeCria";
import { NotificationNudge } from "@/components/NotificationNudge";
import { FeedbackButton, FeedbackDialog } from "@/components/FeedbackButton";
import {
  Home, Boxes, Briefcase, Handshake, DollarSign, Users, Layers, ListChecks, Gift, PackageCheck, CalendarCheck, FileText,
  Settings as SettingsIcon, LogOut, Lock, Contact, Sparkles, CalendarDays, Trash2, UserPlus, Search, BarChart3, PlayCircle, type LucideIcon, UsersRound, Maximize2, Minimize2, Bot, Building2, MessageCircle, Star, Link2 } from "lucide-react";
import { useCriandoNaTela } from "@/lib/criandoNaTela";
import { useSouParceiroPro } from "@/hooks/useParceiroPro";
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
import { LoadingScreen } from "@/components/shared/LoadingScreen";
import { HeroBand } from "@/components/HeroBand";
import { TituloCriakut } from "@/components/criakut/TituloCriakut";
import { useFilaDoParceiro, useSouParceiro } from "@/hooks/useParceiro";
import { useMensagensPraLer } from "@/hooks/useMensagensParceiro";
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
import { FaixaModulo } from "@/components/visual/Criador";
import { TOM, tomDaRota } from "@/lib/visualCriador";
import { MenuLateral, type ItemDoMenu, type TelaDoMenu } from "@/components/menu/MenuLateral";
import { MenuCelular, type AbaDaBarra, type GrupoDaFolha, type ItemDaFolha } from "@/components/menu/MenuCelular";
import { useMenuFixado } from "@/hooks/useMenuFixado";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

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

// Área "Negócio" do menu (a Equipe entra antes, só pra quem opera agência).
const BUSINESS_NAV = [
  // Relatório GERENCIAL da operação (31/08): produção + financeiro + carteira
  // num período com comparativo. É visão de dona de negócio, então mora aqui.
  { to: "/socialmidia/relatorio", label: "Relatório", icon: BarChart3, desc: "Produção, financeiro e carteira no período" },
  { to: "/socialmidia/parceria", label: LABELS.indique, icon: Handshake, desc: "Indique o CRIA e ganhe comissão" },
  // Comissões saiu do menu (Walter, 19/10/2026): o extrato inteiro já mora
  // dentro do Indique e ganhe. A rota /socialmidia/comissoes continua viva.
  { to: "/socialmidia/contas", label: "Suas contas", icon: Users, desc: "Assentos e clientes do plano" },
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
  "/socialmidia/mensagens": "Mensagens",
  "/socialmidia/minha-agenda": "Minha agenda",
  "/socialmidia/entregues": "Entregues",
  "/socialmidia/extrato": "Extrato do mês",
  "/socialmidia/combinados": "Contratos",
  "/socialmidia/parceiro-pro": "Parceiro Pro",
  "/socialmidia/minha-bio": "Link in Bio",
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
  /* MENU IGUAL AO DO CRIADOR (Walter, 29/12/2026: "verifiquei que o menu do
     criador ta diferente do de social media, tem que padronizar tambem"). Sai
     o menu que abria ao passar o mouse; entra a mesma peça do criador
     (MenuLateral): aberto ou recolhido pelo botão de fixar, e a escolha vale
     pros dois lados (mesma chave no aparelho). */
  const [railPinned, toggleRailPin] = useMenuFixado();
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

  // ATENÇÃO: todo hook precisa ficar ACIMA das guardas abaixo (os returns de
  // LoadingScreen/Navigate). Hook chamado depois de um return condicional roda
  // em um render e não roda no outro, e o React derruba a tela com o erro #310.
  const { overview } = useManagerApprovalOverview();
  // O parceiro (designer/editor/copy) usa ESTA mesma casca: a área dele é uma
  // seção do menu, não outro mundo (toque do Walter, 31/08: "ele já está no
  // modo gestão, só que para parceiros"). Fila alimenta o badge vermelho.
  const { data: souParceiro, isFetched: parceiroConferido } = useSouParceiro();
  // Parceiro Pro (Walter, 31/12/2026): muda o texto da porta do plano e libera o Link in Bio no menu.
  const souPro = useSouParceiroPro() === true;
  const { data: filaParceiro = [] } = useFilaDoParceiro();
  /* MENSAGENS DO PRESTADOR (Walter, 29/12/2026): falas das agências e do
     Criakut que ele ainda não leu. Só consulta pra quem é parceiro. */
  const mensagensPraLer = useMensagensPraLer(!!souParceiro);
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
  /* VOCÊ MAIS USA, TAMBÉM NA SOCIAL MÍDIA (Walter, 29/12/2026: "trazer essas
     atualizações ali do menu ... também para o de social media"). Mesma conta
     do criador (BottomBar): as telas que a pessoa mais abriu em 30 dias, pela
     função meus_modulos_mais_usados. Só busca com o Menu aberto e, se a
     função faltar ou a rede cair, a linha simplesmente não aparece. */
  const { data: telasMaisUsadas } = useQuery<string[]>({
    queryKey: ["menu-mais-usados", profile?.id],
    enabled: moreOpen && !!profile?.id,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      try {
        const { data, error } = await (supabase.rpc as unknown as (fn: string) => PromiseLike<{ data: unknown; error: unknown }>)("meus_modulos_mais_usados");
        return error || !Array.isArray(data) ? [] : (data as unknown[]).map(String);
      } catch { return []; }
    },
  });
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

  /* ═══ O MENU, EM DADOS (Walter, 29/12/2026: "o menu do criador ta diferente
     do de social media, tem que padronizar tambem") ═══
     Antes o menu da social mídia era desenhado aqui dentro, duas vezes (o do
     computador e o do celular), cada um com a própria lista. Agora a casca é a
     mesma do criador (MenuLateral e MenuCelular) e aqui fica UMA lista só, que
     alimenta os dois. O que continua sendo daqui: quais itens, pra quem
     aparecem (módulos liberados por pessoa, parceiro, equipe) e os contadores.
     Nenhuma rota mudou. */
  type Entrada = {
    id: string; label: string; desc?: string; icon: LucideIcon;
    to?: string; onClick?: () => void; ativo?: boolean;
    selo?: ReactNode; canto?: ReactNode; avatar?: ReactNode; dataTour?: string;
    /** Outros nomes pelos quais a pessoa procura a tela na busca do Menu. */
    busca?: string;
  };
  /* BUSCA COM SINÔNIMOS (Walter, 29/12/2026: a busca do menu do criador acha
     "collabs" em Parcerias; aqui "financeiro" tem que achar o Cria Caixa,
     "comissão" o Indique e ganhe, "crm" o Cria Gestão). Sem acento, minúsculo. */
  const SINONIMOS: Record<string, string> = {
    inicio: "home painel dashboard hoje resumo",
    demandas: "fila tarefas pedidos jobs producao",
    "meu-cria": "criador conteudo meu perfil ideias",
    clientes: "carteira marcas contas cliente",
    agenda: "calendario gravacao reuniao prazos cronograma compromissos",
    aprovacoes: "aprovar revisar revisao pendentes aguardando cliente",
    criakut: "comunidade contratar freela vagas anuncio designer editor filmmaker",
    "minha-agenda": "prazos calendario entregas",
    entregues: "entregas feitas historico",
    extrato: "pagamento recebido financeiro mes",
    marcas: "clientes agencias",
    caches: "pagamento dinheiro receber valores cache",
    "modulo-aprovapost_externo": "cria post kanban posts conteudo postagem aprovacao externa",
    "modulo-crm": "crm gestao pipeline funil leads contratos tarefas metas link na bio",
    "modulo-financeiro": "caixa financeiro dinheiro mensalidade cobranca despesas receita imposto terceiros",
    "modulo-cria_captacao": "captacao gravacao filmagem roteiro agendar horario",
    "modulo-hub_cria": "radar hub concorrentes espiar pesquisa referencias",
    equipe: "time colaboradores parceiros convidar designer editor permissoes pessoas producao conversas",
    "/socialmidia/relatorio": "relatorios numeros resultados gerencial operacao",
    "/socialmidia/parceria": "indique ganhe comissao comissoes afiliado cupom indicacao parceria",
    "/socialmidia/contas": "assentos plano clientes extras assinatura pacote",
    "conectar-ia": "chatgpt claude ia conector mcp inteligencia artificial",
    tutoriais: "ajuda videos aprender como usar suporte",
    lixeira: "excluidos apagados recuperar restaurar",
    configuracoes: "perfil visual tema cor senha integracoes instagram ajustes conta",
    "parceiro-pro": "plano assinatura pro selo destaque anuncio pagar cancelar premium",
    "minha-bio": "link in bio linktree portfolio qr code pagina",
  };
  const tela = (id: string, label: string, icon: LucideIcon, to: string, desc?: string, extra?: Partial<Entrada>): Entrada =>
    ({ id, label, icon, to, desc, ativo: isActive(to), busca: SINONIMOS[id], ...extra });
  // Contador no canto do ícone (menu recolhido) e à direita do nome (menu aberto e celular).
  const cantoContador = (n: number, cor: string) => (
    <span className={cn("absolute -right-2.5 -top-2 grid h-[17px] min-w-[17px] place-items-center rounded-full px-1 text-[0.59375rem] font-extrabold ring-2 ring-[hsl(var(--sidebar-background))]", cor)}>{n}</span>
  );
  const seloContador = (n: number, cor: string, dica?: string) => (
    <span title={dica} className={cn("grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[0.65625rem] font-extrabold", cor)}>{n}</span>
  );
  const AMARELO = "bg-[#FFCF03] text-[#0A0A0A]";

  /* DIA A DIA: itens diretos, um clique (como Início e Cria IA no criador). */
  const diaADia: Entrada[] = [
    tela("inicio", "Início", Home, "/socialmidia/dashboard"),
    /* MINHAS DEMANDAS no topo (19/10/2026, "precisa ficar mais visível").
       Vermelho = atrasadas, roxo = abertas. */
    ...(souParceiro ? [tela("demandas", "Minhas demandas", Briefcase, "/socialmidia/demandas", "O que as agências te pediram", {
      canto: filaParceiro.length > 0
        ? cantoContador(atrasadasParceiro > 0 ? atrasadasParceiro : filaParceiro.length, atrasadasParceiro > 0 ? "bg-red-600 text-white" : "bg-violet-600 text-white")
        : undefined,
      selo: filaParceiro.length > 0 ? (
        <span className="flex shrink-0 gap-1">
          {atrasadasParceiro > 0 && seloContador(atrasadasParceiro, "bg-red-600 text-white", "atrasadas")}
          {seloContador(filaParceiro.length, "bg-violet-600 text-white", "abertas")}
        </span>
      ) : undefined,
    })] : []),
    /* MEU CRIA (18/10/2026): atalho pro lado criador, só com plano ou teste valendo. */
    ...(atalhoMeuCria ? [{
      id: "meu-cria", label: "Meu Cria", desc: `O seu lado criador · ${atalhoMeuCria.pilula.texto}`, icon: Sparkles as LucideIcon, onClick: atalhoMeuCria.abrir,
      avatar: (
        <span className="relative grid h-6 w-6 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-primary via-pink-500 to-violet-500 font-display text-[0.6875rem] font-extrabold text-white">
          {(atalhoMeuCria.nome.trim().charAt(0) || "C").toUpperCase()}
          {atalhoMeuCria.avatar && (
            <img src={atalhoMeuCria.avatar} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute inset-0 h-full w-full object-cover" />
          )}
        </span>
      ),
      busca: SINONIMOS["meu-cria"],
      selo: (
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-extrabold",
          atalhoMeuCria.pilula.pago ? "bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white" : "bg-primary/12 text-primary")}>
          {atalhoMeuCria.pilula.texto}
        </span>
      ),
    } satisfies Entrada] : []),
    /* VISÃO AMPLA DO PARCEIRO (Walter, 18/10/2026): a designer também atende
       cliente próprio, então Clientes, Agenda e Aprovações valem pra ela. */
    ...(canClients ? [tela("clientes", "Clientes", Contact, "/socialmidia/clientes", "Sua carteira, cliente por cliente")] : []),
    ...(canAgenda ? [tela("agenda", "Agenda", CalendarDays, "/socialmidia/agenda", "Gravações, reuniões e prazos")] : []),
    /* Contador amarelo (01/12/2026): entregas da equipe esperando revisão. */
    tela("aprovacoes", "Aprovações", ListChecks, "/socialmidia/aprovacoes", "O que espera cliente ou revisão", {
      canto: entregasPraRevisar.length > 0 ? cantoContador(entregasPraRevisar.length, AMARELO) : undefined,
      selo: entregasPraRevisar.length > 0 ? seloContador(entregasPraRevisar.length, AMARELO) : undefined,
    }),
    /* CRIAKUT: só pra quem tem acesso (pausado até o relançamento). */
    ...(temCriakut ? [tela("criakut", "Criakut", UsersRound, "/socialmidia/criakut", "Ache e contrate social mídia, designer, editor e filmmaker", {
      canto: souParceiro ? <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-pink-500 ring-2 ring-[hsl(var(--sidebar-background))]" /> : undefined,
    })] : []),
  ];

  /* PARCEIRO: quem produz pras agências tem a bancada AQUI dentro, na mesma
     casca da própria operação. Uma conta, dois papéis (31/08 e 18/10/2026).
     Meus cachês mora aqui: é o dinheiro do trabalho de parceiro (14/09/2026). */
  const bancada: Entrada[] = souParceiro ? [
    tela("mensagens", "Mensagens", MessageCircle, "/socialmidia/mensagens", "Agências e Criakut num lugar só", {
      canto: mensagensPraLer > 0 ? cantoContador(mensagensPraLer > 99 ? 99 : mensagensPraLer, "bg-primary text-primary-foreground") : undefined,
      selo: mensagensPraLer > 0 ? seloContador(mensagensPraLer > 99 ? 99 : mensagensPraLer, "bg-primary text-primary-foreground", "não lidas") : undefined,
    }),
    tela("minha-agenda", "Minha agenda", CalendarCheck, "/socialmidia/minha-agenda", "Prazos de entrega no calendário"),
    tela("entregues", "Entregues", PackageCheck, "/socialmidia/entregues", "O que você já entregou"),
    tela("extrato", "Extrato do mês", FileText, "/socialmidia/extrato", "Peças e valores do período"),
    // Walter, 29/12/2026: contratos do prestador (peça de agência, proposta do Criakut, cliente próprio).
    tela("combinados", "Contratos", FileText, "/socialmidia/combinados", "O combinado por escrito, com aceite"),
    tela("marcas", "Marcas que atendo", Layers, "/socialmidia/marcas", "As marcas de cada agência"),
    tela("caches", "Meus cachês", DollarSign, "/socialmidia/caches", "O que você tem a receber, entrega por entrega"),
    /* PARCEIRO PRO (Walter, 31/12/2026): a porta do plano pago do prestador.
       Quem não é Pro cai nas vantagens; quem é, no plano dele. O Link in Bio
       próprio só aparece pra quem é Pro (o banco também confere). */
    tela("parceiro-pro", "Parceiro Pro", Star, "/socialmidia/parceiro-pro", souPro ? "Seu plano, o anúncio do mês e o que está liberado" : "Selo, anúncio no Criakut e entrega com a sua marca"),
    ...(souPro ? [tela("minha-bio", "Link in Bio", Link2, "/socialmidia/minha-bio", "Sua página de portfólio, com QR pra imprimir")] : []),
  ] : [];

  /* MÓDULOS. Cada módulo é um item (Walter, 09/09/2026: ninguém descobre um
     produto escondido): o ativo abre a tela, o que falta abre a apresentação
     com preço. hub_extra é pacote de crédito, não é destino, então não entra.
     O Cria Radar entra UMA vez só: quem tem acesso (dona ou equipe liberada)
     vai direto pra tela; sem acesso, entra como módulo a conhecer. */
  const modulosDoMenu: Entrada[] = [
    ...modules
      .filter((m) => m.code !== "hub_extra" && !(hasHubCria && m.code === "hub_cria"))
      .map((m): Entrada => {
        const ativo = m.status === "active" || m.status === "past_due";
        const rota = MODULE_ROUTE[m.code];
        return {
          id: `modulo-${m.code}`,
          label: m.name,
          desc: ativo ? "Toque para abrir" : m.coming_soon ? "Em breve" : "Conhecer o módulo",
          icon: (MODULE_ICON[m.code] ?? Boxes) as LucideIcon,
          /* Módulo ativo com tela vira link de verdade (29/12/2026): assim ele
             entra no "Você mais usa" e o atalho guarda a rota, não o código.
             Sem o módulo, segue abrindo a apresentação com preço. */
          ...(ativo && rota ? { to: rota } : { onClick: () => openModule(m) }),
          ativo: !!rota && isActive(rota),
          busca: SINONIMOS[`modulo-${m.code}`],
          selo: (
            <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold",
              ativo ? "bg-emerald-500/12 text-emerald-600 ring-1 ring-inset ring-emerald-500/25" : m.coming_soon ? "bg-foreground/[0.07] text-muted-foreground" : "bg-primary/12 text-primary ring-1 ring-inset ring-primary/20")}>
              {ativo ? <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> : !m.coming_soon && <Lock className="h-2.5 w-2.5" strokeWidth={2.6} />}
              {ativo ? "Ativo" : m.coming_soon ? "Em breve" : brl(m.price_cents)}
            </span>
          ),
        };
      }),
    ...(hasHubCria ? [tela("modulo-hub_cria", "Cria Radar", Search, "/socialmidia/hubcria", "Espiar os concorrentes dos seus clientes")] : []),
  ];

  /* NEGÓCIO. Equipe só pra quem opera agência (não pro parceiro puro).
     Comissões saiu do menu (19/10/2026): o extrato mora no Indique e ganhe. */
  const negocio: Entrada[] = [
    ...(veEquipe && !parceiroPuro ? [tela("equipe", "Equipe", UserPlus, "/socialmidia/equipe", actingAsTeam ? "Produção e conversas com parceiros" : "Produção, conversas e pessoas")] : []),
    ...BUSINESS_NAV.map((n) => tela(n.to, n.label, n.icon as LucideIcon, n.to, n.desc)),
  ];

  /* Conector do Cria (Walter, 24/12/2026): vale pra dona, equipe e parceiro. */
  const sistema: Entrada[] = [
    tela("conectar-ia", "Cria na sua IA", Bot, "/socialmidia/conectar-ia", "Seu Cria no ChatGPT e no Claude"),
    tela("tutoriais", "Tutoriais", PlayCircle, "/socialmidia/tutoriais", "Vídeos curtos de cada tela"),
    tela("lixeira", "Lixeira", Trash2, "/socialmidia/lixeira", "Recuperar o que você excluiu"),
    tela("configuracoes", "Configurações", SettingsIcon, "/socialmidia/configuracoes", "Perfil, visual e integrações", { dataTour: "nav-config" }),
  ];

  // ── Computador: itens diretos em cima, cada área numa linha que abre o painel ao lado.
  const paraLinha = (e: Entrada): ItemDoMenu => ({ id: e.id, label: e.label, icon: e.icon, to: e.to, onClick: e.onClick, ativo: e.ativo ?? false, selo: e.selo, canto: e.canto, avatar: e.avatar, dataTour: e.dataTour });
  const paraTela = (e: Entrada): TelaDoMenu => ({ id: e.id, label: e.label, icon: e.icon, to: e.to, onClick: e.onClick, ativo: e.ativo ?? false, selo: e.selo });
  const menuTopo: ItemDoMenu[] = [
    ...diaADia.map(paraLinha),
    ...(bancada.length ? [{ id: "parceiro", label: "Parceiro", icon: Layers, tom: "lilas" as const, telas: bancada.map(paraTela) }] : []),
    ...(modulosDoMenu.length ? [{ id: "modulos", label: "Módulos", icon: Boxes, tom: "rosa" as const, telas: modulosDoMenu.map(paraTela) }] : []),
    ...(negocio.length ? [{ id: "negocio", label: "Negócio", icon: Building2, tom: "verde" as const, telas: negocio.map(paraTela) }] : []),
  ];
  const menuRodape: ItemDoMenu[] = [
    // COMUNIDADE fixa no rodapé do menu (mockup aprovado 19/11/2026).
    ...(comunidade.url ? [{ id: "comunidade", label: "Comunidade", icon: IconeComunidade as unknown as LucideIcon, onClick: comunidade.abrir, destaque: "verde" as const }] : []),
    ...sistema.map(paraLinha),
    { id: "sair", label: "Sair", icon: LogOut, onClick: () => { void handleSignOut(); } },
  ];

  // ── Celular: as abas da barra de baixo e os mesmos grupos na folha do Menu.
  const paraFolha = (e: Entrada): ItemDaFolha => ({ id: e.id, titulo: e.label, desc: e.desc, icon: e.icon, to: e.to, onClick: e.onClick, ativo: e.ativo ?? false, selo: e.selo, busca: e.busca });
  const doDia = (id: string) => diaADia.find((e) => e.id === id);
  const aba = (id: string, titulo: string, contador?: AbaDaBarra["contador"]): AbaDaBarra[] => {
    const e = doDia(id);
    return e?.to ? [{ id, titulo, icon: e.icon, to: e.to, ativo: !!e.ativo, contador }] : [];
  };
  /* Barra do parceiro (visão ampla, 18/10/2026): clientes dela, a fila de
     demandas (o que mais usa no celular) e aprovações. Sem parceiro: Clientes,
     Agenda e Aprovações. Quem não tem a permissão simplesmente não ganha a aba. */
  const abasDaBarra: AbaDaBarra[] = [
    ...aba("inicio", "Início"),
    ...aba("clientes", "Clientes"),
    ...(souParceiro
      ? aba("demandas", "Demandas", { n: atrasadasParceiro > 0 ? atrasadasParceiro : filaParceiro.length, vermelho: atrasadasParceiro > 0 })
      : aba("agenda", "Agenda")),
    ...aba("aprovacoes", "Aprov.", { n: entregasPraRevisar.length }),
  ];
  const gruposDaFolha: GrupoDaFolha[] = [
    // Início já é a primeira aba da barra; as demandas vão no grupo Parceiro.
    { titulo: "Dia a dia", tom: "laranja" as const, itens: diaADia.filter((e) => e.id !== "inicio" && e.id !== "demandas").map(paraFolha) },
    { titulo: "Parceiro", tom: "lilas" as const, itens: [...diaADia.filter((e) => e.id === "demandas"), ...bancada].map(paraFolha) },
    { titulo: "Módulos", tom: "rosa" as const, itens: modulosDoMenu.map(paraFolha) },
    { titulo: "Negócio", tom: "verde" as const, itens: negocio.map(paraFolha) },
    { titulo: "Mais", tom: "areia" as const, itens: sistema.map(paraFolha) },
  ].filter((g) => g.itens.length > 0);
  /* Mais usados: só o que está no menu da pessoa (módulo sem acesso não entra)
     e fora da barra de baixo, que já está a um toque. Até quatro bolinhas. */
  const naBarra = new Set(abasDaBarra.map((a) => a.to));
  const maisUsadosDoMenu = (telasMaisUsadas ?? [])
    .map((m) => {
      const rota = `/socialmidia/${m}`;
      const grupo = gruposDaFolha.find((g) => g.itens.some((i) => i.to === rota));
      const item = grupo?.itens.find((i) => i.to === rota);
      return item && grupo && !naBarra.has(rota) ? { item, tom: grupo.tom } : null;
    })
    .filter((x): x is { item: ItemDaFolha; tom: (typeof gruposDaFolha)[number]["tom"] } => !!x)
    .slice(0, 4);
  const papelNoMenu = parceiroPuro ? "Parceiro" : actingAsTeam ? "Equipe" : "Social mídia";

  return (
    <VideoPublicConfirmProvider>
    <TourProvider>
    <div className="min-h-screen app-canvas relative" data-visual="criador" data-parceiro-puro={parceiroPuro ? "" : undefined} data-papel-definido={papelDefinido ? "" : undefined} style={{ ["--active-font-display" as string]: "'Bricolage Grotesque', 'Plus Jakarta Sans', sans-serif" }}>
      <BgShapes styleKey={(profile as { theme_bg?: string | null } | null | undefined)?.theme_bg} />
      {/* Menu lateral do computador: a mesma peça do criador (29/12/2026). */}
      <MenuLateral topo={menuTopo} rodape={menuRodape} pinned={railPinned} onTogglePin={toggleRailPin} />

      {/* Tablet (768 a 1279): rail fino e menos recuo (29/11/2026). Fixado, o
          menu ocupa 248px + folgas e o conteúdo abre espaço, só no computador
          (mesma conta do AppLayout do criador). */}
      <div className={cn("flex min-h-screen flex-col md:transition-[padding-left] md:duration-200", railPinned ? "md:pl-[88px] xl:pl-[288px]" : "md:pl-[88px] xl:pl-[104px]")}>
        {/* HeroBand (desktop), sangra full-width por trás do rail */}
        <div className={cn("hidden md:block md:-ml-[88px] md:w-[calc(100%+88px)]", railPinned ? "xl:-ml-[288px] xl:w-[calc(100%+288px)]" : "xl:-ml-[104px] xl:w-[calc(100%+104px)]")}>
          {/* Fora do Início e do Criakut o nome da tela mora na faixa do módulo,
              logo abaixo; aqui ele fica só pro leitor de tela. */}
          <HeroBand wideInset={railPinned} eyebrow={heroEyebrow} title={isDash || naCriakut ? heroTitle : <span className="sr-only">{heroTitle}</span>} avatar={avatarNode}>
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

        {/* TOPO DO CELULAR IGUAL AO DO CRIADOR (Walter, 29/12/2026: "o menu do
            criador ta diferente do de social media, tem que padronizar"). Eram
            três botões de cada lado (busca, ajuda e feedback; cliente, conta,
            sino e engrenagem). Agora é o mesmo desenho do criador (12/11/2026):
            a foto à esquerda leva pras Configurações (no lugar da engrenagem),
            o selo no meio sobe a página, e ajuda, busca e avisos ficam à
            direita. O feedback mora no fim do Menu, como no criador. O sino
            continua aqui: sem ele o gestor não vê aprovação nem lead no celular.
            O atalho de cliente fica do lado da foto pra o selo seguir no meio
            em 390px (à direita seriam cinco botões). */}
        <header
          className="min-h-14 sticky top-[var(--topo-app)] z-40 grid grid-cols-[1fr_auto_1fr] items-center px-3 bg-background border-b border-border md:hidden"
        >
          <div className="flex min-w-0 items-center gap-0.5 justify-self-start">
            {/* Com mais de uma conta (Kollab, conta de criadora), a foto abre
                "Suas contas" (Walter, 29/12/2026); com uma só, vai pras Configurações. */}
            <FotoQueTrocaConta onConfiguracoes={abrirConfiguracoes}>
              <Avatar className="h-8 w-8">
                <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="bg-primary font-display text-sm font-bold text-primary-foreground">
                  {firstName.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </FotoQueTrocaConta>
            {canClients && <ClientSwitcher noClaro />}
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
            <HelpButton trilhas={trilhasDoVideo} />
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
            {/* Walter, 29/12/2026: convite de avisos só no Início (era em toda tela). */}
            {isDash && <NotificationNudge />}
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

      {/* BARRA DE BAIXO E MENU DO CELULAR: a mesma peça do criador (Walter,
          29/12/2026). Mesmas abas e a mesma ordem de antes (Início, Clientes,
          Agenda ou Demandas, Aprovações), agora na barra de vidro inteira com
          o marcador que desliza e o Menu com nome; a folha do Menu ganhou a
          foto no topo, a busca e os grupos que abrem e fecham. */}
      <MenuCelular
        abas={abasDaBarra}
        grupos={gruposDaFolha}
        cabecalho={{
          nome: profile?.name || "Seu perfil",
          avatarUrl: profile?.avatar_url,
          linha: (
            <button type="button" onClick={() => { setMoreOpen(false); abrirConfiguracoes(); }} className="text-left text-[0.75rem] font-body font-bold text-muted-foreground">
              {papelNoMenu} · <span className="text-primary">configurações</span>
            </button>
          ),
        }}
        maisUsados={maisUsadosDoMenu}
        perfilAtalhos="social"
        chaveAbertos="cria_menu_celular_sm_abertos_v1"
        // Padrão: o que não está na barra de baixo e mais se usa (módulos e a bancada do parceiro).
        abertosPadrao={["Módulos", "Parceiro"]}
        aberto={moreOpen}
        onAbertoChange={setMoreOpen}
        abrirComunidade={comunidade.url ? comunidade.abrir : undefined}
        onFeedback={() => setFeedbackOpen(true)}
        onSair={() => { void handleSignOut(); }}
        /* Visão geral do kanban do cliente (05/11/2026): mesmo botão do
           criador, só aparece com o Criando aberto no cliente. */
        flutuante={criandoNaTela ? (
          <button type="button" onClick={alternarVisaoGeral} aria-label={visaoGeral ? "Sair da visão geral" : "Visão geral"}
            className={cn("h-[52px] w-[52px] rounded-full flex items-center justify-center active:scale-95 transition-transform",
              visaoGeral ? "bg-gradient-to-br from-primary to-pink-400 shadow-lg shadow-primary/30" : "dock-pill")}>
            {visaoGeral ? <Minimize2 className="h-5 w-5 text-white" strokeWidth={2} />
                        : <Maximize2 className="h-5 w-5 text-muted-foreground" strokeWidth={1.9} />}
          </button>
        ) : undefined}
      />

      <ModulePopup module={selectedModule} onClose={() => setSelectedModule(null)} />
      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} origin="gestor" />
    </div>
    </TourProvider>
    </VideoPublicConfirmProvider>
  );
}
