import { toISODateBR } from "@/lib/date-br";
import { saiu, somarDias, travasDoPost } from "@/lib/oQueTrava";
import { diferencaDias, segundaDaSemana, type SemanaSeq } from "@/lib/sequencia";
import { normalizarFormato } from "@/lib/constants";

/* ═══════════════════════════════════════════════════════════════════════════
   CONTAS DO CALENDÁRIO E METAS (Walter, 29/12/2026: "ajuste a página de
   calendários e metas pra ser mais útil").

   A tela responde três perguntas: o que sai em cada dia, o que falta pra bater
   a meta da semana e qual é o próximo passo. Tudo aqui é conta em cima do que
   já está gravado (posts, profiles.weekly_goal), sem banco novo.

   Tudo trabalha com dia de calendário (AAAA-MM-DD) no fuso de São Paulo e
   aritmética em UTC, pra não depender do fuso do aparelho. A semana vai de
   segunda a domingo, igual à sequência do Início (lib/sequencia).
   ═══════════════════════════════════════════════════════════════════════════ */

export type PostCal = {
  id: string;
  title?: string | null;
  status: string | null;
  scheduled_date: string | null;
  scheduled_time?: string | null;
  published_at?: string | null;
  approval_status?: string | null;
  publish_status?: string | null;
  cover_url?: string | null;
  format?: string | null;
  platform?: string | null;
};

/** Publicado de verdade, com a hora em que saiu (mesma regra da sequência). */
const publicadoEm = (p: PostCal): string | null => {
  if (p.status !== "publicado" || !p.published_at) return null;
  const t = Date.parse(p.published_at);
  return Number.isNaN(t) ? null : toISODateBR(new Date(t));
};

/**
 * Dia em que o post aparece no calendário. Publicado fica no dia em que saiu
 * (no fuso de Brasília: domingo às 23h é domingo, mesmo já sendo segunda em
 * UTC), pra bolinha do dia bater com a conta da meta. O resto fica na data
 * marcada. Sem data e sem publicação, não entra no calendário.
 */
export function diaDoPost(p: PostCal): string | null {
  return publicadoEm(p) ?? (p.scheduled_date ? p.scheduled_date.slice(0, 10) : null);
}

export type Marca = "publicado" | "atrasado" | "aprovacao" | "semmidia" | "agendado" | "producao";

/** Uma marca por post, a mais urgente primeiro. */
export function marcaDoPost(p: PostCal, temMidia: boolean, hoje: string): Marca {
  if (saiu(p)) return "publicado";
  const t = travasDoPost(p, temMidia, hoje);
  if (t.includes("atrasado")) return "atrasado";
  if (t.includes("aprovacao")) return "aprovacao";
  if (t.includes("semmidia")) return "semmidia";
  return p.status === "agendado" ? "agendado" : "producao";
}

/** Casas da grade do mês começando na segunda. `anoMes` é AAAA-MM. */
export function casasDoMes(anoMes: string): (string | null)[] {
  const [a, m] = anoMes.split("-").map(Number);
  const vazias = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const casas: (string | null)[] = Array(vazias).fill(null);
  for (let d = 1; d <= total; d++) casas.push(`${anoMes}-${String(d).padStart(2, "0")}`);
  return casas;
}

