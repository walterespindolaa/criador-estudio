// ═══════════════════════════════════════════════════════════════════════════
// MINHAS REFERÊNCIAS E ANÁLISE POR LINK, pro CRIADOR
// Walter, 30/11/2026: "Aprovo, constrói". Antes ele pediu pra "nao gastar
// token desnecessario do cria radar e usarmos de forma assertiva".
//
// Toda chamada paga do criador passa por aqui: confere a conta, o plano e o
// limite do mês, debita, faz a busca e grava o custo. Nenhuma chave sai daqui.
//
// O QUE CUSTA E COMO SEGURA
// - "O que bombou" (Studio): Instagram pela busca de POSTS do Apify (a mais
//   barata, 12 posts, sem transcrição); YouTube pela YouTube Data API (de
//   graça). Cache COMPARTILHADO por perfil: mesmo @ na mesma rede serve pra
//   todo mundo por 7 dias. Abrir perfil em cache não conta. Busca nova conta
//   1 das 10 do mês da conta. TikTok fica pra fase 2.
// - "Virar ideia": IA rápida (-lite), um pedido só com os 3 do topo, e a
//   resposta fica guardada até a próxima busca do perfil.
// - Análise por link: leitura rápida pra todos (IA rápida, um pedido, a partir
//   da legenda e dos números); "com o áudio" a partir do Pro (transcrição do
//   Radar); "profunda" no Studio, 5 por mês (video-analyze). CACHE POR LINK:
//   o link é lido uma vez e serve pra todos; só a "sua versão" é por pessoa.
// ═══════════════════════════════════════════════════════════════════════════
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { getCorsHeaders } from "../_shared/cors.ts";
import { iaFetch, IA_URL, definirContextoIA } from "../_shared/ia.ts";
import { VOZ_CRIA, humanizarDeep } from "../_shared/voz-cria.ts";
import {
  calcularMedia, decidirBusca, lerLink, lerPerfil, tierAlcanca, tierDaConta,
  LIMITES_MES, PLANO_MINIMO, ROTEIROS_POR_DIA, type PostPerfil, type Rede, type RedeLink, type Tier,
} from "../_shared/referencias-regras.ts";
import { autorDoOg, lerOg, resolverLink } from "../_shared/link-resolver.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

type Ctx = {
  req: Request;
  svc: SupabaseClient;
  userId: string;
  conta: string;
  tier: Tier;
  authHeader: string;
  apify: string | null;
};

const MODELO_RAPIDO = "google/gemini-2.5-flash-lite";
// Roteiro é criação: modelo cheio, igual à legenda e ao roteiro do ai-context-builder.
const MODELO_CHEIO = "google/gemini-2.5-flash";

// ── Utilidades ─────────────────────────────────────────────────────────────
function resposta(req: Request, corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });
}

async function limiteDoDia(svc: SupabaseClient, userId: string, escopo: string, limite: number): Promise<boolean> {
  try {
    const { data, error } = await svc.rpc("check_and_increment_rate_limit", {
      _user_id: userId, _scope: escopo, _window_key: new Date().toISOString().slice(0, 10), _limit: limite,
    });
    if (error || data == null) return false; // fail-closed: chamada paga não passa sem contador
    const row = Array.isArray(data) ? data[0] : data;
    return row?.allowed === true;
  } catch { return false; }
}

async function debitar(ctx: Ctx, tipo: "bombou" | "audio" | "profunda"): Promise<boolean> {
  const { error } = await ctx.svc.rpc("ref_uso_debitar", { _conta: ctx.conta, _tipo: tipo, _limite: LIMITES_MES[tipo] });
  if (error) {
    if (!String(error.message).includes("limite_mes")) console.error("[referencias] debitar", error.message);
    return false;
  }
  return true;
}
async function devolver(svc: SupabaseClient, conta: string | null, tipo: "bombou" | "audio" | "profunda") {
  if (!conta) return;
  const { error } = await svc.rpc("ref_uso_devolver", { _conta: conta, _tipo: tipo });
  if (error) console.error("[referencias] devolver", error.message);
}
async function usadosNoMes(ctx: Ctx, tipo: string): Promise<number> {
  const mes = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7); // Brasília
  const { data } = await ctx.svc.from("ref_uso_mensal").select("n").eq("user_id", ctx.conta).eq("mes", mes).eq("tipo", tipo).maybeSingle();
  return Number((data as { n?: number } | null)?.n ?? 0);
}
async function registrarCusto(ctx: Ctx, tipo: string, alvo: string, custo: number | null) {
  await ctx.svc.from("ref_custos").insert({ user_id: ctx.userId, conta_id: ctx.conta, tipo, alvo, cost_usd: custo });
}

// ── Apify ──────────────────────────────────────────────────────────────────
// Dispara e espera até 60 s (cabe na edge). O run traz o custo REAL
// (usageTotalUsd), que é o que vai pro registro, não número chutado.
async function rodarApify(token: string, ator: string, input: unknown, limite: number): Promise<{ itens: any[]; custo: number | null }> {
  const r = await fetch(`https://api.apify.com/v2/acts/${ator}/runs?token=${token}&waitForFinish=60`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
    signal: AbortSignal.timeout(70000),
  });
  if (!r.ok) throw new Error(`apify ${r.status}`);
  let run = (await r.json())?.data;
  if (run?.status === "RUNNING" || run?.status === "READY") {
    const r2 = await fetch(`https://api.apify.com/v2/actor-runs/${run.id}?token=${token}&waitForFinish=45`, { signal: AbortSignal.timeout(55000) });
    run = (await r2.json())?.data ?? run;
  }
  if (run?.id && (run.status === "RUNNING" || run.status === "READY")) throw new ApifyRodando(run.id);
  if (run?.status !== "SUCCEEDED") throw new Error(`apify run ${run?.status ?? "?"}`);
  return await itensDoRun(token, run, limite);
}

/* PERFIL GRANDE DEMORA MAIS QUE A ESPERA (Walter, 07/12/2026, print da loja
   com @tokstok deu "A busca falhou agora"): o Apify passava de 105 s, a função
   desistia, devolvia o crédito e a busca seguia rodando e sendo cobrada lá.
   Agora quem passou da espera guarda o id da busca; a tela já pergunta de novo
   a cada 8 s e a próxima pergunta só lê o resultado, sem pagar outra vez. */
class ApifyRodando extends Error {
  constructor(public runId: string) { super("apify_rodando"); }
}
async function itensDoRun(token: string, run: any, limite: number): Promise<{ itens: any[]; custo: number | null }> {
  const ds = await fetch(`https://api.apify.com/v2/datasets/${run.defaultDatasetId}/items?token=${token}&clean=true&limit=${limite}`);
  const itens = await ds.json().catch(() => []);
  return { itens: Array.isArray(itens) ? itens : [], custo: typeof run.usageTotalUsd === "number" ? run.usageTotalUsd : null };
}
async function estadoDoRun(token: string, runId: string): Promise<any> {
  const r = await fetch(`https://api.apify.com/v2/actor-runs/${runId}?token=${token}`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`apify ${r.status}`);
  return (await r.json())?.data ?? null;
}

/* Capa do Instagram vem de CDN que expira em dias. O cache vale 7 dias e é
   visto por todo mundo, então a capa vai pro bucket público 'saved-covers'
   (o mesmo dos salvos), com nome fixo por post: buscar de novo sobrescreve. */
