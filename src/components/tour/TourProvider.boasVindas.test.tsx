/* O link ?boasvindas=1 precisa abrir as telas de boas-vindas (Walter,
   30/11/2026: "tentei rodar pelo chrome do mobile o link e nao abriu nada").
   A primeira versão foi entregue sem este teste e não abria. Aqui o caminho
   inteiro: com o parâmetro no endereço, com o /app jogando a social mídia pra
   outra rota e com o pedido guardado depois da tela de entrada. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { TourProvider } from "./TourProvider";
import { PEDIDO_BOAS_VINDAS, guardarPedidoDeBoasVindas } from "@/lib/tours/boasVindas";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/hooks/useModules", () => ({ useModules: () => ({ modules: [] }) }));
// Conta antiga: já viu vários tours, então nada abre sozinho.
vi.mock("@/lib/tours/progress", () => ({
  loadSeenTours: () => Promise.resolve(new Set(["a", "b", "c", "d"])),
  markTourSeen: vi.fn(),
}));

function App() {
  return (
    <BrowserRouter>
      <TourProvider>
        <Routes>
          <Route path="/app" element={<p>home do criador</p>} />
          <Route path="/app/gestora" element={<Navigate to="/socialmidia/dashboard" replace />} />
          <Route path="/socialmidia/dashboard" element={<p>home da social</p>} />
        </Routes>
      </TourProvider>
    </BrowserRouter>
  );
}

const dialogo = () => screen.findByRole("dialog", { name: "Conheça o Cria" }, { timeout: 3000 });

describe("link das boas-vindas", () => {
  beforeEach(() => { sessionStorage.clear(); });

  it("abre com o parâmetro no endereço e limpa o endereço depois", async () => {
    window.history.replaceState({}, "", "/app?boasvindas=1");
    render(<App />);
    expect(await dialogo()).toBeInTheDocument();
    expect(screen.getByText("As tendências do seu nicho")).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).toBe(""));
    expect(screen.getByRole("dialog", { name: "Conheça o Cria" })).toBeInTheDocument();
  });

  it("espera o redirecionamento e mostra o roteiro da social mídia", async () => {
    window.history.replaceState({}, "", "/app/gestora?boasvindas=1");
    guardarPedidoDeBoasVindas(window.location.search);
    render(<App />);
    expect(await dialogo()).toBeInTheDocument();
    expect(window.location.pathname).toBe("/socialmidia/dashboard");
    expect(screen.getByText("Abre o dia sabendo o que fazer")).toBeInTheDocument();
  });

  it("abre pelo pedido guardado, sem parâmetro no endereço", async () => {
    window.history.replaceState({}, "", "/app");
    sessionStorage.setItem(PEDIDO_BOAS_VINDAS, "1");
    render(<App />);
    expect(await dialogo()).toBeInTheDocument();
    expect(sessionStorage.getItem(PEDIDO_BOAS_VINDAS)).toBeNull();
  });

  it("sem pedido, conta antiga não é interrompida", async () => {
    window.history.replaceState({}, "", "/app");
    render(<App />);
    await new Promise((r) => setTimeout(r, 1500));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
