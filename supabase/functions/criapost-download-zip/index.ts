import { createClient } from "npm:@supabase/supabase-js@2";
import JSZip from "npm:jszip@3";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  // Expõe os metadados do zip pro fetch do front conseguir ler (nome + quantos pularam).
  "Access-Control-Expose-Headers": "X-Zip-Filename, X-Zip-Count, X-Zip-Skipped",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// Teto de memória: o edge tem RAM limitada e as fotos têm 7-8MB cada. Se juntar
// tudo em memória (bytes crus + zip + base64) o worker é morto e o front recebe um
// "non-2xx" sem corpo. Somamos os bytes e paramos antes de estourar; o resto vira aviso.
const MAX_TOTAL_BYTES = 120 * 1024 * 1024; // ~120MB de mídia por zip
const MAX_FILE_BYTES = 50 * 1024 * 1024; // pula arquivo gigante isolado

// Nome de arquivo seguro pro zip.
function slug(s: string): string {
  return (s || "post").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase().slice(0, 60) || "post";
}
function extFrom(fileType: string | null, fileName: string | null, fallback: string): string {
  const m = (fileName || "").match(/\.([a-z0-9]{2,5})$/i);
  if (m) return m[1].toLowerCase();
  if (fileType?.includes("png")) return "png";
  if (fileType?.includes("jpeg") || fileType?.includes("jpg")) return "jpg";
  if (fileType?.includes("webp")) return "webp";
  if (fileType?.includes("mp4")) return "mp4";
  return fallback;
}
function driveDownloadUrl(id: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
}

// F26/F25 (SSRF): a url vem de external_media_refs (gravavel pelo cliente). So
// buscamos em hosts esperados e por https. Mesma allowlist do criapost-download-file.
function fetchHostAllowed(raw: string): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== "https:") return false;
  const h = u.hostname.toLowerCase();
  const pull = (Deno.env.get("BUNNY_STORAGE_PULLZONE") || "").toLowerCase();
  let supaHost = "";
  try { supaHost = new URL(Deno.env.get("SUPABASE_URL") || "").hostname.toLowerCase(); } catch { /* ignore */ }
  if (pull && h === pull) return true;
  if (h.endsWith(".b-cdn.net")) return true;
  if (h === "video.bunnycdn.com" || h.endsWith(".mediadelivery.net")) return true;
  if (supaHost && h === supaHost) return true;
  if (h === "drive.google.com" || h === "drive.usercontent.google.com") return true;
  if (h.endsWith(".googleusercontent.com")) return true;
  // Stories e artes que a propria Cria hospeda no site (provider "storage" com a url
  // do site em vez do bucket). So a pasta /stories/, nada alem disso (Gabriela, 17/11/2026:
  // o zip vinha so com legenda.txt e _avisos.txt "origem nao permitida").
  if ((h === "criasocialclub.com.br" || h === "www.criasocialclub.com.br") && u.pathname.startsWith("/stories/")) return true;
  return false;
}

// Acha o MP4 de um vídeo do Bunny Stream nas duas bibliotecas do Cria.
async function mp4DoBunny(guid: string | null): Promise<string | null> {
  if (!guid || !/^[0-9a-f-]{36}$/i.test(guid)) return null;
  const hosts = ["vz-86788381-03e.b-cdn.net", "vz-4f7de422-7aa.b-cdn.net"];
  const arquivos = ["play_1080p.mp4", "play_720p.mp4", "play_480p.mp4"];
  for (const h of hosts) {
    for (const a of arquivos) {
      const u = `https://${h}/${guid}/${a}`;
      try { const r = await fetch(u, { method: "HEAD" }); if (r.ok) return u; } catch { /* proximo */ }
    }
  }
  return null;
}