async function guardarCapa(svc: SupabaseClient, cdn: string | null, caminho: string): Promise<string | null> {
  if (!cdn || !/^https:\/\//i.test(cdn)) return null;
  try {
    const r = await fetch(cdn, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const ct = (r.headers.get("content-type") || "image/jpeg").toLowerCase();
    if (!ct.startsWith("image/")) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    if (!buf.byteLength || buf.byteLength > 5 * 1024 * 1024) return null;
    const { error } = await svc.storage.from("saved-covers").upload(caminho, buf, { contentType: ct, upsert: true });
    if (error) return null;
    return svc.storage.from("saved-covers").getPublicUrl(caminho).data.publicUrl;
  } catch { return null; }
}

const formatoIG = (x: any): string => {
  const t = String(x?.type ?? "").toLowerCase();
  const pt = String(x?.productType ?? "").toLowerCase();
  if (pt === "clips" || t === "video") return "reels";
  if (t === "sidecar") return "carrossel";
  return "foto";
};
const viewsIG = (x: any): number | null => {
  const v = Number(x?.videoPlayCount ?? x?.videoViewCount ?? 0);
  return v > 0 ? v : null;
};

// ── YouTube Data API (de graça, cota diária do Google) ──────────────────────
const chaveYT = () => Deno.env.get("YOUTUBE_API_KEY") ?? Deno.env.get("GOOGLE_API_KEY") ?? null;

async function ytGet(caminho: string, params: Record<string, string>): Promise<any> {
  const key = chaveYT();
  if (!key) throw new Error("sem_chave_youtube");
  const q = new URLSearchParams({ ...params, key });
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${caminho}?${q}`, { signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`youtube ${r.status}: ${String(j?.error?.message ?? "").slice(0, 160)}`);
  return j;
}

/** PT1M5S -> 65 */
function segundosISO(d: string | undefined): number | null {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d ?? "");
  if (!m) return null;
  return (Number(m[1] ?? 0) * 3600) + (Number(m[2] ?? 0) * 60) + Number(m[3] ?? 0);
}

async function ytCanal(handle: string) {
  const params: Record<string, string> = { part: "snippet,statistics,contentDetails" };
  if (/^UC[\w-]{20,}$/i.test(handle)) params.id = handle; else params.forHandle = `@${handle}`;
  const j = await ytGet("channels", params);
  const c = j?.items?.[0];
  if (!c) return null;
  return {
    id: c.id as string,
    nome: (c.snippet?.title as string) ?? null,
    avatar: (c.snippet?.thumbnails?.medium?.url ?? c.snippet?.thumbnails?.default?.url ?? null) as string | null,
    seguidores: c.statistics?.hiddenSubscriberCount ? null : Number(c.statistics?.subscriberCount ?? 0) || null,
    uploads: c.contentDetails?.relatedPlaylists?.uploads as string | undefined,
  };
}

async function ytVideos(ids: string[]): Promise<any[]> {
  if (!ids.length) return [];
  const j = await ytGet("videos", { part: "snippet,statistics,contentDetails", id: ids.join(",") });
  return Array.isArray(j?.items) ? j.items : [];
}

const postYT = (v: any): PostPerfil => {
  const dur = segundosISO(v.contentDetails?.duration);
  return {
    url: dur != null && dur <= 180 ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`,
    thumb: v.snippet?.thumbnails?.high?.url ?? v.snippet?.thumbnails?.medium?.url ?? null,
    caption: String(v.snippet?.title ?? "").slice(0, 300),
    views: Number(v.statistics?.viewCount ?? 0) || null,
    likes: Number(v.statistics?.likeCount ?? 0) || 0,
    comments: Number(v.statistics?.commentCount ?? 0) || 0,
    formato: dur != null && dur <= 180 ? "shorts" : "video",
    duracao: dur,
    data: v.snippet?.publishedAt ?? null,
  };
};

// ── IA rápida (um pedido, JSON) ────────────────────────────────────────────
async function iaJson(sistema: string, usuario: string, maxTokens = 1200): Promise<Record<string, unknown> | null> {
  try {
    const r = await iaFetch(IA_URL, {
      method: "POST",
      body: JSON.stringify({
        model: MODELO_RAPIDO,
        response_format: { type: "json_object" },
        temperature: 0.6,
        max_tokens: maxTokens,
        messages: [{ role: "system", content: `${sistema}\n\n${VOZ_CRIA}` }, { role: "user", content: usuario }],
      }),
      signal: AbortSignal.timeout(40000),
    });
    if (!r.ok) { console.error("[referencias] ia", r.status); return null; }
    const j = await r.json();
    const txt = String(j?.choices?.[0]?.message?.content ?? "");
    const m = txt.match(/\{[\s\S]*\}/);
    return m ? humanizarDeep(JSON.parse(m[0])) as Record<string, unknown> : null;
  } catch (e) { console.error("[referencias] ia", (e as Error).message); return null; }
}
const txt = (v: unknown, max = 400) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// ═══════════════════════════════════════════════════════════════════════════
// PERFIL: achar (adicionar) e "O que bombou"
// ═══════════════════════════════════════════════════════════════════════════
async function perfilBuscar(ctx: Ctx, body: Record<string, unknown>) {
  const rede = (["instagram", "youtube", "tiktok"].includes(String(body.rede)) ? body.rede : "instagram") as Rede;
  const p = lerPerfil(String(body.entrada ?? ""), rede);
  if (!p) return resposta(ctx.req, { error: "perfil_invalido", message: "Não entendi esse perfil. Cole o @ ou o link do perfil." }, 400);
  // YouTube é consultado de graça. Instagram usa a busca mais barata (abaixo).
  // TikTok entra só com o @ por enquanto.
  if (p.network === "youtube" && chaveYT()) {
    if (!await limiteDoDia(ctx.svc, ctx.userId, "ref-perfil-buscar", 60)) return resposta(ctx.req, { ...p, achado: false });
    try {
      const c = await ytCanal(p.handle);
      if (c) return resposta(ctx.req, { ...p, achado: true, display_name: c.nome, avatar_url: c.avatar, followers: c.seguidores });
      return resposta(ctx.req, { ...p, achado: false, aviso: "Não achei esse canal no YouTube. Confira o @." });
    } catch (e) { console.error("[referencias] yt canal", (e as Error).message); }
  }
  /* INSTAGRAM ACHA O PERFIL TAMBÉM (Walter, 30/11/2026: "eu pesquiso o
     instagram ali e ele nao mostra igual o seu que ele encontrou o perfil").
     Antes o Instagram entrava só com o @ e a inicial. Agora a lupa busca nome,
     foto e seguidores. Pra gastar pouco: (1) se o perfil já está no cache de
     alguém, sai de graça; (2) senão usa a busca de detalhes do Apify, a mais
     barata (uns US$ 0,0008), 1 resultado; (3) até 20 buscas por pessoa por dia.
     A foto vai pro bucket, porque o link do Instagram expira em dias. */
  if (p.network === "instagram" && ctx.apify) {
    const { data: c } = await ctx.svc.from("ref_profile_cache").select("display_name, avatar_url, followers")
      .eq("network", "instagram").eq("handle", p.handle).maybeSingle();
    const cache = c as { display_name: string | null; avatar_url: string | null; followers: number | null } | null;
    if (cache?.avatar_url || cache?.display_name) {
      return resposta(ctx.req, { ...p, achado: true, display_name: cache.display_name, avatar_url: cache.avatar_url, followers: cache.followers });
    }
    if (!await limiteDoDia(ctx.svc, ctx.userId, "ref-perfil-buscar-ig", 20)) return resposta(ctx.req, { ...p, achado: false });
    try {
      const { itens, custo } = await rodarApify(ctx.apify, "apify~instagram-scraper", {
        directUrls: [`https://www.instagram.com/${p.handle}/`], resultsType: "details", resultsLimit: 1, addParentData: false,
      }, 1);
      await registrarCusto(ctx, "perfil_ig", `instagram:${p.handle}`, custo);
      const x = itens[0];
      if (!x || x.error || !(x.username || x.fullName)) {
        return resposta(ctx.req, { ...p, achado: false, aviso: "Não achei esse perfil no Instagram. Confira o @." });
      }
      const nome = txt(x.fullName, 80) || null;
      const seguidores = Number.isFinite(Number(x.followersCount)) ? Number(x.followersCount) : null;
      const foto = await guardarCapa(ctx.svc, x.profilePicUrlHD ?? x.profilePicUrl ?? null, `refs/instagram/${p.handle}/avatar.jpg`);
      await ctx.svc.from("ref_profile_cache").upsert(
        { network: "instagram", handle: p.handle, display_name: nome, avatar_url: foto, followers: seguidores },
        { onConflict: "network,handle" },
      );
      // Se a pessoa guardou o perfil antes de a busca acabar, o cartão dela
      // ganha a foto e o nome agora.
      if (ctx.conta && (nome || foto)) {
        const patch: Record<string, unknown> = {};
        if (nome) patch.display_name = nome;
        if (foto) patch.avatar_url = foto;
        await ctx.svc.from("creator_refs").update(patch).eq("user_id", ctx.conta).eq("network", "instagram").eq("handle", p.handle);
      }
      return resposta(ctx.req, { ...p, achado: true, display_name: nome, avatar_url: foto, followers: seguidores });
    } catch (e) { console.error("[referencias] ig perfil", (e as Error).message); }
  }
  return resposta(ctx.req, { ...p, achado: false });
}

async function buscarPerfilInstagram(ctx: Ctx, handle: string) {
  if (!ctx.apify) throw new Error("sem_apify");
  const { itens, custo } = await rodarApify(ctx.apify, "apify~instagram-scraper", {
    directUrls: [`https://www.instagram.com/${handle}/`], resultsType: "posts", resultsLimit: 12, addParentData: false,
  }, 12);
  return await perfilInstagramDosItens(ctx, handle, itens, custo);
}
async function perfilInstagramDosItens(ctx: Ctx, handle: string, itens: any[], custo: number | null) {
  const brutos = itens.filter((x) => x && (x.likesCount != null || x.commentsCount != null || viewsIG(x) != null));
  const posts: PostPerfil[] = await Promise.all(brutos.slice(0, 12).map(async (x) => {
    const sc = String(x.shortCode ?? x.id ?? crypto.randomUUID());
    return {
      url: String(x.url ?? `https://www.instagram.com/p/${sc}/`),
      thumb: await guardarCapa(ctx.svc, x.displayUrl ?? x.thumbnailUrl ?? null, `refs/instagram/${handle}/${sc}.jpg`),
      caption: String(x.caption ?? "").slice(0, 300),
      views: viewsIG(x),
      likes: Math.max(0, Number(x.likesCount ?? 0) || 0), // o Instagram devolve -1 quando a curtida é escondida
      comments: Math.max(0, Number(x.commentsCount ?? 0) || 0),
      formato: formatoIG(x),
      duracao: x.videoDuration != null ? Math.round(Number(x.videoDuration)) : null,
      data: x.timestamp ?? null,
    };
  }));
  const nome = brutos[0]?.ownerFullName ?? null;
  return { posts, nome, avatar: null as string | null, seguidores: null as number | null, custo };
}

async function buscarPerfilYouTube(handle: string) {
  const c = await ytCanal(handle);
  if (!c || !c.uploads) throw new Error("canal_nao_achado");
  const pl = await ytGet("playlistItems", { part: "contentDetails", playlistId: c.uploads, maxResults: "12" });
  const ids = (pl?.items ?? []).map((i: any) => i?.contentDetails?.videoId).filter(Boolean);
  const vids = await ytVideos(ids);
  return { posts: vids.map(postYT), nome: c.nome, avatar: c.avatar, seguidores: c.seguidores, custo: 0 };
}

async function bombou(ctx: Ctx, body: Record<string, unknown>) {
  const network = String(body.network ?? "") as Rede;
  const handle = String(body.handle ?? "").toLowerCase().replace(/^@/, "");
  if (!["instagram", "youtube", "tiktok"].includes(network) || !/^[a-z0-9._-]{1,60}$/i.test(handle)) {
    return resposta(ctx.req, { error: "perfil_invalido" }, 400);
  }
  if (!tierAlcanca(ctx.tier, PLANO_MINIMO.bombou)) return resposta(ctx.req, { status: "bloqueado" });
  if (network === "tiktok") return resposta(ctx.req, { status: "fase2" });

  const ler = async () => {
    const { data } = await ctx.svc.from("ref_profile_cache").select("*").eq("network", network).eq("handle", handle).maybeSingle();
    return data as any;
  };
  const montar = async (status: string, c: any, extra: Record<string, unknown> = {}) => {
    const usados = await usadosNoMes(ctx, "bombou");
    // Nome e foto achados na busca vão pro cartão da lista de quem abriu.
    if (c && (c.display_name || c.avatar_url)) {
      const patch: Record<string, unknown> = {};
      if (c.display_name) patch.display_name = c.display_name;
      if (c.avatar_url) patch.avatar_url = c.avatar_url;
      await ctx.svc.from("creator_refs").update(patch).eq("user_id", ctx.conta).eq("network", network).eq("handle", handle);
    }
    return resposta(ctx.req, {
      status, usados, limite: LIMITES_MES.bombou,
      perfil: c && c.fetched_at ? {
        display_name: c.display_name, avatar_url: c.avatar_url, followers: c.followers,
        metrica: c.metrica, media: c.media, fetched_at: c.fetched_at, posts: c.posts ?? [],
      } : null,
      ...extra,
    });
  };

  const gravarLeitura = async (r: { posts: PostPerfil[]; nome: string | null; avatar: string | null; seguidores: number | null; custo: number | null }, c: any) => {
    if (!r.posts.length) throw new Error("sem_posts");
    const m = calcularMedia(r.posts);
    const antes = Number(c?.cost_usd ?? 0);
    await ctx.svc.from("ref_profile_cache").update({
      display_name: r.nome ?? c?.display_name ?? null,
      avatar_url: r.avatar ?? c?.avatar_url ?? null,
      followers: r.seguidores ?? c?.followers ?? null,
      metrica: m.metrica, media: m.media, posts: m.posts,
      fetched_at: new Date().toISOString(), fetching_since: null, error: null,
      apify_run_id: null, apify_conta: null,
      cost_usd: antes + (r.custo ?? 0),
    }).eq("network", network).eq("handle", handle);
    await registrarCusto(ctx, network === "instagram" ? "bombou_ig" : "bombou_yt", `${network}:${handle}`, r.custo);
    return montar("ok", await ler(), { buscou_agora: true });
  };
  const falhou = async (e: unknown, contaQuePagou: string | null, c: any) => {
    const msg = (e as Error).message;
    console.error("[referencias] bombou", network, handle, msg);
    await devolver(ctx.svc, contaQuePagou, "bombou");
    await ctx.svc.from("ref_profile_cache").update({ fetching_since: null, apify_run_id: null, apify_conta: null, error: msg.slice(0, 200) })
      .eq("network", network).eq("handle", handle);
    const message = msg === "sem_posts" || msg === "canal_nao_achado"
      ? "Não achei posts públicos desse perfil. Ele pode ser privado ou o @ mudou."
      : msg === "sem_chave_youtube" ? "A leitura do YouTube ainda não foi ligada." : "A busca falhou agora. Não contou no seu mês; tente de novo daqui a pouco.";
    return montar("erro", c, { message });
  };

  const cache = await ler();

  // Busca do Apify que passou da espera: confere se acabou, sem pagar de novo.
  if (cache?.apify_run_id && ctx.apify) {
    const runId = String(cache.apify_run_id);
    const contaQuePagou = (cache.apify_conta as string | null) ?? null;
    try {
      const run = await estadoDoRun(ctx.apify, runId);
      const rodando = run?.status === "RUNNING" || run?.status === "READY";
      const desde = new Date(cache.fetching_since ?? 0).getTime();
      if (rodando && Date.now() - desde < 8 * 60_000) return montar("buscando", cache);
      // Só um pega o resultado, mesmo com duas telas perguntando juntas.
      const { data: pegou } = await ctx.svc.from("ref_profile_cache").update({ apify_run_id: null })
        .eq("network", network).eq("handle", handle).eq("apify_run_id", runId).select("network");
      if (!pegou?.length) return montar("buscando", await ler());
      if (rodando) {
        await fetch(`https://api.apify.com/v2/actor-runs/${runId}/abort?token=${ctx.apify}`, { method: "POST" }).catch(() => {});
        throw new Error("apify demorou demais");
      }
      if (run?.status !== "SUCCEEDED") throw new Error(`apify run ${run?.status ?? "?"}`);
      const { itens, custo } = await itensDoRun(ctx.apify, run, 12);
      return await gravarLeitura(await perfilInstagramDosItens(ctx, handle, itens, custo), cache);
    } catch (e) {
      return await falhou(e, contaQuePagou, cache);
    }
  }

  // Só busca no toque ("Ler" ou "Atualizar"); abrir o perfil só lê o que já tem.
  const decisao = decidirBusca({ fetchedAt: cache?.fetched_at, fetchingSince: cache?.fetching_since, usadosNoMes: await usadosNoMes(ctx, "bombou"), forcar: body.forcar === true });
  if (decisao === "sem_leitura") return montar("sem_leitura", cache);
  if (decisao === "usar_cache") return montar("ok", cache);
  if (decisao === "aguardar") return montar("buscando", cache);
  if (decisao === "sem_saldo") return montar("sem_saldo", cache);

  // TRAVA: só uma busca paga por perfil ao mesmo tempo, mesmo com duas
  // pessoas abrindo juntas. Quem não pegar a trava espera a de quem pegou.
  const agora = new Date().toISOString();
  await ctx.svc.from("ref_profile_cache").upsert({ network, handle }, { onConflict: "network,handle", ignoreDuplicates: true });
  const tresMin = new Date(Date.now() - 3 * 60_000).toISOString();
  const { data: trava } = await ctx.svc.from("ref_profile_cache").update({ fetching_since: agora })
    .eq("network", network).eq("handle", handle)
    .or(`fetching_since.is.null,fetching_since.lt.${tresMin}`).select("network");
  if (!trava?.length) return montar("buscando", cache);

  if (!await debitar(ctx, "bombou")) {
    await ctx.svc.from("ref_profile_cache").update({ fetching_since: null }).eq("network", network).eq("handle", handle);
    return montar("sem_saldo", cache);
  }
  try {
    const r = network === "instagram" ? await buscarPerfilInstagram(ctx, handle) : await buscarPerfilYouTube(handle);
    return await gravarLeitura(r, cache);
  } catch (e) {
    if (e instanceof ApifyRodando) {
      // Passou da espera: guarda a busca e segura a trava; o crédito fica
      // debitado até ela acabar (se falhar lá, devolve pra quem pagou).
      await ctx.svc.from("ref_profile_cache").update({ apify_run_id: e.runId, apify_conta: ctx.conta, fetching_since: new Date().toISOString(), error: null })
        .eq("network", network).eq("handle", handle);
      return montar("buscando", cache);
    }
    return await falhou(e, ctx.conta, cache);
  }
}

// "Virar ideia": os 3 do topo num pedido só. Leva o gancho e o formato,
// nunca o texto do outro. Guardado até a próxima busca do perfil.
async function ideias(ctx: Ctx, body: Record<string, unknown>) {
  if (!tierAlcanca(ctx.tier, PLANO_MINIMO.ideias)) return resposta(ctx.req, { status: "bloqueado" }, 403);
  const network = String(body.network ?? "");
  const handle = String(body.handle ?? "").toLowerCase().replace(/^@/, "");
  const { data: cache } = await ctx.svc.from("ref_profile_cache").select("fetched_at, posts, metrica, display_name").eq("network", network).eq("handle", handle).maybeSingle();
  const c = cache as any;
  if (!c?.fetched_at) return resposta(ctx.req, { error: "sem_busca", message: "Abra o perfil primeiro." }, 400);
  const { data: minha } = await ctx.svc.from("creator_refs").select("id, ideias, ideias_base, motivos").eq("user_id", ctx.conta).eq("network", network).eq("handle", handle).maybeSingle();
  const ref = minha as any;
  if (ref?.ideias && ref.ideias_base === c.fetched_at) return resposta(ctx.req, { ideias: ref.ideias, cache: true });

  if (!await limiteDoDia(ctx.svc, ctx.userId, "ref-ideias", 20)) {
    return resposta(ctx.req, { error: "rate_limited", message: "Muitas ideias por hoje. Amanhã libera de novo." }, 429);
  }
  const top = (c.posts as any[]).slice(0, 3);
  const linhas = top.map((p, i) =>
    `${i + 1}. formato ${p.formato}${p.duracao ? `, ${p.duracao}s` : ""}; ${p.multiplo ? `${p.multiplo}x a média do perfil` : "sem média"}; legenda: "${txt(p.caption, 280)}"`).join("\n");
  const marca = txt(body.brandContext, 3000);
  const out = await iaJson(
    `Você ajuda um criador de conteúdo brasileiro a transformar posts que deram certo em outros perfis em ideias DELE.
Leia por que cada post funcionou (o gancho e o formato) e escreva UMA ideia por post, no nicho e no tom do criador.
NUNCA copie frase, título ou legenda do outro perfil: leve só o mecanismo (tipo de gancho, estrutura, formato).
Responda só JSON: {"ideias":[{"post":1,"titulo":"a ideia do criador, até 90 caracteres","gancho":"primeira frase que ELE fala ou escreve, até 140 caracteres","formato":"reels|carrossel|foto|shorts|video e como montar em uma frase","porque":"o mecanismo que funcionou no post original, uma frase"}]}`,
    `Perfil de referência: @${handle} (${network}).${ref?.motivos?.length ? ` O criador segue esse perfil por: ${ref.motivos.join(", ")}.` : ""}
Os 3 posts que mais passaram da média:
${linhas}
${marca ? `\nBRANDBOOK DO CRIADOR:\n${marca}` : "\nO criador ainda não preencheu o Brandbook: escreva ideias que sirvam pra um criador iniciante do mesmo assunto."}`,
  );
  const lista = Array.isArray(out?.ideias) ? (out!.ideias as any[]).slice(0, 3).map((x, i) => ({
    post: Number(x.post) || i + 1, titulo: txt(x.titulo, 120), gancho: txt(x.gancho, 200), formato: txt(x.formato, 160), porque: txt(x.porque, 240),
  })).filter((x) => x.titulo) : [];
  if (!lista.length) return resposta(ctx.req, { error: "ia_falhou", message: "A IA não respondeu agora. Tente de novo." }, 502);
  if (ref?.id) await ctx.svc.from("creator_refs").update({ ideias: lista, ideias_base: c.fetched_at }).eq("id", ref.id);
  return resposta(ctx.req, { ideias: lista, cache: false });
}

// ═══════════════════════════════════════════════════════════════════════════
// ANÁLISE POR LINK
// ═══════════════════════════════════════════════════════════════════════════
async function lerLinhaLink(svc: SupabaseClient, key: string) {
  const { data } = await svc.from("ref_link_cache").select("*").eq("url_key", key).maybeSingle();
  return data as any;
}

type LinkLido = { network: RedeLink; key: string; id: string };

/* O LINK DO PEDIDO, JÁ RESOLVIDO (Walter, 29/12/2026). Link curto do TikTok
   (vm.tiktok.com), /share/reel/ do Instagram e lnkd.in não trazem o id: o
   salvo existia e a análise respondia "link inválido". Agora o servidor segue
   o redirecionamento (só dentro da própria rede) antes de ler, e o link de
   verdade fica gravado no salvo pra próxima vez não precisar seguir de novo. */
async function linkDoPedido(ctx: Ctx, body: Record<string, unknown>): Promise<{ url: string; l: LinkLido | null }> {
  const bruto = String(body.url ?? "").trim();
  const direto = lerLink(bruto);
  if (direto) return { url: bruto, l: direto };
  const { url, resolvido } = await resolverLink(bruto);
  const l = resolvido ? lerLink(url) : null;
  if (l && typeof body.savedRefId === "string" && body.savedRefId) {
    // Erro aqui (ex.: o mesmo post já salvo com o link longo) não atrapalha a leitura.
    const { error } = await ctx.svc.from("saved_refs").update({ url }).eq("id", body.savedRefId).eq("user_id", ctx.conta);
    if (error) console.error("[referencias] gravar link final", error.message);
  }
  return { url: l ? url : bruto, l };
}

/** Legenda, números e capa do link. Instagram pelo Apify (1 post), YouTube
 *  pela API (grátis), TikTok pelo oEmbed público (grátis, sem números) e
 *  LinkedIn pela prévia pública da página (grátis, sem números). */
async function dadosDoLink(ctx: Ctx, url: string, l: LinkLido) {
  if (l.network === "linkedin") {
    const og = await lerOg(url, "linkedin");
    const texto = txt(og.texto || og.titulo, 1500);
    if (!texto) throw new Error("post_nao_achado");
    return {
      author: autorDoOg(og.titulo, "linkedin"), author_handle: null as string | null, caption: texto,
      thumb: og.imagem && /^https:\/\//i.test(og.imagem) ? await guardarCapa(ctx.svc, og.imagem, `refs/links/${l.key.replace(/[^\w-]/g, "_")}.jpg`) : null,
      media_type: null as string | null, stats: null, custo: 0,
    };
  }
  if (l.network === "youtube") {
    const [v] = await ytVideos([l.id]);
    if (!v) throw new Error("video_nao_achado");
    const p = postYT(v);
    return {
      author: v.snippet?.channelTitle ?? null, author_handle: null as string | null, caption: `${p.caption}\n${txt(v.snippet?.description, 600)}`.trim(),
      thumb: p.thumb, media_type: "video", stats: { views: p.views, likes: p.likes, comments: p.comments, duracao: p.duracao, formato: p.formato, canal_id: v.snippet?.channelId ?? null }, custo: 0,
    };
  }
  if (l.network === "tiktok") {
    const r = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(10000) });
    const j = r.ok ? await r.json().catch(() => ({})) : {};
    const autorUrl = String((j as any).author_url ?? "");
    return {
      author: (j as any).author_name ?? null, author_handle: autorUrl.match(/@([\w.]+)/)?.[1]?.toLowerCase() ?? null,
      caption: txt((j as any).title, 1500), thumb: null, media_type: "video", stats: null, custo: 0,
    };
  }
  if (!ctx.apify) throw new Error("sem_apify");
  const { itens, custo } = await rodarApify(ctx.apify, "apify~instagram-scraper", { directUrls: [url], resultsType: "posts", resultsLimit: 1, addParentData: false }, 1);
  const x = itens[0];
  if (!x) throw new Error("post_nao_achado");
  return {
    author: x.ownerFullName ?? x.ownerUsername ?? null, author_handle: x.ownerUsername ? String(x.ownerUsername).toLowerCase() : null,
    caption: String(x.caption ?? "").slice(0, 1500),
    thumb: await guardarCapa(ctx.svc, x.displayUrl ?? null, `refs/links/${l.key.replace(/[^\w-]/g, "_")}.jpg`),
    media_type: formatoIG(x) === "reels" ? "video" : formatoIG(x) === "carrossel" ? "carousel" : "image",
    stats: { views: viewsIG(x), likes: Math.max(0, Number(x.likesCount ?? 0) || 0), comments: Math.max(0, Number(x.commentsCount ?? 0) || 0), duracao: x.videoDuration != null ? Math.round(Number(x.videoDuration)) : null, formato: formatoIG(x), data: x.timestamp ?? null },
    custo,
  };
}

