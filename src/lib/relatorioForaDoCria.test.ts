import { describe, expect, it } from "vitest";
import { midiasForaDoCria } from "./relatorioForaDoCria";

const m = (media_type: string, posted_at: string, post_id: string | null = null) => ({ media_type, posted_at, post_id });

describe("midiasForaDoCria", () => {
  it("devolve só o que não está ligado a peça do Cria", () => {
    const r = midiasForaDoCria([m("REELS", "2026-09-09T15:00:00Z", "a"), m("IMAGE", "2026-09-10T15:00:00Z")], [{ id: "a", dia: "2026-09-09", formato: "reels" }]);
    expect(r.map((x) => x.formato)).toEqual(["foto"]);
  });
  it("peça sem ligação absorve um post só, do mesmo formato e do mesmo dia", () => {
    const midias = [m("REELS", "2026-09-09T15:00:00Z"), m("REELS", "2026-09-09T22:00:00Z"), m("CAROUSEL_ALBUM", "2026-09-09T15:00:00Z")];
    expect(midiasForaDoCria(midias, [{ id: "a", dia: "2026-09-09", formato: "reels" }])).toHaveLength(2);
    expect(midiasForaDoCria(midias, [{ id: "a", dia: "2026-09-10", formato: "reels" }])).toHaveLength(3);
  });
  it("usa o dia de Brasília, não o de Londres", () => {
    expect(midiasForaDoCria([m("IMAGE", "2026-12-01T00:10:00Z")], [])[0].dia).toBe("2026-11-30");
  });
});
