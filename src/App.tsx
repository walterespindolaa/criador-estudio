import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider, QueryCache, MutationCache } from "@tanstack/react-query";
import { toast } from "sonner";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RastroDeTelas } from "@/components/RastroDeTelas";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { AccountProvider } from "@/contexts/AccountContext";
import { AuthOnlyRoute, ProtectedRoute } from "@/components/ProtectedRoute";
import { useSouParceiro } from "@/hooks/useParceiro";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ConsentBanner } from "@/components/ConsentBanner";
import { LoadingScreen } from "@/components/shared/LoadingScreen";
/* Walter, 29/12/2026 ("todo aplicativo RÁPIDO e FLUIDO"): tela() e casca() são o
   lazy() de sempre, mais o endereço da tela. Com o endereço registrado, o
   arquivo da tela começa a chegar quando o dedo encosta no link, na ociosidade
   e na abertura, em vez de só depois do clique. Tela nova que entra por link
   do menu deve usar tela(); o que não é aberto por link (portal público,
   retorno de login) pode seguir no lazy(). Ver src/components/carregando/telas.ts. */
import { tela, casca } from "@/components/carregando/telas";
import { BarraDeTroca } from "@/components/carregando/BarraDeTroca";
import MetaPixelTracker from "@/components/MetaPixelTracker";
// AppLayout (casca do criador) também é lazy: quem entra pela LP, login ou
// página pública de cliente não precisa baixar sidebar, tour e bell do app.
const AppLayout = casca(() => import("./components/AppLayout"), "/app");
// Telas públicas/auth agora são lazy: não puxam framer-motion no boot de quem já
// está logado (nem no primeiro paint de quem só quer entrar). Todas caem no mesmo
// <Suspense> do topo. Login/Signup são o caminho crítico do primeiro acesso.
const Login = tela(() => import("./pages/Login"), "/login");
// Volta do "Continuar com o Google" (25/11/2026).
const EntrarGoogle = lazy(() => import("./pages/EntrarGoogle"));
const Signup = tela(() => import("./pages/Signup"), "/signup", "/cadastro/agencia$");
const ResetPassword = tela(() => import("./pages/ResetPassword"), "/reset-password");
const Onboarding = tela(() => import("./pages/Onboarding"), "/onboarding");
const OnboardingAgencia = tela(() => import("./pages/OnboardingAgencia"), "/comecar-agencia");
const OnboardingParceiro = tela(() => import("./pages/OnboardingParceiro"), "/comecar-parceiro");
const Obrigado = lazy(() => import("./pages/Obrigado"));
const NotFound = lazy(() => import("./pages/NotFound"));

/* ── DOMÍNIO CURTO DA BIO (criaclub.bio, Walter 01/09) ──
   criaclub.bio/nome abre a bio direto (a rota /:slug lá embaixo resolve).
   Já a RAIZ do domínio curto não tem nada pra mostrar: quem digita
   criaclub.bio no navegador é levado pro site do Cria. O redirect roda aqui
   no topo do módulo, antes de qualquer renderização, pra não piscar tela. */
const HOSTS_BIO_CURTO = new Set(["criaclub.bio", "www.criaclub.bio"]);
if (typeof window !== "undefined"
  && HOSTS_BIO_CURTO.has(window.location.hostname)
  && window.location.pathname === "/") {
  window.location.replace("https://criasocialclub.com.br");
}
const Termos = lazy(() => import("./pages/Termos"));
// Link de indicação da parceira: /p/CODIGO guarda o cupom e segue pra home.
const IndicacaoParceira = lazy(() => import("./pages/IndicacaoParceira"));
const EmailPronto = lazy(() => import("./pages/EmailPronto"));
const ConfirmarEmail = lazy(() => import("./pages/ConfirmarEmail"));
const Privacidade = lazy(() => import("./pages/Privacidade"));
const OauthConsent = lazy(() => import("./pages/OauthConsent"));
const ConectarIAPage = tela(() => import("./pages/app/ConectarIAPage"), "/app/conectar-ia", "/socialmidia/conectar-ia");
const Suporte = lazy(() => import("./pages/Suporte"));
const ExcluirDados = lazy(() => import("./pages/ExcluirDados"));
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { ConfirmHost } from "@/components/shared/Confirm";
import { Conquistas } from "@/components/conquista/Conquistas";
import { CachePersistence } from "@/components/pwa/CachePersistence";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { OfflineBanner } from "@/components/pwa/OfflineBanner";
import { RoutePrefetch } from "@/components/pwa/RoutePrefetch";
import { ScrollRestore } from "@/components/pwa/ScrollRestore";
import { UpgradeGate } from "@/components/shared/UpgradeGate";
import { useProfile } from "@/hooks/useProfile";
import { deriveTier } from "@/hooks/useTier";
import { useActiveAccount } from "@/contexts/AccountContext";

