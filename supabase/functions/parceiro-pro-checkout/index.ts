import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@14";

/* PARCEIRO PRO (Walter, 31/12/2026): o plano pago do prestador (designer,
   editor de vídeo, filmmaker). R$ 14,90 por mês no cartão, assinatura no
   Stripe; ou 3 meses no Pix por R$ 39,90, à vista (conta Stripe brasileira não
   faz Pix recorrente, mesmo caminho do Destaque de 30/10/2026).

   Molde: criakut-destaque-checkout. As mesmas regras de segurança de lá:
   usuário logado, volta só pra dentro do Cria, origem conferida, nada de
   segredo em log, e quem libera o plano é o webhook, nunca esta função.

   Nasce desligado: só vende com a chave 'parceiro_pro_ativo' ligada em
   criakut_config. Não gera comissão de parceira (o webhook pula kind=parceiro_pro).

   AÇÕES
     assinar   cartão, assinatura mensal no preço STRIPE_PARCEIRO_PRO_PRICE_ID
     pix       3 meses à vista
     avulso    mais 15 dias de anúncio no Criakut, pagamento único. Precisa do
               preço STRIPE_PARCEIRO_PRO_AVULSO_PRICE_ID e da chave
               'parceiro_pro_avulso_ativo'. Só pra quem é Pro.
     cancelar  marca a assinatura pra acabar no fim do período já pago
     reativar  desfaz o cancelamento antes de o período acabar
     gerenciar portal do Stripe (trocar cartão, ver recibos)

   "O preço de lançamento vale enquanto a pessoa nao cancelar" (Walter): a
   assinatura guarda o preço com que nasceu. Quando o preço subir, troca-se o
   segredo STRIPE_PARCEIRO_PRO_PRICE_ID pelo preço novo: quem já assina continua
   no antigo, quem entrar depois paga o novo. */

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
  apiVersion: "2024-06-20",
  httpClient: Stripe.createFetchHttpClient(),
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const PRICE_ID = Deno.env.get("STRIPE_PARCEIRO_PRO_PRICE_ID") ?? "";
const AVULSO_PRICE_ID = Deno.env.get("STRIPE_PARCEIRO_PRO_AVULSO_PRICE_ID") ?? "";
// Pix de 3 meses: mesmo valor do Pix do Destaque. Se existir preço cadastrado
// (STRIPE_PARCEIRO_PRO_PIX_PRICE_ID), usa ele; sem ele, monta na hora.
const PIX_PRICE_ID = Deno.env.get("STRIPE_PARCEIRO_PRO_PIX_PRICE_ID") ?? "";
const PIX_CENTAVOS = 3990;
const DIAS_AVULSO = 15;

const ACOES = ["assinar", "pix", "avulso", "cancelar", "reativar", "gerenciar"] as const;
type Acao = (typeof ACOES)[number];

