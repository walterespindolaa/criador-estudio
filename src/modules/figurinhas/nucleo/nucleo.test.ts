import { describe, expect, it } from "vitest";
import { quebrarLinhas } from "./desenho";
import { distribuirRotulos } from "./marcacao";
import { MODELOS, acharModelo } from "./modelos";
import { acharPaleta, paletaDaCor } from "./paletas";
import { leitor } from "./render";

describe("distribuirRotulos", () => {
  it("mantém a ordem e o vão mínimo", () => {
    const ys = distribuirRotulos([100, 105, 300], { min: 0, max: 1000, vao: 50 });
    expect(ys).toEqual([100, 150, 300]);
  });
  it("devolve na ordem de entrada, mesmo fora de ordem", () => {
    const ys = distribuirRotulos([300, 100], { min: 0, max: 1000, vao: 50 });
    expect(ys).toEqual([300, 100]);
  });
  it("empurra pra cima quando estoura embaixo", () => {
    const ys = distribuirRotulos([950, 960, 970], { min: 0, max: 1000, vao: 50 });
    expect(ys).toEqual([900, 950, 1000]);
  });
});

describe("quebrarLinhas", () => {
  it("não corta palavra", () => {
    expect(quebrarLinhas("CONTORNO MANDIBULAR", 11)).toEqual(["CONTORNO", "MANDIBULAR"]);
    expect(quebrarLinhas("day in my life", 6)).toEqual(["day in", "my", "life"]);
  });
});

describe("leitor dos campos", () => {
  const m = acharModelo("mar-ed-curva-baixo")!;
  it("usa o padrão quando não digitou", () => {
    expect(leitor(m, {})("a")).toBe("BIGODE");
  });
  it("corta no máximo e põe em caixa alta", () => {
    expect(leitor(m, { a: "olheira profunda demais da conta" })("a")).toBe("OLHEIRA PROFUNDA DEM");
  });
  it("campo opcional pode ficar vazio; obrigatório volta ao padrão", () => {
    expect(leitor(m, { b: "" })("b")).toBe("");
    expect(leitor(m, { a: "   " })("a")).toBe("BIGODE");
  });
});

describe("catálogo", () => {
  it("ids únicos e todo campo com padrão dentro do máximo", () => {
    expect(new Set(MODELOS.map((m) => m.id)).size).toBe(MODELOS.length);
    for (const m of MODELOS) for (const c of m.campos) expect(c.padrao.length).toBeLessThanOrEqual(c.max);
  });
});

describe("paletas", () => {
  it("cor da marca clara usa texto escuro no fundo", () => {
    expect(paletaDaCor("#F3E3BC").textoFundo).toBe("#1E1B1A");
    expect(paletaDaCor("#7A1428").textoFundo).toBe("#FFFFFF");
  });
  it("cor inválida cai no laranja do Cria", () => {
    expect(acharPaleta("marca", "azul").destaque).toBe("#EA4918");
  });
});