const Dashboard = tela(() => import("./pages/app/Dashboard"), "/app$");
const Ideias = tela(() => import("./pages/app/Ideias"), "/app/ideias");
const Tarefas = tela(() => import("./pages/app/Tarefas"), "/app/tarefas");
const Criando = tela(() => import("./pages/app/Criando"), "/app/criando");
const Aprovacao = tela(() => import("./pages/app/Aprovacao"), "/app/aprovacao");
const Modulos = tela(() => import("./pages/app/Modulos"), "/app/modulos");
const Feed = tela(() => import("./pages/app/Feed"), "/app/feed");
const Relatorios = tela(() => import("./pages/app/Relatorios"), "/app/relatorios");
const Admin = tela(() => import("./pages/app/Admin"), "/app/cf-admin-panel");
const Metas = tela(() => import("./pages/app/Metas"), "/app/metas");
const Biblioteca = tela(() => import("./pages/app/Biblioteca"), "/app/biblioteca");
const Arquivos = tela(() => import("./pages/app/Arquivos"), "/app/arquivos");
const Historico = tela(() => import("./pages/app/Historico"), "/app/historico");
const Configuracoes = tela(() => import("./pages/app/Configuracoes"), "/app/configuracoes");
const Aprender = tela(() => import("./pages/app/Aprender"), "/app/aprender");
const Tutoriais = tela(() => import("./pages/app/Tutoriais"), "/app/tutoriais", "/socialmidia/tutoriais");
const Brandbook = tela(() => import("./pages/app/Brandbook"), "/app/brandbook");
const LinkInBio = tela(() => import("./pages/app/LinkInBio"), "/app/linkinbio");
const MinhasDemandas = tela(() => import("./pages/app/MinhasDemandas"), "/socialmidia/demandas");
const Criakut = tela(() => import("./pages/criakut/Criakut"), "/app/criakut", "/socialmidia/criakut");
const ParceiroEntregues = tela(() => import("./pages/parceiro/Entregues"), "/socialmidia/entregues");
const ParceiroMarcas = tela(() => import("./pages/parceiro/Marcas"), "/socialmidia/marcas");
const ParceiroCaches = tela(() => import("./pages/parceiro/Caches"), "/socialmidia/caches");
const ParceiroMensagens = tela(() => import("./pages/parceiro/Mensagens"), "/socialmidia/mensagens");
const ParceiroAgenda = tela(() => import("./pages/parceiro/MinhaAgenda"), "/socialmidia/minha-agenda");
const ParceiroExtrato = tela(() => import("./pages/parceiro/Extrato"), "/socialmidia/extrato");
// Contratos com aceite (Walter, 29/12/2026): a lista do prestador e a página pública do link.
const ParceiroCombinados = tela(() => import("./pages/parceiro/Combinados"), "/socialmidia/combinados");
// Parceiro Pro (Walter, 31/12/2026): o plano pago do prestador e o Link in Bio que ele libera.
const ParceiroPro = tela(() => import("./pages/parceiro/ParceiroPro"), "/socialmidia/parceiro-pro");
const ParceiroMinhaBio = tela(() => import("./pages/parceiro/MinhaBio"), "/socialmidia/minha-bio");
const ContratoPublico = lazy(() => import("./pages/ContratoPublico"));
const Collabs = tela(() => import("./pages/app/Collabs"), "/app/collabs");
const Insights = tela(() => import("./pages/app/Insights"), "/app/insights");
const Autopilot = tela(() => import("./pages/app/Autopilot"), "/app/autopilot");
const MediaKit = tela(() => import("./pages/app/MediaKit"), "/app/media-kit");
const Tendencias = tela(() => import("./pages/app/Tendencias"), "/app/tendencias");
const CriaStories = tela(() => import("./pages/app/CriaStories"), "/app/stories");
const CriaPrompter = tela(() => import("./pages/app/CriaPrompter"), "/app/prompter$");
const FotoComFrasePage = tela(() => import("./pages/app/FotoComFrasePage"), "/app/foto-com-frase");
const FigurinhasPage = tela(() => import("./pages/app/FigurinhasPage"), "/app/figurinhas");
const PrompterGravar = tela(() => import("./pages/app/PrompterGravar"), "/app/prompter/gravar");
const TrocarSenha = lazy(() => import("./pages/app/TrocarSenha"));
const Assinar = tela(() => import("./pages/app/Assinar"), "/app/assinar");
const BioPage = lazy(() => import("./pages/BioPage"));
const Ativar = lazy(() => import("./pages/Ativar"));
const AprovarPortal = lazy(() => import("./pages/AprovarPortal"));
const StoriesPortal = lazy(() => import("./pages/StoriesPortal"));
const MateriaisPortal = lazy(() => import("./pages/MateriaisPortal"));
const PropostaPublica = lazy(() => import("./pages/PropostaPublica"));
const MediaKitPublico = lazy(() => import("./pages/MediaKitPublico"));
const CronogramaPublica = lazy(() => import("./pages/CronogramaPublica"));
const RoteirosPublica = lazy(() => import("./pages/RoteirosPublica"));
const AgendarPublica = lazy(() => import("./pages/AgendarPublica"));
const ConectarInstagram = lazy(() => import("./pages/ConectarInstagram"));
const CadastroPublico = lazy(() => import("./pages/CadastroPublico"));
const EnviarAcessos = lazy(() => import("./pages/EnviarAcessos"));
const ManagerLayout = casca(() => import("./components/accounts/ManagerLayout"), "/socialmidia");
/* Guard de PAPEL, não de módulo: quem só produz pras agências não entra nas
   telas de operação por URL. Import direto (não lazy) porque ele é só um
   redirect e precisa decidir antes de qualquer tela carregar. */
