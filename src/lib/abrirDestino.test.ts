import { describe, expect, it, vi } from "vitest";
import { abrirDestino, destinoInterno } from "./abrirDestino";

describe("destinoInterno", () => {
  it("caminho do Cria continua caminho", () => {
    expect(destinoInterno("/app/criando")).toBe("/app/criando");
  });
  it("endereço do próprio Cria vira caminho", () => {
    expect(destinoInterno("https://app.criasocialclub.com.br/socialmidia/aprovacoes?x=1")).toBe("/socialmidia/aprovacoes?x=1");
  });
  it("endereço de fora não é interno", () => {
    expect(destinoInterno("https://www.instagram.com/p/abc/")).toBeNull();
    expect(destinoInterno("//evil.com/x")).toBeNull();
  });
});

describe("abrirDestino", () => {
  it("link de fora abre em aba nova, sem passar pelo roteador", () => {
    const nav = vi.fn();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    abrirDestino(nav, "https://www.instagram.com/p/abc/");
    expect(nav).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith("https://www.instagram.com/p/abc/", "_blank", "noopener,noreferrer");
    open.mockRestore();
  });
  it("caminho do Cria navega", () => {
    const nav = vi.fn();
    abrirDestino(nav, "/app/insights");
    expect(nav).toHaveBeenCalledWith("/app/insights");
  });
});
