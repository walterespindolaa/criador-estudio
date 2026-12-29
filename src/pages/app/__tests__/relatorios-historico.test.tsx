import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

/* Teste de fumaça das duas telas (Walter, 29/12/2026): monta Relatórios e
   Histórico com dados de mentira e confere que a frase do topo, os passos, a
   busca e a ficha do post aparecem. As contas têm teste próprio em
   src/lib/relatorio.test.ts e src/lib/historico.test.ts. */

const HOJE = new Date();
const haDias = (n: number, hora = 22) => { const d = new Date(HOJE.getTime() - n * 864e5); d.setUTCHours(hora, 0, 0, 0); return d.toISOString(); };

const posts = [
  { id: "p1", user_id: "u", title: "Rotina de manhã", format: "reels", platform: "instagram", pillar_id: "pl1", status: "publicado", published_at: haDias(5), cover_url: null, ig_permalink: null, hook: "Você acorda cansado?", caption: "Três hábitos simples", result_reach: null, result_views: null, result_saves: null, result_shares: null, result_comments: null },
  { id: "p2", user_id: "u", title: "Carrossel de dicas", format: "carrossel", platform: "instagram", pillar_id: null, status: "publicado", published_at: haDias(12), cover_url: null, ig_permalink: null, hook: null, caption: "Legenda do carrossel", result_reach: 400, result_views: null, result_saves: 10, result_shares: 2, result_comments: null },
  { id: "p3", user_id: "u", title: "Post antigo campeão", format: "reels", platform: "tiktok", pillar_id: null, status: "publicado", published_at: haDias(200), cover_url: null, ig_permalink: null, hook: null, caption: null, result_reach: 9000, result_views: null, result_saves: 300, result_shares: 40, result_comments: null },
  ...[210, 220, 230, 240].map((n, i) => ({ id: `v${i}`, user_id: "u", title: `Velho ${i}`, format: "foto", platform: "instagram", pillar_id: null, status: "publicado", published_at: haDias(n), cover_url: null, ig_permalink: null, hook: null, caption: null, result_reach: 500, result_views: null, result_saves: 5, result_shares: 1, result_comments: null })),
];
const media = [
  { id: "m1", object_id: "1", media_type: "REELS", caption: "x", permalink: "https://instagram.com/p/1", thumbnail_url: null, posted_at: haDias(5), metrics: { reach: 2400, saved: 80, shares: 12 }, post_id: "p1", posts: { title: "Rotina de manhã", format: "reels", hook: null, pillar_id: "pl1" } },
  { id: "m2", object_id: "2", media_type: "IMAGE", caption: "Direto no Instagram\nsegunda linha", permalink: null, thumbnail_url: null, posted_at: haDias(8), metrics: { reach: 300, saved: null }, post_id: null, posts: null },
];

