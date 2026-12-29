/* Walter, 29/12/2026: a foto escolhida no cadastro inicial volta depois de
   recarregar a página. */
import { describe, it, expect, beforeEach } from "vitest";
import { guardarFotoDoRascunho, lerFotoDoRascunho, limparFotoDoRascunho } from "./rascunho";

const espera = () => new Promise((r) => setTimeout(r, 50));

describe("foto do rascunho", () => {
  beforeEach(() => localStorage.clear());

  it("guarda, devolve igual e apaga", async () => {
    const bytes = new Uint8Array([255, 216, 255, 1, 2, 3, 250]);
    guardarFotoDoRascunho("cria.onb.u1", new Blob([bytes], { type: "image/jpeg" }));
    await espera();
    const volta = lerFotoDoRascunho("cria.onb.u1");
    expect(volta?.type).toBe("image/jpeg");
    expect(volta?.size).toBe(bytes.length);
    limparFotoDoRascunho("cria.onb.u1");
    expect(lerFotoDoRascunho("cria.onb.u1")).toBeNull();
  });

  it("sem foto guardada, ou com lixo na chave, devolve nada", () => {
    expect(lerFotoDoRascunho("cria.onb.u2")).toBeNull();
    localStorage.setItem("cria.onb.u2.foto", "nao e imagem");
    expect(lerFotoDoRascunho("cria.onb.u2")).toBeNull();
  });
});
