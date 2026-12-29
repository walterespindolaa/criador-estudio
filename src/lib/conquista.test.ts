import { describe, expect, it } from "vitest";
import {
  MOMENTOS, TODOS_OS_MOMENTOS, chaveDe, comemoracoesLigadas, ligarComemoracoes,
  periodoDe, registrarConquista, textoDaConquista, type Armazem,
} from "./conquista";

function armazemDeTeste(): Armazem & { dados: Map<string, string> } {
  const dados = new Map<string, string>();
  return {
    dados,
    getItem: (k) => dados.get(k) ?? null,
    setItem: (k, v) => { dados.set(k, v); },
    removeItem: (k) => { dados.delete(k); },
  };
}

// 2026-12-29 é terça; a semana começa na segunda 2026-12-28.
const TERCA = "2026-12-29";
const QUARTA = "2026-12-30";
const SEGUNDA_SEGUINTE = "2027-01-04";

describe("textos", () => {
  it("todo momento tem título e frase, sem travessão e sem exclamação em excesso", () => {
    expect(TODOS_OS_MOMENTOS.length).toBeGreaterThanOrEqual(4);
    for (const m of TODOS_OS_MOMENTOS) {
      const t = textoDaConquista(m, { n: 3 });
      expect(t.titulo.trim().length).toBeGreaterThan(3);
      expect(t.linha.trim().length).toBeGreaterThan(10);
      expect(t.titulo + t.linha).not.toContain("\u2014");
      expect((t.titulo + t.linha).split("!").length - 1).toBeLessThanOrEqual(1);
      // Cabe no cartão de 358px sem virar parágrafo.
      expect(t.titulo.length).toBeLessThanOrEqual(28);
      expect(t.linha.length).toBeLessThanOrEqual(60);
    }
  });

  it("a sequência fala o número de semanas", () => {
    expect(textoDaConquista("sequencia_cresceu", { n: 5 }).titulo).toBe("5 semanas seguidas");
    expect(textoDaConquista("sequencia_cresceu").titulo).toBe("2 semanas seguidas");
  });
});

describe("período", () => {
  it("semana vira a segunda, dia vira o dia, uma vez só vira sempre", () => {
    expect(periodoDe("meta_semana", TERCA)).toBe("2026-12-28");
    expect(periodoDe("post_publicado", "2027-01-03")).toBe("2026-12-28"); // domingo ainda é da mesma semana
    expect(periodoDe("tarefas_do_dia", TERCA)).toBe(TERCA);
    expect(periodoDe("primeiro_post", TERCA)).toBe("sempre");
    expect(periodoDe("brandbook_completo", TERCA)).toBe("sempre");
  });
});

describe("registrarConquista", () => {
  it("sai uma vez por semana e volta na semana seguinte", () => {
    const a = armazemDeTeste();
    const p = { momento: "post_publicado" as const, pessoa: "u1" };
    expect(registrarConquista({ ...p, hoje: TERCA }, a)).toBe(true);
    expect(registrarConquista({ ...p, hoje: TERCA }, a)).toBe(false);
    expect(registrarConquista({ ...p, hoje: QUARTA }, a)).toBe(false);
    expect(registrarConquista({ ...p, hoje: SEGUNDA_SEGUINTE }, a)).toBe(true);
  });

  it("tarefas do dia: uma vez por dia", () => {
    const a = armazemDeTeste();
    const p = { momento: "tarefas_do_dia" as const, pessoa: "u1" };
    expect(registrarConquista({ ...p, hoje: TERCA }, a)).toBe(true);
    expect(registrarConquista({ ...p, hoje: TERCA }, a)).toBe(false);
    expect(registrarConquista({ ...p, hoje: QUARTA }, a)).toBe(true);
  });

  it("primeiro post e marca pronta: uma vez só, por conta", () => {
    const a = armazemDeTeste();
    for (const momento of ["primeiro_post", "brandbook_completo"] as const) {
      expect(registrarConquista({ momento, pessoa: "u1", conta: "c1", hoje: TERCA }, a)).toBe(true);
      expect(registrarConquista({ momento, pessoa: "u1", conta: "c1", hoje: SEGUNDA_SEGUINTE }, a)).toBe(false);
      expect(registrarConquista({ momento, pessoa: "u1", conta: "c2", hoje: TERCA }, a)).toBe(true);
    }
  });

  it("cada pessoa tem a sua memória", () => {
    const a = armazemDeTeste();
    expect(registrarConquista({ momento: "post_publicado", pessoa: "u1", hoje: TERCA }, a)).toBe(true);
    expect(registrarConquista({ momento: "post_publicado", pessoa: "u2", hoje: TERCA }, a)).toBe(true);
  });

  it("meta batida e sequência dividem a memória: um cartão só por semana e por conta", () => {
    const a = armazemDeTeste();
    expect(registrarConquista({ momento: "sequencia_cresceu", pessoa: "u1", conta: "c1", hoje: TERCA }, a)).toBe(true);
    expect(registrarConquista({ momento: "meta_semana", pessoa: "u1", conta: "c1", hoje: QUARTA }, a)).toBe(false);
    expect(registrarConquista({ momento: "meta_semana", pessoa: "u1", conta: "c2", hoje: QUARTA }, a)).toBe(true);
  });

  it("guarda as chaves que já existiam, pra não comemorar em dobro com o que já havia", () => {
    expect(chaveDe("post_publicado", "u1")).toBe("cria_festa_publicado:u1"); // a mesma de lib/confetti
    expect(chaveDe("meta_semana", "u1", "c1")).toBe("cria_meta_batida:c1");
    expect(chaveDe("tarefas_do_dia", "u1")).toBe("cria_conquista:u1:tarefas_do_dia");
    expect(chaveDe("primeiro_post", "u1", "c1")).toBe("cria_conquista:u1:primeiro_post:c1");
  });

  it("sem pessoa ou sem onde gravar, não comemora", () => {
    const a = armazemDeTeste();
    expect(registrarConquista({ momento: "post_publicado", pessoa: null, hoje: TERCA }, a)).toBe(false);
    expect(registrarConquista({ momento: "post_publicado", pessoa: "u1", hoje: TERCA }, null)).toBe(false);
    const quebrado: Armazem = { getItem: () => null, setItem: () => { throw new Error("cheio"); }, removeItem: () => {} };
    expect(registrarConquista({ momento: "post_publicado", pessoa: "u1", hoje: TERCA }, quebrado)).toBe(false);
  });

  it("desligado não comemora e não gasta a vez", () => {
    const a = armazemDeTeste();
    expect(comemoracoesLigadas(a)).toBe(true);
    ligarComemoracoes(false, a);
    expect(comemoracoesLigadas(a)).toBe(false);
    expect(registrarConquista({ momento: "post_publicado", pessoa: "u1", hoje: TERCA }, a)).toBe(false);
    ligarComemoracoes(true, a);
    expect(registrarConquista({ momento: "post_publicado", pessoa: "u1", hoje: TERCA }, a)).toBe(true);
  });
});

describe("receitas", () => {
  it("todo momento tem peso, tom e período", () => {
    for (const m of TODOS_OS_MOMENTOS) {
      expect(MOMENTOS[m].peso).toBeGreaterThan(0);
      expect(MOMENTOS[m].tom).toBeTruthy();
      expect(["semana", "dia", "sempre"]).toContain(MOMENTOS[m].periodo);
    }
  });
});
