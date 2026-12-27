/* Apoio das figurinhas no Cria: copiar imagem (com plano B), contar cópias e
   guardar a logo e a cor da marca no aparelho. O desenho fica no núcleo
   portátil (src/modules/figurinhas/nucleo); aqui é o que só o Cria tem. */
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState, type CSSProperties } from "react";
import { dentroDoAppDeLoja, salvarArquivo } from "@/lib/salvarArquivo";

/* Fundo das células (Walter, 27/12/2026: "esse fundo meio cinza nao ta tao legal...
   poderia ser outra cor mais clean"). Metade do kit é tinta branca, então o fundo não
   pode ser claro demais: tons suaves de rosa, sálvia, lavanda, azul e areia, no meio do
   caminho entre limpo e legível. A cor sai do id, então a mesma figurinha tem sempre a
   mesma cor, em qualquer filtro. */
const FUNDOS: [string, string][] = [
  ["#D4A99C", "#B7877A"], ["#A3BCAE", "#7E9C8C"], ["#B3ABD3", "#8D84B8"], ["#9DBACE", "#7698B2"], ["#D3B78F", "#B4966B"],
];
export function fundoFigurinha(chave: string): CSSProperties {
  let h = 0;
  for (let i = 0; i < chave.length; i++) h = (h * 31 + chave.charCodeAt(i)) | 0;
  const [a, b] = FUNDOS[Math.abs(h) % FUNDOS.length];
  return { background: `linear-gradient(150deg, ${a}, ${b})` };
}
/** Fundo fixo das prévias grandes (editor e palco sem foto): sálvia suave. */
export const FUNDO_PREVIA: CSSProperties = { background: "linear-gradient(150deg, #A3BCAE, #7E9C8C)" };

// Tabela nova fora do types.ts travado: mesmo cast do useParceiro.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbFrom = (t: string) => (supabase as any).from(t);

export type Resultado = "copiada" | "compartilhada" | "baixada" | "cancelada";

function cancelou(e: unknown) {
  return (e as { name?: string })?.name === "AbortError";
}

/** Copia um PNG; sem área de transferência de imagem, compartilha ou baixa.
    `gerar` precisa ser chamado dentro do toque: o Safari só aceita o ClipboardItem
    criado no mesmo gesto, por isso vai a promessa do PNG e não o PNG pronto. */
export async function copiarImagem(gerar: () => Promise<Blob>, nome: string, titulo: string): Promise<Resultado> {
  let promessa: Promise<Blob> | null = null;
  const pegar = () => (promessa ??= gerar());
  if (typeof navigator !== "undefined" && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pegar() })]);
      return "copiada";
    } catch (e) {
      console.warn("[figurinhas] área de transferência recusou, indo pro plano B", e);
    }
  }
  return entregarImagem(await pegar(), nome, titulo);
}

/** Plano B (e o "salvar story pronto"): app de loja salva, celular abre a folha de compartilhar, computador baixa. */
export async function entregarImagem(blob: Blob, nome: string, titulo: string): Promise<Resultado> {
  if (dentroDoAppDeLoja()) {
    await salvarArquivo(blob, nome, titulo);
    return "compartilhada";
  }
  // No navegador do celular, a folha de compartilhar já tem "Copiar" e "Salvar imagem".
  const arquivo = new File([blob], nome, { type: "image/png" });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: titulo }); return "compartilhada"; }
    catch (e) { if (cancelou(e)) return "cancelada"; }
  }
  await salvarArquivo(blob, nome, titulo);
  return "baixada";
}

/** Walter, 26/12/2026: conta o que é copiado de verdade (tabela figurinha_copias).
    Silencioso: se falhar (sem login, sem rede), a cópia segue normal. */
export function registrarCopia(figurinhaId: string, editada = false) {
  marcarRecente(figurinhaId);
  void sbFrom("figurinha_copias").insert({ figurinha_id: figurinhaId.slice(0, 80), editada })
    .then(({ error }: { error: unknown }) => { if (error) console.warn("[figurinhas] contador", error); });
}

