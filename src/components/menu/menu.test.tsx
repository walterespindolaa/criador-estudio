/* Menu padronizado (Walter, 29/12/2026): a mesma casca pro criador, pra social
   mídia e pro parceiro. Estes testes prendem o comportamento que os três
   dividem: área abre painel ao lado, item com ação roda a ação, a barra de
   baixo aceita qualquer número de abas e a folha do Menu abre em grupos. */
import { useState } from "react";
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { render, screen, fireEvent, within, act, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { Home, Boxes, Lock, ListChecks } from "lucide-react";
import { MenuLateral, type ItemDoMenu } from "./MenuLateral";
import { MenuCelular, type AbaDaBarra, type GrupoDaFolha } from "./MenuCelular";
import { LIMITE_ATALHOS, adicionarAtalho, limparAtalhos, moverAtalho, removerAtalho } from "@/lib/atalhosDoMenu";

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

  it("a busca acha a tela pelo outro nome e pelo endereço dela", () => {
    const comParcerias: GrupoDaFolha[] = [{ titulo: "Mais", tom: "areia", itens: [
      { id: "parc", titulo: "Parcerias", icon: Boxes, to: "/app/collabs", busca: "collabs publi" },
      { id: "plano", titulo: "Cria Plano", icon: Boxes, to: "/app/autopilot" },
    ] }];
    render(
      <MemoryRouter>
        <MenuCelular abas={abas} grupos={comParcerias} cabecalho={{ nome: "Gabriela", linha: null }}
          chaveAbertos="teste_busca" abertosPadrao={[]} aberto onAbertoChange={() => {}} onFeedback={() => {}} onSair={() => {}} />
      </MemoryRouter>,
    );
    const campo = screen.getByLabelText("Buscar no menu");
    fireEvent.change(campo, { target: { value: "colla" } });
    expect(screen.getByText("Parcerias")).toBeInTheDocument();
    expect(screen.queryByText("Cria Plano")).toBeNull();
    fireEvent.change(campo, { target: { value: "publi" } });
    expect(screen.getByText("Parcerias")).toBeInTheDocument();
    fireEvent.change(campo, { target: { value: "autop" } });
    expect(screen.getByText("Cria Plano")).toBeInTheDocument();
    fireEvent.change(campo, { target: { value: "xyz" } });
    expect(screen.getByText("Nada com esse nome no menu.")).toBeInTheDocument();
  });

  it("com o teclado cobrindo o pé da tela, a folha termina acima dele e volta quando ele fecha", async () => {
    const ouvintes = new Set<() => void>();
    const vv = { height: 844, offsetTop: 0, addEventListener: (_: string, f: () => void) => ouvintes.add(f), removeEventListener: (_: string, f: () => void) => ouvintes.delete(f) };
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 844, configurable: true });
    const rolar = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    render(
      <MemoryRouter>
        <MenuCelular abas={abas} grupos={grupos} cabecalho={{ nome: "Gabriela", linha: null }}
          chaveAbertos="teste_teclado" abertosPadrao={[]} aberto onAbertoChange={() => {}} onFeedback={() => {}} onSair={() => {}} />
      </MemoryRouter>,
    );
    const folha = screen.getByRole("dialog", { name: "Menu" });
    vv.height = 508; // teclado de 336px
    act(() => ouvintes.forEach((f) => f()));
    await waitFor(() => expect(folha.style.bottom).toBe("344px"));
    expect(folha.style.maxHeight).toContain("508px");
    vv.height = 844;
    act(() => ouvintes.forEach((f) => f()));
    // (o jsdom não entende dvh/env e deixa o estilo antigo: confere pelo marcador)
    await waitFor(() => expect(folha).not.toHaveAttribute("data-teclado"));
    expect(rolar).toHaveBeenCalled();
    rolar.mockRestore();
    Object.defineProperty(window, "visualViewport", { value: undefined, configurable: true });
  });

  it("abrir ou fechar um grupo fica guardado no aparelho", () => {
    render(<Casca />);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: /Negócio/ }));
    expect(JSON.parse(localStorage.getItem("teste_menu") ?? "[]")).toEqual(["Módulos", "Negócio"]);
  });
});

/* Atalhos do menu (Walter, 29/12/2026: "a parte do você mais usa poderia ter a
   opção da pessoa de adicionar/editar/ajustar a ordem"). Sem mexer, valem os
   mais usados; depois que a pessoa edita, a lista dela ganha. */
