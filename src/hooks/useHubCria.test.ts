import { describe, expect, it } from "vitest";
import { limparHandle, mensagemDoErroDeLeitura } from "./useHubCria";

// Walter, 29/12/2026: o link copiado do Instagram vem com "?igsh=..." e o
// concorrente era salvo com isso no @, o que quebrava a pesquisa.
describe("limparHandle", () => {
  it("aceita @, link, barra no fim e query", () => {
    expect(limparHandle("@fulano")).toBe("fulano");
    expect(limparHandle("  fulano  ")).toBe("fulano");
    expect(limparHandle("https://www.instagram.com/fulano/")).toBe("fulano");
    expect(limparHandle("https://www.instagram.com/fulano?igsh=abc123")).toBe("fulano");
    expect(limparHandle("instagram.com/fulano/?hl=pt-br#topo")).toBe("fulano");
  });
  it("vazio continua vazio", () => {
    expect(limparHandle("")).toBe("");
    expect(limparHandle(" @ ")).toBe("");
  });
});

describe("mensagemDoErroDeLeitura", () => {
  it("nunca devolve o código cru", () => {
    for (const c of ["empty", "sem_fala", "sem_reels", "transcricao_nao_iniciou", "apify_FAILED", "", null, undefined]) {
      expect(mensagemDoErroDeLeitura(c)).toMatch(/\s/);
    }
    expect(mensagemDoErroDeLeitura("empty")).toContain("voltou vazia");
  });
  it("frase pronta passa direto", () => {
    expect(mensagemDoErroDeLeitura("Não achei anúncios ativos.")).toBe("Não achei anúncios ativos.");
  });
});
