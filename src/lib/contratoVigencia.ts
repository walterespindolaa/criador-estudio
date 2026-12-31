/* VIGÊNCIA, VENCIMENTO, RENOVAÇÃO E CAIXA DO CONTRATO DO CLIENTE
   (Walter, 29/12/2026: contrato entra no Caixa com renovação e aviso de
   vencimento, "sim").

   Parte pura, sem banco: as datas do contrato da social mídia com o cliente da
   carteira (crm_contracts), em que etapa do aviso ele está, o rascunho da
   renovação e a checagem de mensalidade em dobro antes de oferecer o Caixa.

   Contrato de prestador é por peça e não vence: não passa por aqui.

   etapaDoVencimento() é espelho de public.contratos_avisar_vencimento()
   (migration 20261229000912). Mudou lá, muda aqui. */
import { brlReais } from "@/lib/money";

export type ContratoComVigencia = {
  id: string;
  title: string;
  status: "enviado" | "fechado" | "encerrado";
  crm_client_id: string | null;
  monthly_value: number | null;
  start_date?: string | null;
  end_date?: string | null;
  duration_months?: number | null;
  due_day?: number | null;
  caixa_vinculo?: "mensalidade_cliente" | "recorrente" | null;
  fin_recurring_id?: string | null;
  renovado_de?: string | null;
  notes?: string | null;
  /** Data em que o contrato foi encerrado antes da hora (status "encerrado"). */
  ended_date?: string | null;
};

const DIA = 86_400_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const utc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const paraIso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Dia de calendário somado em dias, sem fuso no meio. */
export function somarDias(iso: string, dias: number): string {
  return paraIso(utc(iso) + dias * DIA);
}

/** Soma meses mantendo o dia; se o mês não tem o dia (31 em fevereiro), usa o último. */
export function somarMeses(iso: string, meses: number): string {
  const a = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1, d = Number(iso.slice(8, 10));
  const alvo = m + meses;
  const ultimo = new Date(Date.UTC(a, alvo + 1, 0)).getUTCDate();
  return paraIso(Date.UTC(a, alvo, Math.min(d, ultimo)));
}

/** "3 meses", "1 ano", "12", "6 meses e meio" -> meses inteiros. null se não der pra ler. */
export function mesesDaDuracao(texto: string | number | null | undefined): number | null {
  if (texto == null) return null;
  const s = String(texto).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (!s) return null;
  const n = s.match(/(\d+)/);
  if (!n) return /\bum ano\b/.test(s) ? 12 : /\bum mes\b/.test(s) ? 1 : null;
  const v = Number(n[1]);
  if (!(v > 0)) return null;
  const meses = /\bano/.test(s) ? v * 12 : v;
  return meses >= 1 && meses <= 120 ? meses : null;
}

/** Último dia de vigência: começa em 01/03 por 3 meses, vale até 31/05. */
export function fimDoContrato(inicio: string | null | undefined, meses: number | null | undefined): string | null {
  if (!inicio || !ISO.test(inicio) || !(Number(meses) > 0)) return null;
  return somarDias(somarMeses(inicio, Math.floor(Number(meses))), -1);
}

/** Dias de hoje até o fim. 0 = vence hoje, negativo = já venceu. */
export function diasAteOFim(fim: string | null | undefined, hoje: string): number | null {
  if (!fim || !ISO.test(fim) || !ISO.test(hoje)) return null;
  return Math.round((utc(fim) - utc(hoje)) / DIA);
}

export const ETAPAS_DO_VENCIMENTO = [30, 15, 3, 0] as const;
export type EtapaDoVencimento = (typeof ETAPAS_DO_VENCIMENTO)[number];

/** Em que aviso o contrato está. A etapa é uma FAIXA de dias, não um dia exato:
 *  se o robô perder um dia, o aviso sai no seguinte (e a chave no banco garante
 *  um aviso por etapa). Fora da janela de 30 dias, ou já vencido, null. */
export function etapaDoVencimento(dias: number | null | undefined): EtapaDoVencimento | null {
  if (dias == null || dias < 0 || dias > 30) return null;
  if (dias === 0) return 0;
  if (dias <= 3) return 3;
  if (dias <= 15) return 15;
  return 30;
}