type LinhaPro = {
  status: string | null; stripe_subscription_id: string | null; pix_ate: string | null;
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "unauthorized" }, 401);
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const acao: Acao = ACOES.includes(body?.acao) ? body.acao : "assinar";
    // Volta só pra tela do plano (nada de URL de fora vinda do navegador).
    const volta = "/socialmidia/parceiro-pro";
    // Só o site do Cria e o teste local; qualquer outro endereço (inclusive o
    // capacitor://localhost do app de loja) cai no site. Mesma regra do Destaque.
    const SITE = "https://app.criasocialclub.com.br";
    const pedida = req.headers.get("origin");
    const origin = pedida && (pedida === SITE || /^https?:\/\/localhost(:\d+)?$/.test(pedida)) ? pedida : SITE;

    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: profile } = await svc.from("profiles").select("stripe_customer_id, name").eq("id", user.id).maybeSingle();
    let customerId = (profile as { stripe_customer_id: string | null } | null)?.stripe_customer_id ?? undefined;

    const { data: linha } = await svc.from("parceiro_pro")
      .select("status, stripe_subscription_id, pix_ate").eq("user_id", user.id).maybeSingle();
    const pro = linha as LinhaPro | null;
    const noCartao = !!pro && ["active", "trialing", "past_due"].includes(pro.status ?? "");
    const noPix = !!pro?.pix_ate && new Date(pro.pix_ate) > new Date();

    if (acao === "gerenciar") {
      if (!customerId) return json({ error: "sem_assinatura" }, 404);
      const portal = await stripe.billingPortal.sessions.create({ customer: customerId, return_url: `${origin}${volta}` });
      return json({ url: portal.url });
    }

    /* CANCELAR NO FIM DO PERÍODO. A pessoa continua Pro até o último dia que já
       pagou; o Stripe encerra sozinho e manda `subscription.deleted`. Só mexe
       na assinatura que está gravada no nome dela (nunca num id vindo do
       navegador). */
    if (acao === "cancelar" || acao === "reativar") {
      if (!noCartao || !pro?.stripe_subscription_id) return json({ error: "sem_assinatura" }, 404);
      const sub = await stripe.subscriptions.update(pro.stripe_subscription_id, { cancel_at_period_end: acao === "cancelar" });
      // O webhook (`subscription.updated`) grava de novo; aqui é só pra tela já
      // voltar certa, sem esperar o evento.
      await svc.from("parceiro_pro")
        .update({ cancela_no_fim: sub.cancel_at_period_end === true, atualizado_em: new Date().toISOString() })
        .eq("user_id", user.id);
      return json({
        ok: true, cancela_no_fim: sub.cancel_at_period_end === true,
        vale_ate: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
      });
    }

    // Daqui pra baixo é compra. Venda ligada?
    const chave = acao === "avulso" ? "parceiro_pro_avulso_ativo" : "parceiro_pro_ativo";
    const { data: cfg } = await svc.from("criakut_config").select("valor").eq("chave", chave).maybeSingle();
    if ((cfg as { valor: unknown } | null)?.valor !== true) return json({ error: "desligado" }, 403);

    // O plano é do prestador: quem não é não compra (o banco confere).
    const { data: prestador } = await svc.rpc("eh_prestador", { _u: user.id });
    if (prestador !== true) return json({ error: "nao_e_prestador" }, 403);

    if (acao === "avulso") {
      if (!AVULSO_PRICE_ID) return json({ error: "desligado" }, 403);
      if (!noCartao && !noPix) return json({ error: "precisa_ser_pro" }, 403);
      // As mesmas condições de ligar o anúncio: página no ar, não é criadora.
      const { data: perfil } = await svc.from("criakut_perfis").select("publicado, funcao, suspensa_em").eq("user_id", user.id).maybeSingle();
      const p = perfil as { publicado: boolean; funcao: string; suspensa_em: string | null } | null;
      if (!p || !p.publicado || p.suspensa_em) return json({ error: "pagina_escondida" }, 403);
      if (p.funcao === "criadora") return json({ error: "criadora" }, 403);
    } else {
      // Quem já paga no cartão não compra outro cartão nem Pix. Pix por cima de
      // Pix pode: soma mais 90 dias ao que já tem (renovação antecipada).
      if (noCartao) return json({ error: "ja_ativo" }, 409);
      if (acao === "assinar" && noPix) return json({ error: "ja_ativo_pix" }, 409);
      if (acao === "assinar" && !PRICE_ID) return json({ error: "desligado" }, 403);
    }

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email, name: (profile as { name: string | null } | null)?.name ?? undefined,
        metadata: { app: "cria", user_id: user.id },
      });
      customerId = customer.id;
      await svc.from("profiles").update({ stripe_customer_id: customerId }).eq("id", user.id);
    }

    // Sem `user_id` na metadata de propósito: o webhook trata user_id como
    // plano-base do criador. Aqui o dono vai em `pro_user`.
    if (acao === "avulso") {
      const meta = { app: "cria", kind: "parceiro_pro_avulso", pro_user: user.id, dias: String(DIAS_AVULSO) };
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer: customerId,
        payment_method_types: ["card", "pix"],
        line_items: [{ price: AVULSO_PRICE_ID, quantity: 1 }],
        metadata: meta,
        payment_intent_data: { metadata: meta },
        success_url: `${origin}${volta}?pro=avulso`,
        cancel_url: `${origin}${volta}?pro=cancelado`,
      });
      return json({ url: session.url });
    }

    if (acao === "pix") {
      const meta = { app: "cria", kind: "parceiro_pro_pix", pro_user: user.id };
      const item: Stripe.Checkout.SessionCreateParams.LineItem = PIX_PRICE_ID
        ? { price: PIX_PRICE_ID, quantity: 1 }
        : { quantity: 1, price_data: { currency: "brl", unit_amount: PIX_CENTAVOS,
            product_data: { name: "Cria Parceiro Pro · 3 meses (Pix)" } } };
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer: customerId,
        payment_method_types: ["pix"],
        line_items: [item],
        metadata: meta,
        payment_intent_data: { metadata: meta },
        success_url: `${origin}${volta}?pro=pix`,
        cancel_url: `${origin}${volta}?pro=cancelado`,
      });
      return json({ url: session.url });
    }

    const meta = { app: "cria", kind: "parceiro_pro", pro_user: user.id };
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: PRICE_ID, quantity: 1 }],
      payment_method_types: ["card"],
      metadata: meta,
      subscription_data: { metadata: meta },
      success_url: `${origin}${volta}?pro=ok`,
      cancel_url: `${origin}${volta}?pro=cancelado`,
    });
    return json({ url: session.url });
  } catch (err) {
    console.error("[parceiro-pro-checkout] error:", err);
    return json({ error: "internal_error" }, 500);
  }
});
