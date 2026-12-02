/* O caminho inteiro da conta de quanto sobra: responde, vê o número do
   desenho aprovado (R$ 478) e guarda. Banco e perfil são de mentira. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QuantoSobraDialog, CartaoQuantoSobra } from "./QuantoSobra";

const guardar = vi.fn();
let perfil: { fin_settings?: { regime?: string; taxPct?: number } } | null = null;
let clientes: { id: string; name: string; monthly_value: number | null; status: string }[] = [];

vi.mock("@/hooks/useCrm", () => ({ useCrmClients: () => ({ data: clientes }) }));
vi.mock("@/hooks/useModules", () => ({ useManagerProfile: () => ({ profile: perfil }) }));
vi.mock("@/hooks/useQuantoSobra", () => ({
  useGuardarQuantoSobra: () => ({ isPending: false, mutateAsync: (v: unknown) => { guardar(v); return Promise.resolve({ clienteId: "c1", nome: "Studio Lumen" }); } }),
}));

const abre = (extra?: { aoGuardar?: () => void }) =>
  render(<MemoryRouter><QuantoSobraDialog open onOpenChange={() => {}} {...extra} /></MemoryRouter>);
const digita = (rotulo: RegExp, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

describe("conta de quanto sobra, na tela", () => {
  beforeEach(() => { guardar.mockClear(); perfil = null; clientes = []; localStorage.clear(); });

  it("o botão só libera com o valor do cliente", () => {
    abre();
    expect(screen.getByRole("button", { name: "Fazer a conta" })).toBeDisabled();
    digita(/te paga por mês/, "1200");
    expect(screen.getByRole("button", { name: "Fazer a conta" })).toBeEnabled();
  });

  it("mostra R$ 478 e guarda cliente novo com o regime de 6%", async () => {
    abre();
    digita(/te paga por mês/, "1.200");
    digita(/designer e editor/, "650");
    fireEvent.click(screen.getByRole("button", { name: "Fazer a conta" }));
    expect(screen.getByTestId("qs-sobra").textContent?.replace(/\s/g, " ")).toBe("R$ 478");
    expect(screen.getByText("R$ 40 de cada R$ 100.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar no meu Caixa" })).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText("Ex.: Studio Lumen"), { target: { value: "Studio Lumen" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar no meu Caixa" }));
    await waitFor(() => expect(guardar).toHaveBeenCalledTimes(1));
    expect(guardar.mock.calls[0][0]).toEqual({
      clienteId: null, nome: "Studio Lumen", recebe: 1200, custo: 650, finNovo: { regime: "simples", taxPct: 6 },
    });
  });

  it("quem já tem regime no Caixa não responde imposto e o regime não é trocado", async () => {
    perfil = { fin_settings: { regime: "simples", taxPct: 10 } };
    clientes = [{ id: "c9", name: "Casa Oliva", monthly_value: 1800, status: "ativo" }];
    abre();
    expect(screen.queryByText("E de imposto?")).toBeNull();
    digita(/te paga por mês/, "1000");
    fireEvent.click(screen.getByRole("button", { name: "Fazer a conta" }));
    expect(screen.getByTestId("qs-sobra").textContent?.replace(/\s/g, " ")).toBe("R$ 900");
    fireEvent.click(screen.getByRole("radio", { name: "Casa Oliva" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar no meu Caixa" }));
    await waitFor(() => expect(guardar).toHaveBeenCalled());
    expect(guardar.mock.calls[0][0]).toMatchObject({ clienteId: "c9", finNovo: null });
  });

  it("cliente que dá prejuízo aparece como falta, sem número negativo solto", () => {
    abre();
    digita(/te paga por mês/, "500");
    digita(/designer e editor/, "600");
    fireEvent.click(screen.getByRole("button", { name: "Fazer a conta" }));
    expect(screen.getByText(/faltam/)).toBeInTheDocument();
    expect(screen.getByText("Esse cliente custa mais do que paga.")).toBeInTheDocument();
  });

  it("percentual próprio inválido trava o botão", () => {
    abre();
    digita(/te paga por mês/, "1000");
    fireEvent.click(screen.getByRole("radio", { name: "Outro" }));
    expect(screen.getByRole("button", { name: "Fazer a conta" })).toBeDisabled();
    digita(/Quantos %/, "11,2");
    expect(screen.getByRole("button", { name: "Fazer a conta" })).toBeEnabled();
  });

  it("cartão do Início some no Agora não e não volta", () => {
    const { unmount } = render(<MemoryRouter><CartaoQuantoSobra userId="u1" /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByRole("button", { name: "Fazer a conta" })).toBeNull();
    unmount();
    render(<MemoryRouter><CartaoQuantoSobra userId="u1" /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: "Fazer a conta" })).toBeNull();
  });
});
