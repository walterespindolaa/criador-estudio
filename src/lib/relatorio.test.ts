import { describe, expect, it } from "vitest";
import {
  comparar, diaBR, fraseContagem, fraseMedida, janelaDoPeriodo, manchete, mediaDe, melhoresMomentos, momentoBR, motivoDoPost,
  noDia, noIntervalo, porChave, proximosPassos, seguidoresNoPeriodo, semanasDoPeriodo, somaDe, topPorAlcance,
  type ItemRel,
} from "./relatorio";
import { quebrar } from "./relatorioRecap";

const item = (o: Partial<ItemRel>): ItemRel => ({
  id: "x", titulo: "Post", formato: "reels", rede: "instagram", quando: "2026-12-15T22:00:00Z", alcance: null, salvos: null,
  compart: null, capa: null, link: null, postId: null, pilarId: null, ...o,
});

describe("relatorio: período", () => {
  it("30 dias terminam hoje e o anterior tem o mesmo tamanho, sem buraco nem sobra", () => {
    const j = janelaDoPeriodo("30", "2026-12-29");
    expect(j).toEqual({ ini: "2026-11-30", fim: "2026-12-29", iniAntes: "2026-10-31", fimAntes: "2026-11-29", dias: 30 });
    expect(janelaDoPeriodo("7", "2026-01-03")).toMatchObject({ ini: "2025-12-28", iniAntes: "2025-12-21", fimAntes: "2025-12-27" });
  });

  it("este ano é o ano de verdade, comparado com o mesmo trecho do ano passado", () => {
    expect(janelaDoPeriodo("ano", "2026-03-10")).toEqual({ ini: "2026-01-01", fim: "2026-03-10", iniAntes: "2025-01-01", fimAntes: "2025-03-10", dias: 69 });
    expect(janelaDoPeriodo("ano", "2028-02-29").fimAntes).toBe("2027-02-28");
  });

  it("o dia do post é o do Brasil, não o de UTC", () => {
    // 01:30 UTC do dia 1 ainda é 22:30 do dia 30 em São Paulo.
    expect(diaBR("2026-12-01T01:30:00Z")).toBe("2026-11-30");
    expect(noIntervalo("2026-12-01T01:30:00Z", "2026-12-01", "2026-12-29")).toBe(false);
    expect(noIntervalo("2026-12-01T03:00:00Z", "2026-12-01", "2026-12-29")).toBe(true);
    // 02:00 UTC do dia 30 ainda é dia 29 no Brasil: entra no período que termina hoje.
    expect(noIntervalo("2026-12-30T02:00:00Z", "2026-11-30", "2026-12-29")).toBe(true);
    expect(noIntervalo(null, "2026-01-01", "2026-12-31")).toBe(false);
    expect(diaBR("lixo")).toBeNull();
  });
});

describe("relatorio: comparação", () => {
  it("não inventa porcentagem quando não tem base", () => {
    expect(comparar(5, 0)).toEqual({ dif: 5, pct: null, sentido: "subiu" });
    expect(comparar(0, 0).sentido).toBe("igual");
    expect(comparar(null, 10).sentido).toBe("sem-base");
    expect(comparar(10, null).sentido).toBe("sem-base");
    expect(fraseMedida(comparar(10, null))).toBeNull();
  });

  it("fala em português", () => {
    expect(fraseContagem(comparar(12, 9))).toBe("3 a mais");
    expect(fraseContagem(comparar(4, 9))).toBe("5 a menos");
    expect(fraseContagem(comparar(4, 4))).toBe("igual");
    expect(fraseMedida(comparar(118, 100))).toBe("subiu 18%");
    expect(fraseMedida(comparar(93, 100))).toBe("caiu 7%");
    expect(fraseMedida(comparar(100.2, 100))).toBe("igual");
  });

  it("monta a frase do topo", () => {
    expect(manchete({ posts: 12, antes: 9, periodo: "30" })).toBe("Você publicou 12 posts nos últimos 30 dias, 3 a mais que nos 30 dias anteriores.");
    expect(manchete({ posts: 1, antes: 4, periodo: "7" })).toBe("Você publicou 1 post nos últimos 7 dias, 3 a menos que nos 7 dias anteriores.");
    expect(manchete({ posts: 5, antes: 5, periodo: "ano" })).toBe("Você publicou 5 posts neste ano, o mesmo que no mesmo trecho do ano passado.");
    expect(manchete({ posts: 3, antes: 0, periodo: "30" })).toBe("Você publicou 3 posts nos últimos 30 dias. Nos 30 dias anteriores não tinha saído nenhum.");
    expect(manchete({ posts: 0, antes: 2, periodo: "30" })).toBe("Você não publicou nada nos últimos 30 dias. Nos 30 dias anteriores foram 2 posts.");
    expect(manchete({ posts: 0, antes: 0, periodo: "30" })).toBe("Você não publicou nada nos últimos 30 dias.");
    expect(manchete({ posts: 8, antes: 6, periodo: "30", noInstagram: true })).toMatch(/^Você publicou 8 posts no Instagram nos últimos 30 dias, 2 a mais/);
  });
});

