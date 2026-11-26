// RECIBO ASSINADO DA APPLE (26/11/2026). A App Store manda tudo como JWS
// (compra, renovação, aviso do servidor) assinado por uma cadeia de
// certificados que termina no Apple Root CA - G3. Aqui: confere a cadeia
// (folha assinada pela intermediária, intermediária pela raiz, raiz igual à da
// Apple pela impressão digital), confere a assinatura ES256 com a chave da
// folha e só então devolve o conteúdo. Sem isso, qualquer um mandaria um
// "recibo" inventado e ganharia plano.
import { X509Certificate } from "node:crypto";

// SHA-256 do AppleRootCA-G3.cer (apple.com/certificateauthority), conferido em 26/11/2026.
export const RAIZ_APPLE_G3 = "63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79";

function b64url(txt: string): Uint8Array<ArrayBuffer> {
  const b = txt.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b.length % 4 ? "=".repeat(4 - (b.length % 4)) : "";
  return Uint8Array.from(atob(b + pad), (c) => c.charCodeAt(0));
}

export async function verificarJwsApple<T = Record<string, unknown>>(jws: string, raiz = RAIZ_APPLE_G3): Promise<T> {
  const partes = jws.split(".");
  if (partes.length !== 3) throw new Error("jws_formato");
  const cab = JSON.parse(new TextDecoder().decode(b64url(partes[0]))) as { alg?: string; x5c?: string[] };
  if (cab.alg !== "ES256" || !Array.isArray(cab.x5c) || cab.x5c.length < 3) throw new Error("jws_cabecalho");

  const [folha, inter, topo] = cab.x5c.map((c) => new X509Certificate(Uint8Array.from(atob(c), (x) => x.charCodeAt(0))));
  if (topo.fingerprint256.toUpperCase() !== raiz.toUpperCase()) throw new Error("jws_raiz");
  if (!inter.verify(topo.publicKey) || !folha.verify(inter.publicKey)) throw new Error("jws_cadeia");
  const agora = Date.now();
  for (const c of [folha, inter]) {
    if (agora < Date.parse(c.validFrom) || agora > Date.parse(c.validTo)) throw new Error("jws_validade");
  }

  const spki = new Uint8Array(folha.publicKey.export({ type: "spki", format: "der" }) as Uint8Array);
  const chave = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" }, chave, b64url(partes[2]),
    new TextEncoder().encode(`${partes[0]}.${partes[1]}`),
  );
  if (!ok) throw new Error("jws_assinatura");
  return JSON.parse(new TextDecoder().decode(b64url(partes[1]))) as T;
}
