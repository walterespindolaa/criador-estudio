/* Walter, 29/12/2026: quem acabou de sair do cadastro inicial não recebe o
   tutorial de boas-vindas por cima da primeira ação. Ele espera a próxima
   visita (a marca `cria.tour-adiado` vive só nesta sessão). */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { TourProvider } from "./TourProvider";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/hooks/useModules", () => ({ useModules: () => ({ modules: [] }) }));
// Conta nova: nunca viu tour nenhum, então as boas-vindas abririam sozinhas.
vi.mock("@/lib/tours/progress", () => ({
  loadSeenTours: () => Promise.resolve(new Set<string>()),
  markTourSeen: vi.fn(),
}));

function App() {
  return (
    <BrowserRouter>
      <TourProvider>
        <Routes><Route path="/app" element={<p>home do criador</p>} /></Routes>
      </TourProvider>
    </BrowserRouter>
  );
}

describe("boas-vindas depois do cadastro inicial", () => {
  beforeEach(() => { sessionStorage.clear(); window.history.replaceState({}, "", "/app"); });

  it("na sessão do cadastro, o tutorial não abre sozinho", async () => {
    sessionStorage.setItem("cria.tour-adiado", "1");
    render(<App />);
    await new Promise((r) => setTimeout(r, 1500));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("na visita seguinte, abre", async () => {
    render(<App />);
    expect(await screen.findByRole("dialog", { name: "Conheça o Cria" }, { timeout: 3000 })).toBeInTheDocument();
  });
});
