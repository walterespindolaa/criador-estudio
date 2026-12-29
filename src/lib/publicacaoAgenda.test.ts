import { describe, expect, it } from "vitest";
import {
  acoesDoPost, aprovadoSemAgendar, elegivelProLote, instanteDoPost, quandoSai, redesDoFormato, selosDoCard, situacaoDoPost,
  type PostDaFila,
} from "./publicacaoAgenda";

// Walter, 29/12/2026: publicar pela agenda. As regras da tela têm que bater
// com as do banco (ig_conferir_publicacao e agendar_publicacao_rede).
const AGORA = new Date("2027-01-05T12:00:00-03:00").getTime();
const conectado = { pode_publicar: true, motivo: null, username: "cliente" };
const vencido = { pode_publicar: false, motivo: "A conexão com o Instagram venceu. Reconecte.", username: "cliente" };
const aprovado: PostDaFila = { approval_status: "aprovado", scheduled_date: "2027-01-06", scheduled_time: "14:30", format: "reels" };
const o = { cx: conectado, midias: 1, agora: AGORA };

describe("instanteDoPost", () => {
  it("usa o horário de Brasília e 09:00 quando não tem hora", () => {
    expect(instanteDoPost("2027-01-06", "14:30:00")).toBe(new Date("2027-01-06T17:30:00Z").getTime());
    expect(instanteDoPost("2027-01-06", null)).toBe(new Date("2027-01-06T12:00:00Z").getTime());
    expect(instanteDoPost(null, "10:00")).toBeNull();
  });
});

describe("acoesDoPost", () => {
  it("aprovado, conectado, com mídia e data futura: agenda e publica agora", () => {
    const a = acoesDoPost(aprovado, o);
    expect(a.situacao).toBe("pronto");
    expect(a).toMatchObject({ agendar: true, publicarAgora: true, tirarDaFila: false, bloqueio: null });
  });

  it("cliente não aprovou: não agenda, oferece pedir aprovação e publicar com motivo", () => {
    const a = acoesDoPost({ ...aprovado, approval_status: "em_producao" }, o);
    expect(a.situacao).toBe("aguardando");
    expect(a).toMatchObject({ agendar: false, publicarAgora: false, semAprovacao: true, pedirAprovacao: true });
    expect(a.bloqueio?.conserto).toBe("pedir_aprovacao");
  });

  it("já está com o cliente (pendente): não pede de novo", () => {
    const a = acoesDoPost({ ...aprovado, approval_status: "pendente" }, o);
    expect(a.pedirAprovacao).toBe(false);
    expect(a.semAprovacao).toBe(true);
    expect(a.bloqueio?.conserto).toBeNull();
  });

  it("liberado sem aprovação (motivo gravado) conta como pronto", () => {
    expect(acoesDoPost({ ...aprovado, approval_status: "pendente", publish_sem_aprovacao_motivo: "urgente" }, o).agendar).toBe(true);
  });

  it("sem conexão ou conexão vencida: trava com o motivo do servidor e o conserto de conectar", () => {
    const a = acoesDoPost(aprovado, { ...o, cx: vencido });
    expect(a).toMatchObject({ agendar: false, publicarAgora: false });
    expect(a.bloqueio).toEqual({ motivo: vencido.motivo, conserto: "conectar_instagram" });
    expect(acoesDoPost(aprovado, { ...o, cx: null }).bloqueio?.conserto).toBe("conectar_instagram");
  });

  it("conexão ainda carregando não trava (o banco confere na hora)", () => {
    expect(acoesDoPost(aprovado, { midias: 1, agora: AGORA }).agendar).toBe(true);
  });

  it("sem mídia: trava com o conserto de anexar", () => {
    const a = acoesDoPost(aprovado, { ...o, midias: 0 });
    expect(a).toMatchObject({ agendar: false, publicarAgora: false });
    expect(a.bloqueio?.conserto).toBe("anexar_midia");
  });

  it("sem data: só publica agora", () => {
    const a = acoesDoPost({ ...aprovado, scheduled_date: null }, o);
    expect(a).toMatchObject({ agendar: false, publicarAgora: true });
    expect(a.bloqueio?.conserto).toBe("definir_data");
  });

  it("data que já passou: só publica agora (mesma folga de 2 minutos do banco)", () => {
    const a = acoesDoPost({ ...aprovado, scheduled_date: "2027-01-05", scheduled_time: "11:00" }, o);
    expect(a).toMatchObject({ agendar: false, publicarAgora: true });
    expect(a.bloqueio?.conserto).toBe("mudar_data");
    expect(acoesDoPost({ ...aprovado, scheduled_date: "2027-01-05", scheduled_time: "11:59" }, o).agendar).toBe(true);
  });

  it("agendado: tira da fila e publica agora, não agenda de novo", () => {
    const a = acoesDoPost({ ...aprovado, publish_status: "na_fila", auto_publish: true, publicar_em: "2027-01-06T17:30:00Z" }, o);
    expect(a.situacao).toBe("agendado");
    expect(a).toMatchObject({ agendar: false, tirarDaFila: true, publicarAgora: true });
  });

  it("horário vencido e ainda na fila: está saindo, nenhum botão (não publica duas vezes)", () => {
    const a = acoesDoPost({ ...aprovado, publish_status: "na_fila", auto_publish: true, publicar_em: "2027-01-05T14:00:00Z" }, o);
    expect(a.situacao).toBe("saindo");
    expect(a).toMatchObject({ agendar: false, publicarAgora: false, tirarDaFila: false, tentarDeNovo: false });
  });

  it("publicando ou publicado: nenhuma ação", () => {
    for (const st of ["publicando", "publicado"]) {
      expect(acoesDoPost({ ...aprovado, publish_status: st }, o)).toMatchObject({ agendar: false, publicarAgora: false, tirarDaFila: false, tentarDeNovo: false });
    }
  });

  it("erro: tenta de novo e tira da fila", () => {
    const a = acoesDoPost({ ...aprovado, publish_status: "erro", publish_error: "Vídeo recusado" }, o);
    expect(a).toMatchObject({ tentarDeNovo: true, tirarDaFila: true, agendar: false });
    expect(acoesDoPost({ ...aprovado, publish_status: "erro" }, { ...o, cx: vencido }).tentarDeNovo).toBe(false);
  });

  it("postado na mão, pelo celular ou arquivado: nada sai pelo Cria", () => {
    expect(acoesDoPost({ ...aprovado, approval_status: "postado" }, o).bloqueio?.motivo).toMatch(/postado/);
    expect(acoesDoPost({ ...aprovado, ig_opcoes: { pelo_celular: true } }, o)).toMatchObject({ agendar: false, publicarAgora: false });
    expect(acoesDoPost({ ...aprovado, approval_status: "arquivado" }, o).situacao).toBe("arquivado");
  });

  it("equipe só de ver: enxerga e não age", () => {
    const a = acoesDoPost(aprovado, { ...o, soVer: true });
    expect(a).toMatchObject({ agendar: false, publicarAgora: false, tirarDaFila: false, pedirAprovacao: false });
    expect(a.bloqueio?.motivo).toMatch(/só pra ver/);
  });
});