/** Soma meses a um AAAA-MM. */
export function somarMeses(anoMes: string, n: number): string {
  const [a, m] = anoMes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Os sete dias (segunda a domingo) da semana daquele dia. */
export function diasDaSemana(dia: string): string[] {
  const seg = segundaDaSemana(dia);
  return Array.from({ length: 7 }, (_, i) => somarDias(seg, i));
}

export type DiaDaSemana = {
  dia: string;
  publicados: number;
  /** Com data marcada e ainda não saiu. */
  marcados: number;
  passou: boolean;
  hoje: boolean;
  /** Dia livre daqui até domingo, quando ainda falta post sem dia. */
  buraco: boolean;
};

export type ResumoSemana = {
  meta: number;
  publicados: number;
  /** Marcados de hoje até domingo que ainda não saíram. */
  marcados: number;
  /** Quanto falta publicar pra bater a meta. */
  faltam: number;
  /** Do que falta, quantos ainda nem têm dia marcado. */
  semDia: number;
  /** Com data nos últimos 14 dias e que não saíram, o mais recente primeiro. */
  atrasados: PostCal[];
  /** Próximo marcado de hoje em diante, ainda nesta semana. */
  proximo: PostCal | null;
  dias: DiaDaSemana[];
};

export const JANELA_ATRASO = 14;

export function resumoDaSemana(posts: PostCal[], meta: number, hoje: string): ResumoSemana {
  const m = Math.max(1, Math.floor(meta || 1));
  const dias = diasDaSemana(hoje);
  const domingo = dias[6];
  const pub = new Map<string, number>();
  const marc = new Map<string, number>();
  const atrasados: PostCal[] = [];
  let proximo: PostCal | null = null;
  /* Atraso que ainda dá pra resolver: até 14 dias. Conta antiga costuma ter
     dezenas de posts velhos com data vencida, e "Remarcar 34 posts atrasados"
     tomava o lugar do próximo passo de verdade. Os velhos continuam marcados
     em vermelho no calendário e no mural do Criando. */
  const corteAtraso = somarDias(hoje, -JANELA_ATRASO);
  for (const p of posts) {
    const saiuEm = publicadoEm(p);
    if (saiuEm) {
      if (saiuEm >= dias[0] && saiuEm <= domingo) pub.set(saiuEm, (pub.get(saiuEm) ?? 0) + 1);
      continue;
    }
    if (saiu(p) || !p.scheduled_date) continue;
    const d = p.scheduled_date.slice(0, 10);
    if (d < hoje) { if (d >= corteAtraso) atrasados.push(p); continue; }
    if (d > domingo) continue;
    marc.set(d, (marc.get(d) ?? 0) + 1);
    const chave = `${d} ${p.scheduled_time ?? "99"}`;
    if (!proximo || chave < `${proximo.scheduled_date!.slice(0, 10)} ${proximo.scheduled_time ?? "99"}`) proximo = p;
  }
  atrasados.sort((a, b) => (b.scheduled_date ?? "").localeCompare(a.scheduled_date ?? ""));
  const publicados = [...pub.values()].reduce((s, n) => s + n, 0);
  const marcados = [...marc.values()].reduce((s, n) => s + n, 0);
  const faltam = Math.max(0, m - publicados);
  const semDia = Math.max(0, faltam - marcados);
  return {
    meta: m, publicados, marcados, faltam, semDia, atrasados, proximo,
    dias: dias.map((dia) => {
      const publicadosDia = pub.get(dia) ?? 0;
      const marcadosDia = marc.get(dia) ?? 0;
      return {
        dia, publicados: publicadosDia, marcados: marcadosDia,
        passou: dia < hoje, hoje: dia === hoje,
        buraco: semDia > 0 && dia >= hoje && publicadosDia + marcadosDia === 0,
      };
    }),
  };
}

/** Frase curta do estado da semana, pra ler em 5 segundos. */
export function fraseDaSemana(r: ResumoSemana): string {
  const p = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  if (r.faltam === 0) return "Meta da semana batida. O que sair agora é bônus.";
  const base = `Falta${r.faltam > 1 ? "m" : ""} ${p(r.faltam, "post", "posts")} até domingo.`;
  if (r.semDia === 0) return `${base} ${r.faltam === 1 ? "Já tem dia marcado" : "Todos já têm dia marcado"}.`;
  if (r.marcados === 0) return `${base} Nenhum tem dia marcado ainda.`;
  return `${base} ${p(r.semDia, "ainda sem dia", "ainda sem dia")}.`;
}

export type ProximaAcao =
  | { tipo: "atrasado"; rotulo: string; dia: string }
  | { tipo: "ideia"; rotulo: string }
  | { tipo: "abrir"; rotulo: string; postId: string }
  | { tipo: "adiantar"; rotulo: string; dia: string };

const DIAS_NOME = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export function nomeDoDia(dia: string, hoje: string): string {
  const d = diferencaDias(hoje, dia);
  if (d === 0) return "hoje";
  if (d === 1) return "amanhã";
  const [y, m, dd] = dia.split("-").map(Number);
  return DIAS_NOME[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()];
}

/** Um passo só, o mais urgente: atrasado, depois o que falta marcar, depois o próximo post. */
export function proximaAcao(r: ResumoSemana, hoje: string): ProximaAcao {
  if (r.atrasados.length > 0) {
    const n = r.atrasados.length;
    return { tipo: "atrasado", rotulo: n === 1 ? "Remarcar 1 post atrasado" : `Remarcar ${n} posts atrasados`, dia: r.atrasados[0].scheduled_date!.slice(0, 10) };
  }
  if (r.semDia > 0) return { tipo: "ideia", rotulo: "Transformar uma ideia em post" };
  if (r.faltam > 0 && r.proximo) return { tipo: "abrir", rotulo: `Abrir o post de ${nomeDoDia(r.proximo.scheduled_date!.slice(0, 10), hoje)}`, postId: r.proximo.id };
  return { tipo: "adiantar", rotulo: "Adiantar a próxima semana", dia: somarDias(segundaDaSemana(hoje), 7) };
}

/** Marcos da sequência de semanas (pedido do Walter, 29/12/2026). */
export const MARCOS_SEQUENCIA = [3, 7, 14, 30] as const;

export function proximoMarco(atual: number): { marco: number | null; faltam: number } {
  const marco = MARCOS_SEQUENCIA.find((m) => m > atual) ?? null;
  return { marco, faltam: marco ? marco - atual : 0 };
}

export type SugestaoMeta = { nova: number; motivo: "baixar" | "subir"; media: number };

/**
 * Sugestão de ajuste da meta semanal pelas 4 últimas semanas FECHADAS.
 * Baixar: nenhuma bateu, mas a pessoa publicou alguma coisa (quem não publicou
 * nada não precisa de meta menor, precisa do primeiro post). Subir: bateu as 4
 * com folga de pelo menos 1 post em todas. Sem 4 semanas fechadas, não sugere.
 */
export function sugestaoDeMeta(semanas: SemanaSeq[], meta: number): SugestaoMeta | null {
  const fechadas = semanas.filter((s) => !s.atual).slice(-4);
  if (fechadas.length < 4) return null;
  const totais = fechadas.map((s) => s.total);
  const soma = totais.reduce((a, b) => a + b, 0);
  const media = Math.round((soma / 4) * 10) / 10;
  if (totais.every((t) => t < meta) && soma > 0) {
    const nova = Math.max(1, Math.round(soma / 4));
    return nova < meta ? { nova, motivo: "baixar", media } : null;
  }
  const menor = Math.min(...totais);
  if (menor >= meta + 1 && meta < 7) return { nova: Math.min(7, menor), motivo: "subir", media };
  return null;
}

/** Próximo número redondo acima de n, pra sugerir meta de seguidores. */
export function proximoNumeroRedondo(n: number): number {
  const passo = n < 1000 ? 500 : n < 10000 ? 1000 : n < 100000 ? 5000 : n < 1000000 ? 50000 : 500000;
  return (Math.floor(n / passo) + 1) * passo;
}

/** O número só vale como sugestão se foi medido nos últimos 3 dias. */
export function dadoFresco(dataDoDado: string | null | undefined, hoje: string, dias = 3): boolean {
  if (!dataDoDado) return false;
  const d = diferencaDias(dataDoDado.slice(0, 10), hoje);
  return d >= 0 && d <= dias;
}

export type FiltroCal = { formato: string | null; rede: string | null };

export function passaNoFiltro(p: PostCal, f: FiltroCal): boolean {
  if (f.formato && normalizarFormato(p.format) !== f.formato) return false;
  if (f.rede && (p.platform ?? "").toLowerCase() !== f.rede) return false;
  return true;
}

/** Formatos e redes que existem nos posts com dia, na ordem de quem tem mais. */
export function opcoesDeFiltro(posts: PostCal[]): { formatos: string[]; redes: string[] } {
  const conta = (pega: (p: PostCal) => string) => {
    const m = new Map<string, number>();
    for (const p of posts) {
      if (!diaDoPost(p)) continue;
      const k = pega(p);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  };
  return { formatos: conta((p) => normalizarFormato(p.format)), redes: conta((p) => (p.platform ?? "").toLowerCase()) };
}