describe("Atalhos do menu: a conta", () => {
  it("adiciona sem repetir e para no limite", () => {
    expect(adicionarAtalho(["a"], "b")).toEqual(["a", "b"]);
    expect(adicionarAtalho(["a"], "a")).toEqual(["a"]);
    const cheia = Array.from({ length: LIMITE_ATALHOS }, (_, i) => `t${i}`);
    expect(adicionarAtalho(cheia, "mais-um")).toEqual(cheia);
  });
  it("tira, muda a ordem e ignora posição que não existe", () => {
    expect(removerAtalho(["a", "b", "c"], "b")).toEqual(["a", "c"]);
    expect(moverAtalho(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moverAtalho(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
    expect(moverAtalho(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });
  it("limpa o que vem torto do aparelho ou do banco", () => {
    expect(limparAtalhos("x")).toBeNull();
    expect(limparAtalhos(["a", 3, "a", "", "b"])).toEqual(["a", "b"]);
    expect(limparAtalhos(Array.from({ length: 20 }, (_, i) => `t${i}`))).toHaveLength(LIMITE_ATALHOS);
  });
});

describe("Atalhos do menu: na folha do celular", () => {
  const abas: AbaDaBarra[] = [{ id: "inicio", titulo: "Início", icon: Home, to: "/app", ativo: true }];
  const tela = (n: number) => ({ id: `t${n}`, titulo: `Tela ${n}`, icon: Boxes, to: `/app/t${n}` });
  const grupos: GrupoDaFolha[] = [
    { titulo: "Criar", tom: "laranja", itens: [1, 2, 3, 4, 5].map(tela) },
    { titulo: "Planejar", tom: "azul", itens: [6, 7, 8, 9, 10].map(tela) },
  ];
  const maisUsados = [{ item: tela(3), tom: "laranja" as const }, { item: tela(7), tom: "azul" as const }];
  const CHAVE = "cria_atalhos_menu_v1:local:criador";
  function Casca({ usados = maisUsados }: { usados?: typeof maisUsados }) {
    const [aberto, setAberto] = useState(true);
    return (
      <MemoryRouter initialEntries={["/app"]}>
        <MenuCelular abas={abas} grupos={grupos} maisUsados={usados} cabecalho={{ nome: "Gabriela", linha: <span>Plano Pro</span> }}
          chaveAbertos="teste_menu_atalhos" abertosPadrao={[]} aberto={aberto} onAbertoChange={setAberto}
          onFeedback={() => {}} onSair={() => {}} />
        <Onde />
      </MemoryRouter>
    );
  }
  // O editor é carregado sob demanda: baixa uma vez antes, pra não estourar o tempo do primeiro teste.
  beforeAll(async () => { await import("./EditarAtalhos"); }, 60_000);
  const bolinhas = () => [...document.querySelectorAll("[data-atalho]")].map((el) => el.getAttribute("data-atalho"));
  const guardado = () => JSON.parse(localStorage.getItem(CHAVE) ?? "null") as { itens: string[] | null } | null;
  const editar = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Editar atalhos" }));
    return within(await screen.findByRole("list", { name: "Atalhos, na ordem" }));
  };

  it("sem mexer, mostra os mais usados e não grava nada", () => {
    render(<Casca />);
    expect(screen.getByText("Você mais usa")).toBeInTheDocument();
    expect(bolinhas()).toEqual(["/app/t3", "/app/t7"]);
    expect(guardado()).toBeNull();
  });

  it("com poucos acessos e sem lista, convida a adicionar em vez de sumir", async () => {
    render(<Casca usados={[]} />);
    expect(screen.getByText("Seus atalhos")).toBeInTheDocument();
    expect(bolinhas()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(await screen.findByText(/Nenhum atalho ainda/)).toBeInTheDocument();
  });

  it("a lista da pessoa ganha dos mais usados e o atalho leva pra tela", () => {
    localStorage.setItem(CHAVE, JSON.stringify({ itens: ["/app/t9", "/app/t1", "/app/sumiu"], pendente: false }));
    render(<Casca />);
    expect(screen.getByText("Seus atalhos")).toBeInTheDocument();
    // "/app/sumiu" não está mais no menu da pessoa: some sem quebrar.
    expect(bolinhas()).toEqual(["/app/t9", "/app/t1"]);
    fireEvent.click(document.querySelector('[data-atalho="/app/t9"]')!);
    expect(screen.getByTestId("onde").textContent).toBe("/app/t9");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("editar: adiciona, muda a ordem pelos botões e tira, guardando a cada toque", async () => {
    render(<Casca />);
    const fila = await editar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Tela 1" }));
    expect(guardado()?.itens).toEqual(["/app/t3", "/app/t7", "/app/t1"]);
    fireEvent.click(fila.getByRole("button", { name: "Subir Tela 1" }));
    expect(guardado()?.itens).toEqual(["/app/t3", "/app/t1", "/app/t7"]);
    fireEvent.click(fila.getByRole("button", { name: "Descer Tela 3" }));
    expect(guardado()?.itens).toEqual(["/app/t1", "/app/t3", "/app/t7"]);
    expect(fila.getByRole("button", { name: "Subir Tela 1" })).toBeDisabled();
    fireEvent.click(fila.getByRole("button", { name: "Tirar Tela 3" }));
    expect(guardado()?.itens).toEqual(["/app/t1", "/app/t7"]);
    // Quem já está na fila sai da lista de adicionar.
    expect(screen.queryByRole("button", { name: "Adicionar Tela 1" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Pronto/ }));
    expect(bolinhas()).toEqual(["/app/t1", "/app/t7"]);
  }, 30_000); // muitas buscas por papel num teste só: folga pra máquina carregada

  it("para em 8 atalhos e avisa", async () => {
    localStorage.setItem(CHAVE, JSON.stringify({ itens: [1, 2, 3, 4, 5, 6, 7].map((n) => `/app/t${n}`), pendente: false }));
    render(<Casca />);
    await editar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Tela 8" }));
    expect(guardado()?.itens).toHaveLength(8);
    expect(screen.getByRole("status")).toHaveTextContent("Chegou nos 8 atalhos");
    expect(screen.getByRole("button", { name: "Adicionar Tela 9" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Tela 9" }));
    expect(guardado()?.itens).toHaveLength(8);
  }, 30_000);

  it("voltar pro automático devolve os mais usados", async () => {
    localStorage.setItem(CHAVE, JSON.stringify({ itens: ["/app/t9"], pendente: false }));
    render(<Casca />);
    expect(bolinhas()).toEqual(["/app/t9"]);
    await editar();
    fireEvent.click(screen.getByRole("button", { name: /Voltar pro automático/ }));
    expect(guardado()?.itens).toBeNull();
    expect(screen.getByText("Você mais usa")).toBeInTheDocument();
    expect(bolinhas()).toEqual(["/app/t3", "/app/t7"]);
  });

  it("cada perfil guarda a sua lista: a do criador não aparece na social mídia", () => {
    localStorage.setItem(CHAVE, JSON.stringify({ itens: ["/app/t9"], pendente: false }));
    render(
      <MemoryRouter initialEntries={["/socialmidia/dashboard"]}>
        <MenuCelular abas={abas} grupos={grupos} cabecalho={{ nome: "Gabriela", linha: null }}
          chaveAbertos="teste_menu_sm" abertosPadrao={[]} aberto onAbertoChange={() => {}} onFeedback={() => {}} onSair={() => {}} />
      </MemoryRouter>,
    );
    expect(bolinhas()).toEqual([]);
  });
});

describe("Atalhos do menu: no computador", () => {
  const topo: ItemDoMenu[] = [
    { id: "inicio", label: "Início", icon: Home, to: "/app", end: true },
    { id: "criar", label: "Criar", icon: Boxes, tom: "laranja", telas: [
      { id: "t1", label: "Tela 1", icon: ListChecks, to: "/app/t1" },
      { id: "t2", label: "Tela 2", icon: ListChecks, to: "/app/t2" },
    ] },
  ];
  const montar = () => render(
    <MemoryRouter initialEntries={["/app"]}>
      <MenuLateral topo={topo} rodape={[]} pinned onTogglePin={() => {}} />
      <Onde />
    </MemoryRouter>,
  );

  it("sem lista própria, a área Atalhos não aparece", () => {
    montar();
    expect(screen.queryByRole("button", { name: "Atalhos" })).toBeNull();
  });

  it("com lista própria, a área Atalhos abre as telas na ordem da pessoa", () => {
    localStorage.setItem("cria_atalhos_menu_v1:local:criador", JSON.stringify({ itens: ["/app/t2", "/app/t1"], pendente: false }));
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Atalhos" }));
    const painel = within(screen.getByRole("menu", { name: "Telas de Atalhos" }));
    expect(painel.getAllByRole("menuitem").map((b) => b.textContent)).toEqual(["Tela 2", "Tela 1"]);
    fireEvent.click(painel.getByRole("menuitem", { name: "Tela 2" }));
    expect(screen.getByTestId("onde").textContent).toBe("/app/t2");
  });
});
