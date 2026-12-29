import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import { ChevronRight, ChevronsLeft, ChevronsRight, Star, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTelaLarga } from "@/hooks/useTelaLarga";
import { Logo } from "@/components/shared/Logo";
import { tomVars, type Tom } from "@/lib/visualCriador";
import { useAtalhosDoMenu } from "@/hooks/useAtalhosDoMenu";
import { chaveDoAtalho, type PerfilAtalhos } from "@/lib/atalhosDoMenu";

/* MENU LATERAL ÚNICO (Walter, 29/12/2026: "verifiquei que o menu do criador ta
   diferente do de social media, tem que padronizar tambem"). Esta é a casca do
   menu do computador que nasceu no criador (AppRail, 29/12/2026): cada área é
   uma linha só, o clique abre as telas dela num painel ao lado com a cor da
   área no topo, e aberto ou recolhido é escolha do botão de fixar. Agora o
   criador, a social mídia e o parceiro usam ESTA mesma peça; cada papel só
   entrega a lista de itens, as áreas e a cor de cada área. Nenhuma regra de
   quem vê o quê mora aqui: quem monta a lista é o layout de cada papel. */

/** Tela dentro de uma área (linha do painel ao lado). */
export type TelaDoMenu = {
  id: string;
  label: string;
  icon: LucideIcon;
  to?: string;
  /** Ação no lugar de navegar (ex.: módulo sem assinatura abre a apresentação). */
  onClick?: () => void;
  /** Se vier, manda; senão a tela acende pela rota (`to`). */
  ativo?: boolean;
  /** Selo à direita: plano, "Ativo", preço, contador. */
  selo?: ReactNode;
};

/** Linha do menu: item direto (com `to` ou `onClick`) ou área (com `telas`). */
export type ItemDoMenu = {
  id: string;
  label: string;
  icon: LucideIcon;
  to?: string;
  /** Rota exata (Início). */
  end?: boolean;
  onClick?: () => void;
  ativo?: boolean;
  telas?: TelaDoMenu[];
  /** Cor da área, no topo do painel ao lado. */
  tom?: Tom;
  /** "cheio": botão na cor do tema (Cria IA). "verde": Comunidade no WhatsApp. */
  destaque?: "cheio" | "verde";
  /** Com o menu aberto, à direita do nome. */
  selo?: ReactNode;
  /** Com o menu recolhido, no canto do ícone (contador, bolinha). */
  canto?: ReactNode;
  /** No lugar do ícone (foto do Meu Cria). */
  avatar?: ReactNode;
  dataTour?: string;
};

type MenuLateralProps = {
  topo: ItemDoMenu[];
  rodape: ItemDoMenu[];
  // Fixado: o menu fica sempre aberto e a página abre espaço pra ele (o layout
  // guarda esse estado, porque a margem do conteúdo depende dele).
  pinned?: boolean;
  onTogglePin?: () => void;
};

