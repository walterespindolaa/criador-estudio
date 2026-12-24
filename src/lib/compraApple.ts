import { supabase } from "@/integrations/supabase/client";
import { ehAppNativo, plataformaDoApp } from "@/lib/nativo";
import type { PlanId } from "@/lib/plans";

/* ASSINATURA PELA APPLE NO APP DO IPHONE (Walter, 26/11/2026: "Sim, pela
   Apple"). O site e o PWA seguem no Stripe; o Android vai pela Google Play
   (ainda não feito). Aqui: produtos, compra e "Restaurar compras" pelo plugin
   ios/App/App/CompraApple.swift, e o recibo assinado vai pra função
   apple-assinatura, que confere com a Apple e libera o plano na conta.

   Os produtos são criados pelo Walter no App Store Connect com estes ids.
   Sem eles, a tela avisa que a assinatura pelo iPhone ainda não abriu. */
export const PRODUTO_APPLE: Partial<Record<PlanId, string>> = {
  essencial: "br.com.criasocialclub.app.essencial.mensal",
  pro: "br.com.criasocialclub.app.pro.mensal",
  studio: "br.com.criasocialclub.app.studio.mensal",
};

export function assinaturaPelaApple(): boolean {
  return ehAppNativo() && plataformaDoApp() === "ios";
}

export type ProdutoApple = {
  id: string; nome: string; preco: string; valor: number; periodo?: string;
  introDireito?: boolean; introPeriodo?: string; introGratis?: boolean;
};
type Estado = { estado: "comprado" | "pendente" | "cancelado"; jws?: string; produto?: string };
type PluginCompra = {
  produtos(o: { ids: string[] }): Promise<{ produtos: ProdutoApple[] }>;
  comprar(o: { id: string; conta: string }): Promise<Estado>;
  restaurar(): Promise<{ recibos: string[] }>;
  addListener(ev: "compra", fn: (d: { jws: string; produto: string }) => void): Promise<{ remove: () => Promise<void> }>;
};

const guardado: { p?: PluginCompra } = {};
async function plugin(): Promise<PluginCompra> {
  const { registerPlugin } = await import("@capacitor/core");
  guardado.p ??= registerPlugin<PluginCompra>("CompraApple");
  return guardado.p;
}

export async function produtosApple(): Promise<ProdutoApple[]> {
  const p = await plugin();
  const r = await p.produtos({ ids: Object.values(PRODUTO_APPLE).filter(Boolean) as string[] });
  return r.produtos ?? [];
}

/* Manda o recibo pro servidor, que confere a assinatura da Apple e grava. */
export async function confirmarNoServidor(jws: string): Promise<{ ok: boolean; plano?: string; erro?: string }> {
  const { data, error } = await supabase.functions.invoke("apple-assinatura", { body: { recibo: jws } });
  if (error) return { ok: false, erro: error.message };
  const d = data as { ok?: boolean; plano?: string; erro?: string } | null;
  return { ok: !!d?.ok, plano: d?.plano, erro: d?.erro };
}

/* `conta` é o id da conta que recebe o plano (a própria pessoa ou o Meu perfil). */
export async function comprarPelaApple(plano: PlanId, conta: string): Promise<"ok" | "pendente" | "cancelado"> {
  const id = PRODUTO_APPLE[plano];
  if (!id) throw new Error("Esse plano ainda não está disponível pelo iPhone.");
  const p = await plugin();
  const r = await p.comprar({ id, conta });
  if (r.estado !== "comprado" || !r.jws) return r.estado === "pendente" ? "pendente" : "cancelado";
  const c = await confirmarNoServidor(r.jws);
  if (!c.ok) throw new Error(c.erro || "A compra foi feita, mas o Cria não conseguiu confirmar. Toque em Restaurar compras.");
  return "ok";
}

export async function restaurarComprasApple(): Promise<number> {
  const p = await plugin();
  const { recibos } = await p.restaurar();
  let ok = 0;
  for (const jws of recibos ?? []) if ((await confirmarNoServidor(jws)).ok) ok++;
  return ok;
}

/* Compra que chega depois (renovação, Pedir para Comprar). */
export async function ouvirComprasApple(fn: () => void): Promise<() => void> {
  const p = await plugin();
  const h = await p.addListener("compra", ({ jws }) => { void confirmarNoServidor(jws).then((c) => { if (c.ok) fn(); }); });
  return () => { void h.remove(); };
}
