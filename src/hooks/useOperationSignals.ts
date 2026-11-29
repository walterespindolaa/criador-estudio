import { useMemo } from "react";
import { useCrmClients, useCrmTasks } from "@/hooks/useCrm";
import { useCaptures } from "@/hooks/useAgenda";
import { useEntregasPraRevisar } from "@/hooks/useEntregasPraRevisar";
import { useFilaDoParceiro, useSouParceiro, type PedidoDoCliente } from "@/hooks/useParceiro";
import { FORMAT_LABELS } from "@/lib/constants";
import { useOperationPosts, useExternalClients } from "@/hooks/useCriaPost";
import { useFinRecords } from "@/hooks/useFinance";
import { hojeBR, parseDateOnly } from "@/lib/date-br";
import { clienteInativo } from "@/lib/cliente-status";

// ── MOTOR DE SINAIS DA HOME (copiloto de operação) ──
// Calcula, a partir dos dados que já existem, o feed "Sua operação hoje" e a
// saúde de cada cliente. Regra de ouro: dado que não existe NÃO gera sinal
// (sem susto por informação faltando). Ver memória cria-home-copiloto.
export type OpDomain = "conteudo" | "financeiro" | "relacionamento" | "prazo";
export type OpUrgency = "hi" | "mid" | "ok";
/* HOJE NO TOPO DO INÍCIO (Walter, 29/11/2026; mockup aprovado). O feed virou
   uma lista única de todos os clientes, em grupos por urgência e com filtros.
   `kind` escolhe o ícone, `group` a seção e `filtro` o chip do topo. */
export type OpGroup = "agora" | "hoje" | "proximos" | "parceira";
export type OpFiltro = "aprovar" | "equipe" | "agenda" | "dinheiro";
export type OpKind = "aprovacao" | "ajuste" | "entrega" | "demanda" | "captacao" | "tarefa" | "post" | "semana" | "mensalidade" | "contrato" | "parceira";
export type OpSignal = {
  id: string;
  clientId: string;
  clientName: string;
  clientColor: string | null;
  domain: OpDomain;
  title: string;
  sub: string;
  urgency: OpUrgency;
  actionLabel: string;
  to: string;
  priority: number; // maior = mais urgente
  group: OpGroup;
  filtro: OpFiltro;
  kind: OpKind;
  /** Horário curto (14:00) pra captação e post que sai hoje. */
  hora?: string | null;
  /** Fala do cliente no pedido de ajuste. */
  quote?: string | null;
  /** Entrega da equipe: a linha mostra Tá ok / Pedir ajuste ali mesmo. */
  revisao?: { postId: string; parceiroNome: string | null; pedido: PedidoDoCliente | null };
};
export type HealthLevel = "g" | "y" | "r";
export type ClientHealth = {
  clientId: string; name: string; color: string | null; logo: string | null;
  level: HealthLevel; reason: string;
};

const DOMAIN: Record<OpDomain, string> = { conteudo: "#EA4918", financeiro: "#0061EE", relacionamento: "#FF77B9", prazo: "#FFCF03" };
export const DOMAIN_HEX = DOMAIN;

function daysUntil(dateStr: string, today: Date): number {
  return Math.floor((parseDateOnly(dateStr).getTime() - today.getTime()) / 86400000);
}
function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

