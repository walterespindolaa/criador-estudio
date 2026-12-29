import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PostPreviewContent, PostPreviewModal } from "@/components/kanban/PostPreviewModal";

/* Walter, 29/12/2026: a prévia é o que o cliente olha antes de aprovar. Estes
   testes seguram o que não pode voltar atrás: legenda com "mais", lâminas do
   carrossel, story sem legenda, zonas seguras e a folha que fecha. */

const base = {
  title: "Título", hook: "Gancho", caption: "", platform: "instagram", format: "foto",
  userName: "Gabriela", userHandle: "gabi", avatarUrl: null,
};
const longa = "palavra ".repeat(60).trim();

describe("prévia do post", () => {
  it("feed: legenda longa corta no mais e abre no toque", () => {
    render(<PostPreviewContent {...base} caption={longa} />);
    const botao = screen.getByRole("button", { name: "Ver a legenda inteira" });
    expect(botao.textContent).toContain("... mais");
    expect(botao.textContent!.length).toBeLessThan(longa.length);
    fireEvent.click(botao);
    expect(screen.getByRole("button", { name: "Recolher a legenda" }).textContent).toContain(longa);
  });

  it("sem legenda e sem mídia, diz o que falta", () => {
    render(<PostPreviewContent {...base} />);
    expect(screen.getByText("A legenda aparece aqui")).toBeTruthy();
    expect(screen.getByText("Ainda sem foto ou vídeo")).toBeTruthy();
  });

  it("carrossel: seta e teclado trocam a lâmina", () => {
    render(<PostPreviewContent {...base} format="carrossel" carouselMedia={["a.jpg", "b.jpg", "c.jpg"]} sections={[]} />);
    expect(screen.getByText("1/3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Próxima lâmina" }));
    expect(screen.getByText("2/3")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("group"), { key: "ArrowRight" });
    expect(screen.getByText("3/3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Próxima lâmina" })).toBeNull();
  });

  it("reels: zonas seguras ligam e a grade mostra o corte 3:4", () => {
    render(<PostPreviewContent {...base} format="reels" caption="Oi #reels" />);
    expect(screen.getByText("Áudio original · gabi")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Zonas seguras" }));
    expect(screen.getByText("área livre")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Na grade" }));
    // Sem mídia e sem vizinhos não há grade pra conferir: a tela diz isso em vez de um quadro perdido.
    expect(screen.getByText("Ainda não dá pra ver na grade")).toBeTruthy();
    expect(screen.queryByText(/corta pelo centro/)).toBeNull();
  });

  it("grade: com os vizinhos do perfil, o post aparece entre eles", () => {
    const { container } = render(<PostPreviewContent {...base} format="reels" vizinhosDaGrade={["v1.jpg", "v2.jpg"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Na grade" }));
    expect(screen.getByText(/corta pelo centro/)).toBeTruthy();
    expect(container.querySelectorAll('img[src="v1.jpg"], img[src="v2.jpg"]').length).toBe(2);
  });

  it("story: campo de mensagem, sem legenda e sem grade", () => {
    render(<PostPreviewContent {...base} format="story" caption="não aparece no story" />);
    expect(screen.getByText("Enviar mensagem")).toBeTruthy();
    expect(screen.queryByText("não aparece no story")).toBeNull();
    expect(screen.queryByRole("button", { name: "Na grade" })).toBeNull();
  });

  it("modal: tem o nome Prévia e fecha no X", () => {
    const fechar = vi.fn();
    render(<PostPreviewModal {...base} open onOpenChange={fechar} />);
    expect(screen.getByRole("dialog", { name: "Prévia" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fechar prévia" }));
    expect(fechar).toHaveBeenCalledWith(false);
  });
});
