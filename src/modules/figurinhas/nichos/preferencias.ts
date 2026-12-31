/* PREFERÊNCIAS DAS FIGURINHAS POR NICHO (Walter, 31/12/2026: "a pessoa quando
   entrar pode organizar a ordem e/ou favoritar ali os que ela quer deixar
   primeiro, em segmento, além das figurinhas").
   Só conta pura aqui (sem tela, sem armazenamento), pra ficar coberta por teste:
   ordem dos segmentos, favoritas na frente, recentes, busca e o segmento que
   combina com o nicho do perfil. */
import type { Ficha, Segmento } from "./catalogo";

export interface PrefsNicho {
  /** figurinhas favoritas, a mais nova primeiro */
  favoritas: string[];
  /** usadas por último, a mais nova primeiro */
  recentes: string[];
  /** segmentos fixados: ficam sempre na frente */
  fixos: string[];
  /** ordem escolhida pela pessoa; vazia = automática (nicho do perfil, Geral, resto) */
  ordem: string[];
  /** segmentos que a pessoa escondeu porque não usa (Walter, 31/12/2026) */
  ocultos: string[];
  /** pintar tudo com a cor da marca da pessoa */
  minhaCor: boolean;
}
/* Walter, 31/12/2026: a preferência `borda` (borda branca opcional nas pintadas) existiu por algumas horas e saiu
   ("acho que pode tirar todas que tem a borda branca"). Quem tem o campo guardado não quebra: limparPrefs só copia
   os campos que conhece, então o antigo é ignorado e some na próxima gravação. */

export const PREFS_VAZIAS: PrefsNicho = { favoritas: [], recentes: [], fixos: [], ordem: [], ocultos: [], minhaCor: false };
export const LIMITE_RECENTES = 24;
export const LIMITE_FAVORITAS = 120;

const textos = (v: unknown, validos: Set<string>, limite: number): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && validos.has(x)))].slice(0, limite) : [];

/** Lê o que veio do armazenamento sem confiar nele: tira id que não existe mais e repetido. */
export function limparPrefs(bruto: unknown, idsFigurinhas: Iterable<string>, idsSegmentos: Iterable<string>): PrefsNicho {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const figs = new Set(idsFigurinhas), segs = new Set(idsSegmentos);
  return {
    favoritas: textos(o.favoritas, figs, LIMITE_FAVORITAS),
    recentes: textos(o.recentes, figs, LIMITE_RECENTES),
    fixos: textos(o.fixos, segs, 50),
    ordem: textos(o.ordem, segs, 50),
    ocultos: textos(o.ocultos, segs, 50),
    minhaCor: o.minhaCor === true,
  };
}

/** Sem acento, minúsculo e sem espaço sobrando: "Odontológico " vira "odontologico". */
export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** Segmento que combina com o nicho escrito no perfil (texto livre, pode ter vários por vírgula). */
export function segmentoDoNicho(nicho: string | null | undefined, segmentos: Segmento[]): string | null {
  const partes = normalizar(nicho ?? "").split(/[,;/|]+/).map((p) => p.trim()).filter(Boolean);
  for (const parte of partes) {
    // o termo mais comprido ganha: "decoracao de festa" antes de "decoracao", "nutri" antes de "saude"
    let melhor: { id: string; tam: number } | null = null;
    for (const s of segmentos) for (const t of s.termos) {
      // termo curto ("bar", "obra", "cafe") só vale como palavra inteira, senão "barbearia" caía em Gastronomia
      const bate = t.length <= 4 ? parte.split(/\s+/).includes(t) : parte.includes(t);
      if (bate && (!melhor || t.length > melhor.tam)) melhor = { id: s.id, tam: t.length };
    }
    if (melhor) return melhor.id;
  }
  return null;
}

/** Ordem sem fixados: a da pessoa (com os novos no fim) ou a automática. */
function ordemBase(segmentos: Segmento[], prefs: PrefsNicho, doPerfil: string | null): Segmento[] {
  const porId = new Map(segmentos.map((s) => [s.id, s]));
  if (prefs.ordem.length) {
    const escolhidos = prefs.ordem.map((id) => porId.get(id)).filter((s): s is Segmento => !!s);
    return [...escolhidos, ...segmentos.filter((s) => !prefs.ordem.includes(s.id))];
  }
  const frente = [doPerfil, "geral"].filter((id, i, l): id is string => !!id && l.indexOf(id) === i).map((id) => porId.get(id)).filter((s): s is Segmento => !!s);
  return [...frente, ...segmentos.filter((s) => !frente.includes(s))];
}

/** Ordem da tela: fixados na frente; depois a ordem da pessoa ou a automática. */
export function ordenarSegmentos(segmentos: Segmento[], prefs: PrefsNicho, doPerfil: string | null): Segmento[] {
  const base = ordemBase(segmentos, prefs, doPerfil);
  return [...base.filter((s) => prefs.fixos.includes(s.id)), ...base.filter((s) => !prefs.fixos.includes(s.id))];
}

/** Os que aparecem na tela: a ordem da pessoa, sem os escondidos. Se ela esconder todos, voltam todos
    (tela vazia sem saída é pior que ignorar a preferência). */
export function segmentosVisiveis(segmentos: Segmento[], prefs: PrefsNicho, doPerfil: string | null): Segmento[] {
  const todos = ordenarSegmentos(segmentos, prefs, doPerfil), vis = todos.filter((s) => !prefs.ocultos.includes(s.id));
  return vis.length ? vis : todos;
}

