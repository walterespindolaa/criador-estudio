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
