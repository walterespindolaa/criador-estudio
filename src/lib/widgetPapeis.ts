import { supabase } from "@/integrations/supabase/client";
import { clienteInativo } from "@/lib/cliente-status";
import { nomeExibidoCliente } from "@/lib/cliente-nome";

/* WIDGETS, SIRI E ATALHOS POR PAPEL (Walter, 29/11/2026: "Aprovado, pode codar").
   Mockup: https://claude.ai/artifact/3bGmoaMqB37attEFHUKeYN. Aqui se monta a
   parte do retrato da social mídia e do prestador (o do criador continua em
   widgetNativo.ts). As consultas são as mesmas das telas do site: Aprovações,
   PainelComParceiros (entregas pra revisar), Agenda, Minhas demandas e Cachês.
   As funções montar* são puras (testadas em widgetPapeis.test.ts); as busca*
   leem o banco. */

export type Papel = "criador" | "social" | "prestador";

/* Walter, 29/12/2026: campos novos são opcionais, pro retrato antigo continuar
   valendo. "min" são os minutos desde a meia-noite: o widget risca o que já
   passou e destaca o próximo sem o app aberto. */
export type ItemComCliente = { cliente: string; texto: string; rota: string; hora: string | null; min?: number | null };
export type DadosSocial = {
  aprovacoes: number;
  revisar: number;
  saemHoje: number;
  maisAntiga: { cliente: string; dias: number } | null;
  itens: ItemComCliente[];
  captacao: { quando: string; cliente: string; onde: string | null; rota: string; dia?: string; hora?: string | null } | null;
  agenda: ItemComCliente[];
  clientes: { id: string; nome: string }[];
  /** Posts com erro ao publicar nos últimos 7 dias: pede atenção. */
  erros?: number;
  /** Peças na mão dos parceiros (ainda não entregues) e quantas passaram do prazo. */
  comParceiros?: number;
  atrasadasParceiros?: number;
};
export type StatusDemanda = "nova" | "fazendo" | "ajuste" | "aprovada" | "entregue";
export type DadosPrestador = {
  proxima: { quando: string; titulo: string; cliente: string; rota: string; dia?: string; hora?: string | null } | null;
  semana: { dia: string; cliente: string; titulo: string; status: StatusDemanda; rota: string; diaIso?: string }[];
  receber: { valor: string; pecas: number; quando: string | null } | null;
  hoje: number;
  ajustes: number;
  novas: number;
  /** Peças com o prazo vencido e ainda não entregues. */
  atrasadas?: number;
};

