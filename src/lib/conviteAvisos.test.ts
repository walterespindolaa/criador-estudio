import { describe, expect, it } from "vitest";
import {
  fusoParaGravar, INTERVALO_DO_CONVITE, lerMemoria, MAX_CONVITES, MAX_RECUSAS, podeConvidar, precisaPorEmDia, TEXTO_DO_CONVITE,
} from "@/lib/conviteAvisos";

/* Convite pros avisos (Walter, 29/12/2026): explicar antes de pedir, e não
   virar insistência. */

const AGORA = Date.parse("2026-12-29T12:00:00Z");

describe("quando convidar", () => {
  it("primeira vez pode", () => {
    expect(podeConvidar({ vezes: 0, recusas: 0, ultimo: 0 }, AGORA)).toBe(true);
  });

  it("no máximo um convite a cada 7 dias", () => {
    expect(podeConvidar({ vezes: 1, recusas: 0, ultimo: AGORA - INTERVALO_DO_CONVITE + 1000 }, AGORA)).toBe(false);
    expect(podeConvidar({ vezes: 1, recusas: 0, ultimo: AGORA - INTERVALO_DO_CONVITE }, AGORA)).toBe(true);
  });

  it("duas recusas encerram os convites, mesmo depois de muito tempo", () => {
    expect(podeConvidar({ vezes: 2, recusas: MAX_RECUSAS, ultimo: AGORA - 400 * 86_400_000 }, AGORA)).toBe(false);
  });

  it("para no quarto convite", () => {
    expect(podeConvidar({ vezes: MAX_CONVITES - 1, recusas: 0, ultimo: AGORA - 30 * 86_400_000 }, AGORA)).toBe(true);
    expect(podeConvidar({ vezes: MAX_CONVITES, recusas: 0, ultimo: AGORA - 30 * 86_400_000 }, AGORA)).toBe(false);
  });

  it("memória torta ou vazia vira zero", () => {
    expect(lerMemoria(null)).toEqual({ vezes: 0, recusas: 0, ultimo: 0 });
    expect(lerMemoria({ getItem: () => "{isso não é json" })).toEqual({ vezes: 0, recusas: 0, ultimo: 0 });
    expect(lerMemoria({ getItem: () => JSON.stringify({ vezes: 2, recusas: "x" }) })).toEqual({ vezes: 2, recusas: 0, ultimo: 0 });
  });

  it("o convite diz o que a pessoa ganha, sem exclamação nem travessão", () => {
    for (const t of Object.values(TEXTO_DO_CONVITE)) {
      expect(t.titulo.endsWith("?")).toBe(true);
      expect((t.titulo + t.texto + t.ligou).includes("\u2014")).toBe(false);
      expect(t.texto.length).toBeLessThanOrEqual(90);
    }
  });
});

describe("fuso do aparelho", () => {
  it("Brasília é o padrão e não fica gravada", () => {
    expect(fusoParaGravar("America/Sao_Paulo", undefined)).toBeUndefined();
    expect(fusoParaGravar(null, undefined)).toBeUndefined();
  });

  it("fuso de fora é gravado uma vez e só regrava se mudar", () => {
    expect(fusoParaGravar("Europe/Lisbon", undefined)).toBe("Europe/Lisbon");
    expect(fusoParaGravar("Europe/Lisbon", "Europe/Lisbon")).toBeUndefined();
    expect(fusoParaGravar("America/New_York", "Europe/Lisbon")).toBe("America/New_York");
  });

  it("voltou pro Brasil: apaga o fuso gravado", () => {
    expect(fusoParaGravar("America/Sao_Paulo", "Europe/Lisbon")).toBeNull();
  });
});

describe("pôr em dia ao abrir", () => {
  it("uma vez por dia e por aparelho", () => {
    expect(precisaPorEmDia(null, AGORA)).toBe(true);
    expect(precisaPorEmDia("lixo", AGORA)).toBe(true);
    expect(precisaPorEmDia(String(AGORA - 3_600_000), AGORA)).toBe(false);
    expect(precisaPorEmDia(String(AGORA - 86_400_000), AGORA)).toBe(true);
  });
});
