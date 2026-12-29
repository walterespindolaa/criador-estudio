/* ═══════════════════════════════════════════════════════════════════════════
   SALVAR O VÍDEO DO PROMPTER NO APP DE LOJA (Walter, 29/12/2026: validar o
   Prompter inteiro).

   No app do Android o WebView não tem "compartilhar" do navegador nem
   download por link: o vídeo gravado ficava pronto e nenhum botão salvava.
   O `salvarArquivo` (src/lib/salvarArquivo.ts) resolve pra PDF e imagem, mas
   manda o arquivo inteiro de uma vez pra parte nativa, em texto. Um vídeo de
   200 MB viraria um texto de 270 MB na memória e derrubaria o app.

   Aqui o vídeo é gravado no aparelho em FATIAS (primeira com writeFile, o
   resto com appendFile) e só então abre a folha de compartilhar nativa, que
   recebe o caminho do arquivo. Memória usada: uma fatia por vez.
   ═══════════════════════════════════════════════════════════════════════════ */
import { dentroDoAppDeLoja } from "@/lib/salvarArquivo";
import { fatias } from "./prompterLogica";

export { dentroDoAppDeLoja };

type Fs = {
  writeFile(o: { path: string; data: string; directory: string }): Promise<{ uri: string }>;
  appendFile(o: { path: string; data: string; directory: string }): Promise<void>;
  deleteFile?(o: { path: string; directory: string }): Promise<void>;
};
type Sh = { share(o: { title?: string; files?: string[]; dialogTitle?: string }): Promise<unknown> };

function emBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const cancelou = (e: unknown) =>
  (e as { name?: string })?.name === "AbortError" || /cancel/i.test(String((e as { message?: string })?.message ?? ""));

/** Grava o vídeo no aparelho em fatias e abre o compartilhar nativo.
 *  Devolve "ok", "cancelou" (a pessoa fechou a folha) ou lança o erro. */
export async function salvarVideoNativo(
  blob: Blob, nome: string, aoAndar?: (fracao: number) => void,
  /** só pra teste: aparelho de mentira e fatia pequena */
  plugins?: { Filesystem: Fs; Share: Sh; fatia?: number },
): Promise<"ok" | "cancelou"> {
  let Filesystem: Fs, Share: Sh;
  if (plugins) ({ Filesystem, Share } = plugins);
  else {
    const [fs, sh] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
    Filesystem = fs.Filesystem as unknown as Fs;
    Share = sh.Share as unknown as Sh;
  }
  const partes = fatias(blob.size, plugins?.fatia);
  if (!partes.length) throw new Error("vídeo vazio");
  let uri = "";
  for (let i = 0; i < partes.length; i++) {
    const [ini, fim] = partes[i];
    const data = await emBase64(blob.slice(ini, fim));
    if (i === 0) ({ uri } = await Filesystem.writeFile({ path: nome, data, directory: "CACHE" }));
    else await Filesystem.appendFile({ path: nome, data, directory: "CACHE" });
    aoAndar?.((i + 1) / partes.length);
  }
  try {
    await Share.share({ title: nome, files: [uri], dialogTitle: "Salvar ou enviar o vídeo" });
    return "ok";
  } catch (e) {
    if (cancelou(e)) return "cancelou";
    throw e;
  }
}
