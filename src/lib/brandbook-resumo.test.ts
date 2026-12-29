import { describe, expect, it } from "vitest";
import { corDoItem, emEtiquetas, porcentagem, promessaDaMarca } from "./brandbook-resumo";

describe("corDoItem", () => {
  it("acha o hex no valor, no nome e no texto misturado", () => {
    expect(corDoItem({ name: "Laranja", value: "#c4622d" })).toBe("#C4622D");
    expect(corDoItem({ name: "#fff", value: null })).toBe("#FFF");
    expect(corDoItem({ name: "Laranja #C4622D", value: null })).toBe("#C4622D");
    expect(corDoItem({ name: "c4622d" })).toBe("#C4622D");
  });
  it("sem hex devolve null", () => {
    expect(corDoItem({ name: "Tons terrosos", value: null })).toBeNull();
    expect(corDoItem({ name: "#12", value: "" })).toBeNull();
  });
});

describe("emEtiquetas", () => {
  it("quebra, tira repetida e respeita o máximo", () => {
    expect(emEtiquetas("Leve, direto; leve\nAcolhedor.", 2)).toEqual(["Leve", "direto"]);
  });
  it("frase longa não vira etiqueta", () => {
    expect(emEtiquetas("Uma conversa longa com uma amiga que entende do assunto")).toEqual([]);
  });
});

describe("promessaDaMarca", () => {
  it("usa a ideia central e corta na primeira frase", () => {
    expect(promessaDaMarca({ "linha-editorial": { "ideia-central": "Ajudo mulheres a se vestirem sem culpa. E mais coisas depois." } }))
      .toBe("Ajudo mulheres a se vestirem sem culpa.");
  });
  it("cai pro diferencial quando não há linha editorial", () => {
    expect(promessaDaMarca({ "linha-editorial": { "ideia-central": " " }, "moodboard-contexto": { diferencial: "Real e acessível" } }))
      .toBe("Real e acessível");
  });
  it("vazio quando nada foi respondido", () => {
    expect(promessaDaMarca({})).toBe("");
  });
});

describe("porcentagem", () => {
  it("arredonda e não quebra com total zero", () => {
    expect(porcentagem(22, 35)).toBe(63);
    expect(porcentagem(0, 0)).toBe(0);
    expect(porcentagem(40, 35)).toBe(100);
  });
});
