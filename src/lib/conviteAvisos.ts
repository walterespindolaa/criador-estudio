/* CONVITE PROS AVISOS NA HORA CERTA (Walter, 29/12/2026: os avisos são "o nosso
   principal meio de puxar as pessoas de volta pro cria de forma gratuita").

   O retrato de 29/12/2026: 208 contas, 19 com push da web e 1 com o app. Aviso
   bom não adianta se 9 em cada 10 pessoas nunca ligaram. O pedido do sistema só
   aparece uma vez (negou, só religa nos Ajustes), então ele nunca pode cair
   sozinho: primeiro o Cria explica o que a pessoa ganha, e só o toque dela em
   "Ligar avisos" chama o pedido do aparelho.

   Este arquivo junta num lugar só o que estava repetido no banner, no cartão do
   cadastro e nas Configurações:
   - estadoDosAvisos(): ligado, dá pra pedir, negado ou fora (aparelho sem suporte);
   - ligarAvisos(): pede a permissão do jeito certo em cada lugar (app de loja,
     PWA, navegador) e guarda o fuso do aparelho;
   - convidarNoMomento(): o convite curto logo depois de a pessoa agendar um
     post ("quer saber quando sair?"), que é quando o aviso faz mais sentido. */

import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ehAppNativo } from "@/lib/nativo";
import { enablePush, isPushEnabled, pushSupported } from "@/lib/push";
import { pedirPushApp } from "@/lib/pushApp";
import { podePedirPushAgora } from "@/lib/pwa";

const sbFrom = supabase.from.bind(supabase) as unknown as (t: string) => ReturnType<typeof supabase.from>;

export type EstadoAvisos = "ligado" | "pedir" | "negado" | "fora";

export async function estadoDosAvisos(): Promise<EstadoAvisos> {
  try {
    if (ehAppNativo()) {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      const p = await LocalNotifications.checkPermissions();
      if (p.display === "granted") return "ligado";
      if (p.display === "denied") return "negado";
      return "pedir";
    }
    if (!pushSupported() || !podePedirPushAgora()) return "fora";
    if (Notification.permission === "denied") return "negado";
    return (await isPushEnabled()) ? "ligado" : "pedir";
  } catch {
    return "fora";
  }
}

export type ResultadoDeLigar = { ok: boolean; motivo?: "negado" | "sem_suporte" | "sw_timeout" | "erro" };

export async function ligarAvisos(userId: string): Promise<ResultadoDeLigar> {
  try {
    if (ehAppNativo()) {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      const p = await LocalNotifications.requestPermissions();
      if (p.display !== "granted") return { ok: false, motivo: "negado" };
      // No iPhone a permissão é uma só: já registra o aparelho pro push do sino.
      await pedirPushApp().catch(() => false);
      void guardarFuso(userId);
      return { ok: true };
    }
    const r = await enablePush(userId);
    if (r.ok) { void guardarFuso(userId); return { ok: true }; }
    return { ok: false, motivo: r.reason === "denied" ? "negado" : r.reason === "unsupported" ? "sem_suporte" : r.reason === "sw_timeout" ? "sw_timeout" : "erro" };
  } catch {
    return { ok: false, motivo: "erro" };
  }
}

/* ── FUSO DO APARELHO ─────────────────────────────────────────────────────────
   O silêncio das 22h às 7h valia sempre no horário de Brasília. Quem mora fora
   recebia aviso de madrugada. O aparelho informa o fuso (nome IANA, ex.:
   "Europe/Lisbon") e o banco passa a usar esse (quer_push, migration
   20261229000500). Fuso de Brasília não é gravado: é o padrão. */
export function fusoDoAparelho(): string | null {
  try {
    const f = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof f === "string" && /^[A-Za-z_]+\/[A-Za-z0-9_+\-/]+$/.test(f) ? f : null;
  } catch {
    return null;
  }
}

/** O que gravar em notification_prefs.fuso: undefined = não mexe. Pura, testada. */
export function fusoParaGravar(doAparelho: string | null, gravado: unknown): string | null | undefined {
  const atual = typeof gravado === "string" && gravado ? gravado : null;
  // Os fusos do Brasil no horário de Brasília não precisam ficar gravados.
  const padrao = !doAparelho || doAparelho === "America/Sao_Paulo";
  if (padrao) return atual ? null : undefined;
  return atual === doAparelho ? undefined : doAparelho;
}

export async function guardarFuso(userId: string): Promise<void> {
  try {
    const { data } = await sbFrom("profiles").select("notification_prefs").eq("id", userId).maybeSingle();
    const prefs = ((data as { notification_prefs?: Record<string, unknown> | null } | null)?.notification_prefs) ?? {};
    const novo = fusoParaGravar(fusoDoAparelho(), prefs.fuso);
    if (novo === undefined) return;
    const proximo: Record<string, unknown> = { ...prefs };
    if (novo === null) delete proximo.fuso; else proximo.fuso = novo;
    await sbFrom("profiles").update({ notification_prefs: proximo } as never).eq("id", userId);
  } catch { /* sem rede: o silêncio segue no horário de Brasília */ }
}

