/* AJUSTE EXTRA QUE SOMA AO CACHÊ (Walter, 29/12/2026).

   "sim mas precisa explicar pro usuario o que vai acontecer entendeu?"

   Quem soma é o BANCO (gatilho contrato_ajuste_extra_aplicar, migration
   20261229000910): passou das rodadas incluídas no contrato aceito, cada pedido
   de ajuste soma o preço combinado ao cachê da peça. Este arquivo é a parte
   pura: a mesma conta, pra tela avisar ANTES de acontecer, e as frases que
   explicam em cada momento (contrato, confirmação, card, extrato).

   A regra daqui tem que bater com a do gatilho. Mudou lá, muda aqui. */
import { brlReais } from "@/lib/money";
import type { RegraRodadas } from "@/lib/contratoModelos";

export type AjusteExtra = {
  id: string;
  post_id: string;
  contrato_id: string;
  /** 1 = primeiro ajuste extra da peça. */
  numero: number;
  /** Valor de posts.revisoes quando foi pedido. */
  revisao: number;
  valor_centavos: number;
  status: "cobrado" | "dispensado";
  criado_em: string;
  cache_antes: number | null;
  cache_depois: number | null;
  /** A peça já estava paga no Caixa quando o extra entrou. */
  caixa_ja_pago: boolean;
  dispensado_em: string | null;
  dispensado_por_lado: "agencia" | "parceiro" | null;
  dispensa_motivo: string | null;
};

const reais = (centavos: number) => brlReais(centavos / 100);
const rodadas = (n: number) => `${n} ${n === 1 ? "rodada" : "rodadas"}`;
const ddmm = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }) : "";

/* ── A conta (espelho do gatilho) ───────────────────────────────────────── */

/** Número do ajuste extra que a revisão `revisao` representa. 0 = não é extra
 *  (dentro do incluído, antes do aceite, contrato sem rodadas ou sem preço). */
export function numeroDoExtra(revisao: number, regra: RegraRodadas | null | undefined): number {
  if (!regra || regra.rodadas_incluidas == null) return 0;
  if (!(Number(regra.ajuste_extra_centavos) > 0)) return 0;
  const n = Math.floor(revisao) - Math.max(0, regra.revisoes_base || 0) - Math.max(0, Math.floor(regra.rodadas_incluidas));
  return Math.max(0, n);
}

export type ProximoAjuste = {
  numero: number;
  valorCentavos: number;
  incluidas: number;
  /** Em reais, como o cachê do card. */
  cacheAntes: number;
  cacheDepois: number;
};

/** O que acontece se a agência pedir ajuste AGORA. null = nada é cobrado. */
export function proximoAjusteCobrado(
  revisoes: number | null | undefined,
  regra: RegraRodadas | null | undefined,
  cacheReais: number | null | undefined,
): ProximoAjuste | null {
  const numero = numeroDoExtra(Math.floor(Number(revisoes) || 0) + 1, regra);
  if (numero <= 0 || !regra) return null;
  const valorCentavos = Math.round(Number(regra.ajuste_extra_centavos));
  const antes = Math.max(0, Number(cacheReais) || 0);
  return {
    numero, valorCentavos,
    incluidas: Math.max(0, Math.floor(regra.rodadas_incluidas ?? 0)),
    cacheAntes: antes,
    cacheDepois: Math.round(antes * 100 + valorCentavos) / 100,
  };
}

/** Simula o gatilho: aplica o pedido de ajuste que levou o contador a `revisao`.
 *  Serve aos testes da idempotência: a mesma revisão nunca entra duas vezes. */
export function aplicarPedidoDeAjuste(
  estado: { cache: number; cobrancas: { revisao: number; numero: number; valor_centavos: number }[] },
  revisao: number,
  regra: RegraRodadas | null | undefined,
): typeof estado {
  const numero = numeroDoExtra(revisao, regra);
  if (numero <= 0 || !regra) return estado;
  if (estado.cobrancas.some((c) => c.revisao === revisao)) return estado;
  const valor = Math.round(Number(regra.ajuste_extra_centavos));
  return {
    cache: Math.round(estado.cache * 100 + valor) / 100,
    cobrancas: [...estado.cobrancas, { revisao, numero, valor_centavos: valor }],
  };
}

export const cobrados = (lista: AjusteExtra[]) => lista.filter((a) => a.status === "cobrado");
export const totalCobradoCentavos = (lista: AjusteExtra[]) => cobrados(lista).reduce((s, a) => s + a.valor_centavos, 0);

