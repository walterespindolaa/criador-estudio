/* PUSH DO APP DE LOJA (Walter, 04/12/2026: "tem que atualizar internamente o push
   para ficar igual ao PWA"). No PWA cada aviso do sino vira push pelo navegador.
   No app o iPhone recebe pelo APNs da Apple: aqui o app pede permissão, pega o
   endereço do aparelho (token) e guarda no banco (push_aparelhos). O send-push
   manda o mesmo título, texto e link do PWA.

   Só no iPhone por enquanto. No Android o plugin exige o Firebase
   (google-services.json), que ainda não existe; chamar register() lá derruba o app.
   A entrega só começa quando a chave da Apple entrar nos segredos da Supabase:
   até lá o token fica guardado e nada chega. */

import { supabase } from "@/integrations/supabase/client";
import { ehAppNativo, plataformaDoApp } from "@/lib/nativo";
import { abrirDestino } from "@/lib/abrirDestino";
import { CHAVE_PUSH_CHEGA } from "@/lib/avisosNativos";
import { marcarAvisoAberto } from "@/lib/notifications";

const sbRpc = supabase.rpc.bind(supabase) as unknown as (
  fn: string, args?: Record<string, unknown>,
) => Promise<{ error: { message: string } | null }>;

const CHAVE_TOKEN = "cria-push-app-token";

export function pushAppDisponivel(): boolean {
  return ehAppNativo() && plataformaDoApp() === "ios";
}

let ouvindo = false;

/* Liga os ouvintes uma vez: guarda o token quando a Apple entregar e abre a tela
   do aviso quando a pessoa tocar nele. */
export async function prepararPushApp(abrir: (rota: string) => void): Promise<void> {
  if (!pushAppDisponivel() || ouvindo) return;
  ouvindo = true;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  await PushNotifications.addListener("registration", ({ value }) => {
    try { localStorage.setItem(CHAVE_TOKEN, value); } catch { /* sem armazenamento: só não remove ao sair */ }
    void sbRpc("push_aparelho_registrar", { _token: value, _plataforma: "ios", _ambiente: "producao" })
      .then(({ error }) => { if (error) console.warn("[push-app] registrar:", error.message); });
  });
  await PushNotifications.addListener("registrationError", (e) => {
    console.warn("[push-app] a Apple não deu o token:", e.error);
  });
  /* Walter, 29/12/2026: chegou push com o app aberto, então a entrega da Apple
     está funcionando neste aparelho. O aviso local das 9h ("Seu post de hoje")
     deixa de ser marcado, porque o resumo do dia do servidor já cobre: sem isso
     a pessoa recebia dois avisos iguais na mesma hora (ver avisosNativos). */
  const entregaProvada = () => { try { localStorage.setItem(CHAVE_PUSH_CHEGA, "1"); } catch { /* segue com os dois avisos */ } };
  await PushNotifications.addListener("pushNotificationReceived", entregaProvada);
  await PushNotifications.addListener("pushNotificationActionPerformed", (acao) => {
    entregaProvada();
    const dados = acao.notification.data as { url?: string; notif_id?: string } | undefined;
    const url = dados?.url;
    /* Walter, 29/12/2026: tocar no aviso marca a linha do sino como lida (pelo
       id quando o servidor mandar, senão pelo link). Antes ficava como nova pra
       sempre e o contador do sino não queria dizer nada. */
    void marcarAvisoAberto({ id: dados?.notif_id, link: url });
    /* Walter, 29/12/2026: "Seu post saiu agora" leva pro post no Instagram, que
       é endereço de fora, e aqui só passava caminho começando com "/": tocar no
       aviso não abria nada. O abrirDestino navega dentro do app quando é caminho
       do Cria e abre fora (navegador ou app do Instagram) quando não é. */
    if (url) abrirDestino(abrir, url);
  });
}

/* Registra o aparelho se a permissão já estiver dada. Não pergunta nada. */
export async function registrarSeLiberado(): Promise<void> {
  if (!pushAppDisponivel()) return;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const p = await PushNotifications.checkPermissions();
  if (p.receive === "granted") await PushNotifications.register();
}

/* Pede a permissão (o mesmo pedido dos avisos do dia: no iPhone é uma só) e registra. */
export async function pedirPushApp(): Promise<boolean> {
  if (!pushAppDisponivel()) return false;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const p = await PushNotifications.requestPermissions();
  if (p.receive !== "granted") return false;
  await PushNotifications.register();
  return true;
}

/* Antes de sair da conta: o aparelho para de receber os avisos dela. Precisa
   rodar com a sessão ainda viva, por isso fica antes do signOut. */
export async function soltarAparelho(): Promise<void> {
  if (!pushAppDisponivel()) return;
  let token: string | null = null;
  try { token = localStorage.getItem(CHAVE_TOKEN); } catch { /* segue sem */ }
  // Outra conta pode entrar neste aparelho: a prova de entrega recomeça do zero.
  try { localStorage.removeItem(CHAVE_PUSH_CHEGA); } catch { /* segue */ }
  if (!token) return;
  try { await sbRpc("push_aparelho_remover", { _token: token }); } catch { /* sem rede: o próximo login troca o dono */ }
}
