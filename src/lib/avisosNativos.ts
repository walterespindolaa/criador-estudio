/* AVISOS DO APP DE LOJA (Walter, 26/11/2026, item 3 aprovado). Notificação
   local, marcada no próprio celular: não depende de servidor, de APNs nem de
   Firebase, então funciona já. Dois avisos por dia com post marcado:
   - 9h: "Seu post de hoje", com o botão "Abrir roteiro".
   - No melhor horário (lib/bestTimes): "Hora boa pra postar", com "Abrir o post".
   Toda vez que o app abre, apaga os avisos antigos do Cria e marca de novo os
   próximos 7 dias, então post mudado de dia não deixa aviso errado. */

import { bestTimes } from "@/lib/bestTimes";
import { horaEmSilencio } from "../../supabase/functions/_shared/avisos-regras";

export type PostParaAviso = {
  id: string;
  title: string;
  platform: string | null;
  scheduled_date: string | null;
  status: string | null;
};

type AvisoMarcado = {
  id: number;
  title: string;
  body: string;
  schedule: { at: Date; allowWhileIdle: boolean };
  actionTypeId: string;
  extra: { rota: string };
};

/* DOIS AVISOS IGUAIS ÀS 9H (Walter, 29/12/2026). Com o push da Apple ligado, o
   resumo do dia do servidor (daily-notifications, tipo resumo_dia) chega às 9h
   falando do mesmo post que o "Seu post de hoje" daqui. Fica um só: quando este
   aparelho já provou que recebe push do servidor (lib/pushApp grava esta
   chave), o aviso local das 9h não é marcado. O "Hora boa pra postar" continua,
   então o dia nunca fica sem aviso, mesmo se o resumo do servidor não sair
   (categoria desligada ou teto do dia). Sem a prova, nada muda. */
export const CHAVE_PUSH_CHEGA = "cria-push-app-chega";

function servidorJaAvisaDeManha(): boolean {
  try { return localStorage.getItem(CHAVE_PUSH_CHEGA) === "1"; } catch { return false; }
}

const BASE_ID = 7_000_000;
const PUBLICADO = new Set(["publicado", "postado"]);

function dataLocal(iso: string, hora: number, minuto = 0): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d, hora, minuto, 0, 0);
}

/* Monta os avisos (função pura, testada à parte). */
export function montarAvisos(posts: PostParaAviso[], agora = new Date(), opcoes: { semAvisoDaManha?: boolean } = {}): AvisoMarcado[] {
  const porDia = new Map<string, PostParaAviso[]>();
  for (const p of posts) {
    if (!p.scheduled_date || PUBLICADO.has((p.status ?? "").toLowerCase())) continue;
    const lista = porDia.get(p.scheduled_date) ?? [];
    lista.push(p);
    porDia.set(p.scheduled_date, lista);
  }
  const avisos: AvisoMarcado[] = [];
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  for (let i = 0; i < 7; i++) {
    const dia = new Date(hoje.getTime() + i * 86_400_000);
    const iso = `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, "0")}-${String(dia.getDate()).padStart(2, "0")}`;
    const doDia = porDia.get(iso);
    if (!doDia?.length) continue;
    const primeiro = doDia[0];
    const rota = `/app/criando?post=${primeiro.id}`;

    const manha = dataLocal(iso, 9);
    if (manha > agora && !opcoes.semAvisoDaManha) {
      avisos.push({
        id: BASE_ID + i * 10 + 1,
        title: doDia.length > 1 ? `Seus ${doDia.length} posts de hoje` : "Seu post de hoje",
        body: primeiro.title || "Sem título ainda",
        schedule: { at: manha, allowWhileIdle: true },
        actionTypeId: "POST_DE_HOJE",
        extra: { rota },
      });
    }

    // Próximo horário bom depois das 10h que ainda não passou (o das 9h já
    // lembrou do post).
    const slot = bestTimes(primeiro.platform).slots.map((s) => s.split(":").map(Number))
      // Nunca dentro do silêncio da noite (22h às 7h), mesmo que a rede tenha pico lá.
      .find(([h, m]) => h >= 10 && !horaEmSilencio(h) && dataLocal(iso, h, m ?? 0) > agora);
    if (slot) {
      const hora = dataLocal(iso, slot[0], slot[1] ?? 0);
      avisos.push({
        id: BASE_ID + i * 10 + 2,
        title: "Hora boa pra postar",
        body: `${String(slot[0]).padStart(2, "0")}h é quando mais gente aparece. "${primeiro.title || "Seu post"}" está esperando.`,
        schedule: { at: hora, allowWhileIdle: true },
        actionTypeId: "HORA_BOA",
        extra: { rota },
      });
    }
  }
  return avisos;
}

export function ehAvisoDoCria(id: number): boolean {
  return id >= BASE_ID && id < BASE_ID + 100;
}

export async function marcarAvisos(posts: PostParaAviso[]): Promise<void> {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const avisos = montarAvisos(posts, new Date(), { semAvisoDaManha: servidorJaAvisaDeManha() });

  const pendentes = await LocalNotifications.getPending();
  const nossos = pendentes.notifications.filter((n) => ehAvisoDoCria(n.id));
  if (nossos.length) await LocalNotifications.cancel({ notifications: nossos.map((n) => ({ id: n.id })) });
  if (!avisos.length) return;

  /* Walter, 29/12/2026: aqui o app pedia a permissão do sistema sozinho, ao
     abrir, na primeira vez que havia post marcado. O pedido do iPhone só aparece
     uma vez e caía sem explicação nenhuma: quem negava ali ficava sem aviso pra
     sempre. Agora este ponto só marca os avisos se a permissão JÁ foi dada. Quem
     pede é o convite com explicação (cartão do cadastro, banner do Início,
     convite depois de agendar e Configurações), sempre a partir de um toque. */
  const perm = await LocalNotifications.checkPermissions();
  if (perm.display !== "granted") return;

  await LocalNotifications.registerActionTypes({
    types: [
      { id: "POST_DE_HOJE", actions: [{ id: "abrir", title: "Abrir roteiro", foreground: true }] },
      { id: "HORA_BOA", actions: [{ id: "abrir", title: "Abrir o post", foreground: true }] },
    ],
  });
  await LocalNotifications.schedule({ notifications: avisos });
}

/* CONTADOR NO ÍCONE (26/11/2026, item 8): posts de hoje ainda não publicados
   + aprovações pendentes. Só no iPhone (ios/App/App/Contador.swift); no
   Android o número no ícone depende do aparelho e vem dos próprios avisos. */
export function contarParaIcone(posts: PostParaAviso[], aprovacoesPendentes: number, agora = new Date()): number {
  const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
  const deHoje = posts.filter((p) => p.scheduled_date === hoje && !PUBLICADO.has((p.status ?? "").toLowerCase())).length;
  return deHoje + Math.max(0, aprovacoesPendentes);
}

const contador: { p?: { definir(o: { n: number }): Promise<void> } } = {};
export async function definirContador(n: number): Promise<void> {
  const { registerPlugin, Capacitor } = await import("@capacitor/core");
  if (Capacitor.getPlatform() !== "ios") return;
  contador.p ??= registerPlugin<{ definir(o: { n: number }): Promise<void> }>("Contador");
  await contador.p.definir({ n });
}
