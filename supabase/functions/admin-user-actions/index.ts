import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { molduraCria, REMETENTE_CRIA } from "../_shared/email-moldura.ts";
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";
import { registrarErro, mensagemDe } from "../_shared/log.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// Mesmos remetentes do _shared/enviar-email.ts, repetidos aqui pra edge ter
// só as dependências que já tinha (Walter, 28/12/2026: deploy pelo conector).
const REMETENTE_PESSOAL = () =>
  Deno.env.get("EMAIL_REMETENTE_PESSOAL") ?? "Gabi e Walter, do Cria <oi@criasocialclub.com.br>";
const RESPOSTAS_PARA = () => Deno.env.get("EMAIL_RESPOSTAS_PARA") ?? null;

const VALIDITY_DAYS: Record<string, number | null> = {
  "15d": 15, "1m": 30, "3m": 90, "6m": 180, "1y": 365, "lifetime": null,
};

// Escapa valores interpolados no HTML do e-mail. (F12/F24)
function escapeHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Origin confiável pro link de redefinição (F13): APP_URL fixo ou allow-list,
// caindo no domínio canônico. Nunca monta o link só com o header Origin cru.
const CANONICAL_APP_URL = "https://app.criasocialclub.com.br";
function resolveAppUrl(req: Request): string {
  const fixed = Deno.env.get("APP_URL");
  if (fixed) return fixed.replace(/\/+$/, "");
  const origin = req.headers.get("origin") ?? "";
  const allow = [
    "https://app.criasocialclub.com.br",
    "https://criasocialclub.com.br",
    "https://www.criasocialclub.com.br",
  ];
  if (allow.includes(origin)) return origin;
  /* SEM CURINGA DE PREVIEW (pente fino 23/09/2026, S1). Aceitar qualquer
     *.lovable.app vindo do Origin deixava um atacante mandar o link de senha
     da vítima pra um domínio dele. Preview do Lovable usa APP_URL ou cai no
     canônico, que também funciona. */
  return CANONICAL_APP_URL;
}

async function ensureUnsubscribeToken(svc: SupabaseClient, email: string): Promise<string> {
  const token = crypto.randomUUID();
  await svc.from("email_unsubscribe_tokens").upsert({ email, token }, { onConflict: "email", ignoreDuplicates: true });
  const { data, error } = await svc.from("email_unsubscribe_tokens").select("token").eq("email", email).single();
  if (error || !data?.token) throw new Error("could_not_get_unsubscribe_token");
  return data.token as string;
}

