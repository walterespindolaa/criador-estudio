import { supabase } from "@/integrations/supabase/client";
import { ehAppNativo, plataformaDoApp } from "@/lib/nativo";
import type { PlanId } from "@/lib/plans";

/* ASSINATURA PELA GOOGLE PLAY NO APP DO ANDROID (Walter, 24/12/2026: "quero ja
   avancar no google play"). Espelho do lib/compraApple: produtos, compra e
   "Restaurar compras" pelo plugin android/.../CompraGooglePlugin.java, e o token
   da compra vai pra função google-assinatura, que confere com a Google, confirma
   a compra e libera o plano na conta.

   Os produtos são criados pelo Walter na Play Console (Monetizar > Assinaturas)
   com estes ids e um plano base mensal com renovação automática. */
export const PRODUTO_GOOGLE: Partial<Record<PlanId, string>> = {
  essencial: "br.com.criasocialclub.app.essencial.mensal",
  pro: "br.com.criasocialclub.app.pro.mensal",
  studio: "br.com.criasocialclub.app.studio.mensal",
};

/* Chave geral: com false, o Android volta pro jeito antigo (planos à mostra,
   "assinatura pelo site", nenhum botão compra). Serve pra mandar uma versão pra
   loja antes dos produtos existirem na Play Console. */
export const COMPRA_GOOGLE_LIGADA = true;

export function assinaturaPelaGoogle(): boolean {
  return COMPRA_GOOGLE_LIGADA && ehAppNativo() && plataformaDoApp() === "android";
}

export type ProdutoGoogle = { id: string; nome: string; preco: string; valor: number; periodo?: string };
type Estado = { estado: "comprado" | "pendente" | "cancelado" | "ja_tem"; token?: string; produto?: string };
type CompraFeita = { token: string; produto: string };
type PluginCompra = {
  produtos(o: { ids: string[] }): Promise<{ produtos: ProdutoGoogle[] }>;
  comprar(o: { id: string; conta: string }): Promise<Estado>;
  restaurar(): Promise<{ compras: CompraFeita[] }>;
  addListener(ev: "compra", fn: (d: CompraFeita) => void): Promise<{ remove: () => Promise<void> }>;
};

const guardado: { p?: PluginCompra } = {};
async function plugin(): Promise<PluginCompra> {
  const { registerPlugin } = await import("@capacitor/core");
  guardado.p ??= registerPlugin<PluginCompra>("CompraGoogle");
  return guardado.p;
}

export async function produtosGoogle(): Promise<ProdutoGoogle[]> {
  const p = await plugin();
  const r = await p.produtos({ ids: Object.values(PRODUTO_GOOGLE).filter(Boolean) as string[] });
  return r.produtos ?? [];
}

export async function confirmarNoServidorGoogle(c: CompraFeita): Promise<{ ok: boolean; plano?: string; erro?: string }> {
  const { data, error } = await supabase.functions.invoke("google-assinatura", { body: { token: c.token, produto: c.produto } });
  if (error) return { ok: false, erro: error.message };
  const d = data as { ok?: boolean; plano?: string; erro?: string } | null;
  return { ok: !!d?.ok, plano: d?.plano, erro: d?.erro };
}

/* `conta` é o id da conta que recebe o plano (a própria pessoa ou o Meu perfil). */
export async function comprarPelaGoogle(plano: PlanId, conta: string): Promise<"ok" | "pendente" | "cancelado"> {
  const id = PRODUTO_GOOGLE[plano];
  if (!id) throw new Error("Esse plano ainda não está disponível pelo Android.");
  const p = await plugin();
  // O plugin só compra o que já listou (precisa dos detalhes da Google).
  await p.produtos({ ids: [id] });
  const r = await p.comprar({ id, conta });
  if (r.estado === "ja_tem") {
    // Já assina nesta conta Google: confirma o que existe em vez de cobrar de novo.
    return (await restaurarComprasGoogle()) > 0 ? "ok" : "cancelado";
  }
  if (r.estado !== "comprado" || !r.token || !r.produto) return r.estado === "pendente" ? "pendente" : "cancelado";
  const c = await confirmarNoServidorGoogle({ token: r.token, produto: r.produto });
  if (!c.ok) throw new Error(c.erro || "A compra foi feita, mas o Cria não conseguiu confirmar. Toque em Restaurar compras.");
  return "ok";
}

export async function restaurarComprasGoogle(): Promise<number> {
  const p = await plugin();
  const { compras } = await p.restaurar();
  let ok = 0;
  for (const c of compras ?? []) if ((await confirmarNoServidorGoogle(c)).ok) ok++;
  return ok;
}

/* Compra que chega depois (pagamento pendente que foi aprovado). */
export async function ouvirComprasGoogle(fn: () => void): Promise<() => void> {
  const p = await plugin();
  const h = await p.addListener("compra", (c) => { void confirmarNoServidorGoogle(c).then((r) => { if (r.ok) fn(); }); });
  return () => { void h.remove(); };
}

/* Onde a pessoa cancela ou troca o cartão (a Google exige o caminho no app). */
export function linkGerenciarGoogle(produto?: string): string {
  const base = "https://play.google.com/store/account/subscriptions?package=br.com.criasocialclub.app";
  return produto ? `${base}&sku=${encodeURIComponent(produto)}` : base;
}
