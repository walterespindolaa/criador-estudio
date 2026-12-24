/* ═══════════════════════════════════════════════════════════════════════════
   CAPAS EM ALTA: CURADORIA DE FRASES (Walter, 16/12/2026).
   Primeira versão lia os perfis de referência e as referências salvas dos
   usuários e mostrava a frase quase igual. A Gabriela viu as frases dela ali.
   Pedido: "veja se essa vai ser as melhores alternativas ... imagine que é uma
   curadoria". Agora são três robôs (x-internal-secret = INTERNAL_PUSH_SECRET):

   { acao: "coletar" }  segunda 00h. Pede pra Apify os posts em destaque das
                        hashtags dos nichos (HASHTAGS abaixo) e os posts recentes
                        dos criadores de perfis_curadoria. Só começa as coletas.
   { acao: "ler" }      segunda 01h a 04h, de 10 em 10 min. Pega o resultado da coleta, fica com
                        os mais curtidos de cada hashtag e manda a capa pra IA ler
                        a frase. Grava em escritas_alta com origem 'hashtag'.
   { acao: "curar" }    segunda 05h. A IA agrupa as frases por estrutura. Só vira
                        sugestão o que aparece em MIN_CONTAS contas diferentes,
                        reescrito como fórmula, com exemplo original e longe das
                        frases de origem (parecido()). Grava em frases_em_alta.
   { acao: "adaptar" }  pessoa logada. Adapta uma fórmula ao assunto do post.

   Os ids de layout são os mesmos de src/lib/texto-na-foto.ts.
   ═══════════════════════════════════════════════════════════════════════════ */
import { createClient } from "npm:@supabase/supabase-js@2";
import { getCorsHeaders } from "../_shared/cors.ts";
import { iaFetch, IA_URL, definirContextoIA } from "../_shared/ia.ts";
import { humanizar } from "../_shared/voz-cria.ts";

const LAYOUTS = `legenda: texto pequeno branco, fonte simples de app, sem caixa, geralmente no topo ou no meio
destaque: como legenda, mas uma ou duas palavras em outra cor ou com marca-texto
caixa: cada linha dentro de uma caixa branca (estilo POV)
manchete: letras grandes, grossas, em caixa alta, quase sempre embaixo ou no topo
editorial: frase elegante com serifa ou letra de mão misturada, parte de baixo, cara de revista
contorno: frase grande no meio com contorno preto, estilo meme
marca: cada linha com fundo colorido tipo marca-texto
post: print de post de texto (foto de perfil, nome, @ e o texto), estilo tweet
faixa: faixa ou tarja colorida atravessando a imagem com a frase
lista: itens numerados ou em linhas separadas, cada um numa caixa
outro: tem texto mas não cabe em nenhum acima
sem_texto: não tem frase escrita (só foto, produto ou logo)`;

// 30 por chamada: a função tem limite de 150s e 60 capas estouraram (lia ~44). 16/12/2026.
const POR_RODADA = 30;
const MIN_CONTAS = 3;      // estrutura vira sugestão quando 3 contas diferentes usaram
const POR_HASHTAG = 12;    // posts em destaque pedidos por hashtag (~US$ 0,0023 cada)
const FICA_POR_HASHTAG = 8; // destes, lê só os mais curtidos
/* Criadores da lista (perfis_curadoria, Walter 24/12/2026): de cada um, os posts
   que mais passaram da mediana de curtidas do próprio perfil. */
const POR_PERFIL = 12;
const FICA_POR_PERFIL = 4;
const MULTIPLO_MIN = 1.2;

/* Hashtags por nicho: os nichos que mais aparecem nos perfis ativos do Cria
   (consulta de 16/12/2026) e o de quem cria conteúdo. Hashtag grande e em
   português, pra pegar o que está rodando no Brasil. */
