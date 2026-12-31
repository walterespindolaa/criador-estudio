import { createClient } from "npm:@supabase/supabase-js@2";
import {
  blocoDoPagamento, chaveDoAviso, diaNoFuso, diasSemAbrir, etapaDaVolta, etapaDoTeste, papelDaConta,
  textoDaVolta, textoDoPagamento, textoDoResumoDaSemana, textoDoTeste, type DadosDaVolta,
} from "../_shared/avisos-regras.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // Só o agendador (cron) chama, com o segredo interno.
    const secret = req.headers.get("x-internal-secret");
    if (!secret || secret !== Deno.env.get("INTERNAL_PUSH_SECRET")) return json({ error: "unauthorized" }, 401);

    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const dayMs = 86400000;
    const now = Date.now();
    const iso = (ms: number) => new Date(ms).toISOString();
    /* 1) VOLTA EM TRÊS ETAPAS (Walter, 29/12/2026). Era um aviso só, aos 5 dias
          ("Sentimos sua falta!"), igual pra todo mundo. Agora 3, 7 e 14 dias
          sem abrir, um texto por etapa e por papel, dizendo o que fazer, e
          para aí. Regras e textos em _shared/avisos-regras.ts.
          Quem pediu pra não receber e-mail de retorno (reengajamento = false)
          também não recebe estes. "Meu perfil" (perfil_de) não é conta.
       2) Acesso vencendo (~3 dias antes). */
    const [goneRes, expRes] = await Promise.all([
      svc.from("profiles").select("id, account_type, last_seen_at, notification_prefs, perfil_de")
        .gte("last_seen_at", iso(now - 16 * dayMs)).lte("last_seen_at", iso(now - 3 * dayMs)),
      svc.from("profiles").select("id, access_expires_at")
        .gte("access_expires_at", iso(now + 2 * dayMs)).lte("access_expires_at", iso(now + 3 * dayMs)),
    ]);
    type Sumido = { id: string; account_type: string | null; last_seen_at: string; notification_prefs: Record<string, unknown> | null; perfil_de: string | null };
    const sumidos = ((goneRes.data ?? []) as Sumido[])
      .filter((p) => !p.perfil_de && p.notification_prefs?.reengajamento !== false)
      .map((p) => ({ ...p, etapa: etapaDaVolta(diasSemAbrir(p.last_seen_at, now)) }))
      .filter((p) => p.etapa !== null);
    const goneIds = sumidos.map((p) => p.id);
    const expLista = (expRes.data ?? []) as { id: string; access_expires_at: string }[];
    const expIds = expLista.map((p) => p.id);

    // Dedup: não repetir quem já recebeu esse tipo nas últimas 48h (caso o cron rode 2x).
    const candidates = [...new Set([...goneIds, ...expIds])];
    const already = new Set<string>();
    if (candidates.length) {
      const { data: recent } = await svc.from("notifications")
        .select("user_id, type")
        .in("user_id", candidates)
        .in("type", ["volte", "acesso_vencendo"])
        .gte("created_at", iso(now - 2 * dayMs));
      for (const r of (recent ?? []) as { user_id: string; type: string }[]) already.add(`${r.user_id}:${r.type}`);
    }

    const rows: Record<string, unknown>[] = [];

    // O que espera cada um na etapa de 3 dias: o aviso cita o número quando tem.
    const dadosDaVolta = new Map<string, DadosDaVolta>();
    const etapa3 = sumidos.filter((p) => p.etapa === 3 && !already.has(`${p.id}:volte`)).map((p) => p.id);
    if (etapa3.length) {
      try {
        const [meus, delegadas] = await Promise.all([
          svc.from("posts").select("user_id, status, external_client_id, approval_status")
            .in("user_id", etapa3).is("deleted_at", null).in("status", ["editando", "agendado"]),
          svc.from("posts").select("assignee_id")
            .in("assignee_id", etapa3).is("deleted_at", null).in("producao_status", ["aguardando", "em_producao", "ajuste"]),
        ]);
        const pega = (id: string) => dadosDaVolta.get(id) ?? dadosDaVolta.set(id, {}).get(id)!;
        for (const p of (meus.data ?? []) as { user_id: string; status: string; external_client_id: string | null; approval_status: string | null }[]) {
          const d = pega(p.user_id);
          if (!p.external_client_id) d.prontos = (d.prontos ?? 0) + 1;
          else if (p.status === "editando" && (!p.approval_status || p.approval_status === "pendente")) d.aprovacoes = (d.aprovacoes ?? 0) + 1;
        }
        for (const p of (delegadas.data ?? []) as { assignee_id: string }[]) {
          const d = pega(p.assignee_id); d.demandas = (d.demandas ?? 0) + 1;
        }
      } catch (e) {
        // Sem os números o aviso sai com o texto geral da etapa.
        console.error("[daily-notifications] dados da volta:", e);
      }
    }
    for (const p of sumidos) {
      if (already.has(`${p.id}:volte`)) continue;
      const t = textoDaVolta(p.etapa!, papelDaConta(p.account_type), dadosDaVolta.get(p.id));
      rows.push({
        user_id: p.id, type: "volte", ...t,
        // Uma vez por etapa e por sumiço: se a pessoa volta e some de novo, a data muda.
        chave: chaveDoAviso("volte", p.etapa!, diaNoFuso(Date.parse(p.last_seen_at))),
      });
    }
    for (const p of expLista) {
      if (already.has(`${p.id}:acesso_vencendo`)) continue;
      rows.push({
        user_id: p.id, type: "acesso_vencendo", title: "Seu acesso vence em 3 dias",
        description: "Renove pra seguir com seus conteúdos e com a Cria IA.", link: "/app/configuracoes",
        chave: chaveDoAviso("acesso_vencendo", diaNoFuso(Date.parse(p.access_expires_at))),
      });
    }

    /* ── TESTE ACABANDO E PAGAMENTO RECUSADO (Walter, 29/12/2026). O teste de 7
       dias só avisava por e-mail; no aparelho não chegava nada. Agora: dia 5
       (faltam até 2 dias) e dia 7 (último dia), só pra quem ainda não assinou.
       Cartão recusado (past_due): avisa no dia e de novo a cada 3 dias. ── */
    try {
      const [emTeste, recusados] = await Promise.all([
        svc.from("profiles").select("id, account_type, trial_ends_at, plan, subscription_status, perfil_de")
          .gt("trial_ends_at", iso(now)).lte("trial_ends_at", iso(now + 2 * dayMs)),
        svc.from("profiles").select("id, account_type, perfil_de").eq("subscription_status", "past_due"),
      ]);
      type EmTeste = { id: string; account_type: string | null; trial_ends_at: string; plan: string | null; subscription_status: string | null; perfil_de: string | null };
      const teste = ((emTeste.data ?? []) as EmTeste[])
        .filter((p) => !p.perfil_de && p.subscription_status !== "active" && (p.plan ?? "trial") === "trial");
      const pag = ((recusados.data ?? []) as { id: string; account_type: string | null; perfil_de: string | null }[]).filter((p) => !p.perfil_de);
      const quem = [...new Set([...teste.map((p) => p.id), ...pag.map((p) => p.id)])];
      const jaFoi = new Set<string>();
      if (quem.length) {
        // Trava pra quando a coluna chave ainda não existe: tipo repetido em 20h (teste) ou 3 dias (pagamento).
        const { data: rec } = await svc.from("notifications").select("user_id, type, created_at")
          .in("user_id", quem).in("type", ["teste_acabando", "pagamento_falhou"]).gte("created_at", iso(now - 3 * dayMs));
        for (const r of (rec ?? []) as { user_id: string; type: string; created_at: string }[]) {
          if (r.type === "pagamento_falhou" || Date.parse(r.created_at) > now - 20 * 60 * 60 * 1000) jaFoi.add(`${r.user_id}:${r.type}`);
        }
      }
      for (const p of teste) {
        const etapa = etapaDoTeste(p.trial_ends_at, now);
        if (!etapa || jaFoi.has(`${p.id}:teste_acabando`)) continue;
        rows.push({
          user_id: p.id, type: "teste_acabando", ...textoDoTeste(etapa, papelDaConta(p.account_type)),
          chave: chaveDoAviso("teste_acabando", etapa, diaNoFuso(Date.parse(p.trial_ends_at))),
        });
      }
      for (const p of pag) {
        if (jaFoi.has(`${p.id}:pagamento_falhou`)) continue;
        rows.push({
          user_id: p.id, type: "pagamento_falhou", ...textoDoPagamento(papelDaConta(p.account_type)),
          chave: chaveDoAviso("pagamento_falhou", blocoDoPagamento(now)),
        });
      }
    } catch (e) {
      // Falha aqui não pode derrubar os outros avisos do dia.
      console.error("[daily-notifications] teste e pagamento:", e);
    }

    // ── Aniversário de cliente: avisa o social mídia no dia (e 3 dias antes, pra dar tempo de preparar) ──
    const brNow = new Date(Date.now() - 3 * 60 * 60 * 1000); // UTC-3
    const mmdd = (d: Date) => `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const in3 = new Date(brNow); in3.setDate(in3.getDate() + 3);
    const alvos = new Map<string, "hoje" | "em3">([[mmdd(brNow), "hoje"], [mmdd(in3), "em3"]]);

    const { data: bdays } = await svc.from("crm_clients")
      .select("id, manager_id, name, birthday, status")
      .not("birthday", "is", null)
      .neq("status", "inativo")
      .is("deleted_at", null);

    // Não repete no mesmo dia.
    const { data: sentToday } = await svc.from("notifications")
      .select("user_id, link").eq("type", "aniversario_cliente").gte("created_at", iso(now - dayMs));
    const already2 = new Set((sentToday ?? []).map((r: { user_id: string; link: string }) => `${r.user_id}:${r.link}`));

    for (const c of (bdays ?? []) as { id: string; manager_id: string; name: string; birthday: string }[]) {
      const quando = alvos.get(c.birthday.slice(5)); // "MM-DD"
      if (!quando) continue;
      const link = `/socialmidia/criacrm/${c.id}`;
      if (already2.has(`${c.manager_id}:${link}`)) continue;
      rows.push({
        user_id: c.manager_id,
        type: "aniversario_cliente",
        title: quando === "hoje" ? `Hoje é aniversário de ${c.name}` : `${c.name} faz aniversário em 3 dias`,
        description: quando === "hoje" ? "Mande uma mensagem ou um post de parabéns." : "Dá tempo de preparar um conteúdo especial.",
        link,
      });
    }

    // ── Lembrete na véspera da captação: avisa a social mídia (o manager dono) no
    //    dia ANTERIOR. Uma notificação AGREGADA por manager/dia (menos spam que uma
    //    por captação), com a lista das captações de amanhã. Só captações agendadas
    //    (não canceladas, não concluídas). Dedupe: uma por manager por dia. ──────────
    const fmtBR = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    });
    // "Amanhã" no fuso BR: soma 24h ao agora e formata no fuso (o Brasil não tem mais
    // horário de verão, então o deslocamento de 24h é seguro pra achar o dia seguinte).
    const amanhaBR = fmtBR.format(new Date(now + dayMs));

    const { data: capsAmanha } = await svc.from("agenda_captures")
      .select("id, manager_id, crm_client_id, client_name, capture_time, location")
      .eq("capture_date", amanhaBR)
      .eq("status", "agendada");

    const capsList = (capsAmanha ?? []) as {
      id: string; manager_id: string; crm_client_id: string | null;
      client_name: string | null; capture_time: string | null; location: string | null;
    }[];

    if (capsList.length) {
      // Nome do cliente: display_name (apelido do gestor) > name; senão o client_name livre.
      const crmIds = [...new Set(capsList.map((c) => c.crm_client_id).filter((x): x is string => !!x))];
      const nomeById = new Map<string, string>();
      if (crmIds.length) {
        const { data: crm } = await svc.from("crm_clients").select("id, name, display_name").in("id", crmIds);
        for (const c of (crm ?? []) as { id: string; name: string | null; display_name: string | null }[]) {
          nomeById.set(c.id, c.display_name?.trim() || c.name?.trim() || "Cliente");
        }
      }
      const nomeDe = (c: { crm_client_id: string | null; client_name: string | null }) =>
        (c.crm_client_id ? nomeById.get(c.crm_client_id) : null) || c.client_name?.trim() || "Cliente";

      // Agrupa por manager (uma notificação por social mídia, agregando o dia).
      const porManager = new Map<string, typeof capsList>();
      for (const c of capsList) {
        (porManager.get(c.manager_id) ?? porManager.set(c.manager_id, []).get(c.manager_id)!).push(c);
      }

      // Dedupe por dia: não repete a véspera pro mesmo manager (caso o cron rode 2x).
      const managerIds = [...porManager.keys()];
      const { data: sentVespera } = await svc.from("notifications")
        .select("user_id").eq("type", "captacao_amanha")
        .in("user_id", managerIds).gte("created_at", iso(now - dayMs));
      const jaAvisado = new Set((sentVespera ?? []).map((r: { user_id: string }) => r.user_id));

      const hora = (t: string | null) => (t ? t.slice(0, 5) : null);
      for (const [managerId, caps] of porManager) {
        if (jaAvisado.has(managerId)) continue;
        caps.sort((a, b) => (a.capture_time ?? "99:99").localeCompare(b.capture_time ?? "99:99"));
        let title: string;
        let description: string;
        if (caps.length === 1) {
          const c = caps[0];
          const h = hora(c.capture_time);
          const partes = [nomeDe(c)];
          if (h) partes.push(`às ${h}`);
          if (c.location?.trim()) partes.push(`em ${c.location.trim()}`);
          title = "Amanhã você tem captação";
          description = `${partes.join(" ")}. Roteiro pronto?`;
        } else {
          title = `Amanhã: ${caps.length} captações`;
          description = `${caps.map((c) => {
            const h = hora(c.capture_time);
            return `${nomeDe(c)}${h ? ` (${h})` : ""}`;
          }).join(", ")}. Roteiros prontos?`;
        }
        rows.push({ user_id: managerId, type: "captacao_amanha", title, description, link: "/socialmidia/captacao" });
      }
    }

    // ── RESUMO DO DIA (pente fino 04/09). A LP promete "post do dia, prazo
    //    chegando e resumo diário no celular", mas até aqui o lembrete de post
    //    só nascia quando a pessoa ABRIA o app (client-side). Quem não abria,
    //    nunca era lembrado: o oposto do prometido. Agora o robô monta, por
    //    usuário, UMA notificação de manhã com: posts agendados pra hoje,
    //    tarefas vencendo hoje (ou atrasadas) e, pra social mídia, posts de
    //    clientes esperando aprovação. Uma por pessoa por dia (dedupe). ──────
    const hojeBR = fmtBR.format(new Date(now));
    /* POR PAPEL (Walter, 29/11/2026). A social mídia recebia o resumo com
       links do criador (/app/...) e as tarefas da tabela do criador (tasks),
       que ela não usa: as dela moram em crm_tasks. Agora a manager lê
       crm_tasks e vai pra /socialmidia; o prestador vai pra /demandas. */
    const [postsHoje, tarefasHoje, tarefasCrm, aprovPend] = await Promise.all([
      svc.from("posts").select("id, user_id, title, status, external_client_id")
        .eq("scheduled_date", hojeBR).is("deleted_at", null)
        .not("status", "in", "(publicado)"),
      svc.from("tasks").select("user_id, title, due_date")
        .lte("due_date", hojeBR).neq("status", "concluida").neq("status", "done"),
      svc.from("crm_tasks").select("manager_id, title, due_date")
        .lte("due_date", hojeBR).neq("status", "concluida"),
      // Posts em "Pronto" com cliente externo e aprovação pendente: cobra a social mídia.
      svc.from("posts").select("user_id, title")
        .eq("status", "editando").is("deleted_at", null)
        .not("external_client_id", "is", null)
        .or("approval_status.is.null,approval_status.eq.pendente"),
    ]);
    type Agg = { posts: string[]; postIds: string[]; postClientes: (string | null)[]; tarefas: string[]; atrasadas: number; aprov: number };
    const porUser = new Map<string, Agg>();
    const pega = (id: string) => porUser.get(id) ?? porUser.set(id, { posts: [], postIds: [], postClientes: [], tarefas: [], atrasadas: 0, aprov: 0 }).get(id)!;
    for (const p of (postsHoje.data ?? []) as { id: string; user_id: string; title: string; external_client_id: string | null }[]) {
      const a = pega(p.user_id); a.posts.push(p.title); a.postIds.push(p.id); a.postClientes.push(p.external_client_id);
    }
    for (const p of (aprovPend.data ?? []) as { user_id: string }[]) pega(p.user_id).aprov++;

    // Papel de cada um: decide de qual tabela vêm as tarefas e pra onde o link aponta.
    const papelDe = new Map<string, string | null>();
    {
      const candidatos = [...new Set([
        ...porUser.keys(),
        ...((tarefasHoje.data ?? []) as { user_id: string }[]).map((t) => t.user_id),
        ...((tarefasCrm.data ?? []) as { manager_id: string }[]).map((t) => t.manager_id),
      ])];
      for (let i = 0; i < candidatos.length; i += 500) {
        const { data: perfis } = await svc.from("profiles").select("id, account_type").in("id", candidatos.slice(i, i + 500));
        for (const p of (perfis ?? []) as { id: string; account_type: string | null }[]) papelDe.set(p.id, p.account_type);
      }
    }
    const ehManager = (id: string) => papelDe.get(id) === "manager";
    for (const t of (tarefasHoje.data ?? []) as { user_id: string; title: string; due_date: string }[]) {
      if (ehManager(t.user_id)) continue; // a manager trabalha nas tarefas do CRM
      const a = pega(t.user_id);
      if (t.due_date === hojeBR) a.tarefas.push(t.title); else a.atrasadas++;
    }
    for (const t of (tarefasCrm.data ?? []) as { manager_id: string; title: string; due_date: string }[]) {
      if (!ehManager(t.manager_id)) continue;
      const a = pega(t.manager_id);
      if (t.due_date === hojeBR) a.tarefas.push(t.title); else a.atrasadas++;
    }

    if (porUser.size) {
      const ids = [...porUser.keys()];
      const { data: jaResumo } = await svc.from("notifications")
        .select("user_id").eq("type", "resumo_dia")
        .in("user_id", ids).gte("created_at", iso(now - 20 * 60 * 60 * 1000));
      const jaTem = new Set((jaResumo ?? []).map((r: { user_id: string }) => r.user_id));
      // Post único da social mídia abre direto na ficha do cliente.
      const ecIds = [...new Set([...porUser.values()].flatMap((a) => a.postClientes).filter((x): x is string => !!x))];
      const crmDoEc = new Map<string, string>();
      if (ecIds.length) {
        const { data: ecs } = await svc.from("external_clients").select("id, crm_client_id").in("id", ecIds);
        for (const e of (ecs ?? []) as { id: string; crm_client_id: string | null }[]) if (e.crm_client_id) crmDoEc.set(e.id, e.crm_client_id);
      }
      const linkDoResumo = (uid: string, a: Agg) => {
        const papel = papelDe.get(uid);
        if (papel === "parceiro") return "/socialmidia/demandas";
        if (papel === "manager") {
          if (a.posts.length === 1) {
            const crm = a.postClientes[0] ? crmDoEc.get(a.postClientes[0]) : undefined;
            return crm ? `/socialmidia/clientes/${crm}/posts?post=${a.postIds[0]}` : "/socialmidia/criapost";
          }
          if (a.posts.length) return "/socialmidia/criapost";
          if (a.aprov) return "/socialmidia/aprovacoes";
          return "/socialmidia/criacrm/tarefas";
        }
        /* Um post só: abre direto nele (Walter, 26/11/2026). É o caso do 1º
           post que o onboarding marca pra amanhã. */
        return a.posts.length === 1 ? `/app/criando?post=${a.postIds[0]}` : a.posts.length ? "/app/criando" : a.aprov ? "/app/aprovacao" : "/app/tarefas";
      };
      const corta = (s: string, n = 42) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
      for (const [uid, a] of porUser) {
        if (jaTem.has(uid)) continue;
        const partes: string[] = [];
        if (a.posts.length === 1) partes.push(`post de hoje: "${corta(a.posts[0])}"`);
        else if (a.posts.length > 1) partes.push(`${a.posts.length} posts agendados pra hoje`);
        if (a.tarefas.length === 1) partes.push(`tarefa: "${corta(a.tarefas[0])}"`);
        else if (a.tarefas.length > 1) partes.push(`${a.tarefas.length} tarefas vencem hoje`);
        if (a.atrasadas) partes.push(`${a.atrasadas} tarefa${a.atrasadas > 1 ? "s" : ""} atrasada${a.atrasadas > 1 ? "s" : ""}`);
        if (a.aprov) partes.push(`${a.aprov} post${a.aprov > 1 ? "s" : ""} esperando aprovação de cliente`);
        if (!partes.length) continue;
        const title = a.posts.length
          ? "Seu dia no CRIA: tem post pra sair hoje"
          : a.aprov ? "Seu dia no CRIA: aprovação pendente" : "Seu dia no CRIA";
        const descricao = partes.join(" · ");
        rows.push({
          user_id: uid, type: "resumo_dia", title,
          description: descricao.charAt(0).toUpperCase() + descricao.slice(1) + ".",
          link: linkDoResumo(uid, a),
        });
      }
    }

    // ── PRAZO CHEGANDO (criador): post agendado pra AMANHÃ que ainda não está
    //    pronto (status antes de editando/agendado/publicado). Uma por pessoa/dia. ──
    const { data: postsAmanha } = await svc.from("posts").select("user_id, title, status")
      .eq("scheduled_date", amanhaBR).is("deleted_at", null)
      .in("status", ["ideia", "planejamento", "roteiro", "producao", "produzindo"]);
    const amanhaPorUser = new Map<string, string[]>();
    for (const p of (postsAmanha ?? []) as { user_id: string; title: string }[]) {
      (amanhaPorUser.get(p.user_id) ?? amanhaPorUser.set(p.user_id, []).get(p.user_id)!).push(p.title);
    }
    if (amanhaPorUser.size) {
      const ids = [...amanhaPorUser.keys()];
      const { data: jaPrazo } = await svc.from("notifications").select("user_id")
        .eq("type", "prazo_amanha").in("user_id", ids).gte("created_at", iso(now - 20 * 60 * 60 * 1000));
      const jaTem = new Set((jaPrazo ?? []).map((r: { user_id: string }) => r.user_id));
      for (const [uid, titulos] of amanhaPorUser) {
        if (jaTem.has(uid)) continue;
        rows.push({
          user_id: uid, type: "prazo_amanha",
          title: titulos.length === 1 ? "Amanhã sai um post que ainda não está pronto" : `Amanhã saem ${titulos.length} posts que ainda não estão prontos`,
          description: titulos.length === 1 ? `"${titulos[0].slice(0, 60)}". Dá tempo de fechar hoje.` : `${titulos.slice(0, 3).map((t) => `"${t.slice(0, 32)}"`).join(", ")}. Dá tempo de fechar hoje.`,
          link: "/app/criando",
        });
      }
    }

    // ── PRAZO DO PARCEIRO (Cria Parceiros, fase 3): demanda que vence hoje ou
    //    amanhã e ainda não foi entregue avisa o parceiro. Uma por pessoa/dia. ──
    /* Peça na conta do cliente (agencia_id, 19/10/2026): o dono do post é o
       cliente e o vínculo do prestador é com a agência. Conferir user_id:assignee_id
       pulava essas peças (Walter, 29/11/2026). */
    const { data: demandasPerto } = await svc.from("posts").select("id, user_id, agencia_id, assignee_id, title, prazo_producao")
      .not("assignee_id", "is", null).is("deleted_at", null)
      .in("producao_status", ["aguardando", "em_producao", "ajuste"])
      .in("prazo_producao", [hojeBR, amanhaBR]);
    // Parceiro desligado da agência (vínculo removido/pausado) não pode
    // continuar recebendo cobrança de prazo de post que ele nem vê mais
    // (auditoria 07/09). Só conta o par agência+parceiro com vínculo ativo.
    const vinculosAtivos = new Set<string>();
    if (demandasPerto?.length) {
      const { data: vinc } = await svc.from("manager_members").select("manager_id, member_id")
        .eq("status", "ativo").in("member_id", [...new Set((demandasPerto as { assignee_id: string }[]).map((d) => d.assignee_id))]);
      for (const v of (vinc ?? []) as { manager_id: string; member_id: string }[]) vinculosAtivos.add(`${v.manager_id}:${v.member_id}`);
    }
    const porParceiro = new Map<string, { hoje: string[]; amanha: string[]; ids: string[] }>();
    for (const d of (demandasPerto ?? []) as { id: string; user_id: string; agencia_id: string | null; assignee_id: string; title: string; prazo_producao: string }[]) {
      if (!vinculosAtivos.has(`${d.agencia_id ?? d.user_id}:${d.assignee_id}`)) continue;
      const a = porParceiro.get(d.assignee_id) ?? porParceiro.set(d.assignee_id, { hoje: [], amanha: [], ids: [] }).get(d.assignee_id)!;
      (d.prazo_producao === hojeBR ? a.hoje : a.amanha).push(d.title);
      a.ids.push(d.id);
    }
    if (porParceiro.size) {
      const ids = [...porParceiro.keys()];
      const { data: jaParc } = await svc.from("notifications").select("user_id")
        .eq("type", "demanda_prazo_amanha").in("user_id", ids).gte("created_at", iso(now - 20 * 60 * 60 * 1000));
      const jaTem = new Set((jaParc ?? []).map((r: { user_id: string }) => r.user_id));
      for (const [uid, a] of porParceiro) {
        if (jaTem.has(uid)) continue;
        const partes: string[] = [];
        if (a.hoje.length) partes.push(a.hoje.length === 1 ? `vence HOJE: "${a.hoje[0].slice(0, 40)}"` : `${a.hoje.length} vencem hoje`);
        if (a.amanha.length) partes.push(a.amanha.length === 1 ? `amanhã: "${a.amanha[0].slice(0, 40)}"` : `${a.amanha.length} vencem amanhã`);
        rows.push({
          user_id: uid, type: "demanda_prazo_amanha",
          // Walter, 29/12/2026: título de aviso sem emoji, como o resto dos avisos.
          title: a.hoje.length ? "Entrega vence hoje" : "Entrega vence amanhã",
          description: partes.join(" · ") + ".",
          // Uma peça só: abre ela. Várias: a fila.
          link: a.ids.length === 1 ? `/socialmidia/demandas?post=${a.ids[0]}` : "/socialmidia/demandas",
        });
      }
    }

    // ── ATRASO DO PARCEIRO -> A AGÊNCIA (14/09/2026) ──────────────────────
    // O parceiro era cobrado do prazo todo dia e a agência não ficava sabendo
    // de nada. Ela descobria o atraso quando o cliente perguntava do post, que
    // é tarde demais pra remanejar. Agora a dona do post recebe o resumo do que
    // passou do prazo e ainda não foi entregue, uma vez por dia.
    const { data: atrasadas } = await svc.from("posts")
      .select("id, user_id, agencia_id, assignee_id, title, prazo_producao")
      .not("assignee_id", "is", null).is("deleted_at", null)
      .in("producao_status", ["aguardando", "em_producao", "ajuste"])
      .lt("prazo_producao", hojeBR);
    if (atrasadas?.length) {
      // Mesmo cuidado do bloco de cima: vínculo desfeito não gera cobrança.
      const { data: vincA } = await svc.from("manager_members").select("manager_id, member_id, name")
        .eq("status", "ativo")
        .in("member_id", [...new Set((atrasadas as { assignee_id: string }[]).map((d) => d.assignee_id))]);
      const nomePor = new Map<string, string>();
      const ativos = new Set<string>();
      for (const v of (vincA ?? []) as { manager_id: string; member_id: string; name: string | null }[]) {
        ativos.add(`${v.manager_id}:${v.member_id}`);
        if (v.name) nomePor.set(`${v.manager_id}:${v.member_id}`, v.name);
      }
      const porAgencia = new Map<string, { id: string; titulo: string; quem: string; dias: number }[]>();
      for (const d of (atrasadas ?? []) as { id: string; user_id: string; agencia_id: string | null; assignee_id: string; title: string; prazo_producao: string }[]) {
        // A cobrança vai pra agência que delegou, mesmo com a peça na conta do cliente.
        const agencia = d.agencia_id ?? d.user_id;
        const chave = `${agencia}:${d.assignee_id}`;
        if (!ativos.has(chave)) continue;
        const dias = Math.round(
          (Date.parse(`${hojeBR}T00:00:00Z`) - Date.parse(`${d.prazo_producao}T00:00:00Z`)) / dayMs);
        const lista = porAgencia.get(agencia) ?? [];
        lista.push({ id: d.id, titulo: d.title, quem: (nomePor.get(chave) ?? "Parceiro").split(" ")[0], dias });
        porAgencia.set(agencia, lista);
      }
      if (porAgencia.size) {
        const donos = [...porAgencia.keys()];
        const { data: jaAtraso } = await svc.from("notifications").select("user_id")
          .eq("type", "demanda_atrasada").in("user_id", donos).gte("created_at", iso(now - 20 * 60 * 60 * 1000));
        const jaAvisado = new Set((jaAtraso ?? []).map((r: { user_id: string }) => r.user_id));
        for (const [uid, itens] of porAgencia) {
          if (jaAvisado.has(uid)) continue;
          // A mais atrasada primeiro: é a que precisa de decisão hoje.
          itens.sort((a, b) => b.dias - a.dias);
          const p = itens[0];
          const resto = itens.length - 1;
          rows.push({
            user_id: uid, type: "demanda_atrasada",
            title: itens.length === 1
              ? `Entrega atrasada: ${p.titulo.slice(0, 40)}`
              : `${itens.length} entregas atrasadas com parceiros`,
            description: `${p.quem} está ${p.dias} dia${p.dias === 1 ? "" : "s"} além do prazo em "${p.titulo.slice(0, 40)}"`
              + (resto > 0 ? ` e mais ${resto}.` : ".") + " Cobre ou remaneje antes do cliente perguntar.",
            link: itens.length === 1 ? `/socialmidia/equipe/producao?post=${p.id}` : "/socialmidia/equipe/producao",
          });
        }
      }
    }

    // ── RESUMO SEMANAL DO INSTAGRAM (segunda-feira): seguidores ganhos, alcance
    //    da semana e o post que mais rendeu. Só pra quem tem a conta própria
    //    conectada e com sync recente. ──
    const diaSemanaBR = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short" }).format(new Date(now));
    if (diaSemanaBR === "Mon") {
      const semana = fmtBR.format(new Date(now - 7 * dayMs));
      const { data: conns } = await svc.from("social_connections").select("user_id")
        .eq("provider", "instagram").is("crm_client_id", null);
      const donos = [...new Set(((conns ?? []) as { user_id: string }[]).map((c) => c.user_id))];
      if (donos.length) {
        const [metricas, midias, jaSemana] = await Promise.all([
          svc.from("social_metrics_daily").select("user_id, date, followers, reach")
            .eq("provider", "instagram").is("crm_client_id", null).in("user_id", donos).gte("date", semana).order("date"),
          svc.from("social_insights").select("user_id, caption, metrics, posted_at")
            .eq("provider", "instagram").eq("object_type", "media").is("crm_client_id", null)
            .in("user_id", donos).gte("posted_at", `${semana}T00:00:00Z`),
          svc.from("notifications").select("user_id").eq("type", "resumo_semana_ig")
            .in("user_id", donos).gte("created_at", iso(now - 5 * dayMs)),
        ]);
        const jaTem = new Set((jaSemana.data ?? []).map((r: { user_id: string }) => r.user_id));
        type M = { user_id: string; date: string; followers: number | null; reach: number | null };
        const porDono = new Map<string, M[]>();
        for (const m of (metricas.data ?? []) as M[]) (porDono.get(m.user_id) ?? porDono.set(m.user_id, []).get(m.user_id)!).push(m);
        type Md = { user_id: string; caption: string | null; metrics: Record<string, number> | null };
        const topPorDono = new Map<string, Md>();
        for (const md of (midias.data ?? []) as Md[]) {
          const atual = topPorDono.get(md.user_id);
          if (!atual || (md.metrics?.reach ?? 0) > (atual.metrics?.reach ?? 0)) topPorDono.set(md.user_id, md);
        }
        const fmtN = (n: number) => n.toLocaleString("pt-BR");
        for (const uid of donos) {
          if (jaTem.has(uid)) continue;
          const ms = porDono.get(uid) ?? [];
          if (ms.length < 2) continue; // sem sync suficiente na semana, sem resumo
          const comSeg = ms.filter((m) => typeof m.followers === "number");
          const delta = comSeg.length >= 2 ? (comSeg[comSeg.length - 1].followers! - comSeg[0].followers!) : null;
          const alcance = ms.reduce((s, m) => s + (m.reach ?? 0), 0);
          const top = topPorDono.get(uid);
          const partes: string[] = [];
          if (delta !== null) partes.push(delta >= 0 ? `+${fmtN(delta)} seguidores` : `${fmtN(delta)} seguidores`);
          if (alcance > 0) partes.push(`${fmtN(alcance)} de alcance`);
          if (top) partes.push(`melhor post: "${(top.caption ?? "sem legenda").replace(/\s+/g, " ").slice(0, 40)}" (${fmtN(top.metrics?.reach ?? 0)} alcance)`);
          if (!partes.length) continue;
          rows.push({
            user_id: uid, type: "resumo_semana_ig",
            title: "Sua semana no Instagram",
            description: partes.join(" · ") + ".",
            link: "/app/insights",
          });
        }
      }
    }

    /* ── RESUMO DA SEMANA (Walter, 29/12/2026). O resumo de segunda só existia
       pra quem ligou o Instagram (48 pessoas). Quem não ligou não recebia
       nenhum retrato da semana. Agora, segunda de manhã, criador e social
       mídia que abriram o app nos últimos 14 dias recebem o que saiu na semana
       passada e o que já está marcado pra esta. Quem já recebeu o resumo do
       Instagram nesta rodada não recebe os dois. Semana vazia não gera aviso. ── */
    if (diaSemanaBR === "Mon") {
      try {
        const comIg = new Set(rows.filter((r) => r.type === "resumo_semana_ig").map((r) => String(r.user_id)));
        const { data: ativos } = await svc.from("profiles").select("id, account_type")
          .eq("onboarding_completed", true).is("perfil_de", null)
          .gte("last_seen_at", iso(now - 14 * dayMs));
        const alvo = ((ativos ?? []) as { id: string; account_type: string | null }[])
          .filter((p) => p.account_type !== "parceiro" && !comIg.has(p.id));
        if (alvo.length) {
          const ids = alvo.map((p) => p.id);
          const semanaPassada = fmtBR.format(new Date(now - 7 * dayMs));
          const fimDaSemana = fmtBR.format(new Date(now + 6 * dayMs));
          const [sairam, marcados, jaResumo] = await Promise.all([
            svc.from("posts").select("user_id").in("user_id", ids).is("deleted_at", null).eq("status", "publicado")
              .gte("published_at", `${semanaPassada}T03:00:00Z`).lt("published_at", `${hojeBR}T03:00:00Z`),
            svc.from("posts").select("user_id").in("user_id", ids).is("deleted_at", null).neq("status", "publicado")
              .gte("scheduled_date", hojeBR).lte("scheduled_date", fimDaSemana),
            svc.from("notifications").select("user_id").eq("type", "resumo_semana")
              .in("user_id", ids).gte("created_at", iso(now - 5 * dayMs)),
          ]);
          const conta = (linhas: { user_id: string }[] | null) => {
            const m = new Map<string, number>();
            for (const r of linhas ?? []) m.set(r.user_id, (m.get(r.user_id) ?? 0) + 1);
            return m;
          };
          const nSairam = conta(sairam.data as { user_id: string }[] | null);
          const nMarcados = conta(marcados.data as { user_id: string }[] | null);
          const nAprov = conta(aprovPend.data as { user_id: string }[] | null);
          const jaTem = new Set((jaResumo.data ?? []).map((r: { user_id: string }) => r.user_id));
          for (const p of alvo) {
            if (jaTem.has(p.id)) continue;
            const papel = papelDaConta(p.account_type);
            const t = textoDoResumoDaSemana(papel, {
              publicados: nSairam.get(p.id) ?? 0, marcados: nMarcados.get(p.id) ?? 0,
              aprovacoes: papel === "social" ? (nAprov.get(p.id) ?? 0) : 0,
            });
            if (!t) continue;
            rows.push({ user_id: p.id, type: "resumo_semana", ...t });
          }
        }
      } catch (e) {
        // Falha aqui não pode derrubar os outros avisos do dia.
        console.error("[daily-notifications] resumo_semana:", e);
      }
    }

    // ── CLIENTE ATRASADO (Caixa) e RENOVAÇÃO/REAJUSTE (CRM). A LP da social
    //    mídia promete "aviso de cliente atrasado e de reajuste na hora de
    //    renovar" e nenhum dos dois existia (pente fino 04/09).
    //    Atrasado: entrada PJ ligada a cliente, pendente/atrasada, vencida.
    //    Uma por cliente a cada 7 dias (cobrar todo dia irrita, esquecer custa).
    //    Renovação: renewal_date em 15 dias e no dia, uma por cliente/semana. ──
    const semanaAtras = iso(now - 7 * dayMs);
    const [vencidas, renovacoes] = await Promise.all([
      svc.from("fin_records").select("manager_id, crm_client_id, amount, date")
        .eq("type", "entrada").eq("context", "pj")
        .in("status", ["pendente", "atrasado"])
        .not("crm_client_id", "is", null)
        .lt("date", hojeBR),
      svc.from("crm_clients").select("id, manager_id, name, display_name, renewal_date, monthly_value")
        .not("renewal_date", "is", null).eq("status", "ativo").is("deleted_at", null),
    ]);

    const fmtBRL = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const dataBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

    // Atrasos agregados por cliente (várias parcelas do mesmo cliente = 1 aviso).
    type Atraso = { manager_id: string; total: number; maisAntiga: string; qtd: number };
    const atrasoPorCliente = new Map<string, Atraso>();
    for (const r of (vencidas.data ?? []) as { manager_id: string; crm_client_id: string; amount: number; date: string }[]) {
      const a = atrasoPorCliente.get(r.crm_client_id) ?? { manager_id: r.manager_id, total: 0, maisAntiga: r.date, qtd: 0 };
      a.total += Number(r.amount ?? 0); a.qtd++;
      if (r.date < a.maisAntiga) a.maisAntiga = r.date;
      atrasoPorCliente.set(r.crm_client_id, a);
    }
    const em15 = fmtBR.format(new Date(now + 15 * dayMs));
    let renovLista = ((renovacoes.data ?? []) as { id: string; manager_id: string; name: string | null; display_name: string | null; renewal_date: string; monthly_value: number | null }[])
      .filter((c) => c.renewal_date === hojeBR || c.renewal_date === em15);
    /* UM AVISO DE RENOVAÇÃO POR CONTRATO (Walter, 31/12/2026). O cliente que
       tem contrato em vigor com data de fim já é avisado pelo robô do banco
       (contratos_avisar_vencimento: 30, 15, 3 dias e no dia, com chave única
       por contrato e por etapa). Este aviso aqui, pela renewal_date do
       cliente, saía junto e a pessoa recebia dois pelo mesmo vencimento.
       Com contrato datado, vale só o do contrato. Sem contrato datado, segue
       este. Se a consulta falhar, mantém o aviso (melhor dois que nenhum). */
    if (renovLista.length) {
      const { data: comContrato } = await svc.from("crm_contracts").select("crm_client_id")
        .eq("status", "fechado").not("end_date", "is", null).gte("end_date", hojeBR)
        .in("crm_client_id", renovLista.map((c) => c.id));
      const datados = new Set(((comContrato ?? []) as { crm_client_id: string | null }[]).map((c) => c.crm_client_id));
      renovLista = renovLista.filter((c) => !datados.has(c.id));
    }

    const idsClientes = [...new Set([...atrasoPorCliente.keys(), ...renovLista.map((c) => c.id)])];
    if (idsClientes.length) {
      const nomes = new Map<string, string>();
      const { data: cli } = await svc.from("crm_clients").select("id, name, display_name").in("id", idsClientes);
      for (const c of (cli ?? []) as { id: string; name: string | null; display_name: string | null }[]) {
        nomes.set(c.id, c.display_name?.trim() || c.name?.trim() || "Cliente");
      }
      // Dedupe pelo link (contém o id do cliente) nos últimos 7 dias.
      const { data: recentes } = await svc.from("notifications")
        .select("user_id, type, link").in("type", ["cliente_atrasado", "renovacao_cliente"])
        .gte("created_at", semanaAtras);
      const jaFoi = new Set((recentes ?? []).map((r: { user_id: string; type: string; link: string }) => `${r.user_id}:${r.type}:${r.link}`));

      for (const [clienteId, a] of atrasoPorCliente) {
        const link = `/socialmidia/criacrm/${clienteId}`;
        if (jaFoi.has(`${a.manager_id}:cliente_atrasado:${link}`)) continue;
        const nome = nomes.get(clienteId) ?? "Cliente";
        rows.push({
          user_id: a.manager_id, type: "cliente_atrasado",
          title: `${nome} está com pagamento atrasado`,
          description: a.qtd === 1
            ? `${fmtBRL(a.total)} venceu em ${dataBR(a.maisAntiga)}. Vale um lembrete gentil.`
            : `${a.qtd} parcelas em aberto (${fmtBRL(a.total)}), a mais antiga de ${dataBR(a.maisAntiga)}.`,
          link,
        });
      }
      for (const c of renovLista) {
        const link = `/socialmidia/criacrm/${c.id}`;
        if (jaFoi.has(`${c.manager_id}:renovacao_cliente:${link}`)) continue;
        const nome = nomes.get(c.id) ?? c.name ?? "Cliente";
        const hoje = c.renewal_date === hojeBR;
        rows.push({
          user_id: c.manager_id, type: "renovacao_cliente",
          title: hoje ? `Hoje renova o contrato de ${nome}` : `${nome} renova em 15 dias`,
          description: (c.monthly_value ? `Valor atual ${fmtBRL(Number(c.monthly_value))}. ` : "")
            + (hoje ? "Confirme a renovação e o reajuste combinado." : "Hora de conversar sobre reajuste antes de renovar."),
          link,
        });
      }
    }

    // ── META DA SEMANA FICANDO PRA TRÁS (onboarding v3, 24/10/2026). O
    //    onboarding pergunta quantos posts por semana cabem na vida da pessoa e
    //    oferece "um empurrãozinho". Quinta e sábado de manhã, quem publicou
    //    menos que a meta recebe quantos faltam. Desliga em
    //    notification_prefs.meta_semana = false (onboarding ou Configurações).
    //    Só criador (não gestora, não Meu perfil) e só quem abriu o app nos
    //    últimos 14 dias: cobrar meta de quem sumiu é spam. ──
    if (diaSemanaBR === "Thu" || diaSemanaBR === "Sat") {
      const { data: criadores } = await svc.from("profiles")
        .select("id, weekly_goal, notification_prefs, account_type")
        .eq("onboarding_completed", true).is("perfil_de", null)
        .gte("last_seen_at", iso(now - 14 * dayMs)).gt("weekly_goal", 0);
      type Cr = { id: string; weekly_goal: number; notification_prefs: Record<string, unknown> | null; account_type: string | null };
      const alvo = ((criadores ?? []) as Cr[])
        .filter((c) => c.account_type !== "manager" && c.notification_prefs?.meta_semana !== false);
      if (alvo.length) {
        const ids = alvo.map((c) => c.id);
        // Segunda-feira 00:00 no fuso BR, em UTC (+3h).
        const dow = (new Date(now - 3 * 60 * 60 * 1000).getUTCDay() + 6) % 7; // 0 = segunda
        const segundaBR = fmtBR.format(new Date(now - dow * dayMs));
        const [pubs, jaMeta] = await Promise.all([
          svc.from("posts").select("user_id").eq("status", "publicado").is("deleted_at", null)
            .in("user_id", ids).gte("published_at", `${segundaBR}T03:00:00Z`),
          svc.from("notifications").select("user_id").eq("type", "meta_semana")
            .in("user_id", ids).gte("created_at", iso(now - 20 * 60 * 60 * 1000)),
        ]);
        const publicados = new Map<string, number>();
        for (const r of (pubs.data ?? []) as { user_id: string }[]) publicados.set(r.user_id, (publicados.get(r.user_id) ?? 0) + 1);
        const jaTem = new Set((jaMeta.data ?? []).map((r: { user_id: string }) => r.user_id));
        for (const c of alvo) {
          if (jaTem.has(c.id)) continue;
          const feitos = publicados.get(c.id) ?? 0;
          const faltam = c.weekly_goal - feitos;
          if (faltam <= 0) continue;
          const sabado = diaSemanaBR === "Sat";
          rows.push({
            user_id: c.id, type: "meta_semana",
            title: sabado
              ? `Último gás: falta${faltam > 1 ? "m" : ""} ${faltam} post${faltam > 1 ? "s" : ""} pra sua meta`
              : `Falta${faltam > 1 ? "m" : ""} ${faltam} post${faltam > 1 ? "s" : ""} pra sua meta da semana`,
            description: `Você combinou ${c.weekly_goal} por semana e publicou ${feitos}. Uma ideia do banco já resolve.`,
            link: "/app/criando",
          });
        }
      }
    }

    // ── LEMBRETE DE CRIAR NO DIA ESCOLHIDO ("O que travou?" > Faltou tempo,
    //    Walter, 27/11/2026). A pessoa escolhe um dia da semana e, nesse dia de
    //    manhã (este robô roda às 9h de Brasília), recebe um aviso pra criar.
    //    Guardado em profiles.notification_prefs.lembrete_criar_dia (0 =
    //    domingo ... 6 = sábado). Dedupe: um por pessoa a cada 20h. ──
    {
      const DIAS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const hojeDow = DIAS_EN.indexOf(diaSemanaBR);
      const { data: querLembrete } = await svc.from("profiles").select("id, notification_prefs")
        .not("notification_prefs->lembrete_criar_dia", "is", null);
      const alvos = ((querLembrete ?? []) as { id: string; notification_prefs: Record<string, unknown> | null }[])
        .filter((p) => Number(p.notification_prefs?.lembrete_criar_dia) === hojeDow)
        .map((p) => p.id);
      if (alvos.length) {
        const { data: jaLembrou } = await svc.from("notifications").select("user_id")
          .eq("type", "lembrete_criar").in("user_id", alvos).gte("created_at", iso(now - 20 * 60 * 60 * 1000));
        const jaTem = new Set((jaLembrou ?? []).map((r: { user_id: string }) => r.user_id));
        for (const uid of alvos) {
          if (jaTem.has(uid)) continue;
          rows.push({
            user_id: uid, type: "lembrete_criar",
            title: "Hoje é seu dia de criar",
            description: "Você combinou esse dia com a Cria. Um post de 5 minutos já conta pra sua sequência.",
            link: "/app/criando",
          });
        }
      }
    }

    // ── CRIA RADAR QUE AVISA (Walter, 29/11/2026; plano do Cria completo, fase 3).
    //    Bloco da sessão "social mídia", separado dos outros de propósito.
    //    Antes era preciso abrir o Radar pra ver as pesquisas. Toda segunda de
    //    manhã a social mídia recebe, por cliente, quantas pautas novas o Radar
    //    trouxe na última semana e ainda não viraram post. Pauta do Radar =
    //    source 'scrape' ou 'referencia' (a 'manual' é ideia dela mesma).
    //    O link abre as Ideias do cliente, onde cada pauta vira post num toque.
    //    Dedupe por cliente e semana: mesmo tipo e mesmo link nos últimos 6 dias. ──
    if (diaSemanaBR === "Mon") {
      try {
        const { data: pautas } = await svc.from("creative_ideas")
          .select("manager_id, crm_client_id")
          .in("source", ["scrape", "referencia"])
          .in("status", ["novo", "usar"])
          .not("crm_client_id", "is", null)
          .gte("created_at", iso(now - 7 * dayMs));
        const porCliente = new Map<string, { manager_id: string; n: number }>();
        for (const p of (pautas ?? []) as { manager_id: string; crm_client_id: string }[]) {
          const k = `${p.manager_id}:${p.crm_client_id}`;
          const a = porCliente.get(k) ?? { manager_id: p.manager_id, n: 0 };
          a.n += 1; porCliente.set(k, a);
        }
        if (porCliente.size) {
          const ids = [...new Set([...porCliente.keys()].map((k) => k.split(":")[1]))];
          const [cli, ja] = await Promise.all([
            svc.from("crm_clients").select("id, name, display_name, deleted_at").in("id", ids),
            svc.from("notifications").select("user_id, link").eq("type", "radar_pautas").gte("created_at", iso(now - 6 * dayMs)),
          ]);
          const nomes = new Map<string, string>();
          for (const c of (cli.data ?? []) as { id: string; name: string | null; display_name: string | null; deleted_at: string | null }[]) {
            if (!c.deleted_at) nomes.set(c.id, c.display_name?.trim() || c.name?.trim() || "seu cliente");
          }
          const jaFoiRadar = new Set((ja.data ?? []).map((r: { user_id: string; link: string }) => `${r.user_id}:${r.link}`));
          for (const [k, a] of porCliente) {
            const clienteId = k.split(":")[1];
            const nome = nomes.get(clienteId);
            if (!nome) continue; // cliente apagado
            const link = `/socialmidia/clientes/${clienteId}/ideias`;
            if (jaFoiRadar.has(`${a.manager_id}:${link}`)) continue;
            rows.push({
              user_id: a.manager_id, type: "radar_pautas",
              title: a.n === 1 ? `1 pauta nova do Radar pra ${nome}` : `${a.n} pautas novas do Radar pra ${nome}`,
              description: "Abra as ideias do cliente: cada pauta vira post num toque.",
              link,
            });
          }
        }
      } catch (e) {
        // Falha aqui não pode derrubar os outros avisos do dia.
        console.error("[daily-notifications] radar_pautas:", e);
      }
    }

    // Insert em lote (1 chamada), o trigger de push dispara por linha.
    // Checa o erro: sem isso, uma falha no insert passava batido e o cron
    // reportava "created:N" sem ter criado nada (e o heartbeat dizia ok:true).
    /* CHAVE ÚNICA (Walter, 29/12/2026). Cada aviso do robô leva uma chave: tipo,
       dia e destino. Com o índice único (migration 20261229000500), rodar duas
       vezes no mesmo dia não grava de novo, mesmo que as duas rodadas se
       cruzem. As travas por janela de horas acima continuam valendo.
       Se a coluna ainda não existe no banco, grava como antes, sem a chave. */
    if (rows.length) {
      const comChave = rows.map((r) => ({ ...r, chave: r.chave ?? chaveDoAviso(String(r.type), hojeBR, r.link as string | null) }));
      let { error: insErr } = await svc.from("notifications")
        .upsert(comChave, { onConflict: "user_id,chave", ignoreDuplicates: true });
      if (insErr && /chave|42703|42P10|PGRST204|no unique or exclusion constraint/i.test(`${insErr.code ?? ""} ${insErr.message ?? ""}`)) {
        console.warn("[daily-notifications] coluna chave ainda não existe, gravando sem ela:", insErr.message);
        const semChave = rows.map((r) => { const { chave: _fora, ...resto } = r; return resto; });
        ({ error: insErr } = await svc.from("notifications").insert(semChave));
      }
      if (insErr) {
        console.error("[daily-notifications] insert error:", insErr);
        await svc.from("cron_runs").upsert({ job: "daily-notifications", last_run_at: new Date().toISOString(), ok: false, detail: insErr.message }, { onConflict: "job" });
        return json({ ok: false, error: insErr.message }, 500);
      }
    }

    // Heartbeat de SUCESSO só depois do insert dar certo (honesto no admin).
    await svc.from("cron_runs").upsert({ job: "daily-notifications", last_run_at: new Date().toISOString(), ok: true, detail: null }, { onConflict: "job" });
    return json({ ok: true, created: rows.length });
  } catch (e) {
    console.error("[daily-notifications] error:", e);
    // Heartbeat de FALHA: registra que a rodada quebrou (visível no admin).
    try {
      const svc2 = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      await svc2.from("cron_runs").upsert({ job: "daily-notifications", last_run_at: new Date().toISOString(), ok: false, detail: String(e) }, { onConflict: "job" });
    } catch (_) { /* heartbeat é best-effort */ }
    return json({ error: "internal_error" }, 500);
  }
});