export function useOperationSignals() {
  const { data: crmClients = [] } = useCrmClients();
  // Query enxuta com só os campos/janela que os sinais usam (ver useOperationPosts).
  const { data: allPosts = [] } = useOperationPosts();
  const { clients: extClients } = useExternalClients();
  // O sinal financeiro só olha o que foi pago NO MÊS corrente (paidThisMonth
  // abaixo). Então buscamos só o financeiro a partir do 1º dia do mês, em vez do
  // extrato inteiro, aliviando a rede na home. Ver B8 da varredura.
  const monthStartBR = `${hojeBR().slice(0, 7)}-01`;
  const { data: finRecords = [] } = useFinRecords({ since: monthStartBR });
  // Fontes novas do Hoje (29/11/2026): equipe, agenda, CRM e a fila de quem também é parceira.
  const { praRevisar, atrasadas } = useEntregasPraRevisar();
  const { data: captures = [] } = useCaptures();
  const { data: tasks = [] } = useCrmTasks();
  const { data: souParceiro } = useSouParceiro();
  const { data: fila = [] } = useFilaDoParceiro();

  return useMemo(() => {
    const todayStr = hojeBR();
    const today = parseDateOnly(todayStr);
    const todayDay = today.getDate();
    const ym = todayStr.slice(0, 7);
    const in7 = new Date(today); in7.setDate(in7.getDate() + 7);
    const in7Str = `${in7.getFullYear()}-${String(in7.getMonth() + 1).padStart(2, "0")}-${String(in7.getDate()).padStart(2, "0")}`;
    const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
    const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);
    const fmtLabel = (f: string | null) => (f ? (FORMAT_LABELS[f] ?? f.charAt(0).toUpperCase() + f.slice(1)) : "Post");

    // crm_client_id -> external client (Cria Post)
    const extByCrm = new Map<string, { id: string; color: string | null }>();
    extClients.forEach((e) => { if (e.crm_client_id) extByCrm.set(e.crm_client_id, { id: e.id, color: e.color ?? null }); });
    // external_client_id -> posts
    const postsByExt = new Map<string, typeof allPosts>();
    allPosts.forEach((p) => { const a = postsByExt.get(p.external_client_id) ?? []; a.push(p); postsByExt.set(p.external_client_id, a); });
    // pagamento recebido no mês, por cliente
    const paidThisMonth = new Set<string>();
    finRecords.forEach((r) => { if (r.crm_client_id && r.type === "entrada" && r.status === "pago" && r.date.startsWith(ym)) paidThisMonth.add(r.crm_client_id); });
    // Peça que já está na revisão da equipe não repete como "ajuste do cliente".
    const naRevisao = new Set(praRevisar.map((p) => p.id));
    const crmById = new Map(crmClients.map((c) => [c.id, c] as const));

    const signals: OpSignal[] = [];
    const health: ClientHealth[] = [];
    const colorOf = (crmId: string | null) => {
      if (!crmId) return null;
      const c = crmById.get(crmId) as { color?: string | null } | undefined;
      return c?.color ?? extByCrm.get(crmId)?.color ?? null;
    };

    for (const c of crmClients) {
      // Situação DERIVADA: encerramento no passado sai da saúde; futuro segue ativo.
      if (clienteInativo(c)) continue;
      const color = colorOf(c.id);
      const push = (s: Omit<OpSignal, "clientId" | "clientName" | "clientColor">) =>
        signals.push({ ...s, clientId: c.id, clientName: c.name, clientColor: color });
      let worst: HealthLevel = "g"; let reason = "Tudo em dia";
      const bump = (lvl: HealthLevel, why: string, pr: number) => {
        const rank = (l: HealthLevel) => (l === "r" ? 2 : l === "y" ? 1 : 0);
        if (rank(lvl) > rank(worst) || (rank(lvl) === rank(worst) && pr >= 0)) {
          if (rank(lvl) >= rank(worst)) { worst = lvl; reason = why; }
        }
      };
      const postLink = (id: string) => `/socialmidia/clientes/${c.id}/posts?post=${id}`;

      // 1) Conteúdo: aprovação parada. Abre o post mais antigo parado.
      const ext = extByCrm.get(c.id);
      const posts = ext ? (postsByExt.get(ext.id) ?? []) : [];
      if (ext) {
        const idade = (p: typeof posts[number]) => daysSince(p.approval_updated_at ?? p.created_at);
        const pend = posts.filter((p) => p.approval_status === "pendente").sort((a, b) => idade(b) - idade(a));
        if (pend.length) {
          const age = idade(pend[0]);
          const mais = pend.length > 1 ? ` e mais ${pend.length - 1}` : "";
          const sub = `${pend[0].title || "Post sem título"}${mais}`;
          if (age >= 5) {
            push({ id: `apr-${c.id}`, domain: "conteudo", urgency: "hi", priority: 95, group: "agora", filtro: "aprovar", kind: "aprovacao",
              title: `Aprovação parada há ${age} dias`, sub,
              actionLabel: "Abrir post", to: postLink(pend[0].id) });
            bump("r", `Aprovação parada há ${age} dias`, 95);
          } else if (age >= 3) {
            push({ id: `apr-${c.id}`, domain: "conteudo", urgency: "mid", priority: 60, group: "hoje", filtro: "aprovar", kind: "aprovacao",
              title: `Aprovação esperando há ${age} dias`, sub,
              actionLabel: "Abrir post", to: postLink(pend[0].id) });
            bump("y", `Aprovação esperando há ${age} dias`, 60);
          }
        }
        // Ajuste pedido pelo cliente: aparece desde o primeiro dia (antes, só com 5+).
        const ajuste = posts.filter((p) => p.approval_status === "ajuste_solicitado" && !naRevisao.has(p.id)).sort((a, b) => idade(b) - idade(a));
        if (ajuste.length) {
          const age = idade(ajuste[0]);
          const mais = ajuste.length > 1 ? ` e mais ${ajuste.length - 1}` : "";
          push({ id: `aju-${c.id}`, domain: "conteudo", urgency: age >= 5 ? "hi" : "mid", priority: age >= 5 ? 88 : 72,
            group: age >= 5 ? "agora" : "hoje", filtro: "aprovar", kind: "ajuste",
            title: age >= 5 ? `Ajuste pendente há ${age} dias` : "Cliente pediu ajuste",
            sub: `${ajuste[0].title || "Post sem título"}${mais}`,
            actionLabel: "Abrir post", to: postLink(ajuste[0].id) });
          if (age >= 5) bump("y", `Ajuste pendente há ${age} dias`, 55);
        }
        // Post que sai hoje.
        for (const p of posts) {
          if (p.scheduled_date !== todayStr || p.approval_status === "postado" || p.approval_status === "arquivado") continue;
          const hora = hhmm(p.scheduled_time);
          push({ id: `pub-${p.id}`, domain: "conteudo", urgency: "ok", priority: 50, group: "hoje", filtro: "agenda", kind: "post",
            title: hora ? `Post sai hoje às ${hora.replace(":00", "h")}` : "Post sai hoje",
            sub: `${p.title || fmtLabel(p.format)}${p.auto_publish ? " · sai sozinho" : ""}`,
            hora, actionLabel: "Abrir post", to: postLink(p.id) });
        }
        // silêncio: sem post agendado nos próximos 7 dias
        const agendadoProx = posts.some((p) => p.scheduled_date && p.scheduled_date >= todayStr && p.scheduled_date <= in7Str);
        if (!agendadoProx) {
          push({ id: `sil-${c.id}`, domain: "conteudo", urgency: "mid", priority: 40, group: "proximos", filtro: "agenda", kind: "semana",
            title: "Sem post agendado essa semana", sub: "Planeje o conteúdo pra não abrir buraco",
            actionLabel: "Planejar", to: `/socialmidia/clientes/${c.id}/cronograma` });
          bump("y", "Sem post agendado essa semana", 40);
        }
      }

      // 2) Financeiro: mensalidade
      const payDay = Number(c.payment_day) || 0;
      const monthly = Number(c.monthly_value) || 0;
      if (payDay > 0 && monthly > 0 && !paidThisMonth.has(c.id)) {
        if (todayDay > payDay) {
          push({ id: `pag-${c.id}`, domain: "financeiro", urgency: "hi", priority: 90, group: "agora", filtro: "dinheiro", kind: "mensalidade",
            title: "Mensalidade vencida", sub: `Venceu dia ${payDay} e não consta paga`,
            actionLabel: "Ver financeiro", to: `/socialmidia/clientes/${c.id}/financeiro` });
          bump("r", "Mensalidade vencida", 90);
        } else if (payDay - todayDay <= 3) {
          const n = payDay - todayDay;
          push({ id: `pag-${c.id}`, domain: "financeiro", urgency: "mid", priority: 58, group: n === 0 ? "hoje" : "proximos", filtro: "dinheiro", kind: "mensalidade",
            title: n === 0 ? "Mensalidade vence hoje" : n === 1 ? "Mensalidade vence amanhã" : `Mensalidade vence em ${n} dias`, sub: `Dia ${payDay}`,
            actionLabel: "Ver financeiro", to: `/socialmidia/clientes/${c.id}/financeiro` });
          bump("y", n === 0 ? "Mensalidade vence hoje" : `Mensalidade vence em ${n} dias`, 58);
        }
      }

      // 3) Prazo: contrato (alerta graduado 15/7/1)
      if (c.renewal_date) {
        const d = daysUntil(c.renewal_date, today);
        const base = { domain: "prazo" as const, filtro: "dinheiro" as const, kind: "contrato" as const, actionLabel: "Ver cliente", to: `/socialmidia/clientes/${c.id}/visao-geral` };
        if (d < 0) {
          push({ ...base, id: `con-${c.id}`, urgency: "hi", priority: 85, group: "agora", title: "Contrato venceu", sub: "Fale hoje sobre renovar" });
          bump("r", "Contrato venceu", 85);
        } else if (d <= 1) {
          push({ ...base, id: `con-${c.id}`, urgency: "hi", priority: 84, group: d === 0 ? "agora" : "hoje",
            title: d === 0 ? "Contrato termina hoje" : "Contrato termina amanhã", sub: "Fale com o cliente sobre renovar" });
          bump("r", d === 0 ? "Contrato termina hoje" : "Contrato termina amanhã", 84);
        } else if (d <= 7) {
          push({ ...base, id: `con-${c.id}`, urgency: "mid", priority: 52, group: "proximos", title: `Contrato termina em ${d} dias`, sub: "Hora de puxar a renovação" });
          bump("y", `Contrato termina em ${d} dias`, 52);
        } else if (d <= 15) {
          push({ ...base, id: `con-${c.id}`, urgency: "ok", priority: 30, group: "proximos", title: `Contrato termina em ${d} dias`, sub: "Comece a pensar na renovação" });
          bump("y", `Contrato termina em ${d} dias`, 30);
        }
      }

      health.push({ clientId: c.id, name: c.name, color, logo: c.logo ?? null, level: worst, reason });
    }

    // 4) Equipe: entrega pra revisar (uma linha por peça, com as ações ali mesmo).
    for (const p of praRevisar) {
      const quem = p.parceiroNome?.split(" ")[0] ?? "A equipe";
      const dias = p.entregue_em ? daysSince(p.entregue_em) : 0;
      signals.push({ id: `rev-${p.id}`, clientId: p.clienteCrmId ?? "", clientName: p.clienteNome, clientColor: colorOf(p.clienteCrmId),
        domain: "conteudo", urgency: dias >= 3 ? "hi" : "mid", priority: dias >= 3 ? 86 : 78, group: dias >= 3 ? "agora" : "hoje", filtro: "equipe", kind: "entrega",
        title: p.pedido ? `Cliente pediu ajuste na peça de ${quem}` : `${quem} entregou: ${p.title || "peça sem título"}`,
        sub: p.pedido ? (p.title || "Peça sem título") : "Pra você revisar",
        quote: p.pedido?.texto ?? null,
        actionLabel: "Revisar", to: p.to,
        revisao: { postId: p.id, parceiroNome: p.parceiroNome, pedido: p.pedido } });
    }
    // 5) Equipe: demanda atrasada.
    for (const p of atrasadas) {
      signals.push({ id: `atr-${p.id}`, clientId: p.clienteCrmId ?? "", clientName: p.clienteNome, clientColor: colorOf(p.clienteCrmId),
        domain: "prazo", urgency: "hi", priority: 87, group: "agora", filtro: "equipe", kind: "demanda",
        title: "Demanda atrasada",
        sub: [`${p.title || "Peça"}, prazo era ${dataBR(p.prazo_producao!)}`, p.parceiroNome?.split(" ")[0]].filter(Boolean).join(" · "),
        actionLabel: "Abrir peça", to: p.to });
    }
    // 6) Agenda: captação de hoje.
    for (const cap of captures) {
      if (cap.capture_date !== todayStr || cap.status !== "agendada") continue;
      const hora = hhmm(cap.capture_time);
      const nome = (cap.crm_client_id ? crmById.get(cap.crm_client_id)?.name : null) ?? cap.client_name ?? "Sem cliente";
      signals.push({ id: `cap-${cap.id}`, clientId: cap.crm_client_id ?? "", clientName: nome, clientColor: colorOf(cap.crm_client_id),
        domain: "prazo", urgency: "mid", priority: 70, group: "hoje", filtro: "agenda", kind: "captacao",
        title: hora ? `Captação às ${hora.replace(":00", "h")}` : "Captação hoje",
        sub: [cap.location, cap.team].filter(Boolean).join(" · ") || "Gravação do dia",
        hora, actionLabel: "Abrir", to: `/socialmidia/agenda?captura=${cap.id}` });
    }
    // 7) CRM: tarefa de hoje ou atrasada.
    for (const t of tasks) {
      if (!t.due_date || t.status === "concluida" || t.due_date > todayStr) continue;
      const atrasada = t.due_date < todayStr;
      const nome = (t.crm_client_id ? crmById.get(t.crm_client_id)?.name : null) ?? "Sem cliente";
      signals.push({ id: `tar-${t.id}`, clientId: t.crm_client_id ?? "", clientName: nome, clientColor: colorOf(t.crm_client_id),
        domain: "relacionamento", urgency: atrasada ? "hi" : "mid", priority: atrasada ? 80 : 65, group: atrasada ? "agora" : "hoje", filtro: "agenda", kind: "tarefa",
        title: atrasada ? `Tarefa atrasada: ${t.title}` : `Tarefa: ${t.title}`,
        sub: atrasada ? `era pra ${dataBR(t.due_date)}` : (hhmm(t.due_time) ? `hoje às ${hhmm(t.due_time)}` : "hoje"),
        hora: atrasada ? null : hhmm(t.due_time), actionLabel: "Abrir", to: `/socialmidia/agenda?tarefa=${t.id}` });
    }
    // 8) Quem é parceira e também opera: as demandas dela, numa linha.
    if (souParceiro && fila.length > 0) {
      const ordenada = [...fila].sort((a, b) => (a.prazo_producao ?? "9999").localeCompare(b.prazo_producao ?? "9999"));
      const prox = ordenada[0]?.prazo_producao;
      const atr = fila.filter((f) => f.prazo_producao && f.prazo_producao < todayStr).length;
      signals.push({ id: "parceira", clientId: "", clientName: "", clientColor: null,
        domain: "prazo", urgency: atr ? "hi" : "mid", priority: 10, group: "parceira", filtro: "equipe", kind: "parceira",
        title: fila.length === 1 ? "1 peça pra entregar" : `${fila.length} peças pra entregar`,
        sub: atr ? `${atr} ${atr === 1 ? "atrasada" : "atrasadas"}` : prox ? (prox === todayStr ? "a próxima vence hoje" : `a próxima vence ${dataBR(prox)}`) : "sem prazo marcado",
        actionLabel: "Minhas demandas", to: "/socialmidia/demandas" });
    }

    signals.sort((a, b) => b.priority - a.priority);
    // saúde: pior primeiro (vermelho, amarelo, verde)
    const rank = (l: HealthLevel) => (l === "r" ? 0 : l === "y" ? 1 : 2);
    health.sort((a, b) => rank(a.level) - rank(b.level) || a.name.localeCompare(b.name));

    const operacao = signals.filter((s) => s.group !== "parceira");
    const counts = {
      total: operacao.length,
      red: operacao.filter((s) => s.group === "agora").length,
      yellow: operacao.filter((s) => s.group === "hoje").length,
    };
    return { signals, health, counts };
  }, [crmClients, allPosts, extClients, finRecords, praRevisar, atrasadas, captures, tasks, souParceiro, fila]);
}
