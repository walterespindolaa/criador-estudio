import { describe, expect, it } from "vitest";
import {
  aplicarPedidoDeAjuste, fraseNoContrato, fraseNoExtrato, linhaDoAjuste, numeroDoExtra,
  proximoAjusteCobrado, resumoNoCard, textoDaConfirmacao, type AjusteExtra,
} from "@/lib/contratoAjusteExtra";
import type { RegraRodadas } from "@/lib/contratoModelos";

// O Intl separa "R$" do número com espaço não separável; normaliza pra comparar.
const limpo = (s: string) => s.replace(/\u00a0/g, " ");
const regra = (r: Partial<RegraRodadas> = {}): RegraRodadas =>
  ({ id: "c1", rodadas_incluidas: 2, ajuste_extra_centavos: 2000, revisoes_base: 0, aceito_em: "2026-12-01T12:00:00Z", ...r }) as RegraRodadas;
const ajuste = (a: Partial<AjusteExtra> = {}): AjusteExtra => ({
  id: "a1", post_id: "p1", contrato_id: "c1", numero: 1, revisao: 3, valor_centavos: 2000, status: "cobrado",
  criado_em: "2026-12-29T15:00:00Z", cache_antes: 100, cache_depois: 120, caixa_ja_pago: false,
  dispensado_em: null, dispensado_por_lado: null, dispensa_motivo: null, ...a,
});

describe("numeroDoExtra", () => {
  it("dentro das rodadas incluídas não é extra", () => {
    expect(numeroDoExtra(1, regra())).toBe(0);
    expect(numeroDoExtra(2, regra())).toBe(0);
  });
  it("a primeira além do incluído é o extra 1, e assim por diante", () => {
    expect(numeroDoExtra(3, regra())).toBe(1);
    expect(numeroDoExtra(5, regra())).toBe(3);
  });
  it("não conta revisão de antes do aceite (revisoes_base)", () => {
    const r = regra({ revisoes_base: 4 });
    expect(numeroDoExtra(6, r)).toBe(0);
    expect(numeroDoExtra(7, r)).toBe(1);
  });
  it("sem preço, sem rodadas definidas ou sem contrato, nada é cobrado", () => {
    expect(numeroDoExtra(9, regra({ ajuste_extra_centavos: null }))).toBe(0);
    expect(numeroDoExtra(9, regra({ ajuste_extra_centavos: 0 }))).toBe(0);
    expect(numeroDoExtra(9, regra({ rodadas_incluidas: null }))).toBe(0);
    expect(numeroDoExtra(9, null)).toBe(0);
  });
  it("zero rodada incluída cobra desde o primeiro ajuste", () => {
    expect(numeroDoExtra(1, regra({ rodadas_incluidas: 0 }))).toBe(1);
  });
});

describe("proximoAjusteCobrado", () => {
  it("avisa quanto o cachê sobe, de quanto pra quanto", () => {
    expect(proximoAjusteCobrado(2, regra(), 100)).toEqual({ numero: 1, valorCentavos: 2000, incluidas: 2, cacheAntes: 100, cacheDepois: 120 });
  });
  it("ainda dentro do incluído: nada a confirmar", () => {
    expect(proximoAjusteCobrado(0, regra(), 100)).toBeNull();
    expect(proximoAjusteCobrado(1, regra(), 100)).toBeNull();
  });
  it("não erra centavo em valor quebrado", () => {
    expect(proximoAjusteCobrado(2, regra({ ajuste_extra_centavos: 1990 }), 100.1)?.cacheDepois).toBe(120);
  });
  it("cachê vazio conta como zero", () => {
    expect(proximoAjusteCobrado(2, regra(), null)?.cacheDepois).toBe(20);
  });
});

