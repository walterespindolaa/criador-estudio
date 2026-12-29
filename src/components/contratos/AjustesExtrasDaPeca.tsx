/* O AJUSTE EXTRA NO CARD DA PEÇA (Walter, 29/12/2026: "precisa explicar pro
   usuario o que vai acontecer").
   Fica logo abaixo do cartão do contrato, igual pros dois lados: a conta
   inteira numa linha ("Incluídas: 2 rodadas. Usadas: 3. Ajuste extra: 1 x
   R$ 20,00 = R$ 20,00. Cachê: R$ 120,00.") e o registro de cada cobrança, com
   a opção de não cobrar um deles dizendo o motivo. Quem soma e quem desconta é
   o banco (migration 20261229000910); aqui só se lê e se pede. */
import { Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { perguntar } from "@/components/shared/Confirm";
import { useDispensarAjuste } from "@/hooks/useContratos";
import { linhaDoAjuste, resumoNoCard, type AjusteExtra } from "@/lib/contratoAjusteExtra";
import type { SituacaoRodadas } from "@/lib/contratoModelos";
import { cn } from "@/lib/utils";

export function AjustesExtrasDaPeca({ ajustes, rodadas, cacheReais, lado, className }: {
  ajustes: AjusteExtra[];
  rodadas: SituacaoRodadas | null;
  /** Cachê atual da peça, em reais. */
  cacheReais: number | null | undefined;
  lado: "prestador" | "agencia";
  className?: string;
}) {
  const dispensar = useDispensarAjuste();
  if (!rodadas || ajustes.length === 0) return null;

  const naoCobrar = async (a: AjusteExtra) => {
    const motivo = await perguntar({
      titulo: `Não cobrar o ajuste extra ${a.numero}?`,
      descricao: lado === "agencia"
        ? "O valor sai do cachê desta peça e o parceiro é avisado, com o motivo. Fica registrado no card dos dois."
        : "O valor sai do seu cachê nesta peça e a agência é avisada, com o motivo. Fica registrado no card dos dois.",
      placeholder: "Ex.: o erro foi no briefing, combinamos de não cobrar",
      acao: "Não cobrar este",
    });
    if (motivo == null) return;
    if (motivo.trim().length < 3) { void naoCobrar(a); return; }
    dispensar.mutate({ id: a.id, motivo: motivo.trim() });
  };

  return (
    <div className={cn("rounded-[22px] border border-amber-300/60 bg-amber-50/60 p-4 dark:border-amber-900/60 dark:bg-amber-950/20", className)}>
      <p className="flex items-center gap-2 font-display text-sm font-bold leading-tight text-foreground">
        <Receipt className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" /> Ajuste extra nesta peça
      </p>
      <p className="mt-1.5 text-[0.8125rem] leading-snug text-foreground">
        {resumoNoCard({ incluidas: rodadas.incluidas, usadas: rodadas.usadas, ajustes, cacheReais })}
      </p>
      <ul className="mt-2.5 space-y-2">
        {ajustes.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-amber-300/50 pt-2 dark:border-amber-900/50">
            <span className={cn("min-w-0 flex-1 basis-48 text-xs leading-snug", a.status === "dispensado" ? "text-muted-foreground" : "text-foreground")}>
              {linhaDoAjuste(a)}
            </span>
            {a.status === "cobrado" && (
              <Button type="button" variant="outline" size="sm" className="h-11 shrink-0 rounded-xl px-3 text-xs"
                disabled={dispensar.isPending} onClick={() => void naoCobrar(a)}>
                Não cobrar este
              </Button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-xs leading-snug text-muted-foreground">
        Somado sozinho pelo contrato aceito: cada ajuste além das rodadas incluídas entra no cachê na hora do pedido.
      </p>
    </div>
  );
}
