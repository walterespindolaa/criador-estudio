/* CAIXA DE MENSAGENS DO PRESTADOR (Walter, 29/12/2026: "identificar o fluxo de
   comunicação entre eles e a social media e também com o Criakut pra eles
   conseguirem receber as mensagens de lá").

   O designer, o editor e o filmmaker conversam em dois lugares: no card de
   cada peça (com a agência) e nas propostas do Criakut (com quem contrata).
   Aqui as duas listas viram UMA, no formato de app de mensagem: a mais recente
   em cima, com o número do que ainda não foi lido. Só lógica pura neste
   arquivo, pra dar pra testar sem tela nem banco. */

/** Uma peça com conversa, do jeito que `parceiro_minhas_conversas()` devolve. */
export type ConversaDaDemanda = {
  post_id: string;
  titulo: string | null;
  formato: string | null;
  producao_status: string;
  prazo_producao: string | null;
  agencia_id: string;
  agencia_nome: string;
  cliente_nome: string;
  cliente_cor: string | null;
  cliente_logo: string | null;
  ultima_texto: string;
  ultima_papel: string;
  ultima_em: string;
  total: number;
  nao_lidas: number;
};

/** O mínimo de uma proposta do Criakut que a caixa precisa. */
export type PropostaNaCaixa = {
  id: string;
  outro_nome: string;
  outro_foto: string | null;
  titulo: string;
  status: string;
  minha_vez: boolean;
  atualizado_em: string;
  ultima_msg: string | null;
  nao_lidas?: number;
};

/** Peça aberta na fila, pra começar conversa onde ainda não tem nenhuma. */
export type PecaSemConversa = {
  post_id: string;
  titulo: string | null;
  agencia_id: string;
  agencia_nome: string;
  cliente_nome: string;
  cliente_cor: string | null;
};

export type OrigemDoFio = "demanda" | "criakut";

/** Uma linha da caixa, já pronta pra desenhar. */
export type FioDaCaixa = {
  /** Único na lista inteira: "demanda:<post>" ou "criakut:<proposta>". */
  chave: string;
  origem: OrigemDoFio;
  id: string;
  titulo: string;
  /** Com quem é a conversa: a agência ou a pessoa do Criakut. */
  quem: string;
  /** Linha de apoio: o cliente da peça, ou a situação da proposta. */
  apoio: string | null;
  previa: string;
  /** A última fala é minha (só a demanda sabe dizer). */
  minha: boolean;
  em: string;
  naoLidas: number;
  /** Proposta do Criakut esperando a minha resposta. */
  suaVez: boolean;
  cor: string | null;
  foto: string | null;
  agenciaId: string | null;
  etapa: string | null;
};

export type FiltroDaCaixa = "todas" | "nao_lidas" | "agencias" | "criakut";

export const chaveDoFio = (origem: OrigemDoFio, id: string) => `${origem}:${id}`;

/** A prévia da última fala em uma linha: imagem vira "[imagem]", link vira "[link]". */
export function previaDaFala(texto: string | null | undefined): string {
  const semUrl = (texto ?? "")
    .replace(/https?:\/\/\S+\.(png|jpe?g|gif|webp|avif|svg)(\?\S*)?/gi, "[imagem]")
    .replace(/https?:\/\/\S+/g, "[link]");
  return semUrl.replace(/\s+/g, " ").trim() || "[anexo]";
}