import { SoOperacao } from "./components/accounts/SoOperacao";
import { ehAppNativo } from "@/lib/nativo";
import { TravaFaceId } from "@/components/nativo/TravaFaceId";
import { VoltaDoApp } from "@/components/nativo/VoltaDoApp";
/* Walter, 29/12/2026 ("todo aplicativo RÁPIDO"): estes três só fazem algo dentro
   do app de loja, mas iam no primeiro pacote de TODO mundo (uns 30 KB com as
   bibliotecas de aviso e de widget). Agora são um arquivo à parte, baixado só
   no app de loja; no site e no PWA nem são pedidos. A trava do Face ID e a
   volta do Google continuam no pacote: precisam estar prontas no primeiro quadro. */
const RecebeCompartilhado = lazy(() => import("@/components/nativo/RecebeCompartilhado").then((m) => ({ default: m.RecebeCompartilhado })));
const AvisosDoDia = lazy(() => import("@/components/nativo/AvisosDoDia").then((m) => ({ default: m.AvisosDoDia })));
const SobeFilaOffline = lazy(() => import("@/components/nativo/SobeFilaOffline").then((m) => ({ default: m.SobeFilaOffline })));
const NO_APP_DE_LOJA = ehAppNativo();
const ManagerHome = tela(() => import("./pages/socialmidia/ManagerHome"), "/socialmidia$", "/socialmidia/dashboard");
const CriaPost = tela(() => import("./pages/socialmidia/CriaPost"), "/socialmidia/criapost");
const CriaCrm = tela(() => import("./pages/socialmidia/CriaCrm"), "/socialmidia/criacrm$", "/socialmidia/criacrm/clientes$", "/socialmidia/criacrm/tarefas$", "/socialmidia/criacrm/calendario$", "/socialmidia/criacrm/pipeline$", "/socialmidia/criacrm/metas$", "/socialmidia/criacrm/contratos$", "/socialmidia/criacrm/linkbio$");
const CriaCrmClient = tela(() => import("./pages/socialmidia/CriaCrmClient"), "/socialmidia/criacrm");
const CriaCaixa = tela(() => import("./pages/socialmidia/CriaCaixa"), "/socialmidia/criacaixa");
const Parceria = tela(() => import("./pages/socialmidia/Parceria"), "/socialmidia/parceria");
const RelatorioGerencial = tela(() => import("./pages/socialmidia/RelatorioGerencial"), "/socialmidia/relatorio");
const Comissoes = tela(() => import("./pages/socialmidia/Comissoes"), "/socialmidia/comissoes");
const Contas = tela(() => import("./pages/socialmidia/Contas"), "/socialmidia/contas");
const ConfiguracoesGestor = tela(() => import("./pages/socialmidia/ConfiguracoesGestor"), "/socialmidia/configuracoes");
const Clientes = tela(() => import("./pages/socialmidia/Clientes"), "/socialmidia/clientes$");
const ClienteHub = tela(() => import("./pages/socialmidia/ClienteHub"), "/socialmidia/clientes");
const HubCria = tela(() => import("./pages/socialmidia/HubCria"), "/socialmidia/hubcria");

// Landing do /app: social mídia (gestor) cai direto no dashboard principal DELE
// (/socialmidia/dashboard), não no /app do criador. Cobre os dois sinais de gestor:
// account_type "manager" OU gerenciar ao menos uma conta.
function AppHome() {
  const { profile, isLoading } = useProfile();
  const { user } = useAuth();
  const { hasManagedAccounts, isManaging, accountsLoading, isCollaborator, actingAsTeam } = useActiveAccount();
  if (isLoading || accountsLoading) return null;
  // Colaborador atuando na conta do gestor → cai na agência.
  if (actingAsTeam) return <Navigate to="/socialmidia/dashboard" replace />;
  // Quem tem plano de CRIADOR vigente é dono do próprio /app, mesmo que também
  // gerencie clientes. Antes, um Studio que pegou UM cliente pontual perdia o
  // acesso ao próprio dashboard: gerenciar alguém não pode rebaixar assinante.
  const temPlanoCriador = deriveTier(profile) !== "none";
  const isManagerAccount =
    profile?.account_type === "manager" ||
    (!temPlanoCriador && ((profile?.seat_limit ?? 0) > 0 || hasManagedAccounts || isCollaborator));
  // Só manda pro dashboard da agência quando o gestor está na PRÓPRIA conta.
  // Se ele entrou num cliente (isManaging), mostra o workspace do cliente.
  if (!isManaging && isManagerAccount) return <Navigate to="/socialmidia/dashboard" replace />;
  // Cadastrou como social mídia mas ainda não ativou a agência → onboarding da agência.
  if (!isManagerAccount && (user?.user_metadata as { account_intent?: string } | undefined)?.account_intent === "manager") {
    return <Navigate to="/comecar-agencia" replace />;
  }
  return <Dashboard />;
}
const Aprovacoes = tela(() => import("./pages/socialmidia/Aprovacoes"), "/socialmidia/aprovacoes");
const AgendaCriacao = tela(() => import("./pages/socialmidia/AgendaCriacao"), "/socialmidia/agenda");
const CriaCaptacao = tela(() => import("./pages/socialmidia/CriaCaptacao"), "/socialmidia/captacao");
const Equipe = tela(() => import("./pages/socialmidia/Equipe"), "/socialmidia/equipe");
const Lixeira = tela(() => import("./pages/app/Lixeira"), "/app/lixeira", "/socialmidia/lixeira");

