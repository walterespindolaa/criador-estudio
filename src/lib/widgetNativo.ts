/* WIDGETS DO APP DO IPHONE (Walter, 26/11/2026: "Sim, faz todos"). O widget não
   roda o site: ele lê um retrato que o app grava na pasta comum (App Group) ao
   abrir e ao voltar pra ele (components/nativo/AvisosDoDia). Aqui se monta esse
   retrato: post de hoje, meta da semana e os 7 dias. Desde 29/11/2026 leva
   também o papel aberto e os dados da social mídia e do prestador
   (widgetPapeis.ts), lidos pelos widgets, pela Siri e pelos atalhos do ícone. */

import { bestTimes } from "@/lib/bestTimes";
import type { DadosPrestador, DadosSocial, Papel } from "@/lib/widgetPapeis";

export type PostDaSemana = {
  id: string;
  title: string;
  format: string | null;
  status: string | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  published_at: string | null;
  /** Rede do post (coluna platform). Opcional: quem chama pode não trazer. */
  platform?: string | null;
};

export type EstadoDia = "feito" | "hoje" | "marcado" | "vazio";
type PostDoDia = { id: string; titulo: string; formato: string; status: string; hora: string | null; rede?: string | null };
/* Walter, 29/12/2026 ("melhore os widgets visto que temos mais funcoes"): a
   fila dos próximos posts, com o dia e os minutos desde a meia-noite, pro
   widget passar pro post seguinte sozinho quando o horário chega, sem o app
   aberto. Só título, formato, rede e horário: nada sensível. */
export type ProximoPost = PostDoDia & { dia: string; min: number | null };
export type DadosWidget = {
  logado: boolean;
  atualizado: number;
  /** Dia do retrato (AAAA-MM-DD). O widget vira o dia sozinho usando porDia. */
  dia: string;
  hoje: PostDoDia | null;
  porDia: Record<string, PostDoDia>;
  qtdHoje: number;
  meta: { feitos: number; total: number };
  semana: { letra: string; estado: EstadoDia; qtd?: number }[];
  /** Até 8 posts ainda não publicados, de hoje em diante, na ordem em que saem. */
  proximos?: ProximoPost[];
  /** Horários bons de hoje (minutos desde a meia-noite), da heurística do app. */
  horasBoas?: number[];
  papel?: Papel;
  papeis?: Papel[];
  sequencia?: { semanas: number; recorde: number };
  social?: DadosSocial | null;
  prestador?: DadosPrestador | null;
};

