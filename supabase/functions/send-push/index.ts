import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { apnsConfigurado, enviarApns, type AparelhoApple } from "../_shared/apns.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Chamada interna (gatilho do banco) usa um segredo; senão exige login.
    // Admin pode mandar pra qualquer audiência; usuário comum SÓ pra si mesmo
    // (é o botão "Enviar um teste pra este aparelho"). Antes qualquer não-admin
    // tomava 403 ali, e a ferramenta feita pra provar que o push funciona era
    // justamente a que quebrava pra 100% das criadoras (pente fino 04/09).
    const internalSecret = req.headers.get("x-internal-secret");
    const isInternal = !!internalSecret && internalSecret === Deno.env.get("INTERNAL_PUSH_SECRET");
    let somenteParaSi: string | null = null;
    if (!isInternal) {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) return json({ error: "unauthorized" }, 401);
      const userClient = createClient(
        Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } });
      const { data: { user } } = await userClient.auth.getUser();
      if (!user) return json({ error: "unauthorized" }, 401);
      const { data: caller } = await svc.from("profiles").select("role").eq("id", user.id).single();
      if (caller?.role !== "admin") somenteParaSi = user.id;
    }

    const body = await req.json();
    const { title, message, audience, url } = body;
    /* Walter, 29/12/2026: o gatilho do banco manda o id da linha do sino
       (notif_id, migration 20261229000021) e ele não era repassado ao aparelho.
       Agora vai no push da web e no da Apple: tocar no aviso marca a linha
       exata como lida. Só aceita formato de uuid. */
    const notifId: string | null = typeof body.notif_id === "string" && /^[0-9a-f-]{36}$/i.test(body.notif_id) ? body.notif_id : null;
    // Não-admin: o alvo é forçado pro próprio id, ignorando o que veio no corpo.
    const user_id: string | undefined = somenteParaSi ?? body.user_id;
    if (somenteParaSi && body.user_id && body.user_id !== somenteParaSi) {
      return json({ error: "forbidden" }, 403);
    }
    if (!message) return json({ error: "missing_message" }, 400);

    const pub = Deno.env.get("VAPID_PUBLIC_KEY");
    const priv = Deno.env.get("VAPID_PRIVATE_KEY");
    if (!pub || !priv) return json({ error: "vapid_not_configured" }, 500);
    webpush.setVapidDetails("mailto:contato@criasocialclub.com.br", pub, priv);
    const aud = audience ?? "todos";

    /* App de loja (Walter, 04/12/2026): o mesmo aviso vai pelo APNs pros iPhones
       com o app. Roda junto com o PWA e não atrasa nem derruba o envio da web. */
    const apple = enviarProApp(svc, { user_id, aud, title: title || "Cria", body: message, url: url || "/app", notifId });

    let q = svc.from("push_subscriptions").select("endpoint, p256dh, auth, user_id, profiles!inner(account_type)");
    if (user_id) q = q.eq("user_id", user_id);
    const { data: subs, error: erroSubs } = await q;
    // O erro era descartado. Se a consulta falhasse, a função respondia
    // "sent: 0" alegremente e ninguém nunca ia saber por quê.
    if (erroSubs) {
      console.error("[send-push] consulta de inscrições falhou:", erroSubs);
      return json({ error: "query_failed", detalhe: erroSubs.message }, 500);
    }

    // O cliente sem tipos do banco enxerga "profiles" como lista; na resposta é um objeto só (relação de muitos pra um).
    type Inscricao = { endpoint: string; p256dh: string; auth: string; user_id: string; profiles?: { account_type?: string | null } };
    const filtered = ((subs ?? []) as unknown as Inscricao[]).filter((s) => {
      if (user_id) return true; // alvo específico: manda pra todos os aparelhos dele
      const at = s.profiles?.account_type ?? null;
      if (aud === "social") return at === "manager";
      if (aud === "criadora") return at !== "manager";
      return true;
    });

    const payload = JSON.stringify({ title: title || "Cria", body: message, url: url || "/app", ...(notifId ? { notif_id: notifId } : {}) });
    const list = filtered as { endpoint: string; p256dh: string; auth: string }[];
    let sent = 0;
    const stale: string[] = [];
    const falhas: { code: number; motivo: string }[] = [];
    const BATCH = 50; // envia em lotes paralelos pra não estourar o tempo da function
    for (let i = 0; i < list.length; i += BATCH) {
      const chunk = list.slice(i, i + BATCH);
      const results = await Promise.allSettled(
        chunk.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)),
      );
      results.forEach((r, j) => {
        if (r.status === "fulfilled") { sent++; return; }
        const code = (r.reason as { statusCode?: number })?.statusCode;
        /* 404 e 410 são o aparelho que desinstalou: some da lista, normal.
           QUALQUER OUTRO código era engolido em silêncio, e é aí que mora o
           problema difícil: 403 é chave VAPID errada, 400 é payload torto, 429
           é excesso. Todos davam exatamente o mesmo sintoma ("tudo funciona,
           nada chega") sem deixar rastro nenhum. */
        if (code === 404 || code === 410) { stale.push(chunk[j].endpoint); return; }
        const motivo = (r.reason as { body?: string; message?: string });
        console.error(`[send-push] falhou ${code ?? "sem código"}:`, motivo?.body || motivo?.message);
        falhas.push({ code: code ?? 0, motivo: String(motivo?.body || motivo?.message || "").slice(0, 200) });
      });
    }
    // limpa inscrições mortas de uma vez
    if (stale.length) await svc.from("push_subscriptions").delete().in("endpoint", stale);
    /* Devolve o diagnóstico junto: quem chamou consegue mostrar na tela o
       motivo real em vez de um "não foi possível" que não ajuda ninguém. */
    const app = await apple;
    return json({
      ok: true, sent,
      aparelhos: list.length,
      removidos: stale.length,
      falhas: falhas.slice(0, 5),
      app,
    });
  } catch (e) {
    console.error("[send-push] error:", e);
    return json({ error: "internal_error" }, 500);
  }
});

