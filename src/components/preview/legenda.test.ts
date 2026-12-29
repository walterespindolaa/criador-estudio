import { describe, expect, it } from "vitest";
import { corteDaLegenda, pedacosDaLegenda } from "./legenda";

describe("corteDaLegenda", () => {
  it("legenda curta cabe inteira", () => {
    expect(corteDaLegenda("Oi, tudo bem?", "ig-feed")).toBeNull();
  });

  it("corta perto de 125 caracteres no feed, sem partir palavra", () => {
    const t = "palavra ".repeat(40).trim();
    const c = corteDaLegenda(t, "ig-feed")!;
    expect(c).toBeLessThanOrEqual(125);
    expect(c).toBeGreaterThan(100);
    expect(t[c]).toBe(" ");
  });

  it("corta na quebra que abriria a terceira linha", () => {
    const t = "linha um\nlinha dois\nlinha três";
    expect(corteDaLegenda(t, "ig-feed")).toBe("linha um\nlinha dois".length);
  });

  it("texto sem espaço corta no limite", () => {
    expect(corteDaLegenda("a".repeat(300), "ig-reels")).toBe(80);
  });

  it("espaço e quebra no fim não criam um 'mais' à toa", () => {
    expect(corteDaLegenda("um\ndois\n\n", "ig-feed")).toBeNull();
  });
});

describe("pedacosDaLegenda", () => {
  it("separa hashtag e menção do resto", () => {
    expect(pedacosDaLegenda("Vem ver #criação com @cria.app hoje")).toEqual([
      { texto: "Vem ver ", destaque: false },
      { texto: "#criação", destaque: true },
      { texto: " com ", destaque: false },
      { texto: "@cria.app", destaque: true },
      { texto: " hoje", destaque: false },
    ]);
  });
});
