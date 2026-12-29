/* ═══════════════════════════════════════════════════════════════════════════
   RELATÓRIO QUE FALA PORTUGUÊS (Walter, 29/12/2026: "faça a página de
   relatórios e histórico ser mais útil também").

   Quem lê é criador de conteúdo, não analista. Então o relatório precisa dizer
   o que aconteceu, por que importa e o que fazer agora. Aqui ficam só contas
   puras (sem React, sem banco), pra tela e pros testes.

   Tudo de período trabalha com DIA DE CALENDÁRIO no fuso do Brasil
   (AAAA-MM-DD). Antes a tela cortava o período na hora exata de agora e no
   fuso do aparelho: um post das 22h de ontem caía no dia errado e "Este ano"
   eram 365 dias corridos, não o ano.
   ═══════════════════════════════════════════════════════════════════════════ */

import { toISODateBR } from "@/lib/date-br";
import { diferencaDias, segundaDaSemana, somarDiasISO } from "@/lib/sequencia";

/* ── Período ────────────────────────────────────────────────────────────── */

export type PeriodoRel = "7" | "30" | "90" | "ano";

export const PERIODOS_REL: { key: PeriodoRel; label: string; agora: string; antes: string }[] = [
  { key: "7", label: "7 dias", agora: "nos últimos 7 dias", antes: "nos 7 dias anteriores" },
  { key: "30", label: "30 dias", agora: "nos últimos 30 dias", antes: "nos 30 dias anteriores" },
  { key: "90", label: "90 dias", agora: "nos últimos 90 dias", antes: "nos 90 dias anteriores" },
  { key: "ano", label: "Este ano", agora: "neste ano", antes: "no mesmo trecho do ano passado" },
];

/** Dias de calendário (inclusive nas duas pontas) do período e do anterior. */
export type Janela = { ini: string; fim: string; iniAntes: string; fimAntes: string; dias: number };

export function janelaDoPeriodo(p: PeriodoRel, hoje: string): Janela {
  if (p === "ano") {
    const ano = Number(hoje.slice(0, 4));
    const ini = `${ano}-01-01`;
    // 29/02 não existe no ano anterior: compara até 28/02.
    const resto = hoje.slice(4) === "-02-29" ? "-02-28" : hoje.slice(4);
    return { ini, fim: hoje, iniAntes: `${ano - 1}-01-01`, fimAntes: `${ano - 1}${resto}`, dias: diferencaDias(ini, hoje) + 1 };
  }
  const n = Number(p);
  const ini = somarDiasISO(hoje, -(n - 1));
  const fimAntes = somarDiasISO(ini, -1);
  return { ini, fim: hoje, iniAntes: somarDiasISO(fimAntes, -(n - 1)), fimAntes, dias: n };
}

/** Dia (AAAA-MM-DD) de um instante no fuso do Brasil; null se não der pra ler. */
export function diaBR(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : toISODateBR(new Date(t));
}

export function noIntervalo(iso: string | null | undefined, ini: string, fim: string): boolean {
  const d = diaBR(iso);
  return d != null && d >= ini && d <= fim;
}

/** "30/11 a 29/12" */
export function intervaloCurto(ini: string, fim: string): string {
  const c = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return `${c(ini)} a ${c(fim)}`;
}

/* ── Comparação com o período anterior ─────────────────────────────────── */

export type Sentido = "subiu" | "caiu" | "igual" | "sem-base";
export type Comparacao = { dif: number; pct: number | null; sentido: Sentido };

/**
 * Compara dois números sem inventar. Sem número de um dos lados: "sem-base".
 * Quando antes era zero não existe porcentagem (a tela antiga mostrava +100%
 * de mentira): fica só o sentido.
 */
export function comparar(agora: number | null | undefined, antes: number | null | undefined): Comparacao {
  if (agora == null || antes == null) return { dif: 0, pct: null, sentido: "sem-base" };
  const dif = agora - antes;
  if (antes === 0) return { dif, pct: null, sentido: dif > 0 ? "subiu" : "igual" };
  const pct = Math.round((dif / antes) * 100);
  return { dif, pct, sentido: pct === 0 ? "igual" : dif > 0 ? "subiu" : "caiu" };
}

const s = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Contagem: "3 a mais", "2 a menos", "igual". */
export function fraseContagem(c: Comparacao): string | null {
  if (c.sentido === "sem-base") return null;
  if (c.dif === 0) return "igual";
  return `${Math.abs(c.dif).toLocaleString("pt-BR")} ${c.dif > 0 ? "a mais" : "a menos"}`;
}