const HASHTAGS: Record<string, string[]> = {
  "criador de conteúdo": ["criadordeconteudo", "dicasdeinstagram", "socialmedia"],
  "empreendedorismo": ["empreendedorismo", "empreendedorismofeminino", "marketingdigital"],
  "lifestyle": ["rotina", "autocuidado"],
  "beleza": ["maquiagem", "skincare"],
  "moda": ["lookdodia", "modafeminina"],
  "saúde mental": ["saudemental", "ansiedade"],
  "maternidade": ["maternidade", "maternidadereal"],
  "fitness": ["treino", "vidasaudavel"],
  "tecnologia": ["tecnologia", "inteligenciaartificial"],
  "gastronomia": ["receitas", "receitafacil"],
  "música": ["musica", "cantora"],
  "viagem": ["viagem", "dicasdeviagem"],
  "humor": ["humorbrasil"],
};
const NICHO_DA_HASHTAG: Record<string, string> = Object.fromEntries(
  Object.entries(HASHTAGS).flatMap(([n, hs]) => hs.map((h) => [h, n])));

function json(req: Request, corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });
}

function extrairJson(texto: string): Record<string, unknown> | null {
  const m = texto.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

async function paraDataUrl(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    if (b.length > 4_000_000) return null;
    let s = "";
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return `data:${r.headers.get("content-type") ?? "image/jpeg"};base64,${btoa(s)}`;
  } catch { return null; }
}

type Candidata = {
  capa_url: string; origem: string; perfil: string | null; formato: string | null; multiplo: number | null;
  curtidas?: number | null; nicho?: string | null; hashtag?: string | null;
};
// A imagem da Apify vem de link assinado do Instagram: usa na hora e não guarda.
type ParaLer = { c: Candidata; img: string };

async function lerCapa({ c, img: url }: ParaLer, repetida = false): Promise<Record<string, unknown>> {
  const img = await paraDataUrl(url);
  if (!img) return { ...c, erro: "capa não abriu" };
  const r = await iaFetch(IA_URL, {
    method: "POST",
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-lite",
      messages: [{
        role: "user",
        content: [
          { type: "text", text: `Esta é a capa de um post de Instagram que foi bem. Leia SÓ o texto que foi escrito por cima da imagem (ignore marca d'água, logo, nome de perfil e texto que já faz parte da foto, como placa ou embalagem).
Responda só um JSON:
{"tem_texto": true|false, "frase": "o texto exatamente como está, juntando as linhas", "modelo": "a ESTRUTURA da frase: mantenha só as palavras que fazem o gancho funcionar e troque todo o resto (assunto, nomes, números, produtos, lugares, opinião) por [colchetes] que digam o que vai ali", "layout": "um id da lista", "posicao": "topo|meio|baixo"}
Layouts:
${LAYOUTS}
Se não tiver frase, tem_texto false, frase e modelo vazios e layout sem_texto.` },
          { type: "image_url", image_url: { url: img } },
        ],
      }],
      temperature: 0.1,
    }),
  });
  if (r.status === 429 && !repetida) {
    await r.body?.cancel();
    await new Promise((ok) => setTimeout(ok, 6000));
    return lerCapa({ c, img: url }, true);
  }
  if (!r.ok) return { ...c, erro: `ia ${r.status}` };
  const j = await r.json().catch(() => null) as { choices?: { message?: { content?: string } }[] } | null;
  const o = extrairJson(j?.choices?.[0]?.message?.content ?? "");
  if (!o) return { ...c, erro: "ia sem json" };
  const validos = ["legenda", "destaque", "caixa", "manchete", "editorial", "contorno", "marca", "post", "faixa", "lista", "outro", "sem_texto"];
  const layout = validos.includes(String(o.layout)) ? String(o.layout) : "outro";
  const tem = o.tem_texto === true && layout !== "sem_texto";
  const corta = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 400) : null) || null;
  return {
    ...c,
    tem_texto: tem,
    frase: tem ? corta(o.frase) : null,
    modelo: tem ? corta(o.modelo) : null,
    layout: tem ? layout : "sem_texto",
    posicao: ["topo", "meio", "baixo"].includes(String(o.posicao)) ? String(o.posicao) : null,
    erro: null,
  };
}

// Cliente sem tipos gerados (tabelas novas): um any só, declarado aqui.
/* eslint-disable @typescript-eslint/no-explicit-any */
// deno-lint-ignore no-explicit-any
type Svc = any;
/* eslint-enable @typescript-eslint/no-explicit-any */

