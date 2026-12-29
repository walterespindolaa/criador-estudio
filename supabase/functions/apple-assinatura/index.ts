// ASSINATURA PELA APPLE (Walter, 26/11/2026: "Sim, pela Apple"). Só o app do
// iPhone compra pela Apple; site e PWA seguem no Stripe (stripe-webhook).
//
// Recebe dois tipos de chamada:
// 1. Do app, logo depois da compra ou do "Restaurar compras": { recibo } com a
//    sessão da pessoa. Libera o plano na hora, sem esperar a Apple avisar.
// 2. Da Apple (App Store Server Notifications v2): { signedPayload }. Renovou,
//    falhou a cobrança, cancelou, expirou, reembolsou: atualiza sozinho.
//    Endereço pra colar no App Store Connect:
//    https://ecbzfjzoqidowrsfsfih.supabase.co/functions/v1/apple-assinatura
//
// Tudo que chega é conferido com a assinatura da Apple (_shared/apple-jws).
// Grava em `subscriptions` (gateway apple) e no perfil, que é de onde o app lê
// o acesso (subscription_status, plan, storage_quota_bytes), igual ao Stripe.
import { createClient } from "npm:@supabase/supabase-js@2";
import { getCorsHeaders } from "../_shared/cors.ts";
import { verificarJwsApple } from "../_shared/apple-jws.ts";
import { registrarErro, mensagemDe } from "../_shared/log.ts";

const BUNDLE = "br.com.criasocialclub.app";
const PLANO_DO_PRODUTO: Record<string, "essencial" | "pro" | "studio"> = {
  "br.com.criasocialclub.app.essencial.mensal": "essencial",
  "br.com.criasocialclub.app.pro.mensal": "pro",
  "br.com.criasocialclub.app.studio.mensal": "studio",
};
// Mantém em sincronia com o stripe-webhook e o src/lib/plans.ts.
const STORAGE_BY_PLAN: Record<string, number> = { essencial: 524288000, pro: 5368709120, studio: 16106127360 };

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

type Transacao = {
  bundleId?: string; productId?: string; transactionId?: string; originalTransactionId?: string;
  appAccountToken?: string; purchaseDate?: number; expiresDate?: number; revocationDate?: number;
  price?: number; currency?: string; environment?: string;
};
type Aviso = { notificationType?: string; subtype?: string; data?: { signedTransactionInfo?: string; bundleId?: string } };

function statusDe(t: Transacao, tipo?: string, subtipo?: string): "active" | "past_due" | "canceled" {
  if (t.revocationDate || tipo === "REFUND" || tipo === "REVOKE") return "canceled";
  // Cobrança falhou, mas a Apple ainda dá o período de carência: segue com acesso.
  if (tipo === "DID_FAIL_TO_RENEW") return subtipo === "GRACE_PERIOD" ? "past_due" : "canceled";
  if (tipo === "EXPIRED" || tipo === "GRACE_PERIOD_EXPIRED") return "canceled";
  return t.expiresDate && t.expiresDate > Date.now() ? "active" : "canceled";
}

async function contaDaTransacao(t: Transacao): Promise<string | null> {
  if (t.appAccountToken) return t.appAccountToken.toLowerCase();
  const { data } = await supabase.from("subscriptions").select("user_id")
    .eq("gateway", "apple").eq("gateway_subscription_id", t.originalTransactionId ?? "").maybeSingle();
  return (data as { user_id: string } | null)?.user_id ?? null;
}