/** Chave do aviso, igual à montada no banco. */
export function chaveDoVencimento(contratoId: string, fim: string, etapa: EtapaDoVencimento): string {
  return `contrato_vence:${contratoId}:${fim}:${etapa}`;
}

/** Só contrato fechado (em vigor), com fim marcado e ainda não renovado, vence. */
function emVigor(c: ContratoComVigencia, renovados: ReadonlySet<string>): boolean {
  return c.status === "fechado" && !!c.end_date && !renovados.has(c.id);
}

/** Ids dos contratos que já têm um sucessor (alguém com renovado_de = id). */
export function idsRenovados(lista: ContratoComVigencia[]): Set<string> {
  return new Set(lista.map((c) => c.renovado_de).filter((x): x is string => !!x));
}

export type SeloDeVencimento = { texto: string; tom: "alerta" | "atencao" | "vencido" };

/** O selo da lista: "Vence em 12 dias", "Vence hoje", "Venceu há 3 dias". */
export function seloDeVencimento(c: ContratoComVigencia, hoje: string, renovados: ReadonlySet<string> = new Set()): SeloDeVencimento | null {
  if (!emVigor(c, renovados)) return null;
  const dias = diasAteOFim(c.end_date, hoje);
  if (dias == null || dias > 30) return null;
  if (dias < 0) return { texto: dias === -1 ? "Venceu ontem" : `Venceu há ${-dias} dias`, tom: "vencido" };
  if (dias === 0) return { texto: "Vence hoje", tom: "alerta" };
  if (dias === 1) return { texto: "Vence amanhã", tom: "alerta" };
  return { texto: `Vence em ${dias} dias`, tom: dias <= 3 ? "alerta" : "atencao" };
}

/** Entra no filtro "Vencendo": nos próximos 30 dias ou já vencido sem renovar. */
export function estaVencendo(c: ContratoComVigencia, hoje: string, renovados: ReadonlySet<string> = new Set()): boolean {
  return seloDeVencimento(c, hoje, renovados) !== null;
}

/* ── Renovação ──────────────────────────────────────────────────────────── */

export type RascunhoDaRenovacao = {
  title: string;
  crm_client_id: string | null;
  monthly_value: number;
  contract_value: number;
  status: "enviado";
  sent_date: string;
  start_date: string;
  end_date: string | null;
  duration_months: number | null;
  due_day: number | null;
  renovado_de: string;
  notes: string | null;
};

/** Contrato novo a partir do antigo, com as datas seguintes. O antigo não muda.
 *  Começa no dia depois do fim (ou hoje, se o antigo não tinha fim) e repete a
 *  duração. Nasce como "enviado": ainda falta o cliente aceitar. */
export function rascunhoDaRenovacao(antigo: ContratoComVigencia, hoje: string): RascunhoDaRenovacao {
  const inicio = antigo.end_date && ISO.test(antigo.end_date) ? somarDias(antigo.end_date, 1) : hoje;
  const meses = Number(antigo.duration_months) > 0 ? Math.floor(Number(antigo.duration_months))
    : antigo.start_date && antigo.end_date ? mesesEntre(antigo.start_date, antigo.end_date)
    : null;
  const valor = Number(antigo.monthly_value) || 0;
  const titulo = antigo.title.replace(/\s*\(renovação\)\s*$/i, "").trim();
  return {
    title: `${titulo} (renovação)`.slice(0, 200),
    crm_client_id: antigo.crm_client_id,
    monthly_value: valor,
    contract_value: valor,
    status: "enviado",
    sent_date: hoje,
    start_date: inicio,
    end_date: fimDoContrato(inicio, meses),
    duration_months: meses,
    due_day: antigo.due_day ?? null,
    renovado_de: antigo.id,
    notes: null,
  };
}

/** Meses cheios de uma vigência (01/03 a 31/05 = 3). Mínimo 1. */
export function mesesEntre(inicio: string, fim: string): number | null {
  if (!ISO.test(inicio) || !ISO.test(fim) || fim < inicio) return null;
  const depois = somarDias(fim, 1);
  const m = (Number(depois.slice(0, 4)) - Number(inicio.slice(0, 4))) * 12 + (Number(depois.slice(5, 7)) - Number(inicio.slice(5, 7)));
  return Math.max(1, m);
}

/* ── Caixa: oferecer a mensalidade sem duplicar ─────────────────────────── */

