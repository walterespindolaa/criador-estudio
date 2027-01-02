import { supabase } from "@/integrations/supabase/client";

/* ═══════════════════════════════════════════════════════════════════════════
   FILA DE MUDANÇAS SEM INTERNET (Walter, 29/11/2026, plano do app, fase 4;
   decisão: "se o mesmo item mudou em dois aparelhos, vale a mudança mais
   recente e o app avisa").

   Antes, a mudança feita sem rede ficava só na memória da aba (react-query):
   fechou o app, perdeu. Agora editar post, tarefa e roteiro sem internet grava
   a mudança no aparelho (localStorage, é pouca coisa) e ela sobe sozinha quando
   a conexão volta (components/pwa/OfflineBanner).

   CONFLITO: cada mudança guarda o updated_at que a linha tinha quando a pessoa
   editou (base) e a hora da edição (em). Na hora de subir:
     · a linha não mudou no servidor desde a base → sobe;
     · mudou em outro aparelho ANTES desta edição → sobe (esta é a mais recente)
       e avisa que a outra foi substituída;
     · mudou DEPOIS desta edição → fica a do servidor e avisa que esta não entrou.
   A ideia anotada sem internet no app de loja tem fila própria (lib/filaOffline,
   ramo do app); esta é a das edições.
   ═══════════════════════════════════════════════════════════════════════════ */

export type TabelaDaFila = "posts" | "tasks" | "capture_scripts";

export type Mudanca = {
  tabela: TabelaDaFila;
  linha: string;
  patch: Record<string, unknown>;
  /** updated_at da linha quando a pessoa editou (do que estava na tela). */
  base: string | null;
  /** Quando a pessoa fez a última edição desta linha (ISO). */
  em: string;
  /** Nome curto pra o aviso ("o post Receita de bolo"). */
  rotulo: string;
  /** Mudança que passa por função do banco (ex.: parceiro_marcar), em vez de
   *  update direto. O conflito continua pelo updated_at da linha. */
  rpc?: { nome: string; args: Record<string, unknown> };
  usuario: string;
};

export type ResultadoDaSubida = {
  subiram: number;
  substituiuOutro: string[];
  ficouOutro: string[];
  restam: number;
};

const CHAVE = "cria-fila-mudancas";
const EVENTO = "cria:fila-mudancas";

function ler(): Mudanca[] {
  try { return JSON.parse(localStorage.getItem(CHAVE) || "[]") as Mudanca[]; } catch { return []; }
}

function gravar(fila: Mudanca[]) {
  try {
    if (fila.length) localStorage.setItem(CHAVE, JSON.stringify(fila));
    else localStorage.removeItem(CHAVE);
  } catch { /* armazenamento cheio: segue na memória do react-query */ }
  try { window.dispatchEvent(new Event(EVENTO)); } catch { /* sem janela */ }
}

