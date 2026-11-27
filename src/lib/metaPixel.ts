// Meta (Facebook) Pixel, client-side + espelho no CAPI server-side.
// O ID vem da env VITE_META_PIXEL_ID (está no .env do repositório). Sem ID, tudo vira no-op.
// Cada track() também é enviado pro CAPI (edge meta-capi) com o mesmo event_id → o Meta deduplica.

import { supabase } from "@/integrations/supabase/client";
import { sanitizeTrackingUrl, isSensitiveTokenRoute } from "@/lib/trackingUrl";
import { podeRastrear, aoDecidirConsentimento } from "@/lib/consent";
import { ehAppNativo, PIXEL_NO_APP } from "@/lib/nativo";

/* SÓ OS DOMÍNIOS DE VERDADE (Walter, 19/10/2026). Nos últimos 28 dias o
   pixel recebeu ~290 eventos de prévias do Lovable e da Vercel, sujando
   público e otimização. Fora desta lista, tudo vira no-op. */
const HOSTS_PERMITIDOS = ["app.criasocialclub.com.br", "criasocialclub.com.br", "www.criasocialclub.com.br", "criaclub.bio", "www.criaclub.bio"];
// App de loja: só com a chave PIXEL_NO_APP ligada (ver nativo.ts). Hoje desligada.
const hostPermitido = typeof window !== "undefined"
  && (ehAppNativo() ? PIXEL_NO_APP : HOSTS_PERMITIDOS.includes(window.location.hostname));
const PIXEL_ID = hostPermitido ? (import.meta.env.VITE_META_PIXEL_ID as string | undefined) : undefined;

function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : undefined;
}

// Envia o evento pro CAPI (fire-and-forget). Email opcional pra melhorar o match.
function sendCapi(event: string, eventId?: string, params?: Record<string, unknown>): void {
  if (!PIXEL_ID || typeof window === "undefined" || !podeRastrear()) return;
  try {
    void supabase.functions.invoke("meta-capi", {
      body: {
        event_name: event,
        event_id: eventId,
        // Nunca manda a URL crua: rotas com token (/aprovar, /ativar, etc.) têm o
        // token mascarado e a query descartada antes de ir pro Meta.
        event_source_url: sanitizeTrackingUrl(window.location.href),
        value: params?.value,
        currency: params?.currency,
        email: params?.email,
        fbp: getCookie("_fbp"),
        fbc: getCookie("_fbc"),
      },
    });
  } catch { /* tracking nunca quebra a UX */ }
}

declare global {
  interface Window { fbq?: (...args: unknown[]) => void; _fbq?: unknown; }
}

let initialized = false;

/** Injeta o script base do Pixel uma única vez. Seguro chamar várias vezes. */
export function initMetaPixel(): void {
  // Sem consentimento, o script do Meta nem entra na página (LGPD, 23/09/2026).
  if (initialized || !PIXEL_ID || typeof window === "undefined" || !podeRastrear()) return;
  /* eslint-disable */
  (function (f: any, b: any, e: string, v: string) {
    if (f.fbq) return;
    const n: any = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n;
    n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
    const t = b.createElement(e); t.async = true; t.src = v;
    const s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
  /* eslint-enable */
  (window.fbq as ((...a: unknown[]) => void))?.("init", PIXEL_ID);
  initialized = true;
}

/** Gera um event_id para deduplicação com o CAPI. */
export function newEventId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Dispara um evento padrão do Pixel (PageView, Purchase, Lead, etc.) + espelha no CAPI. */
export function track(event: string, params?: Record<string, unknown>, eventId?: string): void {
  if (!PIXEL_ID || typeof window === "undefined" || !podeRastrear()) return;
  initMetaPixel();
  const id = eventId ?? newEventId();
  // O pixel do browser captura window.location sozinho em rotas com token na
  // URL isso vazaria o token pro Meta. Nessas rotas não disparamos o pixel do
  // browser; o CAPI ainda vai, já com a URL mascarada em sendCapi.
  if (!isSensitiveTokenRoute(window.location.pathname)) {
    (window.fbq as ((...a: unknown[]) => void))?.("track", event, params || {}, { eventID: id });
  }
  sendCapi(event, id, params);
}

export function trackPageView(): void {
  track("PageView");
}

export const isPixelEnabled = !!PIXEL_ID;

/* Quem recusou e depois aceitou (ou aceitou no banner depois de a página já
   ter carregado) ganha o PageView que ficou pra trás. Registrado uma vez. */
if (typeof window !== "undefined") {
  aoDecidirConsentimento((v) => { if (v === "aceito") trackPageView(); });
}
