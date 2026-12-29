import { describe, it, expect } from "vitest";
import { salvarVideoNativo } from "./salvarVideoNativo";

/* Aparelho de mentira: junta as fatias como o app de loja faz e confere que o
   arquivo final é idêntico ao vídeo. */
function aparelho(falhaAoCompartilhar?: unknown) {
  const partes: string[] = [];
  const chamadas: string[] = [];
  return {
    partes, chamadas,
    plugins: {
      Filesystem: {
        async writeFile(o: { path: string; data: string; directory: string }) { chamadas.push("write"); partes.length = 0; partes.push(o.data); return { uri: "file:///cache/" + o.path }; },
        async appendFile(o: { data: string }) { chamadas.push("append"); partes.push(o.data); },
      },
      Share: {
        async share(o: { files?: string[] }) { chamadas.push("share:" + (o.files ?? []).join(",")); if (falhaAoCompartilhar) throw falhaAoCompartilhar; },
      },
    },
  };
}
const deBase64 = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

describe("salvar o vídeo no app de loja, em fatias", () => {
  it("vídeo maior que uma fatia: escreve a primeira, acrescenta o resto e o arquivo sai igual", async () => {
    const FATIA = 3 * 1000;
    const bytes = new Uint8Array(FATIA * 2 + 1001);
    for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + 7) % 256;
    const ap = aparelho();
    const andou: number[] = [];
    const r = await salvarVideoNativo(new Blob([bytes], { type: "video/mp4" }), "v.mp4", (f) => andou.push(f), { ...ap.plugins, fatia: FATIA });
    expect(r).toBe("ok");
    expect(ap.chamadas).toEqual(["write", "append", "append", "share:file:///cache/v.mp4"]);
    const juntado = new Uint8Array(bytes.length);
    let o = 0;
    for (const p of ap.partes) { const b = deBase64(p); juntado.set(b, o); o += b.length; }
    expect(o).toBe(bytes.length);
    expect(juntado.every((v, i) => v === bytes[i])).toBe(true);
    expect(andou[andou.length - 1]).toBe(1);
  });
  it("fechar a folha de compartilhar não é erro", async () => {
    const ap = aparelho(Object.assign(new Error("Share canceled"), { name: "Error" }));
    expect(await salvarVideoNativo(new Blob(["abc"]), "v.mp4", undefined, ap.plugins)).toBe("cancelou");
  });
  it("erro de verdade sobe pra quem chamou; vídeo vazio nem tenta", async () => {
    const ap = aparelho(new Error("disco cheio"));
    await expect(salvarVideoNativo(new Blob(["abc"]), "v.mp4", undefined, ap.plugins)).rejects.toThrow("disco cheio");
    await expect(salvarVideoNativo(new Blob([]), "v.mp4", undefined, aparelho().plugins)).rejects.toThrow();
  });
});
