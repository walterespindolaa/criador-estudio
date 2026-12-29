/* CONTAS DO FUNIL DE COLLABS (Walter, 29/12/2026: "a parte de collabs dê uma
   lapidada pra deixar melhor e mais utilizável"). Toda conta que a tela mostra
   (totais do topo, prazo, próximo passo, histórico por mês, filtros) mora aqui,
   sem React e sem banco, pra ter teste e pra tela e IA lerem o mesmo número.
   "hoje" entra por parâmetro (AAAA-MM-DD no fuso do Brasil, hojeBR()). */

export type EtapaCollab = "lead" | "negociando" | "fechado" | "entregue" | "pago";

export type CollabDoFunil = {
  id: string;
  brand: string;
  contact?: string | null;
  status: EtapaCollab;
  value: number | null;
  deadline: string | null;
  archived: boolean;
  /** Só muda quando a etapa muda (ver updateCollab): é a data da etapa atual. */
  updated_at: string;
  total: number;
  done: number;
  proposal_status?: string | null;
};

const ORDEM: EtapaCollab[] = ["lead", "negociando", "fechado", "entregue", "pago"];
const soma = (l: CollabDoFunil[]) => l.reduce((t, c) => t + (Number(c.value) || 0), 0);

/** Dias de calendário de "hoje" até "d" (negativo = já passou). */
export function diasEntre(hoje: string, d: string): number {
  const a = new Date(hoje.slice(0, 10) + "T00:00:00Z").getTime();
  const b = new Date(d.slice(0, 10) + "T00:00:00Z").getTime();
  return Math.round((b - a) / 86400000);
}

export type PrazoCollab = { dias: number; tom: "atraso" | "perto" | "ok"; texto: string };

/** Prazo com marcador. Depois de entregue (ou pago) o prazo não cobra mais nada.
    Sem entregável cadastrado, o prazo vale pra collab inteira: antes ela nunca
    aparecia como atrasada. */
export function prazoDaCollab(c: CollabDoFunil, hoje: string): PrazoCollab | null {
  if (!c.deadline || c.status === "pago" || c.status === "entregue") return null;
  if (c.total > 0 && c.done >= c.total) return null;
  const dias = diasEntre(hoje, c.deadline);
  const [, m, dia] = c.deadline.slice(0, 10).split("-");
  if (dias < 0) return { dias, tom: "atraso", texto: `atrasada ${-dias} ${dias === -1 ? "dia" : "dias"}` };
  if (dias === 0) return { dias, tom: "perto", texto: "vence hoje" };
  if (dias === 1) return { dias, tom: "perto", texto: "vence amanhã" };
  if (dias <= 7) return { dias, tom: "perto", texto: `vence em ${dias} dias` };
  return { dias, tom: "ok", texto: `prazo ${dia}/${m}` };
}

export type PassoCollab = {
  /** O que a pessoa faz agora, em uma linha. */
  texto: string;
  /** Avanço de um toque: pra qual etapa vai e o que o botão diz. */
  avancar: { para: EtapaCollab; rotulo: string } | null;
};

export function proximoPasso(c: CollabDoFunil): PassoCollab {
  const falta = Math.max(0, c.total - c.done);
  switch (c.status) {
    case "lead":
      return {
        texto: !c.proposal_status || c.proposal_status === "none" ? "Enviar o orçamento" : "Cobrar resposta da marca",
        avancar: { para: "negociando", rotulo: "Negociando" },
      };
    case "negociando":
      return {
        texto: c.proposal_status === "ajuste" ? "Responder o ajuste pedido"
          : c.proposal_status === "aceita" ? "Orçamento aceito, fechar"
          : c.proposal_status === "recusada" ? "Orçamento recusado, rever valor"
          : "Fechar valor e prazo",
        avancar: { para: "fechado", rotulo: "Fechou" },
      };
    case "fechado":
      return {
        texto: c.total === 0 ? "Listar os entregáveis" : falta > 0 ? `Publicar ${falta} ${falta === 1 ? "entrega" : "entregas"}` : "Tudo publicado, avisar a marca",
        avancar: { para: "entregue", rotulo: "Entreguei" },
      };
    case "entregue":
      return { texto: "Cobrar o pagamento", avancar: { para: "pago", rotulo: "Recebi" } };
    default:
      return { texto: "Recebido", avancar: null };
  }
}

