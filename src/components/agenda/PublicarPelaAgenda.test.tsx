import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/* Walter, 29/12/2026: o popup de publicar da agenda. Nada aqui fala com o
   banco nem com rede social: os painéis que publicam viram dublês e o teste
   confere só o que o popup decide mostrar em cada situação. */
const est = vi.hoisted(() => ({ publicacao: null as Record<string, unknown> | null, conexao: null as Record<string, unknown> | null, midias: [] as Record<string, unknown>[] }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({}), rpc: () => ({}) } }));
vi.mock("@/hooks/usePublicarInstagram", () => ({
  usePublicacaoDoPost: () => ({ data: est.publicacao }),
  useConexaoDoPost: () => ({ data: est.conexao, isLoading: false }),
}));
vi.mock("@/hooks/useCriaPostMedia", () => ({ useCriaPostMedia: () => ({ list: { data: est.midias, isLoading: false } }) }));
vi.mock("@/hooks/useCriaPost", () => ({ useExternalPostCovers: () => ({ data: new Map(), isLoading: false }) }));
vi.mock("@/hooks/usePublicacaoAgenda", () => ({
  useConexoesIgDosPosts: () => ({ data: new Map(), isLoading: false }),
  useAgendarEmLote: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/components/shared/PublicarNoInstagram", () => ({
  PublicarNoInstagram: (p: { rotuloCancelar?: string }) => <div data-testid="painel-instagram">{p.rotuloCancelar}</div>,
}));
vi.mock("@/components/shared/PublicarNasRedes", () => ({
  PublicarNaRede: (p: { rede: string }) => <div data-testid="painel-rede">{p.rede}</div>,
}));
vi.mock("@/components/accounts/ConviteInstagramCliente", () => ({ ConviteInstagramCliente: () => <div data-testid="convite" /> }));

import { PublicarPelaAgenda, SelosPublicacaoAgenda } from "./PublicarPelaAgenda";

const post = {
  id: "p1", title: "Reels de janeiro", platform: "instagram", format: "reels", caption: "Legenda do post",
  approval_status: "aprovado", scheduled_date: "2099-01-06", scheduled_time: "14:30:00", external_client_id: "c1",
} as never;
const cliente = { name: "Cliente Teste", crm_client_id: "crm1", instagram_handle: "clienteteste" };
const video = { id: "m1", file_type: "video/mp4", view_url: null, thumbnail_url: null };
const foto = { id: "m2", file_type: "image/jpeg", view_url: null, thumbnail_url: null };

const acoes = { onClose: vi.fn(), onEditar: vi.fn(), onAbrirCliente: vi.fn(), onAbrirInstagramDoCliente: vi.fn(), onPedirAprovacao: vi.fn() };
function montar(extra: Record<string, unknown> = {}, p: unknown = post) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <PublicarPelaAgenda post={p as never} cliente={cliente} {...acoes} {...extra} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  est.publicacao = null;
  est.conexao = { connection_id: "x", pode_publicar: true, motivo: null, username: "clienteteste" };
  est.midias = [video];
  Object.values(acoes).forEach((f) => f.mockClear());
});

describe("PublicarPelaAgenda", () => {
  it("post aprovado, conectado e com mídia: mostra a prévia e o painel do Instagram com Tirar da fila", () => {
    montar();
    expect(screen.getByText("Reels de janeiro")).toBeTruthy();
    expect(screen.getByText("Cliente Teste")).toBeTruthy();
    expect(screen.getByText("Aprovado pelo cliente")).toBeTruthy();
    expect(screen.getByText("Legenda do post")).toBeTruthy();
    expect((screen.getByLabelText("Data") as HTMLInputElement).value).toBe("2099-01-06");
    expect((screen.getByLabelText("Horário") as HTMLInputElement).value).toBe("14:30");
    expect(screen.getByTestId("painel-instagram").textContent).toBe("Tirar da fila");
    expect(screen.queryByText("Pedir aprovação")).toBeNull();
  });

  it("Instagram sem conexão: explica o motivo e oferece conectar o Instagram deste cliente", () => {
    est.conexao = { connection_id: null, pode_publicar: false, motivo: "A conexão com o Instagram venceu.", username: null };
    montar();
    expect(screen.queryByTestId("painel-instagram")).toBeNull();
    expect(screen.getByText("A conexão com o Instagram venceu.")).toBeTruthy();
    fireEvent.click(screen.getByText("Conectar Instagram deste cliente"));
    expect(screen.getByTestId("convite")).toBeTruthy();
    fireEvent.click(screen.getByText(/Abrir a ficha do cliente/));
    expect(acoes.onAbrirInstagramDoCliente).toHaveBeenCalledTimes(1);
  });

  it("sem mídia: não mostra os botões de publicar e leva pro cliente anexar", () => {
    est.midias = [];
    montar();
    expect(screen.queryByTestId("painel-instagram")).toBeNull();
    fireEvent.click(screen.getByText(/Abrir no cliente pra anexar/));
    expect(acoes.onAbrirCliente).toHaveBeenCalledTimes(1);
  });

  it("cliente não aprovou: um toque pede a aprovação", () => {
    montar({}, { ...(post as object), approval_status: "em_producao" });
    fireEvent.click(screen.getByText("Pedir aprovação"));
    expect(acoes.onPedirAprovacao).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("painel-instagram")).toBeTruthy();
  });

  it("troca de destino abre o painel da rede escolhida", () => {
    montar();
    fireEvent.click(screen.getByRole("tab", { name: "YouTube" }));
    expect(screen.getByTestId("painel-rede").textContent).toBe("youtube");
  });

  it("post só de foto: TikTok avisa que só recebe vídeo", () => {
    est.midias = [foto];
    montar({}, { ...(post as object), format: "carrossel" });
    fireEvent.click(screen.getByRole("tab", { name: "TikTok" }));
    expect(screen.queryByTestId("painel-rede")).toBeNull();
    expect(screen.getByText(/O TikTok só recebe vídeo/)).toBeTruthy();
  });

  it("equipe só de ver: sem painel de publicar, sem editar e com a data travada", () => {
    montar({ soVer: true });
    expect(screen.queryByTestId("painel-instagram")).toBeNull();
    expect(screen.getByText(/só pra ver/)).toBeTruthy();
    expect((screen.getByLabelText("Data") as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByText(/Editar título/)).toBeNull();
  });
});

describe("SelosPublicacaoAgenda", () => {
  it("erro mostra o motivo e o Tentar de novo sem disparar o clique do card", () => {
    const card = vi.fn(); const tentar = vi.fn();
    render(
      <div onClick={card}>
        <SelosPublicacaoAgenda onTentarDeNovo={tentar}
          selos={[{ rede: "instagram", txt: "Não saiu", tom: "erro", link: null, motivo: "Vídeo recusado" }]} />
      </div>,
    );
    expect(screen.getByText("Vídeo recusado")).toBeTruthy();
    fireEvent.click(screen.getByText("Tentar de novo"));
    expect(tentar).toHaveBeenCalledTimes(1);
    expect(card).not.toHaveBeenCalled();
  });

  it("sem selo não desenha nada", () => {
    const { container } = render(<SelosPublicacaoAgenda selos={[]} />);
    expect(container.innerHTML).toBe("");
  });
});
