import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Mensagem } from "@/lib/criakut";
import {
  REACOES_PADRAO, alternarReacao, aplicarMudancaAoVivo, chatNovo, chaveDia, contarNaoLidas, definirReacao, ehImagem, instante, mesclarMensagens,
  montarLinhas, novasDepoisDe, podeMexer, resumirReacoes, rotuloDia, statusLeitura, trechoMensagem, trocarMensagem,
} from "@/lib/criakutChat";

/* Conversa estilo Telegram do Criakut (Walter, 29/12/2026): a conta por trás
   dos balões. Horários sem "Z" de propósito: valem no fuso de quem roda o teste. */
const msg = (id: string, criado_em: string, extra: Partial<Mensagem> = {}): Mensagem => ({
  id, meu: false, texto: `texto ${id}`, anexo_url: null, anexo_nome: null, eh_entrega: false, sistema: false, tem_contato: false, criado_em, ...extra,
});

describe("instante", () => {
  it("ordena por microssegundo, que o Date sozinho perde", () => {
    expect(instante("2026-12-29T10:00:00.123456+00:00")).toBeLessThan(instante("2026-12-29T10:00:00.123457+00:00"));
  });
  it("entende horário sem fração e com fuso diferente", () => {
    expect(instante("2026-12-29T10:00:00+00:00")).toBe(instante("2026-12-29T07:00:00-03:00"));
    expect(instante("2026-12-29T10:00:00.5+00:00") - instante("2026-12-29T10:00:00+00:00")).toBe(500_000);
  });
  it("data inválida vira zero em vez de quebrar a ordenação", () => {
    expect(instante("nada")).toBe(0);
  });
});

describe("mesclarMensagens", () => {
  const a = msg("a", "2026-12-29T10:00:00"), b = msg("b", "2026-12-29T10:01:00"), c = msg("c", "2026-12-29T10:02:00");
  it("junta página antiga com as últimas, em ordem e sem repetir", () => {
    expect(mesclarMensagens([b, c], [a, b]).map((m) => m.id)).toEqual(["a", "b", "c"]);
  });
  it("a versão nova da mensagem ganha", () => {
    const editada = { ...b, texto: "mudou", editado_em: "2026-12-29T10:05:00" };
    expect(mesclarMensagens([a, b], [editada])[1].texto).toBe("mudou");
  });
  it("quem não mudou continua o mesmo objeto (o balão memorizado não redesenha)", () => {
    const r = mesclarMensagens([a, b], [{ ...a }, c]);
    expect(r[0]).toBe(a);
    expect(r[1]).toBe(b);
  });
  it("sem nada novo devolve a mesma lista", () => {
    const lista = [a, b];
    expect(mesclarMensagens(lista, [{ ...b }])).toBe(lista);
    expect(mesclarMensagens(lista, [])).toBe(lista);
  });
  it("mesmo horário: desempata pelo id, igual ao banco", () => {
    const x = msg("2", "2026-12-29T10:00:00"), y = msg("1", "2026-12-29T10:00:00");
    expect(mesclarMensagens([x], [y]).map((m) => m.id)).toEqual(["1", "2"]);
  });
  it("aguenta 600 mensagens chegando em páginas", () => {
    const todas = Array.from({ length: 600 }, (_, i) => msg(`m${String(i).padStart(4, "0")}`, new Date(2026, 11, 1, 0, i).toISOString()));
    let tela: Mensagem[] = [];
    for (let i = 600; i > 0; i -= 50) tela = mesclarMensagens(tela, todas.slice(i - 50, i));
    expect(tela).toHaveLength(600);
    expect(tela.map((m) => m.id)).toEqual(todas.map((m) => m.id));
  });
});