export type ResumoFunil = {
  /** Lead + negociando: ainda não é dinheiro. */
  emNegociacao: number;
  /** Fechou neste mês (fechado, entregue ou pago com data da etapa no mês). */
  fechadoNoMes: number;
  /** Fechado ou entregue: já é dinheiro, ainda não caiu. */
  aReceber: number;
  /** Pago com data neste mês. */
  recebidoNoMes: number;
  atrasadas: number;
  pertoDoPrazo: number;
  entregasPendentes: number;
};

/** Arquivada só sai do funil; o dinheiro que ela já rendeu continua contando. */
export function resumoDoFunil(lista: CollabDoFunil[], hoje: string): ResumoFunil {
  const mes = hoje.slice(0, 7);
  const ativas = lista.filter((c) => !c.archived);
  const noMes = (c: CollabDoFunil) => c.updated_at.slice(0, 7) === mes;
  const prazos = ativas.map((c) => prazoDaCollab(c, hoje));
  return {
    emNegociacao: soma(ativas.filter((c) => c.status === "lead" || c.status === "negociando")),
    fechadoNoMes: soma(lista.filter((c) => (c.status === "fechado" || c.status === "entregue" || c.status === "pago") && noMes(c))),
    aReceber: soma(ativas.filter((c) => c.status === "fechado" || c.status === "entregue")),
    recebidoNoMes: soma(lista.filter((c) => c.status === "pago" && noMes(c))),
    atrasadas: prazos.filter((p) => p?.tom === "atraso").length,
    pertoDoPrazo: prazos.filter((p) => p?.tom === "perto").length,
    entregasPendentes: ativas.filter((c) => c.status !== "pago").reduce((t, c) => t + Math.max(0, c.total - c.done), 0),
  };
}

export type FiltroCollab = "todas" | "atrasadas" | "perto" | "receber";

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function filtrarCollabs<T extends CollabDoFunil>(lista: T[], busca: string, filtro: FiltroCollab, hoje: string): T[] {
  const q = semAcento(busca.trim());
  return lista.filter((c) => {
    if (q && !semAcento(`${c.brand} ${c.contact ?? ""}`).includes(q)) return false;
    if (filtro === "todas") return true;
    if (filtro === "receber") return c.status === "fechado" || c.status === "entregue";
    const p = prazoDaCollab(c, hoje);
    return filtro === "atrasadas" ? p?.tom === "atraso" : p?.tom === "perto";
  });
}

/** O que aparece no funil: tudo que está em aberto e o que foi pago neste mês.
    Pago de mês antigo desce pro Histórico sozinho, senão a coluna Pago vira
    um arquivo morto que só cresce. */
export function noFunil<T extends CollabDoFunil>(lista: T[], hoje: string): T[] {
  const mes = hoje.slice(0, 7);
  return lista.filter((c) => !c.archived && (c.status !== "pago" || c.updated_at.slice(0, 7) === mes));
}

/** Urgência primeiro: atrasada, perto do prazo, com prazo, sem prazo. */
export function ordenarPorUrgencia<T extends CollabDoFunil>(lista: T[], hoje: string): T[] {
  const peso = (c: T) => {
    const p = prazoDaCollab(c, hoje);
    return p ? p.dias : Number.MAX_SAFE_INTEGER;
  };
  return [...lista].sort((a, b) => peso(a) - peso(b));
}

export type MesDoHistorico<T> = { mes: string; rotulo: string; total: number; itens: T[] };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function rotuloDoMes(mes: string): string {
  const [a, m] = mes.split("-");
  return `${MESES[Number(m) - 1] ?? m} de ${a}`;
}

/** Collabs pagas, agrupadas pelo mês em que o dinheiro caiu, do mais novo pro mais antigo. */
export function historicoPorMes<T extends CollabDoFunil>(lista: T[]): MesDoHistorico<T>[] {
  const grupos = new Map<string, T[]>();
  for (const c of lista) {
    if (c.status !== "pago") continue;
    const mes = c.updated_at.slice(0, 7);
    grupos.set(mes, [...(grupos.get(mes) ?? []), c]);
  }
  return [...grupos.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([mes, itens]) => ({
      mes, rotulo: rotuloDoMes(mes), total: soma(itens),
      itens: [...itens].sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1)),
    }));
}

export function etapaSeguinte(s: EtapaCollab): EtapaCollab | null {
  return ORDEM[ORDEM.indexOf(s) + 1] ?? null;
}
