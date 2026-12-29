// ═══════════════════════════════════════════════════════════════════════════
// HUB CRIA análise de concorrente (Apify) → ideias por cliente
//
// REESCRITA. O que estava errado e por que "não funcionava":
//
// 1. TIMEOUT (a causa raiz). Usava `run-sync-get-dataset-items`, que ESPERA o
//    scrape inteiro terminar. Uma edge function morre em ~150s; transcrever 10
//    reels leva minutos. A função era cortada no meio, o job ficava com status
//    "running" pra sempre e a tela nunca mostrava nada. Agora é ASSÍNCRONO:
//    `start` dispara o run e devolve na hora; `poll` busca o resultado.
//
// 2. ANÚNCIOS TRAZIAM OUTRA COISA. Buscava por PALAVRA-CHAVE (`q=<handle>`), ou
//    seja, qualquer anúncio que MENCIONASSE o nome. Não eram os anúncios DELE.
//    Agora resolve o page_id do concorrente e busca a PÁGINA (view_all_page_id).
//
// 3. STORIES NUNCA IA FUNCIONAR. O scraper não vê stories sem sessão logada.
//    Era um botão que só podia falhar. Removido do produto até ter cookies.
//
// 4. O CUSTO ERA FICÇÃO. `cost_usd` vinha de números chutados no código. Agora
//    lê o `usageTotalUsd` do run o valor real que o Apify cobrou.
//
// 5. NÃO HAVIA COTA. Só um rate-limit por minuto (anti-abuso), nada que segurasse
//    o custo do mês. Agora tem crédito, debitado por tipo de análise.
// ═══════════════════════════════════════════════════════════════════════════
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { iaFetch, chaveIA, IA_URL, definirContextoIA } from "../_shared/ia.ts";
import { VOZ_CRIA } from "../_shared/voz-cria.ts";
import { registrarErro, mensagemDe } from "../_shared/log.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const cleanHandle = (s: string) => s.trim().replace(/^@/, "").replace(/\/+$/, "").split("/").pop() || "";

// Cada análise custa um tanto diferente pro Apify. Cobrar tudo igual seria ou
// prejuízo (na transcrição) ou roubo (no scrape simples).
const CREDITOS: Record<string, number> = {
  posts: 1, reels: 1, profile: 1, hashtag: 1, comments: 1, mentions: 1,
  ads: 2,
  transcription: 3,
};

const TIPOS = ["posts", "reels", "profile", "hashtag", "comments", "transcription", "mentions", "ads"];

function buildApifyInput(type: string, handle: string, limit: number, since?: string): Record<string, unknown> {
  const h = cleanHandle(handle);
  const period = since ? { onlyPostsNewerThan: since } : {};
  if (type === "profile") {
    return { directUrls: [`https://www.instagram.com/${h}/`], resultsType: "details", resultsLimit: 1, addParentData: false };
  }
  if (type === "hashtag") {
    const tag = h.replace(/^#/, "");
    return { directUrls: [`https://www.instagram.com/explore/tags/${tag}/`], resultsType: "posts", resultsLimit: limit, addParentData: false, ...period };
  }
  if (type === "comments") {
    return { directUrls: [handle.trim()], resultsType: "comments", resultsLimit: limit, addParentData: false };
  }
  if (type === "mentions") {
    return { directUrls: [`https://www.instagram.com/${h}/`], resultsType: "mentions", resultsLimit: limit, addParentData: false, ...period };
  }
  if (type === "reels") {
    // PEDIR MAIS DO QUE MOSTRAR (08/09): a aba /reels/ do scraper devolve o
    // FEED, não só reels. Pedindo 5 vinham 5 posts e, depois do filtro isReel,
    // sobravam 2. Agora pedimos o triplo (piso 12, teto 60) e cortamos no
    // número que a pessoa escolheu. O Apify cobra por item lido, e item de
    // feed é barato: melhor gastar centavos do que entregar metade.
    return { directUrls: [`https://www.instagram.com/${h}/reels/`], resultsType: "posts", resultsLimit: superAmostra(limit), addParentData: false, ...period };
  }
  return { directUrls: [`https://www.instagram.com/${h}/`], resultsType: "posts", resultsLimit: limit, addParentData: false, ...period };
}

/** Quantos itens pedir ao Apify quando a gente vai FILTRAR depois. */
function superAmostra(limit: number): number {
  return Math.min(Math.max(limit * 3, 12), 60);
}

function isReel(it: any): boolean {
  const t = String(it?.type ?? "").toLowerCase();
  const pt = String(it?.productType ?? "").toLowerCase();
  return t === "video" || pt === "clips" || !!it?.videoUrl || it?.videoViewCount != null || it?.videoPlayCount != null;
}

// ── ANÚNCIOS: descobrir a PÁGINA do concorrente ────────────────────────────
// Buscar por keyword traz o anúncio de quem MENCIONA o nome. Pra trazer o que
// ELE paga, precisamos do page_id que a própria busca da biblioteca devolve.
async function resolvePageId(handle: string, token: string): Promise<string | null> {
  try {
    const url = `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=${encodeURIComponent(handle)}&search_type=keyword_unordered`;
    const r = await fetch(`https://api.apify.com/v2/acts/apify~facebook-ads-scraper/run-sync-get-dataset-items?token=${token}&maxItems=3`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ startUrls: [{ url }], resultsLimit: 3, activeStatus: "active" }),
    });
    if (!r.ok) return null;
    const items = await r.json() as any[];
    const alvo = (items || []).find((a: any) => {
      const nome = String(a.pageName || a.snapshot?.page_name || "").toLowerCase().replace(/\s+/g, "");
      return nome.includes(handle.toLowerCase().replace(/\s+/g, ""));
    }) ?? items?.[0];
    return alvo?.pageId || alvo?.snapshot?.page_id || alvo?.page_id || null;
  } catch { return null; }
}

