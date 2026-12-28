/* Tipos do módulo de figurinhas editáveis (Walter, 26/12/2026). Sem import de
   app nenhum: este arquivo e os vizinhos da pasta nucleo/ são copiados como
   estão pro Vetor. */
import type { Desenho } from "./desenho";

export type Familia = "texto" | "marcacao" | "quadro";

export interface Campo {
  id: string;
  rotulo: string;
  padrao: string;
  max: number;
  /** força caixa alta (marcações) */
  alta?: boolean;
  /** pode ficar vazio */
  opcional?: boolean;
}

export interface Paleta {
  id: string;
  nome: string;
  /** cor do texto principal, quase sempre branca (vai em cima de foto) */
  tinta: string;
  /** cor de bolinha, coração, palavra manuscrita */
  destaque: string;
  /** fundo de etiqueta, pílula e cartão */
  fundo: string;
  /** texto em cima do fundo */
  textoFundo: string;
}

export type Ler = (campo: string) => string;

export interface Modelo {
  id: string;
  nome: string;
  familia: Familia;
  /** nichos onde mais aparece (filtro futuro e busca) */
  nichos: string[];
  campos: Campo[];
  /** coleção de temporada ou de aviso (Walter, 27/12/2026: mood verão, mood inverno, agenda) */
  colecao?: "verao" | "inverno" | "agenda" | "fitness" | "trabalho" | "viagem" | "ferias" | "vendas" | "retro";
  /** paleta sugerida ao abrir */
  paleta?: string;
  desenhar: (d: Desenho, ler: Ler, p: Paleta) => void;
}
