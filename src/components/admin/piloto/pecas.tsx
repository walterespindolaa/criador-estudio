/* Peças visuais do painel de admin. Walter, 28/12/2026: saem a borda preta de
   2px e a sombra deslocada; entram o cartão branco com linha fina e as pílulas
   do padrão novo do criador (o mesmo do menu e do Início). */
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

export const TINTA = "#1D1B18";
export const MAO = { fontFamily: "Caveat, cursive" } as const;

export function Cartao({ children, className, cor }: { children: ReactNode; className?: string; cor?: string }) {
  return (
    <div
      className={cn("rounded-2xl border border-border p-4 min-w-0", className)}
      // Sem cor própria, o cartão é o cartão do modo (no escuro era branco fixo
      // com título claro por cima, ilegível; Walter, 02/12/2026).
      style={{ background: cor ?? "hsl(var(--card))" }}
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
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[0.78125rem] font-bold transition-colors",
        ativo ? "bg-foreground text-background border-foreground" : "bg-card text-foreground border-border hover:bg-muted",
        disabled && "opacity-45 cursor-not-allowed hover:bg-card",
      )}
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
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[0.75rem] font-extrabold transition-colors",
        primario ? "bg-[#EA4918] text-white border-[#EA4918]" : "bg-card text-foreground border-foreground/70 hover:bg-muted",
        disabled && "opacity-45 cursor-not-allowed",
      )}
    >
      {children}
    </button>
  );
}

export function ChipDelta({ d }: { d: { texto: string; sobe: boolean } | null }) {
  if (!d) return null;
  return (
    <span
      className={cn("inline-flex items-center rounded-full px-2 py-[1px] text-[0.6875rem] font-extrabold",
        d.sobe ? "bg-[#E6F7EE] text-[#017A3D]" : "bg-[#FDECEC] text-[#B42318]")}
    >
      {d.sobe ? <ArrowUp className="h-3 w-3 mr-0.5" /> : <ArrowDown className="h-3 w-3 mr-0.5" />}{d.texto}
    </span>
  );
}

export function Etiqueta({ children, cor = "#FFE46B" }: { children: ReactNode; cor?: string }) {
  return (
    <span className="inline-flex items-center rounded-md px-1.5 py-[1px] text-[0.625rem] font-extrabold uppercase tracking-wide text-[#0A0A0A]"
      style={{ background: cor }}>
      {children}
    </span>
  );
}
