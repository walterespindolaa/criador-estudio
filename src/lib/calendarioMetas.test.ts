import { describe, expect, it } from "vitest";
import {
  casasDoMes, dadoFresco, diaDoPost, diasDaSemana, fraseDaSemana, marcaDoPost, opcoesDeFiltro, passaNoFiltro,
  proximaAcao, proximoMarco, proximoNumeroRedondo, resumoDaSemana, somarMeses, sugestaoDeMeta, type PostCal,
} from "@/lib/calendarioMetas";
import type { SemanaSeq } from "@/lib/sequencia";

const post = (x: Partial<PostCal> & { id: string }): PostCal => ({ status: "roteiro", scheduled_date: null, ...x });

describe("diaDoPost", () => {
  it("publicado domingo 23h de Brasília fica no domingo, não na segunda de UTC", () => {
    // 2026-12-28 01:30 UTC = 2026-12-27 22:30 em São Paulo (domingo).
    expect(diaDoPost(post({ id: "a", status: "publicado", published_at: "2026-12-28T01:30:00Z", scheduled_date: "2026-12-30" }))).toBe("2026-12-27");
  });
  it("sem publicar usa a data marcada; sem nada, fica fora", () => {
    expect(diaDoPost(post({ id: "a", scheduled_date: "2026-12-30" }))).toBe("2026-12-30");
    expect(diaDoPost(post({ id: "a" }))).toBeNull();
  });
});

