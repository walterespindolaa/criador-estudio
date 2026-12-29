/* PUSH PELA APPLE (APNs) PRO APP DE LOJA (Walter, 04/12/2026: "tem que atualizar
   internamente o push para ficar igual ao PWA"). O send-push chama isto com o
   mesmo título, texto e link que manda pro PWA.

   Segredos na Supabase (o Walter cola direto do painel da Apple, sem passar pelo chat):
   - APNS_KEY: o conteúdo do arquivo .p8 (Keys > Apple Push Notifications service);
   - APNS_KEY_ID: o Key ID de 10 letras dessa chave;
   - APNS_TEAM_ID: o Team ID da conta;
   - APNS_BUNDLE_ID: opcional, padrão br.com.criasocialclub.app.
   Sem APNS_KEY, APNS_KEY_ID ou APNS_TEAM_ID, apnsConfigurado() devolve false e o
   send-push segue só com o PWA, como antes. */

const BUNDLE_PADRAO = "br.com.criasocialclub.app";

export function apnsConfigurado(): boolean {
  return !!(Deno.env.get("APNS_KEY") && Deno.env.get("APNS_KEY_ID") && Deno.env.get("APNS_TEAM_ID"));
}

function b64url(bytes: Uint8Array | string): string {
  const bin = typeof bytes === "string" ? bytes : String.fromCharCode(...bytes);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let chaveImportada: CryptoKey | null = null;
async function chave(): Promise<CryptoKey> {
  if (chaveImportada) return chaveImportada;
  const pem = Deno.env.get("APNS_KEY")!;
  // O .p8 colado pode vir com as quebras de linha trocadas por "\n" literal.
  const corpo = pem.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(corpo), (c) => c.charCodeAt(0));
  chaveImportada = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return chaveImportada;
}

/* A Apple recusa (TooManyProviderTokenUpdates) quem troca o token mais de uma vez
   a cada 20 min, e cada chamada do send-push pode cair numa instância nova. Por
   isso o "iat" é arredondado pra janelas de 40 min: toda instância assina com o
   mesmo horário dentro da janela, e o token nunca passa de 60 min de idade. */
const JANELA = 40 * 60;
let cache: { iat: number; jwt: string } | null = null;
async function tokenDoProvedor(): Promise<string> {
  const iat = Math.floor(Date.now() / 1000 / JANELA) * JANELA;
  if (cache?.iat === iat) return cache.jwt;
  const cab = b64url(JSON.stringify({ alg: "ES256", kid: Deno.env.get("APNS_KEY_ID") }));
  const dados = b64url(JSON.stringify({ iss: Deno.env.get("APNS_TEAM_ID"), iat }));
  const assinatura = new Uint8Array(await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" }, await chave(), new TextEncoder().encode(`${cab}.${dados}`)));
  const jwt = `${cab}.${dados}.${b64url(assinatura)}`;
  cache = { iat, jwt };
  return jwt;
}

export type AparelhoApple = { token: string; ambiente: string };
export type ResultadoApns = { ok: boolean; status: number; motivo?: string; morto: boolean; ambiente: string };

/* Manda um aviso pra um aparelho. "morto" = a Apple disse que o token não vale
   mais (app desinstalado): o send-push apaga.
   Ambiente: o app não sabe se foi instalado pelo Xcode (sandbox) ou pela loja e
   TestFlight (produção), então se registra como produção. Se a produção responder
   BadDeviceToken, tenta o sandbox; se lá funcionar, o send-push grava o ambiente
   certo e as próximas vão direto. */
export type AvisoApple = { title: string; body: string; url: string; notifId?: string | null };

export async function enviarApns(a: AparelhoApple, aviso: AvisoApple): Promise<ResultadoApns> {
  const r = await umEnvio(a.token, a.ambiente, aviso);
  if (!r.ok && r.motivo === "BadDeviceToken") {
    const outro = a.ambiente === "sandbox" ? "producao" : "sandbox";
    const r2 = await umEnvio(a.token, outro, aviso);
    if (r2.ok || r2.motivo !== "BadDeviceToken") return r2;
    return { ...r, morto: true };
  }
  return r;
}

async function umEnvio(token: string, ambiente: string, aviso: AvisoApple): Promise<ResultadoApns> {
  const host = ambiente === "sandbox" ? "api.sandbox.push.apple.com" : "api.push.apple.com";
  const payload = {
    aps: { alert: { title: aviso.title, body: aviso.body }, sound: "default" },
    // O app lê "url" ao tocar no aviso e abre a mesma tela que o PWA abriria.
    url: aviso.url,
    /* Walter, 29/12/2026: id da linha do sino. Tocar no aviso marca aquela
       linha como lida (lib/pushApp), em vez de adivinhar pelo link. */
    ...(aviso.notifId ? { notif_id: aviso.notifId } : {}),
  };
  /* O mesmo aviso mandado duas vezes (gatilho repetido, teste) vira um banner
     só no iPhone: a Apple troca o anterior quando o collapse-id é igual. */
  const colapso: Record<string, string> = aviso.notifId ? { "apns-collapse-id": String(aviso.notifId).slice(0, 64) } : {};
  try {
    const r = await fetch(`https://${host}/3/device/${token}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${await tokenDoProvedor()}`,
        "apns-topic": Deno.env.get("APNS_BUNDLE_ID") || BUNDLE_PADRAO,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "content-type": "application/json",
        ...colapso,
      },
      body: JSON.stringify(payload),
    });
    if (r.ok) { await r.body?.cancel(); return { ok: true, status: r.status, morto: false, ambiente }; }
    const motivo = ((await r.json().catch(() => ({}))) as { reason?: string }).reason ?? "";
    const morto = r.status === 410 || ["Unregistered", "DeviceTokenNotForTopic"].includes(motivo);
    return { ok: false, status: r.status, motivo, morto, ambiente };
  } catch (e) {
    return { ok: false, status: 0, motivo: String((e as Error)?.message ?? e).slice(0, 200), morto: false, ambiente };
  }
}