describe("separador de dia", () => {
  const agora = new Date(2026, 11, 29, 15, 0);
  it("chaveDia usa o dia do relógio da pessoa", () => {
    expect(chaveDia("2026-12-29T00:10:00")).toBe("2026-12-29");
    expect(chaveDia("2026-12-28T23:50:00")).toBe("2026-12-28");
  });
  it("Hoje, Ontem, data curta e data com ano", () => {
    expect(rotuloDia("2026-12-29T09:00:00", agora)).toBe("Hoje");
    expect(rotuloDia("2026-12-28T23:00:00", agora)).toBe("Ontem");
    expect(rotuloDia("2026-12-12T09:00:00", agora)).toMatch(/^12 de dez/);
    expect(rotuloDia("2025-03-05T09:00:00", agora)).toMatch(/2025/);
  });
  it("uma pílula por dia, antes da primeira mensagem do dia", () => {
    const linhas = montarLinhas([
      msg("a", "2026-12-27T10:00:00"), msg("b", "2026-12-28T23:59:00"), msg("c", "2026-12-29T00:01:00"), msg("d", "2026-12-29T09:00:00"),
    ], agora);
    expect(linhas.map((l) => (l.tipo === "dia" ? l.rotulo.replace(/^27 de dez.*/, "27") : l.m.id))).toEqual(["27", "a", "Ontem", "b", "Hoje", "c", "d"]);
  });
  it("conversa vazia não gera linha nenhuma", () => {
    expect(montarLinhas([])).toEqual([]);
  });
});

describe("agrupar balões seguidos", () => {
  const grupos = (ms: Mensagem[]) => montarLinhas(ms).flatMap((l) => (l.tipo === "msg" ? [`${l.m.id}:${l.primeira ? "P" : ""}${l.ultima ? "U" : ""}`] : []));
  it("mesma pessoa em até 5 minutos vira um grupo", () => {
    expect(grupos([msg("a", "2026-12-29T10:00:00"), msg("b", "2026-12-29T10:02:00"), msg("c", "2026-12-29T10:06:00")])).toEqual(["a:P", "b:", "c:U"]);
  });
  it("troca de pessoa quebra o grupo", () => {
    expect(grupos([msg("a", "2026-12-29T10:00:00"), msg("b", "2026-12-29T10:01:00", { meu: true }), msg("c", "2026-12-29T10:02:00", { meu: true })]))
      .toEqual(["a:PU", "b:P", "c:U"]);
  });
  it("mais de 5 minutos quebra o grupo", () => {
    expect(grupos([msg("a", "2026-12-29T10:00:00"), msg("b", "2026-12-29T10:05:01")])).toEqual(["a:PU", "b:PU"]);
  });
  it("virada de dia quebra o grupo mesmo com 2 minutos de distância", () => {
    expect(grupos([msg("a", "2026-12-28T23:59:00"), msg("b", "2026-12-29T00:01:00")])).toEqual(["a:PU", "b:PU"]);
  });
  it("mensagem de sistema e entrega ficam sozinhas", () => {
    expect(grupos([
      msg("a", "2026-12-29T10:00:00"), msg("s", "2026-12-29T10:00:30", { sistema: true, meu: null as unknown as boolean }),
      msg("b", "2026-12-29T10:01:00"), msg("e", "2026-12-29T10:01:30", { eh_entrega: true }),
    ])).toEqual(["a:PU", "s:PU", "b:PU", "e:PU"]);
  });
});

