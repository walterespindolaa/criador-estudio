import { beforeEach, describe, expect, it } from "vitest";
import {
  CARENCIA_FALHA_MS, TETO_ACOMPANHAR_MS, avaliarPublicacao, disparoEmCurso, liberarDisparo, limparDisparos,
  podeTentarDeNovo, reservarDisparo, textoEspera, type ContextoAcompanhar, type LinhaPublicacao,
} from "./publicarSegundoPlano";

// Walter, 31/12/2026: publicar agora não prende mais a tela. Estes testes
// seguram as duas coisas que não podem quebrar: um toque = um pedido, e a tela
// só diz "publicado" ou "não saiu" quando o banco mostra isso.

const base: ContextoAcompanhar = {
  inicioAntes: "2026-12-31T10:00:00Z", viuPublicando: false, resposta: null,
  falhouHaMs: null, roboAssume: false, decorridoMs: 5_000,
};
const linha = (st: string | null, extra: Partial<LinhaPublicacao> = {}): LinhaPublicacao => ({
  publish_status: st, publish_error: null, publish_started_at: "2026-12-31T10:00:00Z", ig_permalink: null, ...extra,
});
const NOVO = "2026-12-31T10:05:00Z";

describe("trava do aparelho contra toque duplo", () => {
  beforeEach(() => limparDisparos());

  it("o segundo toque no mesmo post não passa", () => {
    expect(reservarDisparo("a")).toBe(true);
    expect(reservarDisparo("a")).toBe(false);
    expect(reservarDisparo("a")).toBe(false);
    expect(disparoEmCurso("a")).toBe(true);
  });
  it("posts diferentes não se travam", () => {
    expect(reservarDisparo("a")).toBe(true);
    expect(reservarDisparo("b")).toBe(true);
  });
  it("só libera depois que o acompanhamento termina", () => {
    reservarDisparo("a");
    liberarDisparo("a");
    expect(disparoEmCurso("a")).toBe(false);
    expect(reservarDisparo("a")).toBe(true);
  });
  it("sem post, nada em curso", () => {
    expect(disparoEmCurso(null)).toBe(false);
    expect(disparoEmCurso(undefined)).toBe(false);
  });
});

