import { describe, expect, it } from "vitest";
import {
  buscaEmAndamento, cacheFresco, calcularMedia, decidirBusca, lerLink, lerPerfil, numeroCurto,
  passouDaMedia, tierAlcanca, tierDaConta, LIMITES_MES, type PostPerfil,
} from "../../supabase/functions/_shared/referencias-regras";

const post = (o: Partial<PostPerfil>): PostPerfil => ({
  url: "u", thumb: null, caption: "", views: null, likes: 0, comments: 0, formato: "reels", duracao: null, data: null, ...o,
});

describe("calcularMedia (passou da média, sem IA)", () => {
  it("usa views quando a maioria dos posts é vídeo e ordena pelo múltiplo", () => {
    const r = calcularMedia([post({ url: "a", views: 1000 }), post({ url: "b", views: 1000 }), post({ url: "c", views: 4000 }), post({ url: "d", views: 2000 })]);
    expect(r.metrica).toBe("views");
    expect(r.media).toBe(2000);
    expect(r.posts.map((p) => p.url)).toEqual(["c", "d", "a", "b"]);
    expect(r.posts[0].multiplo).toBe(2);
    expect(passouDaMedia(r.posts[0].multiplo)).toBe(true);
    expect(passouDaMedia(r.posts[1].multiplo)).toBe(false);
  });

  it("foto no meio dos vídeos fica sem múltiplo e não entra na média", () => {
    const r = calcularMedia([post({ url: "v1", views: 300 }), post({ url: "v2", views: 100 }), post({ url: "foto", formato: "foto", likes: 50 })]);
    expect(r.metrica).toBe("views");
    expect(r.media).toBe(200);
    expect(r.posts.find((p) => p.url === "foto")?.multiplo).toBeNull();
    expect(r.posts[r.posts.length - 1].url).toBe("foto");
  });

  it("perfil de foto e carrossel usa curtidas mais comentários", () => {
    const r = calcularMedia([post({ url: "a", likes: 90, comments: 10 }), post({ url: "b", likes: 280, comments: 20 }), post({ url: "c", views: 999, likes: 0 })]);
    expect(r.metrica).toBe("engajamento");
    expect(r.media).toBe(133);
    expect(r.posts[0].url).toBe("b");
  });

  it("lista vazia não quebra", () => {
    expect(calcularMedia([])).toEqual({ metrica: "engajamento", media: null, posts: [] });
  });
});

describe("cache de 7 dias e limite do mês", () => {
  const agora = new Date("2026-11-30T12:00:00Z");
  it("busca de 6 dias atrás ainda vale; de 8 não", () => {
    expect(cacheFresco("2026-11-24T12:00:01Z", agora)).toBe(true);
    expect(cacheFresco("2026-11-22T12:00:00Z", agora)).toBe(false);
    expect(cacheFresco(null, agora)).toBe(false);
  });
  it("abrir perfil em cache não gasta, mesmo sem saldo", () => {
    expect(decidirBusca({ fetchedAt: "2026-11-29T00:00:00Z", fetchingSince: null, usadosNoMes: 10, agora })).toBe("usar_cache");
  });
  it("só busca no toque: abrir nunca gasta", () => {
    expect(decidirBusca({ fetchedAt: "2026-11-01T00:00:00Z", fetchingSince: null, usadosNoMes: 0, agora })).toBe("usar_cache");
    expect(decidirBusca({ fetchedAt: null, fetchingSince: null, usadosNoMes: 0, agora })).toBe("sem_leitura");
  });
  it("no toque: busca com saldo e leitura de 3 dias ou mais; sem saldo não", () => {
    expect(decidirBusca({ fetchedAt: "2026-11-01T00:00:00Z", fetchingSince: null, usadosNoMes: 9, agora, forcar: true })).toBe("buscar");
    expect(decidirBusca({ fetchedAt: "2026-11-01T00:00:00Z", fetchingSince: null, usadosNoMes: LIMITES_MES.bombou, agora, forcar: true })).toBe("sem_saldo");
    expect(decidirBusca({ fetchedAt: null, fetchingSince: null, usadosNoMes: 0, agora, forcar: true })).toBe("buscar");
    expect(decidirBusca({ fetchedAt: "2026-11-29T00:00:00Z", fetchingSince: null, usadosNoMes: 0, agora, forcar: true })).toBe("usar_cache");
  });
  it("outra pessoa buscando o mesmo perfil: espera, não paga de novo", () => {
    expect(decidirBusca({ fetchedAt: null, fetchingSince: "2026-11-30T11:59:00Z", usadosNoMes: 0, agora })).toBe("aguardar");
    expect(buscaEmAndamento("2026-11-30T11:50:00Z", agora)).toBe(false);
  });
  it("limites aprovados: 10 atualizações e 5 profundas", () => {
    expect(LIMITES_MES.bombou).toBe(10);
    expect(LIMITES_MES.profunda).toBe(5);
  });
});

