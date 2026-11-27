/* APP DE LOJA (Walter, 25/11/2026). O app do iPhone e do Android é o mesmo site
   embrulhado pelo Capacitor, que injeta `window.Capacitor` só dentro do app.
   Ler daqui (em vez de importar @capacitor/core) deixa este teste valendo também
   na main, onde o Capacitor nem está instalado: no navegador e no PWA ele dá
   sempre falso e nada muda. */
type JanelaComCapacitor = Window & { Capacitor?: { isNativePlatform?: () => boolean } };

export function ehAppNativo(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (window as JanelaComCapacitor).Capacitor?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

/* ENDEREÇO PÚBLICO DO CRIA (25/11/2026). Todo link que sai pra outra pessoa
   (aprovação, cronograma, cadastro, proposta, bio, confirmação por e-mail) era
   montado com window.location.origin. No app de loja isso vira
   "capacitor://localhost", que não abre pra ninguém. Dentro do app, usa o
   endereço do site; no navegador e no PWA, continua o endereço atual (inclusive
   em prévia e em teste local), então nada muda lá. */
const SITE_DO_APP = "https://app.criasocialclub.com.br";

export function origemPublica(): string {
  if (typeof window === "undefined") return SITE_DO_APP;
  return ehAppNativo() ? SITE_DO_APP : window.location.origin;
}

/* COMPRA POR FORA DA LOJA (27/11/2026). A Apple (diretriz 3.1.1) e o Google Play
   não aceitam vender recurso digital pelo Stripe de dentro do app, nem mandar a
   pessoa pagar no site. Então, dentro do app de loja, some todo botão de comprar
   ou gerenciar pelo Stripe (módulos, créditos extras, assentos, pacotes de
   clientes, Destaque do Criakut, portal de assinatura) e o preço junto. O plano
   em si é vendido pela Apple no iPhone (tela Assinar). No site e no PWA nada
   muda. */
export function compraPorFora(): boolean {
  return !ehAppNativo();
}

/* PIXEL DA META NO APP DE LOJA (27/11/2026): DESLIGADO, esperando o Walter.
   Dentro do app o Pixel e o CAPI não rodam (o endereço lá é "localhost", fora
   da lista do metaPixel.ts) e o aviso de cookies, que só fala do Pixel, some.
   Ligar exige o pedido de rastreamento da Apple (App Tracking Transparency) e
   a declaração de rastreamento na App Store; sem isso a Apple recusa o app.
   Trocar pra true só depois dessa decisão. */
export const PIXEL_NO_APP = false;

/* VOLTA PRO APP (26/11/2026). Endereço próprio do app de loja, registrado no
   iPhone (Info.plist) e no Android (AndroidManifest). O Google devolve a pessoa
   em "br.com.criasocialclub.app://entrar-google" e o aparelho abre o Cria. No
   Supabase esse endereço precisa estar na lista de "Redirect URLs". */
export const ESQUEMA_DO_APP = "br.com.criasocialclub.app";
export const VOLTA_GOOGLE_NO_APP = `${ESQUEMA_DO_APP}://entrar-google`;

/* GOOGLE DENTRO DO APP DE LOJA (decisão de 2026-11-25): o botão só aparece no
   app junto com o Entrar com Apple, porque a Apple exige um quando há o outro
   (diretriz 4.8). Ligado em 26/11/2026, junto com o Entrar com a Apple no iPhone
   (Walter: "Sim, faz o Apple"). No site e no PWA o botão continua sempre. */
export const GOOGLE_NO_APP_LIGADO = true;

export function mostrarGoogle(): boolean {
  return !ehAppNativo() || GOOGLE_NO_APP_LIGADO;
}

/* Qual aparelho: "ios", "android" ou "web" (26/11/2026). O Entrar com a Apple
   só existe no app do iPhone: a Google Play não exige e no site não entrou. */
type JanelaComPlataforma = Window & { Capacitor?: { getPlatform?: () => string } };
export function plataformaDoApp(): string {
  if (typeof window === "undefined") return "web";
  try { return (window as JanelaComPlataforma).Capacitor?.getPlatform?.() ?? "web"; } catch { return "web"; }
}

export function mostrarApple(): boolean {
  return ehAppNativo() && plataformaDoApp() === "ios";
}