export type ClienteNoCaixa = { id: string; name: string; monthly_value: number | null; payment_day: number | null; contract_date?: string | null };
export type RecorrenteNoCaixa = { id: string; type: string; description: string; amount: number; due_day: number; crm_client_id: string | null; active: boolean; category?: string | null };

export type MensalidadeExistente =
  | { origem: "cliente"; clienteId: string; valor: number; dia: number | null; descricao: string }
  | { origem: "recorrente"; recorrenteId: string; valor: number; dia: number; descricao: string };

export type PlanoDoCaixa =
  /** Sem valor mensal no contrato: nada a oferecer. */
  | { tipo: "sem_valor" }
  /** Já ligado ao Caixa. */
  | { tipo: "ligado"; existente: MensalidadeExistente | null }
  /** Já existe mensalidade parecida: mostrar e oferecer LIGAR em vez de criar outra. */
  | { tipo: "existe"; existentes: MensalidadeExistente[]; difere: boolean }
  /** Nada no Caixa ainda: oferecer criar. */
  | { tipo: "criar"; via: "cliente" | "recorrente"; valor: number; dia: number; inicio: string | null; fim: string | null };

const centavos = (v: number | null | undefined) => Math.round((Number(v) || 0) * 100);
const semAcento = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** O dia de vencimento que cabe no Caixa. A conta recorrente só aceita 1 a 28. */
export function diaNoCaixa(dia: number | null | undefined, via: "cliente" | "recorrente"): number {
  const d = Math.floor(Number(dia) || 0);
  if (!(d >= 1)) return 10;
  return Math.min(via === "recorrente" ? 28 : 31, d);
}

/** Mensalidades que já existem no Caixa pra este contrato: a do próprio cliente
 *  (crm_clients.monthly_value, que gera a mensalidade do mês) e contas
 *  recorrentes de ENTRADA ativas do mesmo cliente ou, sem cliente, com o mesmo
 *  valor e o nome do contrato na descrição. */
export function mensalidadesExistentes(
  c: ContratoComVigencia, cliente: ClienteNoCaixa | null | undefined, recorrentes: RecorrenteNoCaixa[],
): MensalidadeExistente[] {
  const saida: MensalidadeExistente[] = [];
  if (cliente && Number(cliente.monthly_value) > 0) {
    saida.push({ origem: "cliente", clienteId: cliente.id, valor: Number(cliente.monthly_value), dia: cliente.payment_day ?? null, descricao: `Mensalidade de ${cliente.name}` });
  }
  const nome = semAcento(c.title.replace(/^contrato\s*-?\s*/i, "").replace(/\(renovação\)/i, ""));
  for (const r of recorrentes) {
    if (!r.active || r.type !== "entrada") continue;
    const doCliente = !!c.crm_client_id && r.crm_client_id === c.crm_client_id;
    const parecida = !c.crm_client_id && !r.crm_client_id && centavos(r.amount) === centavos(c.monthly_value)
      && nome.length >= 3 && semAcento(r.description).includes(nome);
    if (doCliente || parecida || r.id === c.fin_recurring_id) {
      saida.push({ origem: "recorrente", recorrenteId: r.id, valor: Number(r.amount) || 0, dia: r.due_day, descricao: r.description });
    }
  }
  return saida;
}

/** O que a tela oferece. Nunca cria nada: só decide o que MOSTRAR. */
export function planoDoCaixa(
  c: ContratoComVigencia, cliente: ClienteNoCaixa | null | undefined, recorrentes: RecorrenteNoCaixa[],
): PlanoDoCaixa {
  const existentes = mensalidadesExistentes(c, cliente, recorrentes);
  if (c.caixa_vinculo) {
    const alvo = c.caixa_vinculo === "recorrente"
      ? existentes.find((e) => e.origem === "recorrente" && e.recorrenteId === c.fin_recurring_id)
      : existentes.find((e) => e.origem === "cliente");
    return { tipo: "ligado", existente: alvo ?? null };
  }
  if (!(Number(c.monthly_value) > 0)) return { tipo: "sem_valor" };
  if (existentes.length > 0) {
    const igual = existentes.some((e) => centavos(e.valor) === centavos(c.monthly_value)
      && (c.due_day == null || e.dia == null || e.dia === diaNoCaixa(c.due_day, e.origem)));
    return { tipo: "existe", existentes, difere: !igual };
  }
  const via = cliente ? "cliente" : "recorrente";
  return { tipo: "criar", via, valor: Number(c.monthly_value), dia: diaNoCaixa(c.due_day, via), inicio: c.start_date ?? null, fim: c.end_date ?? null };
}

