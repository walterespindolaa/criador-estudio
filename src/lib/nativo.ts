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