function chamarApify(caminho: string, init?: RequestInit) {
  const token = Deno.env.get("APIFY_TOKEN");
  if (!token) throw new Error("APIFY_TOKEN não configurado");
  const sep = caminho.includes("?") ? "&" : "?";
  return fetch(`https://api.apify.com/v2/${caminho}${sep}token=${token}`, { ...init, signal: AbortSignal.timeout(30000) });
}

async function coletar(svc: Svc) {
  const hashtags = Object.values(HASHTAGS).flat();
  // Teto de custo por coleta: 26 hashtags x 12 posts dá uns US$ 0,72.
  const r = await chamarApify("acts/apify~instagram-hashtag-scraper/runs?maxTotalChargeUsd=1.5", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hashtags, resultsType: "posts", resultsLimit: POR_HASHTAG }),
  });
  if (!r.ok) throw new Error(`apify ${r.status}`);
  const run = (await r.json()).data as { id: string; defaultDatasetId: string };
  await svc.from("capas_coletas").insert({ run_id: run.id, dataset_id: run.defaultDatasetId, tipo: "hashtag" });

  const { data: perfis } = await svc.from("perfis_curadoria").select("handle").eq("ativo", true);
  const handles = ((perfis ?? []) as { handle: string }[]).map((p) => p.handle);
  let criadores: string | null = null;
  if (handles.length) {
    // ~30 perfis x 12 posts x US$ 0,0015 = uns US$ 0,55 por semana.
    const rp = await chamarApify("acts/apify~instagram-post-scraper/runs?maxTotalChargeUsd=1", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: handles, resultsLimit: POR_PERFIL, onlyPostsNewerThan: "45 days", dataDetailLevel: "basicData", skipPinnedPosts: true }),
    });
    if (rp.ok) {
      const runP = (await rp.json()).data as { id: string; defaultDatasetId: string };
      await svc.from("capas_coletas").insert({ run_id: runP.id, dataset_id: runP.defaultDatasetId, tipo: "perfis" });
      criadores = runP.id;
    } else console.error("[capas-em-alta] apify perfis", rp.status);
  }
  return { coleta: run.id, hashtags: hashtags.length, criadores, perfis: handles.length };
}

type ItemApify = {
  shortCode?: string; displayUrl?: string; ownerUsername?: string; likesCount?: number;
  timestamp?: string; type?: string; inputUrl?: string; paidPartnership?: boolean;
};

