import type { InfoChat, Mensagem, ReacaoMsg } from "@/lib/criakut";

/* CONVERSA ESTILO TELEGRAM (Walter, 29/12/2026: "se o chat na hora do criakut
   tem como fazer estilo telegram"). Aqui mora só a conta: agrupar balões,
   separar por dia, reação, lido e não lido, juntar páginas. Nada de tela nem de
   banco, pra dar pra testar tudo sem montar componente. */

/** Reações aceitas. A lista de verdade vem do banco (criakut_conversa → chat.reacoes);
 *  esta é a reserva e tem que bater com criakut_reacoes_aceitas() da migration. */
export const REACOES_PADRAO = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "👏"];
/** Balões seguidos da mesma pessoa se juntam se a distância for até este tempo. */
export const JANELA_GRUPO_MS = 5 * 60 * 1000;
export const PAGINA_CHAT = 50;

/** Instante em microssegundos. O banco ordena por microssegundo e o Date do
 *  navegador só guarda milissegundo: sem isso, duas mensagens no mesmo
 *  milissegundo podiam trocar de ordem entre a tela e o banco. */
export function instante(iso: string): number {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 0;
  const fracao = /[T ]\d{2}:\d{2}:\d{2}\.(\d+)/.exec(iso)?.[1] ?? "";
  return Math.floor(ms / 1000) * 1_000_000 + Number((fracao + "000000").slice(0, 6));
}

const antes = (a: Mensagem, b: Mensagem) => instante(a.criado_em) - instante(b.criado_em) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Junta mensagens novas nas que a tela já tem (a nova ganha) e devolve em ordem.
 *  Quem não mudou continua o MESMO objeto, pra o balão memorizado não redesenhar.
 *  Se nada mudou, devolve a própria lista de entrada. */