// F26: impoe o teto ANTES de alocar o corpo inteiro. Se o upstream manda
// Content-Length, rejeita na hora. Senao le o body como stream, acumulando, e
// aborta (reader.cancel) assim que passar do teto. `cap` = maximo permitido pra
// ESTE arquivo. Devolve null quando estoura (o chamador poe no aviso).
async function pullCapped(resp: Response, cap: number): Promise<Uint8Array | null> {
  const clen = Number(resp.headers.get("content-length") || "");
  if (Number.isFinite(clen) && clen > cap) { try { await resp.body?.cancel(); } catch { /* ignore */ } return null; }
  const reader = resp.body?.getReader();
  if (!reader) {
    const b = new Uint8Array(await resp.arrayBuffer());
    return b.byteLength > cap ? null : b;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      size += value.byteLength;
      if (size > cap) { try { await reader.cancel(); } catch { /* ignore */ } return null; }
      chunks.push(value);
    }
  }
  const out = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: ud, error: ue } = await userClient.auth.getUser();
    if (ue || !ud?.user) return json({ error: "Não autenticado" }, 401);
    const userId = ud.user.id;

    const { post_id } = await req.json();
    if (!post_id) return json({ error: "post_id obrigatório" }, 400);

    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: post } = await svc.from("posts")
      .select("user_id, agencia_id, title, caption, cover_url").eq("id", post_id).maybeSingle();
    if (!post) return json({ error: "Post não encontrado" }, 404);
    // Dono do post OU parceiro com o card (Gabriela, 16/10/2026: a designer e a
    // social mídia baixam tudo pelo card). parceiro_tem_o_card roda como o
    // usuário logado (auth.uid()), por isso vai pelo userClient.
    /* EQUIPE DA CONTA E AGÊNCIA TAMBÉM BAIXAM (Walter, 04/11/2026: "erro pra
       baixar" no carrossel do @criasocialclub pela conta da social mídia). Ela
       é gerente da conta em account_members e é a agência do post: a RLS deixa
       ver e editar, só o zip recusava. Mesmas regras do criapost-download-file. */
    if (post.user_id !== userId) {
      let pode = false;
      const { data: membro } = await userClient.rpc("is_account_member", { _owner: post.user_id });
      pode = membro === true;
      if (!pode) {
        const { data: equipe } = await userClient.rpc("is_team_member", { target: post.user_id });
        pode = equipe === true;
      }
      if (!pode && post.agencia_id) {
        const { data: atua } = await userClient.rpc("acts_for", { target: post.agencia_id });
        pode = atua === true;
      }
      if (!pode) {
        const { data: temCard } = await userClient.rpc("parceiro_tem_o_card", { _post_id: post_id });
        pode = temCard === true;
      }
      if (!pode) return json({ error: "Sem permissão" }, 403);
    }

    const { data: refs } = await svc.from("external_media_refs")
      .select("provider, external_file_id, file_name, file_type, view_url, download_url, bunny_video_id, position")
      .eq("post_id", post_id)
      // Só a versão atual: arquivo substituído numa revisão não entra no zip.
      .eq("substituida", false)
      .order("position", { ascending: true, nullsFirst: true })
      .order("created_at", { ascending: true });

    const zip = new JSZip();
    // Legenda
    zip.file("legenda.txt", (post.caption ?? "") + "");

    const skipped: string[] = [];
    let n = 0;
    let total = 0;
    for (const m of (refs ?? []) as Array<Record<string, string | null>>) {
      const provider = (m.provider ?? "").toLowerCase();
      /* VÍDEO DO BUNNY ENTRA NO ZIP (Walter, 23/11/2026: "Se eu baixo o zip, ele ta
         baixando arquivo em txt e não o vídeo"). Antes todo vídeo do Bunny era pulado.
         Agora busca o MP4 que o Bunny gera (1080p, senão 720p/480p). O "original"
         dá 403 nas bibliotecas do Cria, por isso não entra na lista. */
      const ehVideoBunny = !!m.bunny_video_id || provider === "bunny_stream";

      // Já bateu no teto de memória: manda o resto pro aviso pra não derrubar o worker.
      if (total >= MAX_TOTAL_BYTES) { skipped.push(`${m.file_name || "mídia"} (limite do zip)`); continue; }

      let url: string | null = null;
      if (ehVideoBunny) {
        url = await mp4DoBunny(m.bunny_video_id || m.external_file_id);
        if (!url) { skipped.push(`${m.file_name || "vídeo"} (vídeo ainda processando, baixe individual)`); continue; }
      } else if (provider === "gdrive" || provider === "google_drive" || provider === "drive") {
        url = m.external_file_id ? driveDownloadUrl(m.external_file_id) : (m.download_url || m.view_url);
      } else {
        url = m.download_url || m.view_url;
      }
      if (!url) { skipped.push(m.file_name || "mídia"); continue; }

      // F25/F26 (SSRF): so busca em host esperado e por https.
      if (!fetchHostAllowed(url)) { skipped.push(`${m.file_name || "mídia"} (origem não permitida)`); continue; }

      try {
        let resp = await fetch(url);
        // Drive interstitial de arquivo grande: tenta confirmar.
        const ct = resp.headers.get("content-type") ?? "";
        if (ct.includes("text/html") && (provider.includes("drive") || provider === "gdrive")) {
          resp = await fetch(url + "&confirm=t");
        }
        if (!resp.ok) { skipped.push(`${m.file_name || "mídia"} (erro ${resp.status})`); continue; }
        // F26: teto imposto ANTES de alocar o corpo. O que este arquivo pode
        // ocupar e o menor entre o teto por arquivo e o que resta do teto total.
        const cap = Math.min(MAX_FILE_BYTES, MAX_TOTAL_BYTES - total);
        const buf = await pullCapped(resp, cap);
        // Arquivo gigante isolado ou que estouraria o teto: pula com aviso.
        if (buf === null) {
          skipped.push(`${m.file_name || "mídia"} (arquivo grande, baixe individual)`);
          continue;
        }
        total += buf.byteLength;
        n++;
        const isVid = ehVideoBunny || (m.file_type ?? "").startsWith("video");
        const base = isVid ? "video" : "imagem";
        const ext = extFrom(m.file_type, m.file_name, isVid ? "mp4" : "jpg");
        // STORE (sem compressão): imagens/vídeos já são comprimidos, deflate só gasta
        // CPU e memória à toa. Assim o zip sai rápido e leve.
        zip.file(`${base}-${n}.${ext}`, buf, { compression: "STORE" });
      } catch (e) {
        skipped.push(`${m.file_name || "mídia"} (${e instanceof Error ? e.message : "falha"})`);
      }
    }

    /* CAPA DO REELS NO ZIP (Gabriela, 16/12/2026: "não consigo salvar uma capa
       porque eu anexei lá"). Ela mora em posts.cover_url, fora das mídias. */
    const capa = String((post as { cover_url?: string | null }).cover_url ?? "").trim();
    if (capa) {
      try {
        if (!fetchHostAllowed(capa)) throw new Error("origem não permitida");
        const resp = await fetch(capa);
        if (!resp.ok) throw new Error(`erro ${resp.status}`);
        const buf = await pullCapped(resp, Math.min(MAX_FILE_BYTES, MAX_TOTAL_BYTES - total));
        if (buf === null) throw new Error("arquivo grande");
        total += buf.byteLength;
        const ext = extFrom(resp.headers.get("content-type"), capa.split("?")[0], "jpg");
        zip.file(`capa.${ext}`, buf, { compression: "STORE" });
      } catch (e) {
        skipped.push(`capa do Reels (${e instanceof Error ? e.message : "falha"})`);
      }
    }

    if (skipped.length) {
      zip.file("_avisos.txt", "Não foi possível incluir automaticamente (baixe individualmente):\n- " + skipped.join("\n- "));
    }

    const filename = `${slug(post.title || "post")}.zip`;
    // Gera o zip em STREAM e devolve como binário (application/zip). Evita montar o
    // base64 gigante em memória (o que estourava o edge e causava o non-2xx).
    const internal = zip.generateInternalStream({ type: "uint8array", streamFiles: true });
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        internal.on("data", (chunk: Uint8Array) => controller.enqueue(chunk));
        internal.on("error", (err: unknown) => controller.error(err));
        internal.on("end", () => controller.close());
        internal.resume();
      },
    });

    return new Response(body, {
      headers: {
        ...cors,
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Zip-Filename": filename,
        "X-Zip-Count": String(n),
        "X-Zip-Skipped": String(skipped.length),
      },
    });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