function emailHtml(opts: {
  title: string;
  paragraph: string;
  buttonLabel: string;
  actionLink: string;
  secondary: string;
}): string {
  return molduraCria({
    tag: "Senha", tema: "laranja", titulo: opts.title,
    corpoHtml: opts.paragraph,
    botao: { texto: opts.buttonLabel, url: opts.actionLink }, linkReserva: true,
    notaHtml: opts.secondary,
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "unauthorized" }, 401);

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Caller precisa ser admin
    const { data: caller } = await svc.from("profiles").select("role").eq("id", user.id).single();
    if (caller?.role !== "admin") return json({ error: "forbidden" }, 403);

    const body = await req.json();
    const { user_id, action } = body as { user_id?: string; action?: string };

    // TRILHA DO ADMIN (pente fino 23/09/2026): toda ação com alvo fica em
    // admin_actions (quem, em quem, o quê, com que parâmetros). Leitura em
    // lote (get_emails) não entra. Falha na trilha não derruba a ação.
    if (action && action !== "get_emails" && action !== "get_modules") {
      const { user_id: _u, action: _a, ...detalhe } = body as Record<string, unknown>;
      await svc.from("admin_actions").insert({ admin_id: user.id, target_user_id: user_id ?? null, action, detail: detalhe })
        .then(({ error }) => { if (error) console.warn("[admin-user-actions] trilha não gravada:", error.message); });
    }

    // Batch: emails dos usuários (auth) para o painel admin
    if (action === "get_emails") {
      const ids = ((body as { user_ids?: string[] }).user_ids ?? []).slice(0, 200);
      const emails: Record<string, string> = {};
      for (const id of ids) {
        const { data } = await svc.auth.admin.getUserById(id);
        if (data?.user?.email) emails[id] = data.user.email;
      }
      return json({ emails });
    }

    if (!user_id || !action) return json({ error: "missing_fields" }, 400);

    // Auto-proteção: admin não pode mexer/excluir a si mesmo (exceto reenviar próprio acesso)
    if (action !== "resend_access" && user_id === user.id) {
      return json({ error: "Você não pode alterar/excluir a própria conta admin." }, 400);
    }

    // Confirma que o alvo existe
    const { data: target } = await svc.from("profiles").select("id, name, plan, subscription_status").eq("id", user_id).single();
    if (!target) return json({ error: "user_not_found" }, 404);

    console.log("[admin-user-actions]", { action, user_id, caller: user.id });

    if (action === "set_validity") {
      const validity = (body as { validity?: string }).validity;
      const key = typeof validity === "string" && validity in VALIDITY_DAYS ? validity : "lifetime";
      const days = VALIDITY_DAYS[key];
      const access_expires_at = days === null ? null : new Date(Date.now() + days * 86400000).toISOString();
      const patch: Record<string, unknown> = { access_expires_at };
      if (["essencial", "pro", "studio"].includes(target.plan ?? "") && target.subscription_status !== "active") {
        patch.subscription_status = "active";
      }
      console.log("[admin-user-actions] set_validity patch:", JSON.stringify(patch));
      const { error } = await svc.from("profiles").update(patch).eq("id", user_id);
      if (error) {
        console.error("[admin-user-actions] set_validity failed:", error);
        return json({ error: "update_failed" }, 500);
      }
      return json({ ok: true, access_expires_at });
    }

    if (action === "suspend") {
      const { error } = await svc.from("profiles").update({ subscription_status: "suspended" }).eq("id", user_id);
      if (error) { console.error("[admin-user-actions] suspend failed:", error); return json({ error: "update_failed" }, 500); }
      return json({ ok: true, subscription_status: "suspended" });
    }

    if (action === "reactivate") {
      const { error } = await svc.from("profiles").update({ subscription_status: "active" }).eq("id", user_id);
      if (error) { console.error("[admin-user-actions] reactivate failed:", error); return json({ error: "update_failed" }, 500); }
      return json({ ok: true, subscription_status: "active" });
    }

    if (action === "delete") {
      /* EXCLUIR PELO ADMIN CANCELA O STRIPE (pente fino 23/09/2026, B5). Apagar o
         usuário e deixar a cobrança viva era o pior dos mundos: cliente sem
         conta e cartão sendo debitado. Falha aqui não impede a exclusão, mas
         fica no log pra cancelar na mão. */
      try {
        const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
        const { data: perfil } = await svc.from("profiles").select("stripe_customer_id").eq("id", user_id).maybeSingle();
        const customerId = (perfil as { stripe_customer_id?: string | null } | null)?.stripe_customer_id;
        if (stripeKey && customerId) {
          const r = await fetch(`https://api.stripe.com/v1/subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=100`, {
            headers: { Authorization: `Bearer ${stripeKey}` },
          });
          const j = await r.json() as { data?: { id: string; status: string }[] };
          for (const sub of j.data ?? []) {
            if (sub.status === "canceled") continue;
            await fetch(`https://api.stripe.com/v1/subscriptions/${sub.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${stripeKey}` } });
            console.log("[admin-user-actions] stripe cancelado:", sub.id);
          }
        }
      } catch (e) { console.error("[admin-user-actions] cancelar stripe antes de excluir", e); }
      const { error } = await svc.auth.admin.deleteUser(user_id);
      if (error) {
        console.error("[admin-user-actions] delete failed:", error);
        return json({ error: "delete_failed" }, 500);
      }
      return json({ ok: true });
    }

    // Limpar conta: apaga TODO o conteúdo do usuário (posts, ideias, CRM, clientes,
    // cronograma, media kit, bio, hábitos, metas, personas, pilares, arquivos…) mas
    // MANTÉM a conta: login, plano, assinatura, cobrança, conexões (IG/Drive), push
    // e vínculos de agência. A função SQL descobre as tabelas em runtime.
    if (action === "wipe_data") {
      const { data: wiped, error } = await (svc.rpc as unknown as (
        fn: string, args: unknown,
      ) => Promise<{ data: unknown; error: unknown }>)(
        "admin_wipe_user_content", { _user_id: user_id },
      );
      if (error) {
        console.error("[admin-user-actions] wipe_data failed:", error);
        return json({ error: "wipe_failed" }, 500);
      }
      console.log("[admin-user-actions] wipe_data ok:", JSON.stringify(wiped));
      return json({ ok: true, result: wiped });
    }

    // Muda o plano do usuário (upgrade PF) e ativa se for plano pago.
    if (action === "set_plan") {
      const plan = String((body as { plan?: string }).plan ?? "");
      if (!["free", "trial", "essencial", "pro", "studio", "agency"].includes(plan)) return json({ error: "invalid_plan" }, 400);
      const patch: Record<string, unknown> = { plan };
      // Essencial entrou em 20/10/2026: sem ele aqui o admin não tinha como dar o plano de entrada.
      if (["essencial", "pro", "studio", "agency"].includes(plan)) patch.subscription_status = "active";
      const { error } = await svc.from("profiles").update(patch).eq("id", user_id);
      if (error) { console.error("[admin-user-actions] set_plan failed:", error); return json({ error: "update_failed" }, 500); }
      return json({ ok: true, plan });
    }

    // Lista os módulos + ativos + tipo da conta + info de agência (pros controles do admin).
    if (action === "get_modules") {
      const [{ data: mods }, { data: ent }, { data: tgt }, { count: seatsUsed }] = await Promise.all([
        svc.from("modules").select("code, name, coming_soon").order("sort_order"),
        svc.from("module_entitlements").select("module_code, status").eq("manager_id", user_id),
        svc.from("profiles").select("account_type, seat_limit, agency_owner_id, client_packs, paid_client_packs").eq("id", user_id).maybeSingle(),
        svc.from("profiles").select("id", { count: "exact", head: true }).eq("agency_owner_id", user_id),
      ]);
      const t = (tgt ?? {}) as {
        account_type?: string; seat_limit?: number; agency_owner_id?: string;
        client_packs?: number; paid_client_packs?: number;
      };
      const active = (ent ?? []).filter((e: { status?: string }) => e.status === "active").map((e: { module_code: string }) => e.module_code);
      let ownerName: string | null = null;
      if (t.agency_owner_id) {
        const { data: o } = await svc.from("profiles").select("name").eq("id", t.agency_owner_id).maybeSingle();
        ownerName = (o as { name?: string })?.name ?? null;
      }
      /* A CARTEIRA DO CRM É OUTRA COISA (Walter, 22/09/2026: "como eu aumento o
         número de clientes de uma social mídia? não tenho essa opção").

         Ele estava certo: não tinha. O que existia no painel era `seat_limit`,
         que é o número de CONTAS CRIA que a agência pode abrir pros clientes
         dela. O teto da carteira do CRM (o "9 de 13" da tela de Clientes) é
         outra conta, feita na função cria_limite_clientes:

             3 (base, fixa) + (client_packs + paid_client_packs) x 10

         `paid_client_packs` é o que o Stripe escreve quando a pessoa compra os
         pacotes de +10. `client_packs` é o lado de cortesia, e é o que o admin
         precisa poder mexer. Sem isso, dar mais clientes pra alguém só dava por
         UPDATE na mão no banco, porque a coluna é bloqueada pra `authenticated`
         (só service_role escreve) justamente pra ninguém aumentar o próprio
         teto pela API. Aqui a gente está DENTRO do service_role, com o admin já
         autenticado lá em cima, que é o lugar certo pra isso existir. */
      const cortesia = Number(t.client_packs ?? 0);
      const pagos = Number(t.paid_client_packs ?? 0);
      const { count: crmUsados } = await svc
        .from("crm_clients").select("id", { count: "exact", head: true })
        .eq("manager_id", user_id).is("deleted_at", null);

      return json({
        modules: mods ?? [], active,
        account_type: t.account_type ?? null,
        is_manager: t.account_type === "manager",
        seat_limit: t.seat_limit ?? 0,
        seats_used: seatsUsed ?? 0,
        agency_owner_id: t.agency_owner_id ?? null,
        agency_owner_name: ownerName,
        // Carteira do CRM: o que o admin dá, o que o cliente pagou e o teto.
        client_packs: cortesia,
        paid_client_packs: pagos,
        crm_limit: 3 + (cortesia + pagos) * 10,
        crm_used: crmUsados ?? 0,
      });
    }

    // Define os assentos de agência da conta (nº de contas Cria que ela abre).
    if (action === "set_seats") {
      const seats = Math.max(0, Math.min(200, Number((body as { seats?: number }).seats) || 0));
      const { error } = await svc.from("profiles").update({ seat_limit: seats }).eq("id", user_id);
      if (error) { console.error("[admin-user-actions] set_seats failed:", error); return json({ error: "update_failed" }, 500); }
      return json({ ok: true, seat_limit: seats });
    }

    /* Pacotes de CORTESIA da carteira do CRM. Não encosta em
       `paid_client_packs`: aquilo é espelho do Stripe e quem manda lá é o
       webhook. Se o admin escrevesse por cima, o próximo evento da assinatura
       desfaria em silêncio e ninguém entenderia por quê. */
    if (action === "set_client_packs") {
      const packs = Math.max(0, Math.min(100, Number((body as { packs?: number }).packs) || 0));
      const { error } = await svc.from("profiles").update({ client_packs: packs }).eq("id", user_id);
      if (error) { console.error("[admin-user-actions] set_client_packs failed:", error); return json({ error: "update_failed" }, 500); }
      const { data: p } = await svc.from("profiles").select("paid_client_packs").eq("id", user_id).maybeSingle();
      const pagos = Number((p as { paid_client_packs?: number } | null)?.paid_client_packs ?? 0);
      return json({ ok: true, client_packs: packs, crm_limit: 3 + (packs + pagos) * 10 });
    }

    // Liga/desliga um módulo (add-on) pra conta.
    if (action === "set_module") {
      const moduleCode = String((body as { module_code?: string }).module_code ?? "");
      const enabled = (body as { enabled?: boolean }).enabled === true;
      if (!moduleCode) return json({ error: "missing_module" }, 400);
      const { data: ex } = await svc.from("module_entitlements").select("id").eq("manager_id", user_id).eq("module_code", moduleCode).maybeSingle();
      if (enabled) {
        if (ex) await svc.from("module_entitlements").update({ status: "active", updated_at: new Date().toISOString() }).eq("id", (ex as { id: string }).id);
        else await svc.from("module_entitlements").insert({ manager_id: user_id, module_code: moduleCode, status: "active" });
      } else if (ex) {
        await svc.from("module_entitlements").delete().eq("id", (ex as { id: string }).id);
      }
      return json({ ok: true, module_code: moduleCode, enabled });
    }

    /* E-MAIL DO ADMIN PRA UMA CONTA (Walter, 28/12/2026). O botão "mandar
       e-mail" estava desligado no Piloto desde novembro. Vai como e-mail de
       gente, sem moldura, assinado por "Gabi e Walter", com reply-to na caixa
       de respostas: a resposta cai em Admin > Conversas. Mesmo formato do
       email-responder. {nome} no texto vira o primeiro nome da pessoa. */
    if (action === "send_email") {
      const assunto = String((body as { assunto?: string }).assunto ?? "").trim().slice(0, 180);
      const textoBase = String((body as { texto?: string }).texto ?? "").trim().slice(0, 5000);
      if (assunto.length < 2 || textoBase.length < 2) return json({ error: "dados" }, 400);
      const { data: userData } = await svc.auth.admin.getUserById(user_id);
      const email = userData?.user?.email;
      if (!email) return json({ error: "user_email_not_found" }, 404);
      const primeiro = String(target.name ?? "").trim().split(/\s+/)[0] || "";
      const texto = textoBase.replace(/\{nome\}/g, primeiro).replace(/^(Oi|Olá),?\s*,/i, "$1,");
      const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1E1A17;">${
        texto.split(/\n{2,}/).map((par) => `<p style="margin:0 0 14px;">${escapeHtml(par).replace(/\n/g, "<br>")}</p>`).join("")
      }</div>`;
      const mid = crypto.randomUUID();
      const { error } = await svc.rpc("enqueue_email", {
        queue_name: "transactional_emails",
        payload: {
          to: email, subject: assunto, from: REMETENTE_PESSOAL(),
          ...(RESPOSTAS_PARA() ? { reply_to: RESPOSTAS_PARA() } : {}),
          sender_domain: "notify.criasocialclub.com.br", purpose: "transactional",
          html, text: texto, label: "admin_email", idempotency_key: mid, message_id: mid,
          queued_at: new Date().toISOString(),
        },
      });
      if (error) return json({ error: "fila", detalhe: error.message }, 500);
      return json({ ok: true, email });
    }

    if (action === "resend_access") {
      const { data: userData, error: getErr } = await svc.auth.admin.getUserById(user_id);
      if (getErr || !userData?.user?.email) {
        console.error("[admin-user-actions] getUserById failed:", getErr);
        return json({ error: "user_email_not_found" }, 404);
      }
      const email = userData.user.email;

      const origin = resolveAppUrl(req); // F13: origin validado, não o header cru
      const redirectTo = origin + "/app/trocar-senha";
      const { data: linkData, error: linkErr } = await svc.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo },
      });
      if (linkErr || !linkData?.properties?.action_link) {
        console.error("[admin-user-actions] generateLink failed:", linkErr);
        return json({ error: "link_failed" }, 500);
      }
      // Link branded do CRIA (não expõe supabase.co).
      const hashed = linkData.properties.hashed_token;
      const actionLink = hashed
        ? `${origin}/ativar?th=${hashed}&type=recovery&to=${encodeURIComponent("/app/trocar-senha")}`
        : linkData.properties.action_link;

      const html = emailHtml({
        title: "Redefina sua senha",
        paragraph: "O administrador do Cria gerou um link para você definir uma nova senha. Clique no botão abaixo para continuar.",
        buttonLabel: "Definir nova senha",
        actionLink,
        secondary: `Se o botão não funcionar, copie e cole este link no navegador:<br/><span style="word-break:break-all;color:#6b7280">${escapeHtml(actionLink)}</span>`,
      });
      const messageId = crypto.randomUUID();
      const unsubscribeToken = await ensureUnsubscribeToken(svc, email);
      await svc.rpc("enqueue_email", {
        queue_name: "transactional_emails",
        payload: {
          to: email, subject: "Redefina sua senha no Cria",
          from: REMETENTE_CRIA,
          sender_domain: "notify.criasocialclub.com.br",
          purpose: "transactional",
          html, text: `Redefina sua senha: ${actionLink}`,
          label: "admin_resend_access", idempotency_key: messageId, unsubscribe_token: unsubscribeToken,
          message_id: messageId, queued_at: new Date().toISOString(),
        },
      });
      // Devolve o link pro admin colar no WhatsApp na hora, sem depender do e-mail
      // chegar (o link vence em ~1h e so funciona uma vez, entao o caminho rapido
      // importa).
      return json({ ok: true, email, actionLink });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (e) {
    await registrarErro(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), "admin-user-actions", mensagemDe(e));
    return json({ error: "internal_error" }, 500);
  }
});
