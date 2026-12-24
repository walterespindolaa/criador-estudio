import { supabase } from "@/integrations/supabase/client";
import { ehAppNativo } from "@/lib/nativo";

// Chave pública VAPID (a privada fica como secret na edge function).
export const VAPID_PUBLIC_KEY = "BCG_t2F6bgQ-oi9xg1kjfYrE4xxZVyMg721K55_gSiI-uXQhlXPcjT8WPmSi6kWzmyJZCr52ZLSm_9l8RYYBkzQ";

const sbFrom = supabase.from.bind(supabase) as unknown as (t: string) => ReturnType<typeof supabase.from>;

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function registerSW(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try { return await navigator.serviceWorker.register("/sw.js"); } catch { return null; }
}

export async function isPushEnabled(): Promise<boolean> {
  // App de loja (27/11/2026): lá os avisos saem do aparelho; "ligado" é a permissão do sistema.
  if (ehAppNativo()) {
    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      return (await LocalNotifications.checkPermissions()).display === "granted";
    } catch { return false; }
  }
  if (!pushSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    return !!sub;
  } catch { return false; }
}

export async function enablePush(userId: string): Promise<{ ok: boolean; reason?: string; detalhe?: string }> {
  if (!pushSupported()) return { ok: false, reason: "unsupported" };
  try {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return { ok: false, reason: "denied" };

    const reg = (await navigator.serviceWorker.getRegistration()) || (await registerSW());
    if (!reg) return { ok: false, reason: "sw" };

    // Não trava pra sempre: espera o SW ativar com timeout de 8s.
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, rej) => setTimeout(() => rej(new Error("sw_timeout")), 8000)),
    ]);

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      });
    }
    const json = sub.toJSON();
    /* O endpoint é único POR APARELHO, não por conta. Quem usa duas contas no
       mesmo celular (a de verdade e uma de teste) esbarrava nisso: a primeira
       conta tomava posse do endpoint, e o upsert da segunda virava um UPDATE
       numa linha de OUTRO dono, que o RLS barra. A tela dizia só "não foi
       possível ativar agora" e a inscrição nunca era gravada.

       Apagar primeiro resolve na raiz: o aparelho passa a pertencer a quem
       acabou de ativar, que é exatamente o que a pessoa pediu ao tocar no
       botão. E como o endpoint é a chave, não sobra lixo.

       PENTE FINO 04/09: o delete direto NÃO funcionava quando a linha era de
       outra conta (o RLS só deixa apagar a própria: 0 linhas, em silêncio) e o
       insert seguinte estourava no UNIQUE do endpoint. Agora a posse é tomada
       por um RPC security definer (claim_push_endpoint), que grava a linha
       inteira no nome de quem está logado. */
    const { error } = await (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>)(
      "claim_push_endpoint",
      {
        _endpoint: sub.endpoint,
        _p256dh: json.keys?.p256dh ?? "",
        _auth: json.keys?.auth ?? "",
        _user_agent: navigator.userAgent,
      },
    );
    if (error) {
      console.error("[push] não consegui salvar a inscrição:", error);
      return { ok: false, reason: "save", detalhe: error.message };
    }
    return { ok: true };
  } catch (e) {
    console.error("[push] enable error:", e);
    return { ok: false, reason: (e as Error)?.message === "sw_timeout" ? "sw_timeout" : "error" };
  }
}

export async function disablePush(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await sbFrom("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      await sub.unsubscribe();
    }
  } catch {
    /* noop */
  }
}