describe("relatorio: médias e destaques", () => {
  it("média e soma ignoram quem não tem número (null não vira zero)", () => {
    expect(mediaDe([100, null, 300, undefined])).toBe(200);
    expect(mediaDe([null, undefined])).toBeNull();
    expect(somaDe([10, null, 5])).toBe(15);
    expect(somaDe([])).toBeNull();
  });

  it("destaques só com alcance, do maior pro menor", () => {
    const l = [item({ id: "a", alcance: 100 }), item({ id: "b", alcance: null }), item({ id: "c", alcance: 900 }), item({ id: "d", alcance: 0 })];
    expect(topPorAlcance(l).map((i) => i.id)).toEqual(["c", "a"]);
  });

  it("motivo em uma linha: formato, dia e horário no fuso do Brasil", () => {
    // 22:00 UTC de terça 15/12 = 19:00 de terça em São Paulo.
    expect(momentoBR("2026-12-15T22:00:00Z")).toEqual({ dia: 2, faixa: 3 });
    // 01:00 UTC de quarta = 22:00 de terça no Brasil.
    expect(momentoBR("2026-12-16T01:00:00Z")).toEqual({ dia: 2, faixa: 3 });
    const l = [item({ id: "a", alcance: 100 }), item({ id: "b", alcance: 120 }), item({ id: "c", alcance: 900 })];
    expect(motivoDoPost(l[2], l, () => "Reels")).toBe("Reels de terça à noite: 2,4x o seu alcance médio");
    // Com só 2 posts não compara com a média.
    expect(motivoDoPost(l[2], l.slice(1), () => "Reels")).toBe("Reels de terça à noite");
    expect(motivoDoPost(item({ quando: null, alcance: 5 }), l, () => "Carrossel")).toBe("Carrossel");
  });

  it("quebra por formato com alcance médio só de quem tem número", () => {
    const f = porChave(
      [{ f: "reels", a: 100 }, { f: "reels", a: null }, { f: "reels", a: 300 }, { f: "foto", a: null }, { f: null, a: 5 }],
      (x) => x.f, (k) => k.toUpperCase(), (x) => x.a,
    );
    expect(f).toEqual([
      { chave: "reels", nome: "REELS", posts: 3, alcanceMedio: 200, comAlcance: 2 },
      { chave: "foto", nome: "FOTO", posts: 1, alcanceMedio: null, comAlcance: 0 },
    ]);
  });
});

describe("relatorio: melhor dia", () => {
  it("não aponta dia com pouco dado", () => {
    const poucos = [1, 2, 3].map((n) => item({ id: String(n), alcance: 100 * n }));
    const m = melhoresMomentos(poucos);
    expect(m.suficiente).toBe(false);
    expect(m.faltam).toBe(5);
    expect(m.dias).toEqual([]);
  });

  it("aponta quando tem 8 posts e dois dias com 3 ou mais", () => {
    const ter = [0, 1, 2, 3].map((n) => item({ id: `t${n}`, quando: "2026-12-15T22:00:00Z", alcance: 1000 }));
    const qui = [0, 1, 2, 3].map((n) => item({ id: `q${n}`, quando: "2026-12-17T13:00:00Z", alcance: 400 }));
    const m = melhoresMomentos([...ter, ...qui]);
    expect(m.suficiente).toBe(true);
    expect(m.dias.map((d) => d.nome)).toEqual(["terça", "quinta"]);
    expect(m.faixas[0]).toEqual({ nome: "à noite", alcanceMedio: 1000, posts: 4 });
    expect(noDia("terça")).toBe("na terça");
    expect(noDia("sábado")).toBe("no sábado");
  });
});

describe("relatorio: constância", () => {
  it("conta as semanas vazias e não pune a semana aberta", () => {
    // Hoje é terça 29/12/2026. Período de 30 dias: 30/11 a 29/12 (semanas de 30/11, 07/12, 14/12, 21/12 e 28/12).
    const dias = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-15"];
    const c = semanasDoPeriodo(dias, { ini: "2026-11-30", fim: "2026-12-29" }, 3, "2026-12-29");
    expect(c.semanas.map((s) => s.total)).toEqual([3, 0, 1, 0, 0]);
    expect(c.semanas[4].aberta).toBe(true);
    // Só 1 das 4 semanas fechadas bateu. A conta antiga dava 1 de 2 (50%).
    expect(c).toMatchObject({ batidas: 1, contam: 4, pct: 25 });
  });

  it("a semana aberta entra quando já bateu", () => {
    const c = semanasDoPeriodo(["2026-12-28", "2026-12-29"], { ini: "2026-12-23", fim: "2026-12-29" }, 2, "2026-12-29");
    expect(c).toMatchObject({ batidas: 1, contam: 2, pct: 50 });
  });
});

