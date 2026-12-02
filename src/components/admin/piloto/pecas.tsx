/* Peças visuais do Piloto: o mesmo cartão de borda 2px e sombra sólida 2px dos
   mockups aprovados em 07/11/2026, pílulas de filtro e o chip de variação. */
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

export const TINTA = "#1D1B18";
export const MAO = { fontFamily: "Caveat, cursive" } as const;

export function Cartao({ children, className, cor }: { children: ReactNode; className?: string; cor?: string }) {
  return (
    <div
      className={cn("rounded-2xl border-2 p-4 min-w-0", className)}
      // Sem cor própria, o cartão é o cartão do modo (no escuro era branco fixo
      // com título claro por cima, ilegível; Walter, 02/12/2026).
      style={{ borderColor: TINTA, boxShadow: `2px 2px 0 ${TINTA}`, background: cor ?? "hsl(var(--card))" }}
    >
      {children}
    </div>
  );
}

export function TituloCartao({ children, direita }: { children: ReactNode; direita?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 mb-3 min-h-[24px]">
      <h4 className="font-display font-extrabold text-[1rem] leading-tight">{children}</h4>
      {direita && <div className="ml-auto flex items-center gap-2">{direita}</div>}
    </div>
  );
}

export function Secao({ titulo, mao, direita }: { titulo: string; mao?: string; direita?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 flex-wrap mt-8 mb-3">
      <h3 className="font-display font-extrabold text-[1.375rem] leading-none">{titulo}</h3>
      {mao && <span className="text-[1.25rem] leading-none text-[#EA4918]" style={MAO}>{mao}</span>}
      {direita && <div className="ml-auto flex items-center gap-2">{direita}</div>}
    </div>
  );
}

export function Pilula({ ativo, onClick, children, disabled, title }: {
  ativo?: boolean; onClick?: () => void; children: ReactNode; disabled?: boolean; title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3 py-1 text-[0.78125rem] font-bold transition-colors",
        ativo ? "bg-foreground text-background" : "bg-card text-foreground hover:bg-muted",
        disabled && "opacity-45 cursor-not-allowed hover:bg-white",
      )}
      style={{ borderColor: TINTA }}
    >
      {children}
    </button>
  );
}

export function BotaoAcao({ children, onClick, primario, disabled, title }: {
  children: ReactNode; onClick?: () => void; primario?: boolean; disabled?: boolean; title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3 py-1.5 text-[0.75rem] font-extrabold",
        primario ? "bg-[#EA4918] text-white" : "bg-card text-foreground",
        disabled && "opacity-45 cursor-not-allowed",
      )}
      style={{ borderColor: TINTA, boxShadow: disabled ? "none" : `0 2px 0 ${TINTA}` }}
    >
      {children}
    </button>
  );
}

export function ChipDelta({ d }: { d: { texto: string; sobe: boolean } | null }) {
  if (!d) return null;
  return (
    <span
      className={cn("inline-flex items-center rounded-full border-[1.5px] px-2 py-[1px] text-[0.6875rem] font-extrabold",
        d.sobe ? "bg-card text-foreground" : "bg-foreground text-background")}
      style={{ borderColor: TINTA }}
    >
      {d.sobe ? <ArrowUp className="h-3 w-3 mr-0.5" /> : <ArrowDown className="h-3 w-3 mr-0.5" />}{d.texto}
    </span>
  );
}

export function Etiqueta({ children, cor = "#FFE46B" }: { children: ReactNode; cor?: string }) {
  return (
    <span className="inline-flex items-center rounded-md border-[1.5px] px-1.5 py-[1px] text-[0.625rem] font-extrabold uppercase tracking-wide"
      style={{ borderColor: TINTA, background: cor }}>
      {children}
    </span>
  );
}
