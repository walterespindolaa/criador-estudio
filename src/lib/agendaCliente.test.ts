import { describe, expect, it } from "vitest";
import { ehImagemArquivo, ehVideoArquivo, motivoNaoMover, naoSaiu, segundaDe, semanasDoIntervalo, semanasQueCobrem, somaDias, ultimoDoMes } from "./agendaCliente";

const base = { scheduled_date: "2026-12-10", scheduled_time: "11:30" };

describe("agenda do cliente", () => {
  it("a semana começa na segunda, inclusive quando o dia é domingo", () => {
    expect(segundaDe("2026-12-20")).toBe("2026-12-14");
    expect(segundaDe("2026-12-14")).toBe("2026-12-14");
    expect(somaDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(ultimoDoMes("2028-02-10")).toBe("2028-02-29");
  });
  it("o mês inteiro cabe nas semanas que o cobrem", () => {
    const s = semanasDoIntervalo("2026-12-01", "2026-12-31");
    expect(s).toHaveLength(5);
    expect(s[0][0]).toBe("2026-11-30");
    expect(s[4][6]).toBe("2027-01-03");
  });
  it("o link dos marcados cobre as semanas inteiras deles", () => {
    expect(semanasQueCobrem(["2026-12-24", null, "2026-12-16"])).toEqual(["2026-12-14", "2026-12-27"]);
    expect(semanasQueCobrem([null])).toBeNull();
  });
  it("reconhece foto e vídeo do celular mesmo sem tipo", () => {
    expect(ehImagemArquivo({ type: "", name: "IMG_1.HEIC" })).toBe(true);
    expect(ehVideoArquivo({ type: "", name: "IMG_2.MOV" })).toBe(true);
    expect(ehImagemArquivo({ type: "application/pdf", name: "a.pdf" })).toBe(false);
  });
  it("só conta como não saiu o que passou e não foi publicado", () => {
    expect(naoSaiu({ ...base, approval_status: "aprovado" }, "2026-12-14")).toBe(true);
    expect(naoSaiu({ ...base, approval_status: "postado" }, "2026-12-14")).toBe(false);
    expect(naoSaiu({ ...base, approval_status: "aprovado" }, "2026-12-10")).toBe(false);
    expect(naoSaiu({ ...base, approval_status: "arquivado" }, "2026-12-14")).toBe(false);
  });
  it("agendado pra sair sozinho não vai pro passado", () => {
    const fila = { ...base, publish_status: "na_fila", auto_publish: true };
    expect(motivoNaoMover(fila, "2026-12-13", "2026-12-14", "09:00")).toMatch(/já passou/);
    expect(motivoNaoMover(fila, "2026-12-14", "2026-12-14", "12:00")).toMatch(/já passou/);
    expect(motivoNaoMover(fila, "2026-12-14", "2026-12-14", "09:00")).toBeNull();
    expect(motivoNaoMover({ ...base, approval_status: "aprovado" }, "2026-12-01", "2026-12-14")).toBeNull();
    expect(motivoNaoMover({ ...base, approval_status: "postado" }, "2026-12-20", "2026-12-14")).toMatch(/publicado/);
  });
});
