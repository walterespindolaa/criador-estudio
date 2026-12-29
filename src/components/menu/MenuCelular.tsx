import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { vibrar } from "@/lib/vibrar";
import { NavLink, useLocation } from "react-router-dom";
import { Menu, Search, LogOut, MessageSquarePlus, ChevronDown, X, Pencil, Plus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTravarRolagem } from "@/hooks/useTravarRolagem";
import { IconeComunidade } from "@/components/ComunidadeCria";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ARO_INSTA, tomVars, type Tom } from "@/lib/visualCriador";
import { useAtalhosDoMenu } from "@/hooks/useAtalhosDoMenu";
import { chaveDoAtalho, type PerfilAtalhos } from "@/lib/atalhosDoMenu";
import type { AtalhoResolvido } from "./EditarAtalhos";

// O editor de atalhos (com o arrasto) só baixa quando a pessoa toca em Editar.
const EditarAtalhos = lazy(() => import("./EditarAtalhos"));

/* MENU DO CELULAR ÚNICO (Walter, 29/12/2026: "verifiquei que o menu do criador
   ta diferente do de social media, tem que padronizar tambem"). A barra de
   baixo aprovada (vidro do iOS 26, marcador que desliza, encolhe ao rolar,
   25/11/2026) e a folha do Menu em grupos que abrem e fecham (28/12/2026)
   nasceram no criador. Agora o criador, a social mídia e o parceiro usam ESTA
   mesma peça; cada papel só entrega as abas da barra, os grupos, a cor de cada
   grupo e os contadores. Quem vê o quê continua decidido no layout do papel. */

/** Aba da barra de baixo. */
export type AbaDaBarra = {
  id: string;
  titulo: string;
  icon: LucideIcon;
  to: string;
  ativo: boolean;
  /** Contador no canto do ícone (amarelo; vermelho pra atrasada). */
  contador?: { n: number; vermelho?: boolean };
};

/** Item dentro de um grupo da folha do Menu. */
export type ItemDaFolha = {
  id: string;
  titulo: string;
  desc?: string;
  icon: LucideIcon;
  to?: string;
  onClick?: () => void;
  ativo?: boolean;
  /** À direita da linha: selo de plano, "Ativo", preço, contador. */
  selo?: ReactNode;
  /** Outros nomes pelos quais a pessoa procura a tela na busca (ex.: "collabs" pra Parcerias). */
  busca?: string;
};
/** `id` é a chave guardada no aparelho (grupo aberto ou fechado); sem ele, vale o título. */
export type GrupoDaFolha = { id?: string; titulo: string; tom: Tom; itens: ItemDaFolha[] };
const chaveDoGrupo = (g: { id?: string; titulo: string }) => g.id ?? g.titulo;

type MenuCelularProps = {
  /** Abas da barra, na ordem. O botão do meio (se houver) entra em `centro.posicao`. */
  abas: AbaDaBarra[];
  /** Botão redondo do meio (Cria IA no criador). `conteudo` recebe se a barra está encolhida. */
  centro?: { posicao: number; rotulo: string; onClick: () => void; conteudo: (mini: boolean) => ReactNode };
  grupos: GrupoDaFolha[];
  /** Topo da folha: quem está logado e a linha de baixo (plano, papel). */
  cabecalho: { nome: string; avatarUrl?: string | null; linha: ReactNode };
  /** "Você mais usa": bolinhas de story no automático (precisa de 2 ou mais).
      Quando a pessoa edita os atalhos, a lista dela ganha desta. */
  maisUsados?: { item: ItemDaFolha; tom: Tom }[];
  /** De quem é a lista de atalhos. Sem isso, vale a área da rota (/socialmidia = social mídia). */
  perfilAtalhos?: PerfilAtalhos;
  /** Onde a escolha de grupos abertos fica guardada no aparelho, e o padrão. */
  chaveAbertos: string;
  abertosPadrao: string[];
  aberto: boolean;
  onAbertoChange: (aberto: boolean) => void;
  /** Rodapé da folha: três botões iguais. */
  abrirComunidade?: () => void;
  onFeedback: () => void;
  onSair: () => void;
  /** Botão solto acima da barra, à direita (visão geral do Criando). */
  flutuante?: ReactNode;
};

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* BARRA QUE ENCOLHE AO ROLAR (Walter, 25/11/2026, mockup aprovado). Rolando
   pra baixo, a barra fica menor e só com ícones; rolando pra cima ou perto do
   topo, volta inteira. Quem rola é a janela (o <main> dos layouts não tem
   rolagem própria). A folga de 6px ignora o tremido do dedo. */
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

