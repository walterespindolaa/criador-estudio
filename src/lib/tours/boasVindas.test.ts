import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BOAS_VINDAS, deveMostrarBoasVindas, LIMITE_TOURS_VISTOS, varianteDaRota } from "./boasVindas";

describe("mini tutorial de boas-vindas", () => {
  it("escolhe o roteiro pela área e fica fora das telas de pagamento", () => {
    expect(varianteDaRota("/app")).toBe("criador");
    expect(varianteDaRota("/app/ideias")).toBe("criador");
    expect(varianteDaRota("/socialmidia/dashboard")).toBe("social");
    expect(varianteDaRota("/app/assinar")).toBeNull();
    expect(varianteDaRota("/app/obrigado")).toBeNull();
    expect(varianteDaRota("/onboarding")).toBeNull();
    expect(varianteDaRota("/application")).toBeNull();
  });

  it("aparece só uma vez e só pra quem ainda não explorou", () => {
    expect(deveMostrarBoasVindas(new Set(), "criador")).toBe(true);
    expect(deveMostrarBoasVindas(new Set(["dashboard"]), "social")).toBe(true);
    expect(deveMostrarBoasVindas(new Set([BOAS_VINDAS.criador.id]), "criador")).toBe(false);
    const veterana = new Set(Array.from({ length: LIMITE_TOURS_VISTOS }, (_, i) => `tour-${i}`));
    expect(deveMostrarBoasVindas(veterana, "criador")).toBe(false);
    // Ver o do criador não esconde o da social mídia de quem tem as duas áreas.
    expect(deveMostrarBoasVindas(new Set([BOAS_VINDAS.criador.id]), "social")).toBe(true);
  });

  it("cada roteiro tem cinco telas com imagem que existe e texto curto", () => {
    for (const r of Object.values(BOAS_VINDAS)) {
      expect(r.telas).toHaveLength(5);
      for (const t of r.telas) {
        expect(existsSync(resolve(process.cwd(), "public" + t.imagem)), t.imagem).toBe(true);
        expect(t.titulo.length).toBeLessThanOrEqual(40);
        expect(t.texto.length).toBeLessThanOrEqual(120);
        expect(`${t.etiqueta}${t.titulo}${t.texto}`.includes(String.fromCharCode(8212))).toBe(false);
      }
    }
  });

  it("o botão final leva pra uma rota que existe e o '?' tem o marcador", () => {
    const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    expect(app.includes('path="tendencias"')).toBe(true);
    expect(app.includes('path="clientes"')).toBe(true);
    expect(BOAS_VINDAS.criador.destino).toBe("/app/tendencias");
    expect(BOAS_VINDAS.social.destino).toBe("/socialmidia/clientes");
    const ajuda = readFileSync(resolve(process.cwd(), "src/components/tour/HelpButton.tsx"), "utf8");
    expect(ajuda.includes("data-ajuda-botao")).toBe(true);
  });
});
