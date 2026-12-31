/* Walter, 31/12/2026: abrir mão dos dois lados, extra aguardando confirmação e
   peça já paga. Só a parte pura; a regra de verdade mora no banco (migration
   20261231000210). */
import { describe, expect, it } from "vitest";
import {
  aguardando, cobrados, linhaDoAjuste, podeAbrirMao, resumoNoCard, textoDaConfirmacaoSemCobrar,
  textoDeAbrirMao, totalCobradoCentavos, type AjusteExtra,
} from "@/lib/contratoAjusteExtra";
import { O_QUE_CONTA_COMO_RODADA } from "@/lib/contratoModelos";

const limpo = (s: string) => s.replace(/\u00a0/g, " ");
const ajuste = (a: Partial<AjusteExtra> = {}): AjusteExtra => ({
  id: "a1", post_id: "p1", contrato_id: "c1", numero: 1, revisao: 3, valor_centavos: 2000, status: "cobrado",
  criado_em: "2026-12-29T15:00:00Z", cache_antes: 100, cache_depois: 120, caixa_ja_pago: false,
  dispensado_em: null, dispensado_por_lado: null, dispensa_motivo: null, ...a,
});

describe("abrir mão do ajuste extra", () => {
  it("vale enquanto não foi pago nem dispensado", () => {
    expect(podeAbrirMao(ajuste())).toBe(true);
    expect(podeAbrirMao(ajuste({ status: "aguardando" }))).toBe(true);
    expect(podeAbrirMao(ajuste({ pago: false }))).toBe(true);
  });
  it("pago ou já dispensado não dá mais", () => {
    expect(podeAbrirMao(ajuste({ pago: true }))).toBe(false);
    expect(podeAbrirMao(ajuste({ status: "dispensado" }))).toBe(false);
  });
  it("o prestador lê quanto está abrindo mão, e o motivo é opcional", () => {
    const t = textoDeAbrirMao(ajuste(), "prestador");
    expect(limpo(t.descricao)).toContain("Você abre mão de R$ 20,00 deste ajuste");
    expect(limpo(t.acao)).toBe("Abrir mão de R$ 20,00");
    expect(t.botao).toBe("Abrir mão deste extra");
    expect(t.motivoObrigatorio).toBe(false);
  });
  it("a agência continua tendo que dizer o motivo", () => {
    const t = textoDeAbrirMao(ajuste(), "agencia");
    expect(t.motivoObrigatorio).toBe(true);
    expect(t.botao).toBe("Não cobrar este");
  });
  it("extra que aguardava: o texto diz que o cachê não muda", () => {
    expect(textoDeAbrirMao(ajuste({ status: "aguardando" }), "prestador").descricao).toContain("seu cachê não muda");
  });
  it("nenhum texto usa travessão", () => {
    for (const lado of ["prestador", "agencia"] as const) {
      for (const status of ["cobrado", "aguardando"] as const) {
        const t = textoDeAbrirMao(ajuste({ status }), lado);
        expect(`${t.titulo}${t.descricao}${t.acao}${t.placeholder}`).not.toContain("\u2014");
      }
    }
  });
});

describe("extra aguardando confirmação", () => {
  it("não entra no total cobrado", () => {
    const lista = [ajuste(), ajuste({ id: "a2", numero: 2, status: "aguardando", cache_depois: null })];
    expect(cobrados(lista)).toHaveLength(1);
    expect(aguardando(lista)).toHaveLength(1);
    expect(totalCobradoCentavos(lista)).toBe(2000);
  });
  it("o resumo do card separa aguardando de não cobrado", () => {
    const r = limpo(resumoNoCard({
      incluidas: 2, usadas: 5, cacheReais: 120,
      ajustes: [ajuste(), ajuste({ id: "a2", numero: 2, status: "aguardando" }), ajuste({ id: "a3", numero: 3, status: "dispensado" })],
    }));
    expect(r).toContain("1 aguardando confirmação.");
    expect(r).toContain("1 não cobrado.");
    expect(r).toContain("Ajuste extra: 1 x R$ 20,00 = R$ 20,00.");
  });
  it("a linha diz que ainda não entrou no cachê", () => {
    expect(linhaDoAjuste(ajuste({ status: "aguardando" }))).toContain("ainda não entrou no cachê");
  });
  it("quem não cobra lê que o extra fica aguardando", () => {
    const t = textoDaConfirmacaoSemCobrar({ numero: 1, valorCentavos: 2000, incluidas: 2, cacheAntes: 100, cacheDepois: 120 });
    expect(t.acao).toBe("Pedir o ajuste");
    expect(limpo(t.descricao)).toContain("R$ 20,00 não entra no cachê sozinho");
    expect(t.descricao).toContain("aguardando a confirmação");
  });
});

describe("peça já paga", () => {
  it("extra com lançamento próprio em aberto", () => {
    expect(linhaDoAjuste(ajuste({ caixa_ja_pago: true, tem_lancamento_proprio: true, pago: false })))
      .toContain("pagamento à parte, ainda em aberto");
  });
  it("extra com lançamento próprio pago", () => {
    expect(linhaDoAjuste(ajuste({ caixa_ja_pago: true, tem_lancamento_proprio: true, pago: true })))
      .toContain("pagamento à parte, já pago");
  });
  it("legado sem lançamento continua a acertar", () => {
    expect(linhaDoAjuste(ajuste({ caixa_ja_pago: true }))).toContain("a diferença fica a acertar");
  });
});

describe("o que conta como rodada", () => {
  it("diz que entregar o final não conta", () => {
    expect(O_QUE_CONTA_COMO_RODADA).toContain("pedido de mudança");
    expect(O_QUE_CONTA_COMO_RODADA).toContain("final, não conta");
  });
});