// ── Resumo do que voltou ───────────────────────────────────────────────────
function summarize(items: any[], type: string): { summary: Record<string, unknown>; top: any[] } {
  if (type === "profile") {
    const p = items[0] || {};
    // O ator devolve MUITO mais que a contagem de seguidores: os últimos posts
    // (com curtidas/comentários/data) e os perfis relacionados. Antes a gente
    // jogava isso fora e o raio-x era só a bio. Agora ele calcula engajamento,
    // ritmo de postagem e ainda sugere os próximos concorrentes pra pesquisar.
    const lp: any[] = Array.isArray(p.latestPosts) ? p.latestPosts : [];
    const engDe = (x: any) => (Number(x.likesCount) || 0) + (Number(x.commentsCount) || 0);
    const avgEng = lp.length ? Math.round(lp.reduce((s, x) => s + engDe(x), 0) / lp.length) : null;
    const engRate = avgEng != null && Number(p.followersCount) > 0
      ? Math.round((10000 * avgEng) / Number(p.followersCount)) / 100 : null;
    const ts = lp.map((x) => new Date(x.timestamp || 0).getTime()).filter((n) => n > 0).sort((a, b) => a - b);
    const spanDias = ts.length > 1 ? (ts[ts.length - 1] - ts[0]) / 86400000 : 0;
    const postsSemana = spanDias > 0 ? Math.round(((ts.length - 1) / (spanDias / 7)) * 10) / 10 : null;
    const fmts: Record<string, number> = {};
    for (const x of lp) { const f = String(x.productType || x.type || "outro"); fmts[f] = (fmts[f] || 0) + 1; }
    const best = lp.slice().sort((a, b) => engDe(b) - engDe(a))[0];
    const related = (Array.isArray(p.relatedProfiles) ? p.relatedProfiles : []).slice(0, 8)
      .map((r: any) => ({ username: r.username, name: r.full_name || null, verified: !!r.is_verified }))
      .filter((r: any) => r.username);
    return {
      summary: {
        kind: "profile",
        username: p.username, fullName: p.fullName, biography: p.biography,
        followers: p.followersCount, following: p.followsCount, posts: p.postsCount,
        verified: p.verified, private: p.private, isBusiness: p.isBusinessAccount,
        category: p.businessCategoryName ?? p.categoryName ?? null,
        externalUrl: p.externalUrl ?? p.externalUrls?.[0]?.url ?? null,
        url: p.url,
        avatar: p.profilePicUrlHD || p.profilePicUrl || null,
        avg_engagement: avgEng,
        eng_rate: engRate,
        posts_per_week: postsSemana,
        recent_formats: fmts,
        best_recent: best ? {
          caption: String(best.caption || "").replace(/\s+/g, " ").slice(0, 160) || null,
          likes: best.likesCount ?? 0, comments: best.commentsCount ?? 0,
          url: best.url || (best.shortCode ? `https://www.instagram.com/p/${best.shortCode}/` : null),
        } : null,
        related,
      },
      top: [],
    };
  }

  if (type === "comments") {
    const comments = items.filter((x) => x && (x.text || x.ownerUsername));
    // Respostas valem mais que curtida: comentário que abriu conversa é dúvida
    // quente. Entram no peso e vão pra tela.
    const pesoC = (c: any) => (Number(c.likesCount) || 0) + 2 * (Number(c.repliesCount) || 0);
    const topC = [...comments].sort((a, b) => pesoC(b) - pesoC(a)).slice(0, 25);
    return {
      summary: {
        kind: "comments",
        count: comments.length,
        top: topC.map((c) => ({
          text: String(c.text || "").slice(0, 220), user: c.ownerUsername,
          likes: c.likesCount || 0, replies: c.repliesCount || 0,
        })),
      },
      top: topC,
    };
  }

  if (type === "ads") {
    const ads = items.filter((x) => x);

    // A DATA VINHA CRUA. O ator devolve epoch em SEGUNDOS ("1777446000"), e a tela
    // mostrava "desde 1777446000". Aqui vira ISO, e a tela formata em pt-BR.
    const dataDe = (v: unknown): string | null => {
      if (v == null || v === "") return null;
      const n = Number(v);
      if (Number.isFinite(n) && n > 1000000000) {
        // segundos ou milissegundos, os dois aparecem
        const ms = n < 100000000000 ? n * 1000 : n;
        return new Date(ms).toISOString();
      }
      const d = new Date(String(v));
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    };

    // A CAPA NÃO APARECIA. O criativo do anúncio mora em vários lugares diferentes
    // dependendo do formato (imagem, vídeo, carrossel), e a gente só olhava dois.
    const capaDe = (a: any): string | null => {
      const s = a.snapshot ?? {};
      return (
        s.images?.[0]?.original_image_url ||
        s.images?.[0]?.resized_image_url ||
        s.videos?.[0]?.video_preview_image_url ||
        s.videos?.[0]?.video_preview_url ||
        s.cards?.[0]?.original_image_url ||       // carrossel
        s.cards?.[0]?.resized_image_url ||
        s.creatives?.[0]?.image_url ||
        a.imageUrl || a.thumbnailUrl || a.originalImageUrl || a.previewImageUrl ||
        null
      );
    };

    const mapAd = (a: any) => {
      const s = a.snapshot ?? {};
      const archiveId = a.adArchiveID || a.ad_archive_id || a.adArchiveId || a.adid || s.ad_archive_id || null;
      const pageId = a.pageId || s.page_id || a.page_id || null;
      const since = dataDe(a.startDate ?? a.adDeliveryStartTime ?? a.ad_delivery_start_time ?? a.startDateFormatted ?? s.start_date);
      // LONGEVIDADE: anúncio rodando há meses é criativo que PAGA a conta do
      // concorrente. É o sinal mais valioso da biblioteca e ficava escondido
      // numa data solta. Vira número e critério de ordenação.
      const diasNoAr = since ? Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 86400000)) : null;
      return {
        text: String(a.adText || s.body?.text || a.body || a.text || a.adCreativeBody || "").replace(/\s+/g, " ").slice(0, 400),
        titulo: String(s.title || s.link_description || a.title || "").slice(0, 120) || null,
        page: a.pageName || s.page_name || null,
        since,
        dias_no_ar: diasNoAr,
        active: a.isActive ?? a.active ?? null,
        link: a.linkUrl || s.link_url || a.link || null,
        cta: s.cta_text || a.ctaText || s.cta_type || null,
        // SEM LINK ela não conseguia VER o anúncio. Se não tiver o id do
        // arquivo, cai na página do anunciante na biblioteca melhor que nada.
        library_link: archiveId
          ? `https://www.facebook.com/ads/library/?id=${archiveId}`
          : (pageId ? `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&view_all_page_id=${pageId}` : null),
        thumbnail: capaDe(a),
      };
    };
    // Ativos primeiro; entre iguais, o mais LONGEVO em cima.
    const mapeados = ads.map(mapAd).sort((a, b) =>
      (Number(!!b.active) - Number(!!a.active)) || ((b.dias_no_ar ?? -1) - (a.dias_no_ar ?? -1)));
    return {
      summary: { kind: "ads", count: ads.length, top: mapeados.slice(0, 12) },
      top: ads.slice(0, 12),
    };
  }

  // ── Posts / Reels / Hashtag / Menções / Transcrição ──
  // A TRANSCRIÇÃO caía aqui e era ordenada por CURTIDAS que o ator de
  // transcrição não devolve. Resultado: "top 8" em ordem aleatória, sem capa,
  // sem link, sem views. Não era design ruim: era dado faltando.
  const transcriptOf = (x: any): string =>
    String(x.transcript || x.transcriptText || x.transcription || x.captions || x.text || "").trim();

  const norm = (x: any) => ({
    caption: String(x.caption || x.title || x.description || "").slice(0, 600),
    likes: Number(x.likesCount ?? x.likes ?? 0) || 0,
    comments: Number(x.commentsCount ?? x.comments ?? 0) || 0,
    views: Number(x.videoPlayCount ?? x.videoViewCount ?? x.playCount ?? x.views ?? 0) || null,
    format: x.productType || x.type || (type === "transcription" ? "clips" : "outro"),
    url: x.url || x.reelUrl || x.postUrl || (x.shortCode ? `https://www.instagram.com/p/${x.shortCode}/` : null),
    thumbnail: x.displayUrl || x.thumbnailUrl || x.thumbnail || x.coverUrl || x.images?.[0] || null,
    // Link direto do mp4 (CDN do Instagram, expira em horas). A análise
    // profunda de vídeo tenta este primeiro e só pede um novo se morreu.
    video_url: x.videoUrl || x.video_url || null,
    posted_at: x.timestamp || x.takenAt || null,
    music: x.musicInfo?.song_name ?? null,
    duration: x.videoDuration ?? x.duration ?? null,
    transcript: type === "transcription" ? transcriptOf(x).slice(0, 4000) : undefined,
    resumo: type === "transcription" ? String(x.summary || x.aiSummary || "").slice(0, 600) || undefined : undefined,
    // Engenharia reversa (gancho/estrutura/cta/porque/adaptacao), gerada no poll.
    engenharia: type === "transcription" ? (x.engenharia ?? undefined) : undefined,
  });

  const brutos = items.filter((x) => x && (x.likesCount != null || x.commentsCount != null || transcriptOf(x)));
  const posts = brutos.map(norm);

  // Ordena por ENGAJAMENTO; na transcrição (que não tem curtidas) ordena por VIEWS,
  // e se nem views vier, mantém a ordem que o Apify devolveu (mais recentes).
  const peso = (p: ReturnType<typeof norm>) =>
    (p.likes + p.comments) || (p.views ?? 0);
  const top = [...posts].sort((a, b) => peso(b) - peso(a)).slice(0, 10);

  const fmt: Record<string, number> = {};
  for (const p of posts) fmt[p.format] = (fmt[p.format] || 0) + 1;
  const totalLikes = posts.reduce((s, p) => s + p.likes, 0);
  const totalComments = posts.reduce((s, p) => s + p.comments, 0);
  const comViews = posts.filter((p) => p.views != null);

  // ── PADRÕES que o Apify já mandava e a gente jogava fora ──
  // Dia que mais rende (ponderado por engajamento), hashtags recorrentes,
  // % de publi (paidPartnership), duração média dos top reels e a proporção
  // de áudio original x música. É a diferença entre "lista de posts" e
  // "leitura de estratégia do concorrente".
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const pesoDia: Record<number, number> = {};
  for (const p of posts) {
    if (!p.posted_at) continue;
    const d = new Date(p.posted_at).getDay();
    if (!Number.isNaN(d)) pesoDia[d] = (pesoDia[d] || 0) + Math.max(1, peso(p));
  }
  const diasOrd = Object.entries(pesoDia).sort((a, b) => b[1] - a[1]);
  const bestDay = diasOrd.length >= 2 ? DIAS[Number(diasOrd[0][0])] : null;

  const tags: Record<string, number> = {};
  for (const x of brutos) for (const t of (Array.isArray(x.hashtags) ? x.hashtags : [])) {
    const k = String(t).toLowerCase().replace(/^#/, "");
    if (k) tags[k] = (tags[k] || 0) + 1;
  }
  const topHashtags = Object.entries(tags).filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t]) => t);

  const publiCount = brutos.filter((x) => x.paidPartnership).length;

  const durTop = top.filter((p) => Number(p.duration) > 0).slice(0, 6);
  const avgDurationTop = durTop.length >= 2
    ? Math.round(durTop.reduce((s, p) => s + Number(p.duration || 0), 0) / durTop.length) : null;

  const comMusica = brutos.filter((x) => x.musicInfo && x.musicInfo.uses_original_audio != null);
  const audioOriginalPct = comMusica.length >= 3
    ? Math.round((100 * comMusica.filter((x) => x.musicInfo.uses_original_audio).length) / comMusica.length) : null;

  return {
    summary: {
      kind: type,
      count: posts.length,
      avg_likes: posts.length ? Math.round(totalLikes / posts.length) : 0,
      avg_comments: posts.length ? Math.round(totalComments / posts.length) : 0,
      avg_views: comViews.length ? Math.round(comViews.reduce((s, p) => s + (p.views || 0), 0) / comViews.length) : null,
      formats: fmt,
      best_day: bestDay,
      top_hashtags: topHashtags,
      publi_count: publiCount,
      avg_duration_top: avgDurationTop,
      audio_original_pct: audioOriginalPct,
      top,
    },
    top: brutos,
  };
}

