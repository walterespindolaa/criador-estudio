import { describe, expect, it } from "vitest";
import { itensDaLista, ordemAutomatica, pareceLista, quebrarLinhas, separarDestaque } from "./texto-na-foto";

describe("ordemAutomatica", () => {
  it("sem ranking usa a ordem do levantamento, legenda primeiro", () => {
    expect(ordemAutomatica("o difícil não é gravar, é decidir o que gravar", true)[0]).toBe("legenda");
  });
  it("POV vai pra caixa branca", () => {
    expect(ordemAutomatica("POV: você abriu o Cria", true)[0]).toBe("caixa");
  });
  it("lista numerada vai pra lista", () => {
    expect(ordemAutomatica("1. Ficar rico\n2. Ter uma casa\n3. Ser feliz", true)[0]).toBe("lista");
  });
  it("sem foto começa no print de post", () => {
    expect(ordemAutomatica("uma frase qualquer", false)[0]).toBe("post");
  });
  it("respeita o ranking do robô e ignora id desconhecido", () => {
    expect(ordemAutomatica("frase curta aqui", true, ["outro", "manchete"])[0]).toBe("manchete");
  });
  it("frase longa não cai em manchete nem faixa", () => {
    const longa = Array.from({ length: 20 }, (_, i) => `p${i}`).join(" ");
    const ordem = ordemAutomatica(longa, true, ["manchete", "faixa"]);
    expect(ordem).not.toContain("manchete");
    expect(ordem).not.toContain("faixa");
  });
});

describe("separarDestaque", () => {
  it("marca a palavra entre asteriscos", () => {
    expect(separarDestaque("o *difícil* é decidir")).toEqual([
      { texto: "o ", destaque: false }, { texto: "difícil", destaque: true }, { texto: " é decidir", destaque: false },
    ]);
  });
  it("sem asterisco e com auto, destaca a palavra mais longa", () => {
    const p = separarDestaque("eu odeio planejamento", true);
    expect(p.find((x) => x.destaque)?.texto).toBe("planejamento");
  });
});

describe("lista", () => {
  it("tira a numeração do começo", () => {
    expect(itensDaLista("1. a\n2) b\n- c")).toEqual(["a", "b", "c"]);
  });
  it("duas linhas soltas não são lista", () => {
    expect(pareceLista("linha um\nlinha dois")).toBe(false);
  });
});

describe("quebrarLinhas", () => {
  const medir = (s: string) => s.length * 10;
  it("quebra quando passa da largura e respeita a quebra digitada", () => {
    const l = quebrarLinhas([{ texto: "aaa bbb ccc\nddd", destaque: false }], 75, medir);
    expect(l.map((x) => x.map((p) => p.texto).join(" "))).toEqual(["aaa bbb", "ccc", "ddd"]);
  });
});

describe("famílias", () => {
  it("filtra o automático pela família", async () => {
    const { LAYOUTS } = await import("./texto-na-foto");
    const ordem = ordemAutomatica("constância não é sorte", true, [], "minimalista");
    expect(ordem.length).toBeGreaterThan(0);
    expect(ordem.every((id) => LAYOUTS.find((l) => l.id === id)?.familia === "minimalista")).toBe(true);
  });
  it("sem foto não sugere layout que depende de foto", () => {
    expect(ordemAutomatica("frase curta", false)).not.toContain("polaroid");
  });
});

describe("pontuação colada no destaque", () => {
  it("não põe espaço entre a palavra destacada e o ponto", () => {
    const l = quebrarLinhas(separarDestaque("não é *sorte*. É isso"), 9999, (s) => s.length);
    expect(l[0].find((p) => p.texto === ".")?.colado ?? l[0].find((p) => p.texto.startsWith("."))?.colado).toBe(true);
  });
});

describe("posição do texto", () => {
  it("não deixa o texto sair da imagem", async () => {
    const { limitarPos } = await import("./texto-na-foto");
    expect(limitarPos({ x: 2, y: -3 })).toEqual({ x: 0.45, y: -0.8 });
    expect(limitarPos({ x: 0.1, y: 0.2 })).toEqual({ x: 0.1, y: 0.2 });
  });
});
