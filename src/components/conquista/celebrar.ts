import { hojeBR } from "@/lib/date-br";
import {
  MOMENTOS, registrarConquista, textoDaConquista, tocarConquista,
  type DadosConquista, type Momento, type TomConquista,
} from "@/lib/conquista";

/* CELEBRAR (Walter, 29/12/2026). Uma função solta, fora do React: quem
   conquistou chama `celebrar("momento")` e pronto. Não é contexto de propósito:
   contexto novo na raiz faria a árvore inteira renderizar de novo a cada festa,
   e o pedido foi app rápido e fluido. Só o <Conquistas /> (montado uma vez no
   App) escuta e desenha. Sem ninguém celebrando, custo zero. */

export type ConquistaNaTela = { id: number; momento: Momento; titulo: string; linha: string; tom: TomConquista; peso: number };

let pessoa: string | null = null;
let ouvinte: ((c: ConquistaNaTela) => void) | null = null;
let serie = 0;

/** O <Conquistas /> avisa quem está logado; a memória é por pessoa. */
export function definirPessoaDaConquista(id: string | null): void { pessoa = id; }

export function ouvirConquistas(fn: (c: ConquistaNaTela) => void): () => void {
  ouvinte = fn;
  return () => { if (ouvinte === fn) ouvinte = null; };
}

/**
 * Comemora um momento, se ele ainda não saiu neste período. Devolve true quando
 * saiu. `conta` separa a memória por conta (a social mídia dentro de um cliente).
 */
export function celebrar(momento: Momento, opcoes: DadosConquista & { conta?: string | null } = {}): boolean {
  if (!ouvinte) return false;
  if (!registrarConquista({ momento, pessoa, hoje: hojeBR(), conta: opcoes.conta })) return false;
  const r = MOMENTOS[momento];
  ouvinte({ id: ++serie, momento, ...textoDaConquista(momento, opcoes), tom: r.tom, peso: r.peso });
  tocarConquista();
  return true;
}

/**
 * Publicou um post. O primeiro da vida ganha a frase dele e já conta como a
 * festa de publicação da semana (as duas não saem em sequência).
 */
export function celebrarPublicacao(ehOPrimeiro: boolean, conta?: string | null): void {
  if (ehOPrimeiro && celebrar("primeiro_post", { conta })) {
    registrarConquista({ momento: "post_publicado", pessoa, hoje: hojeBR() });
    return;
  }
  celebrar("post_publicado");
}

/**
 * A semana bateu a meta. Com duas ou mais semanas seguidas a frase é a da
 * sequência; na primeira, a da meta. As duas dividem a memória (ver lib).
 */
export function celebrarSemanaBatida(semanasSeguidas: number, conta?: string | null): void {
  if (semanasSeguidas >= 2) celebrar("sequencia_cresceu", { n: semanasSeguidas, conta });
  else celebrar("meta_semana", { conta });
}
