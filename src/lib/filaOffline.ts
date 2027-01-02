import { supabase } from "@/integrations/supabase/client";

/* IDEIA SEM INTERNET (Walter, 26/11/2026, item 9 aprovado). No app de loja a
   pessoa anota a ideia no metrô, sem sinal: a ideia fica guardada no celular
   e sobe sozinha quando a internet volta (components/nativo/SobeFilaOffline).
   Fica no armazenamento do próprio app, só do aparelho. */

const CHAVE = "cria-fila-offline";

export type IdeiaNaFila = {
  conta: string;
  titulo: string;
  notas: string | null;
  pilarId: string | null;
  pastaId: string | null;
  em: number;
};

function ler(): IdeiaNaFila[] {
  try { return JSON.parse(localStorage.getItem(CHAVE) || "[]") as IdeiaNaFila[]; } catch { return []; }
}
function gravar(fila: IdeiaNaFila[]) {
  try { localStorage.setItem(CHAVE, JSON.stringify(fila)); } catch { /* armazenamento cheio */ }
}

export function semInternet(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/* Erro de rede (caiu no meio do envio), não erro do banco. */
export function ehErroDeRede(e: unknown): boolean {
  const m = (e as { message?: string })?.message ?? String(e ?? "");
  return /failed to fetch|load failed|network|internet|offline/i.test(m);
}

export function guardarIdeia(item: Omit<IdeiaNaFila, "em">): void {
  gravar([...ler(), { ...item, em: Date.now() }]);
}

export function ideiasNaFila(): number {
  return ler().length;
}

/* Sobe o que está guardado, uma por vez. O que falhar por rede fica pra
   próxima; o que o banco recusar sai da fila pra não travar as outras.
   Devolve quantas subiram. */
export async function subirFila(): Promise<number> {
  const fila = ler();
  // Não pergunta ao navigator.onLine (Walter, 02/01/2027): ele erra e a fila
  // ficava parada. Sem rede de verdade o envio falha e a ideia continua guardada.
  if (!fila.length) return 0;
  const sobra: IdeiaNaFila[] = [];
  let subiram = 0;
  for (const item of fila) {
    const { error } = await (supabase.from("ideas") as unknown as {
      insert: (v: Record<string, unknown>) => Promise<{ error: unknown }>;
    }).insert({
      user_id: item.conta,
      title: item.titulo,
      notes: item.notas,
      pillar_id: item.pilarId,
      folder_id: item.pastaId,
    });
    if (!error) subiram++;
    else if (ehErroDeRede(error)) sobra.push(item);
    else console.warn("[fila-offline] ideia recusada pelo banco:", error);
  }
  gravar(sobra);
  return subiram;
}
