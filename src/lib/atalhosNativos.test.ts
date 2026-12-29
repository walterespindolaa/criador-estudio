import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { rotaDoAtalho } from "./atalhosNativos";

// Walter, 29/12/2026: ações novas da Siri e do app Atalhos do iPhone.
describe("atalhos novos do iPhone", () => {
  const base = "br.com.criasocialclub.app://atalho/";

  it("nova ideia sem texto abre a folha em branco", async () => {
    expect(await rotaDoAtalho(`${base}nova-ideia`)).toBe("/app?captura=1");
  });

  it("nova ideia com texto leva o texto pro título", async () => {
    const rota = await rotaDoAtalho(`${base}nova-ideia?texto=${encodeURIComponent("Reels: 3 erros & acertos")}`);
    expect(rota).toBe(`/app?captura=1&texto=${encodeURIComponent("Reels: 3 erros & acertos")}`);
    expect(new URLSearchParams(rota!.split("?")[1]).get("texto")).toBe("Reels: 3 erros & acertos");
  });

  it("texto longo é cortado em 300 e texto vazio é ignorado", async () => {
    const rota = await rotaDoAtalho(`${base}nova-ideia?texto=${"a".repeat(500)}`);
    expect(new URLSearchParams(rota!.split("?")[1]).get("texto")).toHaveLength(300);
    expect(await rotaDoAtalho(`${base}nova-ideia?texto=%20%20`)).toBe("/app?captura=1");
  });

  it("o que sai hoje abre o calendário", async () => {
    expect(await rotaDoAtalho(`${base}sai-hoje`)).toBe("/app/criando?view=calendario");
  });
});
