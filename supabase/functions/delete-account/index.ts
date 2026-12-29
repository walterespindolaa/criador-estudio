import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { recusarTokenDeIA } from "../_shared/sem-token-de-ia.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@14";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
  apiVersion: "2024-06-20",
  httpClient: Stripe.createFetchHttpClient(),
});

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "https://localhost:8080",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const BUCKETS_TO_CLEAN = ["avatars", "media", "bio-media", "files"];

async function hashString(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function deleteUserStorage(supabase: ReturnType<typeof createClient>, userId: string) {
  for (const bucket of BUCKETS_TO_CLEAN) {
    try {
      const { data: files, error: listErr } = await supabase.storage
        .from(bucket)
        .list(userId, { limit: 1000 });

      if (listErr) {
        console.warn(`[delete-account] list bucket=${bucket} failed:`, listErr.message);
        continue;
      }
      if (!files || files.length === 0) continue;

      const paths = files.map((f) => `${userId}/${f.name}`);
      const { error: rmErr } = await supabase.storage.from(bucket).remove(paths);
      if (rmErr) {
        console.warn(`[delete-account] remove bucket=${bucket} failed:`, rmErr.message);
      }
    } catch (e) {
      console.warn(`[delete-account] bucket=${bucket} exception:`, e);
    }
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  // Walter, 29/12/2026: token de IA (conector) não entra aqui, só sessão do app.
  const barradoIA = recusarTokenDeIA(req, corsHeaders);
  if (barradoIA) return barradoIA;

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing Supabase credentials");
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: { user }, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "invalid_token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const confirmEmail = (body?.confirm_email ?? "").toString().trim().toLowerCase();
    const userEmail = (user.email ?? "").toLowerCase();

    if (!confirmEmail || confirmEmail !== userEmail) {
      return new Response(JSON.stringify({ error: "email_confirmation_mismatch" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Cancelar assinatura no Stripe (se houver) ───────────────
    try {
      const { data: profile } = await admin
        .from("profiles")
        .select("stripe_subscription_id, stripe_customer_id")
        .eq("id", user.id)
        .single();

      /* TODAS AS ASSINATURAS DO CUSTOMER (pente fino 23/09/2026, B5). Antes só a
         assinatura-base era cancelada; módulos, assentos de colaborador e
         pacotes de cliente são assinaturas separadas no mesmo customer e
         continuavam cobrando de uma conta que já não existia. */
      if (profile?.stripe_customer_id) {
        const lista = await stripe.subscriptions.list({ customer: profile.stripe_customer_id as string, status: "all", limit: 100 });
        for (const sub of lista.data) {
          if (sub.status === "canceled") continue;
          try {
            await stripe.subscriptions.cancel(sub.id);
            console.log("[delete-account] stripe subscription canceled:", sub.id);
          } catch (e) { console.error("[delete-account] cancel", sub.id, e); }
        }
      } else if (profile?.stripe_subscription_id) {
        await stripe.subscriptions.cancel(profile.stripe_subscription_id as string);
        console.log("[delete-account] stripe subscription canceled:", profile.stripe_subscription_id);
      }
    } catch (stripeErr) {
      // Não bloqueia o delete se o cancel falhar (ex: já cancelada).
      // Mas LOGA pra você ver depois, pode ser que precise cancelar manual.
      console.error("[delete-account] failed to cancel stripe subscription:", stripeErr);
    }
    // ────────────────────────────────────────────────────────────

    await deleteUserStorage(admin, user.id);

    const userIdHash = await hashString(user.id);
    const emailHash = await hashString(userEmail);

    await admin.from("account_deletion_log").insert({
      user_id_hash: userIdHash,
      email_hash: emailHash,
      request_metadata: {
        user_agent: req.headers.get("User-Agent") ?? null,
      },
    });

    const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
    if (delErr) {
      console.error("[delete-account] deleteUser failed:", delErr);
      return new Response(JSON.stringify({ error: "deletion_failed" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ deleted: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[delete-account] error:", err);
    return new Response(JSON.stringify({ error: "internal_error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
