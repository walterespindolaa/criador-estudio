import { supabase } from "@/integrations/supabase/client";

/* ENTRAR COM A APPLE NO APP DO IPHONE (Walter, 26/11/2026). O iPhone mostra a
   folha da Apple (plugin do próprio app, ios/App/App/EntrarComApple.swift), que
   devolve um token; o Supabase entra com ele (signInWithIdToken), sem sair do
   app e sem navegador. No Supabase, o provedor Apple precisa estar ligado com o
   identificador do app (br.com.criasocialclub.app) em "Client IDs". */

type RespostaApple = { token: string; nome?: string; sobrenome?: string; email?: string };
type PluginApple = { entrar(o: { nonce: string }): Promise<RespostaApple> };
const plugin: { p?: PluginApple } = {};

function nonceAleatorio(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

async function sha256(texto: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(h), (x) => x.toString(16).padStart(2, "0")).join("");
}

export type ResultadoApple = { ok: boolean; cancelado: boolean; erro?: string };

export async function entrarComAppleNoApp(): Promise<ResultadoApple> {
  const bruto = nonceAleatorio();
  let r: RespostaApple;
  try {
    const { registerPlugin } = await import("@capacitor/core");
    // Registra uma vez só. Fica guardado num objeto, nunca devolvido numa
    // promessa (o Proxy do Capacitor responde a ".then" como se fosse um
    // método do iPhone).
    plugin.p ??= registerPlugin<PluginApple>("EntrarComApple");
    r = await plugin.p.entrar({ nonce: await sha256(bruto) });
  } catch (e) {
    const msg = (e as { message?: string; code?: string })?.code || (e as Error)?.message || "";
    if (!/cancel/i.test(msg)) console.warn("[entrar-com-apple]", msg);
    return { ok: false, cancelado: /cancel/i.test(msg) };
  }

  const { data, error } = await supabase.auth.signInWithIdToken({ provider: "apple", token: r.token, nonce: bruto });
  if (error) return { ok: false, cancelado: false, erro: error.message };

  // A Apple só manda o nome na primeira vez. Guarda se a conta ainda não tem.
  const nome = [r.nome, r.sobrenome].filter(Boolean).join(" ").trim();
  if (nome && !data.user?.user_metadata?.name) {
    await supabase.auth.updateUser({ data: { name: nome, full_name: nome } });
  }
  /* Walter, 29/12/2026: a conta criada com a Apple nascia chamada "Criador". O
     perfil é criado pelo banco na hora do cadastro (handle_new_user), antes de
     o nome da Apple chegar, e fica com o padrão. Aqui o nome de verdade entra no
     perfil, mas só por cima do padrão: nome que a pessoa já escolheu não muda.
     Se falhar, o onboarding ainda preenche pelos metadados. */
  if (nome && data.user?.id) {
    try { await supabase.from("profiles").update({ name: nome }).eq("id", data.user.id).eq("name", "Criador"); } catch { /* segue */ }
  }
  return { ok: true, cancelado: false };
}