/* ── Logo e cor da marca, guardadas no aparelho ─────────────────────────────
   Walter, 26/12/2026: "a pessoa poder deixar a logo dela ali transparente e
   escolher se quer incluir a logo ou nao". Fica no localStorage (já reduzida),
   sem tabela nem bucket: é preferência do aparelho, não dado da conta. */
const K_LOGO = "cria:figurinhas:logo", K_USAR = "cria:figurinhas:usarLogo", K_COR = "cria:figurinhas:cor";

const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* modo privado ou cheio */ }
};

export const lerLogo = () => ler(K_LOGO);
export const lerUsarLogo = () => ler(K_USAR) === "1";
export const gravarUsarLogo = (v: boolean) => gravar(K_USAR, v ? "1" : "0");
export const lerCorMarca = () => ler(K_COR) ?? "#EA4918";
export const gravarCorMarca = (hex: string) => gravar(K_COR, hex);
export const apagarLogo = () => { gravar(K_LOGO, null); gravar(K_USAR, "0"); };

/** Reduz a logo pra no máximo 600 px (mantém a transparência do PNG) e guarda. */
export async function guardarLogo(arquivo: File): Promise<string> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await carregarImagem(url);
    const k = Math.min(1, 600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const dado = c.toDataURL("image/png");
    gravar(K_LOGO, dado);
    gravar(K_USAR, "1");
    return dado;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function carregarImagem(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, erro) => {
    const i = new Image();
    i.decoding = "async";
    i.onload = () => ok(i);
    i.onerror = () => erro(new Error("imagem não carregou"));
    i.src = src;
  });
}

/* ── Recentes e favoritas (Walter, 27/12/2026: "o layout de como aparecer como recentes") ──
   Lista curta no aparelho, como a logo: é hábito de quem usa, não dado da conta. Vale pras
   prontas (id da figurinha) e pras de texto (id do modelo). O evento avisa as outras telas
   abertas pra a lista atualizar sem recarregar. */
const K_REC = "cria:figurinhas:recentes", K_FAV = "cria:figurinhas:favoritas", EV_PESSOAL = "cria:figurinhas:pessoal";

function lerLista(k: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; }
  catch { return []; }
}
function gravarLista(k: string, l: string[]) { gravar(k, JSON.stringify(l)); window.dispatchEvent(new Event(EV_PESSOAL)); }

export function marcarRecente(id: string) {
  if (id.startsWith("story-")) return; // story montado não é figurinha
  gravarLista(K_REC, [id, ...lerLista(K_REC).filter((x) => x !== id)].slice(0, 30));
}

export function alternarFavorita(id: string): boolean {
  const l = lerLista(K_FAV), tem = l.includes(id);
  gravarLista(K_FAV, tem ? l.filter((x) => x !== id) : [id, ...l]);
  return !tem;
}

export function usePessoal() {
  const ler2 = () => ({ recentes: lerLista(K_REC), favoritas: lerLista(K_FAV) });
  const [s, setS] = useState(ler2);
  useEffect(() => {
    const f = () => setS(ler2());
    window.addEventListener(EV_PESSOAL, f); window.addEventListener("storage", f);
    return () => { window.removeEventListener(EV_PESSOAL, f); window.removeEventListener("storage", f); };
  }, []);
  return s;
}

/* Cor das figurinhas prontas (Walter, 27/12/2026: "nas figurinhas prontas tinha q ter uma opcao
   de trocar a cor do texto tambem"). As prontas são PNG, então a troca é feita nos pixels:
   o contorno branco fica, o resto ganha o tom escolhido mantendo o sombreado. Figurinha toda
   branca (as minimalistas) troca inteira. */
