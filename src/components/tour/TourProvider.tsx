/**
 * TourProvider, cérebro do tour guiado.
 * - Mini tutorial de boas-vindas, uma vez, depois do cadastro inicial (29/11/2026)
 * - Tour de cada tela só pelo botão "?" (HelpButton): não abre mais sozinho
 * - step -1 = card de abertura (valueProp + benefícios); 0..N-1 = passos com spotlight
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import {
  areaDoTreino,
  findTourByRoute,
  resolverTour,
  findTourById,
  TRAINING_SEQUENCES,
  TOUR_MODULE_GATE,
  type TourConfig,
} from "@/lib/tours/registry";
import { useModules } from "@/hooks/useModules";
import { loadSeenTours, markTourSeen } from "@/lib/tours/progress";
import { TourOverlay } from "./TourOverlay";
import { BoasVindas } from "./BoasVindas";
import { cumprirPromessa, promessaPendente, sessaoDePromessa, ROTA_DA_PROMESSA } from "@/lib/promessaAnuncio";
import { BOAS_VINDAS, PEDIDO_BOAS_VINDAS, deveMostrarBoasVindas, varianteDaRota, type VarianteBoasVindas } from "@/lib/tours/boasVindas";

type TourContextValue = {
  active: TourConfig | null;
  step: number;
  hasTourForRoute: (pathname: string) => boolean;
  startTour: (routeOrId?: string) => void;
  /** Inicia um tour uma única vez (pra tours de modal, ex: editor de post). */
  startTourOnce: (id: string) => void;
  /** Tour completo da área atual (criador ou gestor), tela por tela. */
  startTraining: () => void;
  /** Abre de novo o mini tutorial de boas-vindas da área atual. */
  startBoasVindas: () => void;
  next: () => void;
  prev: () => void;
  skip: () => void;
};

const TourContext = createContext<TourContextValue | null>(null);

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useTour precisa estar dentro de <TourProvider>");
  return ctx;
}

/* TOUR COM DUAS VERSÕES NA MESMA ROTA (prestador, 27/11/2026). O Início é a
   home da social mídia ou a do prestador, e só dá pra saber qual depois que o
   layout termina de carregar o papel da pessoa ([data-papel-definido]). Antes
   o tour escolhia com tempo fixo e, com a rede lenta, o prestador recebia o
   roteiro da social mídia. Aqui: espera o tempo mínimo e, se o tour tiver
   versão alternativa, segue esperando o marcador (até 5 s). */
function quandoDecidir(tour: { alternativa?: unknown }, fazer: () => void, espera: number): () => void {
  let id = 0;
  let tentativas = 0;
  const tentar = () => {
    const pronto = !tour.alternativa || !!document.querySelector("[data-papel-definido]") || tentativas >= 25;
    if (pronto) { fazer(); return; }
    tentativas += 1;
    id = window.setTimeout(tentar, 200);
  };
  id = window.setTimeout(tentar, espera);
  return () => window.clearTimeout(id);
}