/* TECLADO NA FRENTE DA FOLHA (Walter, 29/12/2026, visto no simulador do iPhone:
   ao tocar na busca a folha descia pra trás do teclado e, fechado o teclado,
   ficava encolhida no pé da tela). No app do iPhone o teclado não encolhe a
   página: ele cobre a parte de baixo, e a folha, presa no pé, ia junto. Aqui a
   área visível de verdade (visualViewport) diz quanto o teclado cobre e a
   folha passa a terminar logo acima dele. No Android o teclado encolhe a
   página inteira, a sobra dá zero e vale o desenho normal (que já usa dvh).
   Sem plugin novo: o Keyboard do Capacitor não está instalado e não precisa. */
function useTecladoNaFrente(ativo: boolean) {
  const [medida, setMedida] = useState<{ teclado: number; altura: number } | null>(null);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!ativo || !vv) { setMedida(null); return; }
    let quadro = 0;
    let estavaAberto = false;
    const medir = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const teclado = Math.round(window.innerHeight - vv.height - vv.offsetTop);
        // Menos de 80px é barra do navegador ou zoom, não teclado.
        const aberto = teclado > 80;
        if (aberto) setMedida({ teclado, altura: Math.round(vv.height) });
        else {
          setMedida(null);
          // O iPhone às vezes deixa as camadas fixas onde estavam ao fechar o
          // teclado: uma rolagem pro mesmo lugar faz ele recalcular.
          if (estavaAberto) window.scrollTo(window.scrollX, window.scrollY);
        }
        estavaAberto = aberto;
      });
    };
    medir();
    vv.addEventListener("resize", medir);
    vv.addEventListener("scroll", medir);
    return () => { vv.removeEventListener("resize", medir); vv.removeEventListener("scroll", medir); cancelAnimationFrame(quadro); };
  }, [ativo]);
  return medida;
}

// Curva com um pouco de mola, a mesma do mockup aprovado.
const MOLA = "cubic-bezier(.34,1.25,.64,1)";

