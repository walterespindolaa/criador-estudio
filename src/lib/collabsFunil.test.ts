import { describe, expect, it } from "vitest";
import {
  diasEntre, filtrarCollabs, historicoPorMes, noFunil, ordenarPorUrgencia,
  prazoDaCollab, proximoPasso, resumoDoFunil, type CollabDoFunil,
} from "./collabsFunil";

const HOJE = "2026-12-29";
const c = (p: Partial<CollabDoFunil>): CollabDoFunil => ({
  id: Math.random().toString(36).slice(2), brand: "Marca", status: "lead", value: 1000, deadline: null,
  archived: false, updated_at: "2026-12-10T12:00:00Z", total: 0, done: 0, proposal_status: "none", ...p,
});

describe("prazoDaCollab", () => {
  it("conta dias de calendário", () => {
    expect(diasEntre(HOJE, "2027-01-01")).toBe(3);
    expect(diasEntre(HOJE, "2026-12-28")).toBe(-1);
  });
  it("marca atraso, perto e ok", () => {
    expect(prazoDaCollab(c({ deadline: "2026-12-26", total: 2, done: 1 }), HOJE)).toMatchObject({ tom: "atraso", texto: "atrasada 3 dias" });
    expect(prazoDaCollab(c({ deadline: HOJE }), HOJE)?.texto).toBe("vence hoje");
    expect(prazoDaCollab(c({ deadline: "2027-01-05" }), HOJE)?.tom).toBe("perto");
    expect(prazoDaCollab(c({ deadline: "2027-02-10" }), HOJE)).toMatchObject({ tom: "ok", texto: "prazo 10/02" });
  });
  it("collab sem entregável cadastrado também atrasa", () => {
    expect(prazoDaCollab(c({ deadline: "2026-12-01", status: "fechado" }), HOJE)?.tom).toBe("atraso");
  });
  it("entregue, pago ou tudo publicado não cobra prazo", () => {
    expect(prazoDaCollab(c({ deadline: "2026-12-01", status: "entregue" }), HOJE)).toBeNull();
    expect(prazoDaCollab(c({ deadline: "2026-12-01", status: "pago" }), HOJE)).toBeNull();
    expect(prazoDaCollab(c({ deadline: "2026-12-01", status: "fechado", total: 2, done: 2 }), HOJE)).toBeNull();
  });
});

describe("resumoDoFunil", () => {
  const lista = [
    c({ status: "lead", value: 500 }),
    c({ status: "negociando", value: 700 }),
    c({ status: "fechado", value: 2000, total: 3, done: 1, deadline: "2026-12-20" }),
    c({ status: "entregue", value: 1500, updated_at: "2026-11-30T12:00:00Z" }),
    c({ status: "pago", value: 900 }),
    c({ status: "pago", value: 400, updated_at: "2026-10-02T12:00:00Z" }),
    c({ status: "pago", value: 300, archived: true }),
    c({ status: "lead", value: 9999, archived: true }),
    c({ status: "lead", value: null }),
  ];
  const r = resumoDoFunil(lista, HOJE);
  it("separa o que ainda não é dinheiro do que já é", () => {
    expect(r.emNegociacao).toBe(1200);
    expect(r.aReceber).toBe(3500);
  });
  it("o mês conta fechado, entregue e pago com data no mês, mesmo arquivado", () => {
    expect(r.fechadoNoMes).toBe(2000 + 900 + 300);
    expect(r.recebidoNoMes).toBe(1200);
  });
  it("conta atrasadas e entregas pendentes", () => {
    expect(r.atrasadas).toBe(1);
    expect(r.entregasPendentes).toBe(2);
  });
});

describe("funil, filtros e histórico", () => {
  const lista = [
    c({ id: "a", brand: "Boticário", status: "fechado", deadline: "2026-12-20" }),
    c({ id: "b", brand: "Água Viva", contact: "@agua", status: "entregue" }),
    c({ id: "c", status: "pago", updated_at: "2026-11-05T10:00:00Z", value: 800 }),
    c({ id: "d", status: "pago", updated_at: "2026-12-05T10:00:00Z", value: 200 }),
    c({ id: "e", status: "pago", updated_at: "2026-12-20T10:00:00Z", value: 300, archived: true }),
    c({ id: "f", status: "lead", deadline: "2027-01-02" }),
  ];
  it("pago de mês antigo e arquivada saem do funil", () => {
    expect(noFunil(lista, HOJE).map((x) => x.id)).toEqual(["a", "b", "d", "f"]);
  });
  it("busca ignora acento e olha o contato", () => {
    expect(filtrarCollabs(lista, "boticario", "todas", HOJE).map((x) => x.id)).toEqual(["a"]);
    expect(filtrarCollabs(lista, "@AGUA", "todas", HOJE).map((x) => x.id)).toEqual(["b"]);
  });
  it("filtra por atraso, prazo perto e a receber", () => {
    expect(filtrarCollabs(lista, "", "atrasadas", HOJE).map((x) => x.id)).toEqual(["a"]);
    expect(filtrarCollabs(lista, "", "perto", HOJE).map((x) => x.id)).toEqual(["f"]);
    expect(filtrarCollabs(lista, "", "receber", HOJE).map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("urgência: atrasada, perto, sem prazo", () => {
    expect(ordenarPorUrgencia(lista.filter((x) => ["a", "b", "f"].includes(x.id)), HOJE).map((x) => x.id)).toEqual(["a", "f", "b"]);
  });
  it("histórico soma por mês, do mais novo pro mais antigo", () => {
    const h = historicoPorMes(lista);
    expect(h.map((m) => [m.mes, m.total])).toEqual([["2026-12", 500], ["2026-11", 800]]);
    expect(h[0].rotulo).toBe("dezembro de 2026");
    expect(h[0].itens.map((x) => x.id)).toEqual(["e", "d"]);
  });
});

describe("proximoPasso", () => {
  it("diz o que fazer e pra onde avança", () => {
    expect(proximoPasso(c({ status: "lead" }))).toMatchObject({ texto: "Enviar o orçamento", avancar: { para: "negociando" } });
    expect(proximoPasso(c({ status: "negociando", proposal_status: "ajuste" })).texto).toBe("Responder o ajuste pedido");
    expect(proximoPasso(c({ status: "fechado", total: 3, done: 1 })).texto).toBe("Publicar 2 entregas");
    expect(proximoPasso(c({ status: "entregue" })).avancar).toEqual({ para: "pago", rotulo: "Recebi" });
    expect(proximoPasso(c({ status: "pago" })).avancar).toBeNull();
  });
});