describe("plano da conta no servidor", () => {
  const agora = new Date("2026-11-30T12:00:00Z");
  it("segue o deriveTier do front", () => {
    expect(tierDaConta({ plan: "pro", subscription_status: "active" }, false, agora)).toBe("pro");
    expect(tierDaConta({ plan: "studio", subscription_status: "past_due" }, false, agora)).toBe("studio");
    expect(tierDaConta({ plan: "pro", subscription_status: "canceled" }, false, agora)).toBe("none");
    expect(tierDaConta({ trial_ends_at: "2026-12-05T00:00:00Z" }, false, agora)).toBe("studio");
    expect(tierDaConta(null, true, agora)).toBe("studio");
  });
  it("áudio a partir do Pro, profunda só Studio", () => {
    expect(tierAlcanca("pro", "pro")).toBe(true);
    expect(tierAlcanca("essencial", "pro")).toBe(false);
    expect(tierAlcanca("pro", "studio")).toBe(false);
  });
});

describe("ler o @ e o link", () => {
  it("perfil por @, link e rede", () => {
    expect(lerPerfil("@NathFinancas")).toEqual({ network: "instagram", handle: "nathfinancas" });
    expect(lerPerfil("https://www.instagram.com/mari.estudio/?hl=pt")).toEqual({ network: "instagram", handle: "mari.estudio" });
    expect(lerPerfil("youtube.com/@TechEm1Min")).toEqual({ network: "youtube", handle: "techem1min" });
    expect(lerPerfil("https://www.tiktok.com/@diariododev")).toEqual({ network: "tiktok", handle: "diariododev" });
    expect(lerPerfil("diariododev", "tiktok")).toEqual({ network: "tiktok", handle: "diariododev" });
    expect(lerPerfil("https://www.instagram.com/reel/C9x/")).toBeNull();
    expect(lerPerfil("dois nomes")).toBeNull();
  });
  it("mesmo post vira a mesma chave de cache", () => {
    expect(lerLink("https://www.instagram.com/reel/C9xAbc/?igsh=1")?.key).toBe("ig:C9xAbc");
    expect(lerLink("https://instagram.com/p/C9xAbc")?.key).toBe("ig:C9xAbc");
    expect(lerLink("https://www.instagram.com/fulano/reel/C9xAbc/")?.key).toBe("ig:C9xAbc");
    expect(lerLink("https://youtu.be/abc123?t=4")?.key).toBe("yt:abc123");
    expect(lerLink("https://www.youtube.com/watch?v=abc123&list=x")?.key).toBe("yt:abc123");
    expect(lerLink("https://youtube.com/shorts/abc123")?.key).toBe("yt:abc123");
    expect(lerLink("https://www.tiktok.com/@a/video/7312")?.key).toBe("tt:7312");
    expect(lerLink("https://exemplo.com/x")).toBeNull();
  });
  it("número curto", () => {
    expect(numeroCurto(1_900_000)).toBe("1,9 mi");
    expect(numeroCurto(740_000)).toBe("740 mil");
    expect(numeroCurto(980)).toBe("980");
  });
});
