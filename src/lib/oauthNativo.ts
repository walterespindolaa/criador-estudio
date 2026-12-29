import { supabase } from "@/integrations/supabase/client";
import { ehAppNativo, ESQUEMA_DO_APP, origemPublica } from "@/lib/nativo";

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
   cima do app. No site e no PWA continua a troca de página de sempre.

   A VOLTA (Walter, 29/12/2026). Antes a volta caía no site, dentro da folha,
   pedindo login; a pessoa fechava na mão, o app recarregava e nenhum aviso
   aparecia. Agora o servidor devolve em "br.com.criasocialclub.app://conexao",
   o aparelho reabre o Cria, `tratarVoltaDoApp` fecha a folha e leva a pessoa
   pra tela de onde saiu, com o aviso de conectado ou de erro. O recarregar ao
   fechar a folha ficou só pra quem fecha na mão (desistiu no meio). */
let voltouPeloApp = 0;

export async function irParaConexao(url: string) {
  if (!ehAppNativo()) { window.location.href = url; return; }
  const { Browser } = await import("@capacitor/browser");
  const abriu = Date.now();
  const ouvinte = await Browser.addListener("browserFinished", () => {
    void ouvinte.remove();
    // Espera um instante: fechar a folha e reabrir o app chegam quase juntos,
    // em ordem que muda de aparelho pra aparelho. Se a volta veio pelo
    // endereço do app, não recarrega (o aviso se perderia).
    window.setTimeout(() => { if (voltouPeloApp < abriu) window.location.reload(); }, 800);
  });
  await Browser.open({ url, presentationStyle: "popover" });
}

/* MARCAS DA VOLTA (Walter, 29/12/2026). O servidor precisa saber duas coisas de
   quem pediu a conexão: se foi o app de loja ("a", pra devolver no endereço do
   app) e se este app sabe terminar a conexão com a própria sessão ("c", ver
   useVoltaDaConexao). No YouTube, TikTok e LinkedIn isso vai em campos do
   pedido (conectarRede). No Instagram o pedido passa pela get-instagram-config,
   que só guarda o `return_to`: as marcas vão na frente dele, e o
   instagram-oauth lê. Ex.: "/~ac~/app/insights". */
export function marcarVoltaDoInstagram(returnTo: string | null | undefined): string {
  return `/~${ehAppNativo() ? "a" : ""}c~${returnTo ?? ""}`;
}

const CHAVE_VOLTA = "cria_volta_tratada";

/* Lê o endereço que reabriu o app. Devolve o caminho que o app deve abrir, ou
   null se não é com esta função (atalho, endereço repetido, endereço
   desconhecido).

   Dois endereços:
   - "entrar-google": volta do login. Walter, 29/12/2026: só aceita ?code=
     (PKCE, ver integrations/supabase/client.ts). Antes aceitava também
     access_token e refresh_token soltos no endereço: qualquer link montado por
     fora abria uma sessão escolhida por quem montou o link.
   - "conexao": volta do login de uma rede. Só vale no esquema do próprio app e
     com esse nome exato, e o destino tem que ser um caminho interno. */
export async function tratarVoltaDoApp(endereco: string): Promise<string | null> {
  let u: URL;
  try { u = new URL(endereco); } catch { return null; }
  // "br.com...app://entrar-google" chega com host "entrar-google" (ou, em
  // WebView antiga do Android, com o caminho "//entrar-google"); o link do site
  // (para os links universais, mais tarde) chega com o caminho "/entrar-google".
  const rota = (u.host || "") + u.pathname;
  const ehGoogle = /(^|\/)entrar-google\/?$/.test(rota);
  const ehConexao = u.protocol === `${ESQUEMA_DO_APP}:` && /^(\/\/)?conexao\/?$/.test(rota);
  if (!ehGoogle && !ehConexao) return null;

  /* O Android entrega de novo o endereço que abriu o app toda vez que a tela
     recarrega. Sem esta trava, o código do Google (uso único) era trocado duas
     vezes e a segunda dava erro, e o aviso de conectado aparecia repetido. */
  try {
    if (sessionStorage.getItem(CHAVE_VOLTA) === endereco) return null;
    sessionStorage.setItem(CHAVE_VOLTA, endereco);
  } catch { /* sem sessionStorage: segue sem a trava */ }

  if (ehConexao) voltouPeloApp = Date.now();
  try { const { Browser } = await import("@capacitor/browser"); await Browser.close(); } catch { /* já fechou */ }

  const busca = u.searchParams;

  if (ehConexao) {
    const destino = busca.get("to") ?? "";
    // Só caminho interno do app: começa com "/" e nunca com "//".
    if (!/^\/(?!\/)[^\s]{0,2000}$/.test(destino)) return null;
    /* Instagram com resultado pronto (ig=connected ou ig=error): as telas que
       mostram o aviso (Insights, cliente, onboarding) leem a URL quando abrem.
       Uma troca de rota dentro do app não acorda todas elas, então aqui a tela
       abre de novo já no destino. O resto (confirmar a conexão, aviso das
       outras redes) é com o useVoltaDaConexao, sem recarregar. */
    if (/[?&]ig=/.test(destino)) { window.location.replace(destino); return null; }
    return destino;
  }

  const hash = new URLSearchParams(u.hash.replace(/^#/, ""));
  const erro = busca.get("error_description") || hash.get("error_description") || busca.get("error") || hash.get("error");
  if (erro) return `/entrar-google?error=${encodeURIComponent(erro)}`;

  const code = busca.get("code");
  if (!code) return `/entrar-google?error=${encodeURIComponent("sem_sessao")}`;
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return `/entrar-google?error=${encodeURIComponent(error.message || "sem_sessao")}`;
  return "/entrar-google";
}
