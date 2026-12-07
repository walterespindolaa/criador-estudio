// Puxa capa + legenda + @autor de um link do Instagram (via Apify) pro "Salvos".
// Qualquer usuário logado. TikTok/outros: retorna sem preview (salva mesmo assim).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

async function rateOk(svc: SupabaseClient, userId: string): Promise<boolean> {
  try {
    const windowKey = new Date().toISOString().slice(0, 16);
    const { data, error } = await svc.rpc("check_and_increment_rate_limit", {
      _user_id: userId, _scope: "saved-fetch", _window_key: windowKey, _limit: 20,
    });
    // O RPC devolve uma LINHA com { allowed, current_count, limit } nunca o
    // boolean `false`. O código antigo (`data !== false`) era sempre true, então
    // o limite de 20/min NUNCA bloqueava (cada chamada dispara scrape pago no
    // Apify). Lemos allowed da linha, igual ao ai-context-builder.
    if (error) { console.error("[saved-fetch] rate-limit rpc error, fail-closed:", error.message); return false; }
    if (data == null) return false;
    const row = Array.isArray(data) ? data[0] : data;
    return row?.allowed === true;
  } catch (e) { console.error("[saved-fetch] rate-limit exception, fail-closed:", e); return false; }
}

function platformOf(url: string): string {
  if (/pinterest\.[a-z.]+\//i.test(url) || /\/\/pin\.it\//i.test(url)) return "pinterest";
  if (/tiktok\.com/i.test(url)) return "tiktok";
  if (/instagram\.com/i.test(url)) return "instagram";
  // Walter, 07/12/2026: compartilhar do LinkedIn e do YouTube pro Cria também.
  if (/(^|\/\/|\.)linkedin\.com\//i.test(url) || /\/\/lnkd\.in\//i.test(url)) return "linkedin";
  if (/(^|\/\/|\.)youtube\.com\//i.test(url) || /\/\/youtu\.be\//i.test(url)) return "youtube";
  return "outro";
}

// Baixa a capa da URL efêmera do CDN (Instagram/TikTok) e sobe pro bucket
// público 'saved-covers' via service role. Retorna a public URL persistente.
// Best-effort: se qualquer passo falhar, devolve a URL original do CDN.
const MAX_COVER_BYTES = 8 * 1024 * 1024; // 8 MB
function extFor(ct: string): string {
  if (ct.includes("png")) return "png";
  if (ct.includes("webp")) return "webp";
  return "jpg"; // jpeg/default
}
async function persistCover(svc: SupabaseClient, userId: string, cdnUrl: string | null): Promise<string | null> {
  if (!cdnUrl || !/^https?:\/\//i.test(cdnUrl)) return cdnUrl;
  try {
    const resp = await fetch(cdnUrl);
    if (!resp.ok) return cdnUrl;
    const ct = (resp.headers.get("content-type") || "image/jpeg").toLowerCase();
    if (!ct.startsWith("image/")) return cdnUrl;
    const len = Number(resp.headers.get("content-length") || 0);
    if (len && len > MAX_COVER_BYTES) return cdnUrl;
    const buf = new Uint8Array(await resp.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_COVER_BYTES) return cdnUrl;
    const path = `${userId}/${crypto.randomUUID()}.${extFor(ct)}`;
    const { error } = await svc.storage.from("saved-covers").upload(path, buf, {
      contentType: ct, upsert: false,
    });
    if (error) { console.error("[saved-fetch] cover upload", error.message); return cdnUrl; }
    const pub = svc.storage.from("saved-covers").getPublicUrl(path).data.publicUrl;
    return pub || cdnUrl;
  } catch (e) {
    console.error("[saved-fetch] persistCover", e instanceof Error ? e.message : String(e));
    return cdnUrl;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "unauthorized" }, 401);
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    const svc: SupabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (!(await rateOk(svc, user.id))) return json({ error: "rate_limited", message: "Muitos links seguidos. Aguarde um minuto." }, 429);

    const body = await req.json().catch(() => ({}));
    const url = String(body?.url ?? "").trim().split("?")[0];
    if (!url) return json({ error: "missing_url" }, 400);
    const platform = platformOf(url);

    /* CACHE DE CAPA (segurança, 21/10/2026). A tabela link_previews vale pra
       todo mundo e antes era gravada pelo NAVEGADOR: qualquer usuário logado
       podia escrever título e imagem falsos pra um link que outra pessoa vê.
       Agora quem grava é só esta função, com o que veio da fonte de verdade.
       Resultado vazio não apaga capa boa que já estava lá. */
    const chaveCache = body?.cache === true ? url.replace(/\/$/, "") : null;
    const responder = async (o: Record<string, unknown>, s = 200) => {
      if (chaveCache) {
        try {
          const thumb = (o.thumbnail as string | null | undefined) ?? null;
          await svc.from("link_previews").upsert({
            url: chaveCache, platform: (o.platform as string | undefined) ?? platform,
            thumb_url: thumb, caption: (o.caption as string | null | undefined) ?? null,
            author: (o.author as string | null | undefined) ?? null,
            fetched_at: new Date().toISOString(),
          }, { onConflict: "url", ignoreDuplicates: !thumb });
        } catch (e) { console.error("[saved-fetch] cache", e instanceof Error ? e.message : String(e)); }
      }
      return json(o, s);
    };

    /* PINTEREST (Gabriela, 20/10/2026: "no Instagram ele puxa a prévia como
       capa, tem como fazer com Pinterest também?"). O Pinterest tem oEmbed
       público e gratuito (sem Apify): devolve a capa do pin e o autor. O link
       curto pin.it é seguido até o pin de verdade antes. A capa vem em 236px;
       trocamos pra 736px, que é a versão grande do mesmo arquivo. */
    if (platform === "pinterest") {
      try {
        let alvo = url;
        /* Só segue o link curto quando o HOST é mesmo pin.it (auditoria
           09/11/2026). O teste antigo procurava "//pin.it/" em qualquer lugar
           da URL, então "https://qualquer-site/?x=//pin.it/" fazia o servidor
           visitar um endereço escolhido por quem colou o link. */
        let hostPin = "";
        try { hostPin = new URL(url).hostname.toLowerCase(); } catch { /* url inválida */ }
        if (hostPin === "pin.it") {
          const red = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(10000) });
          alvo = red.url.split("?")[0] || url;
          await red.body?.cancel();
        }
        const o = await fetch(`https://www.pinterest.com/oembed.json?url=${encodeURIComponent(alvo)}`, { signal: AbortSignal.timeout(10000) });
        if (!o.ok) return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: `oembed ${o.status}` });
        const d = await o.json() as { thumbnail_url?: string; title?: string; author_name?: string };
        const grande = d.thumbnail_url ? d.thumbnail_url.replace(/\/\d+x\//, "/736x/") : null;
        const thumbnail = await persistCover(svc, user.id, grande) ?? await persistCover(svc, user.id, d.thumbnail_url ?? null);
        return responder({ ok: true, platform, thumbnail, caption: d.title ? String(d.title).slice(0, 800) : null, author: d.author_name ?? null, media_type: null });
      } catch (e) {
        console.error("[saved-fetch] pinterest", e instanceof Error ? e.message : String(e));
        return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });
      }
    }

    /* YOUTUBE (Walter, 07/12/2026: links compartilhados pro Cria). oEmbed público
       e gratuito (sem Apify): capa, título e canal. */
    if (platform === "youtube") {
      try {
        // O link do YouTube guarda o vídeo no "?v=", que a linha de cima corta.
        const comV = String(body?.url ?? "").trim();
        const o = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(/[?&]v=/.test(comV) ? comV : url), { signal: AbortSignal.timeout(10000) });
        if (!o.ok) return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: `oembed ${o.status}` });
        const d = await o.json() as { thumbnail_url?: string; title?: string; author_name?: string };
        const thumbnail = await persistCover(svc, user.id, d.thumbnail_url ?? null);
        return responder({ ok: true, platform, thumbnail, caption: d.title ? String(d.title).slice(0, 800) : null, author: d.author_name ?? null, media_type: "video" });
      } catch (e) {
        console.error("[saved-fetch] youtube", e instanceof Error ? e.message : String(e));
        return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });
      }
    }

    /* TIKTOK E LINKEDIN (07/12/2026). O oEmbed do TikTok parou de mandar a capa
       (testado em 07/12/2026: só devolve o player) e o LinkedIn não tem oEmbed.
       Os dois mandam as etiquetas og: (capa, título e texto) na página pública,
       que é o que o WhatsApp usa pra montar a prévia. Só visita o próprio site
       da rede: link curto (vm.tiktok.com, lnkd.in) é seguido e o destino final
       precisa ser da rede, senão quem colou o link escolheria o endereço. */
    if (platform === "tiktok" || platform === "linkedin") {
      try {
        const dominio = platform === "tiktok" ? "tiktok.com" : "linkedin.com";
        const daRede = (u: string) => {
          try { const h = new URL(u).hostname.toLowerCase(); return h === dominio || h.endsWith("." + dominio) || (platform === "linkedin" && h === "lnkd.in"); }
          catch { return false; }
        };
        if (!daRede(url)) return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });
        const r = await fetch(url, {
          redirect: "follow",
          signal: AbortSignal.timeout(12000),
          headers: { "User-Agent": "facebookexternalhit/1.1", "Accept-Language": "pt-BR,pt;q=0.9" },
        });
        const destino = r.url || url;
        let hostFinal = "";
        try { hostFinal = new URL(destino).hostname.toLowerCase(); } catch { /* segue */ }
        if (!r.ok || !(hostFinal === dominio || hostFinal.endsWith("." + dominio))) {
          await r.body?.cancel();
          return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: `${platform} ${r.status}` });
        }
        const html = (await r.text()).slice(0, 600_000);
        const des = (t: string) => t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
        const meta = (prop: string) => {
          const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, "i"))
            ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, "i"));
          return m ? des(m[1]) : null;
        };
        const titulo = meta("og:title");
        const texto = meta("og:description");
        const thumbnail = await persistCover(svc, user.id, meta("og:image"));
        let autor: string | null = null;
        if (titulo && platform === "tiktok") {
          // "... TikTok · Nome" ou "Nome (@perfil) | TikTok"
          if (titulo.includes("·")) autor = titulo.split("·").pop()!.trim() || null;
          else if (titulo.includes(" | ")) autor = titulo.split(" | ")[0].trim() || null;
        } else if (titulo) {
          // Post: "Nome no LinkedIn: texto..." (ou "on LinkedIn"). Perfil: "Nome - Empresa | LinkedIn".
          const m = titulo.match(/^(.+?) (?:no|on|en) LinkedIn:/i);
          autor = m ? m[1].trim() : null;
        }
        const caption = (texto || titulo || "").slice(0, 800) || null;
        return responder({ ok: true, platform, thumbnail, caption, author: autor, media_type: platform === "tiktok" ? "video" : null });
      } catch (e) {
        console.error(`[saved-fetch] ${platform}`, e instanceof Error ? e.message : String(e));
        return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });
      }
    }

    // Instagram via Apify; o resto sai sem preview.
    if (platform !== "instagram") {
      return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });
    }

    const token = Deno.env.get("APIFY_TOKEN");
    if (!token) return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: "sem apify token" });

    const apifyUrl = `https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items?token=${token}&maxItems=1`;
    // Timeout de 90s: o run-sync do Apify pode levar 60s+, mas se travar não deixamos
    // a request pendurada indefinidamente. No abort, devolvemos mensagem clara pro app.
    /* CAPA QUE NÃO VINHA (Walter, 30/11/2026: "pq ele nao puxou a capa?").
       Com a chave nova do Apify o pedido voltava 400. Agora: registra o motivo
       que o Apify devolve e, se recusar o tipo "details", tenta de novo com
       "posts" (o mesmo que as Referências usam pra ler um post). */
    const pedir = (tipo: "details" | "posts") => fetch(apifyUrl, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ directUrls: [url], resultsType: tipo, resultsLimit: 1, addParentData: false }),
      signal: AbortSignal.timeout(90000),
    });
    let r: Response;
    try {
      r = await pedir("details");
      if (!r.ok) {
        console.error("[saved-fetch] apify", r.status, (await r.text().catch(() => "")).slice(0, 300));
        if (r.status === 400) r = await pedir("posts");
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "TimeoutError") {
        console.error("[saved-fetch] apify timeout 90s");
        return responder({ error: "timeout", message: "A busca demorou demais, tente de novo." }, 504);
      }
      throw e; // outros erros: caem no catch geral (internal_error)
    }
    if (!r.ok) {
      console.error("[saved-fetch] apify (posts)", r.status, (await r.text().catch(() => "")).slice(0, 300));
      return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: `apify ${r.status}` });
    }
    const items = await r.json() as any[];
    const it = Array.isArray(items) && items[0] ? items[0] : null;
    if (!it) return responder({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });

    const type = String(it.type || "").toLowerCase();
    const media_type = type.includes("video") ? "video" : type.includes("sidecar") ? "carousel" : "image";
    // URL efêmera do CDN -> persiste numa storage nossa pra capa não morrer.
    const cdnThumb = it.displayUrl || it.thumbnailUrl || (it.images?.[0] ?? null) || null;
    const thumbnail = await persistCover(svc, user.id, cdnThumb);
    return responder({
      ok: true,
      platform,
      thumbnail,
      caption: it.caption ? String(it.caption).slice(0, 800) : null,
      author: it.ownerUsername || it.ownerFullName || null,
      media_type,
    });
  } catch (e) {
    console.error("[saved-fetch] unhandled", e);
    return json({ error: "internal_error", message: e instanceof Error ? e.message : String(e) }, 500);
  }
});
