import { describe, expect, it } from "vitest";
import {
  CLIENTES_NO_GRATIS, DIAS_DESTAQUE_POR_MES, cicloAtual, clientesComCadeado, destaqueLigado, diasRestantesNoCiclo,
  diasUsadosNoCiclo, ehProPeloEstado, mensagemDoPro, semLimiteDeClientes, type TrechoDeDestaque,
} from "@/lib/parceiroPro";
import { TRAVA_PARCEIRO_PRO_LIGADA, podeEditarClausulas, podeUsarLogoPropria } from "@/lib/contratoPrestador";

/* Regras do Parceiro Pro (Walter, 31/12/2026). Estas funções espelham o SQL das
   migrations 20270101000100 e 000101: se um teste daqui mudar, o banco muda junto. */

const agora = new Date("2027-01-20T12:00:00Z");
const CICLO = "2027-01-10T12:00:00.000Z";
const dia = (n: number) => new Date(new Date(CICLO).getTime() + n * 86_400_000).toISOString();
const trecho = (inicio: number, fim: number, extra: Partial<TrechoDeDestaque> = {}): TrechoDeDestaque =>
  ({ origem: "pro", ciclo_inicio: CICLO, inicio: dia(inicio), fim: dia(fim), ...extra });

describe("quem é Parceiro Pro", () => {
  it("assinatura ativa, em teste ou com cobrança atrasada conta como Pro", () => {
    for (const status of ["active", "trialing", "past_due"]) expect(ehProPeloEstado({ status, pix_ate: null }, agora)).toBe(true);
  });
  it("cancelada, incompleta ou sem linha não é Pro", () => {
    for (const status of ["canceled", "incomplete", "unpaid", "none", null]) expect(ehProPeloEstado({ status, pix_ate: null }, agora)).toBe(false);
    expect(ehProPeloEstado(null, agora)).toBe(false);
    expect(ehProPeloEstado(undefined, agora)).toBe(false);
  });
  it("Pix vale até a data paga, nem um minuto a mais", () => {
    expect(ehProPeloEstado({ status: "none", pix_ate: "2027-01-20T12:00:01Z" }, agora)).toBe(true);
    expect(ehProPeloEstado({ status: "none", pix_ate: "2027-01-20T12:00:00Z" }, agora)).toBe(false);
    expect(ehProPeloEstado({ status: "canceled", pix_ate: "2027-03-01T00:00:00Z" }, agora)).toBe(true);
  });
});

describe("saldo de dias de Destaque", () => {
  it("são 15 dias por mês", () => {
    expect(DIAS_DESTAQUE_POR_MES).toBe(15);
    expect(diasRestantesNoCiclo([], CICLO, agora)).toBe(15);
  });
  it("dia começado conta inteiro: ligar e desligar em uma hora gasta 1 dia", () => {
    expect(diasUsadosNoCiclo([trecho(0, 1 / 24)], CICLO, agora)).toBe(1);
    expect(diasUsadosNoCiclo([trecho(0, 2.2)], CICLO, agora)).toBe(3);
  });
  it("trecho ainda ligado conta só até agora", () => {
    // Ligado no dia 6 do ciclo com fim no dia 21; agora é o dia 10: gastou 4.
    expect(diasUsadosNoCiclo([trecho(6, 21)], CICLO, agora)).toBe(4);
    expect(diasRestantesNoCiclo([trecho(6, 21)], CICLO, agora)).toBe(11);
  });
  it("soma os trechos do ciclo e nunca fica negativo", () => {
    expect(diasUsadosNoCiclo([trecho(0, 3), trecho(4, 6)], CICLO, agora)).toBe(5);
    expect(diasRestantesNoCiclo([trecho(0, 9), trecho(9, 10), trecho(1, 9)], CICLO, agora)).toBe(0);
  });
  it("não acumula: o que foi usado ou sobrou em outro ciclo não entra na conta", () => {
    const antigo = trecho(-20, -18, { ciclo_inicio: dia(-30) });
    expect(diasUsadosNoCiclo([antigo], CICLO, agora)).toBe(0);
    expect(diasRestantesNoCiclo([antigo], CICLO, agora)).toBe(15);
  });
  it("compra avulsa e trecho estornado não gastam o saldo do mês", () => {
    expect(diasUsadosNoCiclo([trecho(0, 5, { origem: "avulso", ciclo_inicio: null })], CICLO, agora)).toBe(0);
    expect(diasUsadosNoCiclo([trecho(0, 5, { estornado_em: dia(1) })], CICLO, agora)).toBe(0);
  });
  it("anúncio do Pro só vale enquanto é Pro; o avulso vale até o fim", () => {
    const pro = [trecho(8, 12)];
    const avulso = [trecho(8, 12, { origem: "avulso", ciclo_inicio: null })];
    expect(destaqueLigado(pro, true, agora)).toBe(true);
    expect(destaqueLigado(pro, false, agora)).toBe(false);
    expect(destaqueLigado(avulso, false, agora)).toBe(true);
    expect(destaqueLigado([trecho(0, 5)], true, agora)).toBe(false);
  });
  it("ciclo: no cartão é o período cobrado; no Pix, fatias de 30 dias desde o pagamento", () => {
    expect(cicloAtual({ via: "cartao", periodo_inicio: CICLO }, agora)).toBe(CICLO);
    const pago = "2026-12-01T12:00:00.000Z";
    // 50 dias depois do Pix: está na segunda fatia, que começou 30 dias depois do pagamento.
    expect(cicloAtual({ via: "pix", pix_inicio: pago }, agora)).toBe("2026-12-31T12:00:00.000Z");
    expect(cicloAtual({ via: "pix", pix_inicio: pago }, new Date("2026-12-05T00:00:00Z"))).toBe(pago);
    expect(cicloAtual({ via: null }, agora)).toBeNull();
  });
});

