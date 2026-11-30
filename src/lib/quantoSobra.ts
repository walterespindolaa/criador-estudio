/* A CONTA DE QUANTO SOBRA (Walter, 30/11/2026; mockup aprovado: "Aprovo,
   constrói"). Três perguntas na primeira sessão da social mídia e uma
   resposta que ela nunca viu: quanto fica de um cliente depois de pagar quem
   entrega e o imposto.

   Por que existe: de 55 contas de social mídia, só 6 abriram o Cria Caixa e
   nenhuma viu o preço (levantamento de 30/11). O Caixa pede cadastro antes de
   mostrar valor. Aqui o valor vem primeiro e o cadastro acontece de carona.

   Este arquivo é só a matemática, sem tela nem banco, pra dar pra testar. A
   regra do imposto é a mesma do Caixa (taxOfClient), senão o número daqui não
   bateria com o da tela de rentabilidade. */
import type { FinSettings } from "@/hooks/useModules";
import { taxOfClient } from "@/lib/finance";

/** O que a pessoa respondeu sobre imposto. "naosei" usa a faixa inicial do Simples. */
export type EscolhaImposto =
  | { tipo: "mei"; das: number }
  | { tipo: "pct"; pct: number }
  | { tipo: "naosei" };

/** Faixa inicial do Simples pra serviço (Anexo III). É o chute de quem não sabe. */
export const PCT_PADRAO = 6;
/** Valor aproximado do DAS do MEI de serviço. A pessoa confere no boleto e troca. */
export const DAS_PADRAO = 80;

/** Transforma a resposta num regime que o Caixa entende. */
export function finDaEscolha(e: EscolhaImposto): FinSettings {
  if (e.tipo === "mei") return { regime: "mei", dasMonthly: Math.max(0, Number(e.das) || 0) };
  if (e.tipo === "pct") return { regime: "simples", taxPct: Math.max(0, Number(e.pct) || 0) };
  return { regime: "simples", taxPct: PCT_PADRAO };
}

export type ContaQuantoSobra = {
  recebe: number; custo: number; imposto: number; sobra: number;
  /** De cada R$ 100 que o cliente paga, quanto fica (inteiro, pode ser negativo). */
  deCada100: number;
  /** Fatias da barra, em % do que o cliente paga (somam 100 quando sobra >= 0). */
  fatias: { custo: number; imposto: number; sobra: number };
};

/**
 * @param outrasMensalidades soma do que os OUTROS clientes pagam. Só importa
 * pro MEI, em que o DAS é fixo e se divide pela participação de cada cliente.
 */
export function contaQuantoSobra(
  recebe: number, custo: number, fin: FinSettings | null | undefined, outrasMensalidades = 0,
): ContaQuantoSobra {
  const r = Math.max(0, Number(recebe) || 0);
  const c = Math.max(0, Number(custo) || 0);
  const imposto = arred(taxOfClient(fin, r, r + Math.max(0, Number(outrasMensalidades) || 0)));
  const sobra = arred(r - c - imposto);
  const pct = (v: number) => (r > 0 ? Math.max(0, Math.min(100, (v / r) * 100)) : 0);
  const fCusto = pct(c);
  const fImposto = Math.min(pct(imposto), 100 - fCusto);
  return {
    recebe: r, custo: c, imposto, sobra,
    deCada100: r > 0 ? Math.round((sobra / r) * 100) : 0,
    fatias: { custo: fCusto, imposto: fImposto, sobra: Math.max(0, 100 - fCusto - fImposto) },
  };
}

const arred = (n: number) => Math.round(n * 100) / 100;

/** Nome da despesa fixa que a conta cria. Serve também pra achar e atualizar
 *  a mesma despesa quando a pessoa refaz a conta do mesmo cliente. */
export const descricaoDoCusto = (nomeCliente: string) => `Designer e editor · ${nomeCliente.trim()}`;

/** Valor sem centavos quando é redondo: "R$ 478", "R$ 478,50". Pro número grande. */
export function reaisCurto(v: number): string {
  const n = Number(v) || 0;
  const redondo = Math.abs(n - Math.round(n)) < 0.005;
  return n.toLocaleString("pt-BR", {
    style: "currency", currency: "BRL",
    minimumFractionDigits: redondo ? 0 : 2, maximumFractionDigits: redondo ? 0 : 2,
  });
}