/** Grava o que a pessoa leu no post salvo dela (e só se o salvo for da conta).
 *  `linha` é o cache do link: se o salvo ainda está sem capa, legenda ou autor,
 *  aproveita o que a leitura já trouxe (29/12/2026: no Instagram isso evita um
 *  segundo pedido pago só pra buscar a capa). */
async function guardarNoSalvo(ctx: Ctx, savedId: unknown, patch: Record<string, unknown>, linha?: any) {
  if (typeof savedId !== "string" || !savedId) return;
  const { data } = await ctx.svc.from("saved_refs").select("id, analise, thumbnail_url, caption, author, media_type").eq("id", savedId).eq("user_id", ctx.conta).maybeSingle();
  if (!data) return;
  const s = data as any;
  const atual = (s.analise ?? {}) as Record<string, unknown>;
  const extra: Record<string, unknown> = {};
  if (linha) {
    if (!s.thumbnail_url && linha.thumb) extra.thumbnail_url = linha.thumb;
    if (!s.caption && linha.caption) extra.caption = String(linha.caption).slice(0, 800);
    if (!s.author && linha.author) extra.author = linha.author;
    if (!s.media_type && linha.media_type) extra.media_type = linha.media_type;
  }
  await ctx.svc.from("saved_refs").update({ analise: { ...atual, ...patch }, ...extra }).eq("id", savedId);
}

