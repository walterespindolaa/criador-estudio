import { createClient } from "npm:@supabase/supabase-js@2";
import { registrarErro, mensagemDe } from "../_shared/log.ts";

/* ═══════════════════════════════════════════════════════════════════
   O QUE ACONTECEU COM CADA E-MAIL (Walter, 29/11/2026: "Sim, mede os
   e-mails"). 190 e-mails de volta saíram e ninguém abriu o app depois. O
   log do Cria só dizia "enviado": não dava pra saber se foi entregue,
   aberto, clicado ou devolvido.

   O Resend guarda o último evento de cada e-mail (entregue, aberto,
   clicado, devolvido, marcado como spam). Esta função lê a lista de
   enviados de lá e copia pra tabela email_eventos. Só leitura no Resend,
   com uma chave separada da que envia.

   Atalho assumido: não mexi no process-email-queue pra guardar o id do
   Resend em cada envio. A ligação com a pessoa é pelo endereço e pelo
   assunto, que bastam pra relatório. Se um dia precisar do evento exato
   por envio, o caminho é o webhook do Resend.

   Abertura e clique só aparecem se o rastreamento estiver ligado no
   domínio, no painel do Resend. Entregue, devolvido e spam vêm sempre.
   ═══════════════════════════════════════════════════════════════════ */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type Enviado = { id: string; to: string[] | null; subject: string | null; created_at: string; last_event: string | null };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const secret = req.headers.get("x-internal-secret");
    if (!secret || secret !== Deno.env.get("INTERNAL_PUSH_SECRET")) return json({ error: "unauthorized" }, 401);
    /* A chave que envia (RESEND_API_KEY) é restrita a enviar e o Resend recusa
       a leitura com ela (401, visto em 29/11/2026). A leitura usa uma chave
       própria, que o Walter cola direto no segredo RESEND_API_KEY_LEITURA. */
    const chave = Deno.env.get("RESEND_API_KEY_LEITURA");
    if (!chave) throw new Error("falta o segredo RESEND_API_KEY_LEITURA (chave do Resend com acesso de leitura)");

    const corpo = await req.json().catch(() => ({})) as { paginas?: number };
    // 100 por página. O padrão (3) cobre uns dias; a primeira carga pede mais.
    const paginas = Math.min(Math.max(Number(corpo.paginas) || 3, 1), 12);

    let depois: string | null = null, lidos = 0;
    const porEvento: Record<string, number> = {};
    for (let p = 0; p < paginas; p++) {
      const url = `https://api.resend.com/emails?limit=100${depois ? `&after=${depois}` : ""}`;
      const r = await fetch(url, { headers: { Authorization: `Bearer ${chave}` } });
      if (!r.ok) throw new Error(`resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const pag = await r.json() as { has_more: boolean; data: Enviado[] };
      const linhas = (pag.data ?? []).map((e) => ({
        resend_id: e.id,
        para: (e.to?.[0] ?? "").toLowerCase(),
        assunto: e.subject ?? "",
        enviado_em: new Date(e.created_at.replace(" ", "T").replace(/\+00$/, "Z")).toISOString(),
        ultimo_evento: e.last_event ?? "desconhecido",
        atualizado_em: new Date().toISOString(),
      }));
      for (const l of linhas) porEvento[l.ultimo_evento] = (porEvento[l.ultimo_evento] ?? 0) + 1;
      if (linhas.length) {
        const { error } = await svc.from("email_eventos").upsert(linhas, { onConflict: "resend_id" });
        if (error) throw new Error("email_eventos: " + error.message);
      }
      lidos += linhas.length;
      if (!pag.has_more || !linhas.length) break;
      depois = linhas[linhas.length - 1].resend_id;
      // O Resend aceita poucas chamadas por segundo.
      await new Promise((ok) => setTimeout(ok, 600));
    }
    await svc.from("cron_runs").upsert(
      { job: "email-eventos-sync", last_run_at: new Date().toISOString(), ok: true, detail: JSON.stringify({ lidos, ...porEvento }).slice(0, 300) },
      { onConflict: "job" },
    );
    return json({ ok: true, lidos, porEvento });
  } catch (e) {
    await registrarErro(svc, "email-eventos-sync", mensagemDe(e)).catch(() => {});
    await svc.from("cron_runs").upsert(
      { job: "email-eventos-sync", last_run_at: new Date().toISOString(), ok: false, detail: mensagemDe(e).slice(0, 300) },
      { onConflict: "job" },
    ).then(() => {}, () => {});
    return json({ error: mensagemDe(e) }, 500);
  }
});
