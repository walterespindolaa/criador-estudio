import { describe, expect, it } from "vitest";
import { casaBusca, chaveDoPilar, compacto, dentro, janelas, numerosDoPost, pilaresRepetidos, porMes, porque, ranking, resumir, segundaVida, variacao, nomeDoMes } from "./historico";

const base = { id: "1", title: "t", format: "carrossel", platform: "instagram", pillar_id: null, published_at: "2026-11-04T22:00:00Z" };

describe("historico", () => {
  it("prefere o número do Instagram ao preenchido à mão", () => {
    const n = numerosDoPost({ ...base, result_reach: 10, result_saves: 2 }, { reach: 890, saved: 0, ig_reels_avg_watch_time: 9452 });
    expect(n.alcance).toBe(890);
    expect(n.salvos).toBe(0);
    expect(n.tempoMedio).toBe(9.5);
    expect(numerosDoPost({ ...base, result_reach: 10 }, null).alcance).toBe(10);
  });

  it("junta pilares com acento, caixa e barra diferentes", () => {
    expect(chaveDoPilar("Inteligencia Artificial / Sistemas")).toBe(chaveDoPilar("Inteligência Artificial e Sistemas"));
    expect(chaveDoPilar("Empresario")).toBe(chaveDoPilar("Empresário"));
    const g = pilaresRepetidos(
      [{ id: "a", name: "Empresario", position: 0 }, { id: "b", name: "Empresário", position: 1 }, { id: "c", name: "Vida Pessoal", position: 2 }],
      { a: 1, b: 1 },
    );
    expect(g).toHaveLength(1);
    expect(g[0].fica.id).toBe("b"); // empate em posts: fica o escrito com acento
    expect(g[0].saem.map((s) => s.id)).toEqual(["a"]);
  });

  it("ranking, média e porquê", () => {
    const l = [100, 120, 900].map((r, i) => ({ id: String(i), n: numerosDoPost({ ...base, id: String(i) }, { reach: r, saved: 1 }) }));
    expect(ranking(l, "alcance")[0].id).toBe("2");
    expect(porque(l[2], "alcance", l)).toMatch(/x a sua média de alcance/);
    const r = resumir(l);
    expect(r.alcanceSoma).toBe(1120);
    expect(r.alcanceMedio).toBe(373);
  });

  it("formata", () => {
    expect(variacao(131, 100)).toBe(31);
    expect(variacao(5, 0)).toBeNull();
    expect(compacto(24100)).toBe("24,1 mil");
    expect(compacto(1340)).toBe("1.340");
    expect(nomeDoMes("2026-11")).toBe("novembro de 2026");
  });
  it("período por dia no fuso do Brasil", () => {
    expect(janelas("tudo", "2026-12-29")).toEqual({ atual: null, antes: null });
    expect(janelas("90d", "2026-12-29")).toEqual({ atual: ["2026-10-01", "2026-12-29"], antes: ["2026-07-03", "2026-09-30"] });
    // Mês anterior até o mesmo dia; dia 31 num mês de 30 para no 30.
    expect(janelas("mes", "2026-12-29")).toEqual({ atual: ["2026-12-01", "2026-12-29"], antes: ["2026-11-01", "2026-11-29"] });
    expect(janelas("mes", "2026-12-31").antes).toEqual(["2026-11-01", "2026-11-30"]);
    expect(janelas("mes", "2026-01-15").antes).toEqual(["2025-12-01", "2025-12-15"]);
    expect(janelas("ano", "2026-03-10")).toEqual({ atual: ["2026-01-01", "2026-03-10"], antes: ["2025-01-01", "2025-03-10"] });
    // 01:30 UTC do dia 1 ainda é dia 30/11 no Brasil: fica fora de dezembro.
    expect(dentro("2026-12-01T01:30:00Z", ["2026-12-01", "2026-12-29"])).toBe(false);
    expect(dentro("2026-12-30T02:00:00Z", ["2026-12-01", "2026-12-29"])).toBe(true);
    expect(dentro(null, ["2026-12-01", "2026-12-29"])).toBe(false);
    expect(dentro(null, null)).toBe(true);
  });

  it("busca no título, no gancho e na legenda, sem ligar pra acento", () => {
    const p = { title: "Minha rotina de manhã", hook: "Você acorda cansado?", caption: "Três hábitos que mudaram meu dia" };
    expect(casaBusca(p, "ROTINA manha")).toBe(true);
    expect(casaBusca(p, "habitos")).toBe(true);
    expect(casaBusca(p, "cansado rotina")).toBe(true);
    expect(casaBusca(p, "rotina noite")).toBe(false);
    expect(casaBusca(p, "   ")).toBe(true);
  });

  it("agrupa por mês do Brasil na ordem da lista", () => {
    const l = [
      { p: { published_at: "2026-12-10T12:00:00Z" }, n: numerosDoPost(base, { reach: 100 }) },
      { p: { published_at: "2026-12-01T01:30:00Z" }, n: numerosDoPost(base, { reach: 50 }) }, // 30/11 no Brasil
      { p: { published_at: "2026-11-20T12:00:00Z" }, n: numerosDoPost(base, null) },
    ];
    const m = porMes(l);
    expect(m.map((g) => [g.nome, g.itens.length, g.alcance])).toEqual([["dezembro de 2026", 1, 100], ["novembro de 2026", 2, 50]]);
  });

  it("segunda vida: antigo e acima da média, só com base", () => {
    const post = (dia: string, reach: number | null) => ({ p: { published_at: `${dia}T15:00:00Z` }, n: numerosDoPost(base, reach == null ? null : { reach }) });
    const l = [post("2026-06-01", 3000), post("2026-07-01", 500), post("2026-08-01", 600), post("2026-09-01", 400), post("2026-12-20", 5000), post("2026-05-01", null)];
    const v = segundaVida(l, "2026-12-29");
    // Média 1.900: o de junho passa (1,6x); o de 20/12 é novo demais; os outros ficam abaixo.
    expect(v).toHaveLength(1);
    expect(v[0].x.p.published_at).toBe("2026-06-01T15:00:00Z");
    expect(v[0].por).toBe("alcance");
    expect(Math.round(v[0].vezes * 10) / 10).toBe(1.6);
    // Salvos: 2 salvos contra média de 0,4 não é campeão (piso de 10); 40 contra média baixa é.
    const sv = (dia: string, saved: number) => ({ p: { published_at: `${dia}T15:00:00Z` }, n: numerosDoPost(base, { reach: 100, saved }) });
    expect(segundaVida([sv("2026-06-01", 2), sv("2026-06-02", 0), sv("2026-06-03", 0), sv("2026-06-04", 0), sv("2026-06-05", 0)], "2026-12-29")).toEqual([]);
    expect(segundaVida([sv("2026-06-01", 40), sv("2026-06-02", 5), sv("2026-06-03", 5), sv("2026-06-04", 5), sv("2026-06-05", 5)], "2026-12-29")[0]).toMatchObject({ por: "salvos" });
    // Com menos de 5 posts com número não aponta ninguém.
    expect(segundaVida(l.slice(0, 3), "2026-12-29")).toEqual([]);
  });
});