async function aplicar(t: Transacao, conta: string, status: "active" | "past_due" | "canceled") {
  const plano = PLANO_DO_PRODUTO[t.productId ?? ""];
  if (!plano) throw new Error(`produto_desconhecido:${t.productId}`);
  const linha = {
    user_id: conta,
    gateway: "apple",
    gateway_subscription_id: t.originalTransactionId ?? null,
    gateway_payment_id: t.transactionId ?? null,
    status,
    plan: plano,
    amount_cents: typeof t.price === "number" ? Math.round(t.price / 10) : null, // a Apple manda em milésimos
    currency: t.currency ?? "BRL",
    current_period_start: t.purchaseDate ? new Date(t.purchaseDate).toISOString() : null,
    current_period_end: t.expiresDate ? new Date(t.expiresDate).toISOString() : null,
    canceled_at: status === "canceled" ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };
  // Walter, 29/12/2026 (auditoria): a Apple diz se a compra é de verdade
  // (Production) ou de teste (Sandbox, que a revisão da App Store e o TestFlight
  // usam). Antes isso era ignorado e uma compra de teste ficava igual a uma
  // paga. Sandbox NÃO é recusado (a revisão precisa passar); fica gravado na
  // coluna `ambiente` e no log, pra dar pra separar receita de teste.
  const ambiente = typeof t.environment === "string" ? t.environment.slice(0, 20) : null;
  console.log(`[apple-assinatura] ambiente=${ambiente ?? "?"} produto=${t.productId} status=${status}`);
  const { data: existe } = await supabase.from("subscriptions").select("id")
    .eq("gateway", "apple").eq("gateway_subscription_id", linha.gateway_subscription_id ?? "").maybeSingle();
  const gravar = (dados: Record<string, unknown>) => existe
    ? supabase.from("subscriptions").update(dados).eq("id", (existe as { id: string }).id)
    : supabase.from("subscriptions").insert(dados);
  let r = await gravar({ ...linha, ambiente });
  // Se a função subir antes da migration da coluna `ambiente`, grava sem ela:
  // a compra não pode falhar por causa de um campo de registro.
  if (r.error && /ambiente/.test(r.error.message)) r = await gravar(linha);
  if (r.error) throw new Error(`subscriptions: ${r.error.message}`);

  // Perfil: é dele que o app lê o acesso. Quem também assina pelo site (Stripe)
  // não perde o acesso quando a assinatura da Apple acaba.
  const { data: p } = await supabase.from("profiles").select("stripe_subscription_id, subscription_status").eq("id", conta).maybeSingle();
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

  let corpo: { recibo?: string; signedPayload?: string };
  try { corpo = await req.json(); } catch { return responder({ ok: false, erro: "json" }, 400); }

  try {
    // 2. Aviso da Apple.
    if (corpo.signedPayload) {
      const aviso = await verificarJwsApple<Aviso>(corpo.signedPayload);
      if (aviso.data?.bundleId && aviso.data.bundleId !== BUNDLE) return responder({ ok: false, erro: "bundle" }, 400);
      if (!aviso.data?.signedTransactionInfo) return responder({ ok: true, ignorado: aviso.notificationType }); // TEST etc.
      const t = await verificarJwsApple<Transacao>(aviso.data.signedTransactionInfo);
      if (t.bundleId !== BUNDLE) return responder({ ok: false, erro: "bundle" }, 400);
      const conta = await contaDaTransacao(t);
      // Sem conta ainda (o app não confirmou a compra): a Apple reenvia depois; 200 pra não insistir à toa.
      if (!conta) return responder({ ok: true, sem_conta: true });
      const plano = await aplicar(t, conta, statusDe(t, aviso.notificationType, aviso.subtype));
      return responder({ ok: true, plano });
    }

    // 1. Recibo vindo do app, com a sessão da pessoa.
    if (!corpo.recibo) return responder({ ok: false, erro: "sem_recibo" }, 400);
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: sessao } = await supabase.auth.getUser(token);
    const userId = sessao?.user?.id;
    if (!userId) return responder({ ok: false, erro: "sem_sessao" }, 401);

    const t = await verificarJwsApple<Transacao>(corpo.recibo);
    if (t.bundleId !== BUNDLE) return responder({ ok: false, erro: "bundle" }, 400);
    const conta = (t.appAccountToken ?? "").toLowerCase();
    // A compra foi feita pra própria conta ou pro Meu perfil dela (perfil_de), nunca pra outra.
    if (conta !== userId) {
      const { data: alvo } = await supabase.from("profiles").select("perfil_de").eq("id", conta).maybeSingle();
      if (!alvo || (alvo as { perfil_de: string | null }).perfil_de !== userId) return responder({ ok: false, erro: "conta_de_outra_pessoa" }, 403);
    }
    const plano = await aplicar(t, conta, statusDe(t));
    return responder({ ok: true, plano });
  } catch (e) {
    await registrarErro(supabase, "apple-assinatura", mensagemDe(e)).catch(() => {});
    return responder({ ok: false, erro: mensagemDe(e) }, 400);
  }
});
