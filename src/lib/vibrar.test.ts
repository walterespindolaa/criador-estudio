import { afterEach, describe, expect, it, vi } from "vitest";
import { ligarVibracao, PADRAO_WEB, podeVibrar, vibracaoLigada, vibrar, type Toque } from "@/lib/vibrar";

/* Vibração (Walter, 29/12/2026): nomes de intenção, respeita o interruptor do
   aparelho e o "menos movimento" do sistema, e nunca lança erro. */

function armazemFalso(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
}

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); delete (navigator as { vibrate?: unknown }).vibrate; });

describe("vibrar", () => {
  it("nasce ligada e o interruptor desliga só neste aparelho", () => {
    const a = armazemFalso();
    expect(vibracaoLigada(a)).toBe(true);
    ligarVibracao(false, a);
    expect(vibracaoLigada(a)).toBe(false);
    expect(podeVibrar(a, false)).toBe(false);
    ligarVibracao(true, a);
    expect(podeVibrar(a, false)).toBe(true);
  });

  it("quem pediu menos movimento no sistema não recebe vibração", () => {
    expect(podeVibrar(armazemFalso(), true)).toBe(false);
  });

  it("sem armazenamento, segue ligada", () => {
    expect(vibracaoLigada(null)).toBe(true);
  });

  it("todo tipo tem padrão curto no navegador", () => {
    const tipos: Toque[] = ["leve", "medio", "selecao", "sucesso", "aviso", "erro"];
    for (const t of tipos) {
      const p = PADRAO_WEB[t];
      const total = Array.isArray(p) ? p.reduce((s, n) => s + n, 0) : p;
      expect(total).toBeGreaterThan(0);
      expect(total).toBeLessThanOrEqual(200);
    }
  });

  it("no navegador usa o navigator.vibrate com o padrão do tipo", () => {
    const vib = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vib, configurable: true, writable: true });
    vibrar("sucesso");
    expect(vib).toHaveBeenCalledWith(PADRAO_WEB.sucesso);
  });

  it("desligada, não chama o aparelho", () => {
    const vib = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vib, configurable: true, writable: true });
    ligarVibracao(false);
    vibrar("erro");
    expect(vib).not.toHaveBeenCalled();
  });

  it("nunca lança erro, nem sem a API nem com a API quebrada", () => {
    expect(() => vibrar("medio")).not.toThrow();
    Object.defineProperty(navigator, "vibrate", { value: () => { throw new Error("quebrou"); }, configurable: true, writable: true });
    expect(() => vibrar("aviso")).not.toThrow();
  });
});
