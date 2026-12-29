// Puxa capa + legenda + @autor de um link do Instagram (via Apify) pro "Salvos".
// Qualquer usuário logado. TikTok/outros: retorna sem preview (salva mesmo assim).
//
// SALVAR NO SERVIDOR (Walter, 29/12/2026: "enviando o link pro Cria ele já pode
// pegar aquilo e transformar em um Salvo e também em ideia"). Antes a capa era
// buscada pelo aparelho (até 90 s): a pessoa compartilhava, voltava pro
// Instagram, o app era suspenso e o salvo ficava sem capa. Agora uma chamada só
// ({ salvar: true }) segue o link curto, grava o salvo, responde na hora e
// termina o resto (capa, legenda e leitura rápida) por conta própria, mesmo
// que o aparelho já tenha saído. { completar: id } refaz a capa de um salvo antigo.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { chaveDoSalvo, lerLink } from "../_shared/referencias-regras.ts";
import { autorDoOg, lerOg, resolverLink } from "../_shared/link-resolver.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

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

type Previa = { corpo: Record<string, unknown>; status: number };

/* A prévia de um link (capa, legenda, autor), por rede. Era o miolo do pedido;
   virou função pra servir também ao "salvar" e ao "completar". */
async function previaDoLink(svc: SupabaseClient, userId: string, original: string): Promise<Previa> {
  const sai = (corpo: Record<string, unknown>, status = 200): Previa => ({ corpo, status });
  const url = original.split("?")[0];
  const platform = platformOf(url);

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
      if (!o.ok) return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: `oembed ${o.status}` });
      const d = await o.json() as { thumbnail_url?: string; title?: string; author_name?: string };
      const grande = d.thumbnail_url ? d.thumbnail_url.replace(/\/\d+x\//, "/736x/") : null;
      const thumbnail = await persistCover(svc, userId, grande) ?? await persistCover(svc, userId, d.thumbnail_url ?? null);
      return sai({ ok: true, platform, thumbnail, caption: d.title ? String(d.title).slice(0, 800) : null, author: d.author_name ?? null, media_type: null });
    } catch (e) {
      console.error("[saved-fetch] pinterest", e instanceof Error ? e.message : String(e));
      return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });
    }
  }

  /* YOUTUBE (Walter, 07/12/2026: links compartilhados pro Cria). oEmbed público
     e gratuito (sem Apify): capa, título e canal. */
  if (platform === "youtube") {
    try {
      // O link do YouTube guarda o vídeo no "?v=", que a linha de cima corta.
      const comV = original;
      const o = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(/[?&]v=/.test(comV) ? comV : url), { signal: AbortSignal.timeout(10000) });
      if (!o.ok) return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: `oembed ${o.status}` });
      const d = await o.json() as { thumbnail_url?: string; title?: string; author_name?: string };
      const thumbnail = await persistCover(svc, userId, d.thumbnail_url ?? null);
      return sai({ ok: true, platform, thumbnail, caption: d.title ? String(d.title).slice(0, 800) : null, author: d.author_name ?? null, media_type: "video" });
    } catch (e) {
      console.error("[saved-fetch] youtube", e instanceof Error ? e.message : String(e));
      return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });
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
      const og = await lerOg(url, platform);
      if (og.nota) return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: og.nota });
      const thumbnail = await persistCover(svc, userId, og.imagem);
      const caption = (og.texto || og.titulo || "").slice(0, 800) || null;
      return sai({ ok: true, platform, thumbnail, caption, author: autorDoOg(og.titulo, platform), media_type: platform === "tiktok" ? "video" : null });
    } catch (e) {
      console.error(`[saved-fetch] ${platform}`, e instanceof Error ? e.message : String(e));
      return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });
    }
  }

  // Instagram via Apify; o resto sai sem preview.
  if (platform !== "instagram") {
    return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });
  }

  const token = Deno.env.get("APIFY_TOKEN");
  if (!token) return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: "sem apify token" });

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
      return sai({ error: "timeout", message: "A busca demorou demais, tente de novo." }, 504);
    }
    throw e; // outros erros: quem chamou decide (internal_error)
  }
  if (!r.ok) {
    console.error("[saved-fetch] apify (posts)", r.status, (await r.text().catch(() => "")).slice(0, 300));
    return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null, note: `apify ${r.status}` });
  }
  const items = await r.json() as any[];
  const it = Array.isArray(items) && items[0] ? items[0] : null;
  if (!it) return sai({ ok: true, platform, thumbnail: null, caption: null, author: null, media_type: null });

  const type = String(it.type || "").toLowerCase();
  const media_type = type.includes("video") ? "video" : type.includes("sidecar") ? "carousel" : "image";
  // URL efêmera do CDN -> persiste numa storage nossa pra capa não morrer.
  const cdnThumb = it.displayUrl || it.thumbnailUrl || (it.images?.[0] ?? null) || null;
  const thumbnail = await persistCover(svc, userId, cdnThumb);
  return sai({
    ok: true,
    platform,
    thumbnail,
    caption: it.caption ? String(it.caption).slice(0, 800) : null,
    author: it.ownerUsername || it.ownerFullName || null,
    media_type,
  });
}

