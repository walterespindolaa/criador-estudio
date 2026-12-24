import { hojeBR } from "@/lib/date-br";

/* Nova data junto do pedido de ajuste (Walter, 16/12/2026: "quem define é a
   designer ou social media o prazo de ajuste"). A social mídia escolhe e vai
   como proposta: a designer topa ou sugere outra. Vazio, o Cria propõe
   daqui a 2 dias se o prazo antigo já passou. */
export function NovoPrazoAjuste({ id, valor, onChange, quem }: {
  id: string; valor: string; onChange: (v: string) => void; quem: string;
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <label htmlFor={id} className="text-[0.75rem] font-body font-semibold text-foreground">
        Nova data de entrega
      </label>
      <input id={id} type="date" value={valor} min={hojeBR()}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 rounded-lg border border-border bg-card px-2 text-[0.78125rem] font-body text-foreground" />
      <span className="text-[0.6875rem] font-body text-muted-foreground leading-snug">
        {valor ? `${quem} topa ou sugere outra.` : `Vazio: se o prazo já passou, o Cria propõe daqui a 2 dias e ${quem} topa ou sugere outra.`}
      </span>
    </div>
  );
}
