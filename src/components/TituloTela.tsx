import type { LucideIcon } from "lucide-react";
import { tomVars, type Tom } from "@/lib/visualCriador";
import { cn } from "@/lib/utils";

/* TÍTULO DAS TELAS SECUNDÁRIAS (Walter, 28/12/2026: "precisa atualizar todas
   as páginas"). Cada tela leva o quadradinho na cor do grupo dela no menu
   (Criar laranja, Mundo CRIA rosa, Planejar azul, Resultados verde, Minha
   marca amarelo, Aprender lilás, Mais areia), igual à linha do menu. Assim a
   pessoa reconhece onde está sem repetir o nome em dois lugares: no
   computador o título fica na barra de cima, então isto só aparece no celular
   quando a tela pede (className="md:hidden"). As telas principais (Início,
   Ideias, Criando, Calendário, Insights) usam a faixa grande. */
export function TituloTela({ tom, icone: Icone, titulo, className }: { tom: Tom; icone: LucideIcon; titulo: string; className?: string }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)} style={tomVars(tom)}>
      <span className="tom-forte grid h-10 w-10 shrink-0 place-items-center rounded-[13px]">
        <Icone className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <h1 className="truncate font-display text-[1.625rem] font-extrabold leading-none tracking-tight text-foreground">{titulo}</h1>
    </div>
  );
}