describe("situacaoDoPost", () => {
  it("vídeo processando conta como saindo", () => {
    expect(situacaoDoPost({ publish_status: "na_fila", auto_publish: true, publicar_em: "2027-01-06T17:30:00Z", publish_error: "Instagram processando o vídeo" }, conectado, AGORA)).toBe("saindo");
  });
});

describe("redesDoFormato", () => {
  it("story só no Instagram", () => {
    const r = redesDoFormato("story");
    expect(r.instagram.ok).toBe(true);
    expect([r.linkedin.ok, r.youtube.ok, r.tiktok.ok]).toEqual([false, false, false]);
    expect(r.tiktok.motivo).toBe("Story só sai no Instagram.");
  });
  it("carrossel e foto: Instagram e LinkedIn; TikTok e YouTube pedem vídeo", () => {
    const r = redesDoFormato("carrossel");
    expect([r.instagram.ok, r.linkedin.ok, r.youtube.ok, r.tiktok.ok]).toEqual([true, true, false, false]);
    expect(r.youtube.motivo).toBe("O YouTube só recebe vídeo.");
  });
  it("reels vai pras quatro", () => {
    expect(Object.values(redesDoFormato("Reels")).every((x) => x.ok)).toBe(true);
  });
  it("a mídia contada vence o formato do card", () => {
    expect(redesDoFormato("reels", { fotos: 2, videos: 0 }).tiktok.ok).toBe(false);
    expect(redesDoFormato("carrossel", { fotos: 0, videos: 1 }).youtube.ok).toBe(true);
  });
});