describe("reações", () => {
  it("conta por emoji e marca a minha", () => {
    expect(resumirReacoes([{ emoji: "👍", minha: false }, { emoji: "👍", minha: true }, { emoji: "🔥", minha: false }]))
      .toEqual([{ emoji: "👍", n: 2, minha: true }, { emoji: "🔥", n: 1, minha: false }]);
    expect(resumirReacoes(undefined)).toEqual([]);
  });
  it("tocar numa reação nova põe a minha", () => {
    expect(alternarReacao([], "👍")).toEqual([{ emoji: "👍", minha: true }]);
  });
  it("tocar na mesma de novo tira", () => {
    expect(alternarReacao([{ emoji: "👍", minha: true }], "👍")).toEqual([]);
  });
  it("tocar em outra troca: uma reação por pessoa por mensagem", () => {
    const r = alternarReacao([{ emoji: "👍", minha: true }, { emoji: "👍", minha: false }], "❤️");
    expect(r).toEqual([{ emoji: "👍", minha: false }, { emoji: "❤️", minha: true }]);
    expect(r.filter((x) => x.minha)).toHaveLength(1);
  });
  it("a reação da outra pessoa não mexe na minha", () => {
    expect(definirReacao([{ emoji: "👍", minha: true }], "😂", false)).toEqual([{ emoji: "👍", minha: true }, { emoji: "😂", minha: false }]);
    expect(definirReacao([{ emoji: "👍", minha: true }, { emoji: "😂", minha: false }], null, false)).toEqual([{ emoji: "👍", minha: true }]);
  });
  it("a lista de reserva é a mesma que o banco aceita (criakut_reacoes_aceitas)", () => {
    const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/20261229000210_criakut_chat_respostas_reacoes_leitura.sql"), "utf8");
    const linha = /select array\[(.+?)\];/.exec(sql)?.[1] ?? "";
    expect(linha.split(",").map((s) => s.trim().replace(/^'|'$/g, ""))).toEqual(REACOES_PADRAO);
  });
});

describe("lido e não lido", () => {
  const ms = [
    msg("a", "2026-12-29T10:00:00.000000+00:00"),
    msg("b", "2026-12-29T10:01:00.000000+00:00", { meu: true }),
    msg("s", "2026-12-29T10:02:00.000000+00:00", { sistema: true }),
    msg("c", "2026-12-29T10:03:00.000000+00:00"),
    msg("d", "2026-12-29T10:04:00.000000+00:00", { apagado: true }),
    msg("e", "2026-12-29T10:05:00.000000+00:00"),
  ];
  it("nunca li: conta só as da outra pessoa (sem as minhas, as de sistema e as apagadas)", () => {
    expect(contarNaoLidas(ms, null)).toBe(3);
  });
  it("conta só o que chegou depois de onde eu li", () => {
    expect(contarNaoLidas(ms, "2026-12-29T10:00:30+00:00")).toBe(2);
    expect(contarNaoLidas(ms, "2026-12-29T10:03:00.000000+00:00")).toBe(1);
    expect(contarNaoLidas(ms, "2026-12-29T10:06:00+00:00")).toBe(0);
  });
  it("o número do botão de ir pro fim: novas depois da última que eu vi", () => {
    expect(novasDepoisDe(ms, "a")).toBe(2);
    expect(novasDepoisDe(ms, "e")).toBe(0);
    expect(novasDepoisDe(ms, null)).toBe(0);
    expect(novasDepoisDe(ms, "nao-existe")).toBe(0);
  });
  it("tiques: um enquanto a outra pessoa não leu, dois depois", () => {
    const minha = ms[1];
    expect(statusLeitura(minha, null)).toBe("enviada");
    expect(statusLeitura(minha, "2026-12-29T10:00:59+00:00")).toBe("enviada");
    expect(statusLeitura(minha, "2026-12-29T10:01:00.000000+00:00")).toBe("lida");
    expect(statusLeitura(minha, "2026-12-29T12:00:00+00:00")).toBe("lida");
  });
  it("mensagem da outra pessoa, de sistema ou apagada não tem tique", () => {
    expect(statusLeitura(ms[0], "2026-12-29T12:00:00+00:00")).toBeNull();
    expect(statusLeitura({ ...ms[1], apagado: true }, "2026-12-29T12:00:00+00:00")).toBeNull();
    expect(statusLeitura({ ...ms[1], sistema: true }, "2026-12-29T12:00:00+00:00")).toBeNull();
  });
});

