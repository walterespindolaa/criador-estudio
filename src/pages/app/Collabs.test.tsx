/* Collabs no celular (Walter, 29/12/2026): totais do topo, próximo passo na
   pasta, avanço de um toque, "+" por etapa e histórico somado por mês. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Collabs from "./Collabs";
import { hojeBR } from "@/lib/date-br";

const mover = vi.fn();
const arquivar = vi.fn();
const criar = vi.fn();
const mes = hojeBR().slice(0, 7);
const base = {
  user_id: "u1", contact: null, objective: null, briefing_url: null, notes: null, archived: false,
  proposal_token: null, proposal_status: "none", proposal_terms: null, proposal_valid_until: null, proposal_sent_at: null,
  proposal_viewed_at: null, proposal_responded_at: null, proposal_client_comment: null, proposal_decline_reason: null,
  proposal_decline_note: null, created_at: `${mes}-01T10:00:00Z`, updated_at: `${mes}-02T10:00:00Z`, deliverables: [], total: 0, done: 0,
};
let lista: unknown[] = [];

vi.mock("@/hooks/useCollabs", async (orig) => ({
  ...(await orig<typeof import("@/hooks/useCollabs")>()),
  useCollabs: () => ({ collabs: lista, isLoading: false, deleteCollab: { mutate: vi.fn() }, createCollab: { mutate: criar, isPending: false } }),
}));
vi.mock("@/hooks/useCollabAcoes", () => ({ useCollabAcoes: () => ({ mover, arquivar, receber: vi.fn(), temCaixa: false }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/components/collabs/CollabPainel", () => ({ CollabPainel: () => null }));
vi.mock("@/components/collabs/CollabDialog", () => ({ CollabDialog: () => null }));

const abrir = () => render(<MemoryRouter><Collabs /></MemoryRouter>);

describe("Collabs", () => {
  beforeEach(() => {
    mover.mockClear(); criar.mockClear();
    Element.prototype.scrollTo = vi.fn();
    lista = [
      { ...base, id: "a", brand: "Boticário", status: "negociando", value: 1500, deadline: "2020-01-01" },
      { ...base, id: "b", brand: "Natura", status: "fechado", value: 2000, deadline: null },
      { ...base, id: "c", brand: "Avon", status: "pago", value: 800, deadline: null },
      { ...base, id: "d", brand: "Antiga", status: "pago", value: 400, deadline: null, updated_at: "2020-03-05T10:00:00Z" },
    ];
  });

  it("soma o topo com dado real e mostra o atraso e o próximo passo na pasta", () => {
    abrir();
    // "A receber" também é um filtro; o cartão do topo vem primeiro.
    const kpi = (rotulo: RegExp) => screen.getAllByText(rotulo)[0].parentElement as HTMLElement;
    expect(within(kpi(/^Em negociação$/)).getByText(/1\.500,00/)).toBeInTheDocument();
    expect(within(kpi(/^A receber$/)).getByText(/2\.000,00/)).toBeInTheDocument();
    expect(within(kpi(/^Recebido em/)).getByText(/800,00/)).toBeInTheDocument();
    expect(screen.getByText(/^atrasada \d+ dias$/)).toBeInTheDocument();
    expect(screen.getByText("Fechar valor e prazo")).toBeInTheDocument();
    // Pago de mês antigo não fica no funil.
    expect(screen.queryByText("Antiga")).toBeNull();
  });

  it("avança de etapa em um toque", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: /Fechou/ }));
    expect(mover).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }), "fechado");
  });

  it("o + da etapa abre o cadastro rápido já naquela etapa", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Nova collab em Fechado" }));
    fireEvent.change(screen.getByLabelText("Marca"), { target: { value: "Granado" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar e abrir o contrato" }));
    expect(criar).toHaveBeenCalledWith(expect.objectContaining({ brand: "Granado", status: "fechado", value: null }), expect.anything());
  });

  it("o histórico soma as pagas por mês", () => {
    abrir();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Histórico" }));
    expect(screen.getByText("março de 2020")).toBeInTheDocument();
    expect(screen.getByText("Antiga")).toBeInTheDocument();
    expect(screen.getAllByText(/400,00/).length).toBeGreaterThan(0);
  });

  it("sem collab nenhuma, ensina o caminho", () => {
    lista = [];
    abrir();
    expect(screen.getByText("Suas publis num lugar só")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Anotar uma collab/ })).toBeInTheDocument();
  });
});
