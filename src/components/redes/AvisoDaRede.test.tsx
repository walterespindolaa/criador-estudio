/* Walter, 29/12/2026: o aviso do YouTube saiu da tela aberta e virou botão.
   Estes testes prendem o que a auditoria da API do YouTube exige: antes de
   conectar a linha do aceite aparece com o link dos Termos; depois de conectar
   o botão continua ali e a janela mostra os quatro links. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { AvisoDaRede } from "./AvisoDaRede";

const abrirNoNavegadorDoAparelho = vi.fn();
const abrirPaginaDoSite = vi.fn();
let nativo = false;
vi.mock("@/lib/oauthNativo", () => ({
  abrirNoNavegadorDoAparelho: (u: string) => abrirNoNavegadorDoAparelho(u),
  abrirPaginaDoSite: (e: unknown, c: string) => abrirPaginaDoSite(e, c),
}));
vi.mock("@/lib/nativo", () => ({ ehAppNativo: () => nativo }));

beforeEach(() => { nativo = false; abrirNoNavegadorDoAparelho.mockClear(); abrirPaginaDoSite.mockClear(); });

const botao = () => screen.getByRole("button", { name: /Termos e privacidade/ });

describe("AvisoDaRede", () => {
  it("antes de conectar o YouTube mostra a linha do aceite com o link dos Termos", () => {
    render(<AvisoDaRede rede="youtube" conectada={false} />);
    expect(screen.getByText(/Ao conectar, você concorda com os/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Termos de Serviço do YouTube" })).toHaveAttribute("href", "https://www.youtube.com/t/terms");
    expect(botao()).toBeInTheDocument();
  });

  it("depois de conectar fica só o botão, e a janela traz os quatro links", () => {
    render(<AvisoDaRede rede="youtube" conectada />);
    expect(screen.queryByText(/Ao conectar, você concorda/)).toBeNull();
    fireEvent.click(botao());
    const janela = within(screen.getByRole("dialog"));
    expect(janela.getByText(/usa os Serviços de API do YouTube/)).toBeInTheDocument();
    const links = janela.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(links).toEqual([
      "https://www.youtube.com/t/terms",
      "/privacidade",
      "https://policies.google.com/privacy",
      "https://security.google.com/settings/security/permissions",
    ]);
  });

  it("rede sem aceite obrigatório não inventa a linha, mas tem o botão e a janela", () => {
    render(<AvisoDaRede rede="tiktok" conectada={false} />);
    expect(screen.queryByText(/Ao conectar/)).toBeNull();
    fireEvent.click(botao());
    expect(within(screen.getByRole("dialog")).getAllByRole("link").length).toBeGreaterThanOrEqual(3);
  });

  it("dentro do app de loja o link de fora abre na folha do navegador", () => {
    nativo = true;
    render(<AvisoDaRede rede="youtube" conectada={false} />);
    fireEvent.click(screen.getByRole("link", { name: "Termos de Serviço do YouTube" }));
    expect(abrirNoNavegadorDoAparelho).toHaveBeenCalledWith("https://www.youtube.com/t/terms");
  });
});