/* ── Fim do contrato para a mensalidade (Walter, 31/12/2026: "sim") ──────
   Espelho de public.crm_fim_da_mensalidade (migration 20261231000230). Mudou
   lá, muda aqui. O banco é quem trava; isto serve pra tela explicar antes
   ("precisa explicar pro usuario o que vai acontecer") e não tentar lançar o
   que o banco vai ignorar. */

/** Qual mensalidade: a do cliente da carteira ou uma conta recorrente. */
export type AlvoDaMensalidade = { clienteId: string } | { recorrenteId: string };

/** Até quando a mensalidade é lançada: o MAIOR fim entre os contratos ligados
 *  a ela. A renovação herda a ligação, então o fim passa a ser o dela.
 *  null = sem limite (nenhum contrato ligado, ou algum ligado sem data de fim). */
export function fimDaMensalidade(contratos: ContratoComVigencia[], alvo: AlvoDaMensalidade): string | null {
  const fins: (string | null)[] = [];
  for (const c of contratos) {
    const ligado = "recorrenteId" in alvo
      ? c.caixa_vinculo === "recorrente" && c.fin_recurring_id === alvo.recorrenteId
      : c.caixa_vinculo === "mensalidade_cliente" && c.crm_client_id === alvo.clienteId;
    if (!ligado) continue;
    const fim = c.status === "encerrado" ? (c.ended_date ?? c.end_date ?? null) : (c.end_date ?? null);
    // Encerrado sem data nenhuma não diz quando parar: fica de fora da conta.
    if (c.status === "encerrado" && !fim) continue;
    fins.push(fim && ISO.test(fim.slice(0, 10)) ? fim.slice(0, 10) : null);
  }
  if (fins.length === 0 || fins.some((f) => f === null)) return null;
  return (fins as string[]).reduce((a, b) => (a > b ? a : b));
}

/** O lançamento com este vencimento fica DEPOIS do fim? Então não é lançado. */
export function venceDepoisDoFim(vencimento: string | null | undefined, fim: string | null | undefined): boolean {
  if (!vencimento || !fim) return false;
  return vencimento.slice(0, 10) > fim.slice(0, 10);
}

const dataPorExtenso = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** A frase que explica, na tela do contrato e no Caixa. null = sem fim marcado. */
export function fraseDoFimDaMensalidade(fim: string | null | undefined, hoje: string): string | null {
  if (!fim || !ISO.test(fim.slice(0, 10))) return null;
  return fim.slice(0, 10) >= hoje
    ? `A mensalidade para de ser lançada em ${dataPorExtenso(fim)}, quando o contrato termina. Renove para continuar.`
    : `A mensalidade parou de ser lançada em ${dataPorExtenso(fim)}, quando o contrato terminou. Renove para voltar a lançar.`;
}

/** Versão de uma linha, pra lista de mensalidades do Caixa. */
export function fraseCurtaDoFimDaMensalidade(fim: string | null | undefined): string {
  return fim && ISO.test(fim.slice(0, 10)) ? `para em ${dataPorExtenso(fim)}, no fim do contrato` : "";
}

/** "R$ 1.500,00, todo dia 10" */
export function resumoDaMensalidade(e: { valor: number; dia: number | null }): string {
  return `${brlReais(e.valor)}${e.dia ? `, todo dia ${e.dia}` : ", sem dia de pagamento"}`;
}

/** A frase curta da linha do contrato na lista. null = nada a dizer. */
export function fraseDoCaixaNaLista(p: PlanoDoCaixa): { texto: string; pedeAcao: boolean } | null {
  if (p.tipo === "ligado") return { texto: p.existente ? `No Caixa: ${resumoDaMensalidade(p.existente)}` : "Ligado ao Caixa", pedeAcao: false };
  if (p.tipo === "criar") return { texto: "Ainda não está no Caixa", pedeAcao: true };
  if (p.tipo === "existe") return { texto: "Já existe mensalidade no Caixa: falta ligar", pedeAcao: true };
  return null;
}
