import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTravarRolagem } from "@/hooks/useTravarRolagem";
import { NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  Home, Lightbulb, Kanban, CalendarDays,
  BookOpen, Archive, GraduationCap, FolderOpen, ListTodo, BookMarked, Settings, Menu, Search, LogOut, Grid3X3, Link2, ClipboardCheck, Handshake, Maximize2, Minimize2, Instagram, BarChart3, ShieldCheck, PlayCircle, Clapperboard, Wand2, TrendingUp, IdCard, Trash2, Gem, Video, Globe, MessageSquarePlus, UsersRound, Briefcase,
  Type, Sticker, Bot, ChevronDown, X } from "lucide-react";
import { useAcessoCriakut } from "@/hooks/useCriakut";
import { useSouParceiro } from "@/hooks/useParceiro";
import { useActiveAccount } from "@/contexts/AccountContext";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { toast } from "sonner";
import { useCriaAI } from "@/contexts/CriaAIContext";
import { PlanTag } from "@/components/shared/PlanTag";
import { FeedbackDialog } from "@/components/FeedbackButton";
import { IconeComunidade, useAbrirComunidade } from "@/components/ComunidadeCria";
import { useTemSocialMidia } from "@/hooks/useTemSocialMidia";
import { useTier } from "@/hooks/useTier";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ARO_INSTA, TOM, tomVars, type Tom } from "@/lib/visualCriador";

const leftItems = [
  { title: "Início", url: "/app", icon: Home, exact: true },
  { title: "Ideias", url: "/app/ideias", icon: Lightbulb },
];

const rightItems = [
  { title: "Criando", url: "/app/criando", icon: Kanban },
];

type MoreItem = { title: string; url: string; icon: typeof Home; hot?: boolean; desc?: string; soComSocialMidia?: boolean };
const MORE_SECTIONS: { title: string; items: MoreItem[] }[] = [
  { title: "Criar", items: [
    // Ordem pedida pelo Walter (31/08): Produção, Ideias, Tarefas.
    { title: "Em produção", url: "/app/criando", icon: Kanban, desc: "Seu kanban de posts" },
    { title: "Ideias", url: "/app/ideias", icon: Lightbulb, desc: "Banco de ideias e ganchos" },
    { title: "Tarefas", url: "/app/tarefas", icon: ListTodo, desc: "O que falta pra cada post sair" },
  ]},
  // Mundo CRIA acima de Planejar (Walter, 04/09), igual ao menu do desktop.
  { title: "Mundo CRIA", items: [
    // Walter, 24/12/2026: Tendências em primeiro no Mundo CRIA e nomes no padrão "Cria X".
    { title: "Tendências", url: "/app/tendencias", icon: TrendingUp, hot: true, desc: "O que tá bombando no nicho" },
    { title: "Cria Plano", url: "/app/autopilot", icon: Wand2, hot: true, desc: "Cronograma do mês com a Cria IA" },
    { title: "Cria Stories", url: "/app/stories", icon: Clapperboard, desc: "Plano de stories da semana" },
    { title: "Cria Prompter", url: "/app/prompter", icon: Video, hot: true, desc: "Teleprompter com comando de voz" },
    { title: "Cria Frase", url: "/app/foto-com-frase", icon: Type, desc: "Sua foto com frase em alta" },
    // Walter, 24/12/2026: figurinhas à mão no dia a dia, não só dentro dos stories.
    { title: "Cria Figurinhas", url: "/app/figurinhas", icon: Sticker, hot: true, desc: "Copia e cola no story" },
    // Walter, 24/12/2026: conector do Cria pro ChatGPT, Claude e Perplexity.
    { title: "Cria na sua IA", url: "/app/conectar-ia", icon: Bot, hot: true, desc: "Seu Cria no ChatGPT e no Claude" },
  ]},
  { title: "Planejar", items: [
    { title: "Meu Feed", url: "/app/feed", icon: Grid3X3, desc: "Prévia do seu feed" },
    // Filtrado na renderização: só aparece quando a conta tem social mídia
    // vinculada (é ela quem aprova por ali). Ver soComSocialMidia abaixo.
    { title: "Aprovações", url: "/app/aprovacao", icon: ClipboardCheck, desc: "O que espera seu ok", soComSocialMidia: true },
    { title: "Calendário & Metas", url: "/app/metas", icon: CalendarDays, desc: "Calendário e objetivos" },
    { title: "Arquivos", url: "/app/arquivos", icon: FolderOpen },
  ]},
  { title: "Resultados", items: [
    { title: "Insights", url: "/app/insights", icon: Instagram },
    { title: "Relatórios", url: "/app/relatorios", icon: BarChart3 },
    { title: "Histórico", url: "/app/historico", icon: Archive },
  ]},
  { title: "Minha marca", items: [
    { title: "Brandbook", url: "/app/brandbook", icon: BookMarked, desc: "Identidade, tom e persona" },
    { title: "Link na bio", url: "/app/linkinbio", icon: Link2 },
    { title: "Media Kit", url: "/app/media-kit", icon: IdCard, hot: true, desc: "Seu portfólio pra marcas" },
    { title: "Biblioteca", url: "/app/biblioteca", icon: BookOpen },
  ]},
  { title: "Aprender", items: [
    { title: "Cursos", url: "/app/aprender", icon: GraduationCap },
    { title: "Tutoriais", url: "/app/tutoriais", icon: PlayCircle },
  ]},
  { title: "Mais", items: [
    { title: "Parcerias", url: "/app/collabs", icon: Handshake },
    // PLANOS. Eu tinha colocado o item só no menu lateral do DESKTOP e a maior
    // parte dessa gente vive no celular. Ou seja: quem quisesse fazer upgrade,
    // pelo celular, não tinha por onde. Você não pode esconder a porta de quem
    // está tentando te pagar.
    { title: "Planos", url: "/app/assinar", icon: Gem, desc: "Ver planos e fazer upgrade" },
    { title: "Lixeira", url: "/app/lixeira", icon: Trash2 },
    { title: "Configurações", url: "/app/configuracoes", icon: Settings },
  ]},
];