async function ler(svc: Svc) {
  definirContextoIA({ funcao: "capas-em-alta" });
  const { data: coleta } = await svc.from("capas_coletas").select("*").in("status", ["rodando", "pronta"])
    .order("criado_em", { ascending: true }).limit(1).maybeSingle();
  if (!coleta) return { lidas: 0, motivo: "sem coleta aberta" };

  if (coleta.status === "rodando") {
    const r = await chamarApify(`actor-runs/${coleta.run_id}`);
    const st = r.ok ? (await r.json()).data?.status : null;
    if (st === "RUNNING" || st === "READY") return { lidas: 0, motivo: "coleta ainda rodando" };
    if (st !== "SUCCEEDED") { await svc.from("capas_coletas").update({ status: "falhou" }).eq("id", coleta.id); return { lidas: 0, motivo: `coleta ${st}` }; }
  }

  const ds = await chamarApify(`datasets/${coleta.dataset_id}/items?clean=true&limit=2000&fields=shortCode,displayUrl,ownerUsername,likesCount,timestamp,type,inputUrl,paidPartnership`);
  // Perfil inexistente ou fechado vem como item de erro, sem shortCode: cai no filtro.
  const itens = (ds.ok ? await ds.json() : []) as ItemApify[];
  if (coleta.status === "rodando") await svc.from("capas_coletas").update({ status: "pronta", itens: itens.length }).eq("id", coleta.id);

  // Referência cadastrada por usuário nunca vira fonte (caso da Gabriela, 16/12/2026).
  const { data: refs } = await svc.from("ref_profile_cache").select("handle");
  const bloqueados = new Set(((refs ?? []) as { handle: string }[]).map((r) => (r.handle ?? "").toLowerCase()));
  const vistas = new Set<string>();
  const { data: ja } = await svc.from("escritas_alta").select("capa_url").in("origem", ["hashtag", "criador"]).is("erro", null).limit(20000);
  (ja ?? []).forEach((r: { capa_url: string }) => vistas.add(r.capa_url));
  const fila: ParaLer[] = [];
  const enfileirar = (it: ItemApify, c: Omit<Candidata, "capa_url" | "perfil" | "formato">) => {
    const chave = `ig:${it.shortCode}`;
    if (vistas.has(chave)) return;
    vistas.add(chave);
    fila.push({ img: it.displayUrl!, c: { capa_url: chave, perfil: it.ownerUsername ?? null, formato: it.type ?? null, ...c } });
  };
  const limite = Date.now() - 45 * 864e5;
  const valido = (it: ItemApify) => !!it.shortCode && !!it.displayUrl && !it.paidPartnership
    && !bloqueados.has((it.ownerUsername ?? "").toLowerCase()) && !(it.timestamp && Date.parse(it.timestamp) < limite);

  if (coleta.tipo === "perfis") {
    // Só posts do próprio criador (parceria vem no nome de outra conta) e com
    // curtida visível (escondida chega como -1). Fica com o que mais passou da
    // mediana do perfil: é o que bombou pra ele, não o que é grande por natureza.
    const { data: lista } = await svc.from("perfis_curadoria").select("handle, nicho");
    const nichoDe = new Map(((lista ?? []) as { handle: string; nicho: string | null }[]).map((p) => [p.handle.toLowerCase(), p.nicho]));
    const porDono = new Map<string, ItemApify[]>();
    for (const it of itens) {
      const dono = (it.ownerUsername ?? "").toLowerCase();
      if (!nichoDe.has(dono) || !valido(it) || (it.likesCount ?? -1) < 0) continue;
      porDono.set(dono, [...(porDono.get(dono) ?? []), it]);
    }
    for (const [dono, posts] of porDono) {
      if (posts.length < 4) continue;
      const ord = posts.map((p) => p.likesCount!).sort((a, b) => a - b);
      const mediana = Math.max(1, ord[Math.floor(ord.length / 2)]);
      posts.map((p) => ({ p, m: p.likesCount! / mediana })).filter((x) => x.m >= MULTIPLO_MIN)
        .sort((a, b) => b.m - a.m).slice(0, FICA_POR_PERFIL)
        .forEach(({ p, m }) => enfileirar(p, { origem: "criador", multiplo: Math.round(m * 10) / 10, curtidas: p.likesCount, nicho: nichoDe.get(dono) ?? null, hashtag: null }));
    }
  }

  // Por hashtag: últimos 45 dias, sem publi paga, os mais curtidos primeiro.
  const porTag = new Map<string, ItemApify[]>();
  if (coleta.tipo !== "perfis") for (const it of itens) {
    const tag = (it.inputUrl ?? "").match(/tags\/([^/?#]+)/)?.[1]?.toLowerCase() ?? "";
    if (!tag || !valido(it)) continue;
    porTag.set(tag, [...(porTag.get(tag) ?? []), it]);
  }
  for (const [tag, lista] of porTag) {
    lista.sort((a, b) => (b.likesCount ?? 0) - (a.likesCount ?? 0)).slice(0, FICA_POR_HASHTAG)
      .forEach((it) => enfileirar(it, { origem: "hashtag", multiplo: null, curtidas: it.likesCount ?? null, nicho: NICHO_DA_HASHTAG[tag] ?? null, hashtag: tag }));
  }

  const agora = fila.slice(0, POR_RODADA);
  let ok = 0, erros = 0;
  // De 2 em 2 com pausa: de 4 em 4 o Gemini devolveu 429 em um terço das capas (16/12/2026).
  for (let i = 0; i < agora.length; i += 2) {
    if (i > 0) await new Promise((ok) => setTimeout(ok, 1200));
    const lote = await Promise.all(agora.slice(i, i + 2).map((p) => lerCapa(p).catch((e) => ({ ...p.c, erro: String((e as Error).message).slice(0, 200) }))));
    const { error } = await svc.from("escritas_alta").upsert(lote, { onConflict: "capa_url" });
    if (error) console.error("[capas-em-alta] gravar", error.message);
    lote.forEach((l) => (l.erro ? erros++ : ok++));
  }
  const faltam = fila.length - agora.length;
  if (faltam <= 0) await svc.from("capas_coletas").update({ status: "lida" }).eq("id", coleta.id);
  return { lidas: ok, erros, faltam: Math.max(0, faltam) };
}

/* ── Curadoria ─────────────────────────────────────────────────────────────── */

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const palavras = (t: string) => semAcento(t).replace(/\[[^\]]*\]/g, " ").split(/[^a-z0-9]+/).filter((w) => w.length > 1);
/** Palavras fixas da fórmula (fora dos colchetes), que identificam a estrutura. */
export const chaveDa = (formula: string) => palavras(formula).join(" ");

/** Parecença por palavras (Jaccard). Acima de 0,5 com alguma frase de origem,
    a sugestão está perto demais de alguém e fica de fora. */
export function parecido(a: string, b: string): number {
  const A = new Set(palavras(a)), B = new Set(palavras(b));
  if (!A.size || !B.size) return 0;
  let inter = 0; A.forEach((w) => { if (B.has(w)) inter++; });
  return inter / (A.size + B.size - inter);
}

type Linha = { id: string; modelo: string; frase: string | null; perfil: string | null; nicho: string | null; curtidas: number | null; gancho: string | null };

/* Curadoria em dois passos (Walter, 24/12/2026). Pedir pra IA "agrupar" 310 frases
   de uma vez devolvia 4 grupos. Agora:
   1. CLASSIFICAR: cada capa ganha UMA etiqueta de gancho desta lista fixa, em
      lotes, e a etiqueta fica salva (escritas_alta.gancho): cada capa só é
      classificada uma vez.
   2. CONTAR no código quantas contas usam cada etiqueta. Só a etiqueta com
      MIN_CONTAS contas ou mais vai pra IA escrever fórmula e exemplo. */
const GANCHOS = [
  "pergunta por que", "pergunta da pra", "qual o mais", "x versus y", "fato ou mito",
  "pov", "eu no momento", "lista com numero", "passo a passo", "como fazer",
  "erro comum", "ninguem fala", "o que ninguem conta", "antes e depois", "confissao eu ja",
  "recado ou carta", "frase de reflexao", "so quem entende", "o ano me ensinou",
  "opiniao polemica", "segredo ou truque", "descartar",
];
const POR_LOTE = 70;
const MAX_CLASSIFICAR = 280;

async function classificar(lote: Linha[]): Promise<Map<string, string>> {
  const lista = lote.map((l, i) => `${i}. ${l.modelo}`).join("\n");
  const r = await iaFetch(IA_URL, {
    method: "POST",
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: `Cada item abaixo é a estrutura de uma frase de capa de Instagram. Dê a cada um o MECANISMO do gancho, usando exatamente um destes rótulos:
${GANCHOS.join(" | ")}
Use "descartar" pra manchete de notícia, receita, anúncio de produto, cupom, nome de lugar solto ou texto que não é gancho.
Responda só um JSON: {"r":[[0,"rotulo"],[1,"rotulo"]]}

${lista}` }],
      temperature: 0,
    }),
  });
  const mapa = new Map<string, string>();
  if (!r.ok) return mapa;
  const j = await r.json() as { choices?: { message?: { content?: string } }[] };
  const pares = (extrairJson(j.choices?.[0]?.message?.content ?? "")?.r ?? []) as [number, string][];
  for (const par of pares) {
    if (!Array.isArray(par)) continue;
    const l = lote[Number(par[0])], g = String(par[1] ?? "").trim().toLowerCase();
    if (l && GANCHOS.includes(g)) mapa.set(l.id, g);
  }
  return mapa;
}