/** Medida: "subiu 18%", "caiu 7%", "igual", ou null quando não há base. */
export function fraseMedida(c: Comparacao): string | null {
  if (c.sentido === "sem-base") return null;
  if (c.sentido === "igual") return "igual";
  if (c.pct == null) return "subiu";
  return `${c.sentido} ${Math.abs(c.pct)}%`;
}

/**
 * A frase do topo: o que aconteceu no período, comparado com o anterior.
 * `rede` entra quando a contagem veio do Instagram (ninguém marcou post como
 * publicado no Cria, mas o Instagram mostra os posts).
 */
export function manchete(o: { posts: number; antes: number | null; periodo: PeriodoRel; noInstagram?: boolean }): string {
  const p = PERIODOS_REL.find((x) => x.key === o.periodo) ?? PERIODOS_REL[1];
  const onde = o.noInstagram ? " no Instagram" : "";
  if (o.posts === 0) {
    const base = `Você não publicou nada ${p.agora}.`;
    return o.antes && o.antes > 0 ? `${base} ${cap(p.antes)} foram ${s(o.antes, "post", "posts")}.` : base;
  }
  const base = `Você publicou ${s(o.posts, "post", "posts")}${onde} ${p.agora}`;
  if (o.antes == null) return `${base}.`;
  if (o.antes === 0) return `${base}. ${cap(p.antes)} não tinha saído nenhum.`;
  const dif = o.posts - o.antes;
  if (dif === 0) return `${base}, o mesmo que ${p.antes}.`;
  return `${base}, ${Math.abs(dif)} ${dif > 0 ? "a mais" : "a menos"} que ${p.antes}.`;
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/* ── Itens (um post com os números dele) ───────────────────────────────── */

export type ItemRel = {
  id: string;
  titulo: string;
  /** Código do formato (reels, carrossel, foto...). */
  formato: string;
  rede: string;
  quando: string | null;
  alcance: number | null;
  salvos: number | null;
  compart: number | null;
  capa: string | null;
  link: string | null;
  /** Post do Cria ligado a este item (pra abrir no Histórico). */
  postId: string | null;
  pilarId: string | null;
};

/** Média que ignora quem não tem o número (null não vira zero). */
export function mediaDe(v: (number | null | undefined)[]): number | null {
  const ok = v.filter((x): x is number => x != null && Number.isFinite(x));
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
}

export function somaDe(v: (number | null | undefined)[]): number | null {
  const ok = v.filter((x): x is number => x != null && Number.isFinite(x));
  return ok.length ? ok.reduce((a, b) => a + b, 0) : null;
}

export function topPorAlcance(itens: ItemRel[], quantos = 3): ItemRel[] {
  return itens
    .filter((i) => (i.alcance ?? 0) > 0)
    .sort((a, b) => (b.alcance ?? 0) - (a.alcance ?? 0) || (b.salvos ?? 0) - (a.salvos ?? 0))
    .slice(0, quantos);
}

const fmtMomento = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "numeric", hour12: false });
const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const FAIXAS = ["de madrugada", "de manhã", "à tarde", "à noite"];

/** Dia da semana e faixa do dia no fuso do Brasil. */
export function momentoBR(iso: string | null | undefined): { dia: number; faixa: number } | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const partes = fmtMomento.formatToParts(new Date(t));
  const dia = WD[partes.find((x) => x.type === "weekday")?.value ?? ""];
  const h = Number(partes.find((x) => x.type === "hour")?.value ?? NaN) % 24;
  if (dia == null || Number.isNaN(h)) return null;
  return { dia, faixa: h < 6 ? 0 : h < 12 ? 1 : h < 18 ? 2 : 3 };
}

/** "na terça", "no sábado". */
export const noDia = (nome: string) => `${nome === "sábado" || nome === "domingo" ? "no" : "na"} ${nome}`;

const x1 = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/**
 * O motivo em uma linha: formato, dia e horário, e quanto passou da média.
 * Só afirma "x a sua média" com pelo menos 3 posts com alcance pra comparar.
 */
