/* ABRIR O DESTINO DE UM AVISO (26/11/2026). Notificação e sugestão guardam um
   link que pode ser caminho do Cria ("/app/criando") ou endereço de fora (o post
   publicado no Instagram). O roteador novo recusa endereço de fora com o erro
   "External navigation is not allowed" (visto no app_logs em 25 e 26/11, no
   sino da social mídia). Aqui: caminho do Cria navega dentro do app; endereço do
   próprio Cria vira caminho; o resto abre numa aba nova (no app de loja, no
   navegador do aparelho). */

const SITE_DO_APP = "https://app.criasocialclub.com.br";

export function destinoInterno(link: string): string | null {
  const t = link.trim();
  if (!t) return null;
  if (t.startsWith("/") && !t.startsWith("//")) return t;
  const aqui = typeof window !== "undefined" ? window.location.origin : SITE_DO_APP;
  try {
    // Relativo ("app/x", "//outro.com") resolve contra a página atual.
    const u = new URL(t, `${aqui}/`);
    if (u.origin === aqui || u.origin === SITE_DO_APP) return `${u.pathname}${u.search}${u.hash}`;
  } catch { /* endereço inválido: não navega */ }
  return null;
}

export function abrirDestino(navigate: (to: string) => void, link: string | null | undefined) {
  if (!link) return;
  const interno = destinoInterno(link);
  if (interno) { navigate(interno); return; }
  if (/^(https?:|mailto:|tel:)/i.test(link.trim())) window.open(link.trim(), "_blank", "noopener,noreferrer");
}