/* ── As frases (o que a pessoa lê em cada momento) ──────────────────────── */

/** (a) No passo do contrato em que se define rodadas e preço do extra.
 *  `naPeca` = contrato de uma peça do Cria (só aí o Cria soma sozinho). */
export function fraseNoContrato(incluidas: number, extraCentavos: number | null | undefined, naPeca: boolean): string {
  const n = Math.max(0, Math.floor(incluidas));
  const temPreco = Number(extraCentavos) > 0;
  const passou = n === 0 ? "Sem rodada incluída" : `Passou das ${rodadas(n)}`;
  if (!temPreco) {
    return `${passou}, o Cria avisa os dois lados que o ajuste é extra. Sem preço definido aqui, nada é somado sozinho: o valor é combinado na hora.`;
  }
  if (!naPeca) {
    return `${passou}, cada ajuste novo custa ${reais(Number(extraCentavos))}. Este contrato não está ligado a uma peça do Cria, então a cobrança é feita por vocês.`;
  }
  return `${passou}, cada ajuste novo soma ${reais(Number(extraCentavos))} ao cachê desta peça, sozinho. Antes de pedir, quem contrata vê o valor e confirma. O prestador é avisado na hora.`;
}

/** (b) A confirmação que a agência vê ANTES de pedir um ajuste que será cobrado. */
export function textoDaConfirmacao(p: ProximoAjuste): { titulo: string; descricao: string; acao: string; cancelar: string } {
  return {
    titulo: `Este é o ajuste extra ${p.numero}`,
    descricao: `Ao pedir, o cachê desta peça sobe ${reais(p.valorCentavos)} (de ${brlReais(p.cacheAntes)} para ${brlReais(p.cacheDepois)}). `
      + `${p.incluidas === 0 ? "O contrato aceito não inclui rodada de ajuste" : `As ${rodadas(p.incluidas)} do contrato aceito já foram usadas`}. O parceiro é avisado do valor.`,
    acao: "Pedir e somar ao cachê",
    cancelar: "Cancelar",
  };
}

/** (d) A linha do card, igual pros dois lados. */
export function resumoNoCard(a: { incluidas: number; usadas: number; ajustes: AjusteExtra[]; cacheReais: number | null | undefined }): string {
  const cob = cobrados(a.ajustes);
  const disp = a.ajustes.length - cob.length;
  const partes = [`Incluídas: ${rodadas(Math.max(0, a.incluidas))}.`, `Usadas: ${Math.max(0, a.usadas)}.`];
  if (cob.length > 0) {
    const valores = new Set(cob.map((c) => c.valor_centavos));
    const total = reais(totalCobradoCentavos(a.ajustes));
    partes.push(valores.size === 1
      ? `Ajuste extra: ${cob.length} x ${reais(cob[0].valor_centavos)} = ${total}.`
      : `Ajuste extra: ${cob.length}, total ${total}.`);
  }
  if (disp > 0) partes.push(`${disp} não ${disp === 1 ? "cobrado" : "cobrados"}.`);
  if (a.cacheReais != null) partes.push(`Cachê: ${brlReais(a.cacheReais)}.`);
  return partes.join(" ");
}

/** O registro de cada ajuste extra, visível aos dois lados. */
export function linhaDoAjuste(a: AjusteExtra): string {
  if (a.status === "dispensado") {
    const quem = a.dispensado_por_lado === "parceiro" ? "pelo parceiro" : "pela agência";
    return `Ajuste extra ${a.numero}: não cobrado ${quem} em ${ddmm(a.dispensado_em)}.${a.dispensa_motivo ? ` Motivo: ${a.dispensa_motivo}` : ""}`;
  }
  return `Ajuste extra ${a.numero}: ${reais(a.valor_centavos)} em ${ddmm(a.criado_em)}`
    + (a.caixa_ja_pago ? ". A peça já estava paga: a diferença fica a acertar." : "");
}

/** (e) No extrato do prestador, ao lado da peça. Vazio quando não há extra cobrado. */
export function fraseNoExtrato(ajustes: AjusteExtra[]): string {
  const cob = cobrados(ajustes);
  if (cob.length === 0) return "";
  return `inclui ${cob.length} ${cob.length === 1 ? "ajuste extra" : "ajustes extras"}: ${reais(totalCobradoCentavos(ajustes))}`;
}
