import { describe, expect, it } from "vitest";
import {
  bateNaBusca, diasAteSumir, naAba, naOrigem, nomeParaSalvar, ordenarArquivos,
  tamanhoLegivel, tipoDoArquivo, usoDoEspaco, type FichaBase,
} from "./arquivos";

const f = (p: Partial<FichaBase>): FichaBase => ({
  chave: Math.random().toString(36).slice(2), nome: "foto.jpg", tipo: "imagem", origem: "upload", categoria: "geral",
  tags: [], dias: null, postId: null, postTitulo: null, tamanho: 1000, criado: "2026-12-01T10:00:00Z", ...p,
});

describe("tamanhoLegivel", () => {
  it("usa a unidade certa e vírgula", () => {
    expect(tamanhoLegivel(0)).toBe("");
    expect(tamanhoLegivel(null)).toBe("");
    expect(tamanhoLegivel(900)).toBe("900 B");
    expect(tamanhoLegivel(832_000)).toBe("813 KB");
    expect(tamanhoLegivel(2.4 * 1024 ** 2)).toBe("2,4 MB");
    expect(tamanhoLegivel(3 * 1024 ** 3)).toBe("3 GB");
    expect(tamanhoLegivel(1.25 * 1024 ** 3)).toBe("1,25 GB");
  });
});

describe("tipoDoArquivo", () => {
  it("olha o tipo e, sem tipo, a extensão", () => {
    expect(tipoDoArquivo("image/png", "x")).toBe("imagem");
    expect(tipoDoArquivo(null, "Roteiro Final.PDF")).toBe("pdf");
    expect(tipoDoArquivo("", "reel.MOV")).toBe("video");
    expect(tipoDoArquivo("application/zip", "pacote.zip")).toBe("outro");
  });
});

describe("busca, abas e origem", () => {
  const post = f({ nome: "IMG_2231.jpg", origem: "posts", categoria: null, postTitulo: "Lançamento de verão" });
  const marca = f({ nome: "logo.png", categoria: "marca", tags: ["Identidade", "paleta"] });
  it("acha por nome, etiqueta, categoria e post, sem ligar pra acento", () => {
    expect(bateNaBusca(post, "lancamento")).toBe(true);
    expect(bateNaBusca(marca, "PALETA")).toBe(true);
    expect(bateNaBusca(marca, "marca logo")).toBe(true);
    expect(bateNaBusca(marca, "logo verao")).toBe(false);
    expect(bateNaBusca(marca, "   ")).toBe(true);
  });
  it("filtra por aba", () => {
    expect(naAba(f({ dias: 3 }), "vencendo")).toBe(true);
    expect(naAba(f({ dias: 20 }), "vencendo")).toBe(false);
    expect(naAba(f({ dias: null }), "vencendo")).toBe(false);
    expect(naAba(f({ tipo: "pdf" }), "pdf")).toBe(true);
  });
  it("filtra por origem e categoria", () => {
    expect(naOrigem(post, "posts")).toBe(true);
    expect(naOrigem(post, "uploads")).toBe(false);
    expect(naOrigem(marca, "marca")).toBe(true);
    expect(naOrigem(post, "marca")).toBe(false);
  });
});

describe("ordenarArquivos", () => {
  const itens = [
    f({ chave: "a", nome: "foto 10.jpg", tamanho: 5, criado: "2026-12-03" }),
    f({ chave: "b", nome: "Foto 2.jpg", tamanho: 50, criado: "2026-12-01" }),
    f({ chave: "c", nome: "água.png", tamanho: null, criado: "2026-12-05" }),
  ];
  it("recentes, nome (2 antes de 10) e tamanho (sem tamanho no fim)", () => {
    expect(ordenarArquivos(itens, "recentes").map((x) => x.chave)).toEqual(["c", "a", "b"]);
    expect(ordenarArquivos(itens, "nome").map((x) => x.chave)).toEqual(["c", "b", "a"]);
    expect(ordenarArquivos(itens, "tamanho").map((x) => x.chave)).toEqual(["b", "a", "c"]);
  });
});

describe("espaço, validade e nome", () => {
  it("mede o uso da cota", () => {
    expect(usoDoEspaco(50, 100)).toEqual({ pct: 50, tom: "ok", livre: 50 });
    expect(usoDoEspaco(70, 100).tom).toBe("atencao");
    expect(usoDoEspaco(150, 100)).toEqual({ pct: 100, tom: "cheio", livre: 0 });
  });
  it("conta os dias até sumir", () => {
    const agora = new Date("2026-12-29T12:00:00Z").getTime();
    expect(diasAteSumir(null, agora)).toBeNull();
    expect(diasAteSumir("2027-01-01T12:00:00Z", agora)).toBe(3);
    expect(diasAteSumir("2026-12-28T12:00:00Z", agora)).toBe(-1);
  });
  it("limpa o nome pra salvar no aparelho", () => {
    expect(nomeParaSalvar("capa/reels: v2?.png", "imagem")).toBe("capa reels v2 .png");
    expect(nomeParaSalvar("", "pdf")).toBe("arquivo.pdf");
  });
});