// O cliente do serviço já tipado como "any" no createClient sem tipos do banco.
// deno-lint-ignore no-explicit-any
type Svc = any;

/* Envio pro app de loja. Sem a chave da Apple nos segredos, não faz nada. Mesmo
   filtro de público do PWA: alvo específico manda pra todos os aparelhos dele;
   aviso geral respeita social mídia ou criadora pelo account_type. */
async function enviarProApp(
  svc: Svc,
  a: { user_id?: string; aud: string; title: string; body: string; url: string; notifId?: string | null },
): Promise<{ ligado: boolean; sent?: number; aparelhos?: number; removidos?: number; falhas?: { status: number; motivo?: string }[] }> {
  if (!apnsConfigurado()) return { ligado: false };
  try {
    let q = svc.from("push_aparelhos").select("token, ambiente, user_id").eq("plataforma", "ios");
    if (a.user_id) q = q.eq("user_id", a.user_id);
    const { data, error } = await q;
    if (error) { console.error("[send-push] aparelhos do app:", error); return { ligado: true, sent: 0, falhas: [{ status: 0, motivo: error.message }] }; }
    let lista = (data ?? []) as (AparelhoApple & { user_id: string })[];
    if (!a.user_id && a.aud !== "todos" && lista.length) {
      const ids = [...new Set(lista.map((x) => x.user_id))];
      const { data: perfis } = await svc.from("profiles").select("id, account_type").in("id", ids);
      const tipo = new Map(((perfis ?? []) as { id: string; account_type: string | null }[]).map((p) => [p.id, p.account_type]));
      lista = lista.filter((x) => (a.aud === "social" ? tipo.get(x.user_id) === "manager" : tipo.get(x.user_id) !== "manager"));
    }
    let sent = 0;
    const mortos: string[] = [];
    const trocar: { token: string; ambiente: string }[] = [];
    const falhas: { status: number; motivo?: string }[] = [];
    for (let i = 0; i < lista.length; i += 50) {
      const lote = lista.slice(i, i + 50);
      const res = await Promise.all(lote.map((x) => enviarApns(x, { title: a.title, body: a.body, url: a.url, notifId: a.notifId })));
      res.forEach((r, j) => {
        if (r.ok && r.ambiente !== lote[j].ambiente) trocar.push({ token: lote[j].token, ambiente: r.ambiente });
        if (r.ok) { sent++; return; }
        if (r.morto) { mortos.push(lote[j].token); return; }
        console.error(`[send-push] APNs falhou ${r.status}:`, r.motivo);
        falhas.push({ status: r.status, motivo: r.motivo });
      });
    }
    if (mortos.length) await svc.from("push_aparelhos").delete().in("token", mortos);
    for (const t of trocar) await svc.from("push_aparelhos").update({ ambiente: t.ambiente }).eq("token", t.token);
    return { ligado: true, sent, aparelhos: lista.length, removidos: mortos.length, falhas: falhas.slice(0, 5) };
  } catch (e) {
    console.error("[send-push] app:", e);
    return { ligado: true, sent: 0, falhas: [{ status: 0, motivo: String((e as Error)?.message ?? e).slice(0, 200) }] };
  }
}
