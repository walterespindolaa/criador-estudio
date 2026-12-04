import { describe, it, expect, beforeEach } from "vitest";
import { promessaDoAnuncio, promessaPendente, cumprirPromessa, sessaoDePromessa } from "./promessaAnuncio";

const AGORA = new Date("2026-11-30T12:00:00Z").getTime();
const conta = (utm: unknown, criada = "2026-11-29T12:00:00Z") => ({ id: "u1", created_at: criada, user_metadata: { utm_content: utm } });

describe("promessa do anúncio", () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it("liga cada anúncio ao que ele promete", () => {
    expect(promessaDoAnuncio("v1-chuta")).toBe("conta");
    expect(promessaDoAnuncio("caixa-recibo-video")).toBe("conta");
    expect(promessaDoAnuncio("v5-tendencias")).toBe("tendencias");
    expect(promessaDoAnuncio(" V7-Tempo ")).toBe("tendencias");
    expect(promessaDoAnuncio("sm3-quanto-sobra")).toBe("conta");
    expect(promessaDoAnuncio("cr5-tendencias")).toBe("tendencias");
    expect(promessaDoAnuncio("sm5-cria-radar")).toBeNull();
    expect(promessaDoAnuncio("in1-o-que-postar")).toBe("tendencias");
    expect(promessaDoAnuncio("in3-ideia-genial")).toBe("tendencias");
    expect(promessaDoAnuncio("in5-constancia")).toBe("tendencias");
    expect(promessaDoAnuncio("in2-o-que-falar")).toBeNull();
  });

  it("anúncio sem promessa, sem código ou valor estranho não vira nada", () => {
    expect(promessaDoAnuncio("gabi-collab")).toBeNull();
    expect(promessaDoAnuncio(undefined)).toBeNull();
    expect(promessaDoAnuncio(12025)).toBeNull();
    expect(promessaDoAnuncio("constructor")).toBeNull();
  });

  it("conta nova de anúncio tem promessa pendente", () => {
    expect(promessaPendente(conta("v1-chuta"), AGORA)).toBe("conta");
  });

  it("entregue uma vez, não volta e marca a sessão", () => {
    expect(sessaoDePromessa()).toBe(false);
    cumprirPromessa("u1");
    expect(promessaPendente(conta("v1-chuta"), AGORA)).toBeNull();
    expect(sessaoDePromessa()).toBe(true);
  });

  it("conta com mais de 7 dias não é redirecionada", () => {
    expect(promessaPendente(conta("v5-tendencias", "2026-11-20T12:00:00Z"), AGORA)).toBeNull();
  });

  it("sem conta, sem data ou sem metadados não quebra", () => {
    expect(promessaPendente(null, AGORA)).toBeNull();
    expect(promessaPendente({ id: "u1", user_metadata: { utm_content: "v1-chuta" } }, AGORA)).toBeNull();
    expect(promessaPendente({ id: "u1", created_at: "2026-11-29T12:00:00Z", user_metadata: null }, AGORA)).toBeNull();
  });
});
