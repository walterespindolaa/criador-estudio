/* O AJUSTE EXTRA NO CARD DA PEÇA (Walter, 29/12/2026: "precisa explicar pro
   usuario o que vai acontecer").
   Fica logo abaixo do cartão do contrato, igual pros dois lados: a conta
   inteira numa linha ("Incluídas: 2 rodadas. Usadas: 3. Ajuste extra: 1 x
   R$ 20,00 = R$ 20,00. Cachê: R$ 120,00.") e o registro de cada cobrança, com
   a opção de não cobrar um deles dizendo o motivo. Quem soma e quem desconta é
   o banco (migration 20261229000910); aqui só se lê e se pede.

   Walter, 31/12/2026: abrir mão vale pros dois lados ("pode os 2"), só enquanto
   o extra não foi pago; o prestador lê quanto está abrindo mão antes de
   confirmar. Extra pedido por quem não cobra pela agência aparece como
   "aguardando" e ganha o botão de confirmar pra dona ou quem gerencia a
   produção com parceiros (migration 20261231000210). */
import { Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { perguntar } from "@/components/shared/Confirm";
import { confirmar } from "@/components/shared/Confirm";
import { useConfirmarAjuste, useDispensarAjuste } from "@/hooks/useContratos";
import { linhaDoAjuste, podeAbrirMao, resumoNoCard, textoDeAbrirMao, type AjusteExtra } from "@/lib/contratoAjusteExtra";
import { O_QUE_CONTA_COMO_RODADA, type SituacaoRodadas } from "@/lib/contratoModelos";
import { brlReais } from "@/lib/money";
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
  const confirmarExtra = useConfirmarAjuste();
  if (!rodadas || ajustes.length === 0) return null;
  const ocupado = dispensar.isPending || confirmarExtra.isPending;

  const naoCobrar = async (a: AjusteExtra) => {
    const t = textoDeAbrirMao(a, lado);
    const motivo = await perguntar({ titulo: t.titulo, descricao: t.descricao, placeholder: t.placeholder, acao: t.acao });
    if (motivo == null) return;
    // A agência sempre diz o motivo. O prestador pode abrir mão sem justificar.
    if (t.motivoObrigatorio && motivo.trim().length < 3) { void naoCobrar(a); return; }
    dispensar.mutate({ id: a.id, motivo: motivo.trim(), lado });
  };

  const confirmarCobranca = async (a: AjusteExtra) => {
    if (!(await confirmar({
      titulo: `Confirmar o ajuste extra ${a.numero}?`,
      descricao: `${brlReais(a.valor_centavos / 100)} entram no cachê desta peça agora e o parceiro é avisado do valor. Se a peça já foi paga, o extra entra no Caixa como um pagamento à parte.`,
      acao: "Confirmar e somar ao cachê", cancelar: "Voltar", destrutivo: false,
    }))) return;
    confirmarExtra.mutate({ id: a.id });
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
            {(a.posso_confirmar || podeAbrirMao(a)) && (
              <span className="flex shrink-0 flex-wrap gap-2">
                {a.posso_confirmar && lado === "agencia" && (
                  <Button type="button" size="sm" className="h-11 rounded-xl px-3 text-xs"
                    disabled={ocupado} onClick={() => void confirmarCobranca(a)}>
                    Confirmar cobrança
                  </Button>
                )}
                {podeAbrirMao(a) && (
                  <Button type="button" variant="outline" size="sm" className="h-11 rounded-xl px-3 text-xs"
                    disabled={ocupado} onClick={() => void naoCobrar(a)}>
                    {textoDeAbrirMao(a, lado).botao}
                  </Button>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-xs leading-snug text-muted-foreground">
        Somado pelo contrato aceito: cada ajuste além das rodadas incluídas entra no cachê quando a dona da conta, ou quem gerencia a produção com parceiros, pede ou confirma. {O_QUE_CONTA_COMO_RODADA}
      </p>
    </div>
  );
}
