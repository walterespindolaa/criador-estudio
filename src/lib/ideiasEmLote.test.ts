import { describe, it, expect } from "vitest";
import { separarIdeias } from "./ideiasEmLote";

describe("separarIdeias", () => {
  it("uma ideia por linha, sem marcador nem linha vazia", () => {
    expect(separarIdeias("1. Bastidores\n\n- Antes e depois\n• Dica rápida\n2) Depoimento\n[ ] Rotina")).toEqual([
      "Bastidores", "Antes e depois", "Dica rápida", "Depoimento", "Rotina",
    ]);
  });
  it("tira repetida e espaço sobrando", () => {
    expect(separarIdeias("  Reels  de   dica \nreels de dica\r\nOutra")).toEqual(["Reels de dica", "Outra"]);
  });
  it("texto de uma linha só dá uma ideia", () => {
    expect(separarIdeias("Só uma")).toEqual(["Só uma"]);
  });
  it("não come número que é parte da ideia", () => {
    expect(separarIdeias("10 erros de skincare\n3 dicas")).toEqual(["10 erros de skincare", "3 dicas"]);
  });
});