// Avisa o usuário quando uma query falha (antes os erros eram engolidos →
// skeleton infinito / tela vazia). Throttle pra não floodar com vários toasts.
let lastQueryErrorToast = 0;
// SALVAR QUE FALHA EM SILÊNCIO É PIOR QUE NÃO SALVAR.
// As queries já avisavam quando falhavam. As MUTAÇÕES não: cada hook tratava do
// seu jeito, e qualquer um que esquecesse o onError deixava a pessoa achando que
// tinha salvado. Com update otimista (que a gente usa em tudo), a tela até MOSTRA
// o dado novo e ele nunca chegou no banco. Esta é a rede de segurança: se um
// hook não avisou, o MutationCache avisa.
const traduzErro = (e: unknown): string => {
  const m = e instanceof Error ? e.message : String(e ?? "");
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "Sem conexão. Sua alteração não foi salva.";
  if (/quota_exceeded/i.test(m)) return "Você atingiu o limite da Cria IA deste mês.";
  if (/no_access|forbidden|permission|row-level/i.test(m)) return "Você não tem acesso a isso.";
  if (/duplicate|unique/i.test(m)) return "Isso já existe.";
  return m.length > 3 && m.length < 140 ? m : "Não consegui salvar. Tente de novo.";
};

/* TENTAR DE NOVO SÓ QUANDO ADIANTA (Walter, 29/12/2026: "sem travas e gargalos e
   demoras"). O padrão repetia toda consulta que falhava, depois de 1 s. Pra
   queda de rede isso é certo. Pra "sem permissão", "não existe" ou dado
   inválido a resposta é a mesma na segunda vez: a tela só ficava 1 s a mais no
   esqueleto antes de mostrar o erro. Sessão vencida (PGRST3xx) continua
   repetindo, porque o token renova sozinho. */
const naoAdiantaRepetir = (e: unknown): boolean => {
  const o = (e ?? {}) as { status?: number; code?: string; context?: { status?: number } };
  const status = o.status ?? o.context?.status;
  if (typeof status === "number" && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) return true;
  return typeof o.code === "string" && /^(22|23|42|P0001|PGRST1|PGRST2)/.test(o.code);
};

let lastMutationErrorToast = 0;
const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: () => {
      const now = Date.now();
      if (now - lastQueryErrorToast < 8000) return;
      lastQueryErrorToast = now;
      toast.error("Não consegui carregar alguns dados. Verifique sua conexão e tente de novo.");
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => {
      // Se o hook já tem o próprio onError, ele que fale não damos toast dobrado.
      if (mutation.options.onError) return;
      const now = Date.now();
      if (now - lastMutationErrorToast < 4000) return;
      lastMutationErrorToast = now;
      toast.error(traduzErro(error));
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      // gcTime era 10min: ao voltar pra uma tela depois de 10 minutos, o cache
      // já tinha sido jogado fora e a tela piscava esqueleto de novo. No celular,
      // que fica minutos em segundo plano, isso acontecia o TEMPO TODO.
      // 24h: volta instantâneo, e o staleTime cuida de atualizar por baixo.
      gcTime: 1000 * 60 * 60 * 24,
      retry: (falhas, erro) => falhas < 1 && !naoAdiantaRepetir(erro),
      refetchOnWindowFocus: false,
      // Voltou a ter internet? Revalida. É o caso do metrô, do elevador.
      refetchOnReconnect: true,
      // refetchOnMount TRUE (respeitando o staleTime de 5min): ao ABRIR uma tela,
      // se o dado estiver velho (> staleTime), rebusca. Antes era false e o app
      // mostrava cache velho ao navegar/reabrir, atualizando so no "focus" da janela
      // - que quase NAO dispara na PWA do celular. Resultado: celular preso num dado
      // velho de outra sessao/aparelho (tarefa/post que nao aparecia). Como o cache
      // ainda pinta na hora e o refetch vem por baixo, nao ha pisca de esqueleto; o
      // staleTime evita rebuscar a toa em navegacao rapida (< 5min).
      refetchOnMount: true,
    },
    mutations: { retry: 0 },
  },
});

/** Raiz do app: a LP pública agora vive em criasocialclub.com.br.
 *  Logado → /app · Deslogado → /login */
const RootRedirect = () => {
  const { user, loading } = useAuth();
  /* Quem tem vínculo de parceiro entra pela área de parceiro, não pelo app de
     criador: foi o furo que fez o PeJota cair num dashboard cheio de módulos
     que não eram dele. Quem também é criador tem o atalho "Meu Cria" na
     lateral da área de parceiro. */
  const { data: souParceiro, isLoading: carregandoPapel } = useSouParceiro();
  if (loading || (user && carregandoPapel)) return <LoadingScreen />;
  if (!user) {
    /* RAIZ DESLOGADA vai pro SITE (Walter, 01/09). O motivo imediato: o
       criaclub.bio redireciona pra cá preservando o caminho, e a Cloudflare
       não consegue interceptar a raiz (o Lovable manda na borda). Mas a regra
       vale por si: quem cai na raiz sem sessão é visitante, e visitante entra
       pela porta da frente. A EXCEÇÃO é o PWA instalado (abre em /?source=pwa
       ou em janela standalone): esse é usuário do app com sessão vencida, e
       jogar ele no site de vendas seria um tapa; segue pro login. */
    /* App de loja (25/11/2026) entra na mesma exceção do PWA: sem isso o app
       abria e jogava a pessoa no site de vendas dentro do Safari. */
    const ehPwa = ehAppNativo() ||
      new URLSearchParams(window.location.search).get("source") === "pwa" ||
      (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches);
    if (!ehPwa) {
      window.location.replace("https://criasocialclub.com.br");
      return <LoadingScreen />;
    }
    return <Navigate to="/login" replace />;
  }
  /* Conector do Cria (Walter, 24/12/2026): quem chegou pela tela de consentimento
     deslogado volta pra ela depois do login (e-mail ou Google caem aqui na raiz).
     A própria tela apaga a chave ao abrir logada. */
  const voltaOauth = sessionStorage.getItem("cria_volta_oauth");
  if (voltaOauth?.startsWith("/oauth/consent")) return <Navigate to={voltaOauth} replace />;
  return <Navigate to={souParceiro ? "/socialmidia/demandas" : "/app"} replace />;
};