describe("avaliarPublicacao", () => {
  it("publicado no banco encerra com o link", () => {
    expect(avaliarPublicacao(linha("publicado", { ig_permalink: "https://instagram.com/p/x" }), base))
      .toEqual({ fim: true, tipo: "publicado", permalink: "https://instagram.com/p/x" });
  });
  it("publicando segue esperando", () => {
    expect(avaliarPublicacao(linha("publicando", { publish_started_at: NOVO }), base)).toEqual({ fim: false });
  });
  it("publicando por tempo demais larga pro sino, sem dizer que deu erro", () => {
    const d = avaliarPublicacao(linha("publicando"), { ...base, decorridoMs: TETO_ACOMPANHAR_MS + 1 });
    expect(d).toMatchObject({ fim: true, tipo: "demorando" });
  });

  it("erro antigo (de antes do toque) NÃO é o resultado deste toque", () => {
    // Tentar de novo num post em erro: nos primeiros segundos o banco ainda mostra o erro velho.
    expect(avaliarPublicacao(linha("erro", { publish_error: "erro velho" }), base)).toEqual({ fim: false });
  });
  it("erro depois que a tentativa começou encerra com a mensagem do banco", () => {
    const d = avaliarPublicacao(linha("erro", { publish_error: "A legenda tem 2300 caracteres.", publish_started_at: NOVO }), base);
    expect(d).toEqual({ fim: true, tipo: "erro", mensagem: "A legenda tem 2300 caracteres." });
  });
  it("erro depois de ter visto publicando também encerra (robô pegou antes do retrato)", () => {
    const d = avaliarPublicacao(linha("erro", { publish_error: "x" }), { ...base, viuPublicando: true });
    expect(d).toMatchObject({ fim: true, tipo: "erro", mensagem: "x" });
  });
  it("voltou pra fila depois de começar: o Cria tenta sozinho, não é erro", () => {
    const d = avaliarPublicacao(linha("na_fila", { publish_started_at: NOVO, publish_error: "O Instagram ainda está processando o carrossel. Tente de novo em alguns minutos." }), base);
    expect(d).toEqual({ fim: true, tipo: "aguardando", mensagem: "O Instagram ainda está processando o carrossel. O Cria tenta de novo sozinho." });
  });

  it("resposta de erro antes da trava (sem permissão) encerra", () => {
    const d = avaliarPublicacao(linha(null), { ...base, resposta: { error: "sem permissão para este post" } });
    expect(d).toEqual({ fim: true, tipo: "erro", mensagem: "sem permissão para este post" });
  });
  it("resposta ocupado: outro pedido já está publicando", () => {
    const d = avaliarPublicacao(linha("na_fila"), { ...base, resposta: { estado: "ocupado", mensagem: "Este post já está sendo publicado." } });
    expect(d).toMatchObject({ fim: true, tipo: "ocupado" });
  });
  it("resposta 'iniciado' (segundo plano) não encerra: espera o banco", () => {
    expect(avaliarPublicacao(linha("na_fila"), { ...base, resposta: { estado: "iniciado" } })).toEqual({ fim: false });
  });
  it("resposta 'publicado' sozinha não encerra: quem confirma é o banco", () => {
    expect(avaliarPublicacao(linha("na_fila"), { ...base, resposta: { estado: "publicado" } })).toEqual({ fim: false });
  });

  it("chamada caiu: espera a carência antes de dizer que não chegou", () => {
    expect(avaliarPublicacao(linha("erro"), { ...base, falhouHaMs: CARENCIA_FALHA_MS - 1 })).toEqual({ fim: false });
    expect(avaliarPublicacao(linha("erro"), { ...base, falhouHaMs: CARENCIA_FALHA_MS })).toMatchObject({ fim: true, tipo: "nao_iniciou" });
  });
  it("chamada caiu mas o pedido chegou: segue pelo banco", () => {
    expect(avaliarPublicacao(linha("publicando", { publish_started_at: NOVO }), { ...base, falhouHaMs: 60_000 })).toEqual({ fim: false });
    expect(avaliarPublicacao(linha("publicado", { publish_started_at: NOVO }), { ...base, falhouHaMs: 60_000 })).toMatchObject({ tipo: "publicado" });
  });
  it("chamada caiu com o post na fila vencida: o robô assume, segue esperando", () => {
    expect(avaliarPublicacao(linha("na_fila"), { ...base, falhouHaMs: 60_000, roboAssume: true })).toEqual({ fim: false });
  });
  it("chamada caiu e o robô não assume (post agendado pra depois): avisa que não saiu", () => {
    expect(avaliarPublicacao(linha("na_fila"), { ...base, falhouHaMs: 60_000, roboAssume: false })).toMatchObject({ fim: true, tipo: "nao_iniciou" });
  });
  it("nunca começou e passou do teto: larga pro sino", () => {
    expect(avaliarPublicacao(linha("na_fila"), { ...base, roboAssume: true, decorridoMs: TETO_ACOMPANHAR_MS + 1 })).toMatchObject({ fim: true, tipo: "demorando" });
  });
  it("post sumiu (linha nula) não quebra", () => {
    expect(avaliarPublicacao(null, base)).toEqual({ fim: false });
  });
});

describe("textos", () => {
  it("espera por formato, em uma linha", () => {
    expect(textoEspera("foto")).toMatch(/20 segundos/);
    expect(textoEspera("carrossel")).toMatch(/1 ou 2 minutos/);
    expect(textoEspera("reels")).toMatch(/Reels.*1 ou 2 minutos/);
    expect(textoEspera(null)).toMatch(/Instagram processa/);
  });
  it("tentar de novo só em erro passageiro", () => {
    expect(podeTentarDeNovo("O Instagram demorou demais processando o carrossel. Tente de novo.")).toBe(true);
    expect(podeTentarDeNovo("Sem conexão: o pedido não chegou e nada foi publicado.")).toBe(true);
    expect(podeTentarDeNovo("O cliente ainda não aprovou este post.")).toBe(false);
    expect(podeTentarDeNovo(null)).toBe(false);
  });
  it("NUNCA oferece repetir quando não deu pra confirmar se saiu (defeito de 29/12)", () => {
    expect(podeTentarDeNovo("O Instagram devolveu erro e não deu pra confirmar se o post saiu. O Cria parou pra não publicar repetido. Confira o perfil: se não saiu, publique de novo.")).toBe(false);
  });
});