/** "8x a média dele", quando o perfil de quem postou já está no cache. */
async function multiploNoPerfil(svc: SupabaseClient, network: RedeLink, handle: string | null, stats: any): Promise<number | null> {
  if (!handle || !stats) return null;
  const { data } = await svc.from("ref_profile_cache").select("metrica, media").eq("network", network).eq("handle", handle).maybeSingle();
  const c = data as any;
  if (!c?.media) return null;
  const v = c.metrica === "views" ? Number(stats.views ?? 0) : Number(stats.likes ?? 0) + Number(stats.comments ?? 0);
  return v > 0 ? Math.round((v / Number(c.media)) * 10) / 10 : null;
}

async function linkRapida(ctx: Ctx, body: Record<string, unknown>) {
  const { url, l } = await linkDoPedido(ctx, body);
  if (!l) return resposta(ctx.req, { error: "link_invalido", message: "Esse link não é de um post do Instagram, TikTok, YouTube ou LinkedIn." }, 400);
  const marca = txt(body.brandContext, 3000);
  let linha = await lerLinhaLink(ctx.svc, l.key);

  // Só quem vai gastar (busca + IA) passa pelo teto do dia. Link em cache
  // ainda pede a "sua versão", que é IA rápida e também conta.
  if (!await limiteDoDia(ctx.svc, ctx.userId, "ref-link-rapida", 30)) {
    return resposta(ctx.req, { error: "rate_limited", message: "Você leu muitos links hoje. Amanhã libera de novo." }, 429);
  }

  if (!linha?.rapida) {
    let d;
    try { d = await dadosDoLink(ctx, url, l); } catch (e) {
      console.error("[referencias] dados do link", (e as Error).message);
      return resposta(ctx.req, { error: "link_sem_dados", message: "Não consegui ler esse post. Ele pode ser privado ou ter saído do ar." }, 502);
    }
    if (d.custo != null) await registrarCusto(ctx, `link_${l.network}`, l.key, d.custo);
    const multiplo = await multiploNoPerfil(ctx.svc, l.network, d.author_handle, d.stats);
    const st = d.stats as any;
    const numeros = st ? [st.views ? `${st.views} views` : "", `${st.likes} curtidas`, `${st.comments} comentários`, st.duracao ? `${st.duracao}s` : "", st.formato ?? ""].filter(Boolean).join(", ") : "sem números";
    const out = await iaJson(
      `Você lê posts de outros perfis pra um criador de conteúdo brasileiro entender por que funcionaram.
Responda só JSON: {"gancho":"como o post prende nos primeiros segundos ou na primeira linha, uma ou duas frases","formato":"como o post é montado (tipo, estrutura, duração, texto na tela se der pra deduzir), uma ou duas frases","porque":"por que funcionou, concreto, uma ou duas frases","sua_versao":"uma ideia do criador no mesmo mecanismo, pro nicho dele, com o gancho escrito, até 220 caracteres"}
Você só tem a legenda e os números: não invente o que não dá pra saber. Nunca copie frase do post original na "sua_versao".`,
      `Rede: ${l.network}. Autor: ${d.author ?? "?"}.
Números: ${numeros}${multiplo ? `; ${multiplo}x a média do perfil` : ""}.
Legenda/título:
"""${txt(d.caption, 1500)}"""
${marca ? `\nBRANDBOOK DO CRIADOR (só pra "sua_versao"):\n${marca}` : ""}`,
    );
    if (!out?.gancho) return resposta(ctx.req, { error: "ia_falhou", message: "A IA não respondeu agora. Tente de novo." }, 502);
    const rapida = { gancho: txt(out.gancho), formato: txt(out.formato), porque: txt(out.porque) };
    await ctx.svc.from("ref_link_cache").upsert({
      url_key: l.key, network: l.network, author: d.author_handle ?? d.author, caption: d.caption, thumb: d.thumb,
      media_type: d.media_type, stats: multiplo ? { ...(d.stats ?? {}), multiplo } : d.stats,
      rapida, rapida_at: new Date().toISOString(), cost_usd: Number(linha?.cost_usd ?? 0) + (d.custo ?? 0), updated_at: new Date().toISOString(),
    }, { onConflict: "url_key" });
    linha = await lerLinhaLink(ctx.svc, l.key);
    const sua = txt(out.sua_versao, 300);
    const pacote = { rapida, sua_versao: sua, autor: linha.author, stats: linha.stats, lido_em: new Date().toISOString() };
    await guardarNoSalvo(ctx, body.savedRefId, pacote, linha);
    return resposta(ctx.req, { ...pacote, network: l.network, cache: false, audio: linha.audio ?? null, profunda: linha.profunda ?? null });
  }

  // Link já lido por alguém: só a "sua versão" é nova, um pedido curto.
  const out = await iaJson(
    `Você ajuda um criador de conteúdo brasileiro a fazer a versão DELE de um post que funcionou em outro perfil.
Responda só JSON: {"sua_versao":"uma ideia do criador no mesmo mecanismo, pro nicho dele, com o gancho escrito, até 220 caracteres"}. Nunca copie frase do post original.`,
    `Gancho do original: ${linha.rapida.gancho}\nFormato: ${linha.rapida.formato}\nPor que funcionou: ${linha.rapida.porque}
${marca ? `\nBRANDBOOK DO CRIADOR:\n${marca}` : "\nSem Brandbook: escreva pra um criador do mesmo assunto."}`, 400,
  );
  const pacote = { rapida: linha.rapida, sua_versao: txt(out?.sua_versao, 300), autor: linha.author, stats: linha.stats, lido_em: new Date().toISOString() };
  await guardarNoSalvo(ctx, body.savedRefId, pacote, linha);
  return resposta(ctx.req, { ...pacote, network: l.network, cache: true, audio: linha.audio ?? null, profunda: linha.profunda ?? null });
}

