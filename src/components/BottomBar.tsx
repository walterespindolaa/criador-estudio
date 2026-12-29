import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  Home, Lightbulb, Kanban, CalendarDays,
  BookOpen, Archive, GraduationCap, FolderOpen, ListTodo, BookMarked, Settings, Grid3X3, Link2, ClipboardCheck, Handshake, Maximize2, Minimize2, Instagram, BarChart3, ShieldCheck, PlayCircle, Clapperboard, Wand2, TrendingUp, IdCard, Trash2, Gem, Video, UsersRound, Briefcase,
  Type, Sticker, Bot } from "lucide-react";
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
import { useAbrirComunidade } from "@/components/ComunidadeCria";
import { useTemSocialMidia } from "@/hooks/useTemSocialMidia";
import { useTier } from "@/hooks/useTier";
import type { Tom } from "@/lib/visualCriador";
import { MenuCelular, type AbaDaBarra, type GrupoDaFolha, type ItemDaFolha } from "@/components/menu/MenuCelular";

const leftItems: { title: string; url: string; icon: typeof Home; exact?: boolean }[] = [
  { title: "Início", url: "/app", icon: Home, exact: true },
  { title: "Ideias", url: "/app/ideias", icon: Lightbulb },
];

const rightItems: { title: string; url: string; icon: typeof Home; exact?: boolean }[] = [
  { title: "Criando", url: "/app/criando", icon: Kanban },
];

type MoreItem = { title: string; url: string; icon: typeof Home; hot?: boolean; desc?: string; soComSocialMidia?: boolean; busca?: string };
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
    { title: "Cria Manchete", url: "/app/foto-com-frase", icon: Type, desc: "A frase que para o dedo, na sua foto" },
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
    // `busca`: a tela se chama Collabs por dentro e é assim que muita gente procura (Walter, 29/12/2026).
    { title: "Parcerias", url: "/app/collabs", icon: Handshake, busca: "collabs collab publi publis marcas parceria" },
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

/* A escolha de grupos abertos fica guardada por aparelho. Padrão: só o Mundo
   CRIA aberto, porque Criar já está quase todo na barra de baixo (Ideias e Em
   produção). */
const MENU_ABERTOS_KEY = "cria_menu_celular_abertos_v1";
const MENU_ABERTOS_PADRAO = ["Mundo CRIA"];

/* BARRA DE BAIXO E MENU DO CRIADOR. A casca (barra de vidro, marcador, folha
   em grupos) mora em components/menu/MenuCelular, a mesma da social mídia e do
   parceiro (Walter, 29/12/2026: "o menu do criador ta diferente do de social
   media, tem que padronizar"). Aqui fica só o que é do criador: abas, grupos,
   cores e quem vê o quê. */
export function BottomBar() {
  const [moreOpen, setMoreOpen] = useState(false);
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

  /* Abas da barra: Início 0, Ideias 1, (Cria IA 2), Criando 3 e o Menu por
     último (12/11/2026, "a barra tá aprovada"). */
  const abas: AbaDaBarra[] = [...leftItems, ...rightItems].map((i) => ({
    id: i.url, titulo: i.title, icon: i.icon, to: i.url, ativo: isActive(i.url, i.exact),
  }));
  const paraItem = (i: MoreItem): ItemDaFolha => ({
    id: i.url + i.title, titulo: i.title, desc: i.desc, busca: i.busca, icon: i.icon, to: i.url, ativo: isActive(i.url), selo: <PlanTag to={i.url} />,
  });
  const grupos: GrupoDaFolha[] = sections.map((s) => ({
    id: s.title,
    titulo: s.title === "Mundo CRIA" ? "Mundo Cria" : s.title,
    tom: tomDoGrupo(s.title),
    itens: s.items.map(paraItem),
  }));
  const nome = profile?.name || "Seu perfil";

  return (
    <>
      <MenuCelular
        abas={abas}
        centro={{
          posicao: leftItems.length,
          rotulo: "cria",
          onClick: () => openCria(),
          // Selo das Criaturas, o mesmo do topo do chat da Cria IA (Walter, 09/11/2026).
          conteudo: (mini) => (
            <img src="/logo-icon-sm.png" alt="" draggable={false} className={cn("object-contain transition-[width,height] duration-300", mini ? "h-[27px] w-[27px]" : "h-[32px] w-[32px]")} />
          ),
        }}
        grupos={grupos}
        cabecalho={{
          nome,
          avatarUrl: profile?.avatar_url,
          linha: (
            <NavLink to="/app/assinar" onClick={() => setMoreOpen(false)} className="text-[0.75rem] font-body font-bold text-muted-foreground">
              Plano {NOME_DO_PLANO[tier] ?? "Sem plano"} · <span className="text-primary">ver planos</span>
            </NavLink>
          ),
        }}
        maisUsados={maisUsados.map(({ item, tom }) => ({ item: paraItem(item), tom }))}
        chaveAbertos={MENU_ABERTOS_KEY}
        abertosPadrao={MENU_ABERTOS_PADRAO}
        aberto={moreOpen}
        onAbertoChange={setMoreOpen}
        abrirComunidade={comunidade.url ? comunidade.abrir : undefined}
        onFeedback={() => setFeedbackOpen(true)}
        onSair={handleSignOut}
        flutuante={onCriando ? (
          <button type="button" onClick={toggleOverview} aria-label={overview ? "Sair da visão geral" : "Visão geral"}
            className={cn("h-[52px] w-[52px] rounded-full flex items-center justify-center active:scale-95 transition-transform",
              overview ? "bg-gradient-to-br from-primary to-pink-400 shadow-lg shadow-primary/30" : "dock-pill")}>
            {overview ? <Minimize2 className="h-5 w-5 text-white" strokeWidth={2} />
                      : <Maximize2 className="h-5 w-5 text-muted-foreground" strokeWidth={1.9} />}
          </button>
        ) : undefined}
      />

      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} origin="usuario" />
    </>
  );
}
