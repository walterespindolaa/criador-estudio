import { afterEach, describe, expect, it } from "vitest";
import { ehAppNativo, origemPublica } from "./nativo";

type Janela = Window & { Capacitor?: { isNativePlatform?: () => boolean } };

describe("nativo", () => {
  afterEach(() => { delete (window as Janela).Capacitor; });

  it("no navegador não é app e o link usa o endereço atual", () => {
    expect(ehAppNativo()).toBe(false);
    expect(origemPublica()).toBe(window.location.origin);
  });

  it("dentro do app o link usa o endereço do site, nunca capacitor://localhost", () => {
    (window as Janela).Capacitor = { isNativePlatform: () => true };
    expect(ehAppNativo()).toBe(true);
    expect(origemPublica()).toBe("https://app.criasocialclub.com.br");
  });

  it("Capacitor presente mas fora do app nativo continua como navegador", () => {
    (window as Janela).Capacitor = { isNativePlatform: () => false };
    expect(ehAppNativo()).toBe(false);
    expect(origemPublica()).toBe(window.location.origin);
  });
});
