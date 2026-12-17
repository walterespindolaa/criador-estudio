/* ═══════════════════════════════════════════════════════════════════════════
   CAPAS EM ALTA: CURADORIA DE FRASES (Walter, 16/12/2026).
   Primeira versão lia os perfis de referência e as referências salvas dos
   usuários e mostrava a frase quase igual. A Gabriela viu as frases dela ali.
   Pedido: "veja se essa vai ser as melhores alternativas ... imagine que é uma
   curadoria". Agora são três robôs (x-internal-secret = INTERNAL_PUSH_SECRET):

   { acao: "coletar" }  segunda 00h. Pede pra Apify os posts em destaque das
                        hashtags dos nichos (HASHTAGS abaixo). Só começa a coleta.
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

function chamarApify(caminho: string, init?: RequestInit) {
  const token = Deno.env.get("APIFY_TOKEN");
  if (!token) throw new Error("APIFY_TOKEN não configurado");
  const sep = caminho.includes("?") ? "&" : "?";
  return fetch(`https://api.apify.com/v2/${caminho}${sep}token=${token}`, { ...init, signal: AbortSignal.timeout(30000) });
}

// deno-lint-ignore no-explicit-any
async function coletar(svc: any) {
  const hashtags = Object.values(HASHTAGS).flat();
  // Teto de custo por coleta: 26 hashtags x 12 posts dá uns US$ 0,72.
  const r = await chamarApify("acts/apify~instagram-hashtag-scraper/runs?maxTotalChargeUsd=1.5", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hashtags, resultsType: "posts", resultsLimit: POR_HASHTAG }),
  });
  if (!r.ok) throw new Error(`apify ${r.status}`);
  const run = (await r.json()).data as { id: string; defaultDatasetId: string };
  await svc.from("capas_coletas").insert({ run_id: run.id, dataset_id: run.defaultDatasetId });
  return { coleta: run.id, hashtags: hashtags.length };
}

type ItemApify = {
  shortCode?: string; displayUrl?: string; ownerUsername?: string; likesCount?: number;
  timestamp?: string; type?: string; inputUrl?: string; paidPartnership?: boolean;
};

// deno-lint-ignore no-explicit-any
async function ler(svc: any) {
  definirContextoIA({ funcao: "capas-em-alta" });
  const { data: coleta } = await svc.from("capas_coletas").select("*").in("status", ["rodando", "pronta"])
    .order("criado_em", { ascending: false }).limit(1).maybeSingle();
  if (!coleta) return { lidas: 0, motivo: "sem coleta aberta" };

  if (coleta.status === "rodando") {
    const r = await chamarApify(`actor-runs/${coleta.run_id}`);
    const st = r.ok ? (await r.json()).data?.status : null;
    if (st === "RUNNING" || st === "READY") return { lidas: 0, motivo: "coleta ainda rodando" };
    if (st !== "SUCCEEDED") { await svc.from("capas_coletas").update({ status: "falhou" }).eq("id", coleta.id); return { lidas: 0, motivo: `coleta ${st}` }; }
  }

  const ds = await chamarApify(`datasets/${coleta.dataset_id}/items?clean=true&limit=2000&fields=shortCode,displayUrl,ownerUsername,likesCount,timestamp,type,inputUrl,paidPartnership`);
  const itens = (ds.ok ? await ds.json() : []) as ItemApify[];
  if (coleta.status === "rodando") await svc.from("capas_coletas").update({ status: "pronta", itens: itens.length }).eq("id", coleta.id);

  // Por hashtag: últimos 45 dias, sem publi paga, os mais curtidos primeiro.
  const limite = Date.now() - 45 * 864e5;
  const porTag = new Map<string, ItemApify[]>();
  for (const it of itens) {
    const tag = (it.inputUrl ?? "").match(/tags\/([^/?#]+)/)?.[1]?.toLowerCase() ?? "";
    if (!tag || !it.shortCode || !it.displayUrl || it.paidPartnership) continue;
    if (it.timestamp && Date.parse(it.timestamp) < limite) continue;
    porTag.set(tag, [...(porTag.get(tag) ?? []), it]);
  }
  const vistas = new Set<string>();
  const { data: ja } = await svc.from("escritas_alta").select("capa_url").eq("origem", "hashtag").is("erro", null).limit(20000);
  (ja ?? []).forEach((r: { capa_url: string }) => vistas.add(r.capa_url));

  const fila: ParaLer[] = [];
  for (const [tag, lista] of porTag) {
    lista.sort((a, b) => (b.likesCount ?? 0) - (a.likesCount ?? 0)).slice(0, FICA_POR_HASHTAG).forEach((it) => {
      const chave = `ig:${it.shortCode}`;
      if (vistas.has(chave)) return;
      vistas.add(chave);
      fila.push({ img: it.displayUrl!, c: {
        capa_url: chave, origem: "hashtag", perfil: it.ownerUsername ?? null, formato: it.type ?? null, multiplo: null,
        curtidas: it.likesCount ?? null, nicho: NICHO_DA_HASHTAG[tag] ?? null, hashtag: tag,
      } });
    });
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

type Linha = { modelo: string; frase: string | null; perfil: string | null; nicho: string | null; curtidas: number | null };
type Grupo = { indices: number[]; formula: string; tipo: string; exemplo: string };

// deno-lint-ignore no-explicit-any
async function curar(svc: any) {
  definirContextoIA({ funcao: "capas-em-alta:curar" });
  const desde = new Date(Date.now() - 56 * 864e5).toISOString();
  const { data } = await svc.from("escritas_alta").select("modelo, frase, perfil, nicho, curtidas")
    .eq("origem", "hashtag").eq("tem_texto", true).is("erro", null).not("modelo", "is", null)
    .gte("analisado_em", desde).order("curtidas", { ascending: false }).limit(400);
  const linhas = ((data ?? []) as Linha[]).filter((l) => l.modelo.length <= 140);
  if (linhas.length < MIN_CONTAS) return { grupos: 0, publicadas: 0, motivo: "poucas capas lidas" };

  const lista = linhas.map((l, i) => `${i}. ${l.modelo}`).join("\n");
  const r = await iaFetch(IA_URL, {
    method: "POST",
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: `Você faz curadoria de ganchos de capa de Instagram que estão funcionando no Brasil.
Abaixo, estruturas de frases lidas em capas de posts em destaque. Agrupe as que usam o MESMO tipo de gancho (mesma ideia de frase, mesmo mecanismo), mesmo com palavras diferentes.
Para cada grupo com 2 itens ou mais, escreva:
- "formula": a estrutura genérica que qualquer criador usa, curta, com o que muda entre [colchetes]. Use as palavras mais comuns desse tipo de gancho, nunca a frase de um item específico. Sem nome de marca, pessoa ou produto.
Só monte grupo de GANCHO que um criador de qualquer nicho usaria pra falar do próprio assunto (curiosidade, identificação, opinião, erro comum, lista de dicas, bastidor). Manchete de notícia (empresa lança, fulano anuncia), receita e anúncio de produto ficam de fora, mesmo que se repitam.
- "tipo": pov | lista | confissao | contraste | pergunta | mito | bastidor | outro
- "exemplo": um exemplo NOVO, escrito por você, pra um criador de conteúdo qualquer. Não pode repetir nenhum item da lista.
Português do Brasil, sem travessão, sem emoji.
Responda só um JSON: {"grupos":[{"indices":[0,5,9],"formula":"...","tipo":"...","exemplo":"..."}]}

${lista}` }],
      temperature: 0.3,
    }),
  });
  if (!r.ok) throw new Error(`ia ${r.status}`);
  const j = await r.json() as { choices?: { message?: { content?: string } }[] };
  const grupos = ((extrairJson(j.choices?.[0]?.message?.content ?? "")?.grupos ?? []) as Grupo[]).filter((g) => Array.isArray(g.indices));

  const publicadas: Record<string, unknown>[] = [];
  // Primeira rodada (16/12/2026) publicou "[empresa] lança [novidade]" e receita: o
  // pedido acima passou a barrar notícia e receita, que não servem pra todo nicho.
  const descartes: Record<string, number> = { poucas_contas: 0, parecida: 0, sem_colchete: 0 };
  for (const g of grupos) {
    const itens = g.indices.map((i) => linhas[i]).filter(Boolean);
    const contas = new Set(itens.map((l) => (l.perfil ?? "").toLowerCase()).filter(Boolean));
    if (contas.size < MIN_CONTAS) { descartes.poucas_contas++; continue; }
    const formula = String(g.formula ?? "").replace(/\s*\u2014\s*/g, ", ").trim().slice(0, 140);
    const exemplo = String(g.exemplo ?? "").replace(/\s*\u2014\s*/g, ", ").trim().slice(0, 200);
    if (!formula.includes("[")) { descartes.sem_colchete++; continue; }
    // Nem a fórmula nem o exemplo podem ficar perto da frase de alguém.
    const origem = itens.flatMap((l) => [l.frase ?? "", l.modelo]);
    if (origem.some((o) => parecido(o, exemplo) > 0.5 || (palavras(formula).length >= 4 && parecido(o, formula) > 0.6))) { descartes.parecida++; continue; }
    const chave = chaveDa(formula);
    if (!chave) continue;
    publicadas.push({
      chave, formula, exemplo: exemplo || null,
      tipo: ["pov", "lista", "confissao", "contraste", "pergunta", "mito", "bastidor"].includes(g.tipo) ? g.tipo : "outro",
      nichos: Array.from(new Set(itens.map((l) => l.nicho).filter(Boolean))),
      contas: contas.size,
      curtidas: itens.reduce((s, l) => s + (l.curtidas ?? 0), 0),
      atualizado_em: new Date().toISOString(),
    });
  }
  if (publicadas.length) {
    // Não mexe no status: uma frase que o admin ocultou continua oculta.
    const { error } = await svc.from("frases_em_alta").upsert(publicadas, { onConflict: "chave", ignoreDuplicates: false });
    if (error) throw new Error(error.message);
  }
  return { capas: linhas.length, grupos: grupos.length, publicadas: publicadas.length, descartes };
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
