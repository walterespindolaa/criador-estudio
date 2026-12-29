import { describe, expect, it } from "vitest";
import { formatoNaRede, normalizarRedes, notaDeRedes, redesDoPost } from "./redesDoPlano";
import { erroDaIA } from "./erroDaIA";

describe("redes do Cria Plano", () => {
  it("limpa a lista de redes e ignora o que não existe", () => {
    expect(normalizarRedes(["Instagram", "tiktok", "orkut", "tiktok"])).toEqual(["instagram", "tiktok"]);
    expect(normalizarRedes("instagram, youtube")).toEqual(["instagram", "youtube"]);
    expect(normalizarRedes(null)).toEqual([]);
  });

  it("plano antigo, sem lista de redes, cai na plataforma e depois no Instagram", () => {
    expect(redesDoPost({ plataforma: "tiktok" })).toEqual(["tiktok"]);
    expect(redesDoPost({})).toEqual(["instagram"]);
    expect(redesDoPost({ plataforma: "instagram, tiktok" })).toEqual(["instagram"]);
  });

  it("põe a rede principal na frente e respeita as redes escolhidas", () => {
    expect(redesDoPost({ plataforma: "linkedin", redes: ["instagram", "linkedin"] })).toEqual(["linkedin", "instagram"]);
    expect(redesDoPost({ plataforma: "youtube", redes: ["youtube", "tiktok"] }, ["tiktok", "instagram"])).toEqual(["tiktok"]);
    expect(redesDoPost({ plataforma: "youtube" }, ["linkedin"])).toEqual(["linkedin"]);
  });

  it("troca formato que a rede não aceita pelo padrão dela", () => {
    expect(formatoNaRede("linkedin", "reels")).toBe("video");
    expect(formatoNaRede("linkedin", "live")).toBe("texto");
    expect(formatoNaRede("tiktok", "carrossel")).toBe("foto");
    expect(formatoNaRede("linkedin", "Documento")).toBe("documento");
    expect(formatoNaRede("youtube", "shorts")).toBe("shorts");
    expect(formatoNaRede("tiktok", "reels")).toBe("video");
    expect(formatoNaRede("instagram", "story")).toBe("reels");
  });

  it("só escreve a nota quando o post sai em mais de uma rede", () => {
    expect(notaDeRedes(["instagram"], "x")).toBeNull();
    expect(notaDeRedes(["instagram", "tiktok", "linkedin"], "Corte pra 20 s.")).toBe("Também sai em: TikTok, LinkedIn.\nComo adaptar: Corte pra 20 s.");
  });
});

describe("erro da Cria IA", () => {
  it("troca código por frase e nunca mostra código cru", () => {
    expect(erroDaIA(new Error("quota_exceeded"), "padrão")).toMatch(/gerações/);
    expect(erroDaIA(new Error("upgrade_required"), "padrão", "É do Studio.")).toBe("É do Studio.");
    expect(erroDaIA(new Error("internal_error"), "padrão")).toBe("padrão");
    expect(erroDaIA(new Error("Edge Function returned a non-2xx status code"), "padrão")).toBe("padrão");
    expect(erroDaIA(new Error("A Cria IA não devolveu stories. Tente de novo."), "padrão")).toBe("A Cria IA não devolveu stories. Tente de novo.");
  });
});
