// Contas puras do Relatório gerencial e do Cria Caixa (Walter, 29/12/2026).
// Ficam fora das telas pra ter teste: foi numa conta dessas, escrita dentro da
// página, que "Despesas" passou meses zerada sem ninguém ver.

type LancLike = { context?: string | null; type: string; status: string; amount: number | string; date: string };

/** Dia (YYYY-MM-DD) lido do próprio Date, no fuso de quem montou o Date.
 *  Use pra Date criado com new Date(ano, mes, dia). NÃO usar toISOString (UTC)
 *  nem toISODateBR aqui: os dois trocam de fuso e podem devolver o dia vizinho. */
export function diaLocalISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Soma em CENTAVOS e devolve reais: somar float direto deixa resto tipo 0,30000000000000004. */
export function somaReais(valores: Array<number | string>): number {
  return valores.reduce<number>((s, v) => s + Math.round((Number(v) || 0) * 100), 0) / 100;
}

/** Total PAGO da Empresa (PJ) entre duas datas, inclusive. O tipo é o do banco:
 *  "entrada" ou "despesa" (não existe "saida" em fin_records). */
export function somaFinPago(records: LancLike[], de: string, ate: string, tipo: "entrada" | "despesa"): number {
  return somaReais(
    records
      .filter((r) => (r.context ?? "pj") === "pj" && r.type === tipo && r.status === "pago" && String(r.date).slice(0, 10) >= de && String(r.date).slice(0, 10) <= ate)
      .map((r) => r.amount),
  );
}