export function mesclarMensagens(atuais: Mensagem[], novas: Mensagem[]): Mensagem[] {
  if (novas.length === 0) return atuais;
  const mapa = new Map(atuais.map((m) => [m.id, m]));
  let mudou = false;
  for (const n of novas) {
    const velha = mapa.get(n.id);
    if (velha && JSON.stringify(velha) === JSON.stringify(n)) continue;
    mapa.set(n.id, n);
    mudou = true;
  }
  if (!mudou) return atuais;
  return [...mapa.values()].sort(antes);
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");
/** Dia de calendário no fuso do aparelho (é o que a pessoa vê no relógio dela). */
export function chaveDia(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
}

/** "Hoje", "Ontem" ou "12 de dez." (com o ano quando não é o atual). */
export function rotuloDia(iso: string, agora: Date = new Date()): string {
  const d = new Date(iso);
  const ontem = new Date(agora); ontem.setDate(agora.getDate() - 1);
  if (d.toDateString() === agora.toDateString()) return "Hoje";
  if (d.toDateString() === ontem.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-BR", d.getFullYear() === agora.getFullYear() ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

export type LinhaChat =
  | { tipo: "dia"; chave: string; rotulo: string }
  /** primeira/ultima: posição no grupo de balões seguidos da mesma pessoa. */
  | { tipo: "msg"; chave: string; m: Mensagem; primeira: boolean; ultima: boolean };

const mesmoGrupo = (a: Mensagem, b: Mensagem) =>
  !a.sistema && !b.sistema && !!a.meu === !!b.meu && !a.eh_entrega && !b.eh_entrega
  && chaveDia(a.criado_em) === chaveDia(b.criado_em)
  && Math.abs(Date.parse(b.criado_em) - Date.parse(a.criado_em)) <= JANELA_GRUPO_MS;

/** A lista que a tela desenha: pílula de dia + balões, já sabendo quem abre e
 *  quem fecha cada grupo (o rabicho e a hora ficam só no último). */
export function montarLinhas(mensagens: Mensagem[], agora: Date = new Date()): LinhaChat[] {
  const linhas: LinhaChat[] = [];
  for (let i = 0; i < mensagens.length; i++) {
    const m = mensagens[i], anterior = mensagens[i - 1], proxima = mensagens[i + 1];
    const dia = chaveDia(m.criado_em);
    if (!anterior || chaveDia(anterior.criado_em) !== dia) linhas.push({ tipo: "dia", chave: `dia-${dia}`, rotulo: rotuloDia(m.criado_em, agora) });
    linhas.push({
      tipo: "msg", chave: m.id, m,
      primeira: !anterior || !mesmoGrupo(anterior, m),
      ultima: !proxima || !mesmoGrupo(m, proxima),
    });
  }
  return linhas;
}

export type ReacaoResumo = { emoji: string; n: number; minha: boolean };
/** Contador por emoji, na ordem em que cada um apareceu. */
export function resumirReacoes(reacoes: ReacaoMsg[] | null | undefined): ReacaoResumo[] {
  const saida: ReacaoResumo[] = [];
  for (const r of reacoes ?? []) {
    if (!r?.emoji) continue;
    const ja = saida.find((s) => s.emoji === r.emoji);
    if (ja) { ja.n += 1; ja.minha = ja.minha || !!r.minha; } else saida.push({ emoji: r.emoji, n: 1, minha: !!r.minha });
  }
  return saida;
}

/** Põe, troca ou tira a reação de UM lado (minha ou da outra pessoa). Uma por
 *  pessoa por mensagem: a anterior daquele lado sempre sai. */
export function definirReacao(reacoes: ReacaoMsg[] | null | undefined, emoji: string | null, minha: boolean): ReacaoMsg[] {
  const resto = (reacoes ?? []).filter((r) => !!r.minha !== minha);
  return emoji ? [...resto, { emoji, minha }] : resto;
}

/** O toque na reação: a mesma de novo tira, outra troca. Igual à criakut_reagir. */
export function alternarReacao(reacoes: ReacaoMsg[] | null | undefined, emoji: string): ReacaoMsg[] {
  const atual = (reacoes ?? []).find((r) => r.minha)?.emoji ?? null;
  return definirReacao(reacoes, atual === emoji ? null : emoji, true);
}

const contaComoNova = (m: Mensagem) => !m.meu && !m.sistema && !m.apagado;

/** Quantas mensagens da outra pessoa chegaram depois de onde eu li. */
export function contarNaoLidas(mensagens: Mensagem[], lidoAte: string | null | undefined): number {
  const corte = lidoAte ? instante(lidoAte) : -Infinity;
  return mensagens.reduce((n, m) => n + (contaComoNova(m) && instante(m.criado_em) > corte ? 1 : 0), 0);
}

/** Quantas da outra pessoa vieram depois da última que eu vi na tela (o número do botão "ir pro fim"). */
export function novasDepoisDe(mensagens: Mensagem[], vistoId: string | null): number {
  if (!vistoId) return 0;
  const i = mensagens.findIndex((m) => m.id === vistoId);
  if (i < 0) return 0;
  return mensagens.slice(i + 1).filter(contaComoNova).length;
}

/** Os tiques da MINHA mensagem: um = enviada, dois = a outra pessoa já leu. */
export function statusLeitura(m: Mensagem, outroLeuAte: string | null | undefined): "enviada" | "lida" | null {
  if (!m.meu || m.sistema || m.apagado) return null;
  return outroLeuAte && instante(m.criado_em) <= instante(outroLeuAte) ? "lida" : "enviada";
}

/** Dá pra editar ou apagar? Só a minha, sem ser entrega, dentro do prazo do banco. */
export function podeMexer(m: Mensagem, minutos: number, agora: number = Date.now()): boolean {
  if (!m.meu || m.sistema || m.apagado || m.eh_entrega || !(minutos > 0)) return false;
  return agora - Date.parse(m.criado_em) < minutos * 60_000;
}

/** Anexo que dá pra mostrar como foto dentro do balão (HEIC o navegador não abre). */
export function ehImagem(nome: string | null | undefined): boolean {
  return /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(nome ?? "");
}

/** Uma linha curta pra citar a mensagem (barra de resposta e balão citado). */
export function trechoMensagem(m: { texto: string | null; anexo_nome: string | null; apagado?: boolean }, max = 90): string {
  if (m.apagado) return "Mensagem apagada";
  const t = (m.texto ?? "").replace(/\s+/g, " ").trim();
  if (t) return t.length > max ? `${t.slice(0, max - 1)}…` : t;
  return m.anexo_nome ? (ehImagem(m.anexo_nome) ? "Foto" : m.anexo_nome) : "Mensagem";
}

/** Troca uma mensagem na lista sem mexer nas outras. Devolve a mesma lista se o id não está nela. */
export function trocarMensagem(lista: Mensagem[], id: string, mudar: (m: Mensagem) => Mensagem): Mensagem[] {
  const i = lista.findIndex((m) => m.id === id);
  if (i < 0) return lista;
  const copia = lista.slice();
  copia[i] = mudar(lista[i]);
  return copia;
}

/** Linha de criakut_mensagens do jeito que o tempo real entrega (UPDATE de edição, apagar ou moderação). */
export type LinhaMensagemAoVivo = {
  id: string; texto: string | null; anexo_url: string | null; anexo_nome: string | null;
  editado_em: string | null; apagado_em: string | null; tem_contato?: boolean;
};

/** Aplica uma edição ou um apagar que chegou ao vivo, inclusive no trecho citado de quem respondeu a ela. */
export function aplicarMudancaAoVivo(lista: Mensagem[], linha: LinhaMensagemAoVivo): Mensagem[] {
  const apagado = !!linha.apagado_em;
  let mudou = false;
  const nova = lista.map((m) => {
    if (m.id === linha.id) {
      mudou = true;
      return {
        ...m, texto: linha.texto, anexo_url: linha.anexo_url, anexo_nome: linha.anexo_nome, editado_em: linha.editado_em, apagado,
        tem_contato: linha.tem_contato ?? m.tem_contato, reacoes: apagado ? [] : m.reacoes,
      };
    }
    if (m.responde_a?.id === linha.id) {
      mudou = true;
      return { ...m, responde_a: { ...m.responde_a, texto: linha.texto ? linha.texto.slice(0, 140) : null, anexo_nome: linha.anexo_nome, apagado } };
    }
    return m;
  });
  return mudou ? nova : lista;
}

/** O banco já tem a conversa nova? (migration 20261229000200). Sem ela, a tela
 *  esconde resposta, reação, tiques, editar e apagar, e segue como era. */
export function chatNovo(chat: InfoChat | null | undefined): chat is InfoChat {
  return !!chat && typeof chat.versao === "number" && chat.versao >= 2;
}
