import { CircleDashed, Clapperboard, GalleryHorizontalEnd, Image as ImageIcon, type LucideIcon } from "lucide-react";

/* TIPO DO CRONOGRAMA: cor e ícone num lugar só (Gabriela, 02/12/2026). O board
   pintava Reels de vermelho e a página do cliente de laranja, e nenhum dos dois
   batia com o Cria Post. Aqui o tipo vira o formato do app, e a cor sai de
   format-colors. */
const TIPO_PARA_FORMATO: Record<string, string> = {
  reels: "reels", carrossel: "carrossel", feed: "foto", stories: "story", story: "story",
};

/** "Carrossel/Stories" vale pela primeira parte. Tipo vazio ou desconhecido vira reels. */
export const tipoParaFormato = (tipo: string | null | undefined): string =>
  TIPO_PARA_FORMATO[(tipo ?? "").split("/")[0].trim().toLowerCase()] ?? "reels";

/** Pra pintar: sem tipo fica neutro, em vez de parecer um Reels. */
export const formatoPraCor = (tipo: string | null | undefined): string | null =>
  TIPO_PARA_FORMATO[(tipo ?? "").split("/")[0].trim().toLowerCase()] ?? null;

/** Nome do tipo na tela. No banco continua "Feed" (posts antigos e conversão
 *  usam esse valor), mas o nome certo é Estático (Walter, 02/12/2026). */
export const rotuloDoTipo = (tipo: string): string => tipo.replace(/\bfeed\b/i, "Estático");

const ICONES: Record<string, LucideIcon> = {
  reels: Clapperboard, carrossel: GalleryHorizontalEnd, foto: ImageIcon, story: CircleDashed,
};
export const iconeDoTipo = (tipo: string | null | undefined): LucideIcon => ICONES[formatoPraCor(tipo) ?? ""] ?? ImageIcon;

export const MESES_TITULO = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Dias do mês "AAAA-MM" em semanas de domingo a sábado; null é casa vazia.
 *  Datas sempre em texto: passar por Date em UTC volta um dia no nosso fuso. */
export function semanasDoMes(ym: string): (string | null)[][] {
  const [a, m] = ym.split("-").map(Number);
  const casas: (string | null)[] = Array(new Date(a, m - 1, 1).getDay()).fill(null);
  const total = new Date(a, m, 0).getDate();
  for (let d = 1; d <= total; d++) casas.push(`${ym}-${String(d).padStart(2, "0")}`);
  while (casas.length % 7) casas.push(null);
  return Array.from({ length: casas.length / 7 }, (_, i) => casas.slice(i * 7, i * 7 + 7));
}
export function somarMes(ym: string, n: number): string {
  const [a, m] = ym.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
export function mesEscrito(ym: string): string {
  const [a, m] = ym.split("-").map(Number);
  return `${MESES_TITULO[m - 1]} de ${a}`;
}
export function diaDaSemana(data: string): string {
  const [a, m, d] = data.split("-").map(Number);
  return DIAS_CURTOS[new Date(a, m - 1, d).getDay()];
}
