import { describe, expect, it } from "vitest";
import { contarLegenda, decidirSaida, legendaPraGravar, LIMITE_LEGENDA_IG, oQueFaltaGravar, tituloPraGravar } from "./edicaoAgenda";

/* Walter, 31/12/2026: o popup da agenda passou a editar. Estas regras decidem
   o que grava antes de fechar ou de publicar, pra nada digitado se perder. */
describe("oQueFaltaGravar", () => {
  const salvo = { title: "Reels de janeiro", caption: "Legenda antiga" };

  it("nada mudou: não grava", () => {
    expect(oQueFaltaGravar(salvo, { title: "Reels de janeiro", caption: "Legenda antiga" })).toBeNull();
  });

  it("espaço sobrando no fim não conta como mudança", () => {
    expect(oQueFaltaGravar(salvo, { title: " Reels de janeiro ", caption: "Legenda antiga\n" })).toBeNull();
  });

  it("legenda nova: grava só a legenda (é o que o publicar vai usar)", () => {
    expect(oQueFaltaGravar(salvo, { title: "Reels de janeiro", caption: "Legenda nova" })).toEqual({ caption: "Legenda nova" });
  });

  it("título e legenda mudaram: grava os dois de uma vez", () => {
    expect(oQueFaltaGravar(salvo, { title: "Outro", caption: "Nova" })).toEqual({ title: "Outro", caption: "Nova" });
  });

  it("legenda apagada grava nulo; título apagado vira Post", () => {
    expect(oQueFaltaGravar(salvo, { title: "", caption: "   " })).toEqual({ title: "Post", caption: null });
  });

  it("post que nasceu sem legenda e continua sem: não grava", () => {
    expect(oQueFaltaGravar({ title: "Post", caption: null }, { title: "Post", caption: "" })).toBeNull();
  });
});

describe("normalização", () => {
  it("título e legenda seguem a regra do popup antigo", () => {
    expect(tituloPraGravar("  ")).toBe("Post");
    expect(tituloPraGravar(" Oi ")).toBe("Oi");
    expect(legendaPraGravar("")).toBeNull();
    expect(legendaPraGravar(" a ")).toBe("a");
  });
});

describe("contarLegenda", () => {
  it("dentro do limite do Instagram", () => {
    expect(contarLegenda("abc")).toEqual({ n: 3, limite: LIMITE_LEGENDA_IG, passou: false, sobra: LIMITE_LEGENDA_IG - 3 });
  });
  it("no limite exato ainda não passou; um a mais passa", () => {
    expect(contarLegenda("a".repeat(2200)).passou).toBe(false);
    expect(contarLegenda("a".repeat(2201)).passou).toBe(true);
  });
  it("sem legenda conta zero", () => {
    expect(contarLegenda(null).n).toBe(0);
  });
});

describe("decidirSaida", () => {
  it("gravou: sai", () => {
    expect(decidirSaida({ gravou: true, jaAvisou: false })).toBe("sair");
  });
  it("não gravou na primeira vez: fica aberto e avisa, o texto continua no campo", () => {
    expect(decidirSaida({ gravou: false, jaAvisou: false })).toBe("ficar_e_avisar");
  });
  it("não gravou de novo, já avisada: deixa sair pra ela não ficar presa", () => {
    expect(decidirSaida({ gravou: false, jaAvisou: true })).toBe("sair");
  });
});