describe("selosDoCard", () => {
  it("agendado mostra a hora de Brasília", () => {
    const [s] = selosDoCard({ publish_status: "na_fila", auto_publish: true, publicar_em: "2027-01-06T17:30:00Z" }, [], AGORA);
    expect(s).toMatchObject({ rede: "instagram", txt: "Agendado 14:30", tom: "agendado" });
  });
  it("sem a hora carregada usa a hora do post", () => {
    expect(selosDoCard({ publish_status: "na_fila", auto_publish: true, scheduled_time: "09:15:00" }, [], AGORA)[0].txt).toBe("Agendado 09:15");
  });
  it("hora vencida vira Na fila", () => {
    expect(selosDoCard({ publish_status: "na_fila", auto_publish: true, publicar_em: "2027-01-05T14:00:00Z" }, [], AGORA)[0]).toMatchObject({ txt: "Na fila", tom: "saindo" });
  });
  it("publicado leva o link; erro leva o motivo", () => {
    expect(selosDoCard({ publish_status: "publicado", ig_permalink: "https://instagram.com/p/x" })[0]).toMatchObject({ txt: "Publicado", link: "https://instagram.com/p/x" });
    expect(selosDoCard({ publish_status: "erro", publish_error: "Vídeo recusado" })[0]).toMatchObject({ txt: "Não saiu", tom: "erro", motivo: "Vídeo recusado" });
  });
  it("outras redes entram depois do Instagram; cancelado e rascunho não aparecem", () => {
    const l = selosDoCard({ publish_status: "publicado" }, [
      { rede: "youtube", status: "na_fila" }, { rede: "tiktok", status: "erro", erro: "Conta privada" },
      { rede: "linkedin", status: "publicado", permalink: "https://lnkd.in/x" }, { rede: "tiktok", status: "cancelado" }, { rede: "youtube", status: "rascunho" },
    ]);
    expect(l.map((s) => s.txt)).toEqual(["Publicado", "YouTube agendado", "TikTok não saiu", "LinkedIn publicado"]);
    expect(l[2].motivo).toBe("Conta privada");
    expect(l[3].link).toBe("https://lnkd.in/x");
  });
  it("post sem publicação não tem selo", () => {
    expect(selosDoCard(aprovado)).toEqual([]);
  });
});

describe("aprovadoSemAgendar", () => {
  it("aprovado e fora de qualquer fila entra", () => {
    expect(aprovadoSemAgendar(aprovado)).toBe(true);
    expect(aprovadoSemAgendar(aprovado, [{ rede: "youtube", status: "cancelado" }, { rede: "tiktok", status: "erro" }])).toBe(true);
  });
  it("não aprovado, já na fila, pelo celular ou agendado em outra rede fica de fora", () => {
    expect(aprovadoSemAgendar({ ...aprovado, approval_status: "pendente" })).toBe(false);
    expect(aprovadoSemAgendar({ ...aprovado, publish_status: "na_fila" })).toBe(false);
    expect(aprovadoSemAgendar({ ...aprovado, publish_status: "erro" })).toBe(false);
    expect(aprovadoSemAgendar({ ...aprovado, ig_opcoes: { musica_celular: true } })).toBe(false);
    expect(aprovadoSemAgendar(aprovado, [{ rede: "linkedin", status: "na_fila" }])).toBe(false);
  });
});

describe("elegivelProLote", () => {
  it("só entra o que agenda de verdade, com a conexão confirmada", () => {
    expect(elegivelProLote(aprovado, o)).toEqual({ ok: true, motivo: null });
    expect(elegivelProLote(aprovado, { midias: 1, agora: AGORA }).ok).toBe(false);
    expect(elegivelProLote(aprovado, { ...o, cx: vencido })).toEqual({ ok: false, motivo: vencido.motivo });
    expect(elegivelProLote({ ...aprovado, scheduled_time: "11:00", scheduled_date: "2027-01-05" }, o).motivo).toMatch(/já passaram/);
    expect(elegivelProLote(aprovado, { ...o, midias: 0 }).motivo).toMatch(/mídia/);
    expect(elegivelProLote({ ...aprovado, approval_status: "pendente" }, o).ok).toBe(false);
  });
});

describe("quandoSai", () => {
  it("escreve o dia e a hora", () => {
    expect(quandoSai("2027-01-06", "14:30:00")).toBe("qua, 06/01 às 14:30");
    expect(quandoSai(null, null)).toBe("sem data");
  });
});