type Escrita = { gancho: string; formula: string; tipo: string; exemplo: string };

async function curar(svc: Svc) {
  definirContextoIA({ funcao: "capas-em-alta:curar" });
  const desde = new Date(Date.now() - 56 * 864e5).toISOString();
  const { data } = await svc.from("escritas_alta").select("id, modelo, frase, perfil, nicho, curtidas, gancho")
    .in("origem", ["hashtag", "criador"]).eq("tem_texto", true).is("erro", null).not("modelo", "is", null)
    .gte("analisado_em", desde).limit(2000);
  const linhas = ((data ?? []) as Linha[]).filter((l) => l.modelo.length <= 140);

  // 1. Classifica o que ainda não tem etiqueta (de 2 em 2 lotes, pra caber no tempo).
  const sem = linhas.filter((l) => !l.gancho).slice(0, MAX_CLASSIFICAR);
  const lotes: Linha[][] = [];
  for (let i = 0; i < sem.length; i += POR_LOTE) lotes.push(sem.slice(i, i + POR_LOTE));
  let classificadas = 0;
  for (let i = 0; i < lotes.length; i += 2) {
    const mapas = await Promise.all(lotes.slice(i, i + 2).map(classificar));
    for (const mapa of mapas) for (const [id, g] of mapa) {
      await svc.from("escritas_alta").update({ gancho: g }).eq("id", id);
      const l = linhas.find((x) => x.id === id);
      if (l) l.gancho = g;
      classificadas++;
    }
  }

  // 2. Conta contas diferentes por etiqueta.
  const porGancho = new Map<string, Linha[]>();
  for (const l of linhas) {
    if (!l.gancho || l.gancho === "descartar") continue;
    porGancho.set(l.gancho, [...(porGancho.get(l.gancho) ?? []), l]);
  }
  const contasDe = (ls: Linha[]) => new Set(ls.map((l) => (l.perfil ?? "").toLowerCase()).filter(Boolean));
  const fortes = [...porGancho.entries()].filter(([, ls]) => contasDe(ls).size >= MIN_CONTAS);
  if (!fortes.length) return { capas: linhas.length, classificadas, ganchos: porGancho.size, publicadas: 0 };

  // 3. A IA escreve a fórmula e um exemplo novo de cada gancho forte.
  const pedido = fortes.map(([g, ls]) => `## ${g}\n${ls.slice(0, 10).map((l) => `- ${l.modelo}`).join("\n")}`).join("\n\n");
  const r = await iaFetch(IA_URL, {
    method: "POST",
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: `Você faz curadoria de ganchos de capa de Instagram que estão funcionando no Brasil.
Cada bloco abaixo é um tipo de gancho, com estruturas que criadores diferentes usaram. Para cada bloco escreva:
- "formula": a estrutura genérica do gancho, curta, com o que muda entre [colchetes]. Use as palavras mais comuns desse tipo de gancho, nunca a frase de um item. Sem marca, pessoa ou produto. Tem que servir pra criador de qualquer nicho.
- "tipo": pov | lista | confissao | contraste | pergunta | mito | bastidor | outro
- "exemplo": um exemplo NOVO, escrito por você, pra um criador qualquer. Não pode repetir nenhum item.
Português do Brasil, sem travessão, sem emoji.
Responda só um JSON: {"g":[{"gancho":"rótulo do bloco","formula":"...","tipo":"...","exemplo":"..."}]}

${pedido}` }],
      temperature: 0.3,
    }),
  });
  if (!r.ok) throw new Error(`ia ${r.status}`);
  const j = await r.json() as { choices?: { message?: { content?: string } }[] };
  const escritas = (extrairJson(j.choices?.[0]?.message?.content ?? "")?.g ?? []) as Escrita[];

  const publicadas: Record<string, unknown>[] = [];
  const descartes: Record<string, number> = { parecida: 0, sem_colchete: 0 };
  for (const e of escritas) {
    const itens = porGancho.get(String(e.gancho ?? "").trim().toLowerCase());
    if (!itens) continue;
    const formula = String(e.formula ?? "").replace(/\s*\u2014\s*/g, ", ").trim().slice(0, 140);
    const exemplo = String(e.exemplo ?? "").replace(/\s*\u2014\s*/g, ", ").trim().slice(0, 200);
    if (!formula.includes("[")) { descartes.sem_colchete++; continue; }
    // Nem a fórmula nem o exemplo podem ficar perto da frase de alguém.
    const origem = itens.flatMap((l) => [l.frase ?? "", l.modelo]);
    if (origem.some((o) => parecido(o, exemplo) > 0.5 || (palavras(formula).length >= 4 && parecido(o, formula) > 0.6))) { descartes.parecida++; continue; }
    const chave = chaveDa(formula);
    if (!chave) continue;
    publicadas.push({
      chave, formula, exemplo: exemplo || null,
      tipo: ["pov", "lista", "confissao", "contraste", "pergunta", "mito", "bastidor"].includes(e.tipo) ? e.tipo : "outro",
      nichos: Array.from(new Set(itens.map((l) => l.nicho).filter(Boolean))),
      contas: contasDe(itens).size,
      curtidas: itens.reduce((s, l) => s + (l.curtidas ?? 0), 0),
      atualizado_em: new Date().toISOString(),
    });
  }
  if (publicadas.length) {
    // Não mexe no status: uma frase que o admin ocultou continua oculta.
    const { error } = await svc.from("frases_em_alta").upsert(publicadas, { onConflict: "chave", ignoreDuplicates: false });
    if (error) throw new Error(error.message);
  }
  return { capas: linhas.length, classificadas, ganchos: porGancho.size, fortes: fortes.length, publicadas: publicadas.length, descartes };
}

