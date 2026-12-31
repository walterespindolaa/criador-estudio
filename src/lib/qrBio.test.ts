import { describe, expect, it } from "vitest";
import { LADO_MINIMO_QR, MARGEM_QR, enderecoDoQr, enderecoEscrito, matrizDoQr, nomeDoArquivoQr, pixelsPorModulo } from "./qrBio";

describe("endereço do QR da bio", () => {
  it("monta o domínio curto com https e sem barra no fim", () => {
    expect(enderecoDoQr("gabi")).toBe("https://criaclub.bio/gabi");
    expect(enderecoDoQr("  Gabi-Doces/ ")).toBe("https://criaclub.bio/gabi-doces");
    expect(enderecoDoQr("/loja.da.ana")).toBe("https://criaclub.bio/loja.da.ana");
  });

  it("sem endereço salvo não inventa QR", () => {
    expect(enderecoDoQr("")).toBeNull();
    expect(enderecoDoQr("   ")).toBeNull();
    expect(enderecoDoQr(null)).toBeNull();
    expect(enderecoDoQr(undefined)).toBeNull();
  });

  it("escreve o endereço do jeito que a pessoa lê", () => {
    expect(enderecoEscrito("Gabi")).toBe("criaclub.bio/gabi");
    expect(enderecoEscrito(null)).toBe("");
  });
});

describe("nome do arquivo do QR", () => {
  it("usa só letra, número e hífen", () => {
    expect(nomeDoArquivoQr("gabi")).toBe("qr-code-gabi.png");
    expect(nomeDoArquivoQr("Loja.da_Ana")).toBe("qr-code-loja-da-ana.png");
    expect(nomeDoArquivoQr("café-são-joão")).toBe("qr-code-cafe-sao-joao.png");
  });

  it("tem nome mesmo sem endereço", () => {
    expect(nomeDoArquivoQr("")).toBe("qr-code-minha-pagina.png");
    expect(nomeDoArquivoQr(null)).toBe("qr-code-minha-pagina.png");
  });
});

describe("tamanho do PNG", () => {
  it("passa de 1024px com módulo de pixel inteiro", () => {
    for (const n of [21, 25, 29, 33, 37, 41, 57, 177]) {
      const px = pixelsPorModulo(n);
      expect(Number.isInteger(px)).toBe(true);
      expect((n + MARGEM_QR * 2) * px).toBeGreaterThanOrEqual(LADO_MINIMO_QR);
    }
  });
});

describe("matriz do QR", () => {
  it("é quadrada e tem os três olhos nos cantos", async () => {
    const m = await matrizDoQr("https://criaclub.bio/gabi");
    const n = m.length;
    expect(n).toBeGreaterThanOrEqual(21);
    expect((n - 21) % 4).toBe(0);
    for (const linha of m) expect(linha).toHaveLength(n);
    // Olho: quadrado 7x7 com borda preta, anel branco e miolo 3x3 preto.
    const olho = (l0: number, c0: number) => {
      for (let i = 0; i < 7; i++) {
        expect(m[l0][c0 + i]).toBe(true);
        expect(m[l0 + 6][c0 + i]).toBe(true);
        expect(m[l0 + i][c0]).toBe(true);
        expect(m[l0 + i][c0 + 6]).toBe(true);
      }
      expect(m[l0 + 1][c0 + 1]).toBe(false);
      expect(m[l0 + 3][c0 + 3]).toBe(true);
    };
    olho(0, 0);
    olho(0, n - 7);
    olho(n - 7, 0);
  });

  it("endereços diferentes dão desenhos diferentes", async () => {
    const a = await matrizDoQr("https://criaclub.bio/gabi");
    const b = await matrizDoQr("https://criaclub.bio/ana");
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });
});