const DIA = 86_400_000;
const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00`) - Date.parse(`${de}T12:00:00`)) / DIA);
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** "18:00:00" vira "18h"; "09:30" vira "9h30". */
export function horaCurta(h: string | null | undefined): string | null {
  const m = (h ?? "").match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hh = String(Number(m[1]));
  return m[2] === "00" ? `${hh}h` : `${hh}h${m[2]}`;
}

/** Rótulo do dia: Hoje, Amanhã, dia da semana (até 6 dias) ou dd/mm. */
export function rotuloDoDia(dia: string, hoje: string): string {
  const n = diasEntre(hoje, dia);
  if (n === 0) return "Hoje";
  if (n === 1) return "Amanhã";
  if (n > 1 && n < 7) return SEMANA[new Date(`${dia}T12:00:00`).getDay()];
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

/** Em que papel a pessoa está agora, pela tela aberta. */
export function papelDaRota(caminho: string, papeis: Papel[], prestadorPuro: boolean): Papel {
  const p = (x: Papel, reserva: Papel) => (papeis.includes(x) ? x : papeis.includes(reserva) ? reserva : papeis[0] ?? "criador");
  if (/^\/socialmidia\/(demandas|entregues|extrato|caches|minha-agenda)/.test(caminho)) return p("prestador", "social");
  if (caminho.startsWith("/socialmidia")) return prestadorPuro ? p("prestador", "social") : p("social", "prestador");
  if (caminho.startsWith("/app")) return p("criador", "social");
  return papeis[0] ?? "criador";
}

/** Número do ícone por papel. */
export function contadorDoPapel(papel: Papel, social: DadosSocial | null, prestador: DadosPrestador | null): number | null {
  if (papel === "social" && social) return social.aprovacoes + social.revisar;
  if (papel === "prestador" && prestador) return prestador.novas + prestador.ajustes;
  return null; // criador: a conta de sempre (avisosNativos)
}

// ─── Social mídia ────────────────────────────────────────────────────────────

export type PostPortal = {
  id: string; title: string | null; external_client_id: string; approval_status: string | null;
  approval_updated_at: string | null; created_at: string; scheduled_date: string | null; scheduled_time: string | null;
  publish_status?: string | null;
};
/** Peça delegada a um parceiro: só o estado e o prazo, pra contar. */
export type PecaComParceiro = { producao_status: string | null; prazo_producao: string | null };
export type ItemAprovacaoCria = { post_id: string; client_name: string | null; title: string | null; approval_status: string; approval_updated_at: string | null };
export type PecaRevisar = { id: string; title: string | null; external_client_id: string | null; user_id: string };
export type PostDeClienteCria = { id: string; user_id: string; title: string | null; scheduled_time: string | null };
export type Compromisso = { hora: string | null; cliente: string | null; texto: string; rota: string };

export function montarSocial(e: {
  hoje: string;
  agora: Date;
  portal: PostPortal[];
  clientesPortal: Map<string, { nome: string; crm: string | null }>;
  aprovacoesCria: ItemAprovacaoCria[];
  revisar: PecaRevisar[];
  hojeCria: PostDeClienteCria[];
  donoCria: Map<string, { nome: string; crm: string }>;
  captacao: { capture_date: string; capture_time: string | null; location: string | null; client_name: string | null } | null;
  compromissos: Compromisso[];
  clientes: { id: string; nome: string }[];
  comParceiros?: PecaComParceiro[];
}): DadosSocial {
  const cliente = (ext: string | null | undefined) => (ext && e.clientesPortal.get(ext)?.nome) || "Cliente";
  const rotaPortal = (p: { id: string; external_client_id: string | null }) => {
    const crm = p.external_client_id ? e.clientesPortal.get(p.external_client_id)?.crm : null;
    return crm ? `/socialmidia/clientes/${crm}/posts?post=${p.id}` : "/socialmidia/criapost/aprovacoes";
  };
  const idade = (quando: string | null, criado?: string) => {
    const t = Date.parse(quando ?? criado ?? "");
    return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((e.agora.getTime() - t) / DIA));
  };

  type Parada = { cliente: string; dias: number; ajuste: boolean; rota: string };
  const paradas: Parada[] = [
    ...e.portal.filter((p) => p.approval_status === "pendente" || p.approval_status === "ajuste_solicitado").map((p) => ({
      cliente: cliente(p.external_client_id), dias: idade(p.approval_updated_at, p.created_at),
      ajuste: p.approval_status === "ajuste_solicitado", rota: rotaPortal(p),
    })),
    ...e.aprovacoesCria.map((a) => ({
      cliente: a.client_name || "Cliente", dias: idade(a.approval_updated_at),
      ajuste: a.approval_status === "ajuste_solicitado", rota: "/socialmidia/aprovacoes",
    })),
  ].sort((a, b) => b.dias - a.dias);
  const esperando = paradas.filter((p) => !p.ajuste);

  const saem = [
    ...e.portal.filter((p) => p.scheduled_date === e.hoje && p.approval_status !== "postado" && p.approval_status !== "arquivado")
      .map((p) => ({ cliente: cliente(p.external_client_id), titulo: p.title, hora: p.scheduled_time, rota: rotaPortal(p) })),
    ...e.hojeCria.map((p) => {
      const dono = e.donoCria.get(p.user_id);
      return { cliente: dono?.nome ?? "Cliente", titulo: p.title, hora: p.scheduled_time, rota: dono ? `/socialmidia/clientes/${dono.crm}/kanban-cliente` : "/socialmidia/agenda" };
    }),
  ].sort((a, b) => (a.hora ?? "99").localeCompare(b.hora ?? "99"));

  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  // Erro ao publicar vem primeiro: é o que mais pede atenção (29/12/2026).
  const comErro = e.portal.filter((p) => p.publish_status === "erro");
  const naMao = (e.comParceiros ?? []).filter((p) => p.producao_status !== "entregue");
  const minDe = (h: string | null | undefined) => { const m = (h ?? "").match(/^(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const itens: ItemComCliente[] = [
    ...comErro.slice(0, 2).map((p) => ({ cliente: cliente(p.external_client_id), texto: `Erro ao publicar${p.title ? `: ${p.title}` : ""}`, rota: rotaPortal(p), hora: null })),
    ...esperando.slice(0, 3).map((p) => ({ cliente: p.cliente, texto: p.dias > 0 ? `Aprovação parada há ${plural(p.dias, "dia", "dias")}` : "Aprovação esperando", rota: p.rota, hora: null })),
    ...paradas.filter((p) => p.ajuste).slice(0, 2).map((p) => ({ cliente: p.cliente, texto: "Ajuste pedido", rota: p.rota, hora: null })),
    ...e.revisar.slice(0, 3).map((r) => ({
      cliente: r.external_client_id ? cliente(r.external_client_id) : e.donoCria.get(r.user_id)?.nome ?? "Cliente",
      texto: `Entrega pra revisar${r.title ? `: ${r.title}` : ""}`, rota: `/socialmidia/equipe/producao?post=${r.id}`, hora: null,
    })),
    ...saem.slice(0, 3).map((s) => ({ cliente: s.cliente, texto: `${s.titulo || "Post"} sai${horaCurta(s.hora) ? ` às ${horaCurta(s.hora)}` : " hoje"}`, rota: s.rota, hora: null })),
  ];

  const agenda: ItemComCliente[] = [
    ...e.compromissos.map((c) => ({ cliente: c.cliente || "Interno", texto: c.texto, rota: c.rota, hora: horaCurta(c.hora), min: minDe(c.hora), ordem: c.hora ?? "99" })),
    ...saem.map((s) => ({ cliente: s.cliente, texto: `${s.titulo || "Post"} sai`, rota: s.rota, hora: horaCurta(s.hora), min: minDe(s.hora), ordem: s.hora ?? "99" })),
  ].sort((a, b) => a.ordem.localeCompare(b.ordem)).map(({ ordem: _o, ...x }) => x);

  const c = e.captacao;
  return {
    aprovacoes: esperando.length,
    revisar: e.revisar.length,
    saemHoje: saem.length,
    maisAntiga: esperando[0] ? { cliente: esperando[0].cliente, dias: esperando[0].dias } : null,
    itens,
    captacao: c ? {
      quando: `${rotuloDoDia(c.capture_date, e.hoje)}${horaCurta(c.capture_time) ? ` · ${horaCurta(c.capture_time)}` : ""}`,
      cliente: c.client_name || "Captação", onde: c.location || null, rota: "/socialmidia/agenda",
      dia: c.capture_date, hora: horaCurta(c.capture_time),
    } : null,
    agenda,
    clientes: e.clientes,
    erros: comErro.length,
    comParceiros: naMao.length,
    atrasadasParceiros: naMao.filter((p) => !!p.prazo_producao && p.prazo_producao.slice(0, 10) < e.hoje).length,
  };
}

// ─── Prestador ───────────────────────────────────────────────────────────────

export type FilaParceiro = {
  post_id: string; titulo: string | null; producao_status: string | null; prazo_producao: string | null;
  cliente_nome: string | null; agencia_nome: string | null; urgente: boolean | null;
};
export type CacheParceiro = { pendente: number | string | null; pendente_qtd: number | null };

const STATUS_FILA: Record<string, StatusDemanda> = { aguardando: "nova", em_producao: "fazendo", ajuste: "ajuste", entregue: "entregue" };

export function montarPrestador(e: { hoje: string; fila: FilaParceiro[]; caches: CacheParceiro[] }): DadosPrestador {
  const diaDo = (prazo: string) => prazo.slice(0, 10);
  const horaDo = (prazo: string) => (prazo.length > 10 ? horaCurta(new Date(prazo).toTimeString().slice(0, 5)) : null);
  const rota = (id: string) => `/socialmidia/demandas?post=${id}`;
  const cliente = (f: FilaParceiro) => f.cliente_nome || f.agencia_nome || "Cliente";
  const fimSemana = new Date(`${e.hoje}T12:00:00`);
  fimSemana.setDate(fimSemana.getDate() + ((7 - fimSemana.getDay()) % 7)); // até domingo
  const ateDomingo = isoLocal(fimSemana);

  const comPrazo = e.fila.filter((f) => f.prazo_producao && f.producao_status !== "entregue");
  const prox = comPrazo[0];
  const semana = comPrazo
    .filter((f) => diaDo(f.prazo_producao!) <= ateDomingo)
    .map((f) => {
      const dia = diaDo(f.prazo_producao!);
      return {
        dia: dia < e.hoje ? "Atraso" : rotuloDoDia(dia, e.hoje),
        cliente: cliente(f), titulo: f.titulo || "Peça",
        status: STATUS_FILA[f.producao_status ?? "aguardando"] ?? "nova", rota: rota(f.post_id), diaIso: dia,
      };
    });

  const valor = e.caches.reduce((s, c) => s + Number(c.pendente ?? 0), 0);
  const pecas = e.caches.reduce((s, c) => s + Number(c.pendente_qtd ?? 0), 0);
  return {
    proxima: prox ? {
      quando: `${rotuloDoDia(diaDo(prox.prazo_producao!), e.hoje)}${horaDo(prox.prazo_producao!) ? ` · ${horaDo(prox.prazo_producao!)}` : ""}`,
      titulo: prox.titulo || "Peça", cliente: cliente(prox), rota: rota(prox.post_id),
      dia: diaDo(prox.prazo_producao!), hora: horaDo(prox.prazo_producao!),
    } : null,
    semana,
    receber: valor > 0 ? { valor: valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }), pecas, quando: null } : null,
    hoje: comPrazo.filter((f) => diaDo(f.prazo_producao!) === e.hoje).length,
    ajustes: e.fila.filter((f) => f.producao_status === "ajuste").length,
    novas: e.fila.filter((f) => (f.producao_status ?? "aguardando") === "aguardando").length,
    atrasadas: comPrazo.filter((f) => diaDo(f.prazo_producao!) < e.hoje).length,
  };
}

// ─── Leitura do banco ────────────────────────────────────────────────────────

/* As tabelas da agência e as funções do parceiro não estão nos tipos gerados
   (types.ts travado): o mesmo atalho sem tipo que os hooks dessas telas usam. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const lista = <T,>(r: { data: unknown }) => ((r.data ?? []) as T[]);

const PAPEIS_DE_PARCEIRO = ["designer", "editor_video", "copy", "trafego", "filmmaker"];

/** Os papéis desta pessoa (a mesma regra do App e do ManagerLayout). */
export async function buscarPapeis(userId: string): Promise<{ papeis: Papel[]; prestadorPuro: boolean }> {
  const [perfil, membros, geridas, equipes] = await Promise.all([
    db.from("profiles").select("account_type, seat_limit, plan").eq("id", userId).maybeSingle(),
    db.from("manager_members").select("role, status").eq("member_id", userId),
    db.rpc("my_managed_accounts"),
    db.rpc("my_team_accounts"),
  ]);
  const p = (perfil.data ?? {}) as { account_type?: string | null; seat_limit?: number | null };
  const parceiro = p.account_type === "parceiro"
    || lista<{ role: string; status: string }>(membros).some((m) => PAPEIS_DE_PARCEIRO.includes(m.role) && m.status !== "removido");
  const social = p.account_type === "manager" || (p.seat_limit ?? 0) > 0 || lista(geridas).length > 0 || lista(equipes).length > 0;
  const criador = p.account_type !== "manager" && p.account_type !== "parceiro";
  const papeis: Papel[] = [...(criador ? ["criador" as const] : []), ...(social ? ["social" as const] : []), ...(parceiro ? ["prestador" as const] : [])];
  return { papeis: papeis.length ? papeis : ["criador"], prestadorPuro: parceiro && !social };
}

export async function buscarSocial(agencia: string, hoje: string, agora = new Date()): Promise<DadosSocial> {
  const [portalR, extR, criaR, pecasR, crmR, capR, reunR, tarR] = await Promise.all([
    // Walter, 29/12/2026: a mesma consulta traz o estado da publicação e os
    // posts com erro ao publicar dos últimos 7 dias (sem consulta nova).
    db.from("posts").select("id, title, external_client_id, approval_status, approval_updated_at, created_at, scheduled_date, scheduled_time, publish_status")
      .eq("user_id", agencia).not("external_client_id", "is", null).not("is_draft", "is", true).is("deleted_at", null)
      .or(`approval_status.in.(pendente,ajuste_solicitado),scheduled_date.eq.${hoje},and(publish_status.eq.erro,scheduled_date.gte.${isoLocal(new Date(Date.parse(`${hoje}T12:00:00`) - 7 * DIA))})`),
    db.from("external_clients").select("id, name, crm_client_id").eq("manager_id", agencia),
    db.rpc("manager_approval_items"),
    // Walter, 29/12/2026: antes só as entregues; agora todas as delegadas, pra
    // contar o que está na mão dos parceiros e o que passou do prazo.
    db.from("posts").select("id, title, producao_status, prazo_producao, approval_status, entregue_em, revisao_assumida_em, external_client_id, user_id")
      .or(`user_id.eq.${agencia},agencia_id.eq.${agencia}`).not("assignee_id", "is", null).is("deleted_at", null)
      .in("producao_status", ["aguardando", "em_producao", "ajuste", "entregue"]).limit(400),
    db.from("crm_clients").select("id, name, display_name, status, active, contract_end_date, cria_owner_id").eq("manager_id", agencia).is("deleted_at", null).limit(500),
    db.from("agenda_captures").select("capture_date, capture_time, location, client_name").eq("manager_id", agencia).eq("status", "agendada")
      .gte("capture_date", hoje).order("capture_date", { ascending: true }).order("capture_time", { ascending: true, nullsFirst: false }).limit(1),
    db.from("agenda_creations").select("event_time, title, client_name, done").eq("manager_id", agencia).eq("day", hoje),
    db.from("crm_tasks").select("due_time, title, status, crm_client_id").eq("manager_id", agencia).eq("due_date", hoje).neq("status", "concluida"),
  ]);

  const clientesPortal = new Map<string, { nome: string; crm: string | null }>();
  for (const c of lista<{ id: string; name: string | null; crm_client_id: string | null }>(extR)) clientesPortal.set(c.id, { nome: c.name || "Cliente", crm: c.crm_client_id });

  type Crm = { id: string; name: string | null; display_name: string | null; status: string | null; active: boolean | null; contract_end_date: string | null; cria_owner_id: string | null };
  const crm = lista<Crm>(crmR).filter((c) => !clienteInativo(c, hoje));
  const nomeCrm = new Map(crm.map((c) => [c.id, nomeExibidoCliente(c) || "Cliente"]));
  const donoCria = new Map<string, { nome: string; crm: string }>();
  for (const c of crm) if (c.cria_owner_id) donoCria.set(c.cria_owner_id, { nome: nomeCrm.get(c.id)!, crm: c.id });

  // Posts de hoje dos clientes com conta própria no Cria (moram na conta do cliente).
  const donos = [...donoCria.keys()];
  const hojeCriaR = donos.length
    ? await db.from("posts").select("id, user_id, title, scheduled_time, status").in("user_id", donos).eq("scheduled_date", hoje)
      .is("deleted_at", null).is("external_client_id", null).neq("status", "publicado")
    : { data: [] };

  type Delegada = PecaRevisar & PecaComParceiro & { approval_status: string | null; entregue_em: string | null; revisao_assumida_em: string | null };
  const delegadas = lista<Delegada>(pecasR);
  const revisar = delegadas
    .filter((p) => p.producao_status === "entregue")
    .filter((p) => !["pendente", "aprovado", "postado"].includes(p.approval_status ?? ""))
    .filter((p) => !p.revisao_assumida_em || (!!p.entregue_em && p.entregue_em > p.revisao_assumida_em));

  const compromissos: Compromisso[] = [
    ...lista<{ event_time: string | null; title: string | null; client_name: string | null; done: boolean | null }>(reunR).filter((r) => !r.done)
      .map((r) => ({ hora: r.event_time, cliente: r.client_name, texto: r.title || "Reunião", rota: "/socialmidia/agenda" })),
    ...lista<{ due_time: string | null; title: string | null; crm_client_id: string | null }>(tarR)
      .map((t) => ({ hora: t.due_time, cliente: t.crm_client_id ? nomeCrm.get(t.crm_client_id) ?? null : null, texto: `Tarefa: ${t.title || "sem título"}`, rota: "/socialmidia/criacrm/tarefas" })),
  ];

  return montarSocial({
    hoje, agora,
    portal: lista<PostPortal>(portalR),
    clientesPortal,
    aprovacoesCria: lista<ItemAprovacaoCria & { owner_id: string }>(criaR).filter((a) => a.owner_id !== agencia),
    revisar,
    hojeCria: lista<PostDeClienteCria>(hojeCriaR),
    donoCria,
    captacao: lista<NonNullable<Parameters<typeof montarSocial>[0]["captacao"]>>(capR)[0] ?? null,
    compromissos,
    clientes: crm.map((c) => ({ id: c.id, nome: nomeCrm.get(c.id)! })).filter((c) => c.nome).slice(0, 60),
    // Aprovada ou postada já saiu da mão do parceiro: não conta.
    comParceiros: delegadas.filter((p) => !["aprovado", "postado", "arquivado"].includes(p.approval_status ?? "")),
  });
}

export async function buscarPrestador(hoje: string): Promise<DadosPrestador> {
  const [fila, caches] = await Promise.all([db.rpc("parceiro_minha_fila"), db.rpc("parceiro_meus_caches")]);
  return montarPrestador({ hoje, fila: lista<FilaParceiro>(fila), caches: lista<CacheParceiro>(caches) });
}