export function motivoDoPost(item: ItemRel, itens: ItemRel[], nomeFormato: (f: string) => string): string {
  const m = momentoBR(item.quando);
  const oque = `${nomeFormato(item.formato)}${m ? ` de ${DIAS_SEMANA[m.dia]} ${FAIXAS[m.faixa]}` : ""}`;
  const comAlcance = itens.filter((i) => i.alcance != null);
  const med = mediaDe(comAlcance.map((i) => i.alcance));
  if (item.alcance != null && med && med > 0 && comAlcance.length >= 3) {
    const r = item.alcance / med;
    if (r >= 1.3) return `${oque}: ${x1(r)}x o seu alcance médio`;
  }
  if (item.alcance && item.salvos != null) {
    const taxas = itens.filter((i) => i.alcance && i.salvos != null).map((i) => i.salvos! / i.alcance!);
    const mt = mediaDe(taxas);
    if (taxas.length >= 3 && mt && mt > 0 && item.salvos / item.alcance >= mt * 1.5) return `${oque}: muito salvo pra quantos viram`;
  }
  if (item.compart != null && item.salvos != null && item.compart > item.salvos && item.compart >= 5) return `${oque}: mais compartilhado do que salvo`;
  return oque;
}

/* ── Quebras (formato, rede, pilar) ────────────────────────────────────── */

export type Fatia = { chave: string; nome: string; posts: number; alcanceMedio: number | null; comAlcance: number };

/** Quantos posts por grupo e o alcance médio de quem tem alcance. */
export function porChave<T>(
  lista: T[], chave: (x: T) => string | null | undefined, nome: (k: string) => string, alcance: (x: T) => number | null | undefined,
): Fatia[] {
  const m = new Map<string, { posts: number; soma: number; com: number }>();
  for (const x of lista) {
    const k = chave(x);
    if (!k) continue;
    const g = m.get(k) ?? { posts: 0, soma: 0, com: 0 };
    g.posts++;
    const a = alcance(x);
    if (a != null && Number.isFinite(a)) { g.soma += a; g.com++; }
    m.set(k, g);
  }
  return [...m.entries()]
    .map(([k, g]) => ({ chave: k, nome: nome(k), posts: g.posts, alcanceMedio: g.com ? Math.round(g.soma / g.com) : null, comAlcance: g.com }))
    .sort((a, b) => b.posts - a.posts || (b.alcanceMedio ?? 0) - (a.alcanceMedio ?? 0));
}

/* ── Melhor dia e horário ──────────────────────────────────────────────── */

export const MIN_POSTS_MOMENTO = 8;
export const MIN_POR_GRUPO = 3;

export type Momento = { nome: string; alcanceMedio: number; posts: number };
export type Momentos = { suficiente: boolean; comDado: number; faltam: number; dias: Momento[]; faixas: Momento[] };

/**
 * Só responde com base: pelo menos 8 posts com alcance e horário, e cada dia
 * (ou faixa) mostrado precisa ter 3 posts. Com menos que isso a tela avisa
 * quanto falta, em vez de coroar a terça por causa de um post só.
 */
export function melhoresMomentos(itens: ItemRel[]): Momentos {
  const dias = new Map<number, number[]>();
  const faixas = new Map<number, number[]>();
  let comDado = 0;
  for (const i of itens) {
    if (i.alcance == null || i.alcance <= 0) continue;
    const m = momentoBR(i.quando);
    if (!m) continue;
    comDado++;
    dias.set(m.dia, [...(dias.get(m.dia) ?? []), i.alcance]);
    faixas.set(m.faixa, [...(faixas.get(m.faixa) ?? []), i.alcance]);
  }
  const monta = (m: Map<number, number[]>, nomes: string[]) =>
    [...m.entries()]
      .filter(([, v]) => v.length >= MIN_POR_GRUPO)
      .map(([k, v]) => ({ nome: nomes[k], alcanceMedio: Math.round(v.reduce((a, b) => a + b, 0) / v.length), posts: v.length }))
      .sort((a, b) => b.alcanceMedio - a.alcanceMedio);
  const d = monta(dias, DIAS_SEMANA);
  const f = monta(faixas, FAIXAS);
  const suficiente = comDado >= MIN_POSTS_MOMENTO && (d.length >= 2 || f.length >= 2);
  return { suficiente, comDado, faltam: Math.max(0, MIN_POSTS_MOMENTO - comDado), dias: suficiente ? d : [], faixas: suficiente ? f : [] };
}

/* ── Constância (semanas batendo a meta) ───────────────────────────────── */

export type SemanaRel = { inicio: string; total: number; bateu: boolean; aberta: boolean };
export type Constancia = { semanas: SemanaRel[]; batidas: number; contam: number; pct: number | null };