// ── Enriquecimento da transcrição ───────────────────────────────────────────
// Busca legenda/curtidas/comentários/views/capa dos reels transcritos rodando o
// instagram-scraper nas mesmas urls, em modo run-sync (o Apify espera o run e já
// devolve os itens). Best-effort com teto de tempo: qualquer falha devolve os
// itens originais e a entrega segue só com o roteiro. O custo desse run extra é
// centavos e não entra no cost_usd do job (que é o do run principal).
async function enriquecerTranscricao(items: any[], token: string): Promise<any[]> {
  try {
    const urls = items
      .map((x) => String(x.url || ""))
      .filter((u) => /instagram\.com/i.test(u))
      .slice(0, 15);
    if (urls.length === 0) return items;
    const resp = await fetch(
      `https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items?token=${token}&timeout=90`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ directUrls: urls, resultsType: "posts", resultsLimit: urls.length }),
        signal: AbortSignal.timeout(95000),
      },
    );
    if (!resp.ok) return items;
    const metas = await resp.json() as any[];
    if (!Array.isArray(metas) || metas.length === 0) return items;
    // Casa pelo shortcode (o de transcrição escreve minúsculo, o scraper camelCase).
    const porCodigo = new Map(metas.map((m) => [String(m.shortCode || m.shortcode || ""), m]));
    return items.map((x) => {
      const code = String(x.shortcode || x.shortCode || "");
      const m = porCodigo.get(code) ?? metas.find((mm) => code && String(mm.url || "").includes(code));
      if (!m) return x;
      return {
        ...x,
        caption: x.caption || m.caption,
        likesCount: x.likesCount ?? m.likesCount,
        commentsCount: x.commentsCount ?? m.commentsCount,
        videoPlayCount: x.videoPlayCount ?? m.videoPlayCount ?? m.videoViewCount,
        displayUrl: x.displayUrl || m.displayUrl,
        timestamp: x.timestamp || m.timestamp,
        videoDuration: x.videoDuration ?? m.videoDuration ?? x.duration,
        type: x.type || m.type || "clips",
      };
    });
  } catch {
    return items;
  }
}