export function semRede(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Erro de rede (caiu no meio do envio), não erro do banco. */
export function ehFalhaDeRede(e: unknown): boolean {
  const m = (e as { message?: string })?.message ?? String(e ?? "");
  return /failed to fetch|load failed|network ?error|networkerror|internet|offline|fetch failed/i.test(m);
}

export function mudancasNaFila(usuario?: string | null): number {
  const fila = ler();
  return usuario ? fila.filter((m) => m.usuario === usuario).length : fila.length;
}

export function ouvirFila(f: () => void): () => void {
  window.addEventListener(EVENTO, f);
  const doOutraAba = (e: StorageEvent) => { if (e.key === CHAVE) f(); };
  window.addEventListener("storage", doOutraAba);
  return () => { window.removeEventListener(EVENTO, f); window.removeEventListener("storage", doOutraAba); };
}

/** Guarda a mudança. Duas edições da mesma linha viram uma (base da primeira). */
export function guardarMudanca(m: Omit<Mudanca, "em">): void {
  const fila = ler();
  const agora = new Date().toISOString();
  const i = fila.findIndex((x) => x.tabela === m.tabela && x.linha === m.linha && x.usuario === m.usuario && x.rpc?.nome === m.rpc?.nome);
  if (i >= 0) fila[i] = { ...fila[i], patch: { ...fila[i].patch, ...m.patch }, rpc: m.rpc ?? fila[i].rpc, em: agora, rotulo: m.rotulo || fila[i].rotulo };
  else fila.push({ ...m, em: agora });
  gravar(fila);
}

/**
 * Tenta gravar já; sem rede (ou se a rede cair no meio), guarda na fila.
 * Devolve true quando gravou no servidor, false quando ficou guardada.
 */
export async function gravarOuGuardar(m: Omit<Mudanca, "em" | "usuario">, executar: () => Promise<void>): Promise<boolean> {
  // Dono da fila = quem está logado (a sessão fica no aparelho, funciona sem rede).
  const guardar = async () => {
    const { data } = await supabase.auth.getSession();
    const usuario = data.session?.user.id;
    if (!usuario) throw new Error("Sem sessão: não dá pra guardar a mudança.");
    guardarMudanca({ ...m, usuario });
  };
  /* NÃO confia no navigator.onLine (Walter, 02/01/2027: a Gabriela criava post,
     via "Post criado!" e o post não aparecia). No Chrome do Mac o aparelho dizia
     "sem rede" com a internet funcionando; a mudança ia calada pra fila e nunca
     subia, porque a subida fazia a mesma pergunta. Agora tenta gravar sempre:
     sem rede de verdade o pedido falha na hora e só aí a mudança é guardada. */
  try {
    await executar();
    return true;
  } catch (e) {
    if (!ehFalhaDeRede(e)) throw e;
    await guardar();
    return false;
  }
}

/** A linha como está na tela (cache do react-query), pra base e rótulo. */
export function linhaNoCache<T extends { id?: string }>(
  dados: Array<[unknown, unknown]>,
  id: string,
): T | null {
  for (const [, d] of dados) {
    const lista = Array.isArray(d) ? d : (d as { pages?: unknown[][] } | undefined)?.pages?.flat();
    const achou = (lista as T[] | undefined)?.find((x) => x?.id === id);
    if (achou) return achou;
  }
  return null;
}

type Tabela = {
  select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: { updated_at?: string | null } | null; error: unknown }> } };
  update: (v: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: unknown }> };
};
const tabela = (t: TabelaDaFila) => (supabase.from as unknown as (t: string) => Tabela)(t);

const ms = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);

/** Sobe o que está guardado deste usuário, uma linha por vez. */
export async function subirFila(usuario: string): Promise<ResultadoDaSubida> {
  const res: ResultadoDaSubida = { subiram: 0, substituiuOutro: [], ficouOutro: [], restam: 0 };
  const todas = ler();
  const minhas = todas.filter((m) => m.usuario === usuario);
  // Sem conferir navigator.onLine (02/01/2027, ver gravarOuGuardar): sem rede de
  // verdade cada pedido falha e a mudança volta pra fila logo abaixo.
  if (!minhas.length) { res.restam = 0; return res; }
  const sobra: Mudanca[] = todas.filter((m) => m.usuario !== usuario);

  for (const m of minhas) {
    try {
      const { data, error } = await tabela(m.tabela).select("updated_at").eq("id", m.linha).maybeSingle();
      if (error) throw error;
      if (!data) continue; // a linha foi apagada em outro lugar: nada a subir
      const doServidor = ms(data.updated_at);
      const mudouLaFora = m.base !== null && doServidor > ms(m.base) + 1000;
      if (mudouLaFora && doServidor > ms(m.em)) {
        // O outro aparelho mexeu DEPOIS desta edição: vale a de lá.
        res.ficouOutro.push(m.rotulo);
        continue;
      }
      const { error: e2 } = m.rpc
        ? await (supabase.rpc as unknown as (f: string, a: Record<string, unknown>) => Promise<{ error: unknown }>)(m.rpc.nome, m.rpc.args)
        : await tabela(m.tabela).update({ ...m.patch, updated_at: new Date().toISOString() }).eq("id", m.linha);
      if (e2) throw e2;
      res.subiram++;
      if (mudouLaFora) res.substituiuOutro.push(m.rotulo);
    } catch (e) {
      if (ehFalhaDeRede(e)) sobra.push(m);
      // Erro do banco (sem permissão, coluna que não existe): sai da fila pra
      // não travar as outras pra sempre.
      else console.warn("[fila-mudancas] recusada pelo banco:", m.tabela, e);
    }
  }
  gravar(sobra);
  res.restam = sobra.filter((m) => m.usuario === usuario).length;
  return res;
}