/**
 * Semanas (de segunda a domingo) que tocam o período, COM as semanas vazias.
 * A tela antiga só contava semana que teve post, então quem publicou em 1 de
 * 4 semanas via "100% de consistência". A semana de hoje, ainda aberta, só
 * entra na conta se já bateu a meta (não pune a semana em andamento).
 */
export function semanasDoPeriodo(diasPublicados: string[], j: { ini: string; fim: string }, meta: number, hoje: string): Constancia {
  const m = Math.max(1, Math.floor(meta || 1));
  const porSemana = new Map<string, number>();
  for (const d of diasPublicados) {
    const k = segundaDaSemana(d);
    porSemana.set(k, (porSemana.get(k) ?? 0) + 1);
  }
  const estaSemana = segundaDaSemana(hoje);
  const semanas: SemanaRel[] = [];
  for (let k = segundaDaSemana(j.ini); k <= segundaDaSemana(j.fim); k = somarDiasISO(k, 7)) {
    const total = porSemana.get(k) ?? 0;
    semanas.push({ inicio: k, total, bateu: total >= m, aberta: k === estaSemana });
  }
  const contam = semanas.filter((x) => !x.aberta || x.bateu);
  const batidas = contam.filter((x) => x.bateu).length;
  return { semanas, batidas, contam: contam.length, pct: contam.length ? Math.round((batidas / contam.length) * 100) : null };
}

/* ── Seguidores no período ─────────────────────────────────────────────── */

/**
 * Seguidores de hoje e quanto mudou desde o começo do período. Só dá a
 * diferença quando existe uma leitura perto do primeiro dia (até 3 dias):
 * conta recém conectada não ganha um "+2.000" de mentira.
 */
export function seguidoresNoPeriodo(
  serie: { date: string; followers: number | null }[] | null | undefined, ini: string,
): { atual: number | null; delta: number | null } {
  const pts = (serie ?? []).filter((d) => d.followers != null && d.date).sort((a, b) => a.date.localeCompare(b.date));
  if (pts.length === 0) return { atual: null, delta: null };
  const atual = pts[pts.length - 1].followers as number;
  const primeiro = pts.find((d) => d.date.slice(0, 10) >= ini);
  if (!primeiro || primeiro === pts[pts.length - 1] || diferencaDias(ini, primeiro.date.slice(0, 10)) > 3) return { atual, delta: null };
  return { atual, delta: atual - (primeiro.followers as number) };
}

/* ── Próximos passos (regras, sem IA) ──────────────────────────────────── */

export type Passo = { id: string; titulo: string; porque: string; acao?: { rotulo: string; rota: string } };

export type DadosDosPassos = {
  posts: number;
  emCriacao: number;
  conectado: boolean;
  /** Dono da conta (só ele conecta o Instagram). */
  podeConectar: boolean;
  faltamSemana: number;
  meta: number;
  constancia: Constancia;
  formatos: Fatia[];
  top: ItemRel | null;
  alcanceMedio: number | null;
  /** Quantos posts do período têm alcance (base da média). */
  comAlcance: number;
  alcance: Comparacao;
  momentos: Momentos;
  semNumeros: number;
  /** Posts que só existem no Instagram (nenhum marcado como publicado no Cria no período). */
  soNoInstagram: number;
};

