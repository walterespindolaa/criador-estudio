import { describe, expect, it } from "vitest";
import { montarAvisos } from "./avisosNativos";

const agora = new Date(2026, 10, 26, 8, 0); // 26/11/2026, 8h

describe("montarAvisos", () => {
  it("post de hoje: aviso das 9h com Abrir roteiro e o da hora boa", () => {
    const a = montarAvisos([{ id: "p1", title: "3 erros", platform: "instagram", scheduled_date: "2026-11-26", status: "produzindo" }], agora);
    expect(a).toHaveLength(2);
    expect(a[0].title).toBe("Seu post de hoje");
    expect(a[0].actionTypeId).toBe("POST_DE_HOJE");
    expect(a[0].schedule.at.getHours()).toBe(9);
    expect(a[0].extra.rota).toBe("/app/criando?post=p1");
    expect(a[1].title).toBe("Hora boa pra postar");
    expect(a[1].schedule.at.getHours()).toBe(12);
  });
  it("publicado e fora da semana não avisam", () => {
    const a = montarAvisos([
      { id: "p1", title: "x", platform: "instagram", scheduled_date: "2026-11-26", status: "publicado" },
      { id: "p2", title: "y", platform: "instagram", scheduled_date: "2026-12-20", status: "pronto" },
    ], agora);
    expect(a).toHaveLength(0);
  });
  it("horário que já passou pula pro próximo bom do dia", () => {
    const tarde = new Date(2026, 10, 26, 13, 0);
    const a = montarAvisos([{ id: "p1", title: "x", platform: "instagram", scheduled_date: "2026-11-26", status: "pronto" }], tarde);
    expect(a.map((x) => x.schedule.at.getHours())).toEqual([19]);
  });
});