describe("idempotência (espelho do gatilho)", () => {
  it("a mesma revisão nunca soma duas vezes", () => {
    let e = { cache: 100, cobrancas: [] as { revisao: number; numero: number; valor_centavos: number }[] };
    e = aplicarPedidoDeAjuste(e, 3, regra());
    e = aplicarPedidoDeAjuste(e, 3, regra());
    expect(e.cache).toBe(120);
    expect(e.cobrancas).toHaveLength(1);
  });
  it("contador voltou e passou de novo pela mesma revisão: não cobra outra vez", () => {
    let e = { cache: 100, cobrancas: [] as { revisao: number; numero: number; valor_centavos: number }[] };
    for (const rev of [1, 2, 3, 4, 3, 4, 5]) e = aplicarPedidoDeAjuste(e, rev, regra());
    expect(e.cobrancas.map((c) => c.numero)).toEqual([1, 2, 3]);
    expect(e.cache).toBe(160);
  });
  it("sem preço não mexe no cachê", () => {
    const e = aplicarPedidoDeAjuste({ cache: 100, cobrancas: [] }, 9, regra({ ajuste_extra_centavos: null }));
    expect(e).toEqual({ cache: 100, cobrancas: [] });
  });
});

describe("frases", () => {
  it("no contrato, com preço e ligado à peça", () => {
    expect(limpo(fraseNoContrato(2, 2000, true))).toContain("Passou das 2 rodadas, cada ajuste novo soma R$ 20,00 ao cachê desta peça, sozinho.");
  });
  it("no contrato, sem preço: avisa que nada soma sozinho", () => {
    expect(fraseNoContrato(1, null, true)).toContain("nada é somado sozinho");
    expect(fraseNoContrato(1, null, true)).toContain("Passou das 1 rodada,");
  });
  it("no contrato fora de peça: a cobrança é por fora", () => {
    expect(fraseNoContrato(2, 2000, false)).toContain("não está ligado a uma peça");
  });
  it("a confirmação diz o número do extra e o cachê de A para B", () => {
    const t = textoDaConfirmacao(proximoAjusteCobrado(2, regra(), 100)!);
    expect(t.titulo).toBe("Este é o ajuste extra 1");
    expect(limpo(t.descricao)).toContain("Ao pedir, o cachê desta peça sobe R$ 20,00 (de R$ 100,00 para R$ 120,00).");
  });
  it("o resumo do card bate com o exemplo combinado", () => {
    expect(limpo(resumoNoCard({ incluidas: 2, usadas: 3, ajustes: [ajuste()], cacheReais: 120 })))
      .toBe("Incluídas: 2 rodadas. Usadas: 3. Ajuste extra: 1 x R$ 20,00 = R$ 20,00. Cachê: R$ 120,00.");
  });
  it("o resumo separa o que foi dispensado", () => {
    const r = limpo(resumoNoCard({ incluidas: 2, usadas: 4, ajustes: [ajuste(), ajuste({ id: "a2", numero: 2, status: "dispensado" })], cacheReais: 120 }));
    expect(r).toContain("Ajuste extra: 1 x R$ 20,00 = R$ 20,00.");
    expect(r).toContain("1 não cobrado.");
  });
  it("a linha de auditoria traz valor e data", () => {
    expect(limpo(linhaDoAjuste(ajuste()))).toBe("Ajuste extra 1: R$ 20,00 em 29/12");
    expect(linhaDoAjuste(ajuste({ status: "dispensado", dispensado_em: "2026-12-30T15:00:00Z", dispensado_por_lado: "agencia", dispensa_motivo: "erro no briefing" })))
      .toBe("Ajuste extra 1: não cobrado pela agência em 30/12. Motivo: erro no briefing");
  });
  it("peça já paga avisa que a diferença fica a acertar", () => {
    expect(linhaDoAjuste(ajuste({ caixa_ja_pago: true }))).toContain("a diferença fica a acertar");
  });
  it("o extrato só fala de extra cobrado", () => {
    expect(limpo(fraseNoExtrato([ajuste(), ajuste({ id: "a2", numero: 2 })]))).toBe("inclui 2 ajustes extras: R$ 40,00");
    expect(fraseNoExtrato([ajuste({ status: "dispensado" })])).toBe("");
    expect(fraseNoExtrato([])).toBe("");
  });
});
