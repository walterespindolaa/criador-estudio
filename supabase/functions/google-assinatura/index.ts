// ASSINATURA PELA GOOGLE PLAY (Walter, 24/12/2026: "quero ja avancar no google
// play"). Só o app do Android compra pela Google; site e PWA seguem no Stripe e
// o iPhone na Apple (apple-assinatura). Espelho daquela função.
//
// Recebe dois tipos de chamada:
// 1. Do app, logo depois da compra ou do "Restaurar compras": { token, produto }
//    com a sessão da pessoa. Confere na Google, confirma (acknowledge) e libera.
// 2. Da Google, pelo Pub/Sub (notificações em tempo real, RTDN):
//    { message: { data: base64 } }. Renovou, entrou em carência, cancelou,
//    expirou, foi revogada: atualiza sozinho.
//    Endereço pra assinatura push do tópico no Google Cloud:
//    https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/google-assinatura
//
// Nada que chega é aceito como verdade: em qualquer caso a função busca o estado
// da assinatura direto na Google Play Developer API (purchases.subscriptionsv2)
// com a conta de serviço. Um aviso falso só faz a função reler o estado real.
//
// Segredo necessário (Walter cola direto na Supabase, sem passar pelo chat):
//   GOOGLE_PLAY_SERVICE_ACCOUNT = o JSON inteiro da chave da conta de serviço,
//   com acesso de "Ver dados financeiros" e "Gerenciar pedidos e assinaturas"
//   na Play Console (Usuários e permissões).
import { createClient } from "npm:@supabase/supabase-js@2";
import { getCorsHeaders } from "../_shared/cors.ts";
import { registrarErro, mensagemDe } from "../_shared/log.ts";

const PACOTE = "br.com.criasocialclub.app";
const PLANO_DO_PRODUTO: Record<string, "essencial" | "pro" | "studio"> = {
  "br.com.criasocialclub.app.essencial.mensal": "essencial",
  "br.com.criasocialclub.app.pro.mensal": "pro",
  "br.com.criasocialclub.app.studio.mensal": "studio",
};
// Mantém em sincronia com o stripe-webhook, o apple-assinatura e o src/lib/plans.ts.
const STORAGE_BY_PLAN: Record<string, number> = { essencial: 524288000, pro: 5368709120, studio: 16106127360 };
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACOTE}/purchases`;

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

type Assinatura = {
  subscriptionState?: string;
  acknowledgementState?: string;
  linkedPurchaseToken?: string;
  latestOrderId?: string;
  startTime?: string;
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
  lineItems?: Array<{
    productId?: string; expiryTime?: string; latestSuccessfulOrderId?: string;
    autoRenewingPlan?: { recurringPrice?: { currencyCode?: string; units?: string; nanos?: number } };
  }>;
};

// ── Acesso à API com a conta de serviço (JWT assinado, OAuth 2.0) ──
const b64url = (b: Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : b;
  let s = ""; for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
let acessoGuardado: { token: string; vence: number } | null = null;

async function tokenDaGoogle(): Promise<string> {
  if (acessoGuardado && acessoGuardado.vence > Date.now() + 60_000) return acessoGuardado.token;
  const bruto = Deno.env.get("GOOGLE_PLAY_SERVICE_ACCOUNT");
  if (!bruto) throw new Error("google_nao_configurado");
  const sa = JSON.parse(bruto) as { client_email: string; private_key: string; token_uri?: string };
  const agora = Math.floor(Date.now() / 1000);
  const aud = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const cabeca = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const corpo = b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud, iat: agora, exp: agora + 3600,
  }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const chave = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const assinatura = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(`${cabeca}.${corpo}`)));
  const r = await fetch(aud, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cabeca}.${corpo}.${b64url(assinatura)}` }),
  });
  const j = await r.json().catch(() => ({})) as { access_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`google_token:${j.error ?? r.status}`);
  acessoGuardado = { token: j.access_token, vence: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return j.access_token;
}

