/* SALVAR ARQUIVO EM QUALQUER APARELHO (Walter, 29/11/2026, plano do app:
   "botões mortos"). O download por link (<a download>) e o window.print() não
   fazem nada dentro do app de loja: o WebView do iPhone e do Android não tem
   barra de download nem impressão. Então:
     1. no app de loja, grava o arquivo no aparelho e abre a folha de
        compartilhar (Salvar em Arquivos, WhatsApp, e-mail, AirDrop);
     2. sem os plugins nativos, tenta o compartilhar do próprio navegador;
     3. no site (e no PWA do computador), o download normal de sempre. */

type PluginsNativos = {
  Filesystem?: {
    writeFile(o: { path: string; data: string; directory: string }): Promise<{ uri: string }>;
  };
  Share?: {
    share(o: { title?: string; url?: string; files?: string[]; dialogTitle?: string }): Promise<unknown>;
  };
};
type JanelaComCapacitor = Window & {
  Capacitor?: { isNativePlatform?: () => boolean; Plugins?: PluginsNativos };
};

/* Mesma conta de src/lib/nativo.ts no ramo do app (lá o Capacitor está
   instalado). Repetida aqui pra main não depender do arquivo do outro ramo. */
function capacitor() {
  if (typeof window === "undefined") return null;
  const cap = (window as JanelaComCapacitor).Capacitor;
  try { return cap?.isNativePlatform?.() ? cap : null; } catch { return null; }
}

export function dentroDoAppDeLoja(): boolean {
  return capacitor() !== null;
}

function emBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function baixarPorLink(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function cancelou(e: unknown) {
  return (e as { name?: string })?.name === "AbortError" || /cancel/i.test(String((e as { message?: string })?.message ?? ""));
}

/** Salva (site) ou compartilha (app de loja) um arquivo gerado no aparelho. */
export async function salvarArquivo(blob: Blob, nome: string, titulo?: string): Promise<void> {
  const cap = capacitor();
  if (cap) {
    // Walter, 29/12/2026 (revisão do app pra loja): no Capacitor 8 o
    // `Capacitor.Plugins` só é preenchido quando o módulo do plugin é
    // importado. Ninguém importava, então no Android o botão de salvar não
    // fazia nada (PDF, capa do Reels, figurinha, foto com frase) e no iPhone
    // só funcionava pelo compartilhar do navegador. Import sob demanda: o
    // plugin só é baixado dentro do app.
    let Filesystem: PluginsNativos["Filesystem"];
    let Share: PluginsNativos["Share"];
    try {
      const [fs, sh] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
      Filesystem = fs.Filesystem as unknown as PluginsNativos["Filesystem"];
      Share = sh.Share as unknown as PluginsNativos["Share"];
    } catch {
      ({ Filesystem, Share } = cap.Plugins ?? {});
    }
    if (Filesystem && Share) {
      try {
        const { uri } = await Filesystem.writeFile({ path: nome, data: await emBase64(blob), directory: "CACHE" });
        // Só "files": com "url" junto o iPhone mostrava "2 Documentos" (o mesmo PDF duas vezes).
        await Share.share({ title: titulo ?? nome, files: [uri], dialogTitle: titulo ?? "Salvar ou enviar" });
        return;
      } catch (e) {
        if (cancelou(e)) return;
        console.warn("[salvarArquivo] compartilhar nativo falhou, tentando o do navegador", e);
      }
    }
    const arquivo = new File([blob], nome, { type: blob.type || "application/octet-stream" });
    if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [arquivo] })) {
      try { await navigator.share({ files: [arquivo], title: titulo ?? nome }); return; }
      catch (e) { if (cancelou(e)) return; }
    }
  }
  baixarPorLink(blob, nome);
}