/** De 2 a 3 passos concretos, do mais urgente pro menos, tirados dos números. */
export function proximosPassos(d: DadosDosPassos): Passo[] {
  const out: Passo[] = [];
  const quadro = { rotulo: "Abrir o quadro", rota: "/app/criando" };

  if (d.posts === 0) {
    out.push(d.emCriacao > 0
      ? { id: "terminar", titulo: `Termine 1 dos ${d.emCriacao} posts em criação`, porque: "Nada saiu no período. Fechar um que já começou é o caminho mais curto pra voltar.", acao: quadro }
      : { id: "comecar", titulo: "Publique 1 post esta semana", porque: "Nada saiu no período. Um post só já quebra o jejum.", acao: quadro });
  } else if (d.faltamSemana > 0) {
    out.push({
      id: "meta-semana",
      titulo: d.faltamSemana === 1 ? "Falta 1 post pra bater a meta desta semana" : `Faltam ${d.faltamSemana} posts pra bater a meta desta semana`,
      porque: `Sua meta é ${d.meta} por semana. Semana batida mantém a sequência.`,
      acao: quadro,
    });
  }

  if (d.soNoInstagram > 0) {
    out.push({
      id: "ligar",
      titulo: "Ligue os posts do Instagram aos do Cria",
      porque: `O Instagram mostra ${d.soNoInstagram} ${d.soNoInstagram === 1 ? "post" : "posts"} no período, mas nenhum está marcado como publicado aqui. Ligados, entram no Histórico e na sua sequência.`,
      acao: { rotulo: "Abrir Insights", rota: "/app/insights" },
    });
  }

  if (!d.conectado && d.podeConectar) {
    out.push({ id: "conectar", titulo: "Conecte o Instagram", porque: "Sem ele o relatório só conta posts. Conectado, mostra o que funcionou e por quê.", acao: { rotulo: "Conectar", rota: "/app/configuracoes?aba=conexoes" } });
  }

  if (d.constancia.contam >= 3 && d.constancia.pct != null && d.constancia.pct < 50) {
    out.push({
      id: "constancia",
      titulo: "Escolha um dia fixo pra publicar",
      porque: `Você bateu a meta em ${d.constancia.batidas} de ${d.constancia.contam} semanas. Dia marcado no calendário vira hábito.`,
      acao: { rotulo: "Abrir o calendário", rota: "/app/metas" },
    });
  }

  const comBase = d.formatos.filter((f) => f.comAlcance >= MIN_POR_GRUPO && f.alcanceMedio != null).sort((a, b) => (b.alcanceMedio ?? 0) - (a.alcanceMedio ?? 0));
  if (comBase.length >= 2 && (comBase[1].alcanceMedio ?? 0) > 0 && (comBase[0].alcanceMedio ?? 0) >= (comBase[1].alcanceMedio ?? 0) * 1.2) {
    const r = (comBase[0].alcanceMedio ?? 0) / (comBase[1].alcanceMedio ?? 1);
    out.push({ id: "formato", titulo: `Faça mais ${comBase[0].nome}`, porque: `${comBase[0].nome} alcançou ${x1(r)}x mais gente que ${comBase[1].nome} no período.`, acao: quadro });
  } else if (d.posts >= 5 && d.formatos.length > 0 && d.formatos[0].posts / d.posts >= 0.8) {
    out.push({ id: "variar", titulo: "Teste outro formato", porque: `${d.formatos[0].posts} dos seus ${d.posts} posts foram ${d.formatos[0].nome}. Um formato diferente mostra se dá pra alcançar mais gente.`, acao: quadro });
  }

  // Com menos de 3 posts com alcance, "acima da média" não quer dizer nada.
  if (d.top && d.top.alcance != null && d.alcanceMedio && d.comAlcance >= 3 && d.top.alcance >= d.alcanceMedio * 1.5) {
    const t = d.top.titulo.length > 40 ? `${d.top.titulo.slice(0, 38).trimEnd()}...` : d.top.titulo;
    out.push({
      id: "reaproveitar", titulo: `Faça outro post como "${t}"`,
      porque: `Foi ${x1(d.top.alcance / d.alcanceMedio)}x a sua média. O mesmo tema com gancho novo tende a repetir.`,
      // Só leva pro Histórico quando o post existe lá (mídia só do Instagram não tem ficha).
      acao: d.top.postId ? { rotulo: "Abrir o post", rota: `/app/historico?post=${d.top.postId}` } : undefined,
    });
  }

  if (d.alcance.sentido === "caiu" && d.alcance.pct != null && d.alcance.pct <= -15) {
    out.push({ id: "queda", titulo: "Reveja o começo dos últimos posts", porque: `Seu alcance médio caiu ${Math.abs(d.alcance.pct)}%. Os 3 primeiros segundos (ou a primeira arte) decidem quem fica.` });
  }

  if (d.momentos.suficiente && d.momentos.dias.length >= 2) {
    out.push({ id: "dia", titulo: `Publique ${noDia(d.momentos.dias[0].nome)}`, porque: `É o dia em que seus posts mais alcançam gente (${d.momentos.dias[0].posts} posts no período).`, acao: { rotulo: "Abrir o calendário", rota: "/app/metas" } });
  }

  if (d.conectado && d.semNumeros >= 2) {
    out.push({ id: "vincular", titulo: `Ligue ${d.semNumeros} posts ao Instagram`, porque: "Eles estão sem números. Ligados, entram na conta do que funcionou.", acao: { rotulo: "Abrir Insights", rota: "/app/insights" } });
  }

  return out.slice(0, 3);
}
