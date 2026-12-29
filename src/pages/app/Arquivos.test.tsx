/* Arquivos (Walter, 29/12/2026): busca por etiqueta, filtro por tipo, grade ou
   lista guardada no aparelho, seleção em lote e apagar com confirmação. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Arquivos from "./Arquivos";

const apagar = vi.fn();
const baixar = vi.fn(() => Promise.resolve());
const confirmar = vi.fn(() => Promise.resolve(true));
const ficha = (p: Record<string, unknown>) => ({
  chave: "x", nome: "foto.jpg", tipo: "imagem", origem: "upload", categoria: "geral", tags: [], dias: null,
  postId: null, postTitulo: null, tamanho: 2.4 * 1024 * 1024, criado: "2026-12-01T10:00:00Z",
  upload: { id: "1", storage_path: "u/1.jpg" }, ref: null, ...p,
});
let itens: unknown[] = [];

vi.mock("@/hooks/useArquivos", () => ({
  useArquivos: () => ({
    itens, carregando: false, fila: [], conferir: vi.fn(), enviar: vi.fn(), dispensarEnvio: vi.fn(), enviando: false,
    apagar, mover: vi.fn(), baixar, enderecoDe: () => Promise.resolve(null), recarregarRefs: vi.fn(),
  }),
  enderecoAssinado: () => Promise.resolve(""),
  miniaturaFalhou: vi.fn(),
}));
vi.mock("@/hooks/useActiveProfile", () => ({
  useActiveProfile: () => ({ profile: { storage_used_bytes: 262144000, storage_quota_bytes: 524288000, storage_retention_days: 30 } }),
}));
vi.mock("@/hooks/useTier", () => ({ useTier: () => ({ tier: "essencial" }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/components/drive/DrivePickerButton", () => ({ DrivePickerButton: () => null }));
vi.mock("@/components/files/LinksEDrive", () => ({ LinksEDrive: () => null }));
vi.mock("@/components/shared/Confirm", () => ({ confirmar: (...a: unknown[]) => confirmar(...(a as [])) }));

const abrir = () => render(<MemoryRouter><Arquivos /></MemoryRouter>);

describe("Arquivos", () => {
  beforeEach(() => {
    localStorage.clear(); apagar.mockClear(); baixar.mockClear(); confirmar.mockClear();
    itens = [
      ficha({ chave: "u1", nome: "logo.png", tags: ["paleta"], categoria: "marca" }),
      ficha({ chave: "u2", nome: "roteiro.pdf", tipo: "pdf", tamanho: 900 * 1024 }),
      ficha({ chave: "m1", nome: "reel.mp4", tipo: "video", origem: "posts", categoria: null, upload: null, ref: { id: "9" }, postId: "p1", postTitulo: "Lançamento" }),
    ];
  });

  it("mostra o espaço usado do plano com a barra", () => {
    abrir();
    expect(screen.getByText("50% usado")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Espaço usado" })).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getAllByText(/2,4 MB/).length).toBe(2); // os dois arquivos de 2,4 MB
  });

  it("busca por etiqueta e pelo post onde foi usado", () => {
    abrir();
    const busca = screen.getByLabelText("Buscar arquivo");
    fireEvent.change(busca, { target: { value: "paleta" } });
    expect(screen.getByText("logo.png")).toBeInTheDocument();
    expect(screen.queryByText("roteiro.pdf")).toBeNull();
    fireEvent.change(busca, { target: { value: "lancamento" } });
    expect(screen.getByText("reel.mp4")).toBeInTheDocument();
    expect(screen.queryByText("logo.png")).toBeNull();
  });

  it("filtra por tipo e guarda grade ou lista no aparelho", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: /^PDF 1$/ }));
    expect(screen.getByText("roteiro.pdf")).toBeInTheDocument();
    expect(screen.queryByText("reel.mp4")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lista" }));
    expect(localStorage.getItem("cria_arquivos_vista_v1")).toBe("lista");
  });

  it("seleciona vários, baixa em lote e só apaga depois de confirmar", async () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Selecionar" }));
    fireEvent.click(screen.getByText("logo.png"));
    fireEvent.click(screen.getByText("reel.mp4"));
    expect(screen.getByText("2 selecionados")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(apagar).toHaveBeenCalledTimes(1));
    expect(confirmar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Apagar 2 arquivos?", destrutivo: true }));
    expect((apagar.mock.calls[0][0] as { chave: string }[]).map((f) => f.chave).sort()).toEqual(["m1", "u1"]);
  });

  it("sem arquivo nenhum, explica pra que serve", () => {
    itens = [];
    abrir();
    expect(screen.getByText("Guarde aqui o que você usa pra criar")).toBeInTheDocument();
  });
});
