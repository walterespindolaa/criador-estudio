/* A promessa do anúncio nas telas: Tendências pro criador, conta de quanto
   sobra pra social mídia e o atalho no cadastro inicial. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TourProvider } from "@/components/tour/TourProvider";
import { CartaoQuantoSobra } from "@/components/accounts/QuantoSobra";
import OnboardingAgencia from "@/pages/OnboardingAgencia";

const ontem = () => new Date(Date.now() - 86_400_000).toISOString();
let usuario: { id: string; created_at?: string; user_metadata?: Record<string, unknown> } = { id: "u1" };
const atualizar = vi.fn(() => Promise.resolve());
const rpc = vi.fn(() => Promise.resolve({ error: null }));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: usuario }) }));
vi.mock("@/hooks/useModules", () => ({ useModules: () => ({ modules: [] }), useManagerProfile: () => ({ profile: null }) }));
vi.mock("@/lib/tours/progress", () => ({ loadSeenTours: () => Promise.resolve(new Set<string>()), markTourSeen: vi.fn() }));
vi.mock("@/hooks/useCrm", () => ({ useCrmClients: () => ({ data: [], isLoading: false }), useCreateCrmClient: () => ({ mutateAsync: vi.fn() }) }));
vi.mock("@/hooks/useQuantoSobra", () => ({ useGuardarQuantoSobra: () => ({ isPending: false, mutateAsync: vi.fn() }) }));
vi.mock("@/hooks/useProfile", () => ({
  useProfile: () => ({ profile: { id: "u1", account_type: "creator", seat_limit: 0, onboarding_completed: false }, isLoading: false, updateProfile: { mutateAsync: atualizar, mutate: atualizar } }),
}));
vi.mock("@/hooks/useSocialInsights", () => ({ connectInstagram: vi.fn() }));
vi.mock("@/hooks/useForceLightTheme", () => ({ useForceLightTheme: () => {} }));
vi.mock("@/components/accounts/ConviteInstagramCliente", () => ({ ConviteInstagramCliente: () => null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...(a as [])), storage: { from: () => ({}) } } }));

function Onde() { return <p data-testid="onde">{useLocation().pathname}</p>; }

describe("promessa do anúncio nas telas", () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); atualizar.mockClear(); rpc.mockClear(); usuario = { id: "u1" }; });

  it("criador que veio do anúncio das tendências cai nas Tendências, sem boas-vindas por cima", async () => {
    usuario = { id: "u1", created_at: ontem(), user_metadata: { utm_content: "v5-tendencias" } };
    window.history.replaceState({}, "", "/app");
    render(<BrowserRouter><TourProvider><Onde /></TourProvider></BrowserRouter>);
    await waitFor(() => expect(screen.getByTestId("onde").textContent).toBe("/app/tendencias"));
    await new Promise((r) => setTimeout(r, 1200));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("criador sem anúncio fica no Início e vê as boas-vindas", async () => {
    usuario = { id: "u1", created_at: ontem(), user_metadata: {} };
    window.history.replaceState({}, "", "/app");
    render(<BrowserRouter><TourProvider><Onde /></TourProvider></BrowserRouter>);
    expect(await screen.findByRole("dialog", { name: "Conheça o Cria" }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByTestId("onde").textContent).toBe("/app");
  });

  it("a conta de quanto sobra abre sozinha uma vez pra quem veio do anúncio dela", async () => {
    const abriu = vi.fn();
    render(<MemoryRouter><CartaoQuantoSobra userId="u1" abrirSozinho aoAbrirSozinho={abriu} /></MemoryRouter>);
    expect(await screen.findByRole("dialog", {}, { timeout: 2500 })).toBeInTheDocument();
    expect(abriu).toHaveBeenCalledTimes(1);
  });

  it("sem a promessa, a conta não abre sozinha", async () => {
    render(<MemoryRouter><CartaoQuantoSobra userId="u1" /></MemoryRouter>);
    await new Promise((r) => setTimeout(r, 1000));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  const cadastro = () => render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/comecar-agencia"]}>
        <Routes>
          <Route path="/comecar-agencia" element={<OnboardingAgencia />} />
          <Route path="/socialmidia/dashboard" element={<p>inicio da social</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  it("cadastro inicial: quem veio do chuta quanto sobra vai direto pra conta", async () => {
    usuario = { id: "u1", created_at: ontem(), user_metadata: { utm_content: "v1-chuta", account_intent: "manager" } };
    cadastro();
    expect(screen.getByRole("button", { name: "Montar minha agência primeiro" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver quanto sobra de um cliente" }));
    expect(await screen.findByText("inicio da social")).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith("tornar_conta_manager");
    expect(atualizar).toHaveBeenCalledWith({ onboarding_completed: true });
  });

  it("cadastro inicial: depois do cliente vem a escolha, sem tela de Instagram no meio", async () => {
    usuario = { id: "u1", created_at: ontem(), user_metadata: {} };
    cadastro();
    fireEvent.click(screen.getByRole("button", { name: "Montar minha agência" }));
    fireEvent.click(await screen.findByRole("button", { name: "Pular" }));
    await screen.findByLabelText("Nome do cliente");
    fireEvent.click(screen.getByRole("button", { name: "Pular" }));
    expect(await screen.findByText("Por onde quer começar?", { exact: false })).toBeInTheDocument();
    expect(screen.queryByText("Eu tenho o acesso")).toBeNull();
    expect(atualizar).toHaveBeenCalledWith({ onboarding_completed: true });
  });

  it("cadastro inicial: os outros continuam com o caminho de sempre", () => {
    usuario = { id: "u1", created_at: ontem(), user_metadata: { utm_content: "gabi-collab" } };
    cadastro();
    expect(screen.getByRole("button", { name: "Montar minha agência" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver quanto sobra de um cliente" })).toBeNull();
  });
});
