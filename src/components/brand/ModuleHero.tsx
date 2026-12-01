import type { ReactNode } from "react";
import { useLocation, NavLink } from "react-router-dom";
import { OrganicBlobs } from "@/components/brand/OrganicBlobs";
import { CRIA_HEX, colorFromPath, type CriaColor } from "@/lib/moduleTheme";
import { cn } from "@/lib/utils";
import { FaixaModulo } from "@/components/visual/Criador";
import { tomDaRota } from "@/lib/visualCriador";

export type SubTab = { to: string; label: string; end?: boolean };

// ═══════════════════════════════════════════════════════════════════════
// CABEÇALHO DE MÓDULO
//
// Um cabeçalho com a cor do módulo e as formas orgânicas atrás. É o que
// faz a pessoa SENTIR onde está: entrou no Caixa, a tela fica azul; foi
// pro Post, fica laranja. Antes era tudo o mesmo bege e o único sinal de
// contexto era o título escrito.
//
// Recebe as abas do módulo (submenu com rota real), cada seção vira uma
// URL de verdade, compartilhável e com botão voltar funcionando.
// ═══════════════════════════════════════════════════════════════════════

export function ModuleHero({
  title, subtitle, actions, tabs, color, children, titleExtra,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  tabs?: SubTab[];
  color?: CriaColor;              // se não vier, deduz pela rota
  children?: ReactNode;           // controles extras (ex.: seletor Empresa/Pessoal)
  titleExtra?: ReactNode;         // controle colado ao título (ex.: olhinho do Caixa)
}) {
  const { pathname } = useLocation();
  const c = color ?? colorFromPath(pathname);
  const hex = CRIA_HEX[c];

  /* VISUAL CRIADOR NA SOCIAL MÍDIA (Walter, 01/12/2026, mockup aprovado). Na
     área da social mídia o cabeçalho vira a faixa grande de cor cheia, com as
     bolas de cor, e as abas viram pílulas (ativa preta) logo abaixo. Mesmo
     título, ações, controles e abas de antes. No lado do criador fica igual. */
  if (pathname.startsWith("/socialmidia")) {
    const tom = tomDaRota(pathname);
    return (
      <div data-tour="hero" className="mb-5 flex flex-col gap-4">
        <FaixaModulo tom={tom} claro={tom === "areia" || tom === "amarelo"}
          titulo={<span className="flex min-w-0 items-center gap-2">{title}{titleExtra}</span>}
          sub={subtitle}>
          {actions && (
            <div data-tour="hero-actions" className="flex w-full items-center gap-2 overflow-x-auto scrollbar-none scroll-snap-x pb-0.5 sm:w-auto sm:flex-wrap sm:overflow-visible [&_a]:rounded-full [&_a]:border-0 [&_a]:font-extrabold [&_button]:rounded-full [&_button]:border-0 [&_button]:font-extrabold">
              {actions}
            </div>
          )}
          {children && <div className="w-full [&_button]:rounded-full">{children}</div>}
        </FaixaModulo>
        {tabs && tabs.length > 0 && (
          <nav data-tour="hero-tabs" className="flex gap-2 overflow-x-auto scrollbar-none scroll-snap-x pb-0.5">
            {tabs.map((t) => (
              <NavLink key={t.to} to={t.to} end={t.end}
                className={({ isActive }) => cn(
                  "flex h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-[0.8125rem] font-body font-extrabold transition-colors",
                  isActive ? "border-foreground bg-foreground text-background" : "border-[var(--borda-criador)] bg-card text-foreground hover:bg-muted",
                )}>
                {t.label}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    );
  }

  return (
    // FULL-BLEED NO MOBILE.
    // A faixa colorida ficava presa dentro do padding da página, virando um
    // cartãozinho no meio da tela. No celular ela agora sangra até as bordas
    // (-mx-4, w-[100vw]) e encosta no topo: vira a "capa" do módulo, com volume.
    <div
      data-tour="hero"
      className={cn(
      "relative overflow-hidden border-border bg-card mb-5",
      "-mx-4 w-[calc(100%+2rem)] rounded-b-3xl border-b -mt-7 pt-2",
      "sm:mx-0 sm:mt-0 sm:w-auto sm:rounded-3xl sm:border sm:pt-0",
    )}>
      <OrganicBlobs color={c} />

      <div className="relative px-4 pt-5 sm:px-6 sm:pt-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-foreground">{title}</h1>
              {titleExtra}
            </div>
            {subtitle && <p className="text-sm font-body text-muted-foreground mt-1">{subtitle}</p>}
          </div>
          {/* Ações: no mobile viram uma tira que rola, em vez de vazar pra fora. */}
          {actions && (
            <div data-tour="hero-actions" className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto scrollbar-none scroll-snap-x sm:flex-wrap sm:overflow-visible shrink-0 pb-0.5">
              {actions}
            </div>
          )}
        </div>

        {children && <div className="mt-4">{children}</div>}

        {/* Submenu, rota real por seção. Sublinhado na cor do módulo. */}
        {tabs && tabs.length > 0 && (
          <nav data-tour="hero-tabs" className="mt-4 -mx-1 flex gap-1 overflow-x-auto scrollbar-none scroll-snap-x">
            {tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  cn(
                    "shrink-0 whitespace-nowrap px-3 py-2.5 text-sm font-body font-semibold border-b-2 transition-colors",
                    isActive ? "text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )
                }
                style={({ isActive }) => (isActive ? { borderBottomColor: hex, color: hex } : undefined)}
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
        )}
        {!tabs && <div className="h-5" />}
      </div>
    </div>
  );
}

export default ModuleHero;