describe("grade e semana", () => {
  it("dezembro de 2026 começa na terça: uma casa vazia e 31 dias", () => {
    const c = casasDoMes("2026-12");
    expect(c.slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(c.length).toBe(32);
    expect(c[c.length - 1]).toBe("2026-12-31");
  });
  it("fevereiro bissexto e virada de ano", () => {
    expect(casasDoMes("2028-02").filter(Boolean).length).toBe(29);
    expect(somarMeses("2026-12", 1)).toBe("2027-01");
    expect(somarMeses("2027-01", -1)).toBe("2026-12");
  });
  it("semana de segunda a domingo, atravessando o ano", () => {
    expect(diasDaSemana("2026-12-29")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(diasDaSemana("2027-01-03")[0]).toBe("2026-12-28");
  });
});

describe("resumoDaSemana", () => {
  const hoje = "2026-12-29"; // terça
  it("conta publicados, marcados, o que falta e os buracos", () => {
    const r = resumoDaSemana([
      post({ id: "p", status: "publicado", published_at: "2026-12-28T15:00:00Z" }),
      post({ id: "m", status: "agendado", scheduled_date: "2026-12-31", scheduled_time: "18:00" }),
      post({ id: "fora", status: "agendado", scheduled_date: "2027-01-05" }),
      post({ id: "velho", status: "gravando", scheduled_date: "2026-12-20" }),
    ], 4, hoje);
    expect(r.publicados).toBe(1);
    expect(r.marcados).toBe(1);
    expect(r.faltam).toBe(3);
    expect(r.semDia).toBe(2);
    expect(r.atrasados.map((p) => p.id)).toEqual(["velho"]);
    expect(r.proximo?.id).toBe("m");
    expect(r.dias.filter((d) => d.buraco).map((d) => d.dia)).toEqual(["2026-12-29", "2026-12-30", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(fraseDaSemana(r)).toBe("Faltam 3 posts até domingo. 2 ainda sem dia.");
  });
  it("meta batida não mostra buraco", () => {
    const r = resumoDaSemana([post({ id: "p", status: "publicado", published_at: "2026-12-29T12:00:00Z" })], 1, hoje);
    expect(r.faltam).toBe(0);
    expect(r.dias.some((d) => d.buraco)).toBe(false);
    expect(fraseDaSemana(r)).toMatch(/batida/);
    expect(proximaAcao(r, hoje)).toEqual({ tipo: "adiantar", rotulo: "Adiantar a próxima semana", dia: "2027-01-04" });
  });
  it("publicado no domingo à noite entra na semana certa", () => {
    // domingo 27/12 22:30 BRT: semana anterior, não a de hoje.
    const r = resumoDaSemana([post({ id: "p", status: "publicado", published_at: "2026-12-28T01:30:00Z" })], 1, hoje);
    expect(r.publicados).toBe(0);
  });
  it("atraso com mais de 14 dias não vira o próximo passo; o mais recente vem primeiro", () => {
    const r = resumoDaSemana([
      post({ id: "antigo", scheduled_date: "2026-10-01" }),
      post({ id: "a", scheduled_date: "2026-12-20" }),
      post({ id: "b", scheduled_date: "2026-12-26" }),
      post({ id: "limite", scheduled_date: "2026-12-15" }),
    ], 1, hoje);
    expect(r.atrasados.map((p) => p.id)).toEqual(["b", "a", "limite"]);
    expect(proximaAcao(r, hoje)).toMatchObject({ tipo: "atrasado", dia: "2026-12-26", rotulo: "Remarcar 3 posts atrasados" });
  });
  it("próxima ação: atrasado vem antes, depois ideia, depois abrir o próximo", () => {
    const atrasado = resumoDaSemana([post({ id: "v", scheduled_date: "2026-12-27" })], 1, hoje);
    expect(proximaAcao(atrasado, hoje)).toMatchObject({ tipo: "atrasado", dia: "2026-12-27", rotulo: "Remarcar 1 post atrasado" });
    expect(proximaAcao(resumoDaSemana([], 2, hoje), hoje).tipo).toBe("ideia");
    const marcado = resumoDaSemana([post({ id: "m", scheduled_date: "2026-12-30" })], 1, hoje);
    expect(proximaAcao(marcado, hoje)).toEqual({ tipo: "abrir", rotulo: "Abrir o post de amanhã", postId: "m" });
    expect(fraseDaSemana(marcado)).toBe("Falta 1 post até domingo. Já tem dia marcado.");
  });
});

describe("marcaDoPost", () => {
  const hoje = "2026-12-29";
  it("ordem: publicado, atrasado, aprovação, sem mídia, agendado, produção", () => {
    expect(marcaDoPost(post({ id: "1", status: "publicado" }), false, hoje)).toBe("publicado");
    expect(marcaDoPost(post({ id: "2", status: "agendado", scheduled_date: "2026-12-28" }), true, hoje)).toBe("atrasado");
    expect(marcaDoPost(post({ id: "3", status: "agendado", scheduled_date: "2026-12-30", approval_status: "pendente" }), true, hoje)).toBe("aprovacao");
    expect(marcaDoPost(post({ id: "4", status: "agendado", scheduled_date: "2026-12-30" }), false, hoje)).toBe("semmidia");
    expect(marcaDoPost(post({ id: "5", status: "agendado", scheduled_date: "2026-12-30" }), true, hoje)).toBe("agendado");
    expect(marcaDoPost(post({ id: "6", status: "roteiro", scheduled_date: "2027-01-10" }), false, hoje)).toBe("producao");
  });
});

describe("sequência e sugestões", () => {
  it("próximo marco", () => {
    expect(proximoMarco(0)).toEqual({ marco: 3, faltam: 3 });
    expect(proximoMarco(7)).toEqual({ marco: 14, faltam: 7 });
    expect(proximoMarco(30)).toEqual({ marco: null, faltam: 0 });
  });
  const semanas = (totais: number[], meta: number): SemanaSeq[] =>
    totais.map((total, i) => ({ inicio: `s${i}`, total, batida: total >= meta, atual: i === totais.length - 1 }));
  it("sugere baixar quando não bate há 4 semanas mas publica", () => {
    expect(sugestaoDeMeta(semanas([1, 2, 1, 2, 0], 4), 4)).toEqual({ nova: 2, motivo: "baixar", media: 1.5 });
  });
  it("não sugere pra quem não publicou nada nem pra quem tem pouco histórico", () => {
    expect(sugestaoDeMeta(semanas([0, 0, 0, 0, 0], 3), 3)).toBeNull();
    expect(sugestaoDeMeta(semanas([1, 1, 0], 3), 3)).toBeNull();
  });
  it("sugere subir com folga nas 4 e ignora a semana aberta", () => {
    expect(sugestaoDeMeta(semanas([4, 3, 5, 3, 0], 2), 2)).toEqual({ nova: 3, motivo: "subir", media: 3.8 });
    expect(sugestaoDeMeta(semanas([2, 3, 2, 2, 9], 2), 2)).toBeNull();
  });
  it("número redondo e dado fresco", () => {
    expect(proximoNumeroRedondo(320)).toBe(500);
    expect(proximoNumeroRedondo(4820)).toBe(5000);
    expect(proximoNumeroRedondo(5000)).toBe(6000);
    expect(proximoNumeroRedondo(12300)).toBe(15000);
    expect(dadoFresco("2026-12-27", "2026-12-29")).toBe(true);
    expect(dadoFresco("2026-12-20", "2026-12-29")).toBe(false);
    expect(dadoFresco(null, "2026-12-29")).toBe(false);
  });
});

describe("filtros", () => {
  const lista = [
    post({ id: "1", format: "Reels", platform: "instagram", scheduled_date: "2026-12-30" }),
    post({ id: "2", format: "reel", platform: "instagram", scheduled_date: "2026-12-30" }),
    post({ id: "3", format: "video", platform: "tiktok", scheduled_date: "2026-12-31" }),
    post({ id: "4", format: "live", platform: "youtube" }),
  ];
  it("junta variações do mesmo formato e ignora post sem dia", () => {
    expect(opcoesDeFiltro(lista)).toEqual({ formatos: ["reels", "video"], redes: ["instagram", "tiktok"] });
  });
  it("filtra por formato e rede", () => {
    expect(lista.filter((p) => passaNoFiltro(p, { formato: "reels", rede: null })).map((p) => p.id)).toEqual(["1", "2"]);
    expect(lista.filter((p) => passaNoFiltro(p, { formato: null, rede: "tiktok" })).map((p) => p.id)).toEqual(["3"]);
  });
});
