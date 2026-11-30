import { describe, it, expect } from "vitest";
import { contaQuantoSobra, finDaEscolha, descricaoDoCusto, reaisCurto, PCT_PADRAO } from "./quantoSobra";
import { taxOfClient } from "./finance";

describe("conta de quanto sobra", () => {
  it("bate com o exemplo do desenho aprovado: 1.200, 650 de custo, 6%", () => {
    const c = contaQuantoSobra(1200, 650, finDaEscolha({ tipo: "pct", pct: 6 }));
    expect(c.imposto).toBe(72);
    expect(c.sobra).toBe(478);
    expect(c.deCada100).toBe(40);
  });

  it("não sei usa a faixa inicial do Simples", () => {
    const fin = finDaEscolha({ tipo: "naosei" });
    expect(fin.taxPct).toBe(PCT_PADRAO);
    expect(contaQuantoSobra(1000, 0, fin).imposto).toBe(60);
  });

  it("MEI com um cliente só: o DAS inteiro cai nele", () => {
    const c = contaQuantoSobra(1000, 300, finDaEscolha({ tipo: "mei", das: 80 }));
    expect(c.imposto).toBe(80);
    expect(c.sobra).toBe(620);
  });

  it("MEI com mais clientes: o DAS se divide pela fatia de cada um", () => {
    const c = contaQuantoSobra(1000, 0, finDaEscolha({ tipo: "mei", das: 80 }), 3000);
    expect(c.imposto).toBe(20);
  });

  it("usa a mesma regra de imposto do Caixa", () => {
    const fin = finDaEscolha({ tipo: "pct", pct: 11.2 });
    expect(contaQuantoSobra(1830, 0, fin).imposto).toBeCloseTo(taxOfClient(fin, 1830, 1830), 2);
  });

  it("cliente que dá prejuízo: sobra negativa e barra sem estourar", () => {
    const c = contaQuantoSobra(500, 600, finDaEscolha({ tipo: "pct", pct: 6 }));
    expect(c.sobra).toBe(-130);
    expect(c.deCada100).toBe(-26);
    expect(c.fatias.custo + c.fatias.imposto + c.fatias.sobra).toBe(100);
    expect(c.fatias.sobra).toBe(0);
  });

  it("sem valor nenhum não divide por zero", () => {
    const c = contaQuantoSobra(0, 0, null);
    expect(c.sobra).toBe(0);
    expect(c.deCada100).toBe(0);
  });

  it("sem regime configurado, imposto é zero", () => {
    expect(contaQuantoSobra(1000, 100, null).sobra).toBe(900);
  });

  it("textos de apoio", () => {
    expect(descricaoDoCusto("  Studio Lumen ")).toBe("Designer e editor · Studio Lumen");
    expect(reaisCurto(478).replace(/\s/g, " ")).toBe("R$ 478");
    expect(reaisCurto(478.5).replace(/\s/g, " ")).toBe("R$ 478,50");
  });
});
