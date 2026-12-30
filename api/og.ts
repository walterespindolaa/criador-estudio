/* IMAGEM DA PRÉVIA (1200x630) · /api/og?t=<tipo>&k=<token>
   Função edge da Vercel. NÃO confia em texto vindo da URL: só lê o tipo e o
   token, pergunta ao banco (RPC pública do tipo) e desenha. Link inválido,
   banco fora ou logo quebrado: cai na arte pronta do CRIA, nunca em erro.

   Walter, 30/12/2026: o desenho agora é a base pronta de public/og/base
   (identidade do Cria) com a marca de quem enviou e a linha do envio por
   cima (src/lib/previa-arte.ts). Arte sem nada pra escrever nem passa por
   aqui: o middleware aponta direto pro PNG de public/og. */
import { ImageResponse } from "@vercel/og";
import { montarPrevia, previaGenerica, consultaDaPrevia, arteEstatica, type TipoLink, type DadosPrevia, type Previa } from "../src/lib/previa-link";
import { arteDaPrevia, LARGURA, ALTURA } from "../src/lib/previa-arte";
import { caminhoDaArte, caminhoDaBase } from "../src/lib/previa-temas";
import { SUPABASE_URL_PUBLICA, SUPABASE_ANON_PUBLICA } from "../src/lib/supabase-publico";
import { lerRotaBio, montarPreviaBio, arteDaBio, fontesDaArte, previaNeutra, type DadosBio, type PreviaBio } from "../src/lib/previa-bio";

export const config = { runtime: "edge" };

/** Só os tipos que têm o que escrever na hora. O resto é PNG pronto. */
const TIPOS: TipoLink[] = ["aprovar", "stories", "materiais", "roteiros", "cronograma", "proposta", "agendar",
  "cadastro", "acessos", "conectar", "indicacao", "contrato"];

async function buscarDados(tipo: TipoLink, token: string | null): Promise<DadosPrevia> {
  const c = consultaDaPrevia(tipo, token);
  if (!c) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 3000);
  try {
    const r = await fetch(`${SUPABASE_URL_PUBLICA}/rest/v1/rpc/${c.rpc}`, {
      method: "POST", signal: ctrl.signal,
      headers: { apikey: SUPABASE_ANON_PUBLICA, Authorization: `Bearer ${SUPABASE_ANON_PUBLICA}`, "Content-Type": "application/json" },
      body: JSON.stringify(c.args),
    });
    if (!r.ok) return null;
    return (await r.json()) as DadosPrevia;
  } catch { return null; } finally { clearTimeout(t); }
}

async function buscarBio(slug: string): Promise<DadosBio> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 3000);
  try {
    const r = await fetch(`${SUPABASE_URL_PUBLICA}/rest/v1/rpc/get_bio_previa`, {
      method: "POST", signal: ctrl.signal,
      headers: { apikey: SUPABASE_ANON_PUBLICA, Authorization: `Bearer ${SUPABASE_ANON_PUBLICA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ _slug: slug }),
    });
    if (!r.ok) return null;
    return (await r.json()) as DadosBio;
  } catch { return null; } finally { clearTimeout(t); }
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const tipoCru = url.searchParams.get("t") ?? "";
  const headers = { "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=86400" };

  /* Link na bio: a arte do modelo da página (Especialista, Consultoria, Loja,
     Criadora), a neutra quando falta o essencial, ou a do Clássico. Só o slug
     sai da URL; o resto vem do banco, de novo, aqui. Foto que não carrega:
     a mesma arte sem foto; ainda falhou: a neutra; ainda: a genérica. */
  if (tipoCru === "bio") {
    const slug = lerRotaBio(`/bio/${url.searchParams.get("k") ?? ""}`);
    const pb = slug ? montarPreviaBio(await buscarBio(slug), slug) : null;
    if (pb) {
      const carregar = async (p: PreviaBio) => Promise.all(fontesDaArte(p).map(async (f) => ({
        name: f.nome, data: await fetch(new URL(`/fonts/${f.arquivo}`, url.origin)).then((r) => {
          if (!r.ok) throw new Error(`fonte ${f.arquivo}`);
          return r.arrayBuffer();
        }),
        weight: f.peso, style: f.italico ? ("italic" as const) : ("normal" as const),
      })));
      const desenharBio = async (p: PreviaBio, semImagens: boolean) => {
        const resp = new ImageResponse(arteDaBio(p, { semImagens }) as never, { width: LARGURA, height: ALTURA, fonts: await carregar(p), headers });
        const buf = await resp.arrayBuffer();
        return new Response(buf, { status: 200, headers: { "Content-Type": "image/png", ...headers } });
      };
      for (const [p, sem] of [[pb, false], [pb, true], [previaNeutra(pb), true]] as const) {
        try { return await desenharBio(p, sem); } catch { /* tenta a próxima */ }
      }
    }
  }

  /* Arte pronta, do próprio site: é o destino de tudo que não tem o que
     escrever e a rede de segurança se o desenho falhar. */
  const pronta = async (p: Previa) => {
    const destino = new URL(caminhoDaArte(p.arte.imagem), url.origin).toString();
    // Entrega os bytes em vez de redirecionar: nem todo robô de prévia segue
    // redirecionamento de imagem. Se a leitura falhar, aí sim redireciona.
    try {
      const r = await fetch(destino);
      if (r.ok) return new Response(await r.arrayBuffer(), { status: 200, headers: { "Content-Type": "image/png", ...headers } });
    } catch { /* cai no redirecionamento */ }
    return Response.redirect(destino, 302);
  };

  const tipo = (TIPOS as string[]).includes(tipoCru) ? (tipoCru as TipoLink) : null;
  if (!tipo) return pronta(previaGenerica(null));
  const token = url.searchParams.get("k");
  const previa = montarPrevia(tipo, await buscarDados(tipo, token && token.length <= 200 ? token : null));
  if (arteEstatica(previa)) return pronta(previa);

  const fonte = async (peso: number) =>
    fetch(new URL(`/fonts/nunito-${peso}.woff`, url.origin)).then((r) => {
      if (!r.ok) throw new Error(`fonte nunito-${peso}`);
      return r.arrayBuffer();
    });

  const desenhar = async (p: Previa) => {
    const [f700, f800] = await Promise.all([fonte(700), fonte(800)]);
    const fonts = [
      { name: "Nunito", data: f700, weight: 700 as const, style: "normal" as const },
      { name: "Nunito", data: f800, weight: 800 as const, style: "normal" as const },
    ];
    const base = new URL(caminhoDaBase(p.arte.imagem), url.origin).toString();
    const resp = new ImageResponse(arteDaPrevia(p, base) as never, { width: LARGURA, height: ALTURA, fonts, headers });
    // Força a renderização aqui dentro: se o logo da conta não carregar, o erro
    // aparece agora e dá pra tentar de novo sem ele.
    const buf = await resp.arrayBuffer();
    return new Response(buf, { status: 200, headers: { "Content-Type": "image/png", ...headers } });
  };

  try {
    return await desenhar(previa);
  } catch {
    try {
      return await desenhar({ ...previa, arte: { ...previa.arte, logo: null } });
    } catch {
      return pronta(previaGenerica(tipo));
    }
  }
}
