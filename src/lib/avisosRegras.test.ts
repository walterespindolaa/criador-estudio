import { describe, expect, it } from "vitest";
import {
  blocoDoPagamento, chaveDoAviso, diaNoFuso, diasSemAbrir, etapaDaVolta, etapaDoTeste, horaEmSilencio, horaNoFuso,
  papelDaConta, textoDaVolta, textoDoPagamento, textoDoResumoDaSemana, textoDoTeste, viraPushAgora,
  ETAPAS_DA_VOLTA, type Papel,
} from "../../supabase/functions/_shared/avisos-regras";

/* Regras dos avisos (Walter, 29/12/2026): quando cada aviso de retorno dispara,
   o texto de cada um, a chave que impede o envio em dobro e o silêncio. */

const DIA = 86_400_000;
const AGORA = Date.parse("2026-12-29T12:00:00Z"); // 9h em Brasília
const PAPEIS: Papel[] = ["criador", "social", "parceiro"];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const TRAVESSAO = "\u2014";

describe("papel da conta", () => {
  it("manager é social mídia, parceiro é parceiro, o resto é criador", () => {
    expect(papelDaConta("manager")).toBe("social");
    expect(papelDaConta("parceiro")).toBe("parceiro");
    expect(papelDaConta("creator")).toBe("criador");
    expect(papelDaConta(null)).toBe("criador");
  });
});

describe("volta em três etapas", () => {
  it("conta os dias inteiros sem abrir", () => {
    expect(diasSemAbrir(new Date(AGORA - 3 * DIA - 1000).toISOString(), AGORA)).toBe(3);
    expect(diasSemAbrir(new Date(AGORA - 2 * DIA - 23 * 3_600_000).toISOString(), AGORA)).toBe(2);
    expect(diasSemAbrir(null, AGORA)).toBeNull();
    expect(diasSemAbrir("não é data", AGORA)).toBeNull();
  });

  it("dispara só em 3, 7 e 14 dias, com um dia de folga pra rodada perdida", () => {
    const disparos = Array.from({ length: 40 }, (_, d) => etapaDaVolta(d));
    expect(disparos.map((e, d) => (e ? `${d}:${e}` : null)).filter(Boolean))
      .toEqual(["3:3", "4:3", "7:7", "8:7", "14:14", "15:14"]);
    expect(etapaDaVolta(null)).toBeNull();
  });

  it("para depois dos 14 dias: nada em 16, 30 ou 90", () => {
    for (const d of [16, 21, 30, 60, 90, 365]) expect(etapaDaVolta(d)).toBeNull();
  });

  it("cada etapa tem um texto diferente em cada papel", () => {
    for (const papel of PAPEIS) {
      const titulos = ETAPAS_DA_VOLTA.map((e) => textoDaVolta(e, papel).title);
      const textos = ETAPAS_DA_VOLTA.map((e) => textoDaVolta(e, papel).description);
      expect(new Set(titulos).size).toBe(3);
      expect(new Set(textos).size).toBe(3);
    }
  });

  it("o link de cada papel abre a área dele", () => {
    for (const e of ETAPAS_DA_VOLTA) {
      expect(textoDaVolta(e, "criador").link.startsWith("/app")).toBe(true);
      expect(textoDaVolta(e, "social").link.startsWith("/socialmidia")).toBe(true);
      expect(textoDaVolta(e, "parceiro").link).toBe("/socialmidia/demandas");
    }
  });

  it("na etapa de 3 dias cita o que está esperando, com singular e plural", () => {
    expect(textoDaVolta(3, "criador", { prontos: 1 }).title).toBe("1 post pronto esperando você");
    expect(textoDaVolta(3, "criador", { prontos: 4 }).title).toBe("4 posts prontos esperando você");
    expect(textoDaVolta(3, "criador").title).toBe("Seu próximo post começa com uma ideia");
    const social = textoDaVolta(3, "social", { aprovacoes: 2 });
    expect(social.title).toBe("2 posts esperam o cliente aprovar");
    expect(social.link).toBe("/socialmidia/aprovacoes");
    expect(textoDaVolta(3, "parceiro", { demandas: 1 }).title).toBe("1 demanda aberta na sua fila");
  });
});

