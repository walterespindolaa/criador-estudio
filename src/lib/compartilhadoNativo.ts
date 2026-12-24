/* COMPARTILHAR COM O CRIA NO APP DE LOJA (26/11/2026). O iPhone (extensão
   CompartilharComCria) e o Android (CompartilhadoPlugin) guardam o que a pessoa
   compartilhou; aqui o site pega e entrega pro mesmo cartão do PWA
   (components/pwa/SharedIntake), que salva como ideia ou referência. */

export type ArquivoCompartilhado = { blob: Blob; tipo: string };
export type PacoteCompartilhado = { texto: string; arquivos: ArquivoCompartilhado[]; em: number };

type Cru = { tem: boolean; texto?: string; arquivos?: { caminho: string; tipo: string }[]; em?: number };
type PluginCompartilhado = {
  pegar(): Promise<Cru>;
  addListener(ev: "chegou", fn: () => void): Promise<{ remove: () => Promise<void> }>;
};

const guardado: { plugin?: PluginCompartilhado; pacote?: PacoteCompartilhado | null } = {};

async function plugin(): Promise<{ p: PluginCompartilhado; converter: (c: string) => string }> {
  const { registerPlugin, Capacitor } = await import("@capacitor/core");
  // Guardado num objeto, nunca devolvido direto numa promessa (o Proxy do
  // Capacitor responderia ao ".then" como se fosse um método nativo).
  guardado.plugin ??= registerPlugin<PluginCompartilhado>("Compartilhado");
  return { p: guardado.plugin, converter: (c) => Capacitor.convertFileSrc(c) };
}

/* Pega do aparelho o que chegou (e apaga lá). Devolve true se tinha algo. */
export async function buscarCompartilhado(): Promise<boolean> {
  try {
    const { p, converter } = await plugin();
    const r = await p.pegar();
    if (!r?.tem) return false;
    const arquivos: ArquivoCompartilhado[] = [];
    for (const a of r.arquivos ?? []) {
      try {
        const blob = await (await fetch(converter(a.caminho))).blob();
        arquivos.push({ blob, tipo: blob.type || (a.tipo === "video" ? "video/mp4" : "image/jpeg") });
      } catch { /* arquivo sumiu: segue com o resto */ }
    }
    guardado.pacote = { texto: (r.texto ?? "").trim(), arquivos, em: r.em ?? Date.now() };
    return true;
  } catch {
    return false;
  }
}

export function temPacote(): boolean {
  return !!guardado.pacote;
}

/* O cartão de Ideias lê uma vez só. */
export function tirarPacote(): PacoteCompartilhado | null {
  const p = guardado.pacote ?? null;
  guardado.pacote = null;
  return p;
}

export async function ouvirCompartilhado(fn: () => void): Promise<() => void> {
  try {
    const { p } = await plugin();
    const h = await p.addListener("chegou", fn);
    return () => { void h.remove(); };
  } catch { return () => {}; }
}

/* Primeiro link do texto (Reels, TikTok, LinkedIn...), pra virar referência. */
export function primeiroLink(texto: string): string | null {
  const m = texto.match(/https?:\/\/[^\s<>"]+/i);
  return m ? m[0].replace(/[),.;!?]+$/, "") : null;
}
