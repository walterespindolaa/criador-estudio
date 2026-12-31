import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/* Walter, 29/12/2026: o popup de publicar da agenda. Nada aqui fala com o
   banco nem com rede social: os painéis que publicam viram dublês e o teste
   confere só o que o popup decide mostrar em cada situação. */
const est = vi.hoisted(() => ({ publicacao: null as Record<string, unknown> | null, conexao: null as Record<string, unknown> | null, midias: [] as Record<string, unknown>[] }));
/* Walter, 31/12/2026: o popup também edita. A gravação (a mesma mutação do
   popup antigo) vira dublê: o teste confere o que foi mandado gravar e quando. */
const grava = vi.hoisted(() => ({
  falha: false,
  mutateAsync: vi.fn(),
  mutate: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({}), rpc: () => ({}) } }));
vi.mock("@/hooks/usePublicarInstagram", () => ({
  usePublicacaoDoPost: () => ({ data: est.publicacao }),
  useConexaoDoPost: () => ({ data: est.conexao, isLoading: false }),
}));
vi.mock("@/hooks/useCriaPostMedia", () => ({ useCriaPostMedia: () => ({ list: { data: est.midias, isLoading: false } }) }));
vi.mock("@/hooks/useCriaPost", () => ({
  useExternalPostCovers: () => ({ data: new Map(), isLoading: false }),
  useUpdateExternalPost: () => ({ mutateAsync: grava.mutateAsync, mutate: grava.mutate, isPending: false }),
}));
vi.mock("@/hooks/usePublicacaoAgenda", () => ({
  useConexoesIgDosPosts: () => ({ data: new Map(), isLoading: false }),
  useAgendarEmLote: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/components/shared/PublicarNoInstagram", () => ({
  PublicarNoInstagram: (p: { rotuloCancelar?: string; antesDeAgir?: () => Promise<void> }) => (
    <div>
      <div data-testid="painel-instagram">{p.rotuloCancelar}</div>
      <button type="button" onClick={() => { void p.antesDeAgir?.().then(() => { document.body.dataset.agiu = "sim"; }, () => { document.body.dataset.agiu = "erro"; }); }}>dublê publicar</button>
    </div>
  ),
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

const acoes = { onClose: vi.fn(), onAbrirCliente: vi.fn(), onAbrirInstagramDoCliente: vi.fn() };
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
  grava.falha = false;
  grava.mutate.mockReset();
  grava.mutateAsync.mockReset();
  grava.mutateAsync.mockImplementation(async () => { if (grava.falha) throw new Error("sem rede"); });
  delete document.body.dataset.agiu;
});

const campoLegenda = () => screen.getByLabelText(/^Legenda/) as HTMLTextAreaElement;

describe("PublicarPelaAgenda", () => {
  it("post aprovado, conectado e com mídia: mostra a prévia e o painel do Instagram com Tirar da fila", () => {
    montar();
    expect(screen.getByText("Reels de janeiro")).toBeTruthy();
    expect(screen.getByText("Cliente Teste")).toBeTruthy();
    expect((screen.getByLabelText("Etapa do post") as HTMLSelectElement).value).toBe("aprovado");
    expect(campoLegenda().value).toBe("Legenda do post");
    expect((screen.getByLabelText("Data") as HTMLInputElement).value).toBe("2099-01-06");
    expect((screen.getByLabelText("Horário") as HTMLInputElement).value).toBe("14:30");
    expect(screen.getByTestId("painel-instagram").textContent).toBe("Tirar da fila");
    expect(screen.queryByText("Pedir aprovação")).toBeNull();
  });

  it("Instagram sem conexão: explica o motivo e oferece conectar o Instagram deste cliente", async () => {
    est.conexao = { connection_id: null, pode_publicar: false, motivo: "A conexão com o Instagram venceu.", username: null };
    montar();
    expect(screen.queryByTestId("painel-instagram")).toBeNull();
    expect(screen.getByText("A conexão com o Instagram venceu.")).toBeTruthy();
    fireEvent.click(screen.getByText("Conectar Instagram deste cliente"));
    expect(screen.getByTestId("convite")).toBeTruthy();
    fireEvent.click(screen.getByText(/Abrir a ficha do cliente/));
    await waitFor(() => expect(acoes.onAbrirInstagramDoCliente).toHaveBeenCalledTimes(1));
  });

  it("sem mídia: não mostra os botões de publicar e leva pro cliente anexar", async () => {
    est.midias = [];
    montar();
    expect(screen.queryByTestId("painel-instagram")).toBeNull();
    fireEvent.click(screen.getByText(/Abrir no cliente pra anexar/));
    await waitFor(() => expect(acoes.onAbrirCliente).toHaveBeenCalledTimes(1));
  });

  it("cliente não aprovou: um toque pede a aprovação", () => {
    montar({}, { ...(post as object), approval_status: "em_producao" });
    fireEvent.click(screen.getByText("Pedir aprovação"));
    expect(grava.mutate).toHaveBeenCalledTimes(1);
    expect(grava.mutate.mock.calls[0][0]).toMatchObject({ id: "p1", patch: { approval_status: "pendente" } });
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
    // Só leitura: nenhum campo editável (legenda vira texto, etapa vira chip, título sem lápis).
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByLabelText("Etapa do post")).toBeNull();
    expect(screen.queryByLabelText("Editar o título")).toBeNull();
    expect(screen.getByText("Legenda do post")).toBeTruthy();
  });
});

