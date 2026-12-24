import { ehAppNativo, plataformaDoApp } from "@/lib/nativo";

/* ENVIO EM SEGUNDO PLANO NO APP DO IPHONE (26/11/2026). Pede ao iPhone pra
   continuar rodando enquanto o vídeo sobe (ios/App/App/SegundoPlano.swift).
   No Android o app segue rodando ao sair da tela; no site não faz nada. */
type PluginSegundoPlano = { comecar(): Promise<{ id: string }>; terminar(o: { id: string }): Promise<void> };
const guardado: { p?: PluginSegundoPlano } = {};

export async function comSegundoPlano<T>(tarefa: () => Promise<T>): Promise<T> {
  if (!ehAppNativo() || plataformaDoApp() !== "ios") return tarefa();
  let id: string | null = null;
  try {
    const { registerPlugin } = await import("@capacitor/core");
    guardado.p ??= registerPlugin<PluginSegundoPlano>("SegundoPlano");
    id = (await guardado.p.comecar()).id;
  } catch { /* sem plugin: segue sem o tempo extra */ }
  try {
    return await tarefa();
  } finally {
    if (id && guardado.p) void guardado.p.terminar({ id }).catch(() => {});
  }
}

/* No app a pessoa sai e volta; mais tentativas espaçadas deixam o envio por
   partes retomar de onde parou em vez de falhar. */
export function esperasDoEnvio(): number[] {
  return ehAppNativo() ? [0, 1000, 3000, 5000, 10000, 20000, 30000, 60000, 60000] : [0, 1000, 3000, 5000];
}
