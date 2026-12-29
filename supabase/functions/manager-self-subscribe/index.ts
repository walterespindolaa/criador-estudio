import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { recusarTokenDeIA } from "../_shared/sem-token-de-ia.ts";
import { molduraCria, REMETENTE_CRIA } from "../_shared/email-moldura.ts";
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

async function ensureUnsubscribeToken(svc: SupabaseClient, email: string): Promise<string> {
  const token = crypto.randomUUID();
  await svc.from("email_unsubscribe_tokens").upsert({ email, token }, { onConflict: "email", ignoreDuplicates: true });
  const { data, error } = await svc.from("email_unsubscribe_tokens").select("token").eq("email", email).single();
  if (error || !data?.token) throw new Error("could_not_get_unsubscribe_token");
  return data.token as string;
}

// Origin confiável pro link (F13): APP_URL fixo ou allow-list, caindo no
// canônico. Nunca monta o link só com o header Origin cru.
const CANONICAL_APP_URL = "https://app.criasocialclub.com.br";
function resolveAppUrl(req: Request): string {
  const fixed = Deno.env.get("APP_URL");
  if (fixed) return fixed.replace(/\/+$/, "");
  const origin = req.headers.get("origin") ?? "";
  const allow = ["https://app.criasocialclub.com.br", "https://criasocialclub.com.br", "https://www.criasocialclub.com.br"];
  if (allow.includes(origin)) return origin;
  /* SEM CURINGA DE PREVIEW (pente fino 23/09/2026, S1). Aceitar qualquer
     *.lovable.app vindo do Origin deixava um atacante mandar o link de senha
     da vítima pra um domínio dele. Preview do Lovable usa APP_URL ou cai no
     canônico, que também funciona. */
  return CANONICAL_APP_URL;
}

function emailHtml(opts: {
  title: string;
  paragraph: string;
  buttonLabel: string;
  actionLink: string;
  secondary: string;
}): string {
  return molduraCria({
    tag: "Assinatura", tema: "rosa", titulo: opts.title,
    corpoHtml: opts.paragraph,
    botao: { texto: opts.buttonLabel, url: opts.actionLink }, linkReserva: true,
    notaHtml: opts.secondary,
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  // Walter, 29/12/2026: token de IA (conector) não entra aqui, só sessão do app.
  const barradoIA = recusarTokenDeIA(req, cors);
  if (barradoIA) return barradoIA;
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "unauthorized" }, 401);

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user || !user.email) return json({ error: "unauthorized" }, 401);

    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Caller precisa ser manager
    const { data: caller } = await svc.from("profiles").select("name, account_type").eq("id", user.id).single();
    if (caller?.account_type !== "manager") return json({ error: "forbidden_not_manager" }, 403);

    const body = await req.json();
    const { email, plan, partner_code } = body as { email?: string; plan?: string; partner_code?: string };
    if (!email || !plan) return json({ error: "missing_fields" }, 400);

    const normEmail = String(email).trim().toLowerCase();
    const managerEmail = user.email.toLowerCase();
    if (normEmail === managerEmail) {
      return json({ error: "use_different_email" }, 400);
    }

    const validPlans = ["pro", "studio"];
    if (!validPlans.includes(plan)) return json({ error: "invalid_plan" }, 400);

    console.log("[manager-self-subscribe] start", { manager: user.id, pfEmail: normEmail, plan });

    // Existe?
    // Walter, 29/12/2026: listUsers() devolve só as 50 primeiras contas; com mais de
    // 200 no Cria, quem já tinha conta era tratado como novo e o convite falhava.
    const { data: existingUid } = await svc.rpc("get_user_id_by_email", { _email: normEmail });
    const existing = typeof existingUid === "string" && existingUid ? { id: existingUid } : null;

    const origin = resolveAppUrl(req);
    const redirectTo = origin + "/app/assinar";
    const type: "magiclink" | "invite" = existing ? "magiclink" : "invite";
    const { data: linkData, error: linkErr } = await svc.auth.admin.generateLink({
      type,
      email: normEmail,
      options: { redirectTo },
    });
    if (linkErr || !linkData?.properties?.action_link || !linkData.user) {
      console.error("[manager-self-subscribe] generateLink failed:", linkErr);
      return json({ error: "link_failed" }, 400);
    }
    // Link branded do CRIA (não expõe supabase.co).
    const hashed = linkData.properties.hashed_token;
    const actionLink = hashed
      ? `${origin}/ativar?th=${hashed}&type=${type}&to=${encodeURIComponent("/app/assinar")}`
      : linkData.properties.action_link;
    const pfUserId = linkData.user.id;

    // Vínculo PENDENTE: manager gerencia a conta PF (PF é owner_id; manager fica em member_*).
    // O webhook do Stripe ativa quando o pagamento confirmar.
    const { error: upsertErr } = await svc.from("account_members").upsert({
      owner_id: pfUserId,
      member_email: managerEmail,
      member_id: user.id,
      role: "manager",
      status: "pending",
      pending_self_subscribe: true,
    }, { onConflict: "owner_id,member_email" });
    if (upsertErr) {
      console.error("[manager-self-subscribe] account_members upsert failed:", upsertErr);
      return json({ error: "link_membership_failed" }, 500);
    }

    // Salvar partner_code preferido no metadata da PF, o checkout vai ler isso depois.
    if (partner_code) {
      await svc.auth.admin.updateUserById(pfUserId, {
        user_metadata: {
          ...(linkData.user.user_metadata ?? {}),
          self_subscribe_partner_code: partner_code,
          self_subscribe_plan: plan,
        },
      });
    } else {
      await svc.auth.admin.updateUserById(pfUserId, {
        user_metadata: {
          ...(linkData.user.user_metadata ?? {}),
          self_subscribe_plan: plan,
        },
      });
    }

    // Email pra PF com magic link → cai em /app/assinar pra completar checkout
    const html = emailHtml({
      title: "Confirme seu acesso e finalize a assinatura",
      paragraph:
        "Você (ou sua social media) iniciou uma assinatura do Cria pra essa conta. Clique no botão pra acessar e finalizar o pagamento, você define sua senha e cai direto na tela de assinatura.",
      buttonLabel: "Acessar e assinar",
      actionLink,
      secondary: `Se o botão não funcionar, copie este link no navegador:<br/><span style="word-break:break-all;color:#6b7280">${actionLink}</span>`,
    });
    const messageId = crypto.randomUUID();
    const unsubscribeToken = await ensureUnsubscribeToken(svc, normEmail);
    await svc.rpc("enqueue_email", {
      queue_name: "transactional_emails",
      payload: {
        to: normEmail,
        subject: "Finalize sua assinatura no Cria",
        from: REMETENTE_CRIA,
        sender_domain: "notify.criasocialclub.com.br",
        purpose: "transactional",
        html,
        text: `Confirme seu acesso e finalize a assinatura no Cria: ${actionLink}`,
        label: existing ? "self_subscribe_existing" : "self_subscribe_new",
        idempotency_key: messageId,
        unsubscribe_token: unsubscribeToken,
        message_id: messageId,
        queued_at: new Date().toISOString(),
      },
    });

    console.log("[manager-self-subscribe] ok", { pfUserId, existing: !!existing });
    return json({ ok: true, email: normEmail, pf_user_id: pfUserId, existed: !!existing });
  } catch (e) {
    console.error("[manager-self-subscribe] unhandled error:", e);
    return json({ error: "internal_error" }, 500);
  }
});