// ── Engenharia reversa dos roteiros transcritos ─────────────────────────────
// Uma chamada só analisa até 8 roteiros e devolve, POR REEL: o gancho, a
// estrutura em blocos, o CTA, por que o vídeo segura retenção e como adaptar
// a mesma estrutura pro cliente. O resultado entra em `engenharia` de cada
// item e o resumo em `summary` (o ator de transcrição não manda resumo nenhum,
// apesar do enableSummary: verificado no dataset real).
async function engenhariaReversa(
  items: any[], chaveGemini: string, client: Record<string, any> | null,
): Promise<any[]> {
  const comTexto = items
    .map((x, i) => ({ i, t: String(x.transcript || x.transcriptText || x.transcription || x.captions || x.text || "").replace(/\s+/g, " ").trim() }))
    .filter((r) => r.t.length > 40)
    .slice(0, 8);
  if (comTexto.length === 0) return items;

  const nicho = client?.segment || "o nicho do cliente";
  const nome = client?.name || "o cliente";
  const fonte = comTexto.map((r) => `[REEL ${r.i}]\n"${r.t.slice(0, 1800)}"`).join("\n\n");
  const usr = `Você vai fazer a ENGENHARIA REVERSA de roteiros de reels que performaram. Pra cada um, decomponha:
- gancho: os primeiros segundos, citando a frase usada e o mecanismo (curiosidade, lista, contrarian, promessa...)
- estrutura: 3 a 5 blocos, em ordem, do que o roteiro faz (não do que ele fala)
- cta: como o vídeo pede ação no final
- porque: 1 frase, por que essa construção segura a retenção
- adaptacao: 1 a 2 frases, como ${nome} (nicho: ${nicho}) usaria a MESMA estrutura com o assunto dele
- resumo: 1 frase dizendo do que o reel é

${fonte}

Responda SOMENTE JSON: {"analises":[{"i":0,"resumo":"...","gancho":"...","estrutura":["...","..."],"cta":"...","porque":"...","adaptacao":"..."}]}
IMPORTANTE: cada campo é uma STRING corrida (estrutura é lista de strings). NUNCA use objeto aninhado dentro dos campos.
Português BR, direto, sem markdown.`;

  try {
    const air = await iaFetch(IA_URL, {
      method: "POST", headers: { "Authorization": `Bearer ${chaveGemini}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [
          { role: "system", content: `Você é um roteirista sênior de conteúdo brasileiro, especialista em retenção de reels. Responda SOMENTE JSON válido.\n\n${VOZ_CRIA}` },
          { role: "user", content: usr },
        ],
        max_tokens: 3000, temperature: 0.3,
      }),
    });
    if (!air.ok) { console.error("[apify-scrape] engenharia gateway error", air.status); return items; }
    const aj = await air.json();
    let s = String(aj.choices?.[0]?.message?.content || "").replace(/```json/gi, "").replace(/```/g, "").trim();
    const st = s.indexOf("{"); const en = s.lastIndexOf("}");
    if (st >= 0 && en > st) s = s.slice(st, en + 1);
    const analises = (JSON.parse(s)?.analises ?? []) as Array<Record<string, unknown>>;
    // O modelo às vezes devolve um campo como OBJETO ({frase, mecanismo}) mesmo
    // com o prompt proibindo; String() disso vira "[object Object]" na tela.
    // Achata qualquer coisa em frase.
    const texto = (v: unknown): string => {
      if (v == null) return "";
      if (typeof v === "string") return v;
      if (Array.isArray(v)) return v.map(texto).filter(Boolean).join(" · ");
      if (typeof v === "object") return Object.values(v as Record<string, unknown>).map(texto).filter(Boolean).join(" · ");
      return String(v);
    };
    for (const a of analises) {
      const idx = Number(a?.i);
      if (!Number.isInteger(idx) || !items[idx]) continue;
      items[idx].engenharia = {
        gancho: texto(a.gancho).slice(0, 400),
        estrutura: Array.isArray(a.estrutura) ? a.estrutura.map((e) => texto(e).slice(0, 200)).filter(Boolean).slice(0, 6) : [],
        cta: texto(a.cta).slice(0, 250),
        porque: texto(a.porque).slice(0, 300),
        adaptacao: texto(a.adaptacao).slice(0, 400),
      };
      if (!items[idx].summary && a.resumo) items[idx].summary = texto(a.resumo).slice(0, 300);
    }
    return items;
  } catch (e) {
    console.error("[apify-scrape] engenharia falhou", e);
    return items;
  }
}

// ── Geração das ideias ─────────────────────────────────────────────────────
async function gerarIdeias(
  svc: SupabaseClient, type: string, inputHandle: string, top: any[],
  client: Record<string, any> | null, chaveGemini: string,
): Promise<Array<{ title: string; format: string; rationale: string }>> {
  const clientName = client?.name || "o cliente";
  let nicho = client?.segment || "geral";
  let clientCtx = "";
  const ownerId = client?.cria_owner_id as string | null | undefined;

  if (ownerId) {
    const [prof2, pilRes, brandRes, persRes, recentRes] = await Promise.all([
      svc.from("profiles").select("niche").eq("id", ownerId).maybeSingle(),
      svc.from("pillars").select("name").eq("user_id", ownerId),
      svc.from("brand_items").select("type, name").eq("user_id", ownerId),
      svc.from("personas").select("name, pain_points, interests").eq("user_id", ownerId).limit(1),
      svc.from("posts").select("title").eq("user_id", ownerId).order("created_at", { ascending: false }).limit(15),
    ]);
    nicho = (prof2.data as any)?.niche || nicho;
    const pilares = (pilRes.data || []).map((p: any) => p.name).join(", ");
    const brand = brandRes.data || [];
    const tom = brand.filter((b: any) => b.type === "tom").map((b: any) => b.name).join(", ");
    const evitar = brand.filter((b: any) => b.type === "evitar").map((b: any) => b.name).join(", ");
    const persona = (persRes.data || [])[0] as any;
    const recentes = (recentRes.data || []).map((p: any) => p.title).filter(Boolean).slice(0, 12).join("; ");
    clientCtx = `O cliente TEM conta no Cria, use a marca REAL dele.
Nicho: ${nicho}
Pilares de conteúdo: ${pilares || "-"}
Tom de voz: ${tom || "-"}${evitar ? `\nEvitar: ${evitar}` : ""}${persona ? `\nPersona: ${persona.name || ""}, dores: ${(persona.pain_points || []).join(", ")}; interesses: ${(persona.interests || []).join(", ")}` : ""}
Conteúdo que o cliente JÁ fez (NÃO repita, complemente): ${recentes || "-"}`;
  } else {
    const bc = (client?.brand_core && typeof client.brand_core === "object" ? client.brand_core : {}) as Record<string, string>;
    const brandLines = [
      bc.offer && `O que vende: ${bc.offer}`,
      bc.valueProp && `Proposta de valor/diferencial: ${bc.valueProp}`,
      bc.audience && `Público-alvo: ${bc.audience}`,
      bc.contentThemes && `Temas/pilares: ${bc.contentThemes}`,
      bc.toneOfVoice && `Tom de voz: ${bc.toneOfVoice}`,
      bc.personality && `Personalidade: ${bc.personality}`,
      bc.avoid && `EVITAR: ${bc.avoid}`,
    ].filter(Boolean).join("\n");
    const personaTxt = client?.persona && typeof client.persona === "object" ? JSON.stringify(client.persona).slice(0, 600) : "";
    clientCtx = `O cliente NÃO tem conta no Cria, use SÓ o Brandbook que a social mídia cadastrou no CRM.
Nicho/segmento: ${nicho}${brandLines ? `\n${brandLines}` : ""}${personaTxt ? `\nPersona (CRM): ${personaTxt}` : ""}`;
  }

  const sys = `Você é estrategista de conteúdo brasileiro. Gere ideias PRONTAS pro cliente, SEMPRE dentro da marca e do nicho DELE. O concorrente serve só de inspiração de FORMATO/gancho/roteiro, nunca copie o assunto se for de outro nicho. Responda SOMENTE JSON válido.\n\n${VOZ_CRIA}`;

  const h = cleanHandle(inputHandle);
  let fonte = "";
  let tarefa = "";

  if (type === "comments") {
    const cs = top.slice(0, 25).map((c: any, i: number) => `${i + 1}. "${String(c.text || "").replace(/\s+/g, " ").slice(0, 160)}"`).join("\n");
    fonte = `=== COMENTÁRIOS do público no post de @${h} ===\n${cs}`;
    tarefa = `Leia os comentários, identifique as DÚVIDAS, pedidos e objeções recorrentes e transforme em PAUTAS pro cliente (${clientName}), no nicho ${nicho}. Cada dúvida vira uma ideia que responde/resolve.`;
  } else if (type === "transcription") {
    const ts = top.slice(0, 8).map((x: any, i: number) => {
      const t = String(x.transcript || x.transcriptText || x.transcription || x.captions || x.text || "").replace(/\s+/g, " ").slice(0, 600);
      const v = x.videoPlayCount || x.playCount || x.views;
      return `${i + 1}.${v ? ` [${v} views]` : ""} roteiro: "${t}"`;
    }).join("\n");
    fonte = `=== REELS de @${h} (roteiro transcrito do áudio) ===\n${ts}`;
    tarefa = `Analise a ESTRUTURA dos roteiros que funcionaram (o gancho dos 3 primeiros segundos, a ordem das ideias, o CTA) e gere ideias de reels pro cliente (${clientName}) no nicho ${nicho}, usando a mesma estrutura mas com o assunto DELE.`;
  } else if (type === "ads") {
    const as = top.slice(0, 10).map((a: any, i: number) =>
      `${i + 1}.${a.isActive ?? a.active ? " [ativo]" : ""} "${String(a.adText || a.snapshot?.body?.text || a.body || a.text || "").replace(/\s+/g, " ").slice(0, 180)}"`).join("\n");
    fonte = `=== ANÚNCIOS que @${h} está PAGANDO pra rodar (Meta Ad Library) ===\n${as}`;
    tarefa = `Esses são os anúncios que o concorrente PAGA pra promover revelam a oferta, o ângulo e o gancho que funcionam pra ele. Gere ideias de conteúdo ORGÂNICO pro cliente (${clientName}) no nicho ${nicho}, inspiradas nesses ângulos (sem copiar a oferta).`;
  } else {
    const ps = top.slice(0, 8).map((x: any, i: number) =>
      `${i + 1}. [${x.productType || x.type}] ${x.likesCount || 0} curtidas, ${x.commentsCount || 0} coment${x.videoPlayCount ? `, ${x.videoPlayCount} views` : ""}, "${(x.caption || "").replace(/\s+/g, " ").slice(0, 120)}"`).join("\n");
    fonte = `=== CONCORRENTE @${h}, o que mais engajou ===\n${ps}`;
    tarefa = `Aproveite o FORMATO/gancho que funcionou no concorrente e gere ideias no nicho ${nicho} e na VOZ do cliente.`;
  }

  const usr = `=== CLIENTE: ${clientName} ===
${clientCtx}

${fonte}

${tarefa}
Gere de 5 a 8 ideias PRO CLIENTE (${clientName}). Formato:
{"ideas":[{"title":"gancho/título pronto (max 80 chars)","format":"reels|carrossel|foto","rationale":"1 frase: por que essa ideia (ligada à fonte acima)"}]}
REGRAS: 100% no nicho ${nicho}; se a fonte for de outro nicho, use SÓ a estrutura/gancho, nunca o tema; não repita o que o cliente já faz. Português BR, específico.`;

  try {
    const air = await iaFetch(IA_URL, {
      method: "POST", headers: { "Authorization": `Bearer ${chaveGemini}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "google/gemini-2.5-flash-lite", messages: [{ role: "system", content: sys }, { role: "user", content: usr }], max_tokens: 2048, temperature: 0.4 }),
    });
    if (!air.ok) { console.error("[apify-scrape] ideas gateway error", air.status); return []; }
    const aj = await air.json();
    let s = String(aj.choices?.[0]?.message?.content || "").replace(/```json/gi, "").replace(/```/g, "").trim();
    const st = s.indexOf("{"); const en = s.lastIndexOf("}");
    if (st >= 0 && en > st) s = s.slice(st, en + 1);
    const parsed = JSON.parse(s);
    return Array.isArray(parsed?.ideas) ? parsed.ideas : [];
  } catch (e) { console.error("[apify-scrape] ideas gen failed", e); return []; }
}

