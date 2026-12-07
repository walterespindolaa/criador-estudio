/* "Criakut beta" no lugar de "CRIA" na faixa laranja do topo (Walter, 14/10/2026).
   Selo escuro (07/12/2026): no /app o topo é claro e o selo bg-card sumia. */
export function TituloCriakut() {
  return (
    <span className="inline-flex items-center gap-2">
      Criakut
      <span className="-rotate-6 rounded-md bg-foreground px-1.5 py-0.5 text-[0.6875rem] font-bold tracking-normal text-background">beta</span>
    </span>
  );
}