export function TourProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [active, setActive] = useState<TourConfig | null>(null);
  // Módulos ativos da conta: tour de módulo pago só roda com o módulo assinado
  // (nada de tour em tela trancada dizendo "você não tem acesso").
  const { modules } = useModules();
  const tourBloqueado = useCallback((id: string) => {
    const gate = TOUR_MODULE_GATE[id];
    if (!gate) return false;
    return !modules.some(m => m.code === gate && (m.status === "active" || m.status === "past_due"));
  }, [modules]);
  const [step, setStep] = useState(-1);
  const seenRef = useRef<Set<string>>(new Set());
  const [seenLoaded, setSeenLoaded] = useState(false);
  /** fila do modo treinamento: ids que ainda faltam */
  const trainingRef = useRef<string[] | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [boasVindas, setBoasVindas] = useState<VarianteBoasVindas | null>(null);

  // Carrega o progresso uma vez por sessão
  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    loadSeenTours(user.id).then(s => {
      if (alive) {
        seenRef.current = s;
        setSeenLoaded(true);
      }
    });
    return () => { alive = false; };
  }, [user?.id]);

  const begin = useCallback((tour: TourConfig) => {
    // Resolve os passos pro dispositivo atual: alvos/textos mobile e passos exclusivos.
    // Assim o tour NUNCA aponta pra um elemento que não existe nesta versão do layout.
    const isMobile = window.innerWidth < 768;
    const steps = tour.steps
      .filter(s => !(isMobile && s.skipOnMobile) && !(!isMobile && s.skipOnDesktop))
      // Passo condicional (skipIfMissing): se o alvo não está na tela AGORA, ele sai
      // do tour antes de começar, então a contagem "passo X de N" e a barra de
      // progresso já saem certas. Exceção: passo com openFirst, cujo alvo mora atrás
      // de uma aba fechada e por isso ainda não existe no DOM. Esse a gente deixa
      // entrar e o overlay decide depois de clicar na aba (ver TourOverlay).
      .filter(s => {
        if (!s.skipIfMissing || s.openFirst || s.mobileOpenFirst) return true;
        const alvo = isMobile && s.mobileTarget ? s.mobileTarget : s.target;
        return !!document.querySelector(alvo);
      })
      .map(s => ({
        ...s,
        target: isMobile && s.mobileTarget ? s.mobileTarget : s.target,
        body: isMobile && s.mobileBody ? s.mobileBody : s.body,
        // O controle que precisa ser aberto antes do alvo existir (aba, acordeão).
        openFirst: isMobile && s.mobileOpenFirst ? s.mobileOpenFirst : s.openFirst,
      }));
    setActive({ ...tour, steps });
    setStep(-1);
  }, []);

  // Modo treinamento: quando a navegação chega na rota do próximo tour da fila, inicia.
  // IMPORTANTE: o pendingId só é limpo DENTRO do timer. Limpar antes re-dispara o efeito
  // e o cleanup cancela o próprio timer (bug que travava o tour completo na 2ª tela).
  useEffect(() => {
    if (!pendingId) return;
    const tour = findTourById(pendingId);
    if (!tour || tour.route !== location.pathname) return;
    const parar = quandoDecidir(tour, () => {
      setPendingId(null);
      // A home do prestador divide a rota com a da social mídia: decide aqui.
      begin(resolverTour(tour));
    }, 250);
    return parar;
  }, [pendingId, location.pathname, begin]);

  /* O TOUR NÃO ABRE MAIS SOZINHO EM CADA ABA (Walter, 29/11/2026: "aquele tour
     que abre em cada aba poderia parar e só ter um no final desse apontando pro
     (?) da barra superior"). Antes, a primeira visita de cada tela abria o tour
     dela. Agora a pessoa vê o mini tutorial de boas-vindas uma vez e, dali em
     diante, o tour de cada tela existe só no "?". */
  useEffect(() => {
    if (!seenLoaded || !user?.id || active || pendingId || boasVindas) return;
    const variante = varianteDaRota(location.pathname);
    if (!variante || !deveMostrarBoasVindas(seenRef.current, variante)) return;
    /* NA PRIMEIRA VISITA, NÃO (Walter, 29/12/2026). Quem acabou de sair do
       cadastro inicial caía no Início e, meio segundo depois, vinham cinco telas
       de tutorial por cima da primeira ação (os Primeiros passos). O cadastro já
       deixa a marca `cria.tour-adiado` nesta sessão; com ela o tutorial espera a
       próxima visita, quando a pessoa já mexeu no app. A marca some ao fechar o
       app, e o "?" e o link ?boasvindas=1 abrem a qualquer hora. */
    try { if (sessionStorage.getItem("cria.tour-adiado") === "1") return; } catch { /* sem armazenamento: mostra agora */ }
    let id = 0;
    let tentativas = 0;
    const tentar = () => {
      // Na área da social mídia, espera o layout dizer o papel: o prestador
      // puro divide as rotas e este roteiro não é pra ele.
      const pronto = variante !== "social" || !!document.querySelector("[data-papel-definido]") || tentativas >= 25;
      if (!pronto) { tentativas += 1; id = window.setTimeout(tentar, 200); return; }
      if (variante === "social" && document.querySelector("[data-parceiro-puro]")) return;
      // Quem veio de anúncio com promessa vê primeiro o que o anúncio mostrou
      // (ver src/lib/promessaAnuncio.ts). As boas-vindas ficam pra visita seguinte.
      if (sessaoDePromessa()) return;
      const promessa = promessaPendente(user);
      if (promessa && (location.pathname === ROTA_DA_PROMESSA[promessa] || location.pathname === "/app")) return;
      setBoasVindas(variante);
    };
    id = window.setTimeout(tentar, 500); // deixa a tela montar
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `user` muda de referência a cada renovação de sessão; o id basta
  }, [location.pathname, seenLoaded, user?.id, active, pendingId, boasVindas]);

  /* PROMESSA DO ANÚNCIO, LADO CRIADOR (Walter, 30/11/2026): quem veio do
     anúncio das tendências cai nas Tendências, não no Início. Uma vez só.
     O cadastro inicial já passou: este provider só existe depois dele.
     O lado da social mídia (a conta de quanto sobra) abre no cartão do Início. */
  useEffect(() => {
    if (!user?.id || location.pathname !== "/app") return;
    if (promessaPendente(user) !== "tendencias") return;
    cumprirPromessa(user.id);
    navigate(ROTA_DA_PROMESSA.tendencias, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- idem: o id basta
  }, [user?.id, location.pathname, navigate]);

  /* VER DE NOVO (Walter, 30/11/2026: "consegue colocar no meu usuario aquela
     parte pós onboarding que criamos para eu validar"). Conta antiga nunca
     veria o tutorial: já viu mais de três tours, e essa lista fica guardada
     também no aparelho. Então ele pode ser reaberto pelo "?" a qualquer hora,
     e o endereço com ?boasvindas=1 abre direto (pra mandar o link pra alguém
     conferir). Nenhum dos dois caminhos depende do que a pessoa já viu. */
  const startBoasVindas = useCallback(() => {
    const variante = varianteDaRota(location.pathname)
      ?? (location.pathname.startsWith("/socialmidia") ? "social" : "criador");
    if (variante === "social" && document.querySelector("[data-parceiro-puro]")) return;
    setActive(null);
    setBoasVindas(variante);
  }, [location.pathname]);

  /* CONSERTO (30/11/2026): a primeira versão tirava o parâmetro do endereço e
     marcava a abertura pra 600 ms depois, no mesmo efeito. Tirar o parâmetro
     muda o endereço, o efeito rodava de novo e cancelava a própria abertura:
     o link não abria nada (Walter testou no Chrome do celular).
     Agora são dois tempos. Primeiro só anota o pedido. Depois espera a rota
     parar de mudar (o /app joga a social mídia pra /socialmidia/dashboard) e
     aí abre, já sabendo qual roteiro vale, e limpa o endereço por último.
     O pedido também pode vir guardado pelo main.tsx (PEDIDO_BOAS_VINDAS): quem
     abre o link sem estar logado passa pela tela de entrada, que joga o
     parâmetro fora antes de chegar aqui. */
  const [pedidoBoasVindas, setPedidoBoasVindas] = useState(false);
  useEffect(() => {
    if (!user?.id) return;
    const noEndereco = new URLSearchParams(location.search).get("boasvindas") === "1";
    let guardado = false;
    try { guardado = sessionStorage.getItem(PEDIDO_BOAS_VINDAS) === "1"; } catch { guardado = false; }
    if (!noEndereco && !guardado) return;
    try { sessionStorage.removeItem(PEDIDO_BOAS_VINDAS); } catch { /* ok */ }
    setPedidoBoasVindas(true);
  }, [user?.id, location.search]);

  useEffect(() => {
    if (!pedidoBoasVindas || !user?.id) return;
    // Se a rota mudar antes do tempo, este efeito recomeça a contagem. O pedido
    // só é baixado DENTRO do timer, pra o próprio efeito não se cancelar.
    const id = window.setTimeout(() => {
      setPedidoBoasVindas(false);
      startBoasVindas();
      const q = new URLSearchParams(window.location.search);
      if (q.has("boasvindas")) {
        q.delete("boasvindas");
        navigate({ pathname: window.location.pathname, search: q.toString() ? `?${q}` : "" }, { replace: true });
      }
    }, 700);
    return () => window.clearTimeout(id);
  }, [pedidoBoasVindas, user?.id, location.pathname, startBoasVindas, navigate]);

  const fecharBoasVindas = useCallback((concluiu: boolean, passo: number, destino?: string) => {
    if (!boasVindas) return;
    const id = BOAS_VINDAS[boasVindas].id;
    seenRef.current.add(id);
    if (user?.id) markTourSeen(user.id, id, concluiu, passo);
    setBoasVindas(null);
    if (concluiu && destino && destino !== location.pathname) navigate(destino);
  }, [boasVindas, user?.id, navigate, location.pathname]);

  const finish = useCallback(
    (completed: boolean) => {
      if (!active) return;
      seenRef.current.add(active.id);
      if (user?.id) markTourSeen(user.id, active.id, completed, step);
      setActive(null);
      setStep(-1);
      // Avisa a UI que o tour acabou (o drawer de Configurações fecha com isto).
      window.dispatchEvent(new Event("cria-tour-fim"));

      // Treinamento: pulou = sai do modo; concluiu = avança pra próxima tela
      if (!completed) {
        trainingRef.current = null;
        return;
      }
      const queue = trainingRef.current;
      if (queue && queue.length > 0) {
        const nextId = queue.shift()!;
        const nextTour = findTourById(nextId);
        if (nextTour) {
          setPendingId(nextId);
          navigate(nextTour.route);
        } else {
          trainingRef.current = null;
        }
        if (queue.length === 0) trainingRef.current = null;
      }
    },
    [active, step, user?.id, navigate],
  );

  const startTour = useCallback(
    (routeOrId?: string) => {
      const tour =
        (routeOrId && (findTourById(routeOrId) || findTourByRoute(routeOrId))) ||
        findTourByRoute(location.pathname);
      if (tour) begin(resolverTour(tour));
    },
    [location.pathname, begin],
  );

  /* Também não abre mais sozinho (29/11/2026): o tour de modal (ex.: editor de
     post) era o mesmo incômodo do tour de aba. Quem chama continua chamando,
     pra não mexer nas telas; a função só não faz nada. O tour segue no "?". */
  const startTourOnce = useCallback((_id: string) => { /* de propósito */ }, []);

  const startTraining = useCallback(() => {
    const area = areaDoTreino(location.pathname);
    // Módulo não assinado sai da fila: o tour completo pula a tela trancada.
    const ids = TRAINING_SEQUENCES[area].filter(id => !tourBloqueado(id));
    const firstId = ids.shift();
    if (!firstId) return;
    const first = findTourById(firstId);
    if (!first) return;
    trainingRef.current = ids;
    if (first.route === location.pathname) {
      begin(resolverTour(first));
    } else {
      setPendingId(firstId);
      navigate(first.route);
    }
  }, [location.pathname, navigate, begin, tourBloqueado]);

  const next = useCallback(() => {
    if (!active) return;
    if (step >= active.steps.length - 1) finish(true);
    else setStep(s => s + 1);
  }, [active, step, finish]);

  const prev = useCallback(() => setStep(s => Math.max(-1, s - 1)), []);
  const skip = useCallback(() => finish(false), [finish]);

  const hasTourForRoute = useCallback((p: string) => Boolean(findTourByRoute(p)), []);

  return (
    <TourContext.Provider value={{ active, step, hasTourForRoute, startTour, startTourOnce, startTraining, startBoasVindas, next, prev, skip }}>
      {children}
      {active && <TourOverlay tour={active} step={step} onNext={next} onPrev={prev} onSkip={skip} />}
      {boasVindas && !active && <BoasVindas variante={boasVindas} onFechar={fecharBoasVindas} />}
    </TourContext.Provider>
  );
}