const PUBLICADO = new Set(["publicado", "postado"]);
const LETRAS = ["S", "T", "Q", "Q", "S", "S", "D"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function inicioDaSemana(agora = new Date()): Date {
  const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const dow = (d.getDay() + 6) % 7; // segunda = 0
  d.setDate(d.getDate() - dow);
  return d;
}

const FORMATO: Record<string, string> = { reels: "Reels", reel: "Reels", carrossel: "Carrossel", carousel: "Carrossel", stories: "Stories", story: "Stories", post: "Post", foto: "Post", video: "Vídeo", short: "Shorts", shorts: "Shorts" };
// Os nomes da tela (src/lib/constants.ts STATUS_OPTIONS): roteiro é Planejamento, gravando é Produzindo, editando é Pronto.
const REDE: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", facebook: "Facebook" };
/** "18:30:00" vira 1110 (minutos desde a meia-noite); sem horário, null. */
export function minutosDoDia(h: string | null | undefined): number | null {
  const m = (h ?? "").match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
const STATUS: Record<string, string> = { ideia: "Ideia", roteiro: "Planejamento", gravando: "Produzindo", editando: "Pronto", agendado: "Agendado" };

export function montarDadosWidget(posts: PostDaSemana[], metaSemanal: number | null, agora = new Date()): DadosWidget {
  const seg = inicioDaSemana(agora);
  const hojeIso = iso(agora);
  const publicados = posts.filter((p) => PUBLICADO.has((p.status ?? "").toLowerCase()));
  const diaPublicado = (p: PostDaSemana) => (p.published_at ? iso(new Date(p.published_at)) : p.scheduled_date);

  const semana = LETRAS.map((letra, i) => {
    const d = new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + i);
    const dIso = iso(d);
    const estado: EstadoDia = publicados.some((p) => diaPublicado(p) === dIso) ? "feito"
      : dIso === hojeIso ? "hoje"
      : posts.some((p) => p.scheduled_date === dIso) ? "marcado" : "vazio";
    return { letra, estado, qtd: posts.filter((p) => p.scheduled_date === dIso).length };
  });

  const doDia = (dIso: string) => posts
    .filter((p) => p.scheduled_date === dIso && !PUBLICADO.has((p.status ?? "").toLowerCase()))
    .sort((a, b) => (a.scheduled_time ?? "99").localeCompare(b.scheduled_time ?? "99"));
  const resumo = (p: PostDaSemana): PostDoDia => ({
    id: p.id,
    titulo: p.title || "Sem título ainda",
    formato: FORMATO[(p.format ?? "").toLowerCase()] ?? (p.format ? p.format[0].toUpperCase() + p.format.slice(1) : "Post"),
    status: STATUS[(p.status ?? "").toLowerCase()] ?? "Em criação",
    hora: p.scheduled_time ? p.scheduled_time.slice(0, 5).replace(":00", "h").replace(/^(\d\d):(\d\d)$/, "$1h$2") : null,
    rede: REDE[(p.platform ?? "").toLowerCase()] ?? null,
  });
  const deHoje = doDia(hojeIso);
  const porDia: Record<string, PostDoDia> = {};
  for (const dIso of new Set(posts.map((x) => x.scheduled_date).filter(Boolean) as string[])) {
    const primeiro = doDia(dIso)[0];
    if (primeiro) porDia[dIso] = resumo(primeiro);
  }
  const fimSemana = new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + 7);
  const feitos = publicados.filter((x) => {
    const d = x.published_at ? new Date(x.published_at) : x.scheduled_date ? new Date(`${x.scheduled_date}T12:00:00`) : null;
    return !!d && d >= seg && d < fimSemana;
  }).length;

  const proximos: ProximoPost[] = posts
    .filter((p) => !!p.scheduled_date && p.scheduled_date >= hojeIso && !PUBLICADO.has((p.status ?? "").toLowerCase()))
    .sort((a, b) => `${a.scheduled_date} ${a.scheduled_time ?? "99"}`.localeCompare(`${b.scheduled_date} ${b.scheduled_time ?? "99"}`))
    .slice(0, 8)
    .map((p) => ({ ...resumo(p), dia: p.scheduled_date as string, min: minutosDoDia(p.scheduled_time) }));
  const horasBoas = bestTimes(deHoje[0]?.platform).slots.map(minutosDoDia).filter((m): m is number => m !== null);

  return {
    logado: true,
    atualizado: agora.getTime(),
    dia: hojeIso,
    hoje: deHoje[0] ? resumo(deHoje[0]) : null,
    porDia,
    qtdHoje: deHoje.length,
    meta: { feitos, total: Math.max(1, metaSemanal ?? 3) },
    semana,
    proximos,
    horasBoas,
  };
}

const guardado: { p?: { salvar(o: { dados: string }): Promise<void> } } = {};
/* Grava o retrato e pede pro aparelho redesenhar os widgets (iPhone e Android). */
export async function salvarDadosWidget(dados: DadosWidget | { logado: false }): Promise<void> {
  const { registerPlugin, Capacitor } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform()) return;
  guardado.p ??= registerPlugin<{ salvar(o: { dados: string }): Promise<void> }>("DadosWidget");
  await guardado.p.salvar({ dados: JSON.stringify(dados) });
}