/* Tom de cada grupo do menu (Walter, 28/12/2026). Mesmas cores da grade de
   antes, agora nos tons de visualCriador: faixa cheia no título do grupo e
   quadradinho claro atrás de cada ícone, igual à social mídia. */
const TOM_DO_GRUPO: Record<string, Tom> = {
  "Parceiro": "areia",
  "Criar": "laranja",
  "Mundo CRIA": "rosa",
  "Planejar": "azul",
  "Resultados": "verde",
  "Minha marca": "amarelo",
  "Aprender": "lilas",
  "Mais": "areia",
};
const tomDoGrupo = (titulo: string): Tom => TOM_DO_GRUPO[titulo] ?? "areia";
const NOME_DO_PLANO: Record<string, string> = { studio: "Studio", pro: "Pro", essencial: "Essencial", none: "Sem plano" };

/* GRUPOS QUE ABREM E FECHAM (Walter, 28/12/2026: "no celular teria que ter a
   opção de expandir ou retrair cada menu para não ficar com todas as opções à
   vista toda hora, igual tem no computador"). Mesma regra do AppRail: a
   escolha fica guardada por aparelho e o grupo da tela atual abre sozinho,
   sem gravar. Padrão: só o Mundo CRIA aberto, porque Criar já está quase todo
   na barra de baixo (Ideias e Em produção). */
const MENU_ABERTOS_KEY = "cria_menu_celular_abertos_v1";
const MENU_ABERTOS_PADRAO = ["Mundo CRIA"];
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* BARRA QUE ENCOLHE AO ROLAR (Walter, 25/11/2026, mockup aprovado). Rolando
   pra baixo, a barra fica menor e s\u00f3 com \u00edcones; rolando pra cima ou perto do
   topo, volta inteira. Quem rola \u00e9 a janela (o <main> do AppLayout n\u00e3o tem
   rolagem pr\u00f3pria). A folga de 6px ignora o tremido do dedo. */