/* Preenche no salvo só o que ainda está vazio (não apaga capa boa). */
async function gravarPrevia(svc: SupabaseClient, id: string, p: Record<string, unknown>) {
  const { data } = await svc.from("saved_refs").select("thumbnail_url, caption, author, media_type").eq("id", id).maybeSingle();
  if (!data) return;
  const atual = data as Record<string, string | null>;
  const patch: Record<string, unknown> = {};
  if (p.thumbnail) patch.thumbnail_url = p.thumbnail;
  if (p.caption && !atual.caption) patch.caption = p.caption;
  if (p.author && !atual.author) patch.author = p.author;
  if (p.media_type && !atual.media_type) patch.media_type = p.media_type;
  if (Object.keys(patch).length) await svc.from("saved_refs").update(patch).eq("id", id);
}

/* A leitura rápida mora na função `referencias` (plano, teto do dia, cache por
   link e custo ficam lá). Chamada com a sessão da própria pessoa. Ela também
   preenche capa e legenda do salvo, então no Instagram um scrape só resolve os dois. */
async function pedirLeitura(authHeader: string, corpo: Record<string, unknown>): Promise<boolean> {
  try {
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/referencias`, {
      method: "POST",
      headers: { Authorization: authHeader, apikey: Deno.env.get("SUPABASE_ANON_KEY")!, "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "link_rapida", ...corpo }),
      signal: AbortSignal.timeout(140000),
    });
    await r.body?.cancel();
    return r.ok;
  } catch (e) {
    console.error("[saved-fetch] leitura", e instanceof Error ? e.message : String(e));
    return false;
  }
}

async function completarSalvo(a: {
  svc: SupabaseClient; userId: string; conta: string; authHeader: string;
  id: string; url: string; leitura: boolean; brandContext: string;
}) {
  try {
    const capa = async () => {
      const p = await previaDoLink(a.svc, a.userId, a.url);
      if (p.status === 200) await gravarPrevia(a.svc, a.id, p.corpo);
    };
    const temLeitura = a.leitura && !!lerLink(a.url);
    const ler = () => pedirLeitura(a.authHeader, { url: a.url, savedRefId: a.id, accountId: a.conta, brandContext: a.brandContext });
    if (temLeitura && platformOf(a.url) === "instagram") {
      // Instagram: a leitura já traz capa e legenda. Só busca a capa à parte
      // (outro pedido pago ao Apify) se a leitura não deu conta.
      await ler();
      const { data } = await a.svc.from("saved_refs").select("thumbnail_url").eq("id", a.id).maybeSingle();
      if (!(data as { thumbnail_url?: string | null } | null)?.thumbnail_url) await capa();
    } else {
      await Promise.all([capa(), temLeitura ? ler() : Promise.resolve(false)]);
    }
  } catch (e) {
    console.error("[saved-fetch] completar", e instanceof Error ? e.message : String(e));
  }
}

/* Roda depois da resposta. Sem EdgeRuntime (teste local), termina antes de responder. */
async function emSegundoPlano(tarefa: Promise<unknown>) {
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(tarefa);
  else await tarefa;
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
    const original = String(body?.url ?? "").trim();
    if (!original) return json({ error: "missing_url" }, 400);

    if (body?.salvar === true || typeof body?.completar === "string") {
      if (!/^https?:\/\//i.test(original) || original.length > 2000) {
        return json({ error: "link_invalido", message: "Cole um link válido (começa com http)." }, 400);
      }
      /* CONTA ATIVA (mesma regra da função referencias): a social mídia dentro
         do Cria da cliente salva na conta da cliente, se tiver acesso a ela. */
      let conta = user.id;
      const pedida = typeof body?.accountId === "string" ? body.accountId : null;
      if (pedida && pedida !== user.id) {
        const { data: pode, error } = await svc.rpc("conta_acessivel", { _actor: user.id, _owner: pedida });
        if (error || pode !== true) return json({ error: "forbidden_account" }, 403);
        conta = pedida;
      }
      const brandContext = String(body?.brandContext ?? "").slice(0, 3000);

      // Refazer a capa de um salvo que ficou sem: responde na hora, termina sozinho.
      if (typeof body?.completar === "string") {
        const { data: linha } = await svc.from("saved_refs").select("id, url").eq("id", body.completar).eq("user_id", conta).maybeSingle();
        if (!linha) return json({ error: "nao_achado" }, 404);
        const l = linha as { id: string; url: string };
        await emSegundoPlano(completarSalvo({ svc, userId: user.id, conta, authHeader, id: l.id, url: l.url, leitura: false, brandContext }));
        return json({ ok: true, aceito: true, id: l.id });
      }

      // Tudo numa promessa só, entregue ao waitUntil: se o aparelho sair no
      // meio (a pessoa voltou pro Instagram), o salvo é gravado do mesmo jeito.
      const gravar = (async () => {
        const { url } = await resolverLink(original);
        const chave = chaveDoSalvo(url);
        const achar = async () => {
          const { data } = await svc.from("saved_refs").select("id, url").eq("user_id", conta).order("created_at", { ascending: false }).limit(3000);
          return ((data ?? []) as { id: string; url: string }[]).find((r) => chaveDoSalvo(r.url) === chave) ?? null;
        };
        const igual = await achar();
        if (igual) return { corpo: { ok: true, id: igual.id, url: igual.url, existente: true }, depois: Promise.resolve() };
        const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
        const { data: nova, error } = await svc.from("saved_refs").insert({
          user_id: conta, url, platform: platformOf(url), status: "novo",
          folder: texto(body?.folder, 80), note: texto(body?.note, 500),
        }).select("id").single();
        if (error || !nova) {
          // Índice único (mesmo link salvo ao mesmo tempo em dois aparelhos): devolve o que já existe.
          const ja = await achar();
          if (ja) return { corpo: { ok: true, id: ja.id, url: ja.url, existente: true }, depois: Promise.resolve() };
          throw new Error(error?.message ?? "insert");
        }
        const id = (nova as { id: string }).id;
        const depois = completarSalvo({ svc, userId: user.id, conta, authHeader, id, url, leitura: body?.leitura !== false, brandContext });
        return { corpo: { ok: true, id, url, platform: platformOf(url), existente: false }, depois };
      })();
      await emSegundoPlano(gravar.then((g) => g.depois).catch(() => undefined));
      const g = await gravar;
      return json(g.corpo);
    }

    const url = original.split("?")[0];
    const platform = platformOf(url);
    const p = await previaDoLink(svc, user.id, original);

    /* CACHE DE CAPA (segurança, 21/10/2026). A tabela link_previews vale pra
       todo mundo e antes era gravada pelo NAVEGADOR: qualquer usuário logado
       podia escrever título e imagem falsos pra um link que outra pessoa vê.
       Agora quem grava é só esta função, com o que veio da fonte de verdade.
       Resultado vazio não apaga capa boa que já estava lá. */
    if (body?.cache === true) {
      try {
        const o = p.corpo;
        const thumb = (o.thumbnail as string | null | undefined) ?? null;
        await svc.from("link_previews").upsert({
          url: url.replace(/\/$/, ""), platform: (o.platform as string | undefined) ?? platform,
          thumb_url: thumb, caption: (o.caption as string | null | undefined) ?? null,
          author: (o.author as string | null | undefined) ?? null,
          fetched_at: new Date().toISOString(),
        }, { onConflict: "url", ignoreDuplicates: !thumb });
      } catch (e) { console.error("[saved-fetch] cache", e instanceof Error ? e.message : String(e)); }
    }
    return json(p.corpo, p.status);
  } catch (e) {
    console.error("[saved-fetch] unhandled", e);
    return json({ error: "internal_error", message: e instanceof Error ? e.message : String(e) }, 500);
  }
});
