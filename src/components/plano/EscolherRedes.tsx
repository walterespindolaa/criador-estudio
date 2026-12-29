import { LogoRede } from "@/components/shared/LogoRede";
import { NOME_REDE_PLANO, REDES_PLANO, type RedePlano } from "@/lib/redesDoPlano";
import { cn } from "@/lib/utils";

/* ONDE O PLANO VAI SAIR (Walter, 29/12/2026: "ter a opção de escolher se é pra
   Instagram, se é pra TikTok, se é pra LinkedIn... e também se é um mix").
   Antes eram três chips de texto, sem LinkedIn, e a escolha só mudava uma
   palavra no pedido da IA. Agora são as quatro redes com a logo de cada uma
   (a mesma do Publicar nas redes), marca quantas quiser e sempre fica pelo
   menos uma. Com duas ou mais, o plano vira um mix e cada post diz pra qual
   rede é. No celular são 2 por linha, no computador as 4 numa linha só. */
export function EscolherRedes({ valor, onChange, conectadas = [] }: {
  valor: RedePlano[]; onChange: (v: RedePlano[]) => void; conectadas?: RedePlano[];
}) {
  const alternar = (r: RedePlano) => {
    if (valor.includes(r)) { if (valor.length > 1) onChange(valor.filter((x) => x !== r)); return; }
    // Mantém a ordem fixa das redes, pra o pedido da IA não mudar com a ordem do toque.
    onChange(REDES_PLANO.filter((x) => x === r || valor.includes(x)));
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {REDES_PLANO.map((r) => {
          const on = valor.includes(r);
          return (
            <button key={r} type="button" aria-pressed={on} onClick={() => alternar(r)}
              className={cn("min-w-0 h-11 rounded-2xl pl-2 pr-3 inline-flex items-center gap-2 text-[0.8125rem] font-body font-extrabold transition-colors",
                on ? "tom-forte" : "tom-claro")}>
              <LogoRede marca={r} tamanho={28} className={cn(!on && "opacity-80")} />
              <span className="truncate">{NOME_REDE_PLANO[r]}</span>
              {conectadas.includes(r) && <span className="sr-only">, conectada</span>}
            </button>
          );
        })}
      </div>
      <p className="text-[0.8125rem] font-body text-muted-foreground">
        {valor.length > 1
          ? "Mix: cada post diz pra qual rede é e como adaptar pras outras."
          : `Plano só de ${NOME_REDE_PLANO[valor[0] ?? "instagram"]}, nos formatos dessa rede. Marque mais redes pra fazer um mix.`}
      </p>
    </div>
  );
}
