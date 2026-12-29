import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { juntarCaixa, type ConversaDaDemanda, type PropostaNaCaixa } from "@/lib/caixaMensagens";

/* Caixa de mensagens do prestador (Walter, 29/12/2026). O que este teste
   garante: as conversas das agências e do Criakut aparecem na MESMA lista com
   o contador de não lidas; o filtro separa as origens; tocar numa linha abre a
   conversa certa; e a caixa vazia ensina de onde vem a primeira conversa. */

const estado = vi.hoisted(() => ({
  demandas: [] as unknown[], propostas: [] as unknown[], fila: [] as unknown[],
}));

vi.mock("@/hooks/useMensagensParceiro", () => ({
  useCaixaDoParceiro: () => ({
    fios: juntarCaixa(estado.demandas as ConversaDaDemanda[], estado.propostas as PropostaNaCaixa[]),
    conversas: estado.demandas, disponivel: true, carregando: false, erro: false, tentarDeNovo: vi.fn(), tentando: false,
  }),
  useVistoPeloOutro: () => ({ data: null }),
}));
vi.mock("@/hooks/useParceiro", () => ({
  useFilaDoParceiro: () => ({ data: estado.fila }),
  useCardDoParceiro: () => ({ data: null, isLoading: true, isError: false, refetch: vi.fn(), isFetching: false }),
  useAcoesDoParceiro: () => ({ comentar: { isPending: false, mutateAsync: vi.fn() }, anexar: { isPending: false, mutate: vi.fn() } }),
  useMarcarConversaLida: () => ({ mutate: vi.fn() }),
  useApagarMensagem: () => ({ mutate: vi.fn() }),
  useCoresDasAgencias: () => ({ data: {} }),
}));
vi.mock("@/hooks/useCriakut", () => ({ useAcessoCriakut: () => ({ temAcesso: true }) }));
vi.mock("@/pages/app/MinhasDemandas", () => ({ ChatDoCard: () => <div>chat do card</div>, CardAbertoDialog: () => null }));
vi.mock("@/components/criakut/Propostas", () => ({
  PainelConversa: ({ id }: { id: string }) => <div>conversa criakut {id}</div>,
  TelaCheiaNoCelular: ({ children }: { children: React.ReactNode }) => <div data-testid="conversa-da-peca">{children}</div>,
}));

import Mensagens from "./Mensagens";

const demanda: ConversaDaDemanda = {
  post_id: "p1", titulo: "Carrossel de janeiro", formato: "carrossel", producao_status: "em_producao", prazo_producao: null,
  agencia_id: "a1", agencia_nome: "Agência Um", cliente_nome: "Clínica", cliente_cor: null, cliente_logo: null,
  ultima_texto: "Consegue pra sexta?", ultima_papel: "social_media", ultima_em: new Date().toISOString(), total: 2, nao_lidas: 2,
};
const proposta: PropostaNaCaixa = {
  id: "k1", outro_nome: "Marina Souza", outro_foto: null, titulo: "Identidade visual", status: "aberta", minha_vez: true,
  atualizado_em: new Date(Date.now() - 3_600_000).toISOString(), ultima_msg: "Quanto fica?", nao_lidas: 0,
};

const abrirTela = (rota = "/socialmidia/mensagens") => render(<MemoryRouter initialEntries={[rota]}><Mensagens /></MemoryRouter>);

beforeEach(() => { estado.demandas = [demanda]; estado.propostas = [proposta]; estado.fila = []; });

describe("Mensagens do prestador", () => {
  it("junta agência e Criakut na mesma lista, com o que falta ler", () => {
    abrirTela();
    expect(screen.getByText("Carrossel de janeiro")).toBeTruthy();
    expect(screen.getByText("Identidade visual")).toBeTruthy();
    expect(screen.getByLabelText("2 não lidas")).toBeTruthy();
    expect(screen.getByText("Sua vez")).toBeTruthy();
    // 2 falas não lidas + 1 proposta na minha vez no selo do filtro.
    expect(screen.getByRole("button", { name: /Não lidas/ }).textContent).toContain("3");
  });

  it("o filtro Criakut esconde a conversa da agência", () => {
    abrirTela();
    fireEvent.click(screen.getByRole("button", { name: "Criakut" }));
    expect(screen.queryByText("Carrossel de janeiro")).toBeNull();
    expect(screen.getByText("Identidade visual")).toBeTruthy();
  });

  it("tocar na linha abre a conversa da origem certa", () => {
    abrirTela();
    fireEvent.click(screen.getByText("Identidade visual"));
    expect(screen.getByText("conversa criakut k1")).toBeTruthy();
    fireEvent.click(screen.getByText("Carrossel de janeiro"));
    expect(screen.getByTestId("conversa-da-peca")).toBeTruthy();
    expect(screen.queryByText("conversa criakut k1")).toBeNull();
  });

  it("o aviso do sino (?post=) cai direto na conversa da peça", () => {
    abrirTela("/socialmidia/mensagens?post=p1");
    expect(screen.getByTestId("conversa-da-peca")).toBeTruthy();
  });

  it("caixa vazia ensina o próximo passo", () => {
    estado.demandas = []; estado.propostas = [];
    abrirTela();
    expect(screen.getByText("Nenhuma conversa ainda")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver minhas demandas" })).toBeTruthy();
  });

  it("com peça na fila e sem conversa, oferece começar uma", () => {
    estado.demandas = []; estado.propostas = [];
    estado.fila = [{ post_id: "p9", titulo: "Reels de verão", agencia_nome: "Agência Um", cliente_nome: "Clínica" }];
    abrirTela();
    fireEvent.click(screen.getByRole("button", { name: "Começar uma conversa" }));
    fireEvent.click(screen.getByText("Reels de verão"));
    expect(screen.getByTestId("conversa-da-peca")).toBeTruthy();
  });
});
