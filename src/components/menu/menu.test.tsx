/* Menu padronizado (Walter, 29/12/2026): a mesma casca pro criador, pra social
   mídia e pro parceiro. Estes testes prendem o comportamento que os três
   dividem: área abre painel ao lado, item com ação roda a ação, a barra de
   baixo aceita qualquer número de abas e a folha do Menu abre em grupos. */
import { useState } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { Home, Boxes, Lock, ListChecks } from "lucide-react";
import { MenuLateral, type ItemDoMenu } from "./MenuLateral";
import { MenuCelular, type AbaDaBarra, type GrupoDaFolha } from "./MenuCelular";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({}), rpc: vi.fn() } }));
vi.mock("@/components/ComunidadeCria", () => ({ IconeComunidade: () => null }));

function Onde() { return <p data-testid="onde">{useLocation().pathname}</p>; }

beforeEach(() => { localStorage.clear(); });

describe("MenuLateral", () => {
  const abrirModulo = vi.fn();
  const topo: ItemDoMenu[] = [
    { id: "inicio", label: "Início", icon: Home, to: "/socialmidia/dashboard" },
    { id: "modulos", label: "Módulos", icon: Boxes, tom: "rosa", telas: [
      { id: "post", label: "Cria Post", icon: ListChecks, to: "/socialmidia/criapost" },
      { id: "caixa", label: "Cria Caixa", icon: Lock, onClick: abrirModulo, selo: <span>R$ 29</span> },
    ] },
  ];
  const montar = () => render(
    <MemoryRouter initialEntries={["/socialmidia/dashboard"]}>
      <MenuLateral topo={topo} rodape={[]} pinned onTogglePin={() => {}} />
      <Onde />
    </MemoryRouter>,
  );

  it("a área abre as telas dela num painel e escolher navega e fecha", () => {
    montar();
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Módulos" }));
    expect(screen.getByRole("menu", { name: "Telas de Módulos" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: /Cria Post/ }));
    expect(screen.getByTestId("onde").textContent).toBe("/socialmidia/criapost");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("tela com ação (módulo sem assinatura) roda a ação e não navega", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Módulos" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Cria Caixa/ }));
    expect(abrirModulo).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("onde").textContent).toBe("/socialmidia/dashboard");
  });

  it("Esc fecha o painel e o item da tela atual fica marcado", () => {
    montar();
    expect(screen.getByRole("button", { name: "Início" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Módulos" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("MenuCelular", () => {
  const abas: AbaDaBarra[] = [
    { id: "inicio", titulo: "Início", icon: Home, to: "/socialmidia/dashboard", ativo: true },
    { id: "aprov", titulo: "Aprov.", icon: ListChecks, to: "/socialmidia/aprovacoes", ativo: false, contador: { n: 3 } },
  ];
  const abrirModulo = vi.fn();
  const grupos: GrupoDaFolha[] = [
    { titulo: "Módulos", tom: "rosa", itens: [
      { id: "post", titulo: "Cria Post", icon: ListChecks, to: "/socialmidia/criapost" },
      { id: "caixa", titulo: "Cria Caixa", desc: "Conhecer o módulo", icon: Lock, onClick: abrirModulo },
    ] },
    { titulo: "Negócio", tom: "verde", itens: [{ id: "equipe", titulo: "Equipe", icon: Boxes, to: "/socialmidia/equipe" }] },
  ];
  function Casca() {
    const [aberto, setAberto] = useState(false);
    return (
      <MemoryRouter initialEntries={["/socialmidia/dashboard"]}>
        <MenuCelular abas={abas} grupos={grupos} cabecalho={{ nome: "Gabriela", linha: <span>Social mídia</span> }}
          chaveAbertos="teste_menu" abertosPadrao={["Módulos"]} aberto={aberto} onAbertoChange={setAberto}
          onFeedback={() => {}} onSair={() => {}} />
        <Onde />
      </MemoryRouter>
    );
  }

  it("a barra mostra as abas, o contador e o Menu, sem botão do meio", () => {
    render(<Casca />);
    expect(screen.getByRole("link", { name: "Início" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Aprov., 3" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
  });

  it("o Menu abre a folha em grupos, a busca filtra e o item com ação fecha a folha", () => {
    render(<Casca />);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.getByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Módulos/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /Negócio/ })).toHaveAttribute("aria-expanded", "false");
    fireEvent.change(screen.getByLabelText("Buscar no menu"), { target: { value: "caixa" } });
    expect(screen.queryByText("Equipe")).toBeNull();
    fireEvent.click(screen.getByText("Cria Caixa"));
    expect(abrirModulo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("abrir ou fechar um grupo fica guardado no aparelho", () => {
    render(<Casca />);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: /Negócio/ }));
    expect(JSON.parse(localStorage.getItem("teste_menu") ?? "[]")).toEqual(["Módulos", "Negócio"]);
  });
});