/** "agora", "12 min", "14:32", "ontem", "23/09": a hora do jeito de app de mensagem. */
export function quandoFoi(iso: string, agora: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const min = Math.round((agora.getTime() - d.getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `${min} min`;
  if (d.toDateString() === agora.toDateString()) {
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  const ontem = new Date(agora);
  ontem.setDate(agora.getDate() - 1);
  if (d.toDateString() === ontem.toDateString()) return "ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

const STATUS_CRIAKUT: Record<string, string> = {
  aberta: "negociando", fechada: "fechado", concluida: "concluído", recusada: "recusada", cancelada: "retirada",
};

export function fioDaDemanda(c: ConversaDaDemanda): FioDaCaixa {
  return {
    chave: chaveDoFio("demanda", c.post_id),
    origem: "demanda",
    id: c.post_id,
    titulo: c.titulo?.trim() || "Sem título",
    quem: c.agencia_nome || "Agência",
    apoio: c.cliente_nome || null,
    previa: previaDaFala(c.ultima_texto),
    minha: c.ultima_papel === "parceiro",
    em: c.ultima_em,
    naoLidas: Math.max(0, c.nao_lidas ?? 0),
    suaVez: false,
    cor: c.cliente_cor,
    foto: c.cliente_logo,
    agenciaId: c.agencia_id,
    etapa: c.producao_status || null,
  };
}

export function fioDoCriakut(p: PropostaNaCaixa): FioDaCaixa {
  return {
    chave: chaveDoFio("criakut", p.id),
    origem: "criakut",
    id: p.id,
    titulo: p.titulo?.trim() || "Proposta",
    quem: p.outro_nome || "Criakut",
    apoio: STATUS_CRIAKUT[p.status] ?? null,
    previa: p.ultima_msg ? previaDaFala(p.ultima_msg) : "Proposta sem mensagem ainda",
    minha: false,
    em: p.atualizado_em,
    naoLidas: Math.max(0, p.nao_lidas ?? 0),
    suaVez: !!p.minha_vez,
    cor: null,
    foto: p.outro_foto,
    agenciaId: null,
    etapa: null,
  };
}

/** Junta as duas origens numa lista só, a conversa mais recente em cima. */
export function juntarCaixa(demandas: ConversaDaDemanda[], propostas: PropostaNaCaixa[]): FioDaCaixa[] {
  return [...demandas.map(fioDaDemanda), ...propostas.map(fioDoCriakut)]
    .sort((a, b) => (a.em < b.em ? 1 : a.em > b.em ? -1 : a.chave.localeCompare(b.chave)));
}

/** Pede atenção: tem fala não lida ou é proposta esperando a minha resposta. */
export const pedeAtencao = (f: FioDaCaixa) => f.naoLidas > 0 || f.suaVez;

export function filtrarCaixa(
  fios: FioDaCaixa[],
  v: { filtro: FiltroDaCaixa; busca?: string; agenciaId?: string | null },
): FioDaCaixa[] {
  const q = (v.busca ?? "").trim().toLowerCase();
  return fios.filter((f) => {
    if (v.filtro === "nao_lidas" && !pedeAtencao(f)) return false;
    if (v.filtro === "agencias" && f.origem !== "demanda") return false;
    if (v.filtro === "criakut" && f.origem !== "criakut") return false;
    if (v.agenciaId && f.agenciaId !== v.agenciaId) return false;
    if (!q) return true;
    return [f.titulo, f.quem, f.apoio ?? "", f.previa].some((t) => t.toLowerCase().includes(q));
  });
}

/** O número do selo no menu: falas não lidas, mais uma por proposta parada na minha vez. */
export function totalPraLer(fios: FioDaCaixa[]): number {
  return fios.reduce((s, f) => s + (f.naoLidas > 0 ? f.naoLidas : f.suaVez ? 1 : 0), 0);
}

/** As agências que aparecem na caixa, pra virar filtro (só vale com duas ou mais). */
export function agenciasDaCaixa(fios: FioDaCaixa[]): { id: string; nome: string }[] {
  const vistas = new Map<string, string>();
  for (const f of fios) if (f.origem === "demanda" && f.agenciaId && !vistas.has(f.agenciaId)) vistas.set(f.agenciaId, f.quem);
  return [...vistas].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Peças abertas que ainda não têm conversa: é daqui que nasce uma nova. */
export function pecasSemConversa<T extends { post_id: string }>(fila: T[], conversas: { post_id: string }[]): T[] {
  const comFio = new Set(conversas.map((c) => c.post_id));
  return fila.filter((p) => !comFio.has(p.post_id));
}

/** A minha fala foi vista? Vale quando o outro lado abriu a conversa depois dela. */
export function foiVista(falaEm: string, vistoAte: string | null | undefined): boolean {
  if (!vistoAte) return false;
  const a = new Date(falaEm).getTime();
  const b = new Date(vistoAte).getTime();
  return Number.isFinite(a) && Number.isFinite(b) && b >= a;
}