/* Walter, 31/12/2026: "um dá para editar legenda, o outro não". O popup único
   edita título, etapa e legenda, e nada digitado se perde. */
describe("PublicarPelaAgenda: edição no lugar", () => {
  it("post em produção (antes abria o popup antigo) abre igual, com legenda editável e etapa no seletor", () => {
    montar({}, { ...(post as object), approval_status: "em_producao" });
    expect(campoLegenda().disabled).toBe(false);
    expect((screen.getByLabelText("Etapa do post") as HTMLSelectElement).value).toBe("em_producao");
    expect(screen.getByLabelText("Data")).toBeTruthy();
  });

  it("legenda grava sozinha depois da pausa, só com o que mudou", async () => {
    vi.useFakeTimers();
    try {
      montar();
      fireEvent.change(campoLegenda(), { target: { value: "Legenda nova" } });
      expect(grava.mutateAsync).not.toHaveBeenCalled();
      await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
      expect(grava.mutateAsync).toHaveBeenCalledTimes(1);
      expect(grava.mutateAsync.mock.calls[0][0]).toEqual({ id: "p1", patch: { caption: "Legenda nova" } });
      expect(screen.getByText("salvo")).toBeTruthy();
    } finally { vi.useRealTimers(); }
  });

  it("publicar com legenda ainda pendente: grava antes de agir", async () => {
    montar();
    fireEvent.change(campoLegenda(), { target: { value: "Legenda de última hora" } });
    fireEvent.click(screen.getByText("dublê publicar"));
    await waitFor(() => expect(document.body.dataset.agiu).toBe("sim"));
    expect(grava.mutateAsync).toHaveBeenCalledTimes(1);
    expect(grava.mutateAsync.mock.calls[0][0]).toEqual({ id: "p1", patch: { caption: "Legenda de última hora" } });
  });

  it("fechar com texto pendente grava e só então fecha", async () => {
    montar();
    fireEvent.change(campoLegenda(), { target: { value: "Quase esqueci" } });
    fireEvent.click(screen.getByRole("button", { name: /close|fechar/i }));
    await waitFor(() => expect(acoes.onClose).toHaveBeenCalledTimes(1));
    expect(grava.mutateAsync.mock.calls[0][0]).toEqual({ id: "p1", patch: { caption: "Quase esqueci" } });
  });

  it("gravação falhou ao fechar: fica aberto com o texto no campo; a segunda tentativa deixa sair", async () => {
    grava.falha = true;
    montar();
    fireEvent.change(campoLegenda(), { target: { value: "Texto que não pode sumir" } });
    fireEvent.click(screen.getByRole("button", { name: /close|fechar/i }));
    await waitFor(() => expect(screen.getByText(/Não salvou, o texto continua aqui/)).toBeTruthy());
    expect(acoes.onClose).not.toHaveBeenCalled();
    expect(campoLegenda().value).toBe("Texto que não pode sumir");
    fireEvent.click(screen.getByRole("button", { name: /close|fechar/i }));
    await waitFor(() => expect(acoes.onClose).toHaveBeenCalledTimes(1));
  });

  it("título: toque vira campo, Enter grava", async () => {
    montar();
    fireEvent.click(screen.getByLabelText("Editar o título"));
    const campo = screen.getByLabelText("Título do post");
    fireEvent.change(campo, { target: { value: "Reels de fevereiro" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(grava.mutateAsync).toHaveBeenCalledTimes(1));
    expect(grava.mutateAsync.mock.calls[0][0]).toEqual({ id: "p1", patch: { title: "Reels de fevereiro" } });
    expect(screen.getByText("Reels de fevereiro")).toBeTruthy();
  });

  it("etapa: trocar no seletor grava a etapa e a hora da mudança", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Etapa do post"), { target: { value: "postado" } });
    expect(grava.mutate).toHaveBeenCalledTimes(1);
    const { id, patch } = grava.mutate.mock.calls[0][0];
    expect(id).toBe("p1");
    expect(patch.approval_status).toBe("postado");
    expect(typeof patch.approval_updated_at).toBe("string");
  });

  it("post já publicado: legenda segue editável, com o aviso de que não muda o que saiu", () => {
    est.publicacao = { publish_status: "publicado" };
    montar();
    expect(campoLegenda().disabled).toBe(false);
    expect(screen.getByText(/muda o registro no Cria, não o que está publicado na rede/)).toBeTruthy();
  });

  it("passou de 2.200 caracteres: avisa, sem travar", () => {
    montar();
    fireEvent.change(campoLegenda(), { target: { value: "a".repeat(2205) } });
    expect(screen.getByText(/Passou do limite do Instagram em 5/)).toBeTruthy();
    expect(campoLegenda().value.length).toBe(2205);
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
