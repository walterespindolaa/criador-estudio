import { describe, expect, it } from "vitest";
import { minutosDoDia, montarDadosWidget } from "./widgetNativo";

const agora = new Date(2026, 10, 26, 10, 0); // quinta, 26/11/2026
const base = { format: "reels", scheduled_time: null, published_at: null };

describe("montarDadosWidget", () => {
  it("post de hoje, meta e semana", () => {
    const d = montarDadosWidget([
      { ...base, id: "a", title: "3 erros", status: "gravando", scheduled_date: "2026-11-26", scheduled_time: "18:00:00" },
      { ...base, id: "b", title: "x", status: "publicado", scheduled_date: "2026-11-23", published_at: "2026-11-23T15:00:00Z" },
      { ...base, id: "c", title: "y", status: "publicado", scheduled_date: "2026-11-25", published_at: "2026-11-25T15:00:00Z" },
      { ...base, id: "e", title: "z", status: "editando", scheduled_date: "2026-11-27" },
    ], 4, agora);
    expect(d.hoje).toMatchObject({ id: "a", titulo: "3 erros", formato: "Reels", status: "Produzindo", hora: "18h" });
    expect(d.meta).toEqual({ feitos: 2, total: 4 });
    expect(d.semana.map((s) => s.estado)).toEqual(["feito", "vazio", "feito", "hoje", "marcado", "vazio", "vazio"]);
  });
  // Walter, 29/12/2026: fila dos próximos, rede, contagem por dia e horas boas.
  it("fila dos próximos com rede e minutos, sem os publicados", () => {
    const d = montarDadosWidget([
      { ...base, id: "a", title: "Tarde", status: "gravando", scheduled_date: "2026-11-26", scheduled_time: "18:30:00", platform: "tiktok" },
      { ...base, id: "b", title: "Manhã", status: "roteiro", scheduled_date: "2026-11-26", scheduled_time: "09:00:00", platform: "instagram" },
      { ...base, id: "c", title: "Sem hora", status: "ideia", scheduled_date: "2026-11-27" },
      { ...base, id: "p", title: "Já foi", status: "publicado", scheduled_date: "2026-11-26", published_at: "2026-11-26T12:00:00Z" },
      { ...base, id: "o", title: "Ontem", status: "ideia", scheduled_date: "2026-11-25" },
    ], 3, agora);
    expect(d.proximos?.map((p) => p.id)).toEqual(["b", "a", "c"]);
    expect(d.proximos?.[0]).toMatchObject({ dia: "2026-11-26", min: 540, hora: "09h", rede: "Instagram" });
    expect(d.proximos?.[1]).toMatchObject({ min: 1110, hora: "18h30", rede: "TikTok" });
    expect(d.proximos?.[2]).toMatchObject({ dia: "2026-11-27", min: null, rede: null });
    expect(d.semana[3].qtd).toBe(3);
    expect(d.semana[4].qtd).toBe(1);
    expect(d.horasBoas).toEqual([720, 1140, 1260]);
    expect(minutosDoDia("07:05")).toBe(425);
    expect(minutosDoDia(null)).toBeNull();
  });
  it("dia livre e meta padrão 3", () => {
    const d = montarDadosWidget([], null, agora);
    expect(d.hoje).toBeNull();
    expect(d.meta).toEqual({ feitos: 0, total: 3 });
  });
});
