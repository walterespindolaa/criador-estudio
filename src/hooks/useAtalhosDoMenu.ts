import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { limparAtalhos, type PerfilAtalhos } from "@/lib/atalhosDoMenu";

/* ONDE A ESCOLHA DOS ATALHOS FICA (Walter, 29/12/2026). Primeiro no aparelho
   (a bolinha muda na hora, com ou sem internet) e depois na tabela
   menu_atalhos, pra seguir a pessoa no outro celular e no computador. A tabela
   nasce na migration 20261229000400_atalhos_do_menu.sql; enquanto ela não
   existir no banco, tudo aqui continua funcionando só com o aparelho e a
   escolha sobe sozinha na primeira vez que a tabela responder. */

// Tabela nova passa pelo cast (types.ts é travado).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbFrom = (t: string) => (supabase as any).from(t);

const PREFIXO = "cria_atalhos_menu_v1";
// Último usuário visto neste aparelho: deixa a lista certa aparecer já no
// primeiro quadro, antes de a sessão responder (senão piscava o automático).
const CHAVE_DONO = `${PREFIXO}_dono`;
const EVENTO = "cria:atalhos-do-menu";

/** `pendente`: mudou no aparelho e ainda não subiu pro banco. */
type Guardado = { itens: string[] | null; pendente: boolean };
const VAZIO: Guardado = { itens: null, pendente: false };

const chave = (uid: string | null, perfil: PerfilAtalhos) => `${PREFIXO}:${uid ?? "local"}:${perfil}`;
const lerCru = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
function interpretar(cru: string | null): Guardado {
  if (!cru) return VAZIO;
  try {
    const v = JSON.parse(cru) as { itens?: unknown; pendente?: unknown };
    return { itens: v.itens === null || v.itens === undefined ? null : limparAtalhos(v.itens), pendente: v.pendente === true };
  } catch { return VAZIO; }
}
function gravar(k: string, g: Guardado) {
  try { localStorage.setItem(k, JSON.stringify(g)); } catch { /* aparelho sem espaço: vale só nesta sessão */ }
  window.dispatchEvent(new Event(EVENTO));
}
const assinar = (avisar: () => void) => {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => { window.removeEventListener(EVENTO, avisar); window.removeEventListener("storage", avisar); };
};

/** Sobe a escolha. Automático apaga a linha. Devolve se deu certo. */
async function enviar(uid: string, perfil: PerfilAtalhos, itens: string[] | null): Promise<boolean> {
  try {
    const { error } = itens === null
      ? await sbFrom("menu_atalhos").delete().eq("user_id", uid).eq("perfil", perfil)
      : await sbFrom("menu_atalhos").upsert({ user_id: uid, perfil, itens, updated_at: new Date().toISOString() }, { onConflict: "user_id,perfil" });
    return !error;
  } catch { return false; }
}
async function subirSeIgual(uid: string, perfil: PerfilAtalhos, itens: string[] | null) {
  if (!(await enviar(uid, perfil, itens))) return;
  // Só tira o "pendente" se a pessoa não mexeu de novo enquanto subia.
  const k = chave(uid, perfil);
  const agora = interpretar(lerCru(k));
  if (JSON.stringify(agora.itens) === JSON.stringify(itens)) gravar(k, { itens, pendente: false });
}

// O menu do celular e o do computador moram juntos na tela: um só busca.
const jaBuscou = new Set<string>();

/**
 * Lista de atalhos da pessoa neste perfil. `lista` nula = automático.
 * `ativo`: só conversa com o banco quando o menu está à vista.
 */
export function useAtalhosDoMenu(perfil: PerfilAtalhos, ativo = true) {
  const [uid, setUid] = useState<string | null>(() => lerCru(CHAVE_DONO));
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const id = data.session?.user?.id ?? null;
        if (!vivo) return;
        setUid(id);
        try { if (id) localStorage.setItem(CHAVE_DONO, id); else localStorage.removeItem(CHAVE_DONO); } catch { /* noop */ }
      } catch { /* sem sessão à mão (teste, página pública): fica só no aparelho */ }
    })();
    return () => { vivo = false; };
  }, []);

  const k = chave(uid, perfil);
  const cru = useSyncExternalStore(assinar, () => lerCru(k), () => null);
  const guardado = useMemo(() => interpretar(cru), [cru]);

  useEffect(() => {
    if (!ativo || !uid || jaBuscou.has(k)) return;
    jaBuscou.add(k);
    (async () => {
      try {
        const { data, error } = await sbFrom("menu_atalhos").select("itens").eq("user_id", uid).eq("perfil", perfil).maybeSingle();
        // Tabela ainda não existe ou sem internet: tenta de novo na próxima vez que o menu abrir.
        if (error) { jaBuscou.delete(k); return; }
        const local = interpretar(lerCru(k));
        // O que a pessoa mexeu aqui e não subiu ganha do banco (é o mais novo dela).
        if (local.pendente) { await subirSeIgual(uid, perfil, local.itens); return; }
        const doBanco = data ? limparAtalhos((data as { itens: unknown }).itens) : null;
        if (JSON.stringify(doBanco) !== JSON.stringify(local.itens)) gravar(k, { itens: doBanco, pendente: false });
      } catch { jaBuscou.delete(k); }
    })();
  }, [ativo, uid, k, perfil]);

  const salvar = useCallback((itens: string[] | null) => {
    const limpo = itens === null ? null : limparAtalhos(itens);
    gravar(k, { itens: limpo, pendente: true });
    if (uid) void subirSeIgual(uid, perfil, limpo);
  }, [k, uid, perfil]);

  return { lista: guardado.itens, salvar };
}
