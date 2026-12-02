import { describe, expect, it } from "vitest";
import { diaDaSemana, formatoPraCor, rotuloDoTipo, semanasDoMes, somarMes, tipoParaFormato } from "./cronogramaTipos";

describe("cronogramaTipos", () => {
  it("monta o mês em semanas completas, começando no dia certo", () => {
    const s = semanasDoMes("2026-12"); // 01/12/2026 é terça
    expect(s[0]).toEqual([null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(s.every((x) => x.length === 7)).toBe(true);
    expect(s.flat().filter(Boolean)).toHaveLength(31);
    expect(diaDaSemana("2026-12-01")).toBe("ter");
  });
  it("vira o ano nos dois sentidos", () => {
    expect(somarMes("2026-12", 1)).toBe("2027-01");
    expect(somarMes("2026-01", -1)).toBe("2025-12");
  });
  it("traduz o tipo pro formato do app", () => {
    expect(tipoParaFormato("Feed/Stories")).toBe("foto");
    expect(tipoParaFormato(null)).toBe("reels");
    expect(formatoPraCor(null)).toBeNull();
    expect(rotuloDoTipo("Feed/Stories")).toBe("Estático/Stories");
    expect(rotuloDoTipo("Reels")).toBe("Reels");
  });
});