describe("editar e apagar", () => {
  const agora = Date.parse("2026-12-29T11:00:00Z");
  const minha = msg("a", "2026-12-29T10:30:00Z", { meu: true });
  it("só a minha, dentro do prazo", () => {
    expect(podeMexer(minha, 60, agora)).toBe(true);
    expect(podeMexer(minha, 20, agora)).toBe(false);
    expect(podeMexer({ ...minha, meu: false }, 60, agora)).toBe(false);
  });
  it("entrega, apagada e sistema nunca; sem prazo do banco também não", () => {
    expect(podeMexer({ ...minha, eh_entrega: true }, 60, agora)).toBe(false);
    expect(podeMexer({ ...minha, apagado: true }, 60, agora)).toBe(false);
    expect(podeMexer({ ...minha, sistema: true }, 60, agora)).toBe(false);
    expect(podeMexer(minha, 0, agora)).toBe(false);
  });
  it("apagar ao vivo: some o texto, as reações e o trecho citado em quem respondeu", () => {
    const original = msg("a", "2026-12-29T10:00:00Z", { reacoes: [{ emoji: "👍", minha: true }] });
    const resposta = msg("b", "2026-12-29T10:01:00Z", { responde_a: { id: "a", meu: false, texto: "texto a", anexo_nome: null, apagado: false } });
    const outra = msg("c", "2026-12-29T10:02:00Z");
    const r = aplicarMudancaAoVivo([original, resposta, outra], { id: "a", texto: null, anexo_url: null, anexo_nome: null, editado_em: null, apagado_em: "2026-12-29T10:03:00Z" });
    expect(r[0]).toMatchObject({ apagado: true, texto: null, reacoes: [] });
    expect(r[1].responde_a).toMatchObject({ apagado: true, texto: null });
    expect(r[2]).toBe(outra);
  });
  it("editar ao vivo: troca o texto e marca como editada", () => {
    const r = aplicarMudancaAoVivo([minha], { id: "a", texto: "novo", anexo_url: null, anexo_nome: null, editado_em: "2026-12-29T10:40:00Z", apagado_em: null });
    expect(r[0]).toMatchObject({ texto: "novo", editado_em: "2026-12-29T10:40:00Z", apagado: false });
  });
  it("mudança em mensagem que a tela não tem não mexe em nada", () => {
    const lista = [minha];
    expect(aplicarMudancaAoVivo(lista, { id: "zz", texto: "x", anexo_url: null, anexo_nome: null, editado_em: null, apagado_em: null })).toBe(lista);
    expect(trocarMensagem(lista, "zz", (m) => ({ ...m, texto: "x" }))).toBe(lista);
  });
});

describe("peças pequenas", () => {
  it("foto dentro do balão só pra formato que o navegador abre", () => {
    expect(ehImagem("foto.JPG")).toBe(true);
    expect(ehImagem("https://x.supabase.co/a/b.webp")).toBe(true);
    expect(ehImagem("foto.heic")).toBe(false);
    expect(ehImagem("contrato.pdf")).toBe(false);
    expect(ehImagem(null)).toBe(false);
  });
  it("trecho citado: texto cortado, foto, arquivo ou apagada", () => {
    expect(trechoMensagem({ texto: "  oi\n tudo   bem ", anexo_nome: null })).toBe("oi tudo bem");
    expect(trechoMensagem({ texto: "a".repeat(200), anexo_nome: null }, 20)).toHaveLength(20);
    expect(trechoMensagem({ texto: null, anexo_nome: "capa.png" })).toBe("Foto");
    expect(trechoMensagem({ texto: null, anexo_nome: "roteiro.pdf" })).toBe("roteiro.pdf");
    expect(trechoMensagem({ texto: "segredo", anexo_nome: null, apagado: true })).toBe("Mensagem apagada");
  });
  it("sem a migration do chat (bloco chat ausente) a tela fica no modo antigo", () => {
    expect(chatNovo(undefined)).toBe(false);
    expect(chatNovo(null)).toBe(false);
    expect(chatNovo({ versao: 2, tem_mais: false, outro_leu_ate: null, eu_li_ate: null, minutos_editar: 60, reacoes: [], bloqueada: false })).toBe(true);
  });
});
