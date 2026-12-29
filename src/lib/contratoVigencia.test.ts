import { describe, expect, it } from "vitest";
import {
  chaveDoVencimento, diaNoCaixa, diasAteOFim, estaVencendo, etapaDoVencimento, fimDoContrato, idsRenovados,
  mensalidadesExistentes, mesesDaDuracao, mesesEntre, planoDoCaixa, rascunhoDaRenovacao, seloDeVencimento, somarMeses,
  type ContratoComVigencia, type RecorrenteNoCaixa,
} from "@/lib/contratoVigencia";

const contrato = (c: Partial<ContratoComVigencia> = {}): ContratoComVigencia => ({
  id: "k1", title: "Contrato - Padaria Sol", status: "fechado", crm_client_id: "cl1", monthly_value: 1500,
  start_date: "2026-07-01", end_date: "2026-12-31", duration_months: 6, due_day: 10, ...c,
});
const rec = (r: Partial<RecorrenteNoCaixa> = {}): RecorrenteNoCaixa =>
  ({ id: "r1", type: "entrada", description: "Mensalidade Padaria Sol", amount: 1500, due_day: 10, crm_client_id: null, active: true, ...r });

describe("datas da vigência", () => {
  it("lê a duração escrita", () => {
    expect(mesesDaDuracao("3 meses")).toBe(3);
    expect(mesesDaDuracao("1 ano")).toBe(12);
    expect(mesesDaDuracao("2 anos")).toBe(24);
    expect(mesesDaDuracao(6)).toBe(6);
    expect(mesesDaDuracao("um mês")).toBe(1);
    expect(mesesDaDuracao("indeterminado")).toBeNull();
    expect(mesesDaDuracao("")).toBeNull();
  });
  it("o fim é o último dia da vigência", () => {
    expect(fimDoContrato("2026-03-01", 3)).toBe("2026-05-31");
    expect(fimDoContrato("2026-12-15", 12)).toBe("2027-12-14");
    expect(fimDoContrato("2026-03-01", null)).toBeNull();
    expect(fimDoContrato("", 3)).toBeNull();
  });
  it("somar meses respeita o fim do mês", () => {
    expect(somarMeses("2027-01-31", 1)).toBe("2027-02-28");
    expect(somarMeses("2026-11-30", 3)).toBe("2027-02-28");
  });
  it("conta os meses de uma vigência", () => {
    expect(mesesEntre("2026-03-01", "2026-05-31")).toBe(3);
    expect(mesesEntre("2026-07-01", "2026-12-31")).toBe(6);
    expect(mesesEntre("2026-05-31", "2026-03-01")).toBeNull();
  });
  it("dias até o fim", () => {
    expect(diasAteOFim("2026-12-31", "2026-12-29")).toBe(2);
    expect(diasAteOFim("2026-12-29", "2026-12-29")).toBe(0);
    expect(diasAteOFim("2026-12-20", "2026-12-29")).toBe(-9);
    expect(diasAteOFim(null, "2026-12-29")).toBeNull();
  });
});

describe("janelas do aviso de vencimento", () => {
  it("cada faixa de dias cai numa etapa", () => {
    expect(etapaDoVencimento(31)).toBeNull();
    expect(etapaDoVencimento(30)).toBe(30);
    expect(etapaDoVencimento(16)).toBe(30);
    expect(etapaDoVencimento(15)).toBe(15);
    expect(etapaDoVencimento(4)).toBe(15);
    expect(etapaDoVencimento(3)).toBe(3);
    expect(etapaDoVencimento(1)).toBe(3);
    expect(etapaDoVencimento(0)).toBe(0);
    expect(etapaDoVencimento(-1)).toBeNull();
    expect(etapaDoVencimento(null)).toBeNull();
  });
  it("um contrato acompanhado dia a dia gera 4 avisos, um por etapa", () => {
    const chaves = new Set<string>();
    for (let d = 45; d >= -5; d--) {
      const e = etapaDoVencimento(d);
      if (e != null) chaves.add(chaveDoVencimento("k1", "2026-12-31", e));
    }
    expect([...chaves]).toEqual([
      "contrato_vence:k1:2026-12-31:30", "contrato_vence:k1:2026-12-31:15",
      "contrato_vence:k1:2026-12-31:3", "contrato_vence:k1:2026-12-31:0",
    ]);
  });
  it("o robô perdeu o dia exato: o aviso da etapa ainda sai", () => {
    expect(etapaDoVencimento(14)).toBe(15);
    expect(etapaDoVencimento(2)).toBe(3);
  });
  it("mudou a data de fim, as chaves são outras (avisa de novo)", () => {
    expect(chaveDoVencimento("k1", "2027-01-31", 30)).not.toBe(chaveDoVencimento("k1", "2026-12-31", 30));
  });
});