/* ── CONVITE NO MOMENTO ───────────────────────────────────────────────────────
   Regras pra não virar insistência (memória no aparelho):
   - no máximo um convite a cada 7 dias;
   - quem tocou em "Agora não" duas vezes não vê mais;
   - no máximo 4 convites no total.
   As Configurações continuam com o botão pra quem mudar de ideia. */
export type MemoriaDoConvite = { vezes: number; recusas: number; ultimo: number };
export const INTERVALO_DO_CONVITE = 7 * 86_400_000;
export const MAX_CONVITES = 4;
export const MAX_RECUSAS = 2;

export function podeConvidar(m: MemoriaDoConvite, agora: number): boolean {
  if (m.recusas >= MAX_RECUSAS || m.vezes >= MAX_CONVITES) return false;
  return m.ultimo <= 0 || agora - m.ultimo >= INTERVALO_DO_CONVITE;
}

const CHAVE_MEMORIA = "cria_convite_avisos";

export function lerMemoria(a: Pick<Storage, "getItem"> | null): MemoriaDoConvite {
  try {
    const cru = a?.getItem(CHAVE_MEMORIA);
    const m = cru ? JSON.parse(cru) as Partial<MemoriaDoConvite> : {};
    return { vezes: Number(m.vezes) || 0, recusas: Number(m.recusas) || 0, ultimo: Number(m.ultimo) || 0 };
  } catch {
    return { vezes: 0, recusas: 0, ultimo: 0 };
  }
}

function gravarMemoria(m: MemoriaDoConvite): void {
  try { localStorage.setItem(CHAVE_MEMORIA, JSON.stringify(m)); } catch { /* sem gravar: o intervalo recomeça */ }
}

export type MomentoDoConvite = "agendou" | "mandou_aprovar";

export const TEXTO_DO_CONVITE: Record<MomentoDoConvite, { titulo: string; texto: string; ligou: string }> = {
  agendou: {
    titulo: "Quer saber na hora em que o post sair?",
    texto: "O Cria avisa no celular quando publicar e também se algo der errado.",
    ligou: "Avisos ligados. Te aviso quando o post sair.",
  },
  mandou_aprovar: {
    titulo: "Quer saber quando o cliente responder?",
    texto: "O Cria avisa no celular quando ele aprovar ou pedir ajuste.",
    ligou: "Avisos ligados. Te aviso quando o cliente responder.",
  },
};

let convidando = false;

/** Mostra o convite se fizer sentido agora. Nunca lança erro nem trava a tela. */
export async function convidarNoMomento(momento: MomentoDoConvite): Promise<void> {
  if (convidando) return;
  convidando = true;
  try {
    const armazem = typeof localStorage === "undefined" ? null : localStorage;
    const memoria = lerMemoria(armazem);
    const agora = Date.now();
    if (!podeConvidar(memoria, agora)) return;
    if ((await estadoDosAvisos()) !== "pedir") return;
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;

    const t = TEXTO_DO_CONVITE[momento];
    gravarMemoria({ ...memoria, vezes: memoria.vezes + 1, ultimo: agora });
    toast(t.titulo, {
      description: t.texto,
      duration: 12_000,
      action: {
        label: "Ligar avisos",
        onClick: () => {
          void ligarAvisos(userId).then((r) => {
            if (r.ok) toast.success(t.ligou);
            else if (r.motivo === "negado") toast.message("Ficou desligado. Dá pra ligar depois, em Configurações.");
            else toast.error("Não deu pra ligar agora. Tente de novo em Configurações.");
          });
        },
      },
      cancel: {
        label: "Agora não",
        onClick: () => { const m = lerMemoria(armazem); gravarMemoria({ ...m, recusas: m.recusas + 1 }); },
      },
    });
  } catch { /* convite é opcional: sem ele, segue */ }
  finally { convidando = false; }
}

/* ── PÔR EM DIA AO ABRIR ──────────────────────────────────────────────────────
   Uma vez por dia e por aparelho, com os avisos já ligados:
   - no PWA, regrava a inscrição do navegador. O navegador pode trocar o endereço
     da inscrição sozinho, e o servidor apaga a que parou de responder: sem isso a
     pessoa via "ligado" na tela e não recebia mais nada;
   - guarda o fuso do aparelho, se mudou.
   No app de loja o aparelho já se registra de novo a cada abertura (AvisosDoDia). */
const CHAVE_EM_DIA = "cria_avisos_em_dia";

export function precisaPorEmDia(ultimaVez: string | null, agora: number): boolean {
  const t = Number(ultimaVez);
  return !Number.isFinite(t) || t <= 0 || agora - t >= 86_400_000;
}

export async function porAvisosEmDia(userId: string): Promise<void> {
  try {
    const agora = Date.now();
    if (!precisaPorEmDia(localStorage.getItem(CHAVE_EM_DIA), agora)) return;
    localStorage.setItem(CHAVE_EM_DIA, String(agora));
    if (ehAppNativo()) {
      if ((await estadoDosAvisos()) === "ligado") await guardarFuso(userId);
      return;
    }
    if (!pushSupported() || Notification.permission !== "granted") return;
    if (!(await isPushEnabled())) return;
    // Permissão já dada e inscrição viva: enablePush só regrava, não pergunta nada.
    const r = await enablePush(userId);
    if (r.ok) await guardarFuso(userId);
  } catch { /* fica pra próxima abertura */ }
}
