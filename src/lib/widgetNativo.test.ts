import { describe, expect, it } from "vitest";
import { montarDadosWidget } from "./widgetNativo";

const agora = new Date(2026, 10, 26, 10, 0); // quinta, 26/11/2026
const base = { format: "reels", scheduled_time: null, published_at: null };

describe("montarDadosWidget", () => {
  it("post de hoje, meta e semana", () => {
    const d = montarDadosWidget([
      { ...base, id: "a", title: "3 erros", status: "produzindo", scheduled_date: "2026-11-26", scheduled_time: "18:00:00" },
      { ...base, id: "b", title: "x", status: "publicado", scheduled_date: "2026-11-23", published_at: "2026-11-23T15:00:00Z" },
      { ...base, id: "c", title: "y", status: "publicado", scheduled_date: "2026-11-25", published_at: "2026-11-25T15:00:00Z" },
      { ...base, id: "e", title: "z", status: "pronto", scheduled_date: "2026-11-27" },
    ], 4, agora);
    expect(d.hoje).toMatchObject({ id: "a", titulo: "3 erros", formato: "Reels", status: "Produzindo", hora: "18h" });
    expect(d.meta).toEqual({ feitos: 2, total: 4 });
    expect(d.semana.map((s) => s.estado)).toEqual(["feito", "vazio", "feito", "hoje", "marcado", "vazio", "vazio"]);
  });
  it("dia livre e meta padrão 3", () => {
    const d = montarDadosWidget([], null, agora);
    expect(d.hoje).toBeNull();
    expect(d.meta).toEqual({ feitos: 0, total: 3 });
  });
});
