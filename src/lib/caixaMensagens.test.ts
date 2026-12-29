import { describe, expect, it } from "vitest";
import {
  agenciasDaCaixa, filtrarCaixa, foiVista, juntarCaixa, pecasSemConversa, previaDaFala, quandoFoi, totalPraLer,
  type ConversaDaDemanda, type PropostaNaCaixa,
} from "./caixaMensagens";

const demanda = (v: Partial<ConversaDaDemanda>): ConversaDaDemanda => ({
  post_id: "p1", titulo: "Carrossel de dezembro", formato: "carrossel", producao_status: "em_producao", prazo_producao: null,
  agencia_id: "a1", agencia_nome: "Agência Um", cliente_nome: "Clínica", cliente_cor: null, cliente_logo: null,
  ultima_texto: "Pode subir a versão 2?", ultima_papel: "social_media", ultima_em: "2026-12-29T10:00:00Z", total: 3, nao_lidas: 1,
  ...v,
});
const proposta = (v: Partial<PropostaNaCaixa>): PropostaNaCaixa => ({
  id: "k1", outro_nome: "Marina", outro_foto: null, titulo: "Identidade visual", status: "aberta", minha_vez: false,
  atualizado_em: "2026-12-29T09:00:00Z", ultima_msg: "Oi, tudo bem?", nao_lidas: 0,
  ...v,
});

describe("previaDaFala", () => {
  it("troca imagem e link por etiqueta e junta em uma linha", () => {
    expect(previaDaFala("olha\n https://x.co/a.png  e https://drive.google.com/abc")).toBe("olha [imagem] e [link]");
  });
  it("fala vazia vira anexo", () => {
    expect(previaDaFala("   ")).toBe("[anexo]");
    expect(previaDaFala(null)).toBe("[anexo]");
  });
});

describe("quandoFoi", () => {
  const agora = new Date(2026, 11, 29, 15, 0, 0);
  it("fala o tempo como app de mensagem", () => {
    expect(quandoFoi(new Date(2026, 11, 29, 14, 59, 50).toISOString(), agora)).toBe("agora");
    expect(quandoFoi(new Date(2026, 11, 29, 14, 48, 0).toISOString(), agora)).toBe("12 min");
    expect(quandoFoi(new Date(2026, 11, 28, 22, 0, 0).toISOString(), agora)).toBe("ontem");
    expect(quandoFoi(new Date(2026, 11, 20, 9, 0, 0).toISOString(), agora)).toBe("20/12");
  });
  it("data inválida não quebra a lista", () => {
    expect(quandoFoi("nada", agora)).toBe("");
  });
});

describe("juntarCaixa", () => {
  it("mistura peça e Criakut, a mais recente em cima", () => {
    const fios = juntarCaixa(
      [demanda({ post_id: "p1", ultima_em: "2026-12-29T10:00:00Z" }), demanda({ post_id: "p2", ultima_em: "2026-12-27T10:00:00Z" })],
      [proposta({ id: "k1", atualizado_em: "2026-12-28T10:00:00Z" })],
    );
    expect(fios.map((f) => f.chave)).toEqual(["demanda:p1", "criakut:k1", "demanda:p2"]);
  });
  it("marca a última fala como minha só quando o prestador escreveu", () => {
    const [f] = juntarCaixa([demanda({ ultima_papel: "parceiro" })], []);
    expect(f.minha).toBe(true);
    expect(f.quem).toBe("Agência Um");
    expect(f.apoio).toBe("Clínica");
  });
  it("proposta sem contador (banco antigo) entra com zero, sem quebrar", () => {
    const [f] = juntarCaixa([], [proposta({ nao_lidas: undefined, ultima_msg: null })]);
    expect(f.naoLidas).toBe(0);
    expect(f.previa).toBe("Proposta sem mensagem ainda");
  });
});

describe("filtrarCaixa e totalPraLer", () => {
  const fios = juntarCaixa(
    [demanda({ post_id: "p1", nao_lidas: 2 }), demanda({ post_id: "p2", agencia_id: "a2", agencia_nome: "Agência Dois", nao_lidas: 0, ultima_em: "2026-12-26T10:00:00Z" })],
    [proposta({ id: "k1", minha_vez: true }), proposta({ id: "k2", nao_lidas: 3, atualizado_em: "2026-12-25T10:00:00Z" })],
  );
  it("não lidas inclui proposta parada na minha vez", () => {
    expect(filtrarCaixa(fios, { filtro: "nao_lidas" }).map((f) => f.chave).sort()).toEqual(["criakut:k1", "criakut:k2", "demanda:p1"]);
  });
  it("separa agências de Criakut", () => {
    expect(filtrarCaixa(fios, { filtro: "agencias" }).every((f) => f.origem === "demanda")).toBe(true);
    expect(filtrarCaixa(fios, { filtro: "criakut" }).every((f) => f.origem === "criakut")).toBe(true);
  });
  it("filtra por agência e por busca", () => {
    expect(filtrarCaixa(fios, { filtro: "todas", agenciaId: "a2" }).map((f) => f.id)).toEqual(["p2"]);
    expect(filtrarCaixa(fios, { filtro: "todas", busca: "marina" }).map((f) => f.origem)).toEqual(["criakut", "criakut"]);
    expect(filtrarCaixa(fios, { filtro: "todas", busca: "nada disso" })).toEqual([]);
  });
  it("soma falas não lidas e conta 1 por proposta na minha vez", () => {
    expect(totalPraLer(fios)).toBe(2 + 1 + 3);
  });
  it("lista as agências sem repetir, em ordem", () => {
    expect(agenciasDaCaixa(fios)).toEqual([{ id: "a2", nome: "Agência Dois" }, { id: "a1", nome: "Agência Um" }]);
  });
});

describe("pecasSemConversa", () => {
  it("tira da lista a peça que já tem conversa", () => {
    expect(pecasSemConversa([{ post_id: "p1" }, { post_id: "p9" }], [{ post_id: "p1" }])).toEqual([{ post_id: "p9" }]);
  });
});

describe("foiVista", () => {
  it("só vale quando o outro lado abriu depois da fala", () => {
    expect(foiVista("2026-12-29T10:00:00Z", "2026-12-29T10:05:00Z")).toBe(true);
    expect(foiVista("2026-12-29T10:00:00Z", "2026-12-29T09:59:00Z")).toBe(false);
    expect(foiVista("2026-12-29T10:00:00Z", null)).toBe(false);
  });
});
