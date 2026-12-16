/* ═══════════════════════════════════════════════════════════════════════════
   CAPAS EM ALTA (Walter, 16/12/2026: "fazer o robo que ira buscar essas
   tendencias ... onde a pessoa pode colocar a frase tambem se quiser").

   { acao: "ler" }      cron semanal (x-internal-secret = INTERNAL_PUSH_SECRET).
                        Pega as capas já guardadas no bucket saved-covers (cache
                        do "O que bombou" e referências salvas) que ainda não
                        foram lidas, manda cada uma pra IA de imagem e grava em
                        escritas_alta: a frase escrita, o modelo com
                        [colchetes] e em qual layout do catálogo ela cai.
                        Não busca nada novo na internet: custo é só a leitura
                        (Gemini lite, registrado em ia_chamadas pelo iaFetch).
   { acao: "adaptar" }  pessoa logada. Recebe um modelo com [colchetes] e o
                        assunto do post e devolve a frase pronta pra foto.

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

const POR_RODADA = 80;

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

type Candidata = { capa_url: string; origem: string; perfil: string | null; formato: string | null; multiplo: number | null };

async function lerCapa(c: Candidata, repetida = false): Promise<Record<string, unknown>> {
  const img = await paraDataUrl(c.capa_url);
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
{"tem_texto": true|false, "frase": "o texto exatamente como está, juntando as linhas", "modelo": "a mesma frase com nomes, números, produtos e lugares trocados por [colchetes], pra qualquer pessoa reusar", "layout": "um id da lista", "posicao": "topo|meio|baixo"}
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
    return lerCapa(c, true);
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

// deno-lint-ignore no-explicit-any
async function ler(svc: any) {
  definirContextoIA({ funcao: "capas-em-alta" });
  const vistas = new Set<string>();
  // Capa que deu erro (429 da IA, por exemplo) não conta como vista: tenta de novo.
  const { data: ja } = await svc.from("escritas_alta").select("capa_url").is("erro", null).limit(10000);
  (ja ?? []).forEach((r: { capa_url: string }) => vistas.add(r.capa_url));

  const cand: Candidata[] = [];
  const add = (c: Candidata) => {
    if (!c.capa_url || !c.capa_url.includes("/saved-covers/") || vistas.has(c.capa_url)) return;
    vistas.add(c.capa_url); cand.push(c);
  };
  // Cache de perfis públicos do "O que bombou": melhor múltiplo primeiro.
  const { data: perfis } = await svc.from("ref_profile_cache").select("network, handle, posts").eq("network", "instagram");
  const doCache: Candidata[] = [];
  for (const p of perfis ?? []) {
    for (const post of (p.posts ?? []) as Record<string, unknown>[]) {
      doCache.push({ capa_url: String(post.thumb ?? ""), origem: "perfil", perfil: p.handle, formato: (post.formato as string) ?? null, multiplo: Number(post.multiplo) || null });
    }
  }
  doCache.sort((a, b) => (b.multiplo ?? 0) - (a.multiplo ?? 0)).forEach(add);
  // Referências salvas: só a capa pública, sem guardar quem salvou.
  const { data: salvas } = await svc.from("saved_refs").select("thumbnail_url, media_type").ilike("platform", "instagram%")
    .like("thumbnail_url", "%/saved-covers/%").order("created_at", { ascending: false }).limit(400);
  for (const s of salvas ?? []) add({ capa_url: s.thumbnail_url, origem: "salvo", perfil: null, formato: s.media_type ?? null, multiplo: null });

  const fila = cand.slice(0, POR_RODADA);
  let ok = 0, erros = 0;
  // De 2 em 2 com pausa: de 4 em 4 o Gemini devolveu 429 em um terço das capas (16/12/2026).
  for (let i = 0; i < fila.length; i += 2) {
    if (i > 0) await new Promise((ok) => setTimeout(ok, 1200));
    const lote = await Promise.all(fila.slice(i, i + 2).map((c) => lerCapa(c).catch((e) => ({ ...c, erro: String((e as Error).message).slice(0, 200) }))));
    const { error } = await svc.from("escritas_alta").upsert(lote, { onConflict: "capa_url" });
    if (error) console.error("[capas-em-alta] gravar", error.message);
    lote.forEach((l) => (l.erro ? erros++ : ok++));
  }
  return { lidas: ok, erros, faltam: Math.max(0, cand.length - fila.length) };
}

async function adaptar(modelo: string, assunto: string, userId: string) {
  definirContextoIA({ funcao: "capas-em-alta:adaptar", userId });
  const r = await iaFetch(IA_URL, {
    method: "POST",
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-lite",
      messages: [{
        role: "user",
        content: `Adapte esta frase de capa que está em alta pro post abaixo. Mantenha a estrutura e o ritmo, troque o que está entre [colchetes] e o que for de outro assunto. Português do Brasil, fala de gente, sem travessão, sem emoji, no máximo 22 palavras. Responda só a frase.
Frase em alta: ${modelo}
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

    if (acao === "ler") {
      const segredo = req.headers.get("x-internal-secret");
      if (!segredo || segredo !== Deno.env.get("INTERNAL_PUSH_SECRET")) return json(req, { error: "unauthorized" }, 401);
      return json(req, await ler(svc));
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
