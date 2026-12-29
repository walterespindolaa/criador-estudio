import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";

/* Walter, 29/12/2026: troca de conta no padrão do Instagram. A Gabriela, na
   social mídia, toca na foto e vê as contas dela (social mídia, Kollab e a
   conta de criadora); um toque na criadora abre o Cria dela. */
const setActiveAccount = vi.fn();
const navigate = vi.fn();
let ativa: string | null = null;
const gabi = { owner_id: "gabi", name: "Gabi", avatar_url: null, niche: null, instagram_handle: null, plan: "studio", subscription_status: "active", trial_ends_at: null };
const kollab = { owner_id: "kollab", name: "Kollab", avatar_url: null, niche: null, instagram_handle: null };

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn() } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profile: { name: "Gabriela Kawikioni", account_type: "manager" } }) }));
vi.mock("@/contexts/AccountContext", () => ({
  useActiveAccount: () => ({
    activeAccountId: ativa ?? "eu", setActiveAccount, teamAccounts: [kollab], meuPerfil: null,
    contasProprias: [gabi], managedAccounts: [gabi, { ...kollab, owner_id: "cliente1", name: "Clínica" }], actingAsTeam: false,
  }),
}));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<typeof import("react-router-dom")>()), useNavigate: () => navigate }));

import { FotoQueTrocaConta } from "./AccountSwitcher";

function montar() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <FotoQueTrocaConta onConfiguracoes={() => navigate("/config")}><span>foto</span></FotoQueTrocaConta>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Suas contas", () => {
  beforeEach(() => { setActiveAccount.mockClear(); navigate.mockClear(); ativa = null; });

  it("da social mídia pra conta de criadora em 2 toques", async () => {
    montar();
    fireEvent.click(screen.getByLabelText("Trocar de conta"));
    await waitFor(() => expect(screen.getByText("Suas contas")).toBeTruthy());
    expect(screen.getByText("Gabriela Kawikioni")).toBeTruthy();
    expect(screen.getByText("Kollab")).toBeTruthy();
    expect(screen.getByText("Criadora · Studio")).toBeTruthy();
    // Cliente da carteira não entra na lista.
    expect(screen.queryByText("Clínica")).toBeNull();
    fireEvent.click(screen.getByText("Gabi"));
    expect(setActiveAccount).toHaveBeenCalledWith("gabi");
    expect(navigate).toHaveBeenCalledWith("/app");
  });

  it("da conta de criadora de volta pra Kollab", async () => {
    ativa = "gabi";
    montar();
    fireEvent.click(screen.getByLabelText("Trocar de conta"));
    await waitFor(() => expect(screen.getByText("Kollab")).toBeTruthy());
    fireEvent.click(screen.getByText("Kollab"));
    expect(setActiveAccount).toHaveBeenCalledWith("kollab");
    expect(navigate).toHaveBeenCalledWith("/socialmidia/dashboard");
  });
});