async function adaptar(modelo: string, assunto: string, userId: string) {
  definirContextoIA({ funcao: "capas-em-alta:adaptar", userId });
  const r = await iaFetch(IA_URL, {
    method: "POST",
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-lite",
      messages: [{
        role: "user",
        content: `Escreva uma frase de capa pro post abaixo usando esta estrutura que está em alta. Mantenha o mecanismo do gancho e o ritmo, preencha os [colchetes] com o assunto do post e escreva com palavras suas. Português do Brasil, fala de gente, sem travessão, sem emoji, no máximo 22 palavras. Responda só a frase.
Estrutura: ${modelo}
Assunto do post: ${assunto || "conteúdo de quem cria pra internet"}`,
      }],
      temperature: 0.7,
    }),
  });
  if (!r.ok) throw new Error(`ia ${r.status}`);
  const j = await r.json() as { choices?: { message?: { content?: string } }[] };
  const t = (j.choices?.[0]?.message?.content ?? "").trim().replace(/^["“]|["”]$/g, "").replace(/\s*\u2014\s*/g, ", ");
  return humanizar(t).slice(0, 300);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: getCorsHeaders(req) });
  try {
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const acao = String(body.acao ?? "");
    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    if (acao === "coletar" || acao === "ler" || acao === "curar") {
      const segredo = req.headers.get("x-internal-secret");
      if (!segredo || segredo !== Deno.env.get("INTERNAL_PUSH_SECRET")) return json(req, { error: "unauthorized" }, 401);
      if (acao === "coletar") return json(req, await coletar(svc));
      if (acao === "ler") return json(req, await ler(svc));
      return json(req, await curar(svc));
    }

    if (acao === "adaptar") {
      const auth = req.headers.get("Authorization");
      if (!auth) return json(req, { error: "unauthorized" }, 401);
      const uc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
      const { data: { user } } = await uc.auth.getUser();
      if (!user) return json(req, { error: "unauthorized" }, 401);
      const modelo = String(body.modelo ?? "").slice(0, 400);
      if (!modelo) return json(req, { error: "sem modelo" }, 400);
      return json(req, { frase: await adaptar(modelo, String(body.assunto ?? "").slice(0, 500), user.id) });
    }

    return json(req, { error: "acao desconhecida" }, 400);
  } catch (e) {
    console.error("[capas-em-alta]", (e as Error).message);
    return json(req, { error: "Não deu certo agora. Tenta de novo em instantes." }, 500);
  }
});