/* "COM O ÁUDIO" (Pro em diante). Transcrição do Radar (mesmo ator e mesma
   entrada do apify-scrape: language "auto", que acerta reel em inglês).
   Assíncrono: dispara e a tela pergunta de novo até terminar. */
async function linkAudio(ctx: Ctx, body: Record<string, unknown>) {
  if (!tierAlcanca(ctx.tier, PLANO_MINIMO.audio)) return resposta(ctx.req, { status: "bloqueado" });
  const { url, l } = await linkDoPedido(ctx, body);
  if (!l) return resposta(ctx.req, { error: "link_invalido" }, 400);
  if (l.network !== "instagram") return resposta(ctx.req, { status: "indisponivel", message: "A leitura do áudio, por enquanto, é só de Reels do Instagram." });
  let linha = await lerLinhaLink(ctx.svc, l.key);
  if (!linha?.rapida) return resposta(ctx.req, { error: "sem_rapida", message: "Faça a leitura rápida primeiro." }, 400);
  if (linha.media_type && linha.media_type !== "video") return resposta(ctx.req, { status: "indisponivel", message: "Esse post não é vídeo, então não tem áudio pra ler." });
  if (linha.audio) {
    await guardarNoSalvo(ctx, body.savedRefId, { audio: linha.audio });
    return resposta(ctx.req, { status: "ok", audio: linha.audio, cache: true });
  }
  if (!ctx.apify) return resposta(ctx.req, { error: "sem_apify" }, 500);

  // Já tem uma transcrição rodando pra esse link (de quem quer que seja).
  if (linha.audio_run_id) {
    const r = await fetch(`https://api.apify.com/v2/actor-runs/${linha.audio_run_id}?token=${ctx.apify}`);
    const run = (await r.json().catch(() => ({})))?.data;
    const st = String(run?.status ?? "");
    if (st === "RUNNING" || st === "READY") return resposta(ctx.req, { status: "rodando" });
    // Claim: só um poll processa o resultado.
    const { data: claim } = await ctx.svc.from("ref_link_cache").update({ audio_run_id: null })
      .eq("url_key", l.key).eq("audio_run_id", linha.audio_run_id).select("url_key");
    if (!claim?.length) return resposta(ctx.req, { status: "rodando" });
    const falhar = async (message: string) => {
      await devolver(ctx.svc, linha.audio_conta, "audio");
      await ctx.svc.from("ref_link_cache").update({ audio_since: null, audio_conta: null }).eq("url_key", l.key);
      return resposta(ctx.req, { status: "erro", message });
    };
    if (st !== "SUCCEEDED") return falhar("A transcrição falhou. Não contou no seu mês; tente de novo.");
    const ds = await fetch(`https://api.apify.com/v2/datasets/${run.defaultDatasetId}/items?token=${ctx.apify}&clean=true&limit=1`);
    const itens = await ds.json().catch(() => []) as any[];
    const x = Array.isArray(itens) ? itens[0] : null;
    const transcricao = String(x?.transcript || x?.transcriptText || x?.transcription || x?.captions || x?.text || "").replace(/\s+/g, " ").trim();
    const custo = typeof run?.usageTotalUsd === "number" ? run.usageTotalUsd : null;
    await ctx.svc.from("ref_custos").insert({ user_id: ctx.userId, conta_id: linha.audio_conta, tipo: "audio", alvo: l.key, cost_usd: custo });
    if (transcricao.length < 15) return falhar("Esse vídeo não tem fala pra ler (só música ou texto na tela). Não contou no seu mês.");
    const out = await iaJson(
      `Você lê a transcrição de um vídeo curto pra um criador de conteúdo brasileiro entender como a fala foi montada.
Responda só JSON: {"gancho_falado":"a primeira frase dita, literal, até 140 caracteres","segundos_gancho":número estimado de segundos até o gancho terminar ou null,"partes":["nome curto de cada parte da fala, em ordem (ex.: dor, prova, convite)"],"cta":"o pedido final, literal ou resumido","leitura":"como a fala foi montada e por que segura, duas frases"}`,
      `Legenda: ${txt(linha.caption, 600)}\nDuração: ${linha.stats?.duracao ?? "?"}s\nTranscrição:\n"""${transcricao.slice(0, 5000)}"""`, 700,
    );
    if (!out?.gancho_falado) return falhar("A IA não leu a fala agora. Não contou no seu mês; tente de novo.");
    const audio = {
      gancho_falado: txt(out.gancho_falado, 200), segundos_gancho: Number(out.segundos_gancho) || null,
      partes: Array.isArray(out.partes) ? (out.partes as unknown[]).map((p) => txt(p, 40)).slice(0, 6) : [],
      cta: txt(out.cta, 200), leitura: txt(out.leitura, 400),
    };
    await ctx.svc.from("ref_link_cache").update({
      audio, audio_at: new Date().toISOString(), audio_since: null, audio_conta: null,
      cost_usd: Number(linha.cost_usd ?? 0) + (custo ?? 0), updated_at: new Date().toISOString(),
    }).eq("url_key", l.key);
    await guardarNoSalvo(ctx, body.savedRefId, { audio });
    return resposta(ctx.req, { status: "ok", audio, cache: false });
  }

  // Começa uma transcrição nova: debita 1 do mês.
  if (!await debitar(ctx, "audio")) return resposta(ctx.req, { status: "sem_saldo", limite: LIMITES_MES.audio });
  const reel = url.split("?")[0].replace(/\/+$/, "") + "/";
  const r = await fetch(`https://api.apify.com/v2/acts/linen_snack~instagram-reel-transcript-ai-extractor/runs?token=${ctx.apify}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reelUrls: [reel], language: "auto", enableSummary: false }),
  });
  if (!r.ok) { await devolver(ctx.svc, ctx.conta, "audio"); return resposta(ctx.req, { status: "erro", message: "Não consegui começar a transcrição. Não contou no seu mês." }); }
  const runId = (await r.json())?.data?.id;
  const { data: claim } = await ctx.svc.from("ref_link_cache").update({ audio_run_id: runId, audio_since: new Date().toISOString(), audio_conta: ctx.conta })
    .eq("url_key", l.key).is("audio_run_id", null).select("url_key");
  if (!claim?.length) {
    // Outra pessoa começou no mesmo segundo: a dela serve pras duas.
    await devolver(ctx.svc, ctx.conta, "audio");
    await fetch(`https://api.apify.com/v2/actor-runs/${runId}/abort?token=${ctx.apify}`, { method: "POST" }).catch(() => {});
  }
  linha = await lerLinhaLink(ctx.svc, l.key);
  return resposta(ctx.req, { status: "rodando" });
}