describe("teste acabando", () => {
  it("dia 5 quando faltam até 2 dias, dia 7 no último dia, nada fora disso", () => {
    expect(etapaDoTeste(new Date(AGORA + 3 * DIA).toISOString(), AGORA)).toBeNull();
    expect(etapaDoTeste(new Date(AGORA + 2 * DIA).toISOString(), AGORA)).toBe("d5");
    expect(etapaDoTeste(new Date(AGORA + DIA + 1).toISOString(), AGORA)).toBe("d5");
    expect(etapaDoTeste(new Date(AGORA + DIA).toISOString(), AGORA)).toBe("d7");
    expect(etapaDoTeste(new Date(AGORA + 3_600_000).toISOString(), AGORA)).toBe("d7");
    expect(etapaDoTeste(new Date(AGORA - 1).toISOString(), AGORA)).toBeNull();
    expect(etapaDoTeste(null, AGORA)).toBeNull();
  });

  it("um robô por dia pega cada etapa uma vez só ao longo do teste", () => {
    const fim = new Date(AGORA + 6.5 * DIA).toISOString();
    const etapas = Array.from({ length: 9 }, (_, i) => etapaDoTeste(fim, AGORA + i * DIA)).filter(Boolean);
    expect(etapas).toEqual(["d5", "d7"]);
  });

  it("criador vai pra tela de assinar e social mídia pros módulos", () => {
    expect(textoDoTeste("d5", "criador").link).toBe("/app/assinar");
    expect(textoDoTeste("d7", "social").link).toBe("/app/modulos");
    expect(textoDoTeste("d5", "criador").title).not.toBe(textoDoTeste("d7", "criador").title);
  });
});

describe("pagamento recusado", () => {
  it("o bloco muda a cada 3 dias, então o aviso repete de 3 em 3", () => {
    const blocos = Array.from({ length: 7 }, (_, i) => blocoDoPagamento(AGORA + i * DIA));
    expect(new Set(blocos).size).toBe(3);
    expect(blocoDoPagamento(AGORA)).toBe(blocoDoPagamento(AGORA + 3_600_000));
  });

  it("leva pras configurações de cada papel", () => {
    expect(textoDoPagamento("criador").link).toBe("/app/configuracoes");
    expect(textoDoPagamento("social").link).toBe("/socialmidia/configuracoes");
  });
});

describe("resumo da semana", () => {
  it("semana vazia não gera aviso", () => {
    expect(textoDoResumoDaSemana("criador", { publicados: 0, marcados: 0 })).toBeNull();
    expect(textoDoResumoDaSemana("social", { publicados: 0, marcados: 0, aprovacoes: 0 })).toBeNull();
  });

  it("conta o que saiu e o que está marcado, com singular e plural", () => {
    expect(textoDoResumoDaSemana("criador", { publicados: 1, marcados: 3 })?.description)
      .toBe("1 post saiu na semana passada, 3 marcados pra esta.");
    expect(textoDoResumoDaSemana("criador", { publicados: 3, marcados: 0 })?.description)
      .toBe("3 posts saíram na semana passada, nenhum marcado pra esta. Marque o primeiro agora.");
  });

  it("aprovação pendente só entra no da social mídia", () => {
    const s = textoDoResumoDaSemana("social", { publicados: 2, marcados: 1, aprovacoes: 4 });
    expect(s?.title).toBe("A semana dos seus clientes");
    expect(s?.description).toContain("4 esperando aprovação");
    expect(s?.link).toBe("/socialmidia/criapost");
    expect(textoDoResumoDaSemana("criador", { publicados: 2, marcados: 1, aprovacoes: 4 })?.description).not.toContain("aprovação");
  });
});

