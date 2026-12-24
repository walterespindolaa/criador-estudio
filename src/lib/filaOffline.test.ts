import { beforeEach, describe, expect, it } from "vitest";
import { ehErroDeRede, guardarIdeia, ideiasNaFila } from "./filaOffline";

describe("fila de ideias sem internet", () => {
  beforeEach(() => localStorage.clear());
  it("guarda no aparelho", () => {
    guardarIdeia({ conta: "u1", titulo: "Ideia no metrô", notas: null, pilarId: null, pastaId: null });
    guardarIdeia({ conta: "u1", titulo: "Outra", notas: null, pilarId: null, pastaId: null });
    expect(ideiasNaFila()).toBe(2);
  });
  it("reconhece erro de rede e não confunde com erro do banco", () => {
    expect(ehErroDeRede(new TypeError("Failed to fetch"))).toBe(true);
    expect(ehErroDeRede(new TypeError("Load failed"))).toBe(true);
    expect(ehErroDeRede({ message: "duplicate key value violates unique constraint" })).toBe(false);
  });
});