export function MenuLateral({ topo: topoDoPapel, rodape, pinned = false, onTogglePin }: MenuLateralProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  /* ATALHOS NO COMPUTADOR (Walter, 29/12/2026: os atalhos que a pessoa montou
     no menu do celular). Aqui o menu já deixa tudo a um clique, então a área
     "Atalhos" só aparece pra quem montou a própria lista (os mais usados
     automáticos ficam só no celular). Entra logo abaixo do primeiro item e
     abre no painel ao lado, como qualquer área. Editar a lista é no celular. */
  const perfil: PerfilAtalhos = pathname.startsWith("/socialmidia") ? "social" : "criador";
  // Só busca no banco quando este menu está à vista (do tablet pra cima).
  const [naTela] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(min-width: 768px)").matches);
  const { lista: atalhos } = useAtalhosDoMenu(perfil, naTela);
  const telaPorChave = new Map<string, TelaDoMenu>();
  for (const n of [...topoDoPapel, ...rodape]) {
    const telas: TelaDoMenu[] = n.telas ?? (n.to ? [{ id: n.id, label: n.label, icon: n.icon, to: n.to, onClick: n.onClick }] : []);
    for (const t of telas) {
      const chave = chaveDoAtalho(t);
      if (!telaPorChave.has(chave)) telaPorChave.set(chave, t);
    }
  }
  const telasDosAtalhos = (atalhos ?? [])
    .map((c) => telaPorChave.get(c))
    .filter((t): t is TelaDoMenu => !!t)
    // `ativo: false`: a tela já acende na área dela, não precisa acender Atalhos junto.
    .map((t) => ({ ...t, id: `atalho-${t.id}`, ativo: false }));
  const topo: ItemDoMenu[] = telasDosAtalhos.length > 0
    ? [...topoDoPapel.slice(0, 1), { id: "atalhos", label: "Atalhos", icon: Star, tom: "amarelo", telas: telasDosAtalhos }, ...topoDoPapel.slice(1)]
    : topoDoPapel;
  // SEM ABRIR AO PASSAR O MOUSE (Walter, 29/12/2026: "me incomoda eu passar o
  // mouse e toda hora ficar expandindo"). Igual ao HUB da Zephyr: o menu fica
  // recolhido (só ícones) ou aberto, e quem decide é o botão de fixar. As
  // telas de cada área saem no painel ao lado nos dois jeitos.
  // No tablet o "fixado" não prende o menu aberto por cima da tela (29/11/2026).
  const computador = useTelaLarga();
  const expanded = pinned && computador;

  // ── O CLIQUE NA ÁREA ABRE AS TELAS DELA AO LADO (Walter, 29/12/2026: "eu
  // gosto muito do menu que fizemos para o HUB da Zephyr, você clica e aí ele
  // aparece já as opções que tem dentro daquele menu"). O menu fica curto (uma
  // linha por área) e a lista sai num painel ao lado, com o menu aberto ou
  // recolhido. Fecha ao escolher, ao clicar fora, no Esc, ao rolar o menu ou
  // clicando na área de novo.
  const navRef = useRef<HTMLElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  const [areaAberta, setAreaAberta] = useState<{ id: string; topo: number; esquerda: number; teclado: boolean } | null>(null);
  const noAreaAberta = areaAberta ? [...topo, ...rodape].find((n) => n.id === areaAberta.id) ?? null : null;
  const clicarArea = (n: ItemDoMenu, e: React.MouseEvent<HTMLButtonElement>) => {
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
  const telaAtiva = (c: TelaDoMenu) => c.ativo ?? matchTo(c.to);
  const nodeActive = (n: ItemDoMenu) =>
    n.ativo ?? (matchTo(n.to, n.end) || (n.telas?.some(telaAtiva) ?? false));

  const renderTela = (c: TelaDoMenu) => {
    const CIcon = c.icon;
    const cActive = telaAtiva(c);
    // Item travado NAVEGA (ou abre a apresentação dele): a pessoa cai na
    // própria tela, onde vê o que ELA ganharia ali. Clicou porque queria.
    return (
      <button
        key={c.id}
        type="button"
        role="menuitem"
        onClick={() => { setAreaAberta(null); if (c.onClick) c.onClick(); else if (c.to) navigate(c.to); }}
        aria-current={cActive ? "page" : undefined}
        className={cn(
          "flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors",
          cActive ? "bg-primary/10 font-semibold text-primary" : "text-foreground/75 hover:bg-muted hover:text-foreground",
        )}
      >
        <CIcon className="h-4 w-4 shrink-0" />
        <span className="flex-1 truncate">{c.label}</span>
        {c.selo}
      </button>
    );
  };

  const renderNode = (n: ItemDoMenu) => {
    const Icon = n.icon;
    const active = nodeActive(n);
    const icone = n.avatar ?? <Icon className="h-[18px] w-[18px] shrink-0" />;
    const forma = expanded ? "h-10 w-full gap-3 rounded-xl px-3" : "mx-auto h-10 w-10 justify-center rounded-2xl";

    // Área com telas dentro: uma linha só (aberto) ou só o ícone (recolhido).
    // O clique abre o painel ao lado com as telas dela.
    if (n.telas) {
      const naLista = areaAberta?.id === n.id;
      return (
        <button
          key={n.id}
          type="button"
          data-area={n.id}
          data-tour={n.dataTour}
          onClick={(e) => clicarArea(n, e)}
          aria-expanded={naLista}
          aria-haspopup="menu"
          title={!expanded ? n.label : undefined}
          aria-label={n.label}
          className={cn(
            "relative flex items-center transition-colors", forma,
            active ? "bg-primary/15 text-primary" : naLista ? "bg-primary/10 text-primary" : "text-[hsl(var(--sidebar-foreground))] hover:bg-primary/10 hover:text-primary",
          )}
        >
          <span className="relative grid shrink-0 place-items-center">{icone}{!expanded && n.canto}</span>
          {expanded && <span className="flex-1 truncate text-left text-sm font-medium">{n.label}</span>}
          {expanded && n.selo}
          {expanded && <ChevronRight className={cn("h-4 w-4 shrink-0 opacity-40 transition-transform", naLista && "translate-x-0.5 opacity-80")} />}
          {!expanded && active && (
            <span className="absolute -left-2 top-1/2 h-4 w-1 -translate-y-1/2 rounded bg-primary" />
          )}
        </button>
      );
    }

    // Item direto: navega ou roda a ação. Recolhido, só o ícone (com tooltip).
    return (
      <button
        key={n.id}
        type="button"
        data-tour={n.dataTour}
        onClick={() => { if (n.onClick) n.onClick(); else if (n.to) navigate(n.to); }}
        aria-current={active && !n.destaque ? "page" : undefined}
        title={!expanded ? n.label : undefined}
        aria-label={n.label}
        className={cn(
          "relative flex items-center transition-colors", forma,
          n.destaque === "verde"
            ? "bg-[#D9F2E0] text-[#0A0A0A] ring-2 ring-inset ring-[#01A652] hover:brightness-[0.98]"
            : n.destaque === "cheio"
            ? "bg-primary text-primary-foreground shadow-lg hover:brightness-105"
            : active
            ? "bg-primary/15 text-primary"
            : "text-[hsl(var(--sidebar-foreground))] hover:bg-primary/10 hover:text-primary",
        )}
      >
        <span className="relative grid shrink-0 place-items-center">{icone}{!expanded && n.canto}</span>
        {expanded && <span className="flex-1 truncate text-left text-sm font-medium">{n.label}</span>}
        {expanded && n.selo}
        {!expanded && active && !n.destaque && (
          <span className="absolute -left-2 top-1/2 h-4 w-1 -translate-y-1/2 rounded bg-primary" />
        )}
      </button>
    );
  };

  return (
    <>
    <nav
      ref={navRef}
      aria-label="Menu"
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
        <div className="flex w-full flex-col items-stretch gap-1">{topo.map(renderNode)}</div>
        <div className="mx-auto my-2 h-px w-8 bg-border" />
        <div className="flex w-full flex-col items-stretch gap-1">{rodape.map(renderNode)}</div>
      </div>
    </nav>
    {noAreaAberta?.telas && createPortal(
      <div
        ref={painelRef}
        role="menu"
        aria-label={`Telas de ${noAreaAberta.label}`}
        style={{ top: areaAberta!.topo, left: areaAberta!.esquerda, ...tomVars(noAreaAberta.tom ?? "areia") }}
        className="fixed z-50 hidden max-h-[calc(100dvh-24px)] w-[264px] overflow-y-auto rounded-2xl border border-border bg-card p-1.5 text-foreground shadow-[0_22px_60px_-22px_rgba(35,25,70,0.35)] animate-in fade-in-0 slide-in-from-left-1 duration-150 md:block"
      >
        <div className="flex items-center gap-2 px-2 pb-1.5 pt-1.5">
          <span className="tom-forte grid h-7 w-7 shrink-0 place-items-center rounded-[9px]">
            <noAreaAberta.icon className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span className="font-display text-[0.9375rem] font-extrabold">{noAreaAberta.label}</span>
        </div>
        <div className="flex flex-col gap-0.5">{noAreaAberta.telas.map(renderTela)}</div>
      </div>,
      document.body,
    )}
    </>
  );
}

export default MenuLateral;