vi.mock("@/hooks/useHistorico", () => ({
  useHistoricoPosts: () => ({ data: posts, isLoading: false }),
  useLeiturasIg: () => ({ data: new Map([["p1", { post_id: "p1", metrics: { reach: 2400, saved: 80, shares: 12, follows: 7 }, captured_at: "x", permalink: "https://instagram.com/p/1", thumbnail_url: null, media_type: "REELS" }]]) }),
  usePostsEmCriacao: () => ({ data: 2 }),
  useJuntarPilaresDisponivel: () => ({ data: false }),
  useJuntarPilares: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/usePillars", () => ({ usePillars: () => ({ pillars: [{ id: "pl1", name: "Rotina", color: "#EA4918", position: 0 }] }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profile: { role: "user" }, isLoading: false }) }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profile: { name: "Ana Teste", weekly_goal: 3, niche: "rotina" }, isLoading: false }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u" } }) }));
vi.mock("@/hooks/useSequencia", () => ({ useSequenciaSemanal: () => ({ atual: 2, maior: 5, meta: 3, semanas: [], feitosSemana: 1, faltamSemana: 2 }) }));
vi.mock("@/hooks/useSocialInsights", () => ({
  estadoConexaoIg: () => ({ reconectar: false, podePublicar: false }),
  useDailyMetrics: () => ({ data: [] }),
  useMediaInsights: () => ({ data: media }),
  useSocialAccountOwner: () => ({ isOwnAccount: true }),
  useSocialConnection: () => ({ data: { username: "ana", updated_at: haDias(0), followers_count: 1234 }, isLoading: false }),
  useSyncInstagram: () => ({ isPending: false, mutate: vi.fn() }),
}));
vi.mock("@/lib/ai/claude", () => ({ callAIContextBuilder: vi.fn() }));
vi.mock("@/components/kanban/RepurposeSheet", () => ({ RepurposeSheet: ({ mode }: { mode?: string }) => <div data-testid="reaproveitar">{mode}</div> }));
vi.mock("@/components/shared/Confirm", () => ({ confirmar: vi.fn() }));

import Relatorios from "../Relatorios";
import Historico from "../Historico";

describe("Relatórios (tela)", () => {
  it("abre com a frase do período, os números, os passos e os destaques", () => {
    render(<MemoryRouter><Relatorios /></MemoryRouter>);
    expect(screen.getByText(/^Você publicou 2 posts nos últimos 30 dias/)).toBeInTheDocument();
    expect(screen.getByText("O que fazer agora")).toBeInTheDocument();
    expect(screen.getByText("Faltam 2 posts pra bater a meta desta semana")).toBeInTheDocument();
    // Destaque com o motivo em uma linha e link pro post no Histórico.
    const destaque = screen.getByText(/^Reels de .*: .*x o seu alcance médio$/);
    expect(destaque.closest("a")).toHaveAttribute("href", "/app/historico?post=p1");
    // Mídia postada direto no Instagram entra com a primeira linha da legenda.
    expect(screen.getByText("Direto no Instagram")).toBeInTheDocument();
    expect(screen.getByText("Ainda não dá pra dizer")).toBeInTheDocument();
    expect(screen.getByText("1.234")).toBeInTheDocument();
  });

  it("o período vale pra tela inteira", () => {
    render(<MemoryRouter><Relatorios /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "7 dias" }));
    expect(screen.getByText(/^Você publicou 1 post nos últimos 7 dias/)).toBeInTheDocument();
    expect(screen.queryByText("Carrossel de dicas")).not.toBeInTheDocument();
  });
});

describe("Histórico (tela)", () => {
  it("lista por mês, busca na legenda e abre a ficha com os números", () => {
    render(<MemoryRouter initialEntries={["/app/historico"]}><Historico /></MemoryRouter>);
    expect(screen.getByText("Merecem uma segunda vida")).toBeInTheDocument();
    expect(screen.getAllByText("Post antigo campeão").length).toBeGreaterThan(0);
    expect(screen.getByText("7")).toBeInTheDocument(); // total de posts

    fireEvent.change(screen.getByPlaceholderText("Buscar no título, gancho ou legenda"), { target: { value: "habitos" } });
    expect(screen.getByText("Rotina de manhã")).toBeInTheDocument();
    expect(screen.queryByText("Carrossel de dicas")).not.toBeInTheDocument();
    expect(screen.queryByText("Merecem uma segunda vida")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Rotina de manhã"));
    expect(screen.getByText("Você acorda cansado?")).toBeInTheDocument();
    expect(screen.getByText("Reaproveitar em outra rede")).toBeInTheDocument();
    expect(screen.getByText("+7")).toBeInTheDocument(); // seguidores que o post trouxe
  });

  it("abre direto no post que veio na URL", () => {
    render(<MemoryRouter initialEntries={["/app/historico?post=p2"]}><Historico /></MemoryRouter>);
    expect(screen.getByText("Legenda do carrossel")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("dialog")).getByText("Repostar com gancho novo"));
    expect(screen.getByTestId("reaproveitar")).toHaveTextContent("recycle");
  });
});