/** Move um segmento na lista mostrada e devolve a nova ordem (ids). `nFixos` é quantos fixados há na
    frente: fixado não desce pro meio dos soltos nem solto sobe pro meio dos fixados (a tela mostra
    os fixados sempre primeiro, então a ordem guardada tem que bater com o que a pessoa vê). */
export function moverSegmento(mostrados: string[], de: number, para: number, nFixos = 0): string[] {
  if (de < 0 || de >= mostrados.length) return mostrados;
  const alvo = Math.max(0, Math.min(mostrados.length - 1, de < nFixos ? Math.min(para, nFixos - 1) : Math.max(para, nFixos)));
  if (alvo === de) return mostrados;
  const l = [...mostrados];
  const [item] = l.splice(de, 1);
  l.splice(alvo, 0, item!);
  return l;
}

/** Filtro da gaveta: segmento, subgrupo e tipo de peça (vazio = todos). */
export interface FiltroNicho { seg: string; grupo: string | null; fams: string[] }
export function filtrar(fichas: Ficha[], f: FiltroNicho): Ficha[] {
  // Walter, 31/12/2026: a peça que mora em outro nicho e aparece aqui também (mascote) entra no fim, sem subgrupo
  const donas = fichas.filter((x) => x.seg === f.seg);
  const visitas = fichas.filter((x) => x.seg !== f.seg && x.tambem?.includes(f.seg)).map(({ grupo: _g, ...x }): Ficha => x);
  return [...donas, ...visitas].filter((x) => (!f.grupo || x.grupo === f.grupo) && (!f.fams.length || f.fams.includes(x.fam)));
}
/** Quantos filtros estão ligados além do segmento (o número no botão Filtros). */
export const filtrosAtivos = (f: FiltroNicho) => (f.grupo ? 1 : 0) + f.fams.length;

/** Põe ou tira da lista (favoritas, fixos). O que entra vai pra frente. */
export function alternar(lista: string[], id: string, limite = LIMITE_FAVORITAS): string[] {
  return lista.includes(id) ? lista.filter((x) => x !== id) : [id, ...lista].slice(0, limite);
}

export function comRecente(lista: string[], id: string): string[] {
  return [id, ...lista.filter((x) => x !== id)].slice(0, LIMITE_RECENTES);
}

/** Favoritas primeiro (na ordem em que foram favoritadas), o resto na ordem do catálogo. */
export function favoritasPrimeiro<T extends { id: string }>(itens: T[], favoritas: string[]): T[] {
  const pos = new Map(favoritas.map((id, i) => [id, i]));
  const fav = itens.filter((f) => pos.has(f.id)).sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
  return [...fav, ...itens.filter((f) => !pos.has(f.id))];
}

/* Walter, 31/12/2026: "falta mais nichos, cade o de academia, o de direito, nutrição, psicologa".
   A busca agora acha o NICHO também: "academia" traz Academia e fitness, "advogado" traz Direito,
   "nutri", "psico", "dentista", "pet", "imobiliária", "loja", "festa", "professor", "contador".
   Vale o nome do nicho e os termos dele. Termo curto ("bar", "pet", "obra") só casa se a palavra
   digitada couber nele, senão "barbearia" caía em Gastronomia. */
function bateNicho(s: Segmento, nome: string, p: string): boolean {
  if (nome.includes(p)) return true;
  if (p.length < 3) return false;
  return s.termos.some((t) => t.startsWith(p) || (t.length > 4 && p.startsWith(t)));
}
const nomeDoNicho = (s: Segmento) => normalizar(`${s.nome} ${s.curto}`);

/** Os nichos que combinam com o que foi digitado (todas as palavras precisam bater no mesmo nicho). */
export function nichosDaBusca(segmentos: Segmento[], termo: string): Segmento[] {
  const pedacos = normalizar(termo).split(/\s+/).filter(Boolean);
  if (!pedacos.length) return [];
  return segmentos.filter((s) => { const nome = nomeDoNicho(s); return pedacos.every((p) => bateNicho(s, nome, p)); });
}

/** Busca por palavra no nome, nas palavras-chave e no nicho (nome e termos). Todas as palavras digitadas precisam bater. */
export function buscar(fichas: Ficha[], segmentos: Segmento[], termo: string, limite = 60): Ficha[] {
  const pedacos = normalizar(termo).split(/\s+/).filter(Boolean);
  if (!pedacos.length) return [];
  // pra cada palavra digitada, os nichos em que ela bate
  const nichos = pedacos.map((p) => new Set(segmentos.filter((s) => bateNicho(s, nomeDoNicho(s), p)).map((s) => s.id)));
  const achados: { f: Ficha; nota: number }[] = [];
  for (const f of fichas) {
    const nome = normalizar(f.nome), resto = normalizar(f.palavras);
    let nota = 0, bateu = true;
    for (let i = 0; i < pedacos.length; i++) {
      const p = pedacos[i]!;
      if (nome.startsWith(p)) nota += 4;
      else if (nome.includes(p)) nota += 3;
      else if (resto.includes(p) || nichos[i]!.has(f.seg)) nota += 1;
      else { bateu = false; break; }
    }
    if (bateu) achados.push({ f, nota });
  }
  // nota maior primeiro; no empate, a ordem do catálogo (sort do JS é estável)
  return achados.sort((a, b) => b.nota - a.nota).slice(0, limite).map((x) => x.f);
}
