import { describe, expect, it, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { Conversa, Mensagem } from "@/lib/criakut";
import type { useChatCriakut } from "@/hooks/useCriakutChat";

/* Conversa estilo Telegram (Walter, 29/12/2026). O que este teste garante:
   com o banco antigo (sem o bloco chat) a tela abre sem quebrar e sem nada do
   que é novo; com o banco novo aparecem citação, reação, tiques e "apagada". */
vi.mock("@/hooks/useCriakut", () => ({
  ACEITA_ANEXO: "image/*",
  anexoPermitido: () => null,
  useMandarMensagem: () => ({ isPending: false, mutateAsync: vi.fn().mockResolvedValue({ aviso_contato: false }) }),
}));
import { ConversaChat } from "./ConversaChat";

beforeAll(() => { Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo; });

const base = { anexo_url: null, anexo_nome: null, eh_entrega: false, sistema: false, tem_contato: false };
const agora = Date.now();
const iso = (minAtras: number) => new Date(agora - minAtras * 60_000).toISOString();
const mensagens: Mensagem[] = [
  { ...base, id: "m1", meu: false, texto: "Oi, consegue pra sexta?", criado_em: iso(30), reacoes: [{ emoji: "👍", minha: true }] },
  { ...base, id: "m2", meu: true, texto: "Consigo sim", criado_em: iso(20), responde_a: { id: "m1", meu: false, texto: "Oi, consegue pra sexta?", anexo_nome: null, apagado: false } },
  { ...base, id: "m3", meu: false, texto: null, criado_em: iso(10), apagado: true },
  { ...base, id: "m4", meu: true, texto: "Mando o roteiro hoje", criado_em: iso(5), editado_em: iso(4) },
];
const conversa = (chat: Conversa["chat"]): Conversa => ({
  proposta: { id: "p1", titulo: "Reels", escopo: null, valor_centavos: null, unidade: "peca", prazo: null, recorrente: false, status: "aberta", origem: "pedido", ponte: null,
    fechado_em: null, contratado_entregou_em: null, concluido_em: null, pago_em: null, recebido_em: null, criado_em: iso(60) },
  papel: "contratante", outro: { nome: "Bruno Lima", slug: "bruno", foto_url: null, funcao: "designer" },
  minha_vez: false, tem_entrega: false, ja_avaliei: false, mensagens, chat,
});
const fazerChat = (novo: boolean) => {
  const reagir = vi.fn();
  const chat = {
    novo, mensagens, temMais: false, buscando: false, carregarAntigas: vi.fn().mockResolvedValue([]), outroDigitando: false,
    avisarDigitando: vi.fn(), marcarLida: vi.fn().mockResolvedValue(undefined),
    reagir: { mutate: reagir }, editar: { isPending: false, mutateAsync: vi.fn() }, apagar: { mutate: vi.fn() },
  } as unknown as ReturnType<typeof useChatCriakut>;
  return { chat, reagir };
};

// 30 s: a primeira montagem carrega os ícones e as janelas do Radix, e em máquina ocupada passa dos 5 s padrão.
describe("ConversaChat", { timeout: 30_000 }, () => {
  it("banco novo: citação, reação, tiques, editada e mensagem apagada", () => {
    const { chat, reagir } = fazerChat(true);
    const c = conversa({ versao: 2, tem_mais: false, outro_leu_ate: iso(15), eu_li_ate: iso(1), minutos_editar: 60, reacoes: ["👍", "❤️"], bloqueada: false });
    render(<ConversaChat id="p1" c={c} chat={chat} ativa onDenunciar={vi.fn()} />);
    expect(screen.getByText("Bruno")).toBeInTheDocument();                 // nome de quem foi citado
    expect(screen.getAllByText("Oi, consegue pra sexta?")).toHaveLength(2); // o balão e a citação
    expect(screen.getByText("Mensagem apagada")).toBeInTheDocument();
    expect(screen.getByText("editada")).toBeInTheDocument();
    expect(screen.getAllByLabelText("Lida")).toHaveLength(1);              // m2 foi lida, m4 ainda não
    expect(screen.getAllByLabelText("Enviada")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /👍 1, sua reação/ }));
    expect(reagir).toHaveBeenCalledWith({ mensagem: "m1", emoji: "👍" });
    expect(screen.getByPlaceholderText("Mensagem")).toBeInTheDocument();
  });

  it("banco antigo (sem a migration): abre igual a antes, sem tique e sem reagir", () => {
    const { chat, reagir } = fazerChat(false);
    render(<ConversaChat id="p1" c={conversa(undefined)} chat={chat} ativa onDenunciar={vi.fn()} />);
    expect(screen.getByText("Mando o roteiro hoje")).toBeInTheDocument();
    expect(screen.queryByLabelText("Lida")).toBeNull();
    expect(screen.queryByLabelText("Enviada")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /👍 1/ }));
    expect(reagir).not.toHaveBeenCalled();
    expect(chat.marcarLida).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText("Mensagem")).toBeInTheDocument();
  });

  it("conversa bloqueada ou encerrada: sem campo de escrever", () => {
    const { chat } = fazerChat(true);
    const c = conversa({ versao: 2, tem_mais: false, outro_leu_ate: null, eu_li_ate: null, minutos_editar: 60, reacoes: ["👍"], bloqueada: true });
    render(<ConversaChat id="p1" c={c} chat={chat} ativa onDenunciar={vi.fn()} />);
    expect(screen.queryByPlaceholderText("Mensagem")).toBeNull();
    expect(screen.getByText("Conversa encerrada.")).toBeInTheDocument();
  });
});