describe("chave do aviso (não manda em dobro)", () => {
  it("mesmo tipo, mesmo dia e mesmo destino dão a mesma chave", () => {
    const a = chaveDoAviso("resumo_dia", "2026-12-29", "/app/criando");
    expect(chaveDoAviso("resumo_dia", "2026-12-29", "/app/criando")).toBe(a);
    expect(chaveDoAviso("resumo_dia", "2026-12-30", "/app/criando")).not.toBe(a);
    expect(chaveDoAviso("prazo_amanha", "2026-12-29", "/app/criando")).not.toBe(a);
  });

  it("pula partes vazias e não passa de 180 caracteres", () => {
    expect(chaveDoAviso("volte", 3, null, undefined, "")).toBe("volte:3");
    expect(chaveDoAviso("x", "a".repeat(400)).length).toBe(180);
  });

  it("a volta tem uma chave por etapa e por sumiço", () => {
    const sumiu = diaNoFuso(Date.parse("2026-12-26T02:00:00Z"));
    expect(sumiu).toBe("2026-12-25"); // 23h do dia 25 em Brasília
    expect(chaveDoAviso("volte", 3, sumiu)).toBe("volte:3:2026-12-25");
    expect(chaveDoAviso("volte", 7, sumiu)).not.toBe(chaveDoAviso("volte", 3, sumiu));
  });
});

describe("silêncio da noite", () => {
  it("das 22h às 7h é silêncio", () => {
    expect([21, 22, 23, 0, 3, 6, 7, 9].map(horaEmSilencio)).toEqual([false, true, true, true, true, true, false, false]);
  });

  it("lê a hora no fuso da pessoa, com Brasília de padrão", () => {
    const t = Date.parse("2026-12-29T01:30:00Z");
    expect(horaNoFuso(t)).toBe(22);
    expect(horaNoFuso(t, "Europe/Lisbon")).toBe(1);
    expect(horaNoFuso(t, "fuso/que-nao-existe")).toBe(22);
    expect(diaNoFuso(t)).toBe("2026-12-28");
    expect(diaNoFuso(t, "fuso/que-nao-existe")).toBe("2026-12-28");
  });

  it("aviso de rotina não vira push de noite; publicação, falha e cliente passam", () => {
    const noite = Date.parse("2026-12-29T02:00:00Z"); // 23h em Brasília
    const manha = Date.parse("2026-12-29T12:00:00Z"); // 9h em Brasília
    for (const tipo of ["volte", "resumo_dia", "meta_semana", "teste_acabando", "resumo_semana"]) {
      expect(viraPushAgora(tipo, noite)).toBe(false);
      expect(viraPushAgora(tipo, manha)).toBe(true);
    }
    for (const tipo of ["publicacao_falhou", "publicacao_instagram", "post_saiu", "cria_post", "lead"]) {
      expect(viraPushAgora(tipo, noite)).toBe(true);
    }
    // 9h em Brasília é 21h em Tóquio (ainda pode); 11h em Brasília já é 23h lá.
    expect(viraPushAgora("volte", manha, "Asia/Tokyo")).toBe(true);
    expect(viraPushAgora("volte", manha + 2 * 3_600_000, "Asia/Tokyo")).toBe(false);
  });
});

describe("texto dos avisos", () => {
  const todos = [
    ...PAPEIS.flatMap((p) => ETAPAS_DA_VOLTA.flatMap((e) => [textoDaVolta(e, p), textoDaVolta(e, p, { prontos: 2, aprovacoes: 2, demandas: 2 })])),
    ...PAPEIS.flatMap((p) => [textoDoTeste("d5", p), textoDoTeste("d7", p), textoDoPagamento(p)]),
    textoDoResumoDaSemana("criador", { publicados: 2, marcados: 2 })!,
    textoDoResumoDaSemana("social", { publicados: 2, marcados: 0, aprovacoes: 1 })!,
  ];

  it("curto, sem emoji, sem travessão, com link interno", () => {
    for (const t of todos) {
      expect(t.title.length).toBeLessThanOrEqual(50);
      expect(t.description.length).toBeLessThanOrEqual(120);
      expect(EMOJI.test(t.title + t.description)).toBe(false);
      expect((t.title + t.description).includes(TRAVESSAO)).toBe(false);
      expect(t.link.startsWith("/")).toBe(true);
      expect(t.title.endsWith("!")).toBe(false);
    }
  });
});
