import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/* PEÇAS DO PADRÃO DO CRIADOR (Walter, 29/12/2026: "Cria Plano está defasado e
   Cria Stories também, estão diferentes do padrão das outras páginas"). As três
   telas do Mundo CRIA que faltavam (Cria Plano, Cria Stories e a lista do Cria
   Prompter) usavam segmento colado com o escolhido em preto, chip de 30px e
   rodinha girando no carregamento. Aqui ficam as peças do padrão novo, iguais
   às de Ideias, Insights, Criando e Cria Manchete: botão de 44px, escolhido na cor
   cheia do grupo e os outros na cor clara. A cor vem do contêiner: quem usa põe
   style={tomVars("rosa")} na raiz da tela. */

/** Rótulo de seção e de campo. */
export const ROTULO = "text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground";

/** Classe do botão grande de aba e de chave (uma linha, colunas iguais). */
export const segmento = (ativo: boolean) => cn(
  "min-w-0 h-11 rounded-2xl px-2 text-[0.8125rem] font-body font-extrabold leading-tight transition-colors disabled:opacity-40",
  ativo ? "tom-forte" : "tom-claro");

/** Chip de escolha em pílula, com 44px de toque. */
export function ChipTom({ on, onClick, children, className, disabled }: {
  on: boolean; onClick: () => void; children: React.ReactNode; className?: string; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} disabled={disabled}
      className={cn("inline-flex h-11 max-w-full items-center gap-1.5 rounded-full px-4 text-[0.8125rem] font-body font-bold transition-colors disabled:opacity-40",
        on ? "tom-forte" : "tom-claro", className)}>
      <span className="truncate">{children}</span>
    </button>
  );
}

/** Estado vazio: caixa tracejada com ícone apagado. */
export function CaixaVazia({ icone: Icone, titulo, texto, children, className }: {
  icone: LucideIcon; titulo: string; texto?: string; children?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("rounded-[22px] border border-dashed border-border px-5 py-10 text-center", className)}>
      <Icone className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
      <p className="text-[0.9375rem] font-body font-bold text-foreground">{titulo}</p>
      {texto && <p className="mx-auto mt-1 max-w-sm text-[0.8125rem] font-body leading-relaxed text-muted-foreground">{texto}</p>}
      {children && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}

/** Carregando no formato do cartão que vai chegar (em vez da rodinha). Sem
 *  animação pesada: só o pulso do Tailwind. */
export function CartaoEsqueleto({ linhas = 3, className }: { linhas?: number; className?: string }) {
  return (
    <div aria-hidden className={cn("rounded-[22px] bg-card border border-border p-4 flex flex-col gap-2.5 animate-pulse", className)}>
      <span className="h-5 w-24 rounded-full bg-muted" />
      {Array.from({ length: linhas }, (_, i) => (
        <span key={i} className={cn("h-3.5 rounded-full bg-muted", i === 0 ? "w-4/5" : i === linhas - 1 ? "w-2/5" : "w-full")} />
      ))}
    </div>
  );
}
