import { describe, expect, it } from "vitest";
import { diaLocalISO, somaFinPago, somaReais } from "./relatorioGerencial";

const rec = (over: Partial<{ context: string | null; type: string; status: string; amount: number | string; date: string }>) => ({
  context: "pj", type: "entrada", status: "pago", amount: 100, date: "2026-12-10", ...over,
});

describe("somaFinPago", () => {
  const base = [
    rec({ amount: 1000 }),
    rec({ type: "despesa", amount: 250.1 }),
    rec({ type: "despesa", amount: 0.2 }),
    rec({ type: "despesa", amount: 99, status: "pendente" }),
    rec({ type: "despesa", amount: 500, context: "pf" }),
    rec({ type: "despesa", amount: 70, date: "2026-11-30" }),
    rec({ type: "despesa", amount: 30, date: "2026-12-31" }),
  ];

  it("soma despesa paga da empresa (era sempre zero quando filtrava por 'saida')", () => {
    expect(somaFinPago(base, "2026-12-01", "2026-12-31", "despesa")).toBe(280.3);
  });

  it("respeita as bordas do período e ignora pendente e pessoal", () => {
    expect(somaFinPago(base, "2026-11-01", "2026-11-30", "despesa")).toBe(70);
    expect(somaFinPago(base, "2026-12-01", "2026-12-31", "entrada")).toBe(1000);
  });

  it("contexto vazio conta como empresa", () => {
    expect(somaFinPago([rec({ context: null, amount: 5 })], "2026-12-01", "2026-12-31", "entrada")).toBe(5);
  });
});

describe("somaReais", () => {
  it("não deixa resto de ponto flutuante", () => {
    expect(somaReais([0.1, 0.2])).toBe(0.3);
    expect(somaReais(["19.99", 0.01])).toBe(20);
  });
});

describe("diaLocalISO", () => {
  it("devolve o dia do próprio Date, inclusive o último dia do mês", () => {
    expect(diaLocalISO(new Date(2026, 11, 1))).toBe("2026-12-01");
    expect(diaLocalISO(new Date(2027, 0, 0))).toBe("2026-12-31");
    expect(diaLocalISO(new Date(2026, 2, 0))).toBe("2026-02-28");
  });
});
