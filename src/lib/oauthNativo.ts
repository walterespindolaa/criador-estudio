import { supabase } from "@/integrations/supabase/client";
import { ehAppNativo, origemPublica } from "@/lib/nativo";

/* LOGIN COM GOOGLE NO APP DE LOJA (26/11/2026). Dentro do app o endereço da
   página é "capacitor://localhost", e o Google não aceita voltar pra ele (o
   login quebrava). Então:
   1. o Supabase monta o endereço do Google sem sair da tela (skipBrowserRedirect);
   2. o Google abre no navegador do próprio iPhone ou Android, por cima do app
      (o Google recusa login dentro de tela embutida);
   3. no fim, o Google devolve em "br.com.criasocialclub.app://entrar-google",
      o aparelho reabre o Cria e `tratarVoltaDoApp` cria a sessão.
   Nada disso roda no site: lá o fluxo continua o de sempre. */

export async function abrirNoNavegadorDoAparelho(url: string) {
  const { Browser } = await import("@capacitor/browser");
  await Browser.open({ url, presentationStyle: "popover" });
}

/* TERMOS E PRIVACIDADE DENTRO DO APP (27/11/2026). No site esses links abrem
   numa aba nova. Dentro do app, "aba nova" de um caminho do próprio app não
   abre nada (link morto, motivo de recusa na Apple). No app a página abre numa
   folha do navegador por cima, sem perder o que a pessoa estava preenchendo.
   Uso: onClick={(e) => abrirPaginaDoSite(e, "/termos")}. No site não faz nada
   e o link segue normal. */
export function abrirPaginaDoSite(e: { preventDefault: () => void }, caminho: string) {
  if (!ehAppNativo()) return;
  e.preventDefault();
  void abrirNoNavegadorDoAparelho(`${origemPublica()}${caminho}`);
}

/* CONECTAR UMA REDE DE DENTRO DO APP (27/11/2026). Instagram, YouTube, TikTok
   e LinkedIn mandam a pessoa pro login da rede e devolvem no site. No site isso
   é uma troca de página; dentro do app, trocar a página tirava a pessoa do Cria
   e jogava no Safari, sem volta. Aqui o login abre numa folha do navegador por
   cima do app; a conexão fica gravada no servidor de qualquer jeito, e quando a
   pessoa fecha a folha o app recarrega e já mostra a rede conectada. No site e
   no PWA continua a troca de página de sempre. */
export async function irParaConexao(url: string) {
  if (!ehAppNativo()) { window.location.href = url; return; }
  const { Browser } = await import("@capacitor/browser");
  const ouvinte = await Browser.addListener("browserFinished", () => {
    void ouvinte.remove();
    window.location.reload();
  });
  await Browser.open({ url, presentationStyle: "popover" });
}

/* Lê a volta e cria a sessão. Devolve o caminho que o app deve abrir, ou null
   se o endereço não é de login. Aceita os dois jeitos que o Supabase usa: código
   na busca (?code=, fluxo PKCE) ou chaves depois do # (fluxo implícito). */
export async function tratarVoltaDoApp(endereco: string): Promise<string | null> {
  let u: URL;
  try { u = new URL(endereco); } catch { return null; }
  // "br.com...app://entrar-google" chega com host "entrar-google"; o link do site
  // (para os links universais, mais tarde) chega com o caminho "/entrar-google".
  const rota = (u.host || "") + u.pathname;
  if (!/(^|\/)entrar-google\/?$/.test(rota)) return null;

  try { const { Browser } = await import("@capacitor/browser"); await Browser.close(); } catch { /* já fechou */ }

  const busca = u.searchParams;
  const hash = new URLSearchParams(u.hash.replace(/^#/, ""));
  const erro = busca.get("error_description") || hash.get("error_description") || busca.get("error") || hash.get("error");
  if (erro) return `/entrar-google?error=${encodeURIComponent(erro)}`;

  const code = busca.get("code");
  const access = hash.get("access_token");
  const refresh = hash.get("refresh_token");
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : access && refresh
      ? await supabase.auth.setSession({ access_token: access, refresh_token: refresh })
      : { error: new Error("sem_sessao") };
  if (error) return `/entrar-google?error=${encodeURIComponent(error.message || "sem_sessao")}`;
  return "/entrar-google";
}