describe("selo e filtro Vencendo", () => {
  const hoje = "2026-12-29";
  it("mostra quantos dias faltam", () => {
    expect(seloDeVencimento(contrato(), hoje)).toEqual({ texto: "Vence em 2 dias", tom: "alerta" });
    expect(seloDeVencimento(contrato({ end_date: "2027-01-20" }), hoje)).toEqual({ texto: "Vence em 22 dias", tom: "atencao" });
    expect(seloDeVencimento(contrato({ end_date: hoje }), hoje)?.texto).toBe("Vence hoje");
    expect(seloDeVencimento(contrato({ end_date: "2026-12-30" }), hoje)?.texto).toBe("Vence amanhã");
    expect(seloDeVencimento(contrato({ end_date: "2026-12-20" }), hoje)).toEqual({ texto: "Venceu há 9 dias", tom: "vencido" });
  });
  it("fora da janela, sem fim, não fechado ou já renovado: sem selo", () => {
    expect(seloDeVencimento(contrato({ end_date: "2027-03-01" }), hoje)).toBeNull();
    expect(seloDeVencimento(contrato({ end_date: null }), hoje)).toBeNull();
    expect(seloDeVencimento(contrato({ status: "enviado" }), hoje)).toBeNull();
    expect(seloDeVencimento(contrato({ status: "encerrado" }), hoje)).toBeNull();
    expect(seloDeVencimento(contrato(), hoje, new Set(["k1"]))).toBeNull();
  });
  it("o filtro segue o selo, e renovado sai da lista", () => {
    const novo = contrato({ id: "k2", status: "enviado", renovado_de: "k1" });
    const lista = [contrato(), novo];
    const renovados = idsRenovados(lista);
    expect(renovados.has("k1")).toBe(true);
    expect(lista.filter((c) => estaVencendo(c, hoje, renovados))).toEqual([]);
    expect(estaVencendo(contrato(), hoje)).toBe(true);
  });
});

describe("rascunho da renovação", () => {
  it("começa no dia seguinte ao fim e repete a duração", () => {
    const r = rascunhoDaRenovacao(contrato(), "2026-12-29");
    expect(r).toMatchObject({
      title: "Contrato - Padaria Sol (renovação)", crm_client_id: "cl1", monthly_value: 1500, contract_value: 1500,
      status: "enviado", sent_date: "2026-12-29", start_date: "2027-01-01", end_date: "2027-06-30",
      duration_months: 6, due_day: 10, renovado_de: "k1",
    });
  });
  it("não empilha (renovação) no título", () => {
    expect(rascunhoDaRenovacao(contrato({ title: "Contrato - Sol (renovação)" }), "2026-12-29").title).toBe("Contrato - Sol (renovação)");
  });
  it("sem duração gravada, calcula pelas datas", () => {
    const r = rascunhoDaRenovacao(contrato({ duration_months: null, start_date: "2026-10-01", end_date: "2026-12-31" }), "2026-12-29");
    expect(r.duration_months).toBe(3);
    expect(r.end_date).toBe("2027-03-31");
  });
  it("antigo sem fim: começa hoje e fica sem fim", () => {
    const r = rascunhoDaRenovacao(contrato({ end_date: null, start_date: null, duration_months: null }), "2026-12-29");
    expect(r.start_date).toBe("2026-12-29");
    expect(r.end_date).toBeNull();
  });
});

describe("mensalidade em dobro no Caixa", () => {
  const cliente = { id: "cl1", name: "Padaria Sol", monthly_value: null, payment_day: null, contract_date: null };
  it("nada no Caixa e cliente da carteira: oferece criar pelo cliente", () => {
    expect(planoDoCaixa(contrato(), cliente, [])).toEqual({ tipo: "criar", via: "cliente", valor: 1500, dia: 10, inicio: "2026-07-01", fim: "2026-12-31" });
  });
  it("sem cliente da carteira: oferece conta recorrente, com dia limitado a 28", () => {
    const p = planoDoCaixa(contrato({ crm_client_id: null, due_day: 31 }), null, []);
    expect(p).toMatchObject({ tipo: "criar", via: "recorrente", dia: 28 });
    expect(diaNoCaixa(31, "cliente")).toBe(31);
    expect(diaNoCaixa(null, "cliente")).toBe(10);
  });
  it("cliente já tem mensalidade: mostra a existente em vez de criar", () => {
    const p = planoDoCaixa(contrato(), { ...cliente, monthly_value: 1500, payment_day: 10 }, []);
    expect(p.tipo).toBe("existe");
    if (p.tipo === "existe") { expect(p.difere).toBe(false); expect(p.existentes[0]).toMatchObject({ origem: "cliente", valor: 1500, dia: 10 }); }
  });
  it("valor diferente do contrato é sinalizado", () => {
    const p = planoDoCaixa(contrato(), { ...cliente, monthly_value: 1200, payment_day: 10 }, []);
    expect(p).toMatchObject({ tipo: "existe", difere: true });
  });
  it("conta recorrente de entrada do mesmo cliente conta como existente", () => {
    const e = mensalidadesExistentes(contrato(), cliente, [rec({ crm_client_id: "cl1" }), rec({ id: "r2", crm_client_id: "cl1", type: "despesa" }), rec({ id: "r3", crm_client_id: "cl1", active: false }), rec({ id: "r4", crm_client_id: "outro" })]);
    expect(e.map((x) => (x.origem === "recorrente" ? x.recorrenteId : "cliente"))).toEqual(["r1"]);
  });
  it("sem cliente: acha recorrente de mesmo valor com o nome do contrato", () => {
    const c = contrato({ crm_client_id: null });
    expect(mensalidadesExistentes(c, null, [rec()])).toHaveLength(1);
    expect(mensalidadesExistentes(c, null, [rec({ amount: 900 })])).toHaveLength(0);
    expect(mensalidadesExistentes(c, null, [rec({ description: "Aluguel" })])).toHaveLength(0);
  });
  it("já ligado não oferece de novo", () => {
    expect(planoDoCaixa(contrato({ caixa_vinculo: "mensalidade_cliente" }), { ...cliente, monthly_value: 1500, payment_day: 10 }, []))
      .toMatchObject({ tipo: "ligado", existente: { origem: "cliente" } });
    expect(planoDoCaixa(contrato({ caixa_vinculo: "recorrente", fin_recurring_id: "sumiu" }), cliente, [])).toEqual({ tipo: "ligado", existente: null });
  });
  it("contrato sem valor mensal não oferece nada", () => {
    expect(planoDoCaixa(contrato({ monthly_value: 0 }), cliente, [])).toEqual({ tipo: "sem_valor" });
  });
});
