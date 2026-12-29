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

// MARCAS QUE A APPLE EXIGE NOS CERTIFICADOS (Walter, 29/12/2026, auditoria).
// Chegar até a raiz G3 não basta: a Apple assina muita coisa com essa raiz
// (Apple Pay, perfis, outros serviços). A regra dela pra recibo da App Store é
// a folha trazer a extensão 1.2.840.113635.100.6.11.1 (assinatura de recibo) e
// a intermediária a 1.2.840.113635.100.6.2.1 (WWDR). Sem conferir, um
// certificado válido da Apple feito pra outro fim assinaria um "recibo".
export const OID_FOLHA_RECIBO = "1.2.840.113635.100.6.11.1";
export const OID_INTERMEDIARIA_WWDR = "1.2.840.113635.100.6.2.1";

type Tlv = { tag: number; ini: number; fim: number };

/** Lê um bloco DER (tipo, tamanho, conteúdo) a partir de `pos`. */
function lerTlv(der: Uint8Array, pos: number, limite: number): Tlv {
  if (pos + 2 > limite) throw new Error("jws_der");
  const tag = der[pos];
  let tam = der[pos + 1];
  let ini = pos + 2;
  if (tam & 0x80) {
    const n = tam & 0x7f;
    if (n === 0 || n > 4 || ini + n > limite) throw new Error("jws_der");
    tam = 0;
    for (let i = 0; i < n; i++) tam = tam * 256 + der[ini + i];
    ini += n;
  }
  if (ini + tam > limite) throw new Error("jws_der");
  return { tag, ini, fim: ini + tam };
}

function filhos(der: Uint8Array, pai: Tlv): Tlv[] {
  const lista: Tlv[] = [];
  for (let p = pai.ini; p < pai.fim;) {
    const t = lerTlv(der, p, pai.fim);
    lista.push(t);
    p = t.fim;
  }
  return lista;
}

function oidTexto(der: Uint8Array, t: Tlv): string {
  const partes: number[] = [];
  let v = 0;
  for (let i = t.ini; i < t.fim; i++) {
    v = v * 128 + (der[i] & 0x7f);
    if (!(der[i] & 0x80)) { partes.push(v); v = 0; }
  }
  if (!partes.length) return "";
  const primeiro = Math.min(2, Math.floor(partes[0] / 40));
  return [primeiro, partes[0] - primeiro * 40, ...partes.slice(1)].join(".");
}

/** Lista os OIDs das extensões de um certificado X.509 em DER.
 *  Caminho: Certificate > tbsCertificate > [3] > SEQUENCE de Extension > OID. */
export function oidsDasExtensoes(der: Uint8Array): string[] {
  const cert = lerTlv(der, 0, der.length);
  const tbs = filhos(der, cert)[0];
  if (!tbs || cert.tag !== 0x30 || tbs.tag !== 0x30) throw new Error("jws_der");
  const caixa = filhos(der, tbs).find((t) => t.tag === 0xa3);
  if (!caixa) return [];
  const seq = filhos(der, caixa)[0];
  if (!seq || seq.tag !== 0x30) throw new Error("jws_der");
  const oids: string[] = [];
  for (const ext of filhos(der, seq)) {
    const id = filhos(der, ext)[0];
    if (id && id.tag === 0x06) oids.push(oidTexto(der, id));
  }
  return oids;
}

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

  const ders = cab.x5c.map((c) => Uint8Array.from(atob(c), (x) => x.charCodeAt(0)));
  const [folha, inter, topo] = ders.map((d) => new X509Certificate(d));
  if (topo.fingerprint256.toUpperCase() !== raiz.toUpperCase()) throw new Error("jws_raiz");
  if (!inter.verify(topo.publicKey) || !folha.verify(inter.publicKey)) throw new Error("jws_cadeia");
  const agora = Date.now();
  for (const c of [folha, inter]) {
    if (agora < Date.parse(c.validFrom) || agora > Date.parse(c.validTo)) throw new Error("jws_validade");
  }

  // Marcas da Apple (ver o comentário no topo): folha de recibo e intermediária WWDR.
  if (!oidsDasExtensoes(ders[0]).includes(OID_FOLHA_RECIBO)) throw new Error("jws_oid_folha");
  if (!oidsDasExtensoes(ders[1]).includes(OID_INTERMEDIARIA_WWDR)) throw new Error("jws_oid_intermediaria");

  const spki = new Uint8Array(folha.publicKey.export({ type: "spki", format: "der" }) as Uint8Array);
  const chave = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" }, chave, b64url(partes[2]),
    new TextEncoder().encode(`${partes[0]}.${partes[1]}`),
  );
  if (!ok) throw new Error("jws_assinatura");
  return JSON.parse(new TextDecoder().decode(b64url(partes[1]))) as T;
}