describe("cadeado dos clientes excedentes", () => {
  const clientes = [
    { id: "c", created_at: "2026-03-01T00:00:00Z" },
    { id: "a", created_at: "2026-01-01T00:00:00Z" },
    { id: "e", created_at: "2026-05-01T00:00:00Z" },
    { id: "b", created_at: "2026-02-01T00:00:00Z" },
    { id: "d", created_at: "2026-04-01T00:00:00Z" },
  ];
  it("saiu do Pro com 5: os 3 mais antigos ficam livres, os 2 mais novos travam", () => {
    const t = clientesComCadeado(clientes, { teto: CLIENTES_NO_GRATIS, ehPro: false, jaFoiPro: true });
    expect([...t].sort()).toEqual(["d", "e"]);
  });
  it("quem é Pro não tem cadeado nenhum", () => {
    expect(clientesComCadeado(clientes, { teto: 1_000_000, ehPro: true, jaFoiPro: true }).size).toBe(0);
    expect(clientesComCadeado(clientes, { teto: 3, ehPro: true, jaFoiPro: true }).size).toBe(0);
  });
  it("quem nunca foi Pro não ganha cadeado, mesmo acima do teto", () => {
    expect(clientesComCadeado(clientes, { teto: 3, ehPro: false, jaFoiPro: false }).size).toBe(0);
  });
  it("pacote de clientes comprado sobe o teto e destrava", () => {
    expect(clientesComCadeado(clientes, { teto: 13, ehPro: false, jaFoiPro: true }).size).toBe(0);
  });
  it("dentro do teto ninguém trava; empate de data desempata pelo id", () => {
    expect(clientesComCadeado(clientes.slice(0, 3), { teto: 3, ehPro: false, jaFoiPro: true }).size).toBe(0);
    const iguais = ["z", "x", "y", "w"].map((id) => ({ id, created_at: "2026-01-01T00:00:00Z" }));
    expect([...clientesComCadeado(iguais, { teto: 3, ehPro: false, jaFoiPro: true })]).toEqual(["z"]);
  });
  it("teto enorme do Pro vira 'sem limite' na tela", () => {
    expect(semLimiteDeClientes(1_000_000)).toBe(true);
    expect(semLimiteDeClientes(13)).toBe(false);
    expect(semLimiteDeClientes(null)).toBe(false);
  });
});

describe("o que a trava do Pro cobre", () => {
  it("contrato: sem Pro só o modelo padrão; com Pro, cláusula editável e logo própria", () => {
    expect(TRAVA_PARCEIRO_PRO_LIGADA).toBe(true);
    expect([podeEditarClausulas(false), podeUsarLogoPropria(false)]).toEqual([false, false]);
    expect([podeEditarClausulas(true), podeUsarLogoPropria(true)]).toEqual([true, true]);
  });
  it("erros do banco viram frase de gente, sem travessão", () => {
    const codigos = ["parceiro_pro_necessario", "cliente_travado_pro", "sem_saldo", "ja_ligado", "ja_ativo", "ja_ativo_pix",
      "desligado", "nao_e_prestador", "sem_pagina", "pagina_escondida", "criadora", "criakut_pausado", "qualquer_outra_coisa", null];
    for (const c of codigos) {
      const frase = mensagemDoPro(c);
      expect(frase.length).toBeGreaterThan(10);
      expect(frase).not.toContain("\u2014");
      expect(frase).not.toMatch(/_/);
    }
    expect(mensagemDoPro("ja_ativo_pix")).toMatch(/Pix/);
    expect(mensagemDoPro("sem_saldo")).toMatch(/acabaram/);
  });
});
