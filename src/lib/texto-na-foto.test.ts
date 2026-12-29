import { describe, expect, it } from "vitest";
import {
  alternarDestaque, alturaDe, ancoraDe, avaliarFrase, escurecerPraLer, FORMATOS, itensDaLista, LARGURA, luzSobTexto, margemSegura,
  ordemAutomatica, pareceLista, posPreset, quebrarLinhas, separarDestaque, separarPalavras, tamanhoReduzido,
} from "./texto-na-foto";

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

/* Walter, 29/12/2026 (Cria Manchete): formato, margem segura, posição, contraste e foto reduzida. */
describe("formatos", () => {
  it("cada formato sai no tamanho que o Instagram pede", () => {
    expect(LARGURA).toBe(1080);
    expect(alturaDe("4:5")).toBe(1350);
    expect(alturaDe("1:1")).toBe(1080);
    expect(alturaDe("9:16")).toBe(1920);
    expect(FORMATOS.map((f) => f.id)).toEqual(["4:5", "1:1", "9:16"]);
  });
  it("o 9:16 reserva o topo e a base que o Instagram cobre", () => {
    expect(margemSegura("9:16").topo).toBeGreaterThan(margemSegura("4:5").topo);
    expect(margemSegura("9:16").base).toBeGreaterThanOrEqual(0.2);
    expect(margemSegura("1:1")).toEqual(margemSegura("4:5"));
  });
});

describe("posPreset e ancoraDe", () => {
  const caixa = { topo: 135, base: 435 }; // bloco de 300px no topo do 4:5
  it("Base encosta o fim do texto na margem de baixo", () => {
    const pos = posPreset(caixa, "4:5", "base", { x: 0, y: 0 });
    const H = 1350, fim = caixa.base + pos.y * H;
    expect(fim).toBeCloseTo(H * (1 - margemSegura("4:5").base), 5);
    expect(ancoraDe({ topo: caixa.topo + pos.y * H, base: fim }, "4:5")).toBe("base");
  });
  it("Meio centraliza o bloco e parte do deslocamento que já existia", () => {
    const pos = posPreset({ topo: 335, base: 635 }, "4:5", "meio", { x: 0.1, y: 0.148 });
    expect(pos.x).toBe(0.1);
    expect(pos.y).toBeCloseTo(0.148 + (675 - 485) / 1350, 5);
  });
  it("Topo no 9:16 respeita a área do nome da conta", () => {
    const pos = posPreset({ topo: 900, base: 1100 }, "9:16", "topo", { x: 0, y: 0 });
    expect(900 + pos.y * 1920).toBeCloseTo(1920 * 0.14, 5);
  });
  it("posição arrastada não acende nenhuma âncora", () => {
    expect(ancoraDe({ topo: 300, base: 500 }, "4:5")).toBeNull();
  });
});

describe("escurecerPraLer", () => {
  it("foto escura não precisa escurecer", () => {
    expect(escurecerPraLer(0.1)).toBe(0);
  });
  it("foto clara com letra branca escurece o bastante pra dar 3:1", () => {
    const a = escurecerPraLer(0.7);
    expect(a).toBeGreaterThan(0);
    expect((1 + 0.05) / (0.7 * (1 - a) ** 2.2 + 0.05)).toBeGreaterThanOrEqual(3);
  });
  it("nunca passa de 50% e letra escura não escurece", () => {
    expect(escurecerPraLer(1)).toBeLessThanOrEqual(0.5);
    expect(escurecerPraLer(1)).toBeGreaterThan(escurecerPraLer(0.5));
    expect(escurecerPraLer(0.9, 0.02)).toBe(0);
  });
});

describe("luzSobTexto", () => {
  const faixas = [0.9, 0.9, 0.9, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.1, 0.1, 0.1];
  it("olha só as faixas que o texto cobre", () => {
    expect(luzSobTexto(faixas, { topo: 0, base: 300 }, "4:5")).toBeCloseTo(0.9, 5);
    expect(luzSobTexto(faixas, { topo: 1100, base: 1349 }, "4:5")).toBeCloseTo(0.1, 5);
  });
  it("sem medida assume foto média; sem caixa usa a foto inteira", () => {
    expect(luzSobTexto([], null, "4:5")).toBe(0.5);
    expect(luzSobTexto([0.2, 0.4], null, "4:5")).toBeCloseTo(0.3, 5);
  });
});

describe("tamanhoReduzido", () => {
  it("foto de câmera cai pra 2160 no lado maior, mantendo a proporção", () => {
    expect(tamanhoReduzido(4032, 3024)).toEqual({ w: 2160, h: 1620 });
    expect(tamanhoReduzido(3024, 4032)).toEqual({ w: 1620, h: 2160 });
  });
  it("foto pequena fica como veio", () => {
    expect(tamanhoReduzido(1080, 1350)).toEqual({ w: 1080, h: 1350 });
  });
});

describe("avaliarFrase", () => {
  it("classifica pelo número de palavras e pelo limite do estilo", () => {
    expect(avaliarFrase("  ", 10).nivel).toBe("vazia");
    expect(avaliarFrase("o *difícil* é decidir", 10)).toEqual({ palavras: 4, nivel: "boa" });
    expect(avaliarFrase(Array(12).fill("a").join(" "), 40).nivel).toBe("longa");
    expect(avaliarFrase(Array(12).fill("a").join(" "), 10).nivel).toBe("demais");
  });
});

describe("destaque por toque", () => {
  it("marca a palavra tocada e deixa a pontuação de fora", () => {
    expect(alternarDestaque("o difícil, é decidir", 1)).toBe("o *difícil*, é decidir");
  });
  it("tocar em outra troca o destaque; tocar na mesma tira", () => {
    expect(alternarDestaque("o *difícil* é decidir", 3)).toBe("o difícil é *decidir*");
    expect(alternarDestaque("o *difícil* é decidir", 1)).toBe("o difícil é decidir");
  });
  it("separarPalavras diz qual está marcada, inclusive em trecho de duas palavras", () => {
    expect(separarPalavras("o *difícil* é").map((w) => w.destaque)).toEqual([false, true, false]);
    expect(separarPalavras("isso *muda tudo* hoje").map((w) => w.destaque)).toEqual([false, true, true, false]);
  });
  it("mantém a quebra de linha da pessoa", () => {
    expect(alternarDestaque("linha um\nlinha dois", 3)).toBe("linha um\nlinha *dois*");
  });
});