/* "PROFUNDA" (Studio, 5 por mês). Reaproveita a video-analyze (TwelveLabs),
   chamada com a sessão da própria pessoa. Link que alguém já analisou a fundo
   não gasta da conta de ninguém. */
async function linkProfunda(ctx: Ctx, body: Record<string, unknown>) {
  if (!tierAlcanca(ctx.tier, PLANO_MINIMO.profunda)) return resposta(ctx.req, { status: "bloqueado" });
  const { url, l } = await linkDoPedido(ctx, body);
  if (!l) return resposta(ctx.req, { error: "link_invalido" }, 400);
  if (l.network !== "instagram") return resposta(ctx.req, { status: "indisponivel", message: "A análise profunda, por enquanto, é só de Reels do Instagram." });
  const linha = await lerLinhaLink(ctx.svc, l.key);
  if (!linha?.rapida) return resposta(ctx.req, { error: "sem_rapida", message: "Faça a leitura rápida primeiro." }, 400);
  if (linha.media_type && linha.media_type !== "video") return resposta(ctx.req, { status: "indisponivel", message: "Esse post não é vídeo." });
  const usados = async () => ({ usados: await usadosNoMes(ctx, "profunda"), limite: LIMITES_MES.profunda });
  if (linha.profunda) {
    await guardarNoSalvo(ctx, body.savedRefId, { profunda: true });
    return resposta(ctx.req, { status: "ok", profunda: linha.profunda, cache: true, ...await usados() });
  }

  if (linha.profunda_va_id) {
    const { data: va } = await ctx.svc.from("video_analyses").select("status, result, error").eq("id", linha.profunda_va_id).maybeSingle();
    const v = va as any;
    if (v?.status === "done" && v.result) {
      await ctx.svc.from("ref_link_cache").update({
        profunda: v.result, profunda_at: new Date().toISOString(), profunda_since: null, profunda_conta: null, updated_at: new Date().toISOString(),
      }).eq("url_key", l.key);
      await registrarCusto(ctx, "profunda", l.key, null); // TwelveLabs: conta Free, sem preço por chamada
      await guardarNoSalvo(ctx, body.savedRefId, { profunda: true });
      return resposta(ctx.req, { status: "ok", profunda: v.result, cache: false, ...await usados() });
    }
    const presa = linha.profunda_since && Date.now() - new Date(linha.profunda_since).getTime() > 10 * 60_000;
    if (!v || v.status === "error" || presa) {
      const { data: claim } = await ctx.svc.from("ref_link_cache").update({ profunda_va_id: null, profunda_since: null, profunda_conta: null })
        .eq("url_key", l.key).eq("profunda_va_id", linha.profunda_va_id).select("url_key");
      if (claim?.length) await devolver(ctx.svc, linha.profunda_conta, "profunda");
      return resposta(ctx.req, { status: "erro", message: (v?.error ? "A leitura do vídeo falhou. " : "A leitura demorou demais. ") + "Não contou no seu mês; tente de novo.", ...await usados() });
    }
    return resposta(ctx.req, { status: "rodando", ...await usados() });
  }

  if (!await debitar(ctx, "profunda")) return resposta(ctx.req, { status: "sem_saldo", ...await usados() });
  // Marca antes de chamar, pra duas pessoas não dispararem a mesma leitura.
  const { data: claim } = await ctx.svc.from("ref_link_cache").update({ profunda_since: new Date().toISOString(), profunda_conta: ctx.conta })
    .eq("url_key", l.key).is("profunda_va_id", null).or(`profunda_since.is.null,profunda_since.lt.${new Date(Date.now() - 2 * 60_000).toISOString()}`).select("url_key");
  if (!claim?.length) { await devolver(ctx.svc, ctx.conta, "profunda"); return resposta(ctx.req, { status: "rodando", ...await usados() }); }
  try {
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/video-analyze`, {
      method: "POST",
      // O segredo interno diz à video-analyze que o plano e o limite já foram
      // conferidos e debitados aqui (furo fechado em 30/11/2026).
      headers: { Authorization: ctx.authHeader, apikey: Deno.env.get("SUPABASE_ANON_KEY")!, "Content-Type": "application/json", "x-internal-secret": Deno.env.get("INTERNAL_PUSH_SECRET") ?? "" },
      body: JSON.stringify({ post_url: url.split("?")[0], thumbnail: linha.thumb ?? null, origem: "radar" }),
      signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j?.id) throw new Error(String(j?.message ?? j?.error ?? r.status));
    await ctx.svc.from("ref_link_cache").update({ profunda_va_id: j.id }).eq("url_key", l.key);
    return resposta(ctx.req, { status: "rodando", ...await usados() });
  } catch (e) {
    console.error("[referencias] profunda", (e as Error).message);
    await devolver(ctx.svc, ctx.conta, "profunda");
    await ctx.svc.from("ref_link_cache").update({ profunda_since: null, profunda_conta: null }).eq("url_key", l.key);
    return resposta(ctx.req, { status: "erro", message: "Não consegui começar a análise profunda. Não contou no seu mês.", ...await usados() });
  }
}

/* ROTEIRO ADAPTADO PRA MARCA DO CRIADOR (Walter, 29/12/2026). A engenharia
   reversa completa só existia no Radar da social mídia (video-analyze, por
   cliente). O criador ficava só com a "sua versão" de 220 caracteres. Aqui sai
   o roteiro inteiro, no mesmo formato de blocos do Radar (função, fala, na
   tela), escrito com o Brandbook de quem pediu.
   Custo: um pedido de IA (modelo cheio, gravado em ia_chamadas pelo iaFetch).
   Usa o que o link já tem em cache (leitura rápida, fala transcrita, linha do
   tempo da profunda): não busca nada de novo. Plano: PLANO_MINIMO.roteiro.
   Teto: ROTEIROS_POR_DIA por pessoa. O roteiro é da pessoa, mora no salvo. */
async function linkRoteiro(ctx: Ctx, body: Record<string, unknown>) {
  if (!tierAlcanca(ctx.tier, PLANO_MINIMO.roteiro)) return resposta(ctx.req, { status: "bloqueado" });
  const { l } = await linkDoPedido(ctx, body);
  if (!l) return resposta(ctx.req, { error: "link_invalido", message: "Esse link não é de um post do Instagram, TikTok, YouTube ou LinkedIn." }, 400);
  const linha = await lerLinhaLink(ctx.svc, l.key);
  if (!linha?.rapida) return resposta(ctx.req, { error: "sem_rapida", message: "Faça a leitura rápida primeiro." }, 400);
  if (!await limiteDoDia(ctx.svc, ctx.userId, "ref-link-roteiro", ROTEIROS_POR_DIA)) {
    return resposta(ctx.req, { error: "rate_limited", message: "Você já pediu muitos roteiros hoje. Amanhã libera de novo." }, 429);
  }
  const marca = txt(body.brandContext, 3000);
  const ehTexto = l.network === "linkedin" || (linha.media_type && linha.media_type !== "video");
  const estrutura = Array.isArray(linha.profunda?.estrutura)
    ? (linha.profunda.estrutura as any[]).slice(0, 8).map((b) => `${b.inicio ?? "?"}s a ${b.fim ?? "?"}s, ${txt(b.funcao, 30)}: ${txt(b.o_que_acontece, 160)}`).join("\n")
    : "";
  const fala = linha.audio ? `Gancho falado: "${txt(linha.audio.gancho_falado, 200)}". Partes da fala: ${(linha.audio.partes ?? []).join(", ")}. CTA: ${txt(linha.audio.cta, 200)}.` : "";
  let out: Record<string, unknown> | null = null;
  try {
    const r = await iaFetch(IA_URL, {
      method: "POST",
      body: JSON.stringify({
        model: MODELO_CHEIO,
        response_format: { type: "json_object" },
        temperature: 0.7,
        max_tokens: 2200,
        messages: [{
          role: "system",
          content: `Você escreve o roteiro de um criador de conteúdo brasileiro a partir de um post de outro perfil que funcionou. Mantenha a ARQUITETURA do original (como prende, a ordem das partes, onde entra o pedido) e troque todo o assunto pelo nicho, pelo tom e pelas palavras do criador. Nunca copie frase do original.
Responda só JSON: {"titulo":"até 70 caracteres","blocos":[{"funcao":"prender|contexto|desenvolver|provar|virada|convidar","fala":"${ehTexto ? "o texto desse trecho, pronto pra publicar" : "o que a pessoa fala, pronto pra ler em voz alta"}","na_tela":"${ehTexto ? "o que vai na imagem ou no slide, se tiver; senão vazio" : "o letreiro ou a cena que aparece"}"}],"legenda":"legenda pronta, 2 a 4 frases curtas, com 1 pedido no fim"}
De 4 a 7 blocos. O primeiro bloco é o gancho e precisa caber em 3 segundos${ehTexto ? " de leitura" : ""}. Frases curtas, de fala.\n\n${VOZ_CRIA}`,
        }, {
          role: "user",
          content: `Rede: ${l.network}. Formato: ${linha.stats?.formato ?? linha.media_type ?? "?"}. Duração do original: ${linha.stats?.duracao ?? "?"}s.
Gancho do original: ${linha.rapida.gancho}
Como é montado: ${linha.rapida.formato}
Por que funcionou: ${linha.rapida.porque}
${fala}${estrutura ? `\nLinha do tempo do original:\n${estrutura}` : ""}
Legenda do original (só pra entender o mecanismo):
"""${txt(linha.caption, 900)}"""
${marca ? `\nBRANDBOOK DO CRIADOR:\n${marca}` : "\nSem Brandbook: escreva pra um criador do mesmo assunto, em tom de conversa."}`,
        }],
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (r.ok) {
      const j = await r.json();
      const m = String(j?.choices?.[0]?.message?.content ?? "").match(/\{[\s\S]*\}/);
      out = m ? humanizarDeep(JSON.parse(m[0])) as Record<string, unknown> : null;
    } else console.error("[referencias] roteiro ia", r.status);
  } catch (e) { console.error("[referencias] roteiro", (e as Error).message); }
  const blocos = Array.isArray(out?.blocos)
    ? (out!.blocos as any[]).map((b) => ({ funcao: txt(b?.funcao, 30), fala: txt(b?.fala, 600), na_tela: txt(b?.na_tela, 200) })).filter((b) => b.fala).slice(0, 8)
    : [];
  if (!blocos.length) return resposta(ctx.req, { error: "ia_falhou", message: "A IA não escreveu o roteiro agora. Tente de novo." }, 502);
  const roteiro = { titulo: txt(out?.titulo, 90), blocos, legenda: String(out?.legenda ?? "").trim().slice(0, 900), feito_em: new Date().toISOString() };
  await guardarNoSalvo(ctx, body.savedRefId, { roteiro });
  await registrarCusto(ctx, "roteiro", l.key, null); // o valor em dólar fica em ia_chamadas
  return resposta(ctx.req, { status: "ok", roteiro });
}

// ═══════════════════════════════════════════════════════════════════════════
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: getCorsHeaders(req) });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return resposta(req, { error: "unauthorized" }, 401);
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return resposta(req, { error: "unauthorized" }, 401);
    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const acao = String(body.acao ?? "");

    /* CONTA ATIVA (mesma regra do ai-context-builder, 18/10/2026): a social
       mídia que abre o Cria da cliente trabalha pra conta da cliente; plano,
       limite e brandbook são dela. */
    let conta = user.id;
    const pedida = typeof body.accountId === "string" ? body.accountId : null;
    if (pedida && pedida !== user.id) {
      const { data: pode, error } = await svc.rpc("conta_acessivel", { _actor: user.id, _owner: pedida });
      if (error || pode !== true) return resposta(req, { error: "forbidden_account" }, 403);
      conta = pedida;
    }
    const [{ data: sessao }, { data: perfilConta }] = await Promise.all([
      svc.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      svc.from("profiles").select("role, plan, subscription_status, trial_ends_at").eq("id", conta).maybeSingle(),
    ]);
    const tier = tierDaConta(perfilConta as any, (sessao as any)?.role === "admin");
    definirContextoIA({ funcao: `referencias:${acao}`, userId: user.id, contaId: conta });

    const ctx: Ctx = { req, svc, userId: user.id, conta, tier, authHeader, apify: Deno.env.get("APIFY_TOKEN") ?? null };
    switch (acao) {
      case "perfil_buscar": return await perfilBuscar(ctx, body);
      case "bombou": return await bombou(ctx, body);
      case "ideias": return await ideias(ctx, body);
      case "link_rapida": return await linkRapida(ctx, body);
      case "link_audio": return await linkAudio(ctx, body);
      case "link_profunda": return await linkProfunda(ctx, body);
      case "link_roteiro": return await linkRoteiro(ctx, body);
      default: return resposta(req, { error: "acao_invalida" }, 400);
    }
  } catch (e) {
    console.error("[referencias]", e);
    return resposta(req, { error: "internal", message: "Algo deu errado aqui. Tente de novo." }, 500);
  }
});
