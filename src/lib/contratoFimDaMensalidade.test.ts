/* Walter, 31/12/2026: a mensalidade para sozinha no fim do contrato. Espelho
   de public.crm_fim_da_mensalidade (migration 20261231000230). */
import { describe, expect, it } from "vitest";
import {
  fimDaMensalidade, fraseCurtaDoFimDaMensalidade, fraseDoFimDaMensalidade, venceDepoisDoFim,
  type ContratoComVigencia,
} from "@/lib/contratoVigencia";

const contrato = (c: Partial<ContratoComVigencia> = {}): ContratoComVigencia => ({
  id: "k1", title: "Contrato - Padaria Sol", status: "fechado", crm_client_id: "cl1", monthly_value: 1500,
  start_date: "2026-07-01", end_date: "2026-12-31", duration_months: 6, due_day: 10,
  caixa_vinculo: "mensalidade_cliente", ...c,
});

describe("fimDaMensalidade", () => {
  it("contrato ligado com fim: para no fim", () => {
    expect(fimDaMensalidade([contrato()], { clienteId: "cl1" })).toBe("2026-12-31");
  });
  it("sem contrato ligado não tem limite", () => {
    expect(fimDaMensalidade([contrato({ caixa_vinculo: null })], { clienteId: "cl1" })).toBeNull();
    expect(fimDaMensalidade([], { clienteId: "cl1" })).toBeNull();
    expect(fimDaMensalidade([contrato()], { clienteId: "outro" })).toBeNull();
  });
  it("contrato ligado sem data de fim: sem limite", () => {
    expect(fimDaMensalidade([contrato({ end_date: null })], { clienteId: "cl1" })).toBeNull();
  });
  it("renovação ligada estende até o fim dela, sem segunda mensalidade", () => {
    const renov = contrato({ id: "k2", renovado_de: "k1", status: "enviado", start_date: "2027-01-01", end_date: "2027-06-30" });
    expect(fimDaMensalidade([contrato(), renov], { clienteId: "cl1" })).toBe("2027-06-30");
  });
  it("renovação sem fim deixa a mensalidade sem limite", () => {
    const renov = contrato({ id: "k2", renovado_de: "k1", end_date: null });
    expect(fimDaMensalidade([contrato(), renov], { clienteId: "cl1" })).toBeNull();
  });
  it("encerrado antes da hora vale pela data do encerramento", () => {
    expect(fimDaMensalidade([contrato({ status: "encerrado", ended_date: "2026-10-15" })], { clienteId: "cl1" })).toBe("2026-10-15");
  });
  it("encerrado sem data nenhuma fica de fora da conta", () => {
    const sem = contrato({ id: "k0", status: "encerrado", end_date: null, ended_date: null });
    expect(fimDaMensalidade([sem], { clienteId: "cl1" })).toBeNull();
    expect(fimDaMensalidade([sem, contrato()], { clienteId: "cl1" })).toBe("2026-12-31");
  });
  it("conta recorrente: só os contratos ligados àquela conta", () => {
    const a = contrato({ crm_client_id: null, caixa_vinculo: "recorrente", fin_recurring_id: "r1", end_date: "2026-09-30" });
    const b = contrato({ id: "k2", crm_client_id: null, caixa_vinculo: "recorrente", fin_recurring_id: "r2", end_date: "2027-01-31" });
    expect(fimDaMensalidade([a, b], { recorrenteId: "r1" })).toBe("2026-09-30");
    expect(fimDaMensalidade([a, b], { recorrenteId: "r2" })).toBe("2027-01-31");
    expect(fimDaMensalidade([a, b], { clienteId: "cl1" })).toBeNull();
  });
});

describe("venceDepoisDoFim", () => {
  it("vencimento até o dia do fim ainda é lançado", () => {
    expect(venceDepoisDoFim("2026-12-10", "2026-12-31")).toBe(false);
    expect(venceDepoisDoFim("2026-12-31", "2026-12-31")).toBe(false);
  });
  it("vencimento depois do fim não é lançado", () => {
    expect(venceDepoisDoFim("2027-01-10", "2026-12-31")).toBe(true);
    // Termina dia 14 e vence dia 20 do mesmo mês: já passou do contrato.
    expect(venceDepoisDoFim("2026-06-20", "2026-06-14")).toBe(true);
  });
  it("sem fim nunca barra", () => {
    expect(venceDepoisDoFim("2030-01-01", null)).toBe(false);
    expect(venceDepoisDoFim("2030-01-01", undefined)).toBe(false);
  });
});

describe("frases", () => {
  it("antes do fim explica o que vai acontecer", () => {
    expect(fraseDoFimDaMensalidade("2026-12-31", "2026-12-01"))
      .toBe("A mensalidade para de ser lançada em 31/12/2026, quando o contrato termina. Renove para continuar.");
  });
  it("no dia do fim ainda é futuro", () => {
    expect(fraseDoFimDaMensalidade("2026-12-31", "2026-12-31")).toContain("para de ser lançada");
  });
  it("depois do fim diz que parou", () => {
    expect(fraseDoFimDaMensalidade("2026-12-31", "2027-01-05"))
      .toBe("A mensalidade parou de ser lançada em 31/12/2026, quando o contrato terminou. Renove para voltar a lançar.");
  });
  it("sem fim não diz nada", () => {
    expect(fraseDoFimDaMensalidade(null, "2026-12-01")).toBeNull();
    expect(fraseCurtaDoFimDaMensalidade(null)).toBe("");
  });
  it("frase curta da lista do Caixa", () => {
    expect(fraseCurtaDoFimDaMensalidade("2026-12-31")).toBe("para em 31/12/2026, no fim do contrato");
  });
});