function useEncolherAoRolar(desligado: boolean) {
  const [mini, setMini] = useState(false);
  const ultimo = useRef(0);
  useEffect(() => {
    if (desligado) { setMini(false); return; }
    ultimo.current = window.scrollY;
    let quadro = 0;
    const onScroll = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y < 40) setMini(false);
        else if (y > ultimo.current + 6) setMini(true);
        else if (y < ultimo.current - 6) setMini(false);
        ultimo.current = y;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(quadro); };
  }, [desligado]);
  return mini;
}

// Curva com um pouco de mola, a mesma do mockup aprovado.
const MOLA = "cubic-bezier(.34,1.25,.64,1)";

export function BottomBar() {
  const [moreOpen, setMoreOpen] = useState(false);
  useTravarRolagem(moreOpen);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { openCria } = useCriaAI();
  const { profile } = useProfile();
  const { temSocialMidia } = useTemSocialMidia();
  const { temAcesso: temCriakut } = useAcessoCriakut();
  // Parceiro na própria conta de criadora: porta de volta pra bancada (igual ao AppRail).
  const { data: souParceiro } = useSouParceiro();
  const { isManaging } = useActiveAccount();
  const portaDaBancada = souParceiro && !isManaging
    ? [{ title: "Parceiro", items: [{ title: "Clientes e demandas", url: "/socialmidia/dashboard", icon: Briefcase, desc: "Sua carteira e a fila das agências" }] as MoreItem[] }]
    : [];
  const base = [...portaDaBancada, ...MORE_SECTIONS].map((s) => ({
    ...s,
    items: s.items.filter((i) => !i.soComSocialMidia || temSocialMidia),
  })).map((s) => s.title === "Mais" && temCriakut
    ? { ...s, items: [{ title: "Criakut", url: "/app/criakut", icon: UsersRound, desc: "Ache social mídia, designer, editor e filmmaker" }, ...s.items] }
    : s);
  const sections = profile?.role === "admin"
    ? base.map((s) => s.title === "Mais"
        ? { ...s, items: [...s.items, { title: "Admin", url: "/app/cf-admin-panel", icon: ShieldCheck }] }
        : s)
    : base;
  const allMoreItems = sections.flatMap((s) => s.items);

  const [busca, setBusca] = useState("");
  const termo = semAcento(busca.trim());
  const casa = (i: MoreItem) => !termo || semAcento(i.title).includes(termo) || semAcento(i.desc ?? "").includes(termo);
  const grupos = sections.map((s) => ({ ...s, items: s.items.filter(casa) })).filter((s) => s.items.length > 0);
  const [abertos, setAbertos] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(MENU_ABERTOS_KEY);
      return new Set(raw ? (JSON.parse(raw) as string[]) : MENU_ABERTOS_PADRAO);
    } catch { return new Set(MENU_ABERTOS_PADRAO); }
  });
  // Grupo aberto só porque a tela atual mora nele: não entra no que é gravado.
  const [abertoPelaTela, setAbertoPelaTela] = useState<string | null>(null);
  const alternarGrupo = (titulo: string) => {
    const next = new Set(abertos);
    const estavaAberto = next.has(titulo) || abertoPelaTela === titulo;
    if (abertoPelaTela === titulo) setAbertoPelaTela(null);
    if (estavaAberto) next.delete(titulo); else next.add(titulo);
    setAbertos(next);
    // Só o toque da pessoa grava (abrir pela tela atual não conta como escolha).
    try { localStorage.setItem(MENU_ABERTOS_KEY, JSON.stringify([...next])); } catch { /* noop */ }
  };
  const { tier } = useTier();
  /* "Você mais usa": os módulos que a pessoa mais abriu em 30 dias (RPC
     meus_modulos_mais_usados, lê o contador do RastroDeTelas). Só busca quando
     o menu abre. O que já mora na barra de baixo fica de fora. Sem a RPC ou
     com pouco uso, a linha simplesmente não aparece. */
  const { data: modulosUsados } = useQuery<string[]>({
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
  const NA_BARRA = ["/app", "/app/ideias", "/app/criando"];
  const maisUsados = (modulosUsados ?? [])
    .map((m) => {
      const sec = sections.find((s) => s.items.some((i) => i.url === `/app/${m}`));
      const item = sec?.items.find((i) => i.url === `/app/${m}`);
      return item && sec && !NA_BARRA.includes(item.url) ? { item, tom: tomDoGrupo(sec.title) } : null;
    })
    .filter((x): x is { item: MoreItem; tom: Tom } => !!x)
    .slice(0, 4);
  const [searchParams, setSearchParams] = useSearchParams();
  const onCriando = location.pathname === "/app/criando";
  const overview = searchParams.get("view") === "overview";
  const toggleOverview = () => {
    const next = new URLSearchParams(searchParams);
    if (overview) next.delete("view"); else next.set("view", "overview");
    setSearchParams(next, { replace: true });
  };

  const comunidade = useAbrirComunidade();
  const handleSignOut = async () => {
    setMoreOpen(false);
    await signOut();
    navigate("/");
  };

  const isActive = (url: string, exact?: boolean) => {
    if (exact) return location.pathname === url;
    return location.pathname.startsWith(url);
  };

  const isMoreActive = allMoreItems.some(item => location.pathname.startsWith(item.url));
  // Ao abrir o menu, o grupo da tela atual aparece aberto (sem gravar).
  const grupoDaTela = sections.find((s) => s.items.some((i) => isActive(i.url)))?.title;
  useEffect(() => {
    if (moreOpen) setAbertoPelaTela(grupoDaTela ?? null);
  }, [moreOpen, grupoDaTela]);
  const grupoAberto = (titulo: string) => !!termo || abertos.has(titulo) || abertoPelaTela === titulo;
  const nome = profile?.name || "Seu perfil";
  const mini = useEncolherAoRolar(moreOpen);

  /* Casa do marcador na grade de 5: Início 0, Ideias 1, (Cria IA 2), Criando 3,
     Menu 4. As abas da barra vêm antes do Menu porque Ideias e Criando também
     estão no menu e acenderiam o Menu. Fora disso, sem marcador. */
  const casaAtiva = moreOpen ? 4
    : isActive("/app", true) ? 0
    : isActive("/app/ideias") ? 1
    : isActive("/app/criando") ? 3
    : isMoreActive ? 4 : -1;

  // Texto grande (Walter, 29/11/2026): a letra do menu cresce até 13px e para,
  // senão "Resultados" e "Configurações" vazavam da casa com o texto em 135%.
  const rotulo = cn("overflow-hidden whitespace-nowrap text-[min(0.71875rem,13px)] font-body transition-[opacity,max-height] duration-300",
    mini ? "max-h-0 opacity-0" : "max-h-4 opacity-100");

  const renderNavItem = (item: { title: string; url: string; icon: typeof Home; exact?: boolean }) => {
    const active = isActive(item.url, item.exact);
    return (
      <NavLink
        key={item.url}
        to={item.url}
        className={cn("dock-mola relative z-10 flex min-w-[56px] flex-col items-center justify-center px-2",
          mini ? "min-h-[40px] gap-0" : "min-h-[48px] gap-1")}
      >
        <item.icon
          className={cn("h-5 w-5 transition-colors", active ? "text-primary" : "text-muted-foreground")}
          strokeWidth={active ? 2 : 1.5}
        />
        <span className={cn(rotulo, active ? "text-primary font-semibold" : "text-muted-foreground font-medium")}>
          {item.title}
        </span>
      </NavLink>
    );
  };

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
          /* MENU FLUTUANTE (Walter, 09/11/2026: "a borda inferior fica toda
             branca"). Antes a folha descia até o fim da tela e reservava 96px
             vazios embaixo pra barra de baixo não cobrir os itens. Agora ela
             para logo acima da barra, com os quatro cantos redondos, e a barra
             fica sobre o fundo escurecido. */
          className="fixed left-3 right-3 z-40 md:hidden bg-card border border-border rounded-[28px] shadow-warm-lg overflow-hidden flex flex-col"
          style={{ bottom: 'calc(88px + env(safe-area-inset-bottom, 0px))', maxHeight: 'calc(100dvh - 88px - env(safe-area-inset-bottom, 0px) - env(safe-area-inset-top, 0px) - 24px)' }}
        >
          {/* MENU EM GRUPOS QUE ABREM E FECHAM (Walter, 28/12/2026, mockup
              aprovado). Substitui a grade de blocos de 12/11: 28 quadrados
              iguais à vista o tempo todo. Agora é o padrão de app (Ajustes do
              iPhone, Instagram, Canva): quem está logado no topo, busca, os
              mais usados em bolinha de story e cada grupo numa faixa da cor
              dele, que abre e fecha. Nenhum item saiu. */}
          <div className="px-4 pt-3 pb-3 shrink-0">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/25" />
            <div className="flex items-center gap-3">
              <span className="h-12 w-12 shrink-0 rounded-full p-[2.5px]" style={{ background: ARO_INSTA }}>
                <Avatar className="h-full w-full border-2 border-card">
                  <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
                  <AvatarFallback className="font-display font-extrabold">{nome.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-[1.0625rem] font-extrabold leading-tight text-foreground">{nome}</h2>
                <NavLink to="/app/assinar" onClick={() => setMoreOpen(false)} className="text-[0.75rem] font-body font-bold text-muted-foreground">
                  Plano {NOME_DO_PLANO[tier] ?? "Sem plano"} · <span className="text-primary">ver planos</span>
                </NavLink>
              </div>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label="Fechar menu"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card active:scale-95 transition-transform">
                <X className="h-[18px] w-[18px] text-foreground" strokeWidth={2} />
              </button>
            </div>
          </div>
          {/* min-h-0: sem ele o filho de um flex-col cresce até o tamanho do conteúdo, é
              cortado pelo pai (overflow-hidden) e nunca rola; o dedo então rolava a
              página de trás. overscroll-contain: ao chegar no fim, não passa pra trás. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-4">
            <label className="mb-4 flex items-center gap-2.5 rounded-full bg-muted px-4 py-3 text-muted-foreground">
              <Search className="h-[17px] w-[17px] shrink-0" strokeWidth={2} />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar no Cria" aria-label="Buscar no menu"
                className="min-w-0 flex-1 bg-transparent text-[0.90625rem] font-body text-foreground placeholder:text-muted-foreground outline-none" />
            </label>

            {!termo && maisUsados.length >= 2 && (
              <div className="mb-4">
                <p className="mb-2.5 px-1 text-[0.9375rem] font-display font-extrabold text-foreground">Você mais usa</p>
                <div className="grid grid-cols-4 gap-2">
                  {maisUsados.map(({ item, tom }) => (
                    <NavLink key={"mu" + item.url} to={item.url} onClick={() => setMoreOpen(false)}
                      className="flex flex-col items-center gap-1.5 active:scale-[0.96] transition-transform">
                      <span className="h-[58px] w-[58px] rounded-full p-[2.5px]" style={{ background: ARO_INSTA }}>
                        <span className="tom-claro flex h-full w-full items-center justify-center rounded-full border-2 border-card" style={tomVars(tom)}>
                          <item.icon className="h-[22px] w-[22px]" strokeWidth={1.9} />
                        </span>
                      </span>
                      <span className="line-clamp-2 max-w-full text-center text-[0.6875rem] font-body font-bold leading-tight text-foreground">{item.title}</span>
                    </NavLink>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {grupos.map((sec) => {
                const tom = tomDoGrupo(sec.title);
                const aberto = grupoAberto(sec.title);
                return (
                  <section key={sec.title} className="overflow-hidden rounded-[20px] border border-border bg-card" style={tomVars(tom)}>
                    <button type="button" onClick={() => alternarGrupo(sec.title)} aria-expanded={aberto} disabled={!!termo}
                      className="tom-forte flex min-h-[52px] w-full items-center gap-2.5 px-4 text-left">
                      <span className="flex-1 font-display text-[1rem] font-extrabold">{sec.title === "Mundo CRIA" ? "Mundo Cria" : sec.title}</span>
                      <span className="text-[0.75rem] font-body font-bold opacity-80">{sec.items.length}</span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/85 text-[#0A0A0A]">
                        <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", !aberto && "-rotate-90")} strokeWidth={2.4} />
                      </span>
                    </button>
                    {/* Abre/fecha deslizando (grid 0fr → 1fr), igual ao menu do computador. */}
                    <div aria-hidden={!aberto} className={cn("grid transition-[grid-template-rows] duration-200 ease-out", aberto ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
                      <div className="overflow-hidden">
                        <ul className="flex flex-col p-1.5">
                          {sec.items.map((item) => (
                            <li key={item.url + item.title}>
                              <NavLink to={item.url} onClick={() => setMoreOpen(false)} tabIndex={aberto ? 0 : -1}
                                className={cn("flex min-h-[52px] items-center gap-3 rounded-[14px] px-2.5 active:bg-muted transition-colors",
                                  isActive(item.url) && "bg-muted")}>
                                <span className="tom-claro flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]">
                                  <item.icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[0.9375rem] font-body font-bold leading-tight text-foreground">{item.title}</span>
                                  {item.desc && <span className="block truncate text-[0.75rem] font-body text-muted-foreground">{item.desc}</span>}
                                </span>
                                <PlanTag to={item.url} />
                              </NavLink>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>

            {termo && grupos.length === 0 && (
              <p className="py-6 text-center text-[0.875rem] font-body text-muted-foreground">Nada com esse nome no menu.</p>
            )}

            {/* Comunidade, Feedback e Sair: três botões iguais no fim, como no mockup. */}
            {!termo && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {comunidade.url && (
                  <button type="button" onClick={() => { setMoreOpen(false); comunidade.abrir(); }}
                    className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[18px] border border-border bg-card active:scale-[0.97] transition-transform">
                    <IconeComunidade className="h-5 w-5 text-[#01A652]" />
                    <span className="text-[0.75rem] font-body font-bold text-foreground">Comunidade</span>
                  </button>
                )}
                {/* Feedback: abre o mesmo diálogo do desktop, mas acessível no celular. */}
                <button type="button" onClick={() => { setMoreOpen(false); setFeedbackOpen(true); }}
                  className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[18px] border border-border bg-card active:scale-[0.97] transition-transform">
                  <MessageSquarePlus className="h-5 w-5 text-foreground" strokeWidth={1.9} />
                  <span className="text-[0.75rem] font-body font-bold text-foreground">Feedback</span>
                </button>
                <button type="button" onClick={handleSignOut}
                  className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[18px] border border-border bg-card active:scale-[0.97] transition-transform">
                  <LogOut className="h-5 w-5 text-destructive" strokeWidth={1.9} />
                  <span className="text-[0.75rem] font-body font-bold text-destructive">Sair</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="barra-de-baixo fixed bottom-0 left-0 right-0 z-50 md:hidden pointer-events-none"
           style={{ paddingBottom: 'calc(14px + env(safe-area-inset-bottom,0px))' }}>
        {/* BARRA DE BAIXO INTEIRA (Walter, 12/11/2026, mockup em tela real
            aprovado). Antes era uma pílula de 200px com botões de 41x39 e o
            Menu numa bolinha solta, sem nome. Agora é uma peça só, de ponta a
            ponta, com cinco espaços iguais (toque de 48px no mínimo) e o Menu
            com nome. Continua flutuando, com os cantos redondos. */}
        <div className="relative flex items-center justify-center px-3 pointer-events-auto">
          {onCriando && (
            <button type="button" onClick={toggleOverview} aria-label={overview ? "Sair da visão geral" : "Visão geral"}
              className={cn("absolute -top-[62px] right-3 h-[52px] w-[52px] rounded-full flex items-center justify-center active:scale-95 transition-transform",
                overview ? "bg-gradient-to-br from-primary to-pink-400 shadow-lg shadow-primary/30" : "dock-pill")}>
              {overview ? <Minimize2 className="h-5 w-5 text-white" strokeWidth={2} />
                        : <Maximize2 className="h-5 w-5 text-muted-foreground" strokeWidth={1.9} />}
            </button>
          )}
          {/* Encolhe ao rolar: 64px com nome, 52px só com ícone (e mais estreita). */}
          <div className={cn("dock-pill relative grid w-full grid-cols-5 items-center justify-items-center rounded-[32px] px-1.5",
                 mini ? "h-[52px] max-w-[300px]" : "h-16 max-w-[440px]")}
               style={{ transition: `height .42s ${MOLA}, max-width .42s ${MOLA}` }}>
            {/* MARCADOR QUE DESLIZA (Walter, 25/11/2026). Pílula clara na cor do
                tema atrás da aba aberta. As 5 casas têm a mesma largura, então
                basta andar 100% da casa por posição, sem medir nada. */}
            {casaAtiva >= 0 && (
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1.5 right-1.5">
                <span className="flex h-full w-1/5 items-center justify-center"
                      style={{ transform: `translateX(${casaAtiva * 100}%)`, transition: `transform .42s cubic-bezier(.34,1.3,.64,1)` }}>
                  <span className={cn("w-16 rounded-[24px] bg-primary/[0.13] transition-[height] duration-300", mini ? "h-10" : "h-12")} />
                </span>
              </span>
            )}
            {leftItems.map(renderNavItem)}
            <button type="button" onClick={() => openCria()} aria-label="cria"
              /* Halo amarelo suave (25/11/2026): o botão segue sendo o centro sem pesar. */
              className={cn("dock-mola relative z-10 rounded-full bg-[#FFCF03] flex items-center justify-center shadow-[0_0_0_4px_rgba(255,207,3,.22),0_8px_16px_-6px_rgba(0,0,0,.25)]",
                mini ? "h-10 w-10" : "h-12 w-12")}
              style={{ transition: `transform .32s cubic-bezier(.34,1.6,.64,1), width .42s ${MOLA}, height .42s ${MOLA}` }}>
              {/* Selo das Criaturas, o mesmo do topo do chat da Cria IA (Walter, 09/11/2026). */}
              <img src="/logo-icon-sm.png" alt="" draggable={false} className={cn("object-contain transition-[width,height] duration-300", mini ? "h-[27px] w-[27px]" : "h-[32px] w-[32px]")} />
            </button>
            {rightItems.map(renderNavItem)}
            <button type="button" onClick={() => { setBusca(""); setMoreOpen(!moreOpen); }} aria-label="Menu" aria-expanded={moreOpen}
              className={cn("dock-mola relative z-10 flex min-w-[56px] flex-col items-center justify-center px-2",
                mini ? "min-h-[40px] gap-0" : "min-h-[48px] gap-1")}>
              <Menu className={cn("h-5 w-5 transition-colors", casaAtiva === 4 ? "text-primary" : "text-muted-foreground")} strokeWidth={casaAtiva === 4 ? 2 : 1.5} />
              <span className={cn(rotulo, casaAtiva === 4 ? "text-primary font-semibold" : "text-muted-foreground font-medium")}>Menu</span>
            </button>
          </div>
        </div>
      </div>

      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} origin="usuario" />
    </>
  );
}