// ═══════════════════════════════════════════════════════════════════════════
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

    const body = await req.json().catch(() => ({}));
    definirContextoIA({ funcao: `apify-scrape:${String((body as Record<string, unknown>)?.action ?? "?").slice(0, 40)}`, userId: user.id });
    const apifyToken = Deno.env.get("APIFY_TOKEN");
    if (!apifyToken) return json({ error: "apify_not_configured" }, 500);

    // Tenant efetivo (colaborador atua no gestor).
    let mgr = user.id;
    const reqMgr = body?.manager_id ? String(body.manager_id) : null;
    if (reqMgr && reqMgr !== user.id) {
      const { data: link } = await svc.from("manager_members")
        .select("id").eq("manager_id", reqMgr).eq("member_id", user.id).eq("status", "ativo").maybeSingle();
      if (!link) return json({ error: "forbidden_team" }, 403);
      // F18: o scrape do Apify custa dinheiro. Nao basta ser colaborador ativo:
      // o gestor precisa ter liberado o modulo hub_cria pra ESTE colaborador.
      // (O dono do tenant nao cai aqui: reqMgr === user.id.) A trava do React
      // (ModuleGate) e so UX; a decisao paga e no servidor.
      const { data: perm } = await svc.from("manager_member_permissions")
        .select("id").eq("member_row_id", (link as { id: string }).id)
        .eq("module_code", "hub_cria").maybeSingle();
      if (!perm) return json({ error: "forbidden", message: "Modulo HUB CRIA nao liberado para este colaborador." }, 403);
      mgr = reqMgr;
    }

    const { data: prof } = await svc.from("profiles").select("role").eq("id", mgr).single();
    const isAdmin = prof?.role === "admin";
    let allowed = isAdmin;
    if (!allowed) {
      const { data: ent } = await svc.from("module_entitlements")
        .select("id").eq("manager_id", mgr).eq("module_code", "hub_cria").eq("status", "active").maybeSingle();
      allowed = !!ent;
    }
    if (!allowed) return json({ error: "forbidden", message: "Módulo HUB CRIA não liberado para esta conta." }, 403);

    const action = String(body?.action ?? "start");

    // ─────────────────────────────────────────────────────────────────────
    // POLL: a tela pergunta "já terminou?". Aqui a gente checa o run no Apify,
    // e SÓ quando ele termina é que baixamos os itens, resumimos, geramos as
    // ideias e lemos o CUSTO REAL. Nada disso cabia num request só.
    // ─────────────────────────────────────────────────────────────────────
    if (action === "poll") {
      const scrapeId = String(body?.scrape_id ?? "");
      if (!scrapeId) return json({ error: "missing_scrape_id" }, 400);

      const { data: job } = await svc.from("competitor_scrapes")
        .select("*").eq("id", scrapeId).eq("manager_id", mgr).maybeSingle();
      if (!job) return json({ error: "not_found" }, 404);
      if (job.status === "done" || job.status === "error") {
        return json({ ok: true, status: job.status, summary: job.result_summary, error: job.error, cost_usd: job.cost_usd });
      }
      if (!job.apify_run_id) return json({ ok: true, status: "running" });

      const runResp = await fetch(`https://api.apify.com/v2/actor-runs/${job.apify_run_id}?token=${apifyToken}`);
      if (!runResp.ok) return json({ ok: true, status: "running" });
      const run = (await runResp.json())?.data;
      const st = String(run?.status ?? "");

      if (st === "RUNNING" || st === "READY") return json({ ok: true, status: "running" });

      // CLAIM ATÔMICO (pente fino 23/09/2026). Duas abas (ou dois polls
      // seguidos) chegavam aqui juntas e cada uma disparava a transcrição e a
      // rodada de IA de novo: crédito pago em dobro e ideias duplicadas. Só
      // quem virar a linha de "running" pra "processing" continua; o resto
      // responde "running" e espera o resultado. Todo caminho abaixo termina
      // em done/error ou devolve pra "running" (estágio 1 da transcrição).
      const agora = Date.now();
      const claimVelho = job.status === "processing" && job.claimed_at && (agora - new Date(job.claimed_at).getTime()) > 4 * 60_000;
      const { data: claim } = await svc.from("competitor_scrapes")
        .update({ status: "processing", claimed_at: new Date(agora).toISOString() })
        .eq("id", scrapeId).eq("status", claimVelho ? "processing" : "running").select("id");
      if (!claim || claim.length === 0) return json({ ok: true, status: "running" });

      /* Walter, 29/12/2026: CRÉDITO GASTO SEM RESULTADO. Só o caminho "sem fala"
         devolvia. Run do Apify que falhou, perfil sem reels, transcrição que não
         iniciou e leitura que voltou vazia fechavam em erro com o crédito
         debitado (em produção: 3 transcrições "voltou vazia" em 13/10/2026).
         O claim acima garante que só um poll chega aqui, então devolve uma vez. */
      const devolverNoPoll = async (motivo: string) => {
        if (isAdmin) return;
        const { error: refErr } = await svc.rpc("refund_hub_credits", { _manager: mgr, _cost: CREDITOS[job.scrape_type] ?? 1 });
        if (refErr) console.error(`[apify-scrape] refund (${motivo})`, refErr.message);
      };

      if (st !== "SUCCEEDED") {
        await svc.from("competitor_scrapes").update({
          status: "error",
          error: `O Apify não conseguiu completar a análise (${st}). Seus créditos foram devolvidos. Tente de novo em alguns minutos.`,
          finished_at: new Date().toISOString(),
        }).eq("id", scrapeId);
        await devolverNoPoll(`apify_${st}`);
        return json({ ok: true, status: "error", error: `apify_${st}` });
      }

      // ── ESTÁGIO 1 DA TRANSCRIÇÃO: acabou de descobrir as urls dos reels.
      //    Agora sim dispara a transcrição com elas e segue no mesmo job. ──
      const estagio = (job.result_summary as { estagio?: string } | null)?.estagio;
      if (job.scrape_type === "transcription" && estagio === "descobrindo_reels") {
        const dsBusca = run?.defaultDatasetId;
        const rBusca = await fetch(`https://api.apify.com/v2/datasets/${dsBusca}/items?token=${apifyToken}&clean=true&limit=${superAmostra(job.results_limit || 5)}`);
        const achados = await rBusca.json().catch(() => []) as any[];
        const urls = (Array.isArray(achados) ? achados : [])
          .filter(isReel)
          .map((x: any) => String(x.url || x.reelUrl || (x.shortCode ? `https://www.instagram.com/reel/${x.shortCode}/` : "")))
          .filter((u: string) => /instagram\.com/i.test(u))
          .map((u: string) => u.split("?")[0].replace(/\/+$/, "") + "/")
          .slice(0, job.results_limit || 5);

        if (urls.length === 0) {
          await svc.from("competitor_scrapes").update({
            status: "error", result_summary: null,
            error: "Não achei reels nesse perfil pra transcrever. Seus créditos foram devolvidos. Se ele posta pouco reel, cole os links direto no campo de baixo.",
            finished_at: new Date().toISOString(),
          }).eq("id", scrapeId);
          await devolverNoPoll("sem_reels");
          return json({ ok: true, status: "error", error: "sem_reels" });
        }

        const runT = await fetch(`https://api.apify.com/v2/acts/linen_snack~instagram-reel-transcript-ai-extractor/runs?token=${apifyToken}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reelUrls: urls, language: "auto", enableSummary: true }),
        });
        if (!runT.ok) {
          await svc.from("competitor_scrapes").update({
            status: "error", result_summary: null,
            error: `Achei os reels mas não consegui iniciar a transcrição (Apify ${runT.status}). Seus créditos foram devolvidos.`,
            finished_at: new Date().toISOString(),
          }).eq("id", scrapeId);
          await devolverNoPoll("transcricao_nao_iniciou");
          return json({ ok: true, status: "error", error: "transcricao_nao_iniciou" });
        }
        const novoRunId = (await runT.json())?.data?.id;
        await svc.from("competitor_scrapes").update({
          apify_run_id: novoRunId,
          status: "running", // devolve o claim: o próximo poll pega o estágio 2
          result_summary: { estagio: "transcrevendo", reels: urls.length },
        }).eq("id", scrapeId);
        return json({ ok: true, status: "running" });
      }

      // Terminou. Baixa os itens.
      const dsId = run?.defaultDatasetId;
      // Em reels a gente pediu de propósito mais itens do que vai mostrar
      // (o feed vem junto), então o download tem que acompanhar o over-fetch.
      const tetoDownload = job.scrape_type === "reels"
        ? superAmostra(job.results_limit || 20)
        : (job.results_limit || 20);
      const itemsResp = await fetch(`https://api.apify.com/v2/datasets/${dsId}/items?token=${apifyToken}&clean=true&limit=${tetoDownload}`);
      let items = await itemsResp.json() as any[];
      if (!Array.isArray(items)) items = [];

      if (job.scrape_type === "reels") {
        const onlyReels = items.filter(isReel);
        // Fica com os reels e corta no que a pessoa pediu. Se o perfil não
        // tiver reels nenhum, mantém o que veio (o aviso do card já diz que a
        // leitura sai curta) mas ainda respeita o número escolhido.
        items = (onlyReels.length > 0 ? onlyReels : items).slice(0, job.results_limit || 20);
      }

      // ── A transcrição volta PELADA e aqui a gente veste ela ──
      // Verificado no dataset real (19/08): o ator de transcrição devolve SÓ
      // url, shortcode, username, duração e o texto. Nada de legenda, curtidas,
      // comentários, views ou capa, e o card da entrega saía "(sem legenda)",
      // 0 curtidas e sem imagem. Cobrar 3 créditos por isso era vergonhoso.
      // Rodamos o instagram-scraper nas MESMAS urls (síncrono, best-effort):
      // se falhar ou estourar o tempo, a entrega segue só com o roteiro.
      if (job.scrape_type === "transcription" && items.length > 0) {
        items = await enriquecerTranscricao(items, apifyToken);
      }

      // O CUSTO REAL, cobrado pelo Apify. Antes era um número chutado no código.
      const costUsd = Number(run?.usageTotalUsd ?? 0) || 0;

      // Transcrição que volta com o campo de texto vazio em TODOS os reels:
      // não é bug nosso, é reel sem fala (só música) ou áudio que o motor não
      // entendeu. Dizer isso é melhor que "voltou vazia".
      if (job.scrape_type === "transcription" && items.length > 0) {
        const comFala = items.filter((x: any) =>
          String(x.transcript || x.transcriptText || x.transcription || x.captions || x.text || "").trim().length > 0);
        if (comFala.length === 0) {
          await svc.from("competitor_scrapes").update({
            status: "error", cost_usd: costUsd, result_summary: null,
            error: `Os ${items.length} reels vieram sem fala reconhecida (só música, ou o áudio não foi entendido). Tente um reel em que a pessoa fala na câmera.`,
            finished_at: new Date().toISOString(),
          }).eq("id", scrapeId);
          // Cobrar 3 créditos por transcrição que não transcreveu nada é roubo.
          if (!isAdmin) {
            const { error: refErr } = await svc.rpc("refund_hub_credits", { _manager: mgr, _cost: CREDITOS[job.scrape_type] ?? 1 });
            if (refErr) console.error("[apify-scrape] refund (sem_fala)", refErr.message);
          }
          return json({ ok: true, status: "error", error: "sem_fala" });
        }
        items = comFala;
      }

      if (items.length === 0) {
        await svc.from("competitor_scrapes").update({
          status: "error", cost_usd: costUsd, result_summary: null,
          error: "A análise rodou mas voltou vazia. Seus créditos foram devolvidos. Confira o @ (perfil privado não dá) ou tente outro período.",
          finished_at: new Date().toISOString(),
        }).eq("id", scrapeId);
        await devolverNoPoll("empty");
        return json({ ok: true, status: "error", error: "empty" });
      }

      // Cliente do job: usado pela engenharia reversa (adaptação pro nicho
      // dele) e pelas pautas. Buscado uma vez só.
      let client: Record<string, any> | null = null;
      if (job.crm_client_id) {
        const { data: c } = await svc.from("crm_clients")
          .select("id, manager_id, segment, name, persona, brand_core, cria_owner_id")
          .eq("id", job.crm_client_id).maybeSingle();
        client = (c as Record<string, any>) ?? null;
      }
      const chaveGemini = chaveIA();

      // ── ENGENHARIA REVERSA de cada roteiro transcrito ──
      // O roteiro cru sozinho obriga a social mídia a fazer a análise de cabeça.
      // Aqui a IA decompõe cada um: gancho, estrutura em blocos, CTA, por que
      // segura retenção e como adaptar pro cliente. Best-effort: sem IA, a
      // entrega segue com o roteiro cru.
      if (job.scrape_type === "transcription" && chaveGemini) {
        items = await engenhariaReversa(items, chaveGemini, client);
      }

      const { summary, top } = summarize(items, job.scrape_type);

      // Ideias (o perfil é só raio-x, não gera pauta).
      let ideas: Array<{ title: string; format: string; rationale: string }> = [];
      if (chaveGemini && job.scrape_type !== "profile" && top.length > 0) {
        ideas = await gerarIdeias(svc, job.scrape_type, job.input_handle, top, client, chaveGemini);
      }

      if (ideas.length > 0) {
        await svc.from("creative_ideas").insert(ideas.slice(0, 10).map((i) => ({
          manager_id: mgr, crm_client_id: job.crm_client_id, scrape_id: scrapeId, source: "scrape",
          title: String(i.title || "Ideia").slice(0, 200),
          format: i.format ? String(i.format).slice(0, 40) : null,
          rationale: i.rationale ? String(i.rationale).slice(0, 400) : null,
          status: "novo",
        })));
      }

      await svc.from("competitor_scrapes").update({
        status: "done", result_summary: summary, cost_usd: costUsd, finished_at: new Date().toISOString(),
      }).eq("id", scrapeId);

      return json({ ok: true, status: "done", summary, ideas_count: ideas.length, cost_usd: costUsd });
    }

    // ─────────────────────────────────────────────────────────────────────
    // START: debita o crédito, dispara o run e VOLTA NA HORA.
    // ─────────────────────────────────────────────────────────────────────
    const type = String(body?.type ?? "posts");
    const inputHandle = String(body?.input ?? "").trim();
    const crmClientId = body?.crm_client_id ? String(body.crm_client_id) : null;
    const limit = Math.max(1, Math.min(20, Number(body?.limit) || 10));
    const since = typeof body?.since === "string" && /^\d{4}-\d{2}-\d{2}/.test(body.since) ? body.since : undefined;

    if (!inputHandle) return json({ error: "missing_input" }, 400);
    if (!TIPOS.includes(type)) return json({ error: "invalid_type" }, 400);

    // COTA. Admin não debita (é a sua conta de testes).
    const custo = CREDITOS[type] ?? 1;
    if (!isAdmin) {
      const { data: saldo, error: credErr } = await svc.rpc("bump_hub_credits", { _manager: mgr, _cost: custo });
      if (credErr) {
        const m = credErr.message ?? "";
        if (m.includes("sem_creditos")) {
          return json({ error: "no_credits", message: "Seus créditos do HUB CRIA acabaram neste mês. Compre um pacote extra pra continuar." }, 402);
        }
        console.error("[apify-scrape] credits error", m);
        return json({ error: "credits_unavailable", message: "Não consegui validar seus créditos agora." }, 500);
      }
      console.log("[apify-scrape] créditos", { mgr, custo, saldo });
    }

    // Se a análise NÃO chegar a rodar (falha de dispatch, página não achada,
    // erro interno), o crédito volta. Cobrar por análise que não aconteceu era
    // o bug: o débito acontecia acima e nenhum caminho de erro devolvia.
    const devolverCreditos = async () => {
      if (isAdmin) return;
      const { error } = await svc.rpc("refund_hub_credits", { _manager: mgr, _cost: custo });
      if (error) console.error("[apify-scrape] refund error", error.message);
    };

    if (crmClientId) {
      const { data: c } = await svc.from("crm_clients").select("id, manager_id").eq("id", crmClientId).maybeSingle();
      // Walter, 29/12/2026: o débito acontece acima; sair daqui sem devolver cobrava por análise que nem começou.
      if (!c || (c as { manager_id?: string }).manager_id !== mgr) { await devolverCreditos(); return json({ error: "forbidden_client" }, 403); }
    }

    // Concorrente do radar (opcional): é o que permite dizer, depois, "esse
    // concorrente está sem leitura há 31 dias".
    const competitorId = body?.competitor_id ? String(body.competitor_id) : null;
    if (competitorId) {
      const { data: comp } = await svc.from("hub_competitors")
        .select("id, manager_id").eq("id", competitorId).maybeSingle();
      if (!comp || (comp as { manager_id?: string }).manager_id !== mgr) {
        await devolverCreditos();
        return json({ error: "forbidden_competitor" }, 403);
      }
      await svc.from("hub_competitors")
        .update({ last_read_at: new Date().toISOString() }).eq("id", competitorId);
    }

    const { data: scrapeRow, error: insErr } = await svc.from("competitor_scrapes").insert({
      manager_id: mgr, crm_client_id: crmClientId, competitor_id: competitorId, scrape_type: type,
      input_handle: inputHandle, results_limit: limit, status: "running",
    }).select("id").single();
    if (insErr || !scrapeRow) { await devolverCreditos(); return json({ error: "job_create_failed" }, 500); }
    const scrapeId = scrapeRow.id;

    try {
      let actor: string;
      let input: Record<string, unknown>;

      if (type === "transcription") {
        const isUrl = /instagram\.com|https?:\/\//i.test(inputHandle);
        if (isUrl) {
          actor = "linen_snack~instagram-reel-transcript-ai-extractor";
          const urls = inputHandle.split(/[\s,]+/)
            .filter((u) => /instagram\.com/i.test(u))
            .map((u) => u.split("?")[0].replace(/\/+$/, "") + "/")
            .slice(0, 15);
          // IDIOMA "auto" (19/10/2026): com "pt" fixo, reel em inglês voltava
          // vazio e virava "sem fala". Provado no mesmo reel: pt = 0 caracteres,
          // auto = 960 caracteres (detectou "en").
          input = { reelUrls: urls, language: "auto", enableSummary: true };
        } else {
          // DOIS ESTÁGIOS (08/09/2026). O modo "usernames" do ator de
          // transcrição está quebrado: devolve zero itens em 2 segundos, sem
          // nem tentar (testado no Apify com bruno_perini). Então a gente faz
          // o que ele deveria fazer: primeiro descobre as urls dos reels com o
          // instagram-scraper, que funciona, e no poll dispara a transcrição
          // com essas urls (modo reelUrls, esse funciona). O usuário não vê
          // diferença: continua sendo um job só, com uma barra de progresso.
          actor = "apify~instagram-scraper";
          input = buildApifyInput("reels", inputHandle, limit, since);
          await svc.from("competitor_scrapes")
            .update({ result_summary: { estagio: "descobrindo_reels" } }).eq("id", scrapeId);
        }
      } else if (type === "ads") {
        actor = "apify~facebook-ads-scraper";
        // A CORREÇÃO: pega os anúncios DA PÁGINA do concorrente, não os anúncios
        // que MENCIONAM o nome dele. Se não achar a página, avisa em vez de
        // entregar lixo silenciosamente.
        const pageId = await resolvePageId(cleanHandle(inputHandle), apifyToken);
        if (!pageId) {
          await svc.from("competitor_scrapes").update({
            status: "error",
            error: "Não achei a página desse anunciante na biblioteca da Meta. Ou ele não roda anúncios, ou o nome da página é diferente do @ do Instagram. Tente o nome exato da página do Facebook.",
            finished_at: new Date().toISOString(),
          }).eq("id", scrapeId);
          await devolverCreditos();
          return json({ ok: true, scrape_id: scrapeId, status: "error", message: "Não achei anúncios ativos dessa página. Seus créditos foram devolvidos." });
        }
        const adUrl = `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&view_all_page_id=${pageId}`;
        input = { startUrls: [{ url: adUrl }], resultsLimit: limit, activeStatus: "active" };
      } else {
        actor = "apify~instagram-scraper";
        input = buildApifyInput(type, inputHandle, limit, since);
      }

      // ASSÍNCRONO. `/runs` dispara e devolve na hora; nada de esperar o scrape
      // dentro do request (era isso que estourava o tempo da edge function).
      const runResp = await fetch(`https://api.apify.com/v2/acts/${actor}/runs?token=${apifyToken}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      });
      if (!runResp.ok) {
        const t = await runResp.text();
        console.error("[apify-scrape] apify start error", runResp.status, t.slice(0, 300));
        await svc.from("competitor_scrapes").update({
          status: "error", error: `Não consegui iniciar a análise (Apify ${runResp.status}).`, finished_at: new Date().toISOString(),
        }).eq("id", scrapeId);
        await devolverCreditos();
        return json({ error: "apify_failed", message: `Apify retornou ${runResp.status}. Seus créditos foram devolvidos.` }, 502);
      }
      const runId = (await runResp.json())?.data?.id;

      await svc.from("competitor_scrapes").update({ apify_run_id: runId }).eq("id", scrapeId);

      return json({ ok: true, scrape_id: scrapeId, status: "running", credits_used: isAdmin ? 0 : custo });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[apify-scrape] start failed", msg);
      await svc.from("competitor_scrapes").update({ status: "error", error: msg.slice(0, 200), finished_at: new Date().toISOString() }).eq("id", scrapeId);
      await devolverCreditos();
      return json({ error: "scrape_failed", message: msg }, 500);
    }
  } catch (e) {
    await registrarErro(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), "apify-scrape", mensagemDe(e));
    return json({ error: "internal_error" }, 500);
  }
});