export const CORES_FIGURINHA: { id: string; nome: string; cor: string | null }[] = [
  { id: "original", nome: "Original", cor: null },
  { id: "branco", nome: "Branco", cor: "#FFFFFF" },
  { id: "preto", nome: "Preto", cor: "#1E1B1A" },
  { id: "rosa", nome: "Rosa", cor: "#FF5FA2" },
  { id: "vermelho", nome: "Vermelho", cor: "#E0362C" },
  { id: "laranja", nome: "Laranja", cor: "#EA4918" },
  { id: "amarelo", nome: "Amarelo", cor: "#F2C230" },
  { id: "verde", nome: "Verde", cor: "#2F8F5B" },
  { id: "azul", nome: "Azul", cor: "#2F6FE0" },
  { id: "lilas", nome: "Lilás", cor: "#9B6BE8" },
  { id: "nude", nome: "Nude", cor: "#C98B6B" },
];

function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function rgb(h: number, s: number, l: number): [number, number, number] {
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t: number) => { t = (t + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}

const cacheCor = new Map<string, Promise<string>>();
/** Devolve a figurinha recolorida (data URL PNG). `max` limita o lado maior (prévia pequena). */
export function recolorir(src: string, cor: string, max = 1200): Promise<string> {
  const chave = `${src}|${cor}|${max}`;
  const pronto = cacheCor.get(chave);
  if (pronto) return pronto;
  const p = carregarImagem(src).then((img) => {
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, c.width, c.height);
    const dados = g.getImageData(0, 0, c.width, c.height), px = dados.data;
    const n = px.length / 4;
    const marca = new Uint8Array(n); // 1 = troca de cor
    let opacos = 0, trocam = 0, somaL = 0;
    // sombra: escura e meio transparente; fica como está
    const sombra = (i: number) => {
      if (px[i * 4 + 3] >= 200) return false;
      const [, s, l] = hsl(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
      return s < 0.14 && l < 0.75;
    };
    for (let i = 0; i < n; i++) {
      if (px[i * 4 + 3] < 24 || sombra(i)) continue;
      opacos++;
      const [, s, l] = hsl(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
      if (!(s < 0.14 && l > 0.85)) { marca[i] = 1; trocam++; somaL += l; }
    }
    // quase tudo branco: a figurinha é só tinta branca, troca inteira
    const tudo = trocam < opacos * 0.25;
    if (tudo) {
      trocam = 0; somaL = 0;
      for (let i = 0; i < n; i++) if (px[i * 4 + 3] >= 24 && !sombra(i)) { marca[i] = 1; trocam++; somaL += hsl(px[i * 4], px[i * 4 + 1], px[i * 4 + 2])[2]; }
    }
    const lRef = trocam ? somaL / trocam : 0.5;
    const hx = cor.replace("#", "");
    const [th, ts, tl] = hsl(parseInt(hx.slice(0, 2), 16), parseInt(hx.slice(2, 4), 16), parseInt(hx.slice(4, 6), 16));
    for (let i = 0; i < n; i++) {
      if (!marca[i]) continue;
      const l = hsl(px[i * 4], px[i * 4 + 1], px[i * 4 + 2])[2];
      const [r, gg, b] = rgb(th, ts, Math.min(1, Math.max(0, tl + (l - lRef) * 0.8)));
      px[i * 4] = r; px[i * 4 + 1] = gg; px[i * 4 + 2] = b;
    }
    g.putImageData(dados, 0, 0);
    return c.toDataURL("image/png");
  });
  p.catch(() => cacheCor.delete(chave));
  cacheCor.set(chave, p);
  return p;
}

/** Prévia recolorida: começa na original e troca quando a cor fica pronta. */
export function useRecolorida(src: string, cor: string | null, max = 360): string {
  const [url, setUrl] = useState(src);
  useEffect(() => {
    if (!cor) { setUrl(src); return; }
    let vivo = true;
    recolorir(src, cor, max).then((u) => { if (vivo) setUrl(u); }).catch(() => {});
    return () => { vivo = false; };
  }, [src, cor, max]);
  return url;
}