/* O que o seguidor vê se a bio quebrar de vez. Sem jargão, sem mensagem de
   erro técnica, e com uma saída: quase sempre é falha momentânea de rede e
   recarregar resolve. */
function BioQuebrou() {
  return (
    <div className="min-h-[100dvh] grid place-items-center bg-card px-6 text-center">
      <div className="max-w-xs">
        <p className="text-[0.9375rem] font-semibold text-gray-900">Não conseguimos abrir esta página</p>
        <p className="mt-1.5 text-[0.8125rem] text-gray-500 leading-relaxed">
          Pode ser a conexão. Tente de novo em alguns segundos.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 h-11 px-5 rounded-full bg-gray-900 text-white text-[0.875rem] font-semibold"
        >
          Tentar de novo
        </button>
      </div>
    </div>
  );
}

/* BOUNDARY NA RAIZ (pente fino 23/09/2026). Sem ele, um erro na sidebar, no
   sino ou em qualquer provider deixava a tela inteira em branco, sem botão.
   O ErrorBoundary por rota continua (recarga automática em erro de chunk);
   este é a última rede. */
const App = () => (
  <ErrorBoundary>
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <AccountProvider>
        <TooltipProvider delayDuration={0}>
        <Toaster />
        <Sonner />
        {/* O confirm() nativo do navegador ("app.criasocialclub.com.br diz") era a
            pior coisa na tela de um produto onde a gente cuidou de cada borda. */}
        <ConfirmHost />
        {/* Momentos de conquista (Walter, 29/12/2026): parado não desenha nada;
            o cartão e os grãos só baixam na primeira comemoração. */}
        <Conquistas />
        {/* App de loja: trava com Face ID (25/11/2026). Fora do app não faz nada. */}
        <TravaFaceId />
        {/* PWA: cache persistido (abre instantâneo), aviso de offline,
            convite de instalação + notificações, e prefetch das telas. */}
        <CachePersistence />
        <OfflineBanner />
        <InstallPrompt />
        <RoutePrefetch />
        <BrowserRouter>
          {/* Dentro do roteador: a versão nova entra na troca de tela. */}
          <UpdatePrompt />
          <ScrollRestore />
          {/* Walter, 29/12/2026: troca de tela que demora mostra uma barrinha no
              topo (a tela atual continua visível), e é daqui que sai o aviso de
              que a abertura do index.html já pode sumir. */}
          <BarraDeTroca />
          {/* App de loja: volta do Google pelo endereço do app (26/11/2026). */}
          <VoltaDoApp />
          {NO_APP_DE_LOJA && (
            <Suspense fallback={null}>
              {/* App de loja: o que chegou pelo Compartilhar (26/11/2026). */}
              <RecebeCompartilhado />
              {/* App de loja: "Seu post de hoje" e "Hora boa pra postar" (26/11/2026). */}
              <AvisosDoDia />
              {/* App de loja: ideias guardadas sem internet sobem depois (26/11/2026). */}
              <SobeFilaOffline />
            </Suspense>
          )}
          <MetaPixelTracker />
          <RastroDeTelas />
          <ConsentBanner />
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              {/* A casca própria do parceiro foi aposentada: a área dele virou
                  seção do painel de gestão. Links antigos continuam entrando. */}
              <Route path="/parceiro" element={<Navigate to="/socialmidia/demandas" replace />} />
              <Route path="/parceiro/entregues" element={<Navigate to="/socialmidia/entregues" replace />} />
              <Route path="/parceiro/marcas" element={<Navigate to="/socialmidia/marcas" replace />} />
              <Route path="/parceiro/*" element={<Navigate to="/socialmidia/demandas" replace />} />
              {/* A bio é a ÚNICA página que um estranho abre. Sem rede de
                  segurança, um bloco com dado torto derruba a árvore inteira e
                  o seguidor fica com a tela branca: nem erro, nem link, nem
                  ideia do que aconteceu. As rotas do app já estavam protegidas;
                  justamente a pública não estava. */}
              <Route path="/bio/:slug" element={<ErrorBoundary fallback={<BioQuebrou />}><BioPage /></ErrorBoundary>} />
              {/* Páginas internas do modo Site: cada serviço e cada post tem
                  endereço próprio, pra mandar UM serviço no WhatsApp e pra o
                  Google indexar cada assunto separadamente. */}
              <Route path="/bio/:slug/p/:itemSlug" element={<ErrorBoundary fallback={<BioQuebrou />}><BioPage /></ErrorBoundary>} />
              <Route path="/bio/:slug/blog/:itemSlug" element={<ErrorBoundary fallback={<BioQuebrou />}><BioPage /></ErrorBoundary>} />
              <Route path="/aprovar/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><AprovarPortal /></ErrorBoundary>} />
              {/* Link SÓ dos stories, com token próprio (Walter, 14/12/2026). */}
              <Route path="/stories/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><StoriesPortal /></ErrorBoundary>} />
              {/* Link SO de pedidos de material: mesmo token do de aprovacao. */}
              <Route path="/materiais/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><MateriaisPortal /></ErrorBoundary>} />
              <Route path="/proposta/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><PropostaPublica /></ErrorBoundary>} />
              <Route path="/contrato/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><ContratoPublico /></ErrorBoundary>} />
              <Route path="/cronograma/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><CronogramaPublica /></ErrorBoundary>} />
              <Route path="/roteiros/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><RoteirosPublica /></ErrorBoundary>} />
              <Route path="/agendar/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><AgendarPublica /></ErrorBoundary>} />
              {/* Convite pra cliente liberar o Instagram (link do WhatsApp). */}
              <Route path="/conectar/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><ConectarInstagram /></ErrorBoundary>} />
              <Route path="/cadastro/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><CadastroPublico /></ErrorBoundary>} />
              {/* Cofre de acessos: o cliente manda logins e senhas por link (Walter, 14/10/2026). */}
              <Route path="/acessos/:token" element={<ErrorBoundary fallback={<BioQuebrou />}><EnviarAcessos /></ErrorBoundary>} />
              <Route path="/ativar" element={<Ativar />} />
              <Route path="/login" element={<Login />} />
              <Route path="/entrar-google" element={<EntrarGoogle />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/cadastro/agencia" element={<Signup defaultManager />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/p/:codigo" element={<IndicacaoParceira />} />
              <Route path="/email/pronto" element={<EmailPronto />} />
              <Route path="/email/confirmar" element={<ConfirmarEmail />} />
              <Route path="/termos" element={<Termos />} />
              <Route path="/privacidade" element={<Privacidade />} />
              {/* Conector do Cria (Walter, 24/12/2026): consentimento do OAuth e lista de IAs conectadas. */}
              <Route path="/oauth/consent" element={<OauthConsent />} />
              <Route path="/suporte" element={<Suporte />} />
              <Route path="/excluir-dados" element={<ExcluirDados />} />
              <Route path="/onboarding" element={
                <AuthOnlyRoute><Onboarding /></AuthOnlyRoute>
              } />
              <Route path="/comecar-agencia" element={
                <AuthOnlyRoute><OnboardingAgencia /></AuthOnlyRoute>
              } />
              {/* Prestador (designer, editor, filmmaker, copy, tráfego): 25/10/2026. */}
              <Route path="/comecar-parceiro" element={
                <AuthOnlyRoute><OnboardingParceiro /></AuthOnlyRoute>
              } />
              <Route path="/app/obrigado" element={
                <AuthOnlyRoute><Obrigado /></AuthOnlyRoute>
              } />
              <Route path="/app/trocar-senha" element={
                <AuthOnlyRoute><TrocarSenha /></AuthOnlyRoute>
              } />
              <Route path="/app" element={
                <ProtectedRoute><AppLayout /></ProtectedRoute>
              }>
                <Route index element={<ErrorBoundary><AppHome /></ErrorBoundary>} />
                {/* PLANOS dentro do layout: ela era a única tela do sistema que
                    abria "fora do app", sem menu, como se fosse outro site. */}
                <Route path="assinar" element={<ErrorBoundary><Assinar /></ErrorBoundary>} />
                <Route path="ideias" element={<ErrorBoundary><Ideias /></ErrorBoundary>} />
                <Route path="criando" element={<ErrorBoundary><Criando /></ErrorBoundary>} />
                {/* ═══ TRAVAS DE PLANO ═══
                    A trava mora AQUI, na rota não espalhada dentro das páginas.
                    Antes cada tela inventava a sua (três implementações diferentes
                    da mesma regra), e o Cria Estúdio, que gasta crédito pago de
                    geração de imagem, não tinha trava NENHUMA: bastava digitar a
                    URL. Agora esquecer é impossível: quem não tem o plano vê a
                    vitrine daquele recurso, com o CTA. Não é porta na cara. */}
                <Route path="autopilot" element={<ErrorBoundary><UpgradeGate feature="cria-plano"><Autopilot /></UpgradeGate></ErrorBoundary>} />
                <Route path="media-kit" element={<ErrorBoundary><UpgradeGate feature="media-kit"><MediaKit /></UpgradeGate></ErrorBoundary>} />
                <Route path="tendencias" element={<ErrorBoundary><UpgradeGate feature="tendencias"><Tendencias /></UpgradeGate></ErrorBoundary>} />
                <Route path="stories" element={<ErrorBoundary><UpgradeGate feature="stories"><CriaStories /></UpgradeGate></ErrorBoundary>} />
                <Route path="stories/semanastories" element={<ErrorBoundary><UpgradeGate feature="stories"><CriaStories /></UpgradeGate></ErrorBoundary>} />
                <Route path="foto-com-frase" element={<ErrorBoundary><FotoComFrasePage /></ErrorBoundary>} />
                <Route path="figurinhas" element={<ErrorBoundary><FigurinhasPage /></ErrorBoundary>} />
                <Route path="conectar-ia" element={<ErrorBoundary><ConectarIAPage /></ErrorBoundary>} />
                <Route path="prompter" element={<ErrorBoundary><UpgradeGate feature="prompter"><CriaPrompter /></UpgradeGate></ErrorBoundary>} />
                <Route path="prompter/gravar/:id" element={<ErrorBoundary><UpgradeGate feature="prompter"><PrompterGravar /></UpgradeGate></ErrorBoundary>} />
                <Route path="aprovacao" element={<ErrorBoundary><Aprovacao /></ErrorBoundary>} />
                <Route path="modulos" element={<ErrorBoundary><Modulos /></ErrorBoundary>} />
                <Route path="feed" element={<ErrorBoundary><UpgradeGate feature="feed"><Feed /></UpgradeGate></ErrorBoundary>} />
                <Route path="lixeira" element={<ErrorBoundary><Lixeira /></ErrorBoundary>} />
                <Route path="relatorios" element={<ErrorBoundary><UpgradeGate feature="relatorios"><Relatorios /></UpgradeGate></ErrorBoundary>} />
                <Route path="cf-admin-panel" element={<ErrorBoundary><Admin /></ErrorBoundary>} />
                <Route path="tarefas" element={<ErrorBoundary><Tarefas /></ErrorBoundary>} />
                <Route path="plano" element={<Navigate to="/app/metas" replace />} />
                <Route path="metas" element={<ErrorBoundary><Metas /></ErrorBoundary>} />
                <Route path="biblioteca" element={<ErrorBoundary><UpgradeGate feature="biblioteca"><Biblioteca /></UpgradeGate></ErrorBoundary>} />
                <Route path="arquivos" element={<ErrorBoundary><Arquivos /></ErrorBoundary>} />
                <Route path="historico" element={<ErrorBoundary><UpgradeGate feature="historico"><Historico /></UpgradeGate></ErrorBoundary>} />
                <Route path="aprender" element={<ErrorBoundary><Aprender /></ErrorBoundary>} />
                <Route path="tutoriais" element={<ErrorBoundary><Tutoriais /></ErrorBoundary>} />
                <Route path="brandbook" element={<ErrorBoundary><Brandbook /></ErrorBoundary>} />
                <Route path="linkinbio" element={<ErrorBoundary><LinkInBio /></ErrorBoundary>} />
                <Route path="demandas" element={<Navigate to="/socialmidia/demandas" replace />} />
                <Route path="collabs" element={<ErrorBoundary><UpgradeGate feature="collabs"><Collabs /></UpgradeGate></ErrorBoundary>} />
                <Route path="insights" element={<ErrorBoundary><UpgradeGate feature="insights"><Insights /></UpgradeGate></ErrorBoundary>} />
                <Route path="configuracoes" element={<ErrorBoundary><Configuracoes /></ErrorBoundary>} />
                {/* CRIAKUT da criadora (a mesma tela do /socialmidia/criakut). Só convidados até abrir. */}
                <Route path="criakut" element={<ErrorBoundary><Criakut /></ErrorBoundary>} />
                <Route path="criakut/:slug" element={<ErrorBoundary><Criakut /></ErrorBoundary>} />
              </Route>
              <Route path="/socialmidia" element={
                <ProtectedRoute><ManagerLayout /></ProtectedRoute>
              }>
                <Route index element={<Navigate to="/socialmidia/dashboard" replace />} />
                <Route path="dashboard" element={<ErrorBoundary><ManagerHome /></ErrorBoundary>} />
                <Route path="criapost" element={<ErrorBoundary><CriaPost /></ErrorBoundary>} />
                <Route path="criapost/:tab" element={<ErrorBoundary><CriaPost /></ErrorBoundary>} />
                <Route path="criacrm" element={<ErrorBoundary><CriaCrm /></ErrorBoundary>} />
                <Route path="criacrm/clientes" element={<ErrorBoundary><CriaCrm /></ErrorBoundary>} />
                <Route path="criacrm/tarefas" element={<ErrorBoundary><CriaCrm /></ErrorBoundary>} />
                <Route path="criacrm/calendario" element={<ErrorBoundary><CriaCrm /></ErrorBoundary>} />
                <Route path="criacrm/pipeline" element={<ErrorBoundary><CriaCrm /></ErrorBoundary>} />
                <Route path="criacrm/metas" element={<ErrorBoundary><CriaCrm /></ErrorBoundary>} />
                <Route path="criacrm/contratos" element={<ErrorBoundary><CriaCrm /></ErrorBoundary>} />
                <Route path="criacrm/linkbio" element={<ErrorBoundary><CriaCrm /></ErrorBoundary>} />
                <Route path="criacrm/:id" element={<ErrorBoundary><CriaCrmClient /></ErrorBoundary>} />
                {/* Cria Caixa: cada seção é uma rota de verdade
                    (/criacaixa/empresa/calendario, /pessoal/orcamento, …).
                    Catch-all: o próprio componente lê o contexto e a seção do path. */}
                <Route path="criacaixa/*" element={<ErrorBoundary><CriaCaixa /></ErrorBoundary>} />
                <Route path="parceria" element={<ErrorBoundary><Parceria /></ErrorBoundary>} />
                <Route path="relatorio" element={<ErrorBoundary><RelatorioGerencial /></ErrorBoundary>} />
                <Route path="comissoes" element={<ErrorBoundary><Comissoes /></ErrorBoundary>} />
                <Route path="contas" element={<ErrorBoundary><Contas /></ErrorBoundary>} />
                {/* Configurações da social mídia: era uma janela, virou página (06/11/2026). */}
                <Route path="configuracoes" element={<ErrorBoundary><ConfiguracoesGestor /></ErrorBoundary>} />
                <Route path="conectar-ia" element={<ErrorBoundary><ConectarIAPage /></ErrorBoundary>} />
                <Route path="hubcria" element={<ErrorBoundary><HubCria /></ErrorBoundary>} />
                <Route path="clientes" element={<ErrorBoundary><Clientes /></ErrorBoundary>} />
                <Route path="clientes/:id" element={<ErrorBoundary><ClienteHub /></ErrorBoundary>} />
                <Route path="clientes/:id/:tab" element={<ErrorBoundary><ClienteHub /></ErrorBoundary>} />
                <Route path="aprovacoes" element={<ErrorBoundary><Aprovacoes /></ErrorBoundary>} />
                {/* PARCEIRO: a fila de quem produz pras agências mora na MESMA
                    casca da gestão. Uma conta, dois papéis (Walter, 31/08). */}
                <Route path="demandas" element={<ErrorBoundary><MinhasDemandas /></ErrorBoundary>} />
                {/* A agenda DELE (circuito 11, 16/09/2026): entregas com prazo,
                    gravações em que foi escalado e as tarefas dele, num mês só. */}
                <Route path="minha-agenda" element={<ErrorBoundary><ParceiroAgenda /></ErrorBoundary>} />
                <Route path="entregues" element={<ErrorBoundary><ParceiroEntregues /></ErrorBoundary>} />
                {/* O extrato do mês (circuito 12): o que foi feito, por cliente
                    e por contratante, com PDF. */}
                <Route path="extrato" element={<ErrorBoundary><ParceiroExtrato /></ErrorBoundary>} />
                <Route path="combinados" element={<ErrorBoundary><ParceiroCombinados /></ErrorBoundary>} />
                <Route path="parceiro-pro" element={<ErrorBoundary><ParceiroPro /></ErrorBoundary>} />
                <Route path="minha-bio" element={<ErrorBoundary><ParceiroMinhaBio /></ErrorBoundary>} />
                <Route path="marcas" element={<ErrorBoundary><ParceiroMarcas /></ErrorBoundary>} />
                {/* Cachê saiu de dentro de "Marcas que atendo": dinheiro tem tela própria. */}
                <Route path="caches" element={<ErrorBoundary><ParceiroCaches /></ErrorBoundary>} />
                {/* Caixa de mensagens do prestador (Walter, 29/12/2026): conversas das peças e do Criakut num lugar só. */}
                <Route path="mensagens" element={<ErrorBoundary><ParceiroMensagens /></ErrorBoundary>} />
                <Route path="agenda" element={<ErrorBoundary><AgendaCriacao /></ErrorBoundary>} />
                <Route path="captacao" element={<ErrorBoundary><CriaCaptacao /></ErrorBoundary>} />
                <Route path="equipe" element={<SoOperacao><ErrorBoundary><Equipe /></ErrorBoundary></SoOperacao>} />
                {/* Abas da Equipe (28/09/2026): produção, conversas e pessoas. */}
                <Route path="equipe/:aba" element={<SoOperacao><ErrorBoundary><Equipe /></ErrorBoundary></SoOperacao>} />
                {/* CRIAKUT (só convidados até abrir: o item do menu só aparece pra quem tem acesso). Doc "Criakut: ecossistema, fluxo e plano". */}
                <Route path="criakut" element={<ErrorBoundary><Criakut /></ErrorBoundary>} />
                <Route path="criakut/:slug" element={<ErrorBoundary><Criakut /></ErrorBoundary>} />
                <Route path="lixeira" element={<ErrorBoundary><Lixeira /></ErrorBoundary>} />
                {/* Tutoriais em vídeo: a mesma tela do /app, com a trilha da agência (ou do parceiro). */}
                <Route path="tutoriais" element={<ErrorBoundary><Tutoriais /></ErrorBoundary>} />
              </Route>
              {/* LINK CURTO DA BIO (Walter, 01/09): app.criasocialclub.com.br/bio/nome
                  ficava gigante na bio do Instagram. Com o apanhador de raiz, a
                  bio também responde SEM o /bio/ no caminho, e é isso que deixa
                  um domínio curto (cria.bio.br) apontar direto pro app:
                  cria.bio.br/gabriela abre a página da Gabriela. Fica por
                  ÚLTIMO de propósito: toda rota de verdade ganha dele, e um
                  endereço que não é slug de ninguém cai no "página não existe"
                  da própria BioPage. */}
              {/* MEDIA KIT PÚBLICO (06/11/2026): criaclub.bio/nome/kit e /nome/kit/versao. */}
              <Route path="/:slug/kit" element={<ErrorBoundary fallback={<BioQuebrou />}><MediaKitPublico /></ErrorBoundary>} />
              <Route path="/:slug/kit/:versao" element={<ErrorBoundary fallback={<BioQuebrou />}><MediaKitPublico /></ErrorBoundary>} />
              <Route path="/:slug" element={<ErrorBoundary fallback={<BioQuebrou />}><BioPage /></ErrorBoundary>} />
              <Route path="/:slug/p/:itemSlug" element={<ErrorBoundary fallback={<BioQuebrou />}><BioPage /></ErrorBoundary>} />
              <Route path="/:slug/blog/:itemSlug" element={<ErrorBoundary fallback={<BioQuebrou />}><BioPage /></ErrorBoundary>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        </TooltipProvider>
      </AccountProvider>
    </AuthProvider>
  </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
