
/* ═══════════════════════════════════════════════════════════════════════════
   O QUE TRAVA (Início do criador, 06/11/2026, mockup aprovado)

   A mesma conta que o mural do Criando vai usar: três motivos pra um post
   parar no meio do caminho. Só conta, sem banco novo.
     · atrasado: a data marcada já passou e ele não saiu;
     · esperando aprovação: o cliente ou a social mídia ainda não aprovou;
     · sem mídia: está pronto, agendado ou sai até amanhã e não tem arquivo.
   Status do quadro: ideia, roteiro (Planejamento), gravando (Produzindo),
   editando (Pronto), agendado, publicado.
   ═══════════════════════════════════════════════════════════════════════════ */

export type PostTrava = {
  id: string;
  status: string | null;
  scheduled_date: string | null;
  approval_status?: string | null;
  publish_status?: string | null;
  cover_url?: string | null;
};

export const saiu = (p: PostTrava) => p.status === "publicado" || p.publish_status === "publicado";

/* Conta só com a data, em UTC (09/11/2026). A versão anterior montava a meia-noite
   no fuso do aparelho e lia de volta no fuso de Brasília: fora do Brasil (e no
   robô de testes do GitHub, que roda em UTC) "30/11 + 1" dava 30/11, e o CI
   falhava desde 06/11. Data pura não tem fuso, então não pode depender dele. */
export function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

export function atrasado(p: PostTrava, hoje: string): boolean {
  return !!p.scheduled_date && p.scheduled_date.slice(0, 10) < hoje && !saiu(p);
}

/* UMA REGRA SÓ (Walter, 29/12/2026). O Início mostrava "10" e o Criando "11"
   na mesma hora: o quadro somava por conta própria o post Pronto ainda sem
   aprovação de quem tem social mídia, e o Início não. A regra inteira mora
   aqui e as duas telas chamam com o mesmo `temSocialMidia` (hook
   useTemSocialMidia). Criador solo não tem quem aprove, então só vale o
   pedido de aprovação em aberto. */
export function esperandoAprovacao(p: PostTrava, temSocialMidia = false): boolean {
  if (saiu(p)) return false;
  if (p.approval_status === "pendente") return true;
  return temSocialMidia && p.status === "editando" && p.approval_status !== "aprovado";
}

/* Rótulo curto da faixa no celular, com singular e plural ("1 aprovação",
   "10 aprovações"). Antes saía "10 aprovação" e "1 atrasados". */
export function rotuloCurtoTrava(t: Trava, n: number): string {
  if (t === "atrasado") return n === 1 ? "atrasado" : "atrasados";
  if (t === "aprovacao") return n === 1 ? "aprovação" : "aprovações";
  return "sem mídia";
}

/** temMidia: o post tem pelo menos um arquivo (ou capa). */
export function semMidia(p: PostTrava, temMidia: boolean, hoje: string): boolean {
  if (temMidia || p.cover_url || saiu(p)) return false;
  if (p.status === "editando" || p.status === "agendado") return true;
  return !!p.scheduled_date && p.scheduled_date.slice(0, 10) <= somarDias(hoje, 1) && p.status === "gravando";
}

export type Trava = "atrasado" | "aprovacao" | "semmidia";

export function travasDoPost(p: PostTrava, temMidia: boolean, hoje: string, temSocialMidia = false): Trava[] {
  const t: Trava[] = [];
  if (atrasado(p, hoje)) t.push("atrasado");
  if (esperandoAprovacao(p, temSocialMidia)) t.push("aprovacao");
  if (semMidia(p, temMidia, hoje)) t.push("semmidia");
  return t;
}

export function contarTravas(posts: PostTrava[], comMidia: Set<string>, hoje: string, temSocialMidia = false): Record<Trava, number> {
  const c: Record<Trava, number> = { atrasado: 0, aprovacao: 0, semmidia: 0 };
  for (const p of posts) for (const t of travasDoPost(p, comMidia.has(p.id), hoje, temSocialMidia)) c[t] += 1;
  return c;
}