export function MenuCelular({
  abas, centro, grupos: todosGrupos, cabecalho, maisUsados = [], perfilAtalhos, chaveAbertos, abertosPadrao,
  aberto: moreOpen, onAbertoChange, abrirComunidade, onFeedback, onSair, flutuante,
}: MenuCelularProps) {
  useTravarRolagem(moreOpen);
  const fechar = () => onAbertoChange(false);

  const [busca, setBusca] = useState("");
  const termo = semAcento(busca.trim());
  /* A busca acha a tela pelo nome, pela descrição, pelos outros nomes (`busca`)
     e pelo endereço dela (Walter, 29/12/2026: "colla" não achava Parcerias,
     que mora em /app/collabs e todo mundo chama de Collabs). */
  const casa = (i: ItemDaFolha) => !termo || [i.titulo, i.desc ?? "", i.busca ?? "", (i.to ?? "").split("/").pop() ?? ""]
    .some((t) => semAcento(t).includes(termo));
  const teclado = useTecladoNaFrente(moreOpen);
  // Digitou: a lista volta pro começo, pra busca e os primeiros resultados ficarem à vista.
  const rolavel = useRef<HTMLDivElement>(null);
  useEffect(() => { if (rolavel.current) rolavel.current.scrollTop = 0; }, [termo]);
  const grupos = todosGrupos.map((s) => ({ ...s, itens: s.itens.filter(casa) })).filter((s) => s.itens.length > 0);

  /* GRUPOS QUE ABREM E FECHAM (Walter, 28/12/2026: "no celular teria que ter a
     opção de expandir ou retrair cada menu para não ficar com todas as opções à
     vista toda hora, igual tem no computador"). A escolha fica guardada por
     aparelho e o grupo da tela atual abre sozinho, sem gravar. */
  const [abertos, setAbertos] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(chaveAbertos);
      return new Set(raw ? (JSON.parse(raw) as string[]) : abertosPadrao);
    } catch { return new Set(abertosPadrao); }
  });
  // Grupo aberto só porque a tela atual mora nele: não entra no que é gravado.
  const [abertoPelaTela, setAbertoPelaTela] = useState<string | null>(null);
  const alternarGrupo = (titulo: string) => { // recebe a chave do grupo
    const next = new Set(abertos);
    const estavaAberto = next.has(titulo) || abertoPelaTela === titulo;
    if (abertoPelaTela === titulo) setAbertoPelaTela(null);
    if (estavaAberto) next.delete(titulo); else next.add(titulo);
    setAbertos(next);
    // Só o toque da pessoa grava (abrir pela tela atual não conta como escolha).
    try { localStorage.setItem(chaveAbertos, JSON.stringify([...next])); } catch { /* noop */ }
  };
  // Ao abrir o menu, o grupo da tela atual aparece aberto (sem gravar).
  const grupoComTela = todosGrupos.find((s) => s.itens.some((i) => i.ativo));
  const grupoDaTela = grupoComTela ? chaveDoGrupo(grupoComTela) : undefined;
  useEffect(() => {
    if (moreOpen) setAbertoPelaTela(grupoDaTela ?? null);
  }, [moreOpen, grupoDaTela]);
  const grupoAberto = (titulo: string) => !!termo || abertos.has(titulo) || abertoPelaTela === titulo;
  const mini = useEncolherAoRolar(moreOpen);

  /* ATALHOS DA PESSOA (Walter, 29/12/2026: "a parte do você mais usa poderia
     ter a opção da pessoa de adicionar/editar/ajustar a ordem etc pra ser mais
     útil além de ser só os mais acessados"). Sem mexer, continuam os mais
     usados. Depois que ela edita, a lista dela ganha, guardada por pessoa e
     por perfil (o menu do criador e o da social mídia têm telas diferentes).
     O atalho é a rota da tela; a cor vem do grupo onde a tela mora. */
  const { pathname } = useLocation();
  const perfil: PerfilAtalhos = perfilAtalhos ?? (pathname.startsWith("/socialmidia") ? "social" : "criador");
  const atalhos = useAtalhosDoMenu(perfil, moreOpen);
  const [editando, setEditando] = useState(false);
  useEffect(() => { if (!moreOpen) setEditando(false); }, [moreOpen]);
  const telaPorChave = new Map<string, AtalhoResolvido>();
  for (const g of todosGrupos) for (const item of g.itens) {
    const chave = chaveDoAtalho(item);
    if ((item.to || item.onClick) && !telaPorChave.has(chave)) telaPorChave.set(chave, { chave, item, tom: g.tom });
  }
  const automaticos: AtalhoResolvido[] = [];
  for (const { item, tom } of maisUsados) {
    const chave = chaveDoAtalho(item);
    if (item.to && !automaticos.some((a) => a.chave === chave)) automaticos.push({ chave, item, tom });
  }
  const personalizado = atalhos.lista !== null;
  // Tela que saiu do menu da pessoa (perdeu o módulo, mudou de plano) some da fila sem quebrar.
  const atalhosNaTela: AtalhoResolvido[] = atalhos.lista
    ? atalhos.lista.map((c) => telaPorChave.get(c)).filter((a): a is AtalhoResolvido => !!a)
    : automaticos.length >= 2 ? automaticos : [];

  /* Casa do marcador: as abas (com o botão do meio ocupando a casa dele) e o
     Menu por último. As abas vêm antes do Menu porque telas da barra também
     estão no menu e acenderiam o Menu. Fora disso, sem marcador. */
  const casas = abas.length + (centro ? 1 : 0) + 1;
  const casaDaAba = (i: number) => (centro && i >= centro.posicao ? i + 1 : i);
  const abaAtiva = abas.findIndex((a) => a.ativo);
  const algumItemAtivo = todosGrupos.some((s) => s.itens.some((i) => i.ativo));
  const casaMenu = casas - 1;
  const casaAtiva = moreOpen ? casaMenu : abaAtiva >= 0 ? casaDaAba(abaAtiva) : algumItemAtivo ? casaMenu : -1;

  // Texto grande (Walter, 29/11/2026): a letra do menu cresce até 13px e para,
  // senão "Resultados" e "Configurações" vazavam da casa com o texto em 135%.
  const rotulo = cn("overflow-hidden whitespace-nowrap text-[min(0.71875rem,13px)] font-body transition-[opacity,max-height] duration-300",
    mini ? "max-h-0 opacity-0" : "max-h-4 opacity-100");

  const renderAba = (item: AbaDaBarra) => (
    <NavLink
      key={item.id}
      to={item.to}
      // Walter, 29/12/2026: toque leve ao trocar de aba, como nos apps do iPhone.
      onClick={() => vibrar("leve")}
      aria-label={item.contador && item.contador.n > 0 ? `${item.titulo}, ${item.contador.n}` : undefined}
      className={cn("dock-mola relative z-10 flex min-w-[56px] flex-col items-center justify-center px-2",
        mini ? "min-h-[40px] gap-0" : "min-h-[48px] gap-1")}
    >
      <span className="relative flex">
        <item.icon
          className={cn("h-5 w-5 transition-colors", item.ativo ? "text-primary" : "text-muted-foreground")}
          strokeWidth={item.ativo ? 2 : 1.5}
        />
        {item.contador && item.contador.n > 0 && (
          <span className={cn("absolute -right-3 -top-2 grid h-[17px] min-w-[17px] place-items-center rounded-full px-1 text-[0.59375rem] font-extrabold",
            item.contador.vermelho ? "bg-red-600 text-white" : "bg-[#FFCF03] text-[#0A0A0A]")}>{item.contador.n}</span>
        )}
      </span>
      <span className={cn(rotulo, item.ativo ? "text-primary font-semibold" : "text-muted-foreground font-medium")}>
        {item.titulo}
      </span>
    </NavLink>
  );

  const linhaDoItem = (item: ItemDaFolha) => (
    <>
      <span className="tom-claro flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]">
        <item.icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.9375rem] font-body font-bold leading-tight text-foreground">{item.titulo}</span>
        {item.desc && <span className="block truncate text-[0.75rem] font-body text-muted-foreground">{item.desc}</span>}
      </span>
      {item.selo}
    </>
  );

  return (
    <>
      {moreOpen && (
        <>
          {/* Véu escuro. A faixa de baixo, que ele não alcança no iPhone instalado, ganha um remendo em useTravarRolagem. */}
          <div className="fixed inset-0 z-40 md:hidden bg-foreground/20 backdrop-blur-sm touch-none" onClick={fechar} />
        </>
      )}
      {moreOpen && (
        <div
          role="dialog"
          aria-label="Menu"
          /* MENU FLUTUANTE (Walter, 09/11/2026: "a borda inferior fica toda
             branca"). Antes a folha descia até o fim da tela e reservava 96px
             vazios embaixo pra barra de baixo não cobrir os itens. Agora ela
             para logo acima da barra, com os quatro cantos redondos, e a barra
             fica sobre o fundo escurecido. */
          className="fixed left-3 right-3 z-40 md:hidden bg-card border border-border rounded-[28px] shadow-warm-lg overflow-hidden flex flex-col"
          /* Com o teclado cobrindo o pé da tela (app do iPhone), a folha termina
             logo acima dele e cabe na área que sobrou; sem teclado, volta ao normal. */
          data-teclado={teclado ? "na-frente" : undefined}
          style={teclado
            ? { bottom: `${teclado.teclado + 8}px`, maxHeight: `calc(${teclado.altura}px - env(safe-area-inset-top, 0px) - 16px)` }
            : { bottom: 'calc(88px + env(safe-area-inset-bottom, 0px))', maxHeight: 'calc(100dvh - 88px - env(safe-area-inset-bottom, 0px) - env(safe-area-inset-top, 0px) - 24px)' }}
        >
          {/* MENU EM GRUPOS QUE ABREM E FECHAM (Walter, 28/12/2026, mockup
              aprovado). É o padrão de app (Ajustes do iPhone, Instagram,
              Canva): quem está logado no topo, busca, os mais usados em
              bolinha de story e cada grupo numa faixa da cor dele, que abre e
              fecha. */}
          <div className="px-4 pt-3 pb-3 shrink-0">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/25" />
            <div className="flex items-center gap-3">
              <span className="h-12 w-12 shrink-0 rounded-full p-[2.5px]" style={{ background: ARO_INSTA }}>
                <Avatar className="h-full w-full border-2 border-card">
                  <AvatarImage src={cabecalho.avatarUrl ?? undefined} alt="" />
                  <AvatarFallback className="font-display font-extrabold">{cabecalho.nome.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-[1.0625rem] font-extrabold leading-tight text-foreground">{cabecalho.nome}</h2>
                {cabecalho.linha}
              </div>
              <button type="button" onClick={fechar} aria-label="Fechar menu"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card active:scale-95 transition-transform">
                <X className="h-[18px] w-[18px] text-foreground" strokeWidth={2} />
              </button>
            </div>
          </div>
          {/* min-h-0: sem ele o filho de um flex-col cresce até o tamanho do conteúdo, é
              cortado pelo pai (overflow-hidden) e nunca rola; o dedo então rolava a
              página de trás. overscroll-contain: ao chegar no fim, não passa pra trás. */}
          <div ref={rolavel} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-4">
            <label className="mb-4 flex items-center gap-2.5 rounded-full bg-muted px-4 py-3 text-muted-foreground">
              <Search className="h-[17px] w-[17px] shrink-0" strokeWidth={2} />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar no Cria" aria-label="Buscar no menu"
                className="min-w-0 flex-1 bg-transparent text-[0.90625rem] font-body text-foreground placeholder:text-muted-foreground outline-none" />
            </label>

            {editando && !termo && (
              <Suspense fallback={<p className="py-6 text-center text-[0.875rem] font-body text-muted-foreground">Abrindo...</p>}>
                <EditarAtalhos
                  atuais={atalhosNaTela}
                  grupos={todosGrupos}
                  personalizado={personalizado}
                  onMudar={(chaves) => atalhos.salvar(chaves)}
                  onAutomatico={() => { atalhos.salvar(null); setEditando(false); }}
                  onPronto={() => setEditando(false)}
                />
              </Suspense>
            )}

            {!termo && !editando && (
              <div className="mb-4">
                <div className="mb-1 flex items-center justify-between gap-2 pl-1">
                  <p className="text-[0.9375rem] font-display font-extrabold text-foreground">
                    {personalizado || atalhosNaTela.length === 0 ? "Seus atalhos" : "Você mais usa"}
                  </p>
                  <button type="button" onClick={() => setEditando(true)} aria-label="Editar atalhos"
                    className="flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-body font-bold text-primary active:bg-muted transition-colors">
                    <Pencil className="h-3.5 w-3.5" strokeWidth={2.2} /> Editar
                  </button>
                </div>
                {/* Fila deitada: quatro bolinhas à vista e a quinta aparecendo na
                    beira, pra mostrar que rola. Sangra até a borda da folha. */}
                <div className="-mx-3.5 flex gap-2 overflow-x-auto overscroll-x-contain px-3.5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {atalhosNaTela.map(({ chave, item, tom }) => {
                    const dentro = (
                      <>
                        <span className="h-[58px] w-[58px] rounded-full p-[2.5px]" style={{ background: ARO_INSTA }}>
                          <span className="tom-claro flex h-full w-full items-center justify-center rounded-full border-2 border-card" style={tomVars(tom)}>
                            <item.icon className="h-[22px] w-[22px]" strokeWidth={1.9} />
                          </span>
                        </span>
                        <span className="line-clamp-2 max-w-full text-center text-[0.6875rem] font-body font-bold leading-tight text-foreground">{item.titulo}</span>
                      </>
                    );
                    const classe = "flex w-[72px] shrink-0 flex-col items-center gap-1.5 active:scale-[0.96] transition-transform";
                    return item.to && !item.onClick ? (
                      <NavLink key={"mu" + chave} to={item.to} onClick={fechar} data-atalho={chave} className={classe}>{dentro}</NavLink>
                    ) : (
                      <button key={"mu" + chave} type="button" onClick={() => { fechar(); item.onClick?.(); }} data-atalho={chave} className={classe}>{dentro}</button>
                    );
                  })}
                  {atalhosNaTela.length === 0 && (
                    <button type="button" onClick={() => setEditando(true)}
                      className="flex w-[72px] shrink-0 flex-col items-center gap-1.5 active:scale-[0.96] transition-transform">
                      <span className="flex h-[58px] w-[58px] items-center justify-center rounded-full border-2 border-dashed border-border text-muted-foreground">
                        <Plus className="h-[22px] w-[22px]" strokeWidth={2} />
                      </span>
                      <span className="text-center text-[0.6875rem] font-body font-bold leading-tight text-foreground">Adicionar</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Editando os atalhos, o resto da folha sai da frente (a busca continua). */}
            <div className={cn("flex flex-col gap-2.5", editando && !termo && "hidden")}>
              {grupos.map((sec) => {
                const chave = chaveDoGrupo(sec);
                const aberto = grupoAberto(chave);
                const classeDaLinha = (item: ItemDaFolha) => cn("flex min-h-[52px] w-full items-center gap-3 rounded-[14px] px-2.5 text-left active:bg-muted transition-colors",
                  item.ativo && "bg-muted");
                return (
                  <section key={chave} className="overflow-hidden rounded-[20px] border border-border bg-card" style={tomVars(sec.tom)}>
                    <button type="button" onClick={() => alternarGrupo(chave)} aria-expanded={aberto} disabled={!!termo}
                      className="tom-forte flex min-h-[52px] w-full items-center gap-2.5 px-4 text-left">
                      <span className="flex-1 font-display text-[1rem] font-extrabold">{sec.titulo}</span>
                      <span className="text-[0.75rem] font-body font-bold opacity-80">{sec.itens.length}</span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/85 text-[#0A0A0A]">
                        <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", !aberto && "-rotate-90")} strokeWidth={2.4} />
                      </span>
                    </button>
                    {/* Abre/fecha deslizando (grid 0fr → 1fr). */}
                    <div aria-hidden={!aberto} className={cn("grid transition-[grid-template-rows] duration-200 ease-out", aberto ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
                      <div className="overflow-hidden">
                        <ul className="flex flex-col p-1.5">
                          {sec.itens.map((item) => (
                            <li key={item.id}>
                              {item.to && !item.onClick ? (
                                <NavLink to={item.to} onClick={fechar} tabIndex={aberto ? 0 : -1} className={classeDaLinha(item)}>
                                  {linhaDoItem(item)}
                                </NavLink>
                              ) : (
                                <button type="button" onClick={() => { fechar(); item.onClick?.(); }} tabIndex={aberto ? 0 : -1} className={classeDaLinha(item)}>
                                  {linhaDoItem(item)}
                                </button>
                              )}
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
            {!termo && !editando && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {abrirComunidade && (
                  <button type="button" onClick={() => { fechar(); abrirComunidade(); }}
                    className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[18px] border border-border bg-card active:scale-[0.97] transition-transform">
                    <IconeComunidade className="h-5 w-5 text-[#01A652]" />
                    <span className="text-[0.75rem] font-body font-bold text-foreground">Comunidade</span>
                  </button>
                )}
                {/* Feedback: abre o mesmo diálogo do desktop, mas acessível no celular. */}
                <button type="button" onClick={() => { fechar(); onFeedback(); }}
                  className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[18px] border border-border bg-card active:scale-[0.97] transition-transform">
                  <MessageSquarePlus className="h-5 w-5 text-foreground" strokeWidth={1.9} />
                  <span className="text-[0.75rem] font-body font-bold text-foreground">Feedback</span>
                </button>
                <button type="button" onClick={() => { fechar(); onSair(); }}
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
            aprovado). Uma peça só, de ponta a ponta, com espaços iguais (toque
            de 48px no mínimo) e o Menu com nome. Flutua, com os cantos redondos. */}
        <div className="relative flex items-center justify-center px-3 pointer-events-auto">
          {flutuante && <div className="absolute -top-[62px] right-3">{flutuante}</div>}
          {/* Encolhe ao rolar: 64px com nome, 52px só com ícone (e mais estreita). */}
          <div className={cn("dock-pill relative grid w-full items-center justify-items-center rounded-[32px] px-1.5",
                 mini ? "h-[52px] max-w-[300px]" : "h-16 max-w-[440px]")}
               style={{ gridTemplateColumns: `repeat(${casas}, minmax(0, 1fr))`, transition: `height .42s ${MOLA}, max-width .42s ${MOLA}` }}>
            {/* MARCADOR QUE DESLIZA (Walter, 25/11/2026). Pílula clara na cor do
                tema atrás da aba aberta. As casas têm a mesma largura, então
                basta andar 100% da casa por posição, sem medir nada. */}
            {casaAtiva >= 0 && (
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1.5 right-1.5">
                <span className="flex h-full items-center justify-center"
                      style={{ width: `${100 / casas}%`, transform: `translateX(${casaAtiva * 100}%)`, transition: `transform .42s cubic-bezier(.34,1.3,.64,1)` }}>
                  <span className={cn("w-16 rounded-[24px] bg-primary/[0.13] transition-[height] duration-300", mini ? "h-10" : "h-12")} />
                </span>
              </span>
            )}
            {abas.slice(0, centro ? centro.posicao : abas.length).map(renderAba)}
            {centro && (
              <button type="button" onClick={() => { vibrar("leve"); centro.onClick(); }} aria-label={centro.rotulo}
                /* Halo amarelo suave (25/11/2026): o botão segue sendo o centro sem pesar. */
                className={cn("dock-mola relative z-10 rounded-full bg-[#FFCF03] flex items-center justify-center shadow-[0_0_0_4px_rgba(255,207,3,.22),0_8px_16px_-6px_rgba(0,0,0,.25)]",
                  mini ? "h-10 w-10" : "h-12 w-12")}
                style={{ transition: `transform .32s cubic-bezier(.34,1.6,.64,1), width .42s ${MOLA}, height .42s ${MOLA}` }}>
                {centro.conteudo(mini)}
              </button>
            )}
            {centro && abas.slice(centro.posicao).map(renderAba)}
            <button type="button" onClick={() => { vibrar("leve"); setBusca(""); onAbertoChange(!moreOpen); }} aria-label="Menu" aria-expanded={moreOpen}
              className={cn("dock-mola relative z-10 flex min-w-[56px] flex-col items-center justify-center px-2",
                mini ? "min-h-[40px] gap-0" : "min-h-[48px] gap-1")}>
              <Menu className={cn("h-5 w-5 transition-colors", casaAtiva === casaMenu ? "text-primary" : "text-muted-foreground")} strokeWidth={casaAtiva === casaMenu ? 2 : 1.5} />
              <span className={cn(rotulo, casaAtiva === casaMenu ? "text-primary font-semibold" : "text-muted-foreground font-medium")}>Menu</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

export default MenuCelular;