async function lerAssinatura(token: string): Promise<Assinatura> {
  const r = await fetch(`${API}/subscriptionsv2/tokens/${encodeURIComponent(token)}`, {
    headers: { Authorization: `Bearer ${await tokenDaGoogle()}` },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`google_leitura:${r.status}:${(j as { error?: { message?: string } }).error?.message ?? ""}`);
  return j as Assinatura;
}

// Sem confirmar em 3 dias a Google cancela e devolve o dinheiro.
async function confirmar(produto: string, token: string) {
  const r = await fetch(`${API}/subscriptions/${encodeURIComponent(produto)}/tokens/${encodeURIComponent(token)}:acknowledge`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await tokenDaGoogle()}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!r.ok) throw new Error(`google_confirmar:${r.status}`);
}

function statusDe(a: Assinatura): "active" | "past_due" | "canceled" | "pendente" {
  const fim = Date.parse(a.lineItems?.[0]?.expiryTime ?? "");
  switch (a.subscriptionState) {
    case "SUBSCRIPTION_STATE_ACTIVE": return "active";
    // Cobrança falhou, mas a Google ainda dá a carência: segue com acesso.
    case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD": return "past_due";
    // Cancelada pela pessoa: vale até o fim do período já pago.
    case "SUBSCRIPTION_STATE_CANCELED": return fim > Date.now() ? "active" : "canceled";
    case "SUBSCRIPTION_STATE_PENDING": return "pendente";
    default: return "canceled"; // ON_HOLD, PAUSED, EXPIRED, PENDING_PURCHASE_CANCELED
  }
}

async function contaDaCompra(a: Assinatura, token: string): Promise<string | null> {
  const id = a.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  if (id) return id.toLowerCase();
  const { data } = await supabase.from("subscriptions").select("user_id")
    .eq("gateway", "google").eq("gateway_subscription_id", token).maybeSingle();
  return (data as { user_id: string } | null)?.user_id ?? null;
}