describe("relatorio: seguidores", () => {
  it("só dá a diferença com leitura perto do começo do período", () => {
    const serie = [{ date: "2026-11-30", followers: 1000 }, { date: "2026-12-10", followers: null }, { date: "2026-12-29", followers: 1210 }];
    expect(seguidoresNoPeriodo(serie, "2026-11-30")).toEqual({ atual: 1210, delta: 210 });
    // Conta conectada no meio do período: mostra o total, sem diferença.
    expect(seguidoresNoPeriodo([{ date: "2026-12-20", followers: 1000 }, { date: "2026-12-29", followers: 3000 }], "2026-11-30")).toEqual({ atual: 3000, delta: null });
    expect(seguidoresNoPeriodo([], "2026-11-30")).toEqual({ atual: null, delta: null });
  });
});

describe("relatorio: próximos passos", () => {
  const base = {
    posts: 6, emCriacao: 2, conectado: true, podeConectar: true, faltamSemana: 0, meta: 3,
    constancia: { semanas: [], batidas: 3, contam: 4, pct: 75 },
    formatos: [], top: null, alcanceMedio: null, comAlcance: 0, alcance: comparar(null, null),
    momentos: { suficiente: false, comDado: 0, faltam: 8, dias: [], faixas: [] }, semNumeros: 0, soNoInstagram: 0,
  };

  it("sem post no período, o primeiro passo é terminar o que já começou", () => {
    const p = proximosPassos({ ...base, posts: 0, conectado: false });
    expect(p[0].id).toBe("terminar");
    expect(p[1].id).toBe("conectar");
    expect(proximosPassos({ ...base, posts: 0, emCriacao: 0 })[0].id).toBe("comecar");
  });

  it("só o dono vê o passo de conectar", () => {
    expect(proximosPassos({ ...base, conectado: false, podeConectar: false }).some((x) => x.id === "conectar")).toBe(false);
  });

  it("tira os passos dos números, no máximo 3", () => {
    const p = proximosPassos({
      ...base,
      faltamSemana: 2,
      constancia: { semanas: [], batidas: 1, contam: 4, pct: 25 },
      formatos: [
        { chave: "reels", nome: "Reels", posts: 4, alcanceMedio: 1800, comAlcance: 4 },
        { chave: "carrossel", nome: "Carrossel", posts: 3, alcanceMedio: 1000, comAlcance: 3 },
      ],
      top: item({ titulo: "Como eu organizo a semana", alcance: 4000 }), alcanceMedio: 1500,
    });
    expect(p.map((x) => x.id)).toEqual(["meta-semana", "constancia", "formato"]);
    expect(p[0].titulo).toBe("Faltam 2 posts pra bater a meta desta semana");
    expect(p[2].porque).toBe("Reels alcançou 1,8x mais gente que Carrossel no período.");
  });

  it("formato com menos de 3 posts com número não vira conselho", () => {
    const p = proximosPassos({
      ...base,
      formatos: [
        { chave: "reels", nome: "Reels", posts: 4, alcanceMedio: 1800, comAlcance: 4 },
        { chave: "foto", nome: "Estático", posts: 1, alcanceMedio: 90, comAlcance: 1 },
      ],
    });
    expect(p.some((x) => x.id === "formato")).toBe(false);
  });

  it("post campeão só vira passo com 3 posts de base, e só abre o Histórico se o post existe lá", () => {
    const top = item({ titulo: "Como eu organizo a semana", alcance: 4000, postId: "p9" });
    expect(proximosPassos({ ...base, top, alcanceMedio: 1500, comAlcance: 2 })).toEqual([]);
    const p = proximosPassos({ ...base, top, alcanceMedio: 1500, comAlcance: 5 });
    expect(p[0]).toMatchObject({ id: "reaproveitar", titulo: 'Faça outro post como "Como eu organizo a semana"', acao: { rota: "/app/historico?post=p9" } });
    expect(proximosPassos({ ...base, top: { ...top, postId: null }, alcanceMedio: 1500, comAlcance: 5 })[0].acao).toBeUndefined();
  });

  it("posts que só existem no Instagram viram passo de ligar", () => {
    const p = proximosPassos({ ...base, soNoInstagram: 2 });
    expect(p[0].id).toBe("ligar");
    expect(p[0].porque).toMatch(/^O Instagram mostra 2 posts no período/);
  });

  it("alcance caindo vira passo", () => {
    expect(proximosPassos({ ...base, alcance: comparar(700, 1000) }).map((x) => x.id)).toEqual(["queda"]);
  });
});

describe("resumo pra compartilhar", () => {
  it("quebra o texto na largura e corta com reticências", () => {
    const medir = (t: string) => t.length * 10;
    expect(quebrar(medir, "um dois tres quatro", 80, 3)).toEqual(["um dois", "tres", "quatro"]);
    expect(quebrar(medir, "um dois tres quatro cinco seis", 80, 2)).toEqual(["um dois", "tres..."]);
  });
});
