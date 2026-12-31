import { useCallback, useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FICHAS_NICHO, SEGMENTOS } from "@/modules/figurinhas/nichos/catalogo";
import { PREFS_VAZIAS, alternar, comRecente, limparPrefs, type PrefsNicho } from "@/modules/figurinhas/nichos/preferencias";

/* PREFERÊNCIAS DAS FIGURINHAS POR NICHO, POR USUÁRIO (Walter, 31/12/2026: "a pessoa
   quando entrar pode organizar a ordem e/ou favoritar... A ordem e os fixados ficam
   salvos por usuário").
   Atalho assumido: fica no aparelho (localStorage), com uma chave por usuário, e não
   numa tabela. Motivo: o pedido não podia mexer no banco nesta leva, e as favoritas
   das outras figurinhas já moram no aparelho. O custo é não acompanhar a pessoa entre
   celular e computador; a troca por uma tabela é só neste arquivo (ler e gravar). */
const BASE = "cria:figurinhas:nichos:v1";
const EVENTO = "cria:figurinhas:nichos";
const K_DONO = `${BASE}:dono`;

const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* modo privado: vale só nesta visita */ } };

let dono = ler(K_DONO) ?? "local";
const cache = new Map<string, { bruto: string | null; prefs: PrefsNicho }>();
const IDS_FIG = FICHAS_NICHO.map((f) => f.id), IDS_SEG = SEGMENTOS.map((s) => s.id);

function atual(): PrefsNicho {
  const chave = `${BASE}:${dono}`, bruto = ler(chave), ja = cache.get(chave);
  // mesma referência enquanto nada mudou, senão o useSyncExternalStore redesenha sem parar
  if (ja && ja.bruto === bruto) return ja.prefs;
  let prefs = PREFS_VAZIAS;
  try { if (bruto) prefs = limparPrefs(JSON.parse(bruto), IDS_FIG, IDS_SEG); } catch { /* guardado quebrado: começa do zero */ }
  cache.set(chave, { bruto, prefs });
  return prefs;
}
function salvar(p: PrefsNicho) {
  gravar(`${BASE}:${dono}`, JSON.stringify(p));
  window.dispatchEvent(new Event(EVENTO));
}
function assinar(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => { window.removeEventListener(EVENTO, avisar); window.removeEventListener("storage", avisar); };
}
function trocarDono(uid: string | null) {
  const novo = uid ?? "local";
  if (novo === dono) return;
  // primeira vez logado neste aparelho: o que a pessoa organizou antes de entrar vai junto
  if (uid && !ler(`${BASE}:${uid}`)) { const solto = ler(`${BASE}:local`); if (solto) gravar(`${BASE}:${uid}`, solto); }
  dono = novo;
  gravar(K_DONO, novo);
  window.dispatchEvent(new Event(EVENTO));
}

export interface PrefsNichoApi {
  prefs: PrefsNicho;
  alternarFavorita: (id: string) => void;
  /** marca como usada agora (entra em Recentes) */
  usar: (id: string) => void;
  alternarFixo: (seg: string) => void;
  alternarOculto: (seg: string) => void;
  ordenar: (ordem: string[]) => void;
  /** volta pra ordem automática: nicho do perfil, Geral e o resto; mostra todos e tira os fixados */
  ordemAutomatica: () => void;
  setMinhaCor: (v: boolean) => void;
  /** liga ou desliga a borda branca de adesivo nas pintadas */
  setBorda: (v: boolean) => void;
}

export function usePrefsNicho(): PrefsNichoApi {
  const prefs = useSyncExternalStore(assinar, atual, () => PREFS_VAZIAS);
  useEffect(() => {
    let vivo = true;
    void supabase.auth.getSession().then(({ data }) => { if (vivo) trocarDono(data.session?.user.id ?? null); });
    const { data } = supabase.auth.onAuthStateChange((_e, sessao) => trocarDono(sessao?.user.id ?? null));
    return () => { vivo = false; data.subscription.unsubscribe(); };
  }, []);
  const mudar = useCallback((f: (p: PrefsNicho) => PrefsNicho) => salvar(f(atual())), []);
  return {
    prefs,
    alternarFavorita: useCallback((id) => mudar((p) => ({ ...p, favoritas: alternar(p.favoritas, id) })), [mudar]),
    usar: useCallback((id) => mudar((p) => ({ ...p, recentes: comRecente(p.recentes, id) })), [mudar]),
    // fixar um segmento escondido faz ele voltar a aparecer
    alternarFixo: useCallback((seg) => mudar((p) => ({ ...p, fixos: alternar(p.fixos, seg, 50), ocultos: p.ocultos.filter((x) => x !== seg) })), [mudar]),
    alternarOculto: useCallback((seg) => mudar((p) => ({ ...p, ocultos: alternar(p.ocultos, seg, 50), fixos: p.fixos.filter((x) => x !== seg) })), [mudar]),
    ordenar: useCallback((ordem) => mudar((p) => ({ ...p, ordem })), [mudar]),
    ordemAutomatica: useCallback(() => mudar((p) => ({ ...p, ordem: [], fixos: [], ocultos: [] })), [mudar]),
    setMinhaCor: useCallback((v) => mudar((p) => ({ ...p, minhaCor: v })), [mudar]),
    setBorda: useCallback((v) => mudar((p) => ({ ...p, borda: v })), [mudar]),
  };
}