async function aplicar(a: Assinatura, token: string, conta: string, status: "active" | "past_due" | "canceled") {
  const item = a.lineItems?.[0];
  const plano = PLANO_DO_PRODUTO[item?.productId ?? ""];
  if (!plano) throw new Error(`produto_desconhecido:${item?.productId}`);
  const preco = item?.autoRenewingPlan?.recurringPrice;
  const linha = {
    user_id: conta,
    gateway: "google",
    gateway_subscription_id: token,
    gateway_payment_id: item?.latestSuccessfulOrderId ?? a.latestOrderId ?? null,
    status,
    plan: plano,
    amount_cents: preco ? Number(preco.units ?? 0) * 100 + Math.round((preco.nanos ?? 0) / 1e7) : null,
    currency: preco?.currencyCode ?? "BRL",
    current_period_start: a.startTime ?? null,
    current_period_end: item?.expiryTime ?? null,
    canceled_at: status === "canceled" ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };
  // Troca de plano gera token novo com linkedPurchaseToken apontando pro antigo:
  // a linha antiga passa a ser a mesma assinatura.
  const { data: existe } = await supabase.from("subscriptions").select("id")
    .eq("gateway", "google").in("gateway_subscription_id", [token, a.linkedPurchaseToken ?? token])
    .order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const r = existe
    ? await supabase.from("subscriptions").update(linha).eq("id", (existe as { id: string }).id)
    : await supabase.from("subscriptions").insert(linha);
  if (r.error) throw new Error(`subscriptions: ${r.error.message}`);

  // Perfil: é dele que o app lê o acesso. Quem também assina pelo site (Stripe)
  // não perde o acesso quando a assinatura da Google acaba.
  const { data: p } = await supabase.from("profiles").select("stripe_subscription_id").eq("id", conta).maybeSingle();
  if (!p) throw new Error("conta_inexistente");
  const temStripe = !!(p as { stripe_subscription_id: string | null }).stripe_subscription_id;
  if (status !== "canceled") {
    const u = await supabase.from("profiles").update({ subscription_status: status, plan: plano, storage_quota_bytes: STORAGE_BY_PLAN[plano] }).eq("id", conta);
    if (u.error) throw new Error(`profiles: ${u.error.message}`);
  } else if (!temStripe) {
    const u = await supabase.from("profiles").update({ subscription_status: "canceled" }).eq("id", conta);
    if (u.error) throw new Error(`profiles: ${u.error.message}`);
  }
  return plano;
}

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  const responder = (corpo: unknown, st = 200) => new Response(JSON.stringify(corpo), { status: st, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return responder({ ok: false, erro: "metodo" }, 405);

  let corpo: { token?: string; produto?: string; message?: { data?: string } };
  try { corpo = await req.json(); } catch { return responder({ ok: false, erro: "json" }, 400); }

  try {
    // 2. Aviso da Google pelo Pub/Sub.
    if (corpo.message?.data) {
      let aviso: { packageName?: string; subscriptionNotification?: { purchaseToken?: string }; testNotification?: unknown };
      try { aviso = JSON.parse(atob(corpo.message.data)); } catch { return responder({ ok: true, ignorado: "formato" }); }
      if (aviso.packageName && aviso.packageName !== PACOTE) return responder({ ok: true, ignorado: "pacote" });
      const token = aviso.subscriptionNotification?.purchaseToken;
      if (!token) return responder({ ok: true, ignorado: aviso.testNotification ? "teste" : "sem_assinatura" });
      const a = await lerAssinatura(token);
      const conta = await contaDaCompra(a, token);
      // Sem conta ainda: o app confirma em seguida. 200 pra Google não insistir à toa.
      if (!conta) return responder({ ok: true, sem_conta: true });
      const st = statusDe(a);
      if (st === "pendente") return responder({ ok: true, pendente: true });
      const plano = await aplicar(a, token, conta, st);
      return responder({ ok: true, plano });
    }

    // 1. Compra vinda do app, com a sessão da pessoa.
    if (!corpo.token || !corpo.produto) return responder({ ok: false, erro: "sem_compra" }, 400);
    const sessaoToken = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: sessao } = await supabase.auth.getUser(sessaoToken);
    const userId = sessao?.user?.id;
    if (!userId) return responder({ ok: false, erro: "sem_sessao" }, 401);

    const a = await lerAssinatura(corpo.token);
    if (a.lineItems?.[0]?.productId !== corpo.produto) return responder({ ok: false, erro: "produto_diferente" }, 400);
    const conta = (a.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? "").toLowerCase();
    if (!conta) return responder({ ok: false, erro: "compra_sem_conta" }, 400);
    // A compra foi feita pra própria conta ou pro Meu perfil dela (perfil_de), nunca pra outra.
    if (conta !== userId) {
      const { data: alvo } = await supabase.from("profiles").select("perfil_de").eq("id", conta).maybeSingle();
      if (!alvo || (alvo as { perfil_de: string | null }).perfil_de !== userId) return responder({ ok: false, erro: "conta_de_outra_pessoa" }, 403);
    }
    const st = statusDe(a);
    if (st === "pendente") return responder({ ok: false, erro: "A compra ainda está esperando o pagamento. O plano libera sozinho quando a Google confirmar." });
    if (a.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING" && st !== "canceled") await confirmar(corpo.produto, corpo.token);
    const plano = await aplicar(a, corpo.token, conta, st);
    if (st === "canceled") return responder({ ok: false, erro: "Essa assinatura da Google Play já acabou." });
    return responder({ ok: true, plano });
  } catch (e) {
    await registrarErro(supabase, "google-assinatura", mensagemDe(e)).catch(() => {});
    const m = mensagemDe(e);
    return responder({ ok: false, erro: m === "google_nao_configurado" ? "A assinatura pelo Android ainda não abriu." : m }, 400);
  }
});
