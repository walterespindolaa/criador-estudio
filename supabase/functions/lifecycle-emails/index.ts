import { createClient } from "npm:@supabase/supabase-js@2";
import { enviarEmail, REMETENTE_PESSOAL, RESPOSTAS_PARA, type EmailCria } from "../_shared/enviar-email.ts";
import { emailCriakutVence, emailCriakutVenceu, emailCriakutVolta, type VitrineCriakut } from "../_shared/emails-criakut.ts";
import { registrarErro, mensagemDe } from "../_shared/log.ts";
import Stripe from "npm:stripe@14";
import { emailTesteD5, emailTesteD6, PRECO_TABELA } from "../_shared/emails-assinatura.ts";

/* ═══════════════════════════════════════════════════════════════════════════
   E-MAILS DO CICLO DE VIDA (pente fino 23/09/2026)

   Roda uma vez por dia (cron, mesmo segredo do daily-notifications). Cada
   envio fica em `emails_ciclo` (user_id, tipo, ref) com UNIQUE, então rodar
   duas vezes não manda duas vezes.

     boas_vindas        conta criada nas últimas 72 h, texto por persona
     trial_d2           trial acaba em ~2 dias e não tem assinatura ativa
     trial_d0           trial acabou ontem/hoje e não tem assinatura ativa
     aprovacao_parada   social mídia com posts aguardando o cliente há 3+ dias
     re_*               e-mails pra quem parou (30/10/2026), bloco 6 abaixo

   Falha em um e-mail não para os outros.

   E-MAIL VEM DO auth.users (conserto de 18/10/2026). profiles NÃO tem coluna
   email: o robô pedia profiles.email, a consulta voltava erro, o erro era
   ignorado e NENHUM e-mail saía desde o começo (emails_ciclo vazio, todos os
   contadores zerados). Agora o e-mail vem do RPC emails_para (só service
   role), e erro de consulta derruba a rodada e aparece no cron_runs.
   Meu perfil (perfil_de) não tem e-mail próprio: o aviso vai pra dona.
   ═══════════════════════════════════════════════════════════════════════════ */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type Perfil = {
  id: string; email: string | null; name: string | null; account_type: string | null;
  plan: string | null; subscription_status: string | null; trial_ends_at: string | null; created_at: string;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const secret = req.headers.get("x-internal-secret");
    if (!secret || secret !== Deno.env.get("INTERNAL_PUSH_SECRET")) return json({ error: "unauthorized" }, 401);

    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const APP = Deno.env.get("APP_URL") ?? "https://app.criasocialclub.com.br";
    const dayMs = 86400000;
    const now = Date.now();
    const iso = (ms: number) => new Date(ms).toISOString();
    const enviados = { boas_vindas: 0, trial_d2: 0, trial_d1: 0, trial_d0: 0, teste_d5: 0, teste_d6: 0, aprovacao_parada: 0 };

    // Já mandados: um Set "user:tipo:ref" pra não repetir.
    const { data: jaRows } = await svc.from("emails_ciclo").select("user_id, tipo, ref").gte("sent_at", iso(now - 40 * dayMs));
    const ja = new Set(((jaRows ?? []) as { user_id: string; tipo: string; ref: string | null }[]).map((r) => `${r.user_id}:${r.tipo}:${r.ref ?? ""}`));
    // E-mail de cada conta (auth.users). Meu perfil cai no e-mail da dona.
    const emailsDe = async (ids: string[]) => {
      const m = new Map<string, { email: string | null; meuPerfil: boolean }>();
      if (!ids.length) return m;
      const { data, error } = await svc.rpc("emails_para", { _ids: ids });
      if (error) throw new Error("emails_para: " + error.message);
      for (const r of (data ?? []) as { id: string; email: string | null; eh_meu_perfil: boolean }[]) {
        m.set(r.id, { email: r.email, meuPerfil: r.eh_meu_perfil });
      }
      return m;
    };
    const comEmail = async <T extends { id: string }>(linhas: T[]) => {
      const m = await emailsDe(linhas.map((l) => l.id));
      return linhas.map((l) => ({ ...l, email: m.get(l.id)?.email ?? null, meuPerfil: m.get(l.id)?.meuPerfil ?? false }));
    };
    const marcar = async (user_id: string, tipo: string, ref: string | null) => {
      ja.add(`${user_id}:${tipo}:${ref ?? ""}`);
      await svc.from("emails_ciclo").insert({ user_id, tipo, ref });
    };

    // ── 1. Boas-vindas por persona (conta criada nas últimas 72 h) ──
    const { data: novos, error: novosErr } = await svc.from("profiles")
      .select("id, name, account_type, plan, subscription_status, trial_ends_at, created_at")
      .gte("created_at", iso(now - 3 * dayMs));
    if (novosErr) throw new Error("novos: " + novosErr.message);
    for (const p of await comEmail((novos ?? []) as Omit<Perfil, "email">[])) {
      // Meu perfil não ganha boas-vindas: a dona já é cliente do Cria.
      if (!p.email || p.meuPerfil || ja.has(`${p.id}:boas_vindas:`)) continue;
      const persona = p.account_type === "manager" ? "agencia" : p.account_type === "parceiro" ? "parceiro" : "criador";
      const conteudo = persona === "agencia"
        ? {
          assunto: "Bem-vinda ao Cria: o primeiro post pra aprovação em 5 minutos",
          paragrafos: [
            "Sua área de agência está aberta. O caminho mais curto pra sentir o Cria funcionando: cadastre um cliente, monte um post e mande o link de aprovação. O cliente abre no celular, aprova ou pede ajuste, e você para de caçar print no WhatsApp.",
            "Depois disso, o Cria Captação organiza os dias de gravação, o Caixa cuida das mensalidades e o relatório sai com a sua logo.",
          ],
          botao: { texto: "Abrir minha área", url: `${APP}/socialmidia/dashboard` },
        }
        : persona === "parceiro"
          ? {
            assunto: "Bem-vindo ao Cria: sua fila de demandas",
            paragrafos: [
              "Sua conta de parceiro está pronta. Quando uma social mídia delegar um post pra você, ele aparece na sua fila com briefing, prazo e material, e o aviso chega no celular.",
              "Ainda não está vinculado a nenhuma agência? Em Minhas Demandas tem o seu código: manda pra social mídia e ela te adiciona em dois toques.",
            ],
            botao: { texto: "Ver minha fila", url: `${APP}/socialmidia/demandas` },
          }
          : !p.trial_ends_at && p.subscription_status !== "active"
          /* Criador do cadastro novo (03/11/2026): ainda não escolheu o plano,
             então o app abre na tela de planos. O e-mail leva direto pra lá. */
          ? {
            assunto: "Seu Cria está quase pronto: falta escolher o plano",
            paragrafos: [
              "Sua conta está criada. Pra abrir o Cria, escolha o plano e comece os 7 dias grátis: você só paga no 8º dia, e a gente avisa por e-mail 2 dias antes e na véspera.",
              "Dá pra pagar com cartão, Apple Pay ou Google Pay, e cancelar quando quiser, em 2 cliques.",
            ],
            botao: { texto: "Começar meus 7 dias grátis", url: `${APP}/app/assinar` },
          }
          : {
            assunto: "Bem-vindo ao Cria: comece pelas ideias",
            paragrafos: [
              "Sua conta está pronta e as primeiras ideias já estão te esperando, feitas pro seu nicho. Escolha uma, transforme em post e marque o dia de postar: é o jeito mais rápido de ver o Cria trabalhando por você.",
              "Conectar o Instagram deixa a IA mais afiada e liga o relatório de desempenho. Dá pra fazer em Insights quando quiser.",
            ],
            botao: { texto: "Transformar uma ideia em post", url: `${APP}/app` },
          };
      const ok = await enviarEmail(svc, { para: p.email, nome: p.name, etiqueta: "boas_vindas_" + persona, rodape: "Você recebe este e-mail porque criou uma conta no Cria.", ...conteudo });
      if (ok) { enviados.boas_vindas += 1; await marcar(p.id, "boas_vindas", null); }
    }

    // ── 1b. DIA DO 1º POST (Walter, 26/11/2026). O onboarding marca o primeiro
    //    post pra amanhã. Na manhã seguinte, quem ainda não publicou recebe UM
    //    e-mail levando direto pro post. Só conta de criador com até 4 dias e
    //    que não desligou o reengajamento. Push quase não chega ao criador
    //    (2 de 50 têm), então o e-mail é o caminho principal. ──
    {
      const hojeBR = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(now));
      const { data: postsHoje } = await svc.from("posts").select("id, user_id, title, status")
        .eq("scheduled_date", hojeBR).is("deleted_at", null).neq("status", "publicado")
        .is("external_client_id", null);
      const porDono = new Map<string, { id: string; title: string }>();
      for (const x of (postsHoje ?? []) as { id: string; user_id: string; title: string }[]) {
        if (!porDono.has(x.user_id)) porDono.set(x.user_id, { id: x.id, title: x.title });
      }
      if (porDono.size) {
        const { data: donos } = await svc.from("profiles")
          .select("id, name, account_type, created_at, notification_prefs")
          .in("id", [...porDono.keys()]).gte("created_at", iso(now - 4 * dayMs));
        type Dono = { id: string; name: string | null; account_type: string | null; created_at: string; notification_prefs: Record<string, unknown> | null };
        const elegiveis = ((donos ?? []) as Dono[]).filter((d) =>
          (!d.account_type || d.account_type === "creator") && d.notification_prefs?.reengajamento !== false && !ja.has(`${d.id}:primeiro_post:`));
        for (const d of await comEmail(elegiveis)) {
          if (!d.email || d.meuPerfil) continue;
          const post = porDono.get(d.id)!;
          const ok = await enviarEmail(svc, {
            para: d.email, nome: d.name, etiqueta: "primeiro_post",
            assunto: "Hoje é o dia do seu primeiro post",
            paragrafos: [
              `Ontem você deixou marcado pra hoje: "${post.title.slice(0, 90)}".`,
              "Não precisa sair perfeito. Abra o post, escreva o gancho e a legenda (a Cria IA ajuda) e marque como publicado quando subir. É assim que nasce o selo 002.",
            ],
            botao: { texto: "Abrir meu post de hoje", url: `${APP}/app/criando?post=${post.id}` },
            rodape: "Você recebe este e-mail porque marcou seu primeiro post no Cria.",
          });
          if (ok) await marcar(d.id, "primeiro_post", null);
        }
      }
    }

    // ── 2 e 3. Trial acabando / acabou (só quem não assinou) ──
    const { data: trials, error: trialsErr } = await svc.from("profiles")
      .select("id, name, account_type, plan, subscription_status, trial_ends_at, created_at")
      .not("trial_ends_at", "is", null)
      .gte("trial_ends_at", iso(now - 1 * dayMs))
      .lte("trial_ends_at", iso(now + 3 * dayMs));
    if (trialsErr) throw new Error("trials: " + trialsErr.message);
    for (const p of await comEmail((trials ?? []) as Omit<Perfil, "email">[])) {
      if (!p.email || p.subscription_status === "active") continue; // já assinou: não tem trial pra lembrar
      if (p.account_type === "parceiro") continue;
      const fim = new Date(p.trial_ends_at!).getTime();
      const ref = p.trial_ends_at!.slice(0, 10);
      /* DIAS DE CALENDÁRIO NO FUSO BR (08/11/2026). Antes era "faltam até 24 h":
         como o robô roda 1x por dia às 10h, quem terminava às 10:39 recebia o
         "termina amanhã" 40 minutos antes de acabar, e quem terminava amanhã
         recebia "em 2 dias". Agora conta pela data: fim amanhã = véspera,
         fim depois de amanhã = 2 dias, fim hoje = "termina hoje". */
      const diaBR = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const dias = Math.round((Date.parse(diaBR(fim)) - Date.parse(diaBR(now))) / dayMs);
      /* SOCIAL MÍDIA (17/11/2026): o teste dela libera os módulos, não um
         plano de criadora. O lembrete fala dos módulos e leva pra /app/modulos;
         a conta segue grátis até 3 clientes depois do teste. */
      const sm = p.account_type === "manager" && !p.meuPerfil;
      if (sm && fim > now && dias <= 2 && !ja.has(`${p.id}:trial_sm_fim:${ref}`)) {
        const quando = dias <= 0 ? "hoje" : dias === 1 ? "amanhã" : "em 2 dias";
        const ok = await enviarEmail(svc, {
          para: p.email, nome: p.name, etiqueta: "trial_sm_fim",
          assunto: `Seu teste completo do Cria termina ${quando}`,
          paragrafos: [
            `O acesso a todos os módulos termina ${quando}. Sua conta continua grátis até 3 clientes, e tudo o que você criou fica guardado.`,
            "Pra seguir usando o Cria Post, a Gestão, o Caixa ou a Captação, é só escolher os módulos que fazem sentido pra você.",
          ],
          botao: { texto: "Ver os módulos", url: `${APP}/app/modulos` },
        });
        if (ok) { enviados.trial_d1 += 1; await marcar(p.id, "trial_sm_fim", ref); }
        continue;
      }
      if (sm) continue;
      if (fim > now && dias <= 1 && !ja.has(`${p.id}:trial_d1:${ref}`)) {
        const hoje = dias <= 0;
        const ok = await enviarEmail(svc, {
          para: p.email, nome: p.name, etiqueta: "trial_d1",
          assunto: p.meuPerfil
            ? `O teste do seu perfil de criadora termina ${hoje ? "hoje" : "amanhã"}`
            : `Seu teste do Cria termina ${hoje ? "hoje" : "amanhã"}`,
          paragrafos: [
            `${hoje ? "Hoje" : "Amanhã"} acaba o seu teste. Tudo o que você criou fica guardado na sua conta, mesmo se você não assinar agora.`,
            "Pra seguir sem interrupção, escolhe um plano hoje: leva 1 minuto e você cancela quando quiser, direto no app.",
          ],
          botao: { texto: "Escolher meu plano", url: `${APP}/app/assinar` },
        });
        if (ok) { enviados.trial_d1 += 1; await marcar(p.id, "trial_d1", ref); }
      } else if (fim > now && dias === 2 && !ja.has(`${p.id}:trial_d2:${ref}`)) {
        const ok = await enviarEmail(svc, {
          para: p.email, nome: p.name, etiqueta: "trial_d2",
          assunto: p.meuPerfil ? "O teste do seu perfil de criadora termina em 2 dias" : "Seu teste do Cria termina em 2 dias",
          paragrafos: [
            "Faltam dois dias de teste. Tudo o que você criou (ideias, posts, brandbook, clientes) fica guardado; o que muda é o acesso às ferramentas.",
            "Se o Cria já virou parte da sua rotina, escolha um plano e segue sem interrupção. Se ainda está em dúvida, responde este e-mail e conta o que faltou.",
          ],
          botao: { texto: "Ver planos", url: `${APP}/app/assinar` },
        });
        if (ok) { enviados.trial_d2 += 1; await marcar(p.id, "trial_d2", ref); }
      } else if (fim <= now && !ja.has(`${p.id}:trial_d0:${ref}`)) {
        const ok = await enviarEmail(svc, {
          para: p.email, nome: p.name, etiqueta: "trial_d0",
          assunto: p.meuPerfil ? "O teste do seu perfil de criadora terminou (está tudo guardado)" : "Seu teste do Cria terminou (seus dados estão guardados)",
          paragrafos: [
            "O período de teste acabou. Nada foi apagado: ideias, posts, brandbook e clientes continuam na sua conta esperando você voltar.",
            "Pra retomar de onde parou, é só escolher um plano. Cancela quando quiser, direto no app.",
          ],
          botao: { texto: "Retomar meu Cria", url: `${APP}/app/assinar` },
        });
        if (ok) { enviados.trial_d0 += 1; await marcar(p.id, "trial_d0", ref); }
      }
    }

    // ── 3b. TESTE COM CARTÃO: 5º dia (faltam 2) e véspera (03/11/2026) ──
    /* Quem está no teste da assinatura tem assinatura_teste_ate (gravado pelo
       stripe-webhook). Dias que faltam contados por calendário de Brasília:
       2 = 5º dia, 1 = véspera. Rodar duas vezes no dia não repete (emails_ciclo).
       Valor e cartão vêm do Stripe; se ele não responder, vai o preço de tabela
       e o e-mail sai sem a linha do cartão. */
    {
      const { data: emTeste, error: tErr } = await svc.from("profiles")
        .select("id, name, plan, stripe_subscription_id, assinatura_teste_ate, perfil_de")
        .not("assinatura_teste_ate", "is", null)
        .gt("assinatura_teste_ate", iso(now))
        .lte("assinatura_teste_ate", iso(now + 3 * dayMs));
      if (tErr) throw new Error("teste_cartao: " + tErr.message);
      const diaBR = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(ms));
      const hojeBR = Date.parse(diaBR(now));
      const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
      const stripe = stripeKey ? new Stripe(stripeKey, { apiVersion: "2024-06-20", httpClient: Stripe.createFetchHttpClient() }) : null;
      type Teste = { id: string; name: string | null; plan: string | null; stripe_subscription_id: string | null; assinatura_teste_ate: string; perfil_de: string | null };
      for (const t of await comEmail((emTeste ?? []) as Teste[])) {
        if (!t.email || t.perfil_de) continue;
        const fimMs = new Date(t.assinatura_teste_ate).getTime();
        const faltam = Math.round((Date.parse(diaBR(fimMs)) - hojeBR) / dayMs);
        const tipo = faltam === 2 ? "teste_d5" : faltam === 1 ? "teste_d6" : null;
        const ref = t.assinatura_teste_ate.slice(0, 10);
        if (!tipo || ja.has(`${t.id}:${tipo}:${ref}`)) continue;
        // Valor da próxima cobrança (com desconto, se tiver) e final do cartão.
        const plano = t.plan ?? "pro";
        let valor = PRECO_TABELA[plano] ?? PRECO_TABELA.pro;
        let cartao: string | null = null;
        if (stripe && t.stripe_subscription_id) {
          try {
            const prox = await stripe.invoices.retrieveUpcoming({ subscription: t.stripe_subscription_id });
            if (typeof prox.amount_due === "number") valor = prox.amount_due;
            const sub = await stripe.subscriptions.retrieve(t.stripe_subscription_id, { expand: ["default_payment_method"] });
            const pm = sub.default_payment_method as { card?: { last4?: string } } | null;
            cartao = pm?.card?.last4 ?? null;
          } catch (e) { console.warn("[lifecycle] stripe teste", t.id, mensagemDe(e)); }
        }
        const cobranca = { plano, valorCentavos: valor, cartaoFinal: cartao, cobrancaEm: new Date(fimMs) };
        let conteudo;
        if (tipo === "teste_d5") {
          const desde = iso(now - 8 * dayMs);
          const [ideias, cal, rot] = await Promise.all([
            svc.from("ideas").select("id", { count: "exact", head: true }).eq("user_id", t.id).gte("created_at", desde),
            svc.from("posts").select("id", { count: "exact", head: true }).eq("user_id", t.id).is("deleted_at", null).not("scheduled_date", "is", null),
            svc.from("posts").select("id", { count: "exact", head: true }).eq("user_id", t.id).is("deleted_at", null).not("script", "is", null).neq("script", ""),
          ]);
          conteudo = emailTesteD5(t.name, cobranca, { ideias: ideias.count ?? 0, postsCalendario: cal.count ?? 0, roteiros: rot.count ?? 0 }, APP);
        } else {
          conteudo = emailTesteD6(t.name, cobranca, APP);
        }
        const ok = await enviarEmail(svc, { para: t.email, etiqueta: tipo, de: REMETENTE_PESSOAL(), responderPara: RESPOSTAS_PARA(), ...conteudo });
        if (ok) { enviados[tipo] += 1; await marcar(t.id, tipo, ref); }
      }
    }

    // ── 4. Aprovação parada: posts esperando o cliente há 3+ dias ──
    const { data: parados, error: paradosErr } = await svc.from("posts")
      .select("user_id, title, updated_at")
      .eq("approval_status", "pendente").is("deleted_at", null)
      .not("external_client_id", "is", null)
      .lte("updated_at", iso(now - 3 * dayMs));
    if (paradosErr) throw new Error("parados: " + paradosErr.message);
    const porGestora = new Map<string, string[]>();
    for (const r of (parados ?? []) as { user_id: string; title: string | null }[]) {
      const arr = porGestora.get(r.user_id) ?? [];
      arr.push(r.title || "post sem título"); porGestora.set(r.user_id, arr);
    }
    if (porGestora.size > 0) {
      const ids = [...porGestora.keys()];
      const { data: gestorasSem, error: gErr } = await svc.from("profiles").select("id, name").in("id", ids);
      if (gErr) throw new Error("gestoras: " + gErr.message);
      const gestoras = await comEmail((gestorasSem ?? []) as { id: string; name: string | null }[]);
      const semana = new Date(now).toISOString().slice(0, 10).slice(0, 7) + "-w" + Math.ceil(new Date(now).getDate() / 7);
      for (const g of (gestoras ?? []) as { id: string; email: string | null; name: string | null }[]) {
        if (!g.email || ja.has(`${g.id}:aprovacao_parada:${semana}`)) continue;
        const titulos = porGestora.get(g.id) ?? [];
        const ok = await enviarEmail(svc, {
          para: g.email, nome: g.name, etiqueta: "aprovacao_parada",
          assunto: `${titulos.length} post${titulos.length > 1 ? "s" : ""} esperando aprovação há mais de 3 dias`,
          paragrafos: [
            `Tem ${titulos.length} post${titulos.length > 1 ? "s" : ""} parado${titulos.length > 1 ? "s" : ""} na aprovação do cliente: ${titulos.slice(0, 5).join("; ")}${titulos.length > 5 ? " e outros" : ""}.`,
            "Vale mandar o link de novo pelo WhatsApp, ou ligar. Post que não é aprovado não é publicado, e o calendário do mês desanda.",
          ],
          botao: { texto: "Ver aprovações", url: `${APP}/socialmidia/aprovacoes` },
          rodape: "Este lembrete sai no máximo uma vez por semana.",
        });
        if (ok) { enviados.aprovacao_parada += 1; await marcar(g.id, "aprovacao_parada", semana); }
      }
    }

    // ── 5. Inventário da agência vencendo: clientes estacionados que o cron
    //      apaga em 7 dias. A agência recebe UM aviso, com nomes. ──
    const { data: estacionados } = await svc.from("profiles")
      .select("id, name, agency_owner_id, parked_until")
      .not("agency_owner_id", "is", null)
      .not("parked_until", "is", null)
      .gte("parked_until", iso(now + 5 * dayMs))
      .lte("parked_until", iso(now + 7 * dayMs));
    const porAgencia = new Map<string, string[]>();
    for (const c of (estacionados ?? []) as { id: string; name: string | null; agency_owner_id: string; parked_until: string }[]) {
      const arr = porAgencia.get(c.agency_owner_id) ?? [];
      arr.push(c.name || "cliente sem nome"); porAgencia.set(c.agency_owner_id, arr);
    }
    let inventario = 0;
    if (porAgencia.size > 0) {
      const { data: donosSem, error: dErr } = await svc.from("profiles").select("id, name").in("id", [...porAgencia.keys()]);
      if (dErr) throw new Error("donos: " + dErr.message);
      const donos = await comEmail((donosSem ?? []) as { id: string; name: string | null }[]);
      const refSemana = new Date(now).toISOString().slice(0, 10);
      for (const d of (donos ?? []) as { id: string; email: string | null; name: string | null }[]) {
        if (!d.email || ja.has(`${d.id}:inventario_vencendo:${refSemana}`)) continue;
        const nomes = porAgencia.get(d.id) ?? [];
        const ok = await enviarEmail(svc, {
          para: d.email, nome: d.name, etiqueta: "inventario_vencendo",
          assunto: `${nomes.length} conta${nomes.length > 1 ? "s" : ""} de cliente ser${nomes.length > 1 ? "ão apagadas" : "á apagada"} em 7 dias`,
          paragrafos: [
            `Quando a sua carteira diminuiu, as contas de ${nomes.slice(0, 6).join(", ")}${nomes.length > 6 ? " e outras" : ""} ficaram estacionadas no inventário. O prazo de 60 dias está acabando: em 7 dias elas são apagadas de vez, com os posts e o brandbook.`,
            "Se quiser manter alguma, libere um assento e reative pelo painel de Contas antes do prazo.",
          ],
          botao: { texto: "Ver inventário", url: `${APP}/socialmidia/contas` },
        });
        if (ok) { inventario += 1; await marcar(d.id, "inventario_vencendo", refSemana); }
      }
    }

    // ── 6. E-MAILS PRA QUEM PAROU (30/10/2026, mockup aprovado) ──
    /* Assinados por Gabi e Walter, em primeira pessoa, com a resposta indo
       pra caixa do Admin (email-entrada). Regras:
         - no máximo UM re_* por pessoa a cada 7 dias (a confirmação de e-mail
           não conta: sem ela a pessoa nem entra);
         - quem assina sai da base (reengajamento_base só traz quem não está
           ativo) e quem volta a usar sai dos grupos de "sumiu"/"não usou";
         - "Descadastre aqui" desliga só estes e-mails (prefs.reengajamento).
       Cada pessoa cai em no máximo um grupo por rodada, na ordem abaixo. */
    const re = { re_confirmar: 0, re_comeco: 0, re_nao_usou: 0, re_trial: 0, re_novidade: 0, re_sumiu: 0, re_volta_cancelou: 0 };
    {
      const SUPA = Deno.env.get("SUPABASE_URL")!;
      const { data: base, error: bErr } = await svc.rpc("reengajamento_base");
      if (bErr) throw new Error("reengajamento_base: " + bErr.message);
      type Base = {
        id: string; name: string | null; account_type: string | null; parceiro_role: string | null;
        created_at: string; last_seen_at: string | null; onboarding_completed: boolean;
        subscription_status: string | null; trial_ends_at: string | null; plan: string | null; access_expires_at: string | null;
        email: string | null; email_confirmado: boolean; n_ideias: number; n_posts: number; n_clientes: number; quer_receber: boolean; n_ideias_proprias?: number;
      };
      // Último re_* de cada pessoa (trava de 7 dias) e quando cancelou.
      const { data: recentes } = await svc.from("emails_ciclo").select("user_id, tipo, sent_at")
        .or("tipo.like.re_%,tipo.eq.cancelou").gte("sent_at", iso(now - 60 * dayMs));
      const ultimoRe = new Map<string, number>();
      const cancelouEm = new Map<string, number>();
      for (const r of (recentes ?? []) as { user_id: string; tipo: string; sent_at: string }[]) {
        const t = Date.parse(r.sent_at);
        if (r.tipo === "cancelou") cancelouEm.set(r.user_id, Math.max(cancelouEm.get(r.user_id) ?? 0, t));
        else if (r.tipo !== "re_confirmar") ultimoRe.set(r.user_id, Math.max(ultimoRe.get(r.user_id) ?? 0, t));
      }
      const { data: jaRe } = await svc.from("emails_ciclo").select("user_id, tipo, ref").like("tipo", "re_%");
      const enviadoRe = new Set(((jaRe ?? []) as { user_id: string; tipo: string; ref: string | null }[]).map((r) => `${r.user_id}:${r.tipo}:${r.ref ?? ""}`));
      const dias = (s: string) => (now - Date.parse(s)) / dayMs;
      /* NOVIDADE DO CRIA (Walter, 24/11/2026: e-mail pra quem nao entra ha 3 dias
         "falando de alguma novidade do cria e incentivando elas a voltarem").
         Quem ja usou e sumiu ha 3 a 13 dias recebe UMA novidade por vez da tabela
         novidades_email (na ordem), nunca a mesma duas vezes. A trava de 1 e-mail
         de reengajamento por semana continua valendo. */
      type Novidade = {
        slug: string; persona: string; assunto: string; titulo: string; paragrafos: string[];
        botao_texto: string; botao_url: string; tag: string; tema: string;
        exige_plano: string[] | null; pular_quem_entrou_comunidade: boolean;
      };
      const { data: novsData } = await svc.from("novidades_email")
        .select("slug, persona, assunto, titulo, paragrafos, botao_texto, botao_url, tag, tema, exige_plano, pular_quem_entrou_comunidade")
        .eq("ativo", true).order("ordem", { ascending: true });
      const novidades = (novsData ?? []) as Novidade[];
      const { data: naComunidade } = await svc.from("profiles").select("id").not("comunidade_entrou_em", "is", null);
      const entrouComunidade = new Set(((naComunidade ?? []) as { id: string }[]).map((r) => r.id));
      const escolherNovidade = (b: { id: string; plan: string | null }, persona: string, emTeste: boolean): Novidade | null =>
        novidades.find((n) =>
          (n.persona === "todos" || n.persona === persona)
          && !(n.pular_quem_entrou_comunidade && entrouComunidade.has(b.id))
          && (persona !== "criador" || !n.exige_plano || n.exige_plano.includes(b.plan ?? "") || (emTeste && n.exige_plano.includes("trial")))
          && !enviadoRe.has(`${b.id}:re_novidade:${n.slug}`)) ?? null;
      let novidadeDaVez: Novidade | null = null;
      const link = async (user_id: string, tipo: "sair_da_lista" | "confirmar") => {
        const { data } = await svc.from("email_links").insert({ user_id, tipo }).select("token").single();
        const t = (data as { token: string } | null)?.token;
        return t ? `${SUPA}/functions/v1/email-link?a=${tipo === "confirmar" ? "c" : "s"}&t=${t}` : null;
      };
      const ASSINA = "Um abraço,\nGabi e Walter, do Cria";
      const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

      for (const b of (base ?? []) as Base[]) {
        novidadeDaVez = null;
        if (!b.email) continue;
        const persona: "criador" | "sm" | "parceiro" =
          b.account_type === "manager" ? "sm" : b.account_type === "parceiro" ? "parceiro" : "criador";
        const dCriada = dias(b.created_at);
        const dVisto = b.last_seen_at ? dias(b.last_seen_at) : dCriada;
        /* "Usou" = fez algo depois do onboarding (Walter, 26/11/2026). Antes era
           "mais de 1 ideia", mas o onboarding já cria até 5 com a IA, então o
           criador nunca caía no "não usou". n_ideias_proprias não conta as do
           onboarding (ideas.origin). Sem a coluna (base antiga), mantém o antigo. */
        const ideiasDela = b.n_ideias_proprias ?? (b.n_ideias > 1 ? b.n_ideias : 0);
        const usou = persona === "sm" ? b.n_clientes > 0 || b.n_posts > 0 : ideiasDela > 0 || b.n_posts > 0;
        const fimTeste = b.trial_ends_at ? Date.parse(b.trial_ends_at) : null;
        const planoLiberado = !!b.plan && !["free", "trial"].includes(b.plan)
          && (!b.access_expires_at || Date.parse(b.access_expires_at) > now);
        const temAcesso = persona !== "criador" || planoLiberado || (fimTeste !== null && fimTeste > now);

        // Escolhe UM grupo.
        let tipo: string | null = null, ref: string | null = null;
        if (!b.email_confirmado) {
          if (dCriada >= 1 && dCriada < 3) { tipo = "re_confirmar"; ref = "d1"; }
          else if (dCriada >= 3 && dCriada < 6) { tipo = "re_confirmar"; ref = "d3"; }
        } else if (b.quer_receber && now - (ultimoRe.get(b.id) ?? 0) >= 7 * dayMs) {
          const cancelou = cancelouEm.get(b.id);
          if (b.subscription_status === "canceled") {
            if (cancelou && dias(new Date(cancelou).toISOString()) >= 30 && dias(new Date(cancelou).toISOString()) < 45) {
              tipo = "re_volta_cancelou"; ref = new Date(cancelou).toISOString().slice(0, 10);
            }
          } else if (persona !== "parceiro" && !usou && !b.onboarding_completed && dCriada >= 1 && dCriada < 4) {
            tipo = "re_comeco";
          } else if (persona !== "parceiro" && !usou && temAcesso && dCriada < 45 && dVisto >= 7 && enviadoRe.has(`${b.id}:re_nao_usou:d3`)) {
            tipo = "re_nao_usou"; ref = "d7";
          } else if (persona !== "parceiro" && !usou && temAcesso && dCriada < 30 && dVisto >= 3) {
            tipo = "re_nao_usou"; ref = "d3";
          } else if (persona === "criador" && !planoLiberado && fimTeste !== null && fimTeste <= now) {
            const dFim = (now - fimTeste) / dayMs;
            if (dFim >= 21 && dFim < 40) { tipo = "re_trial"; ref = "d21:" + b.trial_ends_at!.slice(0, 10); }
            else if (dFim >= 7 && dFim < 20) { tipo = "re_trial"; ref = "d7:" + b.trial_ends_at!.slice(0, 10); }
          } else if (persona !== "parceiro" && usou && temAcesso && b.last_seen_at && dVisto >= 3 && dVisto < 14) {
            novidadeDaVez = escolherNovidade(b, persona, fimTeste !== null && fimTeste > now);
            if (novidadeDaVez) { tipo = "re_novidade"; ref = novidadeDaVez.slug; }
          } else if (persona !== "parceiro" && usou && temAcesso && b.last_seen_at) {
            const visto = b.last_seen_at.slice(0, 10);
            if (dVisto >= 30 && dVisto < 60) { tipo = "re_sumiu"; ref = "30:" + visto; }
            else if (dVisto >= 14 && dVisto < 30) { tipo = "re_sumiu"; ref = "14:" + visto; }
          }
        }
        if (!tipo || enviadoRe.has(`${b.id}:${tipo}:${ref ?? ""}`)) continue;

        const sm = persona === "sm";
        const casa = sm ? `${APP}/socialmidia/dashboard` : `${APP}/app`;
        const sair = tipo === "re_confirmar" ? null : await link(b.id, "sair_da_lista");
        const pessoal = { de: REMETENTE_PESSOAL(), responderPara: RESPOSTAS_PARA(), assinatura: ASSINA, sairUrl: sair };
        let ok = false;

        if (tipo === "re_confirmar") {
          const url = await link(b.id, "confirmar");
          if (!url) continue;
          ok = await enviarEmail(svc, {
            para: b.email, nome: b.name, etiqueta: "re_confirmar_" + ref,
            assunto: "Falta um clique pra sua conta abrir", titulo: "Sua conta ainda está fechada", tag: "Quase lá", tema: "amarelo",
            paragrafos: [
              "Você criou sua conta no Cria, mas o e-mail de confirmação ficou parado. Sem ele, a gente não consegue abrir seus 7 dias grátis.",
              "É só tocar no botão: ele confirma o seu e-mail e já entra na sua conta.",
            ],
            botao: { texto: "Abrir minha conta", url },
            rodape: "Não foi você que criou a conta? Ignore este e-mail.",
          });
        } else if (tipo === "re_comeco") {
          ok = await enviarEmail(svc, {
            para: b.email, nome: b.name, etiqueta: "re_comeco_" + persona, ...pessoal,
            assunto: "Seu Cria ficou pela metade", titulo: "Faltam só as telas do começo", tag: "Começo", tema: "azul",
            paragrafos: sm
              ? ["Você entrou no Cria, mas as telas do começo ficaram pela metade. São elas que montam a sua área de clientes do jeito que você trabalha.",
                "Leva uns 3 minutos. A conta de social mídia é grátis até 3 clientes."]
              : ["Você entrou no Cria, mas as telas do começo ficaram pela metade. São elas que contam pra Cria IA o seu nicho e o seu jeito de falar, e é isso que faz as ideias saírem com a sua cara.",
                "Leva uns 3 minutos, e seus 7 dias grátis continuam correndo."],
            botao: { texto: "Terminar meu começo", url: casa },
          });
        } else if (tipo === "re_nao_usou") {
          const d7 = ref === "d7";
          const c = sm
            ? d7
              ? { assunto: "O link de aprovação que acaba com o print no WhatsApp", titulo: "Testa com um post só",
                paragrafos: ["Faz uma semana que sua área de social mídia está vazia. Um jeito rápido de ver se o Cria serve pra você: cadastra um cliente, sobe um post e manda o link de aprovação.",
                  "O cliente abre no celular, aprova ou marca o ajuste em cima da imagem, e você vê tudo num lugar só. A conta é grátis até 3 clientes.",
                  "Se alguma coisa travou, responde este e-mail e conta pra gente."],
                botao: { texto: "Cadastrar meu primeiro cliente", url: `${APP}/socialmidia/clientes` } }
              : { assunto: "Seu primeiro cliente no Cria, em 5 minutos", titulo: "Comece por um cliente só",
                paragrafos: ["Não precisa migrar a carteira inteira. Põe um cliente, sobe 3 posts e manda o link pra ele aprovar pelo celular. É aí que o Cria mostra o que faz: acabou o \"aprovou no áudio\".",
                  "A conta de social mídia é grátis até 3 clientes."],
                botao: { texto: "Cadastrar meu primeiro cliente", url: `${APP}/socialmidia/clientes` } }
            : d7
              ? { assunto: "Ainda dá tempo de testar o Cria de verdade", titulo: "Uma ideia vira post em 10 minutos",
                paragrafos: ["Faz uma semana que você criou sua conta e ela ainda está vazia. Sem pressão: a gente sabe que começar ferramenta nova cansa.",
                  "Um teste que vale: escolhe um assunto que você já domina, pede 5 ideias pra Cria IA e leva a melhor pro quadro. Em 10 minutos você tem gancho, roteiro e legenda.",
                  "Se travou em alguma coisa, responde este e-mail e conta. A gente lê e responde."],
                botao: { texto: "Pedir minhas 5 ideias", url: `${APP}/app/ideias` } }
              : { assunto: "Sua primeira ideia leva 2 minutos", titulo: "Bora tirar uma ideia da cabeça?",
                paragrafos: ["O jeito mais rápido de sentir o Cria é guardar uma ideia que está rondando sua cabeça. Escreve do jeito que vier: a Cria IA transforma em gancho, roteiro e legenda no seu tom.",
                  "São 2 minutos, e seus 7 dias grátis continuam correndo."],
                botao: { texto: "Guardar minha primeira ideia", url: `${APP}/app/ideias` } };
          ok = await enviarEmail(svc, { para: b.email, nome: b.name, etiqueta: `re_nao_usou_${ref}_${persona}`, tag: "Começo", tema: "azul", ...pessoal, ...c });
        } else if (tipo === "re_trial") {
          if (ref!.startsWith("d21")) {
            ok = await enviarEmail(svc, {
              para: b.email, nome: b.name, etiqueta: "re_trial_d21", ...pessoal,
              assunto: "50% no primeiro mês, se quiser voltar", titulo: "A porta continua aberta", tag: "Volta", tema: "laranja",
              paragrafos: [
                "Passaram três semanas desde o fim do seu teste. Se o Cria ainda faz sentido pra sua rotina, deixamos um cupom: VOLTA50 dá 50% de desconto no primeiro mês de qualquer plano.",
                "O cupom já vai preenchido no botão. Depois do primeiro mês o plano segue no preço normal, e dá pra cancelar quando quiser, direto no app.",
                "E se não faz mais sentido, tudo bem. Se puder contar o porquê, responde este e-mail: ajuda muito a gente.",
              ],
              botao: { texto: "Usar meu cupom", url: `${APP}/app/assinar?cupom=VOLTA50` },
            });
          } else {
            const guardado = usou
              ? `Seu teste acabou, mas tudo ficou guardado: ${plural(b.n_ideias, "ideia", "ideias")}, ${plural(b.n_posts, "post", "posts")} e o seu Brandbook. É só assinar pra continuar de onde parou.`
              : "Seu teste acabou antes de dar tempo de usar, né? Acontece, a rotina engole. Sua conta continua aqui, do jeito que você deixou.";
            ok = await enviarEmail(svc, {
              para: b.email, nome: b.name, etiqueta: "re_trial_d7", ...pessoal,
              assunto: usou ? "Suas ideias continuam aqui" : "O que faltou pra você testar o Cria?",
              titulo: "Nada do que você criou sumiu", tag: "Seu Cria", tema: "verde",
              paragrafos: [guardado, "Uma pergunta rápida: o que faltou pra você ficar? Responde este e-mail com uma frase. A gente lê tudo."],
              botao: { texto: "Voltar pro meu Cria", url: `${APP}/app/assinar` },
            });
          }
        } else if (tipo === "re_sumiu") {
          const trinta = ref!.startsWith("30");
          ok = await enviarEmail(svc, {
            para: b.email, nome: b.name, etiqueta: `re_sumiu_${trinta ? 30 : 14}_${persona}`, ...pessoal,
            tag: "Saudade", tema: "rosa",
            ...(trinta
              ? { assunto: "Faz um mês. Tá tudo bem por aí?", titulo: "Seu Cria está guardado",
                paragrafos: ["Faz um mês que você não aparece no Cria. Tudo o que você montou continua lá, do jeito que deixou.",
                  "Se o Cria deixou de servir, conta pra gente o motivo respondendo este e-mail. É a resposta que mais nos ajuda a melhorar.",
                  sm ? "Se só faltou tempo, começa pelo cliente que mais te cobra: um post na aprovação já põe a semana pra andar."
                     : "Se só faltou tempo, um post por semana já mantém o perfil vivo. Começa pelo mais fácil."] }
              : { assunto: sm ? "Sua semana de clientes está parada no Cria" : "Sua semana de conteúdo está em branco", titulo: "Volta com uma coisa só",
                paragrafos: sm
                  ? ["Faz duas semanas que você não passa no Cria. Se a carteira voltou toda pro WhatsApp, a gente entende: rotina de social mídia engole.",
                    "Pra voltar sem peso: abre a agenda da semana e manda um post pra aprovação. O resto vem atrás."]
                  : ["Faz duas semanas que você não passa no Cria. Acontece, a rotina engole.",
                    "Pra voltar sem peso: abre o banco de ideias, escolhe a que mais te anima e manda pra Cria IA montar o post."] }),
            botao: { texto: sm ? "Abrir minha agenda" : "Ver minhas ideias", url: sm ? casa : `${APP}/app/ideias` },
          });
        } else if (tipo === "re_novidade" && novidadeDaVez) {
          const n = novidadeDaVez;
          ok = await enviarEmail(svc, {
            para: b.email, nome: b.name, etiqueta: `re_novidade_${n.slug}`, ...pessoal,
            assunto: n.assunto, titulo: n.titulo, tag: n.tag,
            tema: n.tema as Parameters<typeof enviarEmail>[1]["tema"],
            paragrafos: n.paragrafos,
            botao: { texto: n.botao_texto, url: n.botao_url.startsWith("http") ? n.botao_url : `${APP}${n.botao_url}` },
          });
        } else if (tipo === "re_volta_cancelou") {
          ok = await enviarEmail(svc, {
            para: b.email, nome: b.name, etiqueta: "re_volta_cancelou", ...pessoal,
            assunto: "Um mês depois: 50% pra você voltar", titulo: "Seus dados ainda estão aqui", tag: "Volta", tema: "laranja",
            paragrafos: [
              "Faz um mês que você cancelou. Seus dados continuam guardados por mais um mês e, se quiser voltar, deixamos um cupom: VOLTA50 dá 50% de desconto no primeiro mês.",
              "O cupom já vai preenchido no botão, e dá pra cancelar quando quiser, direto no app.",
              "Se você saiu por alguma coisa que a gente pode resolver, responde este e-mail e conta.",
            ],
            botao: { texto: "Voltar com 50%", url: `${APP}/app/assinar?cupom=VOLTA50` },
          });
        }
        if (ok) {
          re[tipo as keyof typeof re] += 1;
          enviadoRe.add(`${b.id}:${tipo}:${ref ?? ""}`);
          if (tipo !== "re_confirmar") ultimoRe.set(b.id, now);
          await svc.from("emails_ciclo").insert({ user_id: b.id, tipo, ref });
        }
      }
    }

    // ── 7. CRIAKUT: VITRINE DE 30 DIAS (Walter, 07/12/2026) ──
    /* Aviso 5 dias antes de sair da busca, aviso no dia em que saiu e, pra quem
       deixou vencer, a volta periódica. Os textos moram em _shared/emails-criakut.ts.
       A volta só liga quando existir criakut_config.reengajamento_dias (lista de
       dias depois do vencimento, ex.: [7, 21, 45]); sem ela, não sai nenhuma.
       A volta respeita o "Descadastre aqui" (prefs.reengajamento) e a trava de
       um e-mail de reengajamento por semana. Com o Criakut pausado, a base vem vazia. */
    const kut = { criakut_vence: 0, criakut_venceu: 0, re_criakut: 0 };
    {
      const { data: kBase, error: kErr } = await svc.rpc("criakut_emails_base");
      if (kErr) throw new Error("criakut_emails_base: " + kErr.message);
      type K = { user_id: string; nome: string; funcao: string; publicado: boolean; publicado_ate: string | null;
        vencida_em: string | null; base: string; destaque: boolean; visitas_30d: number; pedidos_abertos: number };
      const linhas = (kBase ?? []) as K[];
      if (linhas.length) {
        const { data: cfg } = await svc.from("criakut_config").select("valor").eq("chave", "reengajamento_dias").maybeSingle();
        const bruto = (cfg as { valor: unknown } | null)?.valor;
        const voltaDias = (Array.isArray(bruto) ? bruto : []).map(Number).filter((n) => Number.isFinite(n) && n >= 3).sort((a, b) => a - b);
        const ids = linhas.map((l) => l.user_id);
        const emails = await emailsDe(ids);
        const { data: prefs } = await svc.from("profiles").select("id, notification_prefs").in("id", ids);
        const naoQuer = new Set(((prefs ?? []) as { id: string; notification_prefs: { reengajamento?: boolean } | null }[])
          .filter((p) => p.notification_prefs?.reengajamento === false).map((p) => p.id));
        const { data: reSemana } = await svc.from("emails_ciclo").select("user_id").like("tipo", "re_%").in("user_id", ids).gte("sent_at", iso(now - 7 * dayMs));
        const reRecente = new Set(((reSemana ?? []) as { user_id: string }[]).map((r) => r.user_id));
        const { data: jaKut } = await svc.from("emails_ciclo").select("user_id, tipo, ref").in("user_id", ids).in("tipo", ["criakut_vence", "criakut_venceu", "re_criakut"]);
        const jaK = new Set(((jaKut ?? []) as { user_id: string; tipo: string; ref: string | null }[]).map((r) => `${r.user_id}:${r.tipo}:${r.ref ?? ""}`));
        const SUPA = Deno.env.get("SUPABASE_URL")!;

        for (const l of linhas) {
          const para = emails.get(l.user_id)?.email;
          if (!para) continue;
          const v: VitrineCriakut = { nome: l.nome, funcao: l.funcao, base: l.base, publicado_ate: l.publicado_ate, visitas_30d: l.visitas_30d, pedidos_abertos: l.pedidos_abertos };
          let tipo: keyof typeof kut | null = null; let ref = ""; let email: Omit<EmailCria, "para"> | null = null;
          if (l.publicado && l.publicado_ate && !l.destaque) {
            tipo = "criakut_vence"; ref = l.publicado_ate.slice(0, 10); email = emailCriakutVence(v, APP);
          } else if (!l.publicado && l.vencida_em) {
            const desde = (now - Date.parse(l.vencida_em)) / dayMs;
            const dVenc = l.vencida_em.slice(0, 10);
            if (desde < 1.5) {
              tipo = "criakut_venceu"; ref = dVenc; email = emailCriakutVenceu(v, APP);
            } else if (voltaDias.length && !naoQuer.has(l.user_id) && !reRecente.has(l.user_id)) {
              // A maior etapa já alcançada, se nenhuma etapa igual ou maior já saiu (uma por rodada, sem repetir).
              const etapa = [...voltaDias].reverse().find((d) => desde >= d);
              const jaSaiu = etapa != null && voltaDias.some((d) => d >= etapa && jaK.has(`${l.user_id}:re_criakut:${dVenc}:${d}`));
              if (etapa != null && !jaSaiu) {
                tipo = "re_criakut"; ref = `${dVenc}:${etapa}`;
                const { data: lk } = await svc.from("email_links").insert({ user_id: l.user_id, tipo: "sair_da_lista" }).select("token").single();
                const t = (lk as { token: string } | null)?.token;
                email = { ...emailCriakutVolta(v, APP), de: REMETENTE_PESSOAL(), responderPara: RESPOSTAS_PARA(),
                  assinatura: "Um abraço,\nGabi e Walter, do Cria", sairUrl: t ? `${SUPA}/functions/v1/email-link?a=s&t=${t}` : null };
              }
            }
          }
          if (!tipo || !email || jaK.has(`${l.user_id}:${tipo}:${ref}`)) continue;
          const ok = await enviarEmail(svc, { para, ...email });
          if (ok) { kut[tipo] += 1; jaK.add(`${l.user_id}:${tipo}:${ref}`); await marcar(l.user_id, tipo, ref); }
        }
      }
    }

    await svc.from("cron_runs").upsert({ job: "lifecycle-emails", last_run_at: new Date().toISOString(), ok: true, detail: JSON.stringify({ ...enviados, inventario_vencendo: inventario, ...re, ...kut }) }, { onConflict: "job" });
    return json({ ok: true, enviados, re, kut });
  } catch (e) {
    const svcLog = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    await registrarErro(svcLog, "lifecycle-emails", mensagemDe(e));
    await svcLog.from("cron_runs").upsert({ job: "lifecycle-emails", last_run_at: new Date().toISOString(), ok: false, detail: mensagemDe(e) }, { onConflict: "job" });
    return json({ error: "internal_error" }, 500);
  }
});
