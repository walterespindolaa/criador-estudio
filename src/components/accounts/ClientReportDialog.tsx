import DOMPurify from "dompurify";
import { isValidElement, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Check, Download, Sparkles, Link2, Mail, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePdfExport, encaixarFolhas } from "@/hooks/usePdfExport";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveAccount } from "@/contexts/AccountContext";
import { clientReportInsight } from "@/lib/ai/claude";
import { useCrmClients } from "@/hooks/useCrm";
import { useCriaClientProfiles } from "@/hooks/useManagerClientCria";
import { parseDateOnly, toISODateBR, hojeBR } from "@/lib/date-br";
import { FORMATO_DA_MIDIA, midiasForaDoCria } from "@/lib/relatorioForaDoCria";
import { FORMAT_LABELS, normalizarFormato } from "@/lib/constants";
import type { ExternalClient, ExternalPost } from "@/hooks/useCriaPost";
import { AssinaturaCria } from "@/components/publico/AssinaturaCria";
import { MarcaRedonda, MarcaBarra } from "@/components/shared/MarcaRedonda";
import { firstRefLink } from "@/lib/refLinks";
import {
  computeCrossAnalysis, crossHeadlines, computeAudienceBreakdown, computeStoriesSummary, interacoesDe,
  fmtNum, type CrossItem, type AudienceLike, type StoryLike,
} from "@/components/insights/insightsUtils";

const sbRpcR = supabase.rpc.bind(supabase) as unknown as (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
// Acesso "solto" a tabelas que ou já existem em types.ts (agenda_captures) ou
// ainda não foram regeneradas nos tipos (client_report_notes, tabela nova). Mesmo
// padrão de src/hooks/useAgenda.ts.
type AnyTable = (table: string) => ReturnType<typeof supabase.from>;
const sbFrom = supabase.from.bind(supabase) as unknown as AnyTable;

// Uma captação (gravação) do cliente, resumida pro relatório.
type CaptureRow = {
  id: string; capture_date: string; capture_time: string | null;
  status: string | null; location: string | null; converted_post_id: string | null;
  // Duração estimada em horas (1..5; 5 = "5h ou mais"), opcional/defensiva.
  duration_hours?: number | null;
  // Nota/briefing que a social mídia deixou na captação (agenda). É o que a
  // Gabriela pediu pra aparecer no relatório ("Vídeos ADS Yasmin" etc).
  note: string | null; team: string | null;
};
type IgMediaRow = {
  caption: string | null; media_type: string | null; permalink: string | null;
  thumbnail_url: string | null; posted_at: string | null; metrics: Record<string, number> | null;
  // Vínculo com a peça que a agência produziu no Cria Post (external_post), quando houver.
  post_id?: string | null;
  linked_title?: string | null; linked_format?: string | null; linked_hook?: string | null;
  linked_linha?: string | null;
};
// Série diária da conta (seguidores/alcance). A RPC só devolve `daily` depois da
// migration nova (ver entrega); antes disso vem undefined e a seção some sozinha.
type IgDailyRow = { date: string; followers: number | null; reach: number | null };
// Retorno da RPC get_client_ig_report (mídias + demografia + stories do cliente).
type IgReport = { media: IgMediaRow[]; audience: AudienceLike[]; stories: StoryLike[]; daily: IgDailyRow[] };
const MEDIA_PT: Record<string, string> = { IMAGE: "Imagem", VIDEO: "Reels", REELS: "Reels", CAROUSEL_ALBUM: "Carrossel" };

/* O QUE ENTRA NO RELATÓRIO (Gabriela, 02/12/2026: "tem como colocar um filtro
   pra eu tirar o stories?"). Formatos e seções que a social mídia liga e
   desliga; o que sai some dos números, da prévia, do PDF e da análise da IA.
   Guardado por cliente, no aparelho. */
type GrupoFormato = "reels" | "carrossel" | "foto" | "story";
const GRUPOS_FORMATO: { key: GrupoFormato; label: string }[] = [
  { key: "reels", label: "Reels e vídeos" }, { key: "carrossel", label: "Carrossel" },
  { key: "foto", label: "Estático" }, { key: "story", label: "Stories" },
];
const SECOES_RELATORIO = [
  { key: "leitura", label: "O que o período mostrou" },
  { key: "pecas", label: "Lista de peças" },
  { key: "ig", label: "Desempenho no Instagram" },
  { key: "produzimos", label: "Peças e resultado" },
  { key: "direcionamento", label: "Direcionamento" },
  { key: "audiencia", label: "Audiência" },
  { key: "captacao", label: "Captação" },
  { key: "reunioes", label: "Reuniões" },
  { key: "materiais", label: "Materiais" },
] as const;
const grupoDoFormato = (f?: string | null): GrupoFormato | null => {
  const n = normalizarFormato(f);
  if (n === "reels" || n === "video" || n === "shorts") return "reels";
  if (n === "carrossel" || n === "foto" || n === "story") return n;
  return null; // live, texto, documento: sem botão próprio, entram sempre
};
/** Blocos que são só título de seção ou de lista (pra não ficarem sozinhos no
 *  pé da folha nem ganharem "(continuação)" em cima). */
const ehTitulo = (n: ReactNode) => isValidElement(n) && /titulo|^pecas-|topo/.test(String(n.key ?? ""));
const GRUPO_DA_MIDIA: Record<string, GrupoFormato> = { REELS: "reels", VIDEO: "reels", CAROUSEL_ALBUM: "carrossel", IMAGE: "foto", STORY: "story" };

// Mesma conta de interações de todas as telas (ciclo 3 dos dados).
const engOf = (m: Record<string, number> | null) => interacoesDe(m);
/* VISUALIZAÇÕES NA FRENTE (Gabriela, 01/12/2026: "tem como mudar pra aparecer as
   visualizacoes?"). O Instagram mostra visualizações (1.549) e o relatório
   mostrava só alcance (571, contas únicas). Agora a visualização é o número
   principal da linha e o alcance segue logo depois. Reels antigos vêm em plays. */
const viewsOf = (m: Record<string, number> | null) => Number(m?.views ?? m?.plays) || 0;
/** Texto longo em partes de até ~700 letras, quebrando em linha e, se uma linha
 *  sozinha for maior, em frase. Pra um briefing enorme não estourar a folha. */
function partesDoTexto(texto: string, max = 700): string[] {
  if (!texto) return [];
  const pedacos: string[] = [];
  texto.split("\n").forEach((linha) => {
    if (linha.length <= max) { pedacos.push(linha); return; }
    let atual = "";
    linha.split(/(?<=[.!?])\s+/).forEach((frase) => {
      if (atual && (atual + " " + frase).length > max) { pedacos.push(atual); atual = frase; }
      else atual = atual ? `${atual} ${frase}` : frase;
    });
    if (atual) pedacos.push(atual);
  });
  const partes: string[] = [];
  let atual = "";
  pedacos.forEach((p) => {
    if (atual && (atual.length + p.length + 1) > max) { partes.push(atual); atual = p; }
    else atual = atual ? `${atual}\n${p}` : p;
  });
  if (atual) partes.push(atual);
  return partes;
}

/** Número curto pra linha secundária do PDF: 3.499 vira "3,5 mil". */
const numCurto = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(".", ",").replace(",0", "")} mil` : n.toLocaleString("pt-BR"));

const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// ── Status do fluxo (as MESMAS cinco colunas do kanban do Cria Post) ──
// O relatório antigo só contava aprovado/pendente/ajuste_solicitado, então post
// "postado" e "em produção" sumiam da conta e o cliente via 14 posts com tudo
// zerado. A lista abaixo é a fonte única e tem que espelhar APPROVAL_COLS.
const STATUS_KEYS = ["postado", "aprovado", "pendente", "ajuste_solicitado", "em_producao"] as const;
type StatusKey = (typeof STATUS_KEYS)[number];
const STATUS_LABEL: Record<StatusKey, string> = {
  postado: "Publicados",
  aprovado: "Aprovados",
  pendente: "Aguardando você",
  ajuste_solicitado: "Em ajuste",
  em_producao: "Em produção",
};
const statusOf = (p: ExternalPost): StatusKey =>
  (STATUS_KEYS as readonly string[]).includes(p.approval_status ?? "")
    ? (p.approval_status as StatusKey)
    : "pendente";

const DAY_MS = 86400000;

// Dia (YYYY-MM-DD, fuso BR) em que o post foi publicado. Só existe pra quem já
// está em "postado": a data planejada é o dia que foi ao ar; sem ela, caímos no
// instante em que a peça foi movida pra postado.
function publishedDayOf(p: ExternalPost): string | null {
  if (statusOf(p) !== "postado") return null;
  if (p.scheduled_date) return p.scheduled_date;
  if (p.approval_updated_at) return toISODateBR(new Date(p.approval_updated_at));
  return p.created_at ? toISODateBR(new Date(p.created_at)) : null;
}

type PeriodStats = {
  posts: ExternalPost[];
  publishedPosts: ExternalPost[];
  total: number;
  published: number;
  byStatus: Record<StatusKey, number>;
  byFormat: Record<string, number>;
  byPlatform: Record<string, number>;
  publishedDays: Set<string>;
  // Média de dias entre criar a peça e o cliente aprovar. Só dá pra medir o
  // ciclo inteiro: não existe histórico de transições no banco (ver entrega).
  cycleDays: number | null;
  cycleSample: number;
};

// Um post "pertence" ao período pela data em que ele acontece no FEED do cliente:
// a data de PUBLICAÇÃO (se já foi ao ar) ou, na falta dela, a data de AGENDAMENTO.
// NÃO usamos mais created_at: peça criada em junho e publicada em julho é conteúdo
// de julho; peça criada em julho mas agendada pra agosto é conteúdo de agosto.
// Antes o created_at entrava no filtro, e por isso o relatório de julho mostrava
// peça de agosto (e o "publicados" contava peça de fora do mês) (o bug que o
// cliente recebeu. Agora TODO número do relatório reflete só o período selecionado.
function buildStats(all: ExternalPost[], since: Date, until: Date): PeriodStats {
  const sinceDay = toISODateBR(since);
  // `until` é exclusivo; comparação de string precisa do último dia incluído.
  const untilDay = toISODateBR(new Date(until.getTime() - 1));
  const dayIn = (s: string | null) => !!s && s >= sinceDay && s <= untilDay;
  // Data que define o mês do post: publicação (se postado) ou agendamento.
  const refDayOf = (p: ExternalPost): string | null => publishedDayOf(p) ?? p.scheduled_date;

  // O relatório do cliente é de ENTREGA, não de bastidor:
  // 1. Peça EM PRODUÇÃO nunca entra. É trabalho interno; o cliente recebendo uma
  //    lista de "Em produção" acha que está pagando por post que não existe.
  // 2. Peça SEM DATA também não entra (era ela que fazia a lista encher de
  //    "Em produção" sem dia nenhum).
  // 3. Nada de FUTURO: post agendado pra depois de hoje ainda não foi entregue.
  const hojeDia = toISODateBR(new Date());
  const posts = all.filter((p) => {
    if (statusOf(p) === "em_producao") return false;
    const ref = refDayOf(p);
    if (!ref) return false;
    return dayIn(ref) && ref <= hojeDia;
  });

  const byStatus = Object.fromEntries(STATUS_KEYS.map((k) => [k, 0])) as Record<StatusKey, number>;
  const byFormat: Record<string, number> = {};
  const byPlatform: Record<string, number> = {};
  const publishedDays = new Set<string>();
  const publishedPosts: ExternalPost[] = [];
  let cycleSum = 0;
  let cycleSample = 0;

  for (const p of posts) {
    byStatus[statusOf(p)] += 1;
    // Agrupa pelo formato CANÔNICO: "Reels"/"reels"/variações contam no mesmo
    // balde, senão o "POR FORMATO" listava o mesmo formato repetido.
    const fmtKey = normalizarFormato(p.format) || "outro";
    byFormat[fmtKey] = (byFormat[fmtKey] ?? 0) + 1;
    byPlatform[p.platform] = (byPlatform[p.platform] ?? 0) + 1;
    const day = publishedDayOf(p);
    if (dayIn(day)) { publishedDays.add(day!); publishedPosts.push(p); }
    if (statusOf(p) === "aprovado" && p.approval_updated_at && p.created_at) {
      const d = (new Date(p.approval_updated_at).getTime() - new Date(p.created_at).getTime()) / DAY_MS;
      if (d >= 0 && d < 180) { cycleSum += d; cycleSample += 1; }
    }
  }

  return {
    posts, publishedPosts,
    total: posts.length,
    published: publishedPosts.length,
    byStatus, byFormat, byPlatform, publishedDays,
    cycleDays: cycleSample > 0 ? cycleSum / cycleSample : null,
    cycleSample,
  };
}

// Título legível de uma mídia do IG: prefere o nome da peça que a agência
// produziu; sem vínculo, usa o começo da legenda.
const mediaTitle = (r: IgMediaRow) =>
  r.linked_title
  || (r.caption ? r.caption.replace(/\s+/g, " ").trim().slice(0, 70) : "")
  || MEDIA_PT[r.media_type ?? ""]
  || "Publicação";

// Somatório de desempenho de um conjunto de mídias do IG. Extraído pra fora do
// componente porque agora roda duas vezes: período atual e período anterior.
function perfOf(rows: IgMediaRow[]) {
  const sum = (k: string) => rows.reduce((a, r) => a + (Number(r.metrics?.[k]) || 0), 0);
  const views = rows.reduce((a, r) => a + (Number(r.metrics?.views ?? r.metrics?.plays) || 0), 0);
  const reach = sum("reach");
  const interactions = sum("total_interactions") || (sum("likes") + sum("comments") + sum("saved") + sum("shares"));
  return {
    has: rows.length > 0,
    posts: rows.length,
    reach, likes: sum("likes"), comments: sum("comments"), saved: sum("saved"), views, interactions,
    // Taxa de engajamento sobre alcance. Sem alcance não inventamos nada.
    engRate: reach > 0 ? (interactions / reach) * 100 : null,
    days: new Set(rows.filter((r) => r.posted_at).map((r) => toISODateBR(new Date(r.posted_at!)))).size,
  };
}

// ── Comparação com o período anterior ──
// `prev = null` significa "não dá pra comparar" e vira "primeiro período" na tela.
type Delta = { dir: "up" | "down" | "flat"; pct: number | null; prev: number; diff: number } | null;
function deltaOf(cur: number, prev: number | null): Delta {
  if (prev === null) return null;
  const diff = Math.round((cur - prev) * 10) / 10;
  const dir = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  // Divisão por zero: sair de 0 pra qualquer coisa não tem percentual honesto.
  const pct = prev === 0 ? null : Math.round((diff / prev) * 100);
  return { dir, pct, prev, diff };
}

export type ReportPeriod = { key: string; label: string; since: Date; until: Date };

// Período equivalente imediatamente anterior. Mês fechado vira o mês anterior
// inteiro (julho contra junho); janela solta ("últimos 30 dias") vira a janela
// de mesma duração logo antes.
function previousOf(p: ReportPeriod): { since: Date; until: Date; label: string } {
  const s = p.since, u = p.until;
  const isFullMonth =
    s.getDate() === 1 && u.getDate() === 1 &&
    (u.getFullYear() * 12 + u.getMonth()) - (s.getFullYear() * 12 + s.getMonth()) === 1;
  if (isFullMonth) {
    const prev = new Date(s.getFullYear(), s.getMonth() - 1, 1);
    return { since: prev, until: s, label: `${MONTHS[prev.getMonth()]} de ${prev.getFullYear()}` };
  }
  const span = u.getTime() - s.getTime();
  const days = Math.max(1, Math.round(span / DAY_MS));
  return { since: new Date(s.getTime() - span), until: s, label: `os ${days} dias anteriores` };
}

function startOfDay(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  return out;
}

// Presets rápidos + últimos meses fechados. `until` é sempre exclusivo.
function buildPeriods(): ReportPeriod[] {
  const now = new Date();
  const tomorrow = startOfDay(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const d7 = startOfDay(now);
  d7.setDate(d7.getDate() - 6);
  const d30 = startOfDay(now);
  d30.setDate(d30.getDate() - 29);
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const out: ReportPeriod[] = [
    { key: "7d", label: "Últimos 7 dias", since: d7, until: tomorrow },
    { key: "30d", label: "Últimos 30 dias", since: d30, until: tomorrow },
    { key: "mes-passado", label: `${MONTHS[lastMonth.getMonth()]} de ${lastMonth.getFullYear()}`, since: lastMonth, until: thisMonth },
    { key: "este-mes", label: `Este mês (${MONTHS[thisMonth.getMonth()]})`, since: thisMonth, until: nextMonth },
  ];
  // Só 2 meses fechados além do mês passado: a lista com 6 meses virava um
  // paredão de chips. Quem quer mais atrás usa o De/Até.
  for (let i = 2; i <= 3; i++) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({
      key: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`,
      label: `${MONTHS[m.getMonth()]} de ${m.getFullYear()}`,
      since: m,
      until: new Date(m.getFullYear(), m.getMonth() + 1, 1),
    });
  }
  return out;
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client: ExternalClient;
  posts: ExternalPost[];
  managerName?: string;
  // Preset vindo do "Relatório rápido" ("7d" | "30d" | "mes-passado" | "este-mes" | "custom").
  initialPeriodKey?: string;
  // Período personalizado (YYYY-MM-DD, de/até inclusivos). Quando ambos vêm preenchidos,
  // vira uma opção "Período" no seletor, usada em vez dos presets.
  customSince?: string;
  customUntil?: string;
};

// Cores fixas (hex), html2canvas não lê variáveis CSS em oklch.
/* REBRANDING DO RELATÓRIO (Walter, 01/12/2026, mockup aprovado RelCliente1/2/3):
   tinta preta, borda areia, fundo creme, capa rosa com bolas de cor e títulos
   em Baloo. Mesmos blocos e mesmos dados de antes; só a roupa mudou.
   Nada de conic-gradient nem color-mix aqui: o html2canvas do PDF não pinta. */
const C = {
  ink: "#0A0A0A", sub: "#6C6861", line: "#EFE7DA", soft: "#F3EEE5",
  brand: "#EA4918", green: "#01A652", amber: "#B88A00", orange: "#C93A0F",
  // Paleta oficial do Cria (mesma da LP) pra capa e acentos, no tom "apresentação".
  creme: "#FFD9E8", cremeCard: "#FBF7EF",
  laranja: "#EA4918", verde: "#01A652", azul: "#0061EE",
  rosa: "#FF77B9", amarelo: "#FFCF03", lilas: "#8D93F2",
};
const BALOO = "'Baloo 2', 'Nunito Sans', sans-serif";
/** Largura de cada folha A4 da prévia e do PDF, em px (ver escalaPrevia). */
const LARGURA_FOLHA = 560;
// Aro dos stories no PDF: gradiente linear (o conic não sai no html2canvas).
const ARO_PDF = "linear-gradient(135deg, #FFCF03, #EA4918 40%, #FF77B9 70%, #0061EE)";

// ── Editor "estilo WhatsApp" do recado/próximos passos ──
// Os marcadores CONTINUAM no texto (*negrito*, _itálico_, ## título, - tópico,
// --- divisor), mas o visual aplica na hora, enquanto digita. O conteúdo vive
// só em TEXT nodes com \n literais, então cursor e texto puro ficam fiéis.
const escRico = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inlineRico = (esc: string) =>
  esc.replace(/\*([^*\n]+)\*/g, "<b>*$1*</b>").replace(/_([^_\n]+)_/g, "<i>_$1_</i>");
function ricoParaHtml(texto: string): string {
  // \u200b na linha final vazia: sem ele, o Enter no fim do texto não cria uma
  // linha visível (pre-wrap ignora a última linha vazia) e parecia que o
  // parágrafo "não funcionava". O zero-width é removido em toda leitura.
  const fecho = texto.endsWith("\n") ? "\u200b" : "";
  return (texto + fecho).split("\n").map((linha) => {
    const esc = escRico(linha);
    const t = linha.trim();
    if (/^[-\u2013]{3,}$/.test(t)) return `<span style="color:#9ca3af">${esc}</span>`;
    if (/^#{1,3}\s+/.test(t)) return `<span style="font-weight:800">${inlineRico(esc)}</span>`;
    const mb = esc.match(/^(\s*)((?:-|\u2022|\*)\s)([\s\S]*)$/);
    if (mb && /^([-\u2022]|\*)\s/.test(t)) {
      return `${mb[1]}<span style="color:#EA4918;font-weight:700">${mb[2]}</span>${inlineRico(mb[3])}`;
    }
    return inlineRico(esc);
  }).join("\n");
}

// Colar preservando a formatação: converte o HTML da área de transferência
// (Docs, Word, Notion, site) pros marcadores do editor. Negrito vira *texto*,
// itálico _texto_, título vira ## , item de lista vira - , hr vira ---.
function htmlParaRico(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const envolve = (s: string, m: string) => {
    const p = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!p || !p[2] || p[2].includes("\n")) return s;
    return `${p[1]}${m}${p[2]}${m}${p[3]}`;
  };
  const serial = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) return (n.textContent ?? "").replace(/\u00a0/g, " ").replace(/[\r\n\t]+/g, " ");
    if (n.nodeType !== Node.ELEMENT_NODE) return "";
    const el = n as HTMLElement;
    const tag = el.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "META" || tag === "TITLE") return "";
    if (tag === "BR") return "\n";
    if (tag === "HR") return "\n---\n";
    let filhos = Array.from(el.childNodes).map(serial).join("");
    const style = el.getAttribute("style") ?? "";
    // Google Docs embrulha o texto num <b style="font-weight:normal">: NÃO é negrito.
    const negrito = ((tag === "B" || tag === "STRONG") && !/font-weight:\s*normal/i.test(style)) || /font-weight:\s*(bold|[6-9]00)/i.test(style);
    const italico = tag === "I" || tag === "EM" || /font-style:\s*italic/i.test(style);
    if (negrito) filhos = envolve(filhos, "*");
    if (italico) filhos = envolve(filhos, "_");
    if (/^H[1-6]$/.test(tag)) return `\n## ${filhos.trim()}\n`;
    if (tag === "LI") return `\n- ${filhos.trim()}`;
    if (["P", "DIV", "UL", "OL", "TR", "TABLE", "BLOCKQUOTE", "SECTION", "ARTICLE", "PRE"].includes(tag)) return `\n${filhos}\n`;
    return filhos;
  };
  return serial(doc.body).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
}

type MarcadorTipo = "negrito" | "italico" | "titulo" | "topico" | "divisor";
const BOTOES_RICO: [MarcadorTipo, string, string, string][] = [
  ["negrito", "B", "font-bold", "Negrito (*texto*)"],
  ["italico", "I", "italic", "Itálico (_texto_)"],
  ["titulo", "T", "", "Título (## no começo da linha)"],
  ["topico", "•", "", "Tópico com bolinha (- no começo da linha)"],
  ["divisor", "―", "", "Divisor (linha de ---)"],
];

function EditorRico({ valor, onChange, placeholder, minHeight = 96, innerRef }: {
  valor: string; onChange: (v: string) => void; placeholder: string; minHeight?: number;
  innerRef?: { current: HTMLDivElement | null };
}) {
  const proprio = useRef<HTMLDivElement>(null);
  const ref = innerRef ?? proprio;

  // ACENTOS: enquanto o navegador compõe um dead key (´ + o = ó) NÃO se pode
  // reescrever o innerHTML, senão a composição é cancelada e vira apóstrofo.
  // Durante a composição a gente não mexe no DOM; no compositionend processa.
  const compondo = useRef(false);

  // DEBOUNCE: o DOM é a fonte durante a digitação; o estado do diálogo (que
  // re-renderiza a prévia A4 inteira) só recebe o texto depois de uma pausa.
  // Era ESSE re-render a cada tecla o delay do editor.
  const ultimoLocal = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emitir = (v: string) => {
    ultimoLocal.current = v;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; onChange(v); }, 350);
  };
  // Descarga imediata (blur): quem clica em Salvar/baixar logo depois de digitar
  // não pode perder os últimos caracteres do debounce.
  const emitirJa = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; if (ultimoLocal.current !== null) onChange(ultimoLocal.current); }
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Valor EXTERNO (restaurar nota, trocar período) entra no DOM; o que acabou
  // de sair daqui pelo debounce não pode voltar e pular o cursor.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (valor === ultimoLocal.current) return;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    ultimoLocal.current = null;
    if ((el.textContent ?? "").replace(/\u200b/g, "") !== valor) el.innerHTML = ricoParaHtml(valor);
  }, [valor, ref]);

  const leiaTexto = (el: HTMLDivElement) => (el.textContent ?? "").replace(/\u200b/g, "");
  const offsetAtual = (el: HTMLDivElement): number => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return leiaTexto(el).length;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.endContainer)) return leiaTexto(el).length;
    const pre = range.cloneRange();
    pre.selectNodeContents(el);
    pre.setEnd(range.endContainer, range.endOffset);
    return pre.toString().replace(/\u200b/g, "").length;
  };
  // Começo e fim da seleção em offsets do texto puro (pra substituir a seleção
  // ao colar/Enter e pra FORMATAR o trecho selecionado).
  const selecaoAtual = (el: HTMLDivElement): [number, number] => {
    const sel = window.getSelection();
    const len = leiaTexto(el).length;
    if (!sel || sel.rangeCount === 0) return [len, len];
    const range = sel.getRangeAt(0);
    if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) return [len, len];
    const ini = el.ownerDocument.createRange();
    ini.selectNodeContents(el);
    ini.setEnd(range.startContainer, range.startOffset);
    const fim = el.ownerDocument.createRange();
    fim.selectNodeContents(el);
    fim.setEnd(range.endContainer, range.endOffset);
    return [ini.toString().replace(/\u200b/g, "").length, fim.toString().replace(/\u200b/g, "").length];
  };
  // Reescreve o conteúdo com destaque e devolve o cursor pro lugar.
  const define = (novo: string, cursor: number) => {
    const el = ref.current; if (!el) return;
    emitir(novo);
    el.innerHTML = ricoParaHtml(novo);
    posiciona(el, cursor);
  };
  // Insere texto puro na posição da seleção. É o caminho do Enter e do colar:
  // o execCommand virava <br>/<div> e a quebra SUMIA na leitura.
  const inserirTexto = (t: string) => {
    const el = ref.current; if (!el) return;
    const texto = leiaTexto(el);
    const [ini, fim] = selecaoAtual(el);
    define(texto.slice(0, ini) + t + texto.slice(fim), ini + t.length);
  };
  const posiciona = (el: HTMLDivElement, off: number) => {
    const sel = window.getSelection();
    if (!sel) return;
    let resta = off;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let no = walker.nextNode() as Text | null;
    while (no) {
      if (resta <= no.length) {
        const r = document.createRange();
        r.setStart(no, resta); r.collapse(true);
        sel.removeAllRanges(); sel.addRange(r);
        return;
      }
      resta -= no.length;
      no = walker.nextNode() as Text | null;
    }
    const r = document.createRange();
    r.selectNodeContents(el); r.collapse(false);
    sel.removeAllRanges(); sel.addRange(r);
  };
  const aoDigitar = () => {
    const el = ref.current; if (!el) return;
    if (compondo.current) return; // meio da composição de acento: o DOM fica quieto
    const texto = leiaTexto(el);
    const off = offsetAtual(el);
    emitir(texto);
    el.innerHTML = ricoParaHtml(texto);
    posiciona(el, off);
  };

  // Barra de formatação: negrito/itálico ENVOLVEM o trecho selecionado (ou
  // inserem um exemplo no cursor); título/tópico prefixam a(s) linha(s) da
  // seleção; divisor entra no cursor. Tudo pelo texto puro, sem execCommand.
  const aplicar = (tipo: MarcadorTipo) => {
    const el = ref.current; if (!el) return;
    el.focus();
    const texto = leiaTexto(el);
    const [ini, fim] = selecaoAtual(el);
    if (tipo === "negrito" || tipo === "italico") {
      const m = tipo === "negrito" ? "*" : "_";
      if (fim > ini) {
        define(texto.slice(0, ini) + m + texto.slice(ini, fim) + m + texto.slice(fim), fim + 2);
      } else {
        const ph = tipo === "negrito" ? "negrito" : "itálico";
        define(texto.slice(0, ini) + m + ph + m + texto.slice(fim), ini + ph.length + 2);
      }
      return;
    }
    if (tipo === "divisor") {
      const pre = ini === 0 || texto[ini - 1] === "\n" ? "" : "\n";
      define(texto.slice(0, ini) + pre + "---\n" + texto.slice(fim), ini + pre.length + 4);
      return;
    }
    const prefixo = tipo === "titulo" ? "## " : "- ";
    const inicioLinha = texto.lastIndexOf("\n", Math.max(0, ini - 1)) + 1;
    const quebraFim = texto.indexOf("\n", fim);
    const fimBloco = quebraFim === -1 ? texto.length : quebraFim;
    const bloco = texto.slice(inicioLinha, fimBloco);
    const novoBloco = bloco.split("\n").map((l) => (l.startsWith(prefixo) ? l : prefixo + l)).join("\n");
    define(texto.slice(0, inicioLinha) + novoBloco + texto.slice(fimBloco), inicioLinha + novoBloco.length);
  };

  return (
    <div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        {BOTOES_RICO.map(([tipo, icone, cls, titulo]) => (
          <button
            key={tipo}
            type="button"
            title={titulo}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => aplicar(tipo)}
            className={`h-7 w-7 rounded-lg border border-border bg-card text-xs text-foreground hover:bg-accent ${cls}`}
          >
            {icone}
          </button>
        ))}
        <span className="ml-1 text-[10px] font-body text-muted-foreground">selecione o trecho e clique · *negrito* · _itálico_ · ## título · - tópico</span>
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        className="editor-rico mt-1 w-full rounded-xl border border-border bg-card p-3 text-sm font-body text-foreground outline-none focus:border-primary"
        style={{ minHeight, maxHeight: 320, overflowY: "auto", whiteSpace: "pre-wrap" }}
        data-placeholder={placeholder}
        onInput={aoDigitar}
        onCompositionStart={() => { compondo.current = true; }}
        onCompositionEnd={() => { compondo.current = false; aoDigitar(); }}
        onBlur={emitirJa}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); inserirTexto("\n"); }
          // Atalhos de teclado de quem veio do Word/Docs.
          if ((e.metaKey || e.ctrlKey) && (e.key === "b" || e.key === "i")) { e.preventDefault(); aplicar(e.key === "b" ? "negrito" : "italico"); }
        }}
        onPaste={(e) => {
          e.preventDefault();
          // Com HTML na área de transferência, o negrito/itálico/lista colado
          // vira marcador em vez de sumir; sem HTML, cola o texto puro.
          const html = e.clipboardData.getData("text/html");
          const convertido = html ? htmlParaRico(html) : "";
          inserirTexto(convertido || e.clipboardData.getData("text/plain"));
        }}
      />
    </div>
  );
}

export function ClientReportDialog({ open, onOpenChange, client, posts: postsExternos, managerName, initialPeriodKey, customSince, customUntil }: Props) {
  const { exportPdf, exportPdfBlob } = usePdfExport();
  const { user } = useAuth();
  const { agencyOwnerId } = useActiveAccount();
  const queryClient = useQueryClient();
  const { data: crmClients = [] } = useCrmClients();
  const linked = useMemo(
    () => (client.crm_client_id ? crmClients.find((c) => c.id === client.crm_client_id) ?? null : null),
    [crmClients, client.crm_client_id],
  );

  // Marca da SOCIAL MÍDIA (agência) pro cabeçalho branded: a logo dela vive em
  // profiles.brand_logo_url do dono do tenant (funciona pra colaborador também,
  // via agencyOwnerId). Leitura defensiva: sem logo, o cabeçalho só não a mostra.
  const { data: agencyBrand } = useQuery<{ brand_logo_url: string | null } | null>({
    queryKey: ["report-agency-brand", agencyOwnerId],
    enabled: open && !!agencyOwnerId,
    queryFn: async () => {
      const { data, error } = await sbFrom("profiles")
        .select("brand_logo_url").eq("id", agencyOwnerId!).maybeSingle();
      if (error) throw error;
      return (data as { brand_logo_url: string | null } | null) ?? null;
    },
  });
  const agencyLogo = agencyBrand?.brand_logo_url ?? null;
  // Logo do cliente com fallback: logo do portal (external_clients) > logo do
  // cadastro central (crm_clients.logo) > avatar da conta Cria do cliente. Antes
  // a capa só olhava o portal e saía com a inicial mesmo com foto no cadastro.
  const { data: criaProfiles } = useCriaClientProfiles();
  const criaAvatar = linked?.cria_owner_id ? (criaProfiles?.[linked.cria_owner_id]?.avatar_url ?? null) : null;
  const logoCliente = client.logo_url || linked?.logo || criaAvatar || null;
  const reportRef = useRef<HTMLDivElement>(null);
  /* FOLHA DE LARGURA FIXA (Walter, 02/12/2026: o PDF da Gabi saiu com 14
     páginas quase vazias). A folha tinha a largura da coluna da tela e o texto
     tem tamanho fixo em px: numa tela larga a folha ficava enorme e o conteúdo
     virava uma faixa no topo. Agora a folha tem sempre LARGURA_FOLHA; a prévia
     só é ESCALADA pra caber na coluna, e a escala sai na hora da foto. */
  const colunaPreviaRef = useRef<HTMLDivElement>(null);
  const escalaRef = useRef<HTMLDivElement>(null);
  const [escalaPrevia, setEscalaPrevia] = useState(1);
  const [alturaPrevia, setAlturaPrevia] = useState<number | null>(null);
  useEffect(() => {
    if (!open || typeof ResizeObserver === "undefined") return;
    let ro: ResizeObserver | null = null;
    const t = window.setTimeout(() => {
      const col = colunaPreviaRef.current, folhas = reportRef.current;
      if (!col || !folhas) return;
      const ler = () => {
        const cs = getComputedStyle(col);
        const util = col.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const e = Math.min(1, Math.max(0.3, util / LARGURA_FOLHA));
        setEscalaPrevia((p) => (Math.abs(p - e) < 0.005 ? p : e));
        setAlturaPrevia(folhas.offsetHeight * e);
      };
      ler();
      ro = new ResizeObserver(ler);
      ro.observe(col); ro.observe(folhas);
    }, 0);
    return () => { window.clearTimeout(t); ro?.disconnect(); };
  }, [open]);
  /** Tira a escala da prévia durante a foto do PDF e devolve depois. */
  const semEscala = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const el = escalaRef.current;
    const antes = el?.style.transform ?? "";
    if (el) el.style.transform = "none";
    try { return await fn(); } finally { if (el) el.style.transform = antes; }
  };
  const editorRef = useRef<HTMLDivElement>(null);
  // Período custom (de/até): começa com o que veio do "Relatório rápido" (props),
  // mas a gestora pode mudar as datas aqui dentro pra extrair por um intervalo
  // específico. parseDateOnly evita o off-by-one de fuso; `until` é exclusivo.
  const [customFrom, setCustomFrom] = useState(customSince ?? "");
  const [customTo, setCustomTo] = useState(customUntil ?? "");
  const customPeriod = useMemo<ReportPeriod | null>(() => {
    if (!customFrom || !customTo || customFrom > customTo) return null;
    const since = parseDateOnly(customFrom);
    const until = parseDateOnly(customTo);
    until.setDate(until.getDate() + 1);
    const fmtBR = (s: string) => parseDateOnly(s).toLocaleDateString("pt-BR");
    return { key: "custom", label: `${fmtBR(customFrom)} a ${fmtBR(customTo)}`, since, until };
  }, [customFrom, customTo]);
  const periods = useMemo(
    () => (customPeriod ? [customPeriod, ...buildPeriods()] : buildPeriods()),
    [customPeriod],
  );
  const [periodKey, setPeriodKey] = useState(initialPeriodKey ?? "este-mes");
  const [downloading, setDownloading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [sharing, setSharing] = useState<"link" | "wa" | "mail" | null>(null);
  // Recado da social mídia: texto livre que ela escreve antes de mandar e que sai
  // no INÍCIO do relatório. Persistido por cliente+período quando dá (ver abaixo).
  const [notes, setNotes] = useState("");
  // Próximos passos (opcional): perspectiva pro próximo mês, sai no FINAL do
  // relatório. Salvo junto da nota, no mesmo registro do período.
  const [proximos, setProximos] = useState("");
  const [notesSaving, setNotesSaving] = useState(false);
  // Prints das métricas do Instagram que a social mídia sobe (a Gabriela cola o
  // print do app do IG e ele entra numa seção do relatório). Guardamos o caminho
  // no Storage e a URL assinada pra renderizar no preview e no PDF.
  const [metricShots, setMetricShots] = useState<{ path: string; url: string }[]>([]);
  const [uploadingShot, setUploadingShot] = useState(false);
  const shotInputRef = useRef<HTMLInputElement>(null);
  const recadoRef = useRef<HTMLDivElement>(null);
  // Barra de formatação da análise: só faz sentido quando há texto (ou o campo
  // está em foco). Antes ficava sempre visível pedindo negrito sem texto pra usar.
  const [analiseTemTexto, setAnaliseTemTexto] = useState(false);
  const [analiseFocada, setAnaliseFocada] = useState(false);

  const period = useMemo(
    () => periods.find((p) => p.key === periodKey) ?? periods.find((p) => p.key === "este-mes") ?? periods[0],
    [periods, periodKey],
  );

  // Intervalo do período em dia de calendário BR (para filtrar captações e chavear
  // as notas). `until` é exclusivo, então o último dia incluído é until - 1.
  const dayRange = useMemo(() => ({
    since: toISODateBR(period.since),
    until: toISODateBR(new Date(period.until.getTime() - 1)),
  }), [period]);

  // Captações (gravações) do cliente NO PERÍODO. Fecha o relatório com o que foi a
  // campo no mês. Chaveado pelo crm_client_id (mesmo cliente central) e filtrado
  // por capture_date, então nunca traz captação de outro mês. Leitura defensiva:
  // sem cliente central vinculado, a seção mostra estado vazio honesto.
  const { data: captures = [] } = useQuery<CaptureRow[]>({
    queryKey: ["report-captures", agencyOwnerId, client.crm_client_id, dayRange.since, dayRange.until],
    enabled: open && !!agencyOwnerId && !!client.crm_client_id,
    queryFn: async () => {
      const { data, error } = await sbFrom("agenda_captures")
        .select("id, capture_date, capture_time, status, location, converted_post_id, note, team, duration_hours")
        .eq("manager_id", agencyOwnerId!)
        .eq("crm_client_id", client.crm_client_id!)
        .gte("capture_date", dayRange.since)
        // Mesma regra das reuniões: captação futura não entrou no período entregue.
        .lte("capture_date", dayRange.until < hojeBR() ? dayRange.until : hojeBR())
        .order("capture_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as CaptureRow[];
    },
  });

  // Reuniões do período (agenda_creations do cliente): entram no relatório
  // logo após a captação, quando existirem. select("*") defensivo: title e
  // event_time são colunas novas.
  type ReuniaoRow = { id: string; day: string; title?: string | null; event_time?: string | null; team?: string | null; note?: string | null };
  const { data: reunioes = [] } = useQuery<ReuniaoRow[]>({
    queryKey: ["report-reunioes", agencyOwnerId, client.crm_client_id, dayRange.since, dayRange.until],
    enabled: open && !!agencyOwnerId && !!client.crm_client_id,
    queryFn: async () => {
      const { data, error } = await sbFrom("agenda_creations")
        .select("*")
        .eq("manager_id", agencyOwnerId!)
        .eq("crm_client_id", client.crm_client_id!)
        .gte("day", dayRange.since)
        // Corta no FIM DO PERÍODO ou em HOJE, o que vier antes: reunião marcada
        // pra semana que vem não é entrega deste relatório.
        .lte("day", dayRange.until < hojeBR() ? dayRange.until : hojeBR())
        .order("day", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as ReuniaoRow[];
    },
  });

  /* MATERIAIS DO PERIODO (Walter, 20/09/2026): o que o cliente pediu pelo link
     e o que a social midia produziu fora do fluxo de posts (flyer, apresentacao,
     logo). Entra no relatorio porque e trabalho entregue que nao aparecia em
     lugar nenhum: o cliente pedia, recebia, e no fim do mes o PDF nao contava.
     Recorte por created_at (quando foi pedido) dentro do periodo. */
  type MaterialRow = { id: string; title: string; description: string | null; kind: string; status: string; requested_by: string; due_date: string | null; created_at: string };
  const { data: materiais = [] } = useQuery<MaterialRow[]>({
    queryKey: ["report-materiais", agencyOwnerId, client.crm_client_id, dayRange.since, dayRange.until],
    enabled: open && !!agencyOwnerId && !!client.crm_client_id,
    queryFn: async () => {
      const { data, error } = await sbFrom("client_materials")
        .select("id, title, description, kind, status, requested_by, due_date, created_at")
        .eq("manager_id", agencyOwnerId!)
        .eq("crm_client_id", client.crm_client_id!)
        .gte("created_at", `${dayRange.since}T00:00:00-03:00`)
        .lte("created_at", `${dayRange.until}T23:59:59-03:00`)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as MaterialRow[];
    },
  });

  const captureSummary = useMemo(() => {
    const total = captures.length;
    const valid = captures.filter((c) => c.status !== "cancelada");
    return {
      total,
      done: captures.filter((c) => c.status === "concluida").length,
      cancelled: captures.filter((c) => c.status === "cancelada").length,
      withPost: captures.filter((c) => c.converted_post_id).length,
      // capture_date já vem desc: a primeira não cancelada é a última do mês.
      last: valid[0]?.capture_date ?? captures[0]?.capture_date ?? null,
    };
  }, [captures]);

  // Lista das captações do período em ordem cronológica, pro relatório mostrar
  // cada gravação com a nota/briefing que a social mídia deixou (a Gabriela quer
  // ver "Vídeos ADS Yasmin" e afins no PDF, não só o número).
  const captureList = useMemo(
    () => [...captures].sort((a, b) => a.capture_date.localeCompare(b.capture_date)),
    [captures],
  );

  // Chave ESTÁVEL do período pra persistir a nota: o intervalo de datas em si, não
  // o rótulo relativo ("este mês" viraria outro mês no mês seguinte).
  const notesKey = useMemo(() => `${dayRange.since}_${dayRange.until}`, [dayRange]);
  const canPersistNotes = !!agencyOwnerId && !!client.crm_client_id;

  /* ═══════════════════════════════════════════════════════════════════════
     A LIMPEZA VEM ANTES DA LEITURA (Gabriela, 22/09/2026: "aqui tem o recado,
     mas quando eu clico pra ver, ele some")

     Havia dois efeitos brigando pelo mesmo estado:
       · um LIMPAVA recado/análise/prints ao trocar de período;
       · outro RESTAURAVA a nota salva daquele período.

     O que restaura estava declarado ANTES, e o React roda os efeitos na ordem
     em que foram declarados. Então, num commit em que os dois rodavam, quem
     falava por último era a limpeza. Isso é invisível no caso comum, porque o
     fetch demora e a restauração chega depois. Mas ao reabrir pelo Histórico a
     resposta já está no cache do react-query: ela chega no MESMO commit em que
     o período muda, a limpeza roda por último e apaga o que acabou de ser
     lido. O recado existia no banco (por isso aparecia no histórico) e sumia
     na tela.

     Agora a limpeza está aqui em cima, antes da leitura, e é chaveada pelo
     notesKey (o intervalo de datas) em vez do rótulo do período: é o intervalo
     que decide de qual nota estamos falando, e dois presets que caem no mesmo
     intervalo não têm por que limpar nada.
     ═══════════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = "";
    setNotes("");
    setProximos("");
    setMetricShots([]);
    setAnaliseTemTexto(false);
    setShareUrl(null);
  }, [notesKey]);

  // Carrega a nota salva pra este cliente+período. Se a tabela ainda não existir
  // (migration não rodou), a query falha e a nota fica só na sessão.
  const { data: savedNote, isFetched: notesFetched } = useQuery<{ body: string; analysis: string; proximos: string; shots: { path: string; url: string }[] }>({
    queryKey: ["report-notes", agencyOwnerId, client.crm_client_id, notesKey],
    enabled: open && canPersistNotes,
    queryFn: async () => {
      const { data, error } = await sbFrom("client_report_notes")
        .select("body, metrics_images, analysis_html, next_steps")
        .eq("manager_id", agencyOwnerId!)
        .eq("crm_client_id", client.crm_client_id!)
        .eq("period_key", notesKey)
        .maybeSingle();
      if (error) throw error;
      const row = data as { body: string | null; metrics_images: string[] | null; analysis_html?: string | null; next_steps?: string | null } | null;
      const paths = row?.metrics_images ?? [];
      // Assina cada caminho do Storage pra renderizar (bucket privado).
      // Uma chamada só pra todos os prints (createSignedUrls), não uma por
      // imagem em série: relatório com 12 prints abria com 12 idas ao Storage.
      const shots: { path: string; url: string }[] = [];
      if (paths.length > 0) {
        const { data: assinadas } = await supabase.storage.from("relatorios").createSignedUrls(paths, 60 * 60 * 24 * 30);
        for (const a of assinadas ?? []) {
          if (a.signedUrl && a.path) shots.push({ path: a.path, url: a.signedUrl });
        }
      }
      return { body: row?.body ?? "", analysis: row?.analysis_html ?? "", proximos: row?.next_steps ?? "", shots };
    },
  });
  // Espelha a nota e os prints carregados ao abrir/trocar de período/cliente.
  useEffect(() => {
    if (!notesFetched) return;
    setNotes(savedNote?.body ?? "");
    setProximos(savedNote?.proximos ?? "");
    setMetricShots(savedNote?.shots ?? []);
    // Restaura a análise salva deste período no editor (sem sobrescrever o que
    // a pessoa já digitou nesta sessão).
    if (editorRef.current && !editorRef.current.textContent?.trim() && savedNote?.analysis) {
      // Walter, 29/12/2026 (auditoria, M6): o HTML salvo passa pelo DOMPurify
      // antes de entrar na tela, igual em NotasRelatorioSalvas. A coluna é
      // gravada por quem tem acesso à agência (equipe inclusive), então um HTML
      // com script salvo por uma pessoa rodaria na sessão da outra.
      editorRef.current.innerHTML = DOMPurify.sanitize(savedNote.analysis);
      setAnaliseTemTexto(true);
    }
  }, [notesFetched, savedNote, notesKey]);

  const saveNotes = async (silencioso = false) => {
    if (!canPersistNotes) return;
    if (!silencioso) setNotesSaving(true);
    try {
      const { error } = await sbFrom("client_report_notes").upsert({
        manager_id: agencyOwnerId, crm_client_id: client.crm_client_id,
        period_key: notesKey, body: notes,
        next_steps: proximos,
        // A análise (IA ou escrita à mão) é salva JUNTO da nota, no mesmo
        // registro do período, pra reabrir depois sem gerar o relatório de novo.
        // Limpa também na ida: o que fica no banco já é HTML seguro (M6).
        analysis_html: editorRef.current ? DOMPurify.sanitize(editorRef.current.innerHTML) : null,
        updated_at: new Date().toISOString(),
      } as never, { onConflict: "manager_id,crm_client_id,period_key" });
      if (error) throw error;
      // Sem isto o "Histórico de relatórios" (montado atrás do diálogo) ficava
      // com a lista velha: a Gabriela salvou duas notas e a tela seguiu
      // mostrando uma. O dado ESTAVA salvo; a lista é que não recarregava.
      queryClient.invalidateQueries({ queryKey: ["report-notes-list", agencyOwnerId, client.crm_client_id] });
      queryClient.invalidateQueries({ queryKey: ["report-notes", agencyOwnerId, client.crm_client_id] });
    } catch (e) {
      console.error("Salvar recado do relatório falhou", e);
      // No automático não enche o saco: quem escreveu continua escrevendo, e o
      // botão Salvar nota segue ali pra tentar de novo com aviso na tela.
      if (!silencioso) toast.error("Não consegui salvar a nota. Tente de novo.");
    } finally {
      if (!silencioso) setNotesSaving(false);
    }
  };

  /* ── SALVAR SOZINHO (Gabriela, 22/09/2026: "precisa ficar salvo") ──
     O recado dela tem páginas de texto, e até aqui só existia o botão "Salvar
     nota": fechar o diálogo sem clicar jogava tudo fora. Agora grava sozinho
     dois segundos depois da última tecla, e o botão continua existindo pra quem
     quer a confirmação na hora.

     Duas travas contra apagar o que já estava salvo:
       · só depois que a nota daquele período foi LIDA (notesFetched), senão o
         automático correria contra a leitura e gravaria vazio por cima;
       · nunca grava um recado vazio em cima de um recado que existe. Campo
         vazio é quase sempre estado de transição, não decisão de apagar. Pra
         apagar de verdade, o botão Salvar nota continua mandando. */
  useEffect(() => {
    if (!canPersistNotes || !notesFetched) return;
    const igualAoSalvo = notes === (savedNote?.body ?? "") && proximos === (savedNote?.proximos ?? "");
    if (igualAoSalvo) return;
    const vaziosAgora = !notes.trim() && !proximos.trim();
    const tinhaAlgo = !!(savedNote?.body?.trim() || savedNote?.proximos?.trim());
    if (vaziosAgora && tinhaAlgo) return;
    const t = window.setTimeout(() => { void saveNotes(true); }, 2000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, proximos, notesFetched, canPersistNotes, notesKey, savedNote]);

  // Persiste a lista de caminhos dos prints no mesmo registro da nota (coluna
  // metrics_images). Upsert só com esses campos: não mexe no `body`.
  const persistMetricPaths = async (paths: string[]) => {
    if (!canPersistNotes) return;
    const { error } = await sbFrom("client_report_notes").upsert({
      manager_id: agencyOwnerId, crm_client_id: client.crm_client_id,
      period_key: notesKey, metrics_images: paths, updated_at: new Date().toISOString(),
    } as never, { onConflict: "manager_id,crm_client_id,period_key" });
    if (error) console.error("Salvar prints do relatório falhou", error);
  };

  const onPickShots = async (files: FileList | null) => {
    if (!files || files.length === 0 || !user) return;
    setUploadingShot(true);
    try {
      const added: { path: string; url: string }[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) continue;
        const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
        const cli = client.crm_client_id ?? "sem-cliente";
        const path = `${user.id}/metricas/${cli}/${notesKey}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const { error } = await supabase.storage.from("relatorios").upload(path, file, { upsert: true, contentType: file.type });
        if (error) { toast.error("Não consegui subir o print. Tente de novo."); continue; }
        const { data: s } = await supabase.storage.from("relatorios").createSignedUrl(path, 60 * 60 * 24 * 30);
        if (s?.signedUrl) added.push({ path, url: s.signedUrl });
      }
      if (added.length) {
        const next = [...metricShots, ...added];
        setMetricShots(next);
        await persistMetricPaths(next.map((x) => x.path));
      }
    } finally {
      setUploadingShot(false);
      if (shotInputRef.current) shotInputRef.current.value = "";
    }
  };

  const removeShot = async (path: string) => {
    const next = metricShots.filter((x) => x.path !== path);
    setMetricShots(next);
    await persistMetricPaths(next.map((x) => x.path));
    supabase.storage.from("relatorios").remove([path]).catch(() => { /* best effort */ });
  };

  // Relatório rápido: reabre já no preset escolhido pela gestora.
  useEffect(() => { if (open && initialPeriodKey) setPeriodKey(initialPeriodKey); }, [open, initialPeriodKey]);
  // Histórico de relatórios: reabre já no intervalo daquela nota (as props mudam
  // com o diálogo montado, então o estado interno precisa acompanhar).
  useEffect(() => {
    if (open && customSince && customUntil) { setCustomFrom(customSince); setCustomTo(customUntil); }
  }, [open, customSince, customUntil]);

  // (A limpeza ao trocar de período subiu pra antes da leitura da nota salva:
  //  ver o comentário lá em cima, junto do useEffect chaveado por notesKey.)

  const [active, setActive] = useState<Record<string, boolean>>({});

  const escapeHtml = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const updateActive = () => {
    setAnaliseTemTexto(!!editorRef.current?.textContent?.trim());
    try {
      setActive({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        insertUnorderedList: document.queryCommandState("insertUnorderedList"),
        insertOrderedList: document.queryCommandState("insertOrderedList"),
      });
    } catch { /* noop */ }
  };

  const exec = (cmd: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false);
    updateActive();
  };

  /* CLIENTE QUE USA O CRIA (Walter, 30/11/2026: "o cliente que tem conta cria,
     nao puxa essas infos"). As peças dele moram no kanban da conta Cria dele
     (posts.user_id = cria_owner_id, sem external_client_id), não no Cria Post
     da agência, e o relatório zerava. Entram aqui traduzidas pro mesmo
     funil: publicado conta como postado, agendado como aprovado. */
  const donoCria = linked?.cria_owner_id ?? null;
  const { data: postsDoCria = [] } = useQuery<ExternalPost[]>({
    queryKey: ["report-posts-cria", donoCria],
    enabled: open && !!donoCria,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("posts")
        .select("id, title, platform, format, caption, hook, status, scheduled_date, created_at, updated_at, published_at, drive_folder_url, reference_url")
        .eq("user_id", donoCria!)
        .is("external_client_id", null)
        .is("deleted_at", null)
        .in("status", ["agendado", "publicado"])
        .order("scheduled_date", { ascending: false })
        .limit(500);
      if (error) throw error;
      type Linha = { id: string; title: string; platform: string | null; format: string | null; caption: string | null; hook: string | null; status: string; scheduled_date: string | null; created_at: string; updated_at: string | null; published_at: string | null; drive_folder_url: string | null; reference_url: string | null };
      return ((data ?? []) as unknown as Linha[]).map((p) => ({
        id: p.id, title: p.title, platform: p.platform ?? "instagram", format: p.format ?? "reels",
        caption: p.caption, hook: p.hook,
        approval_status: p.status === "publicado" ? "postado" : "aprovado",
        scheduled_date: p.scheduled_date ?? (p.published_at ? p.published_at.slice(0, 10) : null),
        created_at: p.created_at, approval_mode: "fast", script: null,
        approval_updated_at: p.published_at ?? p.updated_at,
        last_comment: null, last_comment_role: null,
        reference_url: p.reference_url, drive_folder_url: p.drive_folder_url,
      }) as unknown as ExternalPost);
    },
  });
  /* Escondidos: "f:story" é formato, "s:captacao" é seção. Só guarda o que sai,
     então seção nova nasce ligada. */
  const chaveFiltro = `cria:relatorio-esconde:${client.id}`;
  const [escondidos, setEscondidos] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(chaveFiltro) ?? "[]");
      setEscondidos(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    } catch { setEscondidos([]); }
  }, [chaveFiltro]);
  const alternarFiltro = (k: string) => {
    const novo = escondidos.includes(k) ? escondidos.filter((x) => x !== k) : [...escondidos, k];
    setEscondidos(novo);
    // O link publicado é o PDF de antes do filtro: precisa ser gerado de novo.
    setShareUrl(null);
    try { localStorage.setItem(chaveFiltro, JSON.stringify(novo)); } catch { /* sem storage: vale só nesta sessão */ }
  };
  const mostraSecao = (k: (typeof SECOES_RELATORIO)[number]["key"]) => !escondidos.includes(`s:${k}`);
  const mostraStories = !escondidos.includes("f:story");
  const prevPeriod = useMemo(() => previousOf(period), [period]);
  const monthRange = useMemo(() => ({
    since: period.since.toISOString(),
    until: period.until.toISOString(),
  }), [period]);

  // FONTE ÚNICA (ciclo 5 dos dados do Instagram, 28/09/2026): ig_relatorio_cliente
  // acha a conexão certa (conectada pela agência OU a conta Cria do cliente),
  // filtra pelo período no servidor e já traz a peça do Cria ligada em cada
  // post. Antes eram dois caminhos: o do cliente conectado pela agência vinha
  // sempre vazio, e o do cliente Cria cortava em 48 posts e sem as peças.
  const buscarIg = async (since: Date, until: Date): Promise<IgReport> => {
    const { data, error } = await sbRpcR("ig_relatorio_cliente", {
      _crm_client_id: client.crm_client_id,
      _since: since.toISOString(),
      _until: until.toISOString(),
    });
    if (error) throw error;
    const d = (data as Partial<IgReport> | null) ?? {};
    return { media: d.media ?? [], audience: d.audience ?? [], stories: d.stories ?? [], daily: d.daily ?? [] };
  };
  const { data: igReportRpc } = useQuery<IgReport>({
    queryKey: ["report-ig-data", client.crm_client_id, monthRange.since, monthRange.until],
    enabled: open && !!client.crm_client_id,
    queryFn: () => buscarIg(period.since, period.until),
  });
  const { data: prevIgRpc } = useQuery<IgMediaRow[]>({
    queryKey: ["report-ig-prev", client.crm_client_id, prevPeriod.since.toISOString(), prevPeriod.until.toISOString()],
    enabled: open && !!client.crm_client_id,
    queryFn: async () => (await buscarIg(prevPeriod.since, prevPeriod.until)).media,
  });

  const igReport = useMemo<IgReport>(
    () => igReportRpc ?? { media: [], audience: [], stories: [], daily: [] },
    [igReportRpc],
  );
  /* POSTS FORA DO CRIA (Gabriela, 02/12/2026: "só puxou do cria e não de tudo").
     O que saiu no Instagram sem passar pelo Cria vira peça publicada e entra nos
     números, na lista e no resultado. Nasce LIGADO pra cliente com conta Cria (o
     perfil é dele, interessa tudo) e DESLIGADO pro cliente da agência, pra não
     creditar à agência o que ela não fez. Um botão inverte; a chave guarda só a
     inversão do padrão. */
  const CHAVE_FORA = "x:fora";
  const incluiFora = !!donoCria !== escondidos.includes(CHAVE_FORA);
  const postsForaDoCria = useMemo<ExternalPost[]>(() => {
    if (!incluiFora) return [];
    const doCria = [...postsExternos, ...postsDoCria];
    const ids = new Set(doCria.map((p) => p.id));
    // Ligada a uma peça que não está na lista (ainda em ideia, por exemplo)
    // também sumia: conta como post de fora, com o nome da peça.
    const midias = [...igReport.media, ...(prevIgRpc ?? [])]
      .map((m) => (m.post_id && !ids.has(m.post_id) ? { ...m, post_id: null } : m));
    const pecas = doCria
      .filter((p) => statusOf(p) === "postado" && (p.platform ?? "instagram").toLowerCase() === "instagram")
      .map((p) => ({ id: p.id, dia: publishedDayOf(p), formato: grupoDoFormato(p.format) }));
    return midiasForaDoCria(midias, pecas).map((m, i) => ({
      id: `ig-${m.permalink ?? i}`, title: mediaTitle(m), platform: "instagram", format: m.formato,
      caption: m.caption, hook: null, approval_status: "postado", scheduled_date: m.dia,
      created_at: m.posted_at, approval_updated_at: m.posted_at, approval_mode: "fast", script: null,
      last_comment: null, last_comment_role: null, reference_url: m.permalink, drive_folder_url: null,
    }) as unknown as ExternalPost);
  }, [incluiFora, postsExternos, postsDoCria, igReport, prevIgRpc]);
  const posts = useMemo(
    () => [...postsExternos, ...postsDoCria, ...postsForaDoCria].filter((p) => !escondidos.includes(`f:${grupoDoFormato(p.format)}`)),
    [postsExternos, postsDoCria, postsForaDoCria, escondidos],
  );

  const stats = useMemo(() => buildStats(posts, period.since, period.until), [posts, period]);
  const prevStats = useMemo(() => buildStats(posts, prevPeriod.since, prevPeriod.until), [posts, prevPeriod]);

  // Só faz sentido comparar se existia operação antes do período. Sem isso, o
  // relatório mostraria "-100%" de um mês que nem existiu.
  const hasPriorHistory = useMemo(
    () => posts.some((p) => p.created_at && new Date(p.created_at) < period.since),
    [posts, period.since],
  );

  // Posts do período em ordem de acontecimento (publicado > agendado > criado).
  const monthPosts = useMemo(() => {
    const keyOf = (p: ExternalPost) => publishedDayOf(p) ?? p.scheduled_date ?? (p.created_at ? toISODateBR(new Date(p.created_at)) : "");
    return [...stats.posts].sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
  }, [stats.posts]);

  // O que ficou parado esperando o cliente. É a foto de AGORA, então só entra em
  // relatório de período corrente: num relatório de junho não faz sentido cobrar
  // uma peça que travou em agosto.
  const periodIsCurrent = period.until.getTime() > Date.now();
  const stuck = useMemo(() => {
    if (!periodIsCurrent) return [];
    const now = Date.now();
    return posts
      .filter((p) => {
        const s = statusOf(p);
        return s === "pendente" || s === "ajuste_solicitado";
      })
      .map((p) => {
        const ref = p.approval_updated_at ?? p.created_at;
        return { p, days: ref ? Math.floor((now - new Date(ref).getTime()) / DAY_MS) : 0 };
      })
      .filter((x) => x.days >= 7)
      .sort((a, b) => b.days - a.days);
  }, [posts, periodIsCurrent]);

  const monthLabel = period.label;

  // Título da capa. Mês fechado vira "Agosto de 2026"; janela solta ("últimos 30
  // dias", período custom) mantém o rótulo do próprio recorte.
  const coverPeriodo = useMemo(() => {
    const s = period.since, u = period.until;
    const isFullMonth =
      s.getDate() === 1 && u.getDate() === 1 &&
      (u.getFullYear() * 12 + u.getMonth()) - (s.getFullYear() * 12 + s.getMonth()) === 1;
    return isFullMonth ? `${MONTHS[s.getMonth()]} de ${s.getFullYear()}` : period.label;
  }, [period]);
  const elaboradoPor = managerName?.trim() || "sua social mídia";

  // Métricas reais do Instagram do PRÓPRIO CLIENTE.
  // Há DOIS caminhos, e o relatório antes só usava um deles (por isso não puxava
  // as métricas de cliente que usa o Cria):
  //  1) Cliente que USA O CRIA (tem conta própria, cria_owner_id): os dados vivem
  //     na conta dele e são lidos por manager_client_instagram(client_owner_id),
  //     a MESMA fonte da aba Instagram do cockpit, que funciona. É snapshot total,
  //     então filtramos por período aqui no cliente.
  //  2) Cliente que só aprova por link (sem conta Cria): get_client_ig_report por
  //     crm_client_id, já filtrado por período no servidor.
  const criaOwnerId = linked?.cria_owner_id ?? null;
  const igMedia = useMemo<IgMediaRow[]>(() => (igReport?.media ?? []).filter((m) => !escondidos.includes(`f:${GRUPO_DA_MIDIA[m.media_type ?? ""]}`)), [igReport, escondidos]);
  const prevIgMedia = useMemo<IgMediaRow[]>(() => (prevIgRpc ?? []).filter((m) => !escondidos.includes(`f:${GRUPO_DA_MIDIA[m.media_type ?? ""]}`)), [prevIgRpc, escondidos]);
  const audience = useMemo(() => computeAudienceBreakdown(igReport?.audience), [igReport]);
  const stories = useMemo(() => computeStoriesSummary(mostraStories ? igReport?.stories : []), [igReport, mostraStories]);
  const perf = useMemo(() => perfOf(igMedia), [igMedia]);
  const prevPerf = useMemo(() => perfOf(prevIgMedia), [prevIgMedia]);

  // Ranking por engajamento (desempate por alcance) + melhor horário (hora do top post).
  const ranking = useMemo(
    () => [...igMedia].sort((a, b) =>
      (engOf(b.metrics) - engOf(a.metrics)) || ((Number(b.metrics?.reach) || 0) - (Number(a.metrics?.reach) || 0))
    ).slice(0, 5),
    [igMedia],
  );
  const bestHour = useMemo(() => {
    const top = ranking[0];
    if (!top?.posted_at) return null;
    // Horário de Brasília (antes usava o fuso do navegador de quem abria).
    const h = new Date(top.posted_at).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit" });
    return `${h.slice(0, 2)}h`;
  }, [ranking]);
  const dtFmt = (s: string | null) =>
    s ? new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

  // Cruzamentos pro cliente entender o direcionamento: formato, dia e horário que
  // mais renderam (pilar/hook não vêm nessa RPC, então saem naturalmente).
  const cross = useMemo(() => {
    const items: CrossItem[] = igMedia.map((r) => ({
      media_type: r.media_type,
      posted_at: r.posted_at,
      reach: Number(r.metrics?.reach) || 0,
      interactions: interacoesDe(r.metrics),
      pillar: null,
      // Peça do Cria ligada (ciclo 5): gancho e linha editorial entram na análise.
      hook: r.linked_hook ?? null,
      linha: r.linked_linha ?? null,
    }));
    return computeCrossAnalysis(items);
  }, [igMedia]);
  const crossHl = useMemo(() => crossHeadlines(cross), [cross]);

  // Destaque de Reels por tempo médio assistido (retenção).
  const topReels = useMemo(() =>
    igMedia
      .filter((r) => r.media_type === "REELS" || r.media_type === "VIDEO")
      .map((r) => ({ r, watch: Number(r.metrics?.ig_reels_avg_watch_time) || 0, views: Number(r.metrics?.views ?? r.metrics?.plays) || 0 }))
      .filter((x) => x.watch > 0 || x.views > 0)
      .sort((a, b) => b.watch - a.watch || b.views - a.views)
      .slice(0, 3),
  [igMedia]);
  const fmtWatch = (ms: number) => {
    if (ms <= 0) return "-";
    const sec = ms / 1000;
    if (sec < 60) return `${sec.toFixed(1).replace(".", ",")}s`;
    return `${Math.floor(sec / 60)}m ${String(Math.round(sec % 60)).padStart(2, "0")}s`;
  };

  // Peças que a agência PRODUZIU e vinculou (social_insights.post_id -> external_post):
  // o que fizemos no Cria Post × o resultado real da publicação no IG do cliente.
  const pieces = useMemo(() =>
    igMedia
      .filter((r) => incluiFora || (r.post_id && (r.linked_title || r.linked_format)))
      .map((r) => ({
        title: r.linked_title || (incluiFora ? mediaTitle(r) : "Post"),
        format: r.linked_format || (incluiFora ? FORMATO_DA_MIDIA[r.media_type ?? ""] ?? null : null),
        hook: r.linked_hook || null,
        thumbnail_url: r.thumbnail_url,
        posted_at: r.posted_at,
        reach: Number(r.metrics?.reach) || 0,
        views: viewsOf(r.metrics),
        saved: Number(r.metrics?.saved) || 0,
        interactions: engOf(r.metrics),
      }))
      .sort((a, b) => b.reach - a.reach),
  [igMedia, incluiFora]);

  // Camada 2: alcance médio real por FORMATO da peça produzida (Reels/Carrossel/Foto
  // que a agência fez). external_post tem format e hook, mas NÃO tem pilar.
  const byProducedFormat = useMemo(() => {
    const acc: Record<string, { soma: number; n: number }> = {};
    pieces.forEach((p) => {
      // Formato canônico: agrupa "Reels"/"reels"/variações no mesmo balde.
      const f = normalizarFormato(p.format) || "outro";
      acc[f] = acc[f] ?? { soma: 0, n: 0 };
      acc[f].soma += p.reach; acc[f].n += 1;
    });
    return Object.entries(acc)
      .map(([f, v]) => ({ f, avg: Math.round(v.soma / v.n), n: v.n }))
      .sort((a, b) => b.avg - a.avg);
  }, [pieces]);

  const byProducedHook = useMemo(() => {
    const acc: Record<string, { soma: number; n: number }> = {};
    pieces.filter((p) => p.hook).forEach((p) => {
      const h = p.hook!.slice(0, 44);
      acc[h] = acc[h] ?? { soma: 0, n: 0 };
      acc[h].soma += p.reach; acc[h].n += 1;
    });
    return Object.entries(acc)
      .map(([h, v]) => ({ h, avg: Math.round(v.soma / v.n), n: v.n }))
      .sort((a, b) => b.avg - a.avg);
  }, [pieces]);

  // ── Camada de leitura: destaque, formato campeão, consistência, seguidores ──

  // Melhor e pior do período por alcance. O "pior" só entra com amostra que
  // justifique a comparação, senão vira julgamento de um post solto.
  const highlight = useMemo(() => {
    const withReach = igMedia.filter((r) => (Number(r.metrics?.reach) || 0) > 0);
    if (withReach.length === 0) return null;
    const sorted = [...withReach].sort((a, b) => (Number(b.metrics?.reach) || 0) - (Number(a.metrics?.reach) || 0));
    const best = sorted[0];
    const worst = sorted.length >= 4 ? sorted[sorted.length - 1] : null;
    const avg = Math.round(withReach.reduce((a, r) => a + (Number(r.metrics?.reach) || 0), 0) / withReach.length);
    return {
      best: {
        title: mediaTitle(best), reach: Number(best.metrics?.reach) || 0, views: viewsOf(best.metrics),
        saved: Number(best.metrics?.saved) || 0, interactions: engOf(best.metrics),
        type: MEDIA_PT[best.media_type ?? ""] ?? best.media_type ?? "Publicação",
        posted_at: best.posted_at, thumbnail_url: best.thumbnail_url,
        // Quanto o campeão rendeu acima da média do período.
        vsAvg: avg > 0 ? Math.round((((Number(best.metrics?.reach) || 0) / avg) - 1) * 100) : null,
      },
      worst: worst ? {
        title: mediaTitle(worst), reach: Number(worst.metrics?.reach) || 0,
        type: MEDIA_PT[worst.media_type ?? ""] ?? worst.media_type ?? "Publicação",
      } : null,
      avg,
    };
  }, [igMedia]);

  // Formato campeão por alcance médio. Exige 2+ publicações no formato pra não
  // eleger um vencedor por acaso.
  const bestFormat = useMemo(() => {
    const list = cross.byFormat.filter((r) => r.count >= 2);
    const pool = list.length >= 2 ? list : cross.byFormat;
    if (pool.length < 2) return null;
    const ord = [...pool].sort((a, b) => b.avgReach - a.avgReach);
    const top = ord[0], bottom = ord[ord.length - 1];
    if (top.avgReach <= 0) return null;
    return {
      label: top.label, avg: top.avgReach, count: top.count,
      vs: bottom.label, vsAvg: bottom.avgReach,
      lift: bottom.avgReach > 0 ? Math.round(((top.avgReach / bottom.avgReach) - 1) * 100) : null,
    };
  }, [cross.byFormat]);

  // Seguidores no período: primeiro e último ponto da série diária dentro do
  // recorte. Só aparece quando a RPC devolve `daily` e há pontos suficientes.
  const followers = useMemo(() => {
    const rows = (igReport?.daily ?? []).filter((d) => d.date && d.followers != null);
    if (rows.length < 2) return null;
    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    const first = sorted[0], last = sorted[sorted.length - 1];
    const spanDays = Math.round((parseDateOnly(last.date).getTime() - parseDateOnly(first.date).getTime()) / DAY_MS);
    if (spanDays < 5) return null;
    return { start: first.followers ?? 0, end: last.followers ?? 0, delta: (last.followers ?? 0) - (first.followers ?? 0), spanDays };
  }, [igReport?.daily]);

  /* SEGUIDORES SEMPRE COM RESPOSTA (Gabriela, 01/12/2026: "tem como trazer
     alguma métrica de seguidores no relatorio?"). O saldo do período precisa de
     5+ dias de contagem diária; antes disso o card some e ninguém sabia por quê.
     Agora: com histórico, início, fim e saldo; com pouca medição, desde quando e
     o número de hoje; e, quando o Instagram manda, os seguidores que cada post
     trouxe (métrica follows), somados no período. */
  const seguidores = useMemo(() => {
    const rows = (igReport?.daily ?? []).filter((d) => d.date && d.followers != null)
      .sort((a, b) => a.date.localeCompare(b.date));
    const comFollows = igMedia.filter((m) => m.metrics?.follows != null);
    const dosPosts = comFollows.reduce((s, m) => s + (Number(m.metrics?.follows) || 0), 0);
    const ultimo = rows.length > 0 ? rows[rows.length - 1] : null;
    return {
      dosPosts, postsComDado: comFollows.length,
      desde: rows.length > 0 ? rows[0].date : null,
      hoje: ultimo?.followers ?? null,
      motivo: followers ? null
        : rows.length === 0
          ? "O Instagram ainda não mandou a contagem diária de seguidores deste perfil no período. Ela é lida todo dia; o saldo entra quando houver 5 dias de medição."
          : `A contagem diária começou em ${parseDateOnly(rows[0].date).toLocaleDateString("pt-BR")}. O saldo do período aparece com 5 dias de medição; até lá o relatório mostra o número de seguidores de hoje.`,
    };
  }, [igReport?.daily, igMedia, followers]);

  // Comparações da produção (só existem quando havia operação antes do período).
  const prodDelta = useMemo(() => {
    const prevOr = (n: number) => (hasPriorHistory ? n : null);
    return {
      published: deltaOf(stats.published, prevOr(prevStats.published)),
      total: deltaOf(stats.total, prevOr(prevStats.total)),
      approved: deltaOf(stats.byStatus.aprovado, prevOr(prevStats.byStatus.aprovado)),
      adjustments: deltaOf(stats.byStatus.ajuste_solicitado, prevOr(prevStats.byStatus.ajuste_solicitado)),
      cycle: stats.cycleDays !== null && prevStats.cycleDays !== null && hasPriorHistory
        ? deltaOf(Math.round(stats.cycleDays * 10) / 10, Math.round(prevStats.cycleDays * 10) / 10)
        : null,
    };
  }, [stats, prevStats, hasPriorHistory]);

  // Comparações do Instagram (só quando o período anterior tem mídia coletada).
  const igDelta = useMemo(() => {
    const p = prevPerf.has ? prevPerf : null;
    return {
      has: !!p,
      reach: deltaOf(perf.reach, p ? p.reach : null),
      views: deltaOf(perf.views, p ? p.views : null),
      interactions: deltaOf(perf.interactions, p ? p.interactions : null),
      posts: deltaOf(perf.posts, p ? p.posts : null),
      engRate: perf.engRate !== null && p?.engRate != null
        ? deltaOf(Math.round(perf.engRate * 10) / 10, Math.round(p.engRate * 10) / 10)
        : null,
    };
  }, [perf, prevPerf]);

  const download = async () => {
    setDownloading(true);
    try {
      if (canPersistNotes) await saveNotes();
      await semEscala(() => exportPdf(reportRef, `relatorio-${client.name}-${period.key}`.replace(/\s+/g, "-").toLowerCase()));
    } finally {
      setDownloading(false);
    }
  };

  // ── Compartilhamento: publica o PDF no Storage e vira um link público ──
  const shareText = (url: string) =>
    `Olá! O relatório de ${period.label} de ${client.name} está pronto: ${url}`;

  const ensureShareLink = async (): Promise<string | null> => {
    if (shareUrl) return shareUrl;
    if (!user) { toast.error("Sessão expirada, entre de novo pra compartilhar."); return null; }
    if (canPersistNotes) await saveNotes();
    const blob = await semEscala(() => exportPdfBlob(reportRef));
    if (!blob) { toast.error("Não consegui gerar o PDF do relatório."); return null; }
    const slug = client.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "cliente";
    const path = `${user.id}/relatorio-${slug}-${period.key}-${Date.now()}.pdf`;
    // Bucket PRIVADO + link assinado com validade de 30 dias. URL pública em
    // bucket aberto deixava relatório financeiro de cliente acessível a quem
    // chutasse o caminho; link assinado expira e não é adivinhável.
    const { error } = await supabase.storage.from("relatorios")
      .upload(path, blob, { upsert: true, contentType: "application/pdf" });
    if (!error) {
      const { data, error: signErr } = await supabase.storage.from("relatorios")
        .createSignedUrl(path, 60 * 60 * 24 * 30);
      if (!signErr && data?.signedUrl) {
        setShareUrl(data.signedUrl);
        return data.signedUrl;
      }
    }
    toast.error("Não consegui publicar o link. Baixe o PDF e envie manualmente.");
    return null;
  };

  const copyShareLink = async () => {
    if (sharing) return;
    setSharing("link");
    try {
      const url = await ensureShareLink();
      if (!url) return;
      try { await navigator.clipboard.writeText(url); toast.success("Link do relatório copiado!"); }
      catch { toast.message(url); }
    } finally { setSharing(null); }
  };

  // Telefone da ficha do cliente (cadastro central), normalizado pro wa.me.
  const waPhone = useMemo(() => {
    const digits = (linked?.phone ?? "").replace(/\D/g, "");
    if (!digits) return null;
    return digits.length <= 11 ? `55${digits}` : digits;
  }, [linked?.phone]);

  const sendWhatsApp = async () => {
    if (sharing) return;
    setSharing("wa");
    // Abre a aba ainda no clique; depois do await o navegador bloquearia o popup.
    const win = window.open("about:blank", "_blank");
    try {
      const url = await ensureShareLink();
      if (!url) { win?.close(); return; }
      const wa = `https://wa.me/${waPhone ?? ""}?text=${encodeURIComponent(shareText(url))}`;
      if (win) win.location.href = wa;
      else window.open(wa, "_blank");
    } finally { setSharing(null); }
  };

  const sendEmail = async () => {
    if (sharing) return;
    setSharing("mail");
    try {
      const url = await ensureShareLink();
      if (!url) return;
      const subject = encodeURIComponent(`Relatório de ${period.label} - ${client.name}`);
      const body = encodeURIComponent(shareText(url));
      window.location.href = `mailto:${linked?.email ?? ""}?subject=${subject}&body=${body}`;
    } finally { setSharing(null); }
  };

  const genAI = async () => {
    if (aiLoading) return;
    setAiLoading(true);
    try {
      const fmt = Object.entries(stats.byFormat).map(([f, v]) => `${FORMAT_LABELS[f] ?? f}: ${v}`).join(", ") || "-";
      const plat = Object.entries(stats.byPlatform).map(([p, v]) => `${cap(p)}: ${v}`).join(", ") || "-";
      const persona = linked?.persona
        ? Object.entries(linked.persona).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("; ").slice(0, 400)
        : undefined;
      // Destaques: top 3 por engajamento, com formato, horário e números, pra IA comentar.
      const igDestaques = ranking
        .slice(0, 3)
        .map((r) => `${MEDIA_PT[r.media_type ?? ""] ?? r.media_type ?? "post"} (${dtFmt(r.posted_at)}): ${Number(r.metrics?.reach) || 0} alcance, ${engOf(r.metrics)} interações`)
        .join("; ");
      // Comparação em texto: só mandamos o que dá pra afirmar. Sem período
      // anterior, dizemos isso em vez de deixar a IA supor evolução.
      const cmp = (nome: string, cur: number, d: Delta, suf = "") => {
        if (!d) return `${nome}: ${cur}${suf} (primeiro período com dado, sem comparação)`;
        const sinal = d.dir === "up" ? "+" : d.dir === "down" ? "-" : "=";
        const abs = Math.abs(cur - d.prev);
        return `${nome}: ${cur}${suf} contra ${d.prev}${suf} (${sinal}${abs}${suf}${d.pct !== null ? `, ${d.pct > 0 ? "+" : ""}${d.pct}%` : ""})`;
      };
      const comparativo = [
        cmp("Publicados", stats.published, prodDelta.published),
        cmp("Ajustes pedidos", stats.byStatus.ajuste_solicitado, prodDelta.adjustments),
        igDelta.has ? cmp("Alcance", perf.reach, igDelta.reach) : null,
        igDelta.has ? cmp("Interações", perf.interactions, igDelta.interactions) : null,
        perf.engRate !== null
          ? cmp("Taxa de engajamento", Math.round(perf.engRate * 10) / 10, igDelta.engRate, "%")
          : null,
      ].filter(Boolean).join(" | ");

      const aiCall = clientReportInsight({
        cliente: client.name, mes: monthLabel, total: stats.total,
        formatos: fmt, plataformas: plat,
        publicados: stats.published,
        aprovados: stats.byStatus.aprovado, aguardando: stats.byStatus.pendente,
        ajustes: stats.byStatus.ajuste_solicitado, emProducao: 0,
        titulos: monthPosts.map((p) => p.title).slice(0, 20).join("; "),
        segmento: linked?.segment ?? undefined,
        servicos: linked?.services?.length ? linked.services.join(", ") : undefined,
        persona,
        igPosts: perf.posts, igReach: perf.reach, igViews: perf.views, igLikes: perf.likes,
        igComments: perf.comments, igInteractions: perf.interactions, igDestaques: igDestaques || undefined,
        igSalvos: perf.saved,
        taxaEngajamento: perf.engRate !== null ? Math.round(perf.engRate * 100) / 100 : undefined,
        periodoAnterior: prevPeriod.label,
        comparativo: comparativo || undefined,
        destaque: highlight
          ? `"${highlight.best.title}" (${highlight.best.type}): ${highlight.best.reach} de alcance, ${highlight.best.interactions} interações, ${highlight.best.saved} salvamentos${highlight.best.vsAvg !== null ? `, ${highlight.best.vsAvg > 0 ? "+" : ""}${highlight.best.vsAvg}% contra a média do período (${highlight.avg})` : ""}`
          : undefined,
        piorDesempenho: highlight?.worst
          ? `"${highlight.worst.title}" (${highlight.worst.type}): ${highlight.worst.reach} de alcance`
          : undefined,
        formatoCampeao: bestFormat
          ? `${bestFormat.label}, ${bestFormat.avg} de alcance médio em ${bestFormat.count} publicação(ões)${bestFormat.lift !== null ? `, ${bestFormat.lift > 0 ? "+" : ""}${bestFormat.lift}% acima de ${bestFormat.vs}` : ""}`
          : undefined,
        seguidores: followers
          ? `${followers.delta > 0 ? "+" : ""}${followers.delta} seguidores em ${followers.spanDays} dias (de ${followers.start} para ${followers.end})`
          : undefined,
        tempoAprovacao: stats.cycleDays !== null
          ? `${stats.cycleDays.toFixed(1).replace(".", ",")} dias em média da criação da peça até a aprovação do cliente (${stats.cycleSample} peça(s) aprovada(s) no período)`
          : undefined,
        pendencias: stuck.length
          ? `${stuck.length} peça(s) parada(s) há 7 dias ou mais esperando o cliente. A mais antiga: "${stuck[0].p.title}", ${stuck[0].days} dias.`
          : undefined,
        stories: stories.hasData
          ? `${stories.count} stories, ${stories.reach} de alcance, ${stories.replies} respostas`
          : undefined,
      }, user?.id);
      // Timeout: se a IA não responder em 25s, cai no resumo automático em vez de
      // deixar o botão girando pra sempre (era o "cliquei e não gerou nada").
      const res = await Promise.race([
        aiCall,
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("tempo esgotado")), 25000)),
      ]);
      if (!res || typeof res.resumo !== "string") throw new Error("formato inesperado");
      const recs = (res.recomendacoes ?? []).map((r) => `<li>${escapeHtml(r)}</li>`).join("");
      const html =
        `<p><strong>Resumo.</strong> ${escapeHtml(res.resumo)}</p>` +
        (recs ? `<p><strong>Recomendações</strong></p><ul>${recs}</ul>` : "");
      if (editorRef.current) editorRef.current.innerHTML = html;
      setAnaliseTemTexto(true);
      if (canPersistNotes) void saveNotes();
      // A análise fica no meio do preview (longe do botão), então rola até ela e
      // avisa, senão parece que "não gerou nada".
      editorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      toast.success("Análise gerada. Veja em “Análise do período”.");
    } catch (e) {
      console.error("Report AI failed", e);
      const msg = e instanceof Error ? e.message : "";
      // Fallback: resumo automático com os números reais, pra não travar o
      // relatório. Segue a mesma hierarquia da tela: publicado vem primeiro.
      const fmtList = Object.entries(stats.byFormat).map(([f, v]) => `${FORMAT_LABELS[f] ?? f} (${v})`).join(", ");
      const cmpTxt = prodDelta.published
        ? `, contra ${prodDelta.published.prev} no período anterior`
        : " (primeiro período com dado)";
      const linhas = [
        `<p><strong>Resumo.</strong> Foram publicados ${stats.published} post(s) em ${escapeHtml(monthLabel)}${escapeHtml(cmpTxt)}. ` +
        `No total, ${stats.total} peça(s) passaram pelo fluxo${fmtList ? `: ${escapeHtml(fmtList)}` : ""}.</p>`,
      ];
      if (highlight) {
        linhas.push(`<p>Destaque do período: “${escapeHtml(highlight.best.title)}”, com ${highlight.best.reach.toLocaleString("pt-BR")} de alcance.</p>`);
      }
      const recs: string[] = [];
      if (bestFormat) recs.push(`Ampliar ${bestFormat.label}, que teve o melhor alcance médio do período.`);
      if (stuck.length) recs.push(`Destravar as ${stuck.length} peça(s) paradas há mais de 7 dias aguardando aprovação.`);
      if (recs.length === 0) recs.push("Manter a constância de publicações no próximo período.");
      linhas.push(`<p><strong>Recomendações</strong></p><ul>${recs.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>`);
      if (editorRef.current) editorRef.current.innerHTML = linhas.join("");
      setAnaliseTemTexto(true);
      if (canPersistNotes) void saveNotes();
      editorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      toast.message(
        msg && !/non-2xx/i.test(msg) ? `Cria IA indisponível (${msg}). Gerei um resumo automático, você pode editar.` : "Cria IA indisponível agora. Gerei um resumo automático, você pode editar.",
      );
    } finally {
      setAiLoading(false);
    }
  };

  const nb = (n: number) => n.toLocaleString("pt-BR");

  // Linha de variação embaixo do número: seta + percentual + valor anterior.
  // `invert` serve pros indicadores em que subir é ruim (ajustes, dias parados).
  const deltaLine = (d: Delta, unit = "", invert = false) => {
    if (!d) return <div style={{ fontSize: 10.5, color: C.sub, marginTop: 5 }}>primeiro período</div>;
    if (d.dir === "flat") {
      return <div style={{ fontSize: 10.5, color: C.sub, marginTop: 5 }}>igual ao período anterior ({nb(d.prev)}{unit})</div>;
    }
    const up = d.dir === "up";
    const good = invert ? !up : up;
    const abs = Math.abs(d.diff);
    const absTxt = Number.isInteger(abs) ? nb(abs) : abs.toFixed(1).replace(".", ",");
    return (
      <div style={{ fontSize: 10.5, marginTop: 5, color: good ? C.green : C.orange, fontWeight: 600 }}>
        {up ? "▲" : "▼"} {d.pct !== null ? `${Math.abs(d.pct)}%` : `${absTxt}${unit}`}
        <span style={{ color: C.sub, fontWeight: 400 }}>
          {d.pct !== null ? ` (${up ? "+" : "-"}${absTxt}${unit})` : ""} vs {nb(d.prev)}{unit}
        </span>
      </div>
    );
  };

  const statCard = (label: string, value: string | number, color = C.ink, d?: Delta, unit = "", invert = false, fundo: string = C.cremeCard) => (
    // Número numa linha só e rótulo sem quebrar no meio da palavra (Walter,
    // 30/11/2026: "ta meio feio/desconfigurado", o alcance saía "22.44 / 8" e
    // "VISUALIZAÇÕE / S"). Cartão com largura mínima que cabe o número cheio.
    <div key={label} style={{ flex: "1 1 140px", minWidth: 140, borderRadius: 18, padding: "14px 16px", background: fundo }}>
      <div style={{ fontFamily: BALOO, fontSize: 26, fontWeight: 800, color, lineHeight: 1, whiteSpace: "nowrap" }}>{value}</div>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: "#5F5B53", marginTop: 6, textTransform: "uppercase", letterSpacing: 0.5, wordBreak: "keep-all", overflowWrap: "normal" }}>{label}</div>
      {d !== undefined && deltaLine(d, unit, invert)}
    </div>
  );

  // Título de seção no estilo "apresentação": um traço colorido curto + o rótulo.
  // Dá ritmo visual sem pesar, e cada seção pode ter a sua cor da paleta Cria.
  const sectionTitle = (t: string, cor: string = C.laranja) => (
    <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 12 }}>
      <span style={{ width: 12, height: 12, borderRadius: 99, background: cor, flexShrink: 0 }} />
      <span style={{ fontFamily: BALOO, fontSize: 19, fontWeight: 800, lineHeight: 1.2, color: C.ink }}>{t}</span>
    </div>
  );

  // ── Rótulos de barra à prova de html2canvas ──
  // O exportador NÃO respeita text-overflow: ellipsis e, pior, com
  // overflow:hidden no contêiner ele pinta o texto deslocado e CORTA as letras
  // ao meio (era o "Feminino"/"13-17" decapitado que a Gabriela viu no PDF).
  // Então nada de clip por CSS: o rótulo é encurtado NO TEXTO, com "…" de
  // verdade, e o contêiner fica livre de overflow.
  const truncaPdf = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s);
  // "Itajaí, Santa Catarina" não cabe na coluna; "Itajaí (SC)" cabe e lê melhor.
  const UF: Record<string, string> = {
    "acre": "AC", "alagoas": "AL", "amapá": "AP", "amazonas": "AM", "bahia": "BA", "ceará": "CE",
    "distrito federal": "DF", "espírito santo": "ES", "goiás": "GO", "maranhão": "MA", "mato grosso": "MT",
    "mato grosso do sul": "MS", "minas gerais": "MG", "pará": "PA", "paraíba": "PB", "paraná": "PR",
    "pernambuco": "PE", "piauí": "PI", "rio de janeiro": "RJ", "rio grande do norte": "RN",
    "rio grande do sul": "RS", "rondônia": "RO", "roraima": "RR", "santa catarina": "SC",
    "são paulo": "SP", "sergipe": "SE", "tocantins": "TO",
  };
  const encurtaLugar = (label: string) => {
    const m = label.match(/^(.*),\s*(.+)$/);
    if (!m) return label;
    const uf = UF[m[2].trim().toLowerCase()];
    return uf ? `${m[1].trim()} (${uf})` : label;
  };

  // Barra de alcance médio (cruzamentos) com o valor absoluto e a contagem.
  // largo: o gancho é frase, precisa de mais espaço que "Reels" ou "Segunda"
  // (30/11/2026: os ganchos saíam "Se você me / con..." em duas linhas).
  const crossRow = (label: string, avgReach: number, count: number, max: number, largo = false) => (
    <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
      {/* Sem overflow hidden: no html2canvas ele comia a parte de baixo das letras
          ("Reels", "Sexta" cortados) e descia o texto em relação à barra
          (Walter, 01/12/2026). Quem encurta é o truncaPdf, no próprio texto. */}
      <div title={label} style={{ width: largo ? 230 : 96, flexShrink: 0, fontSize: 12, lineHeight: 1.35, paddingBottom: 1, color: C.ink, whiteSpace: "nowrap" }}>{truncaPdf(label, largo ? 34 : 14)}</div>
      <div style={{ flex: 1, height: 11, background: C.line, borderRadius: 99, overflow: "hidden" }}>
        <div style={{ width: `${max > 0 ? Math.max(4, (avgReach / max) * 100) : 0}%`, height: "100%", background: C.brand }} />
      </div>
      <div style={{ width: 88, textAlign: "right", fontSize: 12, lineHeight: 1.35, color: C.ink }}>
        <b>{fmtNum(avgReach)}</b> <span style={{ color: C.sub }}>· {count}</span>
      </div>
    </div>
  );

  const breakdownRow = (label: string, value: number, total: number) => (
    <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
      <div style={{ width: 90, fontSize: 12, lineHeight: 1.35, color: C.ink }}>{truncaPdf(label, 14)}</div>
      <div style={{ flex: 1, height: 11, background: C.line, borderRadius: 99, overflow: "hidden" }}>
        <div style={{ width: `${total ? (value / total) * 100 : 0}%`, height: "100%", background: C.brand }} />
      </div>
      <div style={{ width: 28, textAlign: "right", fontSize: 12, lineHeight: 1.35, fontWeight: 700, color: C.ink }}>{value}</div>
    </div>
  );

  // Barra de demografia (audiência): rótulo + barra proporcional ao percentual.
  const audienceBar = (label: string, pct: number) => (
    <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
      <div style={{ width: 108, fontSize: 12, lineHeight: 1.35, color: C.ink, whiteSpace: "nowrap" }}>{truncaPdf(encurtaLugar(label), 17)}</div>
      <div style={{ flex: 1, height: 11, background: C.line, borderRadius: 99, overflow: "hidden" }}>
        <div style={{ width: `${pct > 0 ? Math.max(4, pct) : 0}%`, height: "100%", background: C.brand }} />
      </div>
      <div style={{ width: 44, textAlign: "right", fontSize: 12, lineHeight: 1.35, fontWeight: 700, color: C.ink }}>{Math.round(pct)}%</div>
    </div>
  );

  const audienceCol = (title: string, items: { label: string; pct: number }[]) => (
    <div style={{ flex: 1, minWidth: 220 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 8 }}>{title}</div>
      {items.map((it) => audienceBar(it.label, it.pct))}
    </div>
  );

  // ─────────────────────────────────────────────────────────────────────────
  // MONTAGEM DO RELATÓRIO EM PÁGINAS A4 DE VERDADE
  // Cada folha é uma página 210x297 com cabeçalho e rodapé próprios. O exportador
  // fotografa página por página (nada de fatiar um canvas comprido), então nada
  // sai comprimido, nada corta no meio e cada folha tem layout desenhado.
  // ─────────────────────────────────────────────────────────────────────────
  function chunk<T>(arr: T[], n: number): T[][] {
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
  }

  // Estimativa de linhas visuais (considerando quebra automática) e um
  // empacotador por "custo": é o que deixa texto longo CONTINUAR na página
  // seguinte em vez de sumir cortado no rodapé da folha.
  const estLinhas = (l: string) => Math.max(1, Math.ceil(l.trim().length / 95));
  function pack<T>(arr: T[], custo: (t: T) => number, orcamento: number): T[][] {
    const grupos: T[][] = [];
    let atual: T[] = [];
    let soma = 0;
    for (const item of arr) {
      const c = custo(item);
      if (atual.length && soma + c > orcamento) { grupos.push(atual); atual = []; soma = 0; }
      atual.push(item); soma += c;
    }
    if (atual.length) grupos.push(atual);
    return grupos;
  }

  // Texto "rico" do recado: *trecho* vira negrito, linha começando com "- ",
  // "* " ou "• " vira tópico com bolinha, "## " vira subtítulo e uma linha só
  // de traços (---) vira divisor. É como a social mídia já escreve.
  const italico = (t: string, kb: string) =>
    t.split(/_([^_]+)_/g).map((parte, i) =>
      i % 2 === 1 ? <i key={`${kb}-i${i}`}>{parte}</i> : <span key={`${kb}-i${i}`}>{parte}</span>);
  const negrito = (t: string, kb: string) =>
    t.split(/\*([^*]+)\*/g).map((parte, i) =>
      i % 2 === 1 ? <b key={`${kb}-${i}`}>{italico(parte, `${kb}-${i}`)}</b> : <span key={`${kb}-${i}`}>{italico(parte, `${kb}-${i}`)}</span>);
  /* O texto rico sai em BLOCOS, e cada bloco sabe quantas linhas do original
     ele consumiu. Isso \u00e9 o que permite medir a altura de verdade e decidir onde
     a p\u00e1gina quebra (ver o coment\u00e1rio em gruposRecado). Uma lista de t\u00f3picos
     vira UM bloco que consome N linhas, por exemplo. */
  type BlocoRico = { node: ReactNode; consome: number };
  const blocosDoTextoRico = (linhas: string[]): BlocoRico[] => {
    const out: BlocoRico[] = [];
    let bullets: string[] = [];
    const solta = () => {
      if (!bullets.length) return;
      const itens = [...bullets];
      out.push({
        consome: itens.length,
        node: (
          <ul key={`ul-${out.length}`} style={{ margin: "4px 0 6px", paddingLeft: 18, listStyleType: "disc" }}>
            {itens.map((b, i) => <li key={i} style={{ marginBottom: 3 }}>{negrito(b, `li-${out.length}-${i}`)}</li>)}
          </ul>
        ),
      });
      bullets = [];
    };
    linhas.forEach((ln, i) => {
      const t = ln.trim();
      if (/^[-\u2013]{3,}$/.test(t)) { solta(); out.push({ consome: 1, node: <div key={`hr-${i}`} style={{ borderTop: `1px solid ${C.line}`, margin: "9px 0" }} /> }); return; }
      if (/^#{1,3}\s+/.test(t)) { solta(); out.push({ consome: 1, node: <div key={`h-${i}`} style={{ fontWeight: 800, fontSize: 13, marginTop: out.length ? 8 : 0, marginBottom: 3 }}>{negrito(t.replace(/^#{1,3}\s+/, ""), `h-${i}`)}</div> }); return; }
      if (/^([-\u2022]|\*)\s+/.test(t)) { bullets.push(t.replace(/^([-\u2022]|\*)\s+/, "")); return; }
      solta();
      if (t === "") { out.push({ consome: 1, node: <div key={`br-${i}`} style={{ height: 7 }} /> }); return; }
      out.push({ consome: 1, node: <div key={`p-${i}`}>{negrito(ln, `p-${i}`)}</div> });
    });
    solta();
    return out;
  };
  const renderTextoRico = (linhas: string[]) => blocosDoTextoRico(linhas).map((b) => b.node);

  /* Antes era `cover` puro: logo deitado saía com as pontas comidas e selo
     quadrado mostrava as quinas na moldura. Agora usa a regra única do
     MarcaRedonda (selo preenche, logo horizontal cabe inteiro). */
  const logoClienteRedonda = (px: number, fontePx: number) => (
    <MarcaRedonda
      src={logoCliente} nome={client.name} px={px} fonte={fontePx}
      fundo="#fff" corFallback={C.laranja}
      style={{ boxShadow: "0 8px 26px -14px rgba(0,0,0,.35)" }}
    />
  );

  // Capa: página inteira, estilo apresentação Cria.
  const paginaCapa = (
    <div style={{ position: "relative", overflow: "hidden", flex: 1, padding: "44px 42px", background: C.creme, display: "flex", flexDirection: "column" }}>
      <span style={{ position: "absolute", top: -150, right: -110, width: 360, height: 360, borderRadius: "50%", background: C.amarelo }} />
      <span style={{ position: "absolute", bottom: -120, left: "38%", width: 200, height: 200, borderRadius: "50%", background: C.rosa, opacity: 0.7 }} />
      <span style={{ position: "absolute", top: "30%", left: 30, width: 70, height: 70, borderRadius: "50%", background: C.azul, opacity: 0.25 }} />
      <span style={{ position: "absolute", bottom: "22%", right: 56, width: 46, height: 46, borderRadius: "50%", background: C.verde }} />
      <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        {agencyLogo
          ? <span style={{ background: "#fff", borderRadius: 18, padding: "6px 12px", display: "inline-flex" }}><MarcaBarra src={agencyLogo} alt={managerName ? `Logo ${managerName}` : "Logo da agência"} altura={38} largura={180} /></span>
          : <div style={{ fontFamily: BALOO, fontSize: 17, fontWeight: 800, color: C.ink, background: "#fff", borderRadius: 999, padding: "6px 16px" }}>{elaboradoPor}</div>}
        <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: "#fff", background: C.ink, padding: "7px 15px", borderRadius: 999, whiteSpace: "nowrap" }}>
          Relatório de Entregas
        </span>
      </div>
      <div style={{ position: "relative", zIndex: 1, flex: 1, display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "flex-end", textAlign: "left", paddingBottom: 26 }}>
        <span style={{ display: "inline-flex", borderRadius: "50%", padding: 5, background: ARO_PDF }}>{logoClienteRedonda(124, 50)}</span>
        <div style={{ marginTop: 18, fontSize: 15, fontWeight: 800, color: "#8C2A5C" }}>{coverPeriodo}</div>
        {/* lineHeight folgado: no PDF o html2canvas desce a Baloo e o @ encostava no nome. */}
        <div style={{ fontFamily: BALOO, fontSize: 52, fontWeight: 800, color: C.ink, lineHeight: 1.12, marginTop: 2 }}>{client.name}</div>
        {client.instagram_handle && (
          <div style={{ fontSize: 15, color: "#3A2630", marginTop: 10 }}>@{client.instagram_handle.replace(/^@/, "")}</div>
        )}
        <div style={{ marginTop: 14, fontFamily: BALOO, fontSize: 20, fontWeight: 800, color: C.laranja }}>Relatório de Entregas · {coverPeriodo}</div>
      </div>
      <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <div style={{ fontSize: 12, color: C.sub, lineHeight: 1.6 }}>
          <div>Elaborado por <b style={{ color: C.ink }}>{elaboradoPor}</b></div>
          <div>Gerado em {new Date().toLocaleDateString("pt-BR")}</div>
        </div>
        <AssinaturaCria variante="rodape" tom="claro" altura={22} style={{ width: "auto" }} />
      </div>
    </div>
  );

  // Contracapa: fecha o relatório no mesmo estilo da capa.
  const paginaFinal = (
    <div style={{ position: "relative", overflow: "hidden", flex: 1, padding: "44px 42px", background: C.creme, display: "flex", flexDirection: "column" }}>
      <span style={{ position: "absolute", top: -130, left: -100, width: 320, height: 320, borderRadius: "50%", background: C.amarelo }} />
      <span style={{ position: "absolute", bottom: -116, right: -92, width: 250, height: 250, borderRadius: "50%", background: C.rosa, opacity: 0.8 }} />
      <span style={{ position: "absolute", top: "30%", right: 30, width: 46, height: 46, borderRadius: "50%", background: C.verde }} />
      <span style={{ position: "absolute", bottom: "26%", left: 34, width: 54, height: 54, borderRadius: "50%", background: C.azul }} />
      <div style={{ position: "relative", zIndex: 1, flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
        <span style={{ display: "inline-flex", borderRadius: "50%", padding: 4, background: ARO_PDF }}>{logoClienteRedonda(106, 42)}</span>
        <div style={{ fontFamily: BALOO, fontSize: 30, fontWeight: 800, color: C.ink, marginTop: 16, lineHeight: 1.05 }}>{client.name}</div>
        <div style={{ fontSize: 13, color: "#3A2630", marginTop: 4 }}>Relatório de Entregas · {coverPeriodo}</div>
        <div style={{ marginTop: 22, fontFamily: BALOO, fontSize: 24, fontWeight: 800, color: C.ink, background: "#fff", borderRadius: 18, padding: "8px 18px" }}>Foi um prazer construir este mês com você!</div>
        <div style={{ marginTop: 8, fontSize: 12.5, color: C.sub, maxWidth: 340, lineHeight: 1.6 }}>
          Qualquer dúvida sobre este relatório, é só chamar. Já estamos de olho no próximo período.
        </div>
      </div>
      <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <div style={{ fontSize: 12, color: C.sub }}>Elaborado por <b style={{ color: C.ink }}>{elaboradoPor}</b></div>
        <AssinaturaCria variante="rodape" tom="claro" altura={22} style={{ width: "auto" }} />
      </div>
    </div>
  );

  // Cabeçalho e rodapé das páginas de conteúdo.
  const cabecalhoPagina = (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "20px 32px 12px", borderBottom: `1px solid ${C.line}`, background: "#fff", flexShrink: 0 }}>
      <span style={{ display: "inline-flex", borderRadius: "50%", padding: 2, background: ARO_PDF }}>
        <MarcaRedonda src={logoCliente} nome={client.name} px={32} fonte={13} fundo="#fff" corFallback={C.laranja} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>{client.name}</div>
        <div style={{ fontSize: 10, color: C.sub }}>Relatório de Entregas · {coverPeriodo}</div>
      </div>
      {agencyLogo && (
        <MarcaBarra src={agencyLogo} altura={22} largura={110} style={{ flexShrink: 0, borderRadius: 8, padding: "4px 7px" }} />
      )}
    </div>
  );
  const rodapePagina = (num: number, total: number) => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 32px 16px", borderTop: `1px solid ${C.line}`, background: "#fff", flexShrink: 0 }}>
      <span style={{ fontSize: 9.5, color: C.sub }}>Preparado por {elaboradoPor}</span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 9.5, color: C.sub }}>
        Feito com <img src="/logo-cria.png" alt="Cria Social Club" style={{ height: 12, width: "auto", display: "block", opacity: 0.9 }} />
      </span>
      <span style={{ fontSize: 9.5, color: C.sub }}>Página {num} de {total}</span>
    </div>
  );

  // ── Blocos de conteúdo (cada um cabe na sua página) ──
  /* Memorizado no texto: sem isso o array nasce novo a cada render e a medição
     do recado (mais abaixo) rodaria em todo quadro sem necessidade. */
  const recadoLinhas = useMemo(() => (notes.trim() ? notes.trim().split("\n") : []), [notes]);
  const recadoEst = recadoLinhas.reduce((a, l) => a + estLinhas(l), 0);
  const recadoCurto = recadoEst <= 16;
  const recadoBox = (linhas: string[], continuacao: boolean) => (
    <div style={{ marginBottom: 14, padding: "12px 14px", border: `1px solid ${C.line}`, borderLeft: `3px solid ${C.brand}`, borderRadius: 18, background: C.cremeCard }}>
      <div style={{ fontSize: 10, color: C.sub, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>
        {managerName ? `Recado de ${managerName}` : "Recado da social mídia"}{continuacao ? " (continuação)" : ""}
      </div>
      <div style={{ fontSize: 12.5, color: C.ink, lineHeight: 1.55 }}>{renderTextoRico(linhas)}</div>
    </div>
  );
  /* ═══════════════════════════════════════════════════════════════════════
     MEDIR, NÃO ADIVINHAR (Walter, 22/09/2026: "tá cortando o relatório")

     O recado longo era dividido por uma ESTIMATIVA: cada linha valia
     `comprimento / 95` linhas visuais, e cabiam 36 por página. Dois furos
     grandes nessa conta.

     O primeiro é que 95 caracteres por linha é um chute que só vale numa
     largura específica, e a folha aqui é fluida (`aspectRatio: 210/297`, sem
     largura fixa): numa janela mais estreita cabem uns 70, e a conta passa a
     achar que cabe mais texto do que cabe. O segundo é que a estimativa ignora
     o que ocupa altura sem ter comprimento: subtítulo em corpo maior com
     margem, lista de tópicos com recuo e espaçamento entre itens, divisor.

     Somando os dois, a última página do recado estourava a altura da folha, e
     como a folha tem `overflow: hidden`, o excedente era simplesmente apagado.
     Não era "cortado e continuava na próxima": SUMIA. Era o que a Gabriela via
     no fim da página 4, a frase parando no meio e a página 5 começando em
     outro assunto.

     Agora a régua é a página de verdade: um clone invisível do bloco do
     recado, com a MESMA largura e os MESMOS estilos da folha, é medido com
     getBoundingClientRect, e a quebra acontece onde a altura real acaba. Muda
     a janela, muda a medida junto.
     ═══════════════════════════════════════════════════════════════════════ */
  // blocosDoTextoRico é formatador puro (só lê as constantes de cor); fica de
  // fora das deps porque é recriado a cada render e não muda de comportamento.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const blocosRecado = useMemo(() => blocosDoTextoRico(recadoLinhas), [recadoLinhas]);
  const provaRef = useRef<HTMLDivElement>(null);
  /* A régua é a área de conteúdo da primeira folha com moldura. Era um useRef
     lido só na montagem, quando o diálogo ainda está fechado (sem folha): a
     largura ficava 0 e nada era medido (Walter, 01/12/2026, folhas cortando).
     Agora é um ref de callback: a folha aparece, a medida começa. */
  const [folhaEl, folhaRef] = useState<HTMLDivElement | null>(null);
  const [caixaFolha, setCaixaFolha] = useState<{ largura: number; altura: number }>({ largura: 0, altura: 0 });
  const [gruposRecado, setGruposRecado] = useState<string[][]>([]);

  // A folha muda de tamanho quando a janela muda: a régua acompanha.
  useEffect(() => {
    const el = folhaEl;
    if (!el || typeof ResizeObserver === "undefined") return;
    /* clientWidth/Height incluem o padding da folha (14px em cima, 32 dos
       lados, 6 embaixo). O que interessa é a caixa de dentro, que é onde o
       texto realmente mora, então o padding sai da conta. */
    const ler = () => setCaixaFolha((p) => {
      const cs = getComputedStyle(el);
      const px = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const py = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      const largura = Math.max(0, el.clientWidth - px);
      const altura = Math.max(0, el.clientHeight - py);
      return p.largura === largura && p.altura === altura ? p : { largura, altura };
    });
    ler();
    const ro = new ResizeObserver(ler);
    ro.observe(el);
    return () => ro.disconnect();
  }, [folhaEl]);

  useLayoutEffect(() => {
    if (!blocosRecado.length || recadoCurto) { setGruposRecado((p) => (p.length ? [] : p)); return; }
    const prova = provaRef.current;
    if (!prova || caixaFolha.altura <= 0) return;
    const filhos = Array.from(prova.children) as HTMLElement[];
    if (filhos.length !== blocosRecado.length) return;

    /* Quanto sobra pro texto: a altura da folha menos a moldura do recado
       (padding, borda e a tarja "RECADO DE ..."). O valor sai do próprio clone,
       que tem a moldura igual. Uma folga de 6px evita encostar na borda. */
    const moldura = prova.parentElement;
    const sobraDaMoldura = moldura ? moldura.getBoundingClientRect().height - prova.getBoundingClientRect().height : 0;
    const disponivel = Math.max(80, caixaFolha.altura - sobraDaMoldura - 6);

    const grupos: string[][] = [];
    let atual: string[] = [];
    let soma = 0;
    let linha = 0;
    blocosRecado.forEach((b, i) => {
      const h = filhos[i].getBoundingClientRect().height;
      const doBloco = recadoLinhas.slice(linha, linha + b.consome);
      linha += b.consome;
      // Bloco sozinho maior que a página não tem pra onde ir: fica na dele.
      if (atual.length && soma + h > disponivel) { grupos.push(atual); atual = []; soma = 0; }
      atual.push(...doBloco); soma += h;
    });
    if (atual.length) grupos.push(atual);

    setGruposRecado((p) => (JSON.stringify(p) === JSON.stringify(grupos) ? p : grupos));
  }, [blocosRecado, recadoLinhas, recadoCurto, caixaFolha.altura, caixaFolha.largura]);

  /* MEDIDA DOS FLUXOS (01/12/2026). Mesma ideia do recado, pra qualquer seção
     com lista: um clone invisível de cada bloco, na largura da folha, é medido
     e a paginação usa a altura real. Sem dependências (os blocos nascem no
     render, mais abaixo); o JSON compara pra não entrar em laço. */
  const provaFluxoRef = useRef<HTMLDivElement>(null);
  const [alturasFluxo, setAlturasFluxo] = useState<Record<string, number[]>>({});
  useLayoutEffect(() => {
    const prova = provaFluxoRef.current;
    if (!prova || caixaFolha.largura <= 0) return;
    const novas: Record<string, number[]> = {};
    prova.querySelectorAll<HTMLElement>("[data-fluxo]").forEach((g) => {
      novas[g.dataset.fluxo!] = Array.from(g.children).map((c) => (c as HTMLElement).getBoundingClientRect().height);
    });
    setAlturasFluxo((p) => (JSON.stringify(p) === JSON.stringify(novas) ? p : novas));
  });
  // Rede de segurança em toda folha da prévia (ver encaixarFolhas).
  useLayoutEffect(() => { if (reportRef.current) encaixarFolhas(reportRef.current); });

  /* O CLONE INVISÍVEL. Fora da tela (não `display: none`, senão não teria
     altura pra medir), com a largura exata da área de conteúdo da folha. */
  const provaDoRecado = !recadoCurto && blocosRecado.length && caixaFolha.largura > 0 ? (
    <div aria-hidden style={{ position: "fixed", left: -99999, top: 0, width: caixaFolha.largura, pointerEvents: "none", opacity: 0, fontFamily: "Inter, system-ui, sans-serif", color: C.ink }}>
      <div style={{ marginBottom: 14, padding: "12px 14px", border: `1px solid ${C.line}`, borderLeft: `3px solid ${C.brand}`, borderRadius: 18, background: C.cremeCard }}>
        <div style={{ fontSize: 10, color: C.sub, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 5 }}>
          {managerName ? `Recado de ${managerName}` : "Recado da social mídia"} (continuação)
        </div>
        <div ref={provaRef} style={{ fontSize: 12.5, color: C.ink, lineHeight: 1.55 }}>
          {blocosRecado.map((b) => b.node)}
        </div>
      </div>
    </div>
  ) : null;

  // Recado curto entra na página de resumo; recado longo vira página(s) própria(s)
  // e o texto CONTINUA na folha seguinte (antes ele sumia cortado).
  const recadoNode = recadoLinhas.length && recadoCurto ? recadoBox(recadoLinhas, false) : null;
  /* Enquanto a medida não chega (primeiro quadro), a estimativa antiga segura
     as pontas: melhor uma quebra imperfeita por um instante do que a prévia
     piscar vazia. Assim que o clone é medido, a medida real manda. */
  const gruposFinais = gruposRecado.length ? gruposRecado : pack(recadoLinhas, estLinhas, 30);
  const recadoPages = recadoLinhas.length && !recadoCurto
    ? gruposFinais.map((grupo, gi) => (
        <div key={`recado-${gi}`}>{recadoBox(grupo, gi > 0)}</div>
      ))
    : [];

  const emptyNode = (
    <div style={{ padding: "22px 20px", border: `1px dashed ${C.line}`, borderRadius: 18, background: C.cremeCard, textAlign: "center" }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: C.ink }}>Nenhuma atividade registrada em {monthLabel}</div>
      <div style={{ fontSize: 12, color: C.sub, marginTop: 6, lineHeight: 1.5 }}>
        Não houve peça produzida, aprovada ou publicada neste período.
        {hasPriorHistory ? ` No período anterior (${prevPeriod.label}) foram ${prevStats.published} publicação(ões).` : " Este é o primeiro período acompanhado."}
      </div>
    </div>
  );

  /* ═══════════════════════════════════════════════════════════════════════
     O NÚMERO GRANDE VIRA O TOTAL ENTREGUE (Walter, 22/09/2026)

     "Tem como fazer o total dos dois, que estão em aprovados e publicados?" e
     "aqui se repete, por exemplo".

     Os dois pedidos são o mesmo problema. O card grande dizia 22 PUBLICADOS e
     logo embaixo a primeira caixinha do funil dizia 22 PUBLICADOS de novo:
     gastava o lugar de maior destaque do relatório repetindo o que vinha na
     linha seguinte. E o número que faltava era justamente o que responde "o
     que vocês me entregaram neste período?", que é publicado MAIS aprovado
     (aprovado é peça pronta, entregue, só ainda não foi ao ar).

     Agora o grande é o TOTAL entregue, e a linha de baixo continua sendo a
     quebra dele por etapa. Nada some: 22 e 24 seguem lá, agora somando 46. */
  const entregues = stats.byStatus.postado + stats.byStatus.aprovado;

  const entregaNode = (
    <div>
      <div style={{ display: "flex", gap: 12, alignItems: "stretch" }}>
        <div style={{ flex: 1, borderRadius: 24, padding: "20px 24px", background: C.verde, color: "#fff" }}>
          {/* Folga embaixo do número: no PDF a Baloo grande desce e encostava no rótulo. */}
          <div style={{ fontFamily: BALOO, fontSize: 64, fontWeight: 800, lineHeight: 1.05, paddingBottom: 10 }}>{nb(entregues)}</div>
          <div style={{ fontSize: 13, fontWeight: 800, marginTop: 4, textTransform: "uppercase", letterSpacing: 0.6 }}>
            {entregues === 1 ? "Peça entregue no período" : "Peças entregues no período"}
          </div>
          {/* A composição na mesma caixa: quem bate o olho no 46 já entende de
              onde ele vem, sem precisar somar as caixinhas de baixo. */}
          <div style={{ fontSize: 12, marginTop: 4, opacity: 0.92 }}>
            {nb(stats.byStatus.postado)} {stats.byStatus.postado === 1 ? "publicada" : "publicadas"}
            {" + "}
            {nb(stats.byStatus.aprovado)} {stats.byStatus.aprovado === 1 ? "aprovada" : "aprovadas"} aguardando a data
          </div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        {STATUS_KEYS.filter((k) => k !== "em_producao").map((k) => {
          // Bloco em tom claro por etapa (mesmas cores do kanban do Cria Post).
          const [fundo, color] = k === "postado" ? ["#EAF1FF", "#0047B3"] : k === "aprovado" ? ["#E6F7EE", "#017A3D"]
            : k === "pendente" ? ["#FFF7D6", "#6E5300"] : k === "ajuste_solicitado" ? ["#FFF1EB", "#B2310F"] : [C.cremeCard, C.sub];
          return (
            <div key={k} style={{ flex: 1, minWidth: 92, borderRadius: 18, padding: "12px 14px", background: fundo, color }}>
              <div style={{ fontFamily: BALOO, fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{stats.byStatus[k]}</div>
              <div style={{ fontSize: 9.5, fontWeight: 800, marginTop: 5, textTransform: "uppercase", letterSpacing: 0.4 }}>{STATUS_LABEL[k]}</div>
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 10, color: C.sub, marginTop: 8, lineHeight: 1.5 }}>
        O funil mostra em que etapa cada peça ENTREGUE no período está hoje (peça ainda em produção não entra).
      </div>
    </div>
  );

  const breakdownNode = (
    <div style={{ display: "flex", gap: 24, marginTop: 18 }}>
      <div style={{ flex: 1 }}>
        {sectionTitle("Por formato", C.azul)}
        {Object.keys(stats.byFormat).length === 0
          ? <div style={{ fontSize: 12, color: C.sub }}>Sem posts no período.</div>
          : Object.entries(stats.byFormat).sort((a, b) => b[1] - a[1]).map(([f, v]) => breakdownRow(FORMAT_LABELS[f] ?? cap(f), v, stats.total))}
      </div>
      <div style={{ flex: 1 }}>
        {sectionTitle("Por plataforma", C.lilas)}
        {Object.keys(stats.byPlatform).length === 0
          ? <div style={{ fontSize: 12, color: C.sub }}>Sem posts no período.</div>
          : Object.entries(stats.byPlatform).sort((a, b) => b[1] - a[1]).map(([p, v]) => breakdownRow(cap(p), v, stats.total))}
      </div>
    </div>
  );

  // Sem Instagram conectado, a seção de métricas simplesmente NÃO SAI.
  // Existia aqui um aviso explicando a ausência ("o perfil ainda não foi
  // conectado"), mas esse recado é assunto interno da social mídia com a
  // ferramenta, não do cliente: no PDF ele soava como desculpa/pendência.
  // Relatório white-label mostra o que tem, não justifica o que falta.

  // Dois blocos pra encaixar melhor na folha (02/12/2026).
  const fluxoLeitura: ReactNode[] = !(highlight || bestFormat || stuck.length > 0) ? [] : [
    <div key="lt-cima">
      {sectionTitle("O que o período mostrou", C.verde)}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {highlight && (
          <div style={{ flex: 2, minWidth: 240, border: `1px solid ${C.line}`, borderRadius: 18, padding: "13px 15px", display: "flex", gap: 12, alignItems: "center" }}>
            <div style={{ width: 48, height: 48, borderRadius: 10, background: C.soft, overflow: "hidden", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {highlight.best.thumbnail_url
                ? <img src={highlight.best.thumbnail_url} alt="" crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : <span style={{ fontSize: 9, color: C.sub }}>{highlight.best.type}</span>}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 10, color: C.sub, textTransform: "uppercase", letterSpacing: 0.5 }}>Destaque do período</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink, marginTop: 3 }}>{highlight.best.title}</div>
              <div style={{ fontSize: 11, color: C.sub, marginTop: 3 }}>
                {highlight.best.views > 0 ? `${nb(highlight.best.views)} visualizações · ` : ""}{nb(highlight.best.reach)} de alcance · {nb(highlight.best.saved)} salvamentos
                {highlight.best.vsAvg !== null && highlight.best.vsAvg > 0
                  ? <span style={{ color: C.green, fontWeight: 600 }}> · {highlight.best.vsAvg}% acima da média</span>
                  : null}
              </div>
            </div>
          </div>
        )}
        {bestFormat && (
          <div style={{ flex: 1, minWidth: 190, border: `1px solid ${C.line}`, borderRadius: 18, padding: "13px 15px", background: C.cremeCard }}>
            <div style={{ fontSize: 10, color: C.sub, textTransform: "uppercase", letterSpacing: 0.5 }}>Formato que mais rendeu</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, marginTop: 4 }}>{bestFormat.label}</div>
            <div style={{ fontSize: 11, color: C.sub, marginTop: 3 }}>
              {nb(bestFormat.avg)} de alcance médio em {bestFormat.count} publicação{bestFormat.count === 1 ? "" : "ões"}
              {bestFormat.lift !== null && bestFormat.lift > 0 ? `, ${bestFormat.lift}% acima de ${bestFormat.vs}` : ""}.
            </div>
          </div>
        )}
      </div>
    </div>,
      (stuck.length > 0 || highlight?.worst) && (
        <div key="lt-baixo" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
          {/* "Tempo até a aprovação" saiu do relatório: é métrica de processo
              interno, e no documento que vai pro cliente ela vira cobrança
              ("demorei 35 dias?"). O número continua existindo pra análise
              interna, só não aparece aqui. */}
          {stuck.length > 0 && (
            <div style={{ flex: 1, minWidth: 210, border: `1px solid ${C.amber}`, borderRadius: 12, padding: "13px 15px", background: "#fffbeb" }}>
              <div style={{ fontSize: 10, color: C.sub, textTransform: "uppercase", letterSpacing: 0.5 }}>Aguardando sua resposta</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: C.amber, marginTop: 4 }}>
                {stuck.length} <span style={{ fontSize: 12, fontWeight: 600, color: C.ink }}>peça{stuck.length === 1 ? "" : "s"} há 7 dias ou mais</span>
              </div>
              <div style={{ fontSize: 10.5, color: C.sub, marginTop: 5, lineHeight: 1.5 }}>
                {stuck.slice(0, 3).map((s) => `${s.p.title} (${s.days} dias)`).join(" · ")}
                {stuck.length > 3 ? ` e mais ${stuck.length - 3}.` : "."}
              </div>
            </div>
          )}
          {highlight?.worst && (
            <div style={{ flex: 1, minWidth: 190, border: `1px solid ${C.line}`, borderRadius: 18, padding: "13px 15px", background: C.cremeCard }}>
              <div style={{ fontSize: 10, color: C.sub, textTransform: "uppercase", letterSpacing: 0.5 }}>Menor alcance do período</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink, marginTop: 4 }}>{highlight.worst.title}</div>
              <div style={{ fontSize: 11, color: C.sub, marginTop: 3 }}>
                {nb(highlight.worst.reach)} de alcance, contra {nb(highlight.avg)} de média. Serve de referência do que evitar repetir.
              </div>
            </div>
          )}
        </div>
      ),
  ].filter(Boolean) as ReactNode[];

  const analiseNode = (
    <div>
      {sectionTitle("Análise do período")}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={updateActive}
        onKeyUp={updateActive}
        onMouseUp={updateActive}
        onFocus={() => { setAnaliseFocada(true); updateActive(); }}
        onBlur={() => setAnaliseFocada(false)}
        data-placeholder="Escreva a análise ou clique em “Gerar análise (Cria IA)”. Este texto é editável: clique nele e digite."
        className="report-editor"
        style={{ fontSize: 12.5, color: C.ink, lineHeight: 1.6, outline: "none", minHeight: 64, cursor: "text" }}
      />
    </div>
  );

  /* ═══════════════════════════════════════════════════════════════════════
     PEÇAS SEPARADAS POR MÊS (Walter, 22/09/2026)

     "Puxei de três meses, mas as peças não ficam separadas por mês, aí fica
     meio confuso."

     A lista já vinha em ordem de acontecimento, só que corrida: num relatório
     de junho a agosto, a peça do dia 30/06 e a do dia 01/07 apareciam coladas,
     e a data em cada linha vinha curta ("30 jun") sem o ano nem destaque. Quem
     lê não tem como saber onde um mês termina e o outro começa, e a conversa
     com o cliente é MÊS A MÊS ("o que a gente fez em julho?").

     Agora, quando o período atravessa mês, cada mês vira seu próprio bloco com
     o nome do mês no título e a contagem dele. Período dentro de um mês só
     continua exatamente como era: um bloco, "Peças do período (N)". Quebrar um
     mês só em "Peças de setembro" seria repetir o que o cabeçalho já diz.
     ═══════════════════════════════════════════════════════════════════════ */
  const mesDaPeca = (p: ExternalPost) =>
    (publishedDayOf(p) ?? p.scheduled_date ?? (p.created_at ? toISODateBR(new Date(p.created_at)) : "")).slice(0, 7);

  const pecasPorMes = useMemo(() => {
    const m = new Map<string, ExternalPost[]>();
    for (const p of monthPosts) {
      const k = mesDaPeca(p);
      const atual = m.get(k);
      if (atual) atual.push(p); else m.set(k, [p]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [monthPosts]);
  const quebraMes = pecasPorMes.length > 1;

  const nomeDoMes = (ym: string) => {
    if (!ym || ym.length < 7) return "sem data";
    const [a, m] = ym.split("-");
    const d = new Date(Number(a), Number(m) - 1, 1);
    return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  };

  /* Um grupo por mês (ou um só). Cada linha é um bloco medido: a lista enche a
     folha até o rodapé em vez de parar em 11 peças (02/12/2026). */
  const gruposDePecas: { titulo: string; lista: ExternalPost[] }[] = quebraMes
    ? pecasPorMes.map(([ym, lista]) => ({ titulo: `Peças · ${nomeDoMes(ym)} (${lista.length})`, lista }))
    : monthPosts.length > 0 ? [{ titulo: `Peças do período (${monthPosts.length})`, lista: monthPosts }] : [];

  const fluxoPecas: ReactNode[] = gruposDePecas.flatMap((bloco, gi) => [
    <div key={`pecas-${gi}`} style={{ paddingTop: gi > 0 ? 14 : 0 }}>{sectionTitle(bloco.titulo, C.verde)}</div>,
    ...bloco.lista.map((p) => {
          const k = statusOf(p);
          const color = k === "postado" ? C.green : k === "aprovado" ? C.green
            : k === "pendente" ? C.amber : k === "ajuste_solicitado" ? C.orange : C.sub;
          const label = k === "postado" ? "Publicado" : k === "aprovado" ? "Aprovado"
            : k === "pendente" ? "Aguardando" : k === "ajuste_solicitado" ? "Em ajuste" : "Em produção";
          const dia = publishedDayOf(p) ?? p.scheduled_date;
          // Primeiro link da pasta: o campo pode ter vários, um por linha (29/11/2026).
          const drive = firstRefLink((p as { drive_folder_url?: string | null }).drive_folder_url);
          return (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 13px", borderRadius: 14, marginBottom: 5, background: C.cremeCard }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: C.ink }}>{p.title}</div>
                <div style={{ fontSize: 10.5, color: C.sub }}>
                  {FORMAT_LABELS[p.format] ?? cap(p.format)} · {cap(p.platform)}
                  {dia ? ` · ${parseDateOnly(dia).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}` : ""}
                </div>
              </div>
              {/* A pasta do Drive da peça, puxada do post. data-pdf-link faz o
                  exportador criar a ÁREA CLICÁVEL no PDF (o PDF é imagem, mas o
                  jsPDF aceita anotação de link por cima). No preview é <a> normal. */}
              {drive && (
                <a
                  href={drive}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-pdf-link={drive}
                  style={{ fontSize: 10.5, fontWeight: 700, color: C.azul, whiteSpace: "nowrap", textDecoration: "underline" }}
                >
                  arquivos no Drive
                </a>
              )}
              <div style={{ fontSize: 10.5, fontWeight: 700, color, whiteSpace: "nowrap" }}>{label}</div>
            </div>
          );
    }),
  ]);

  /* ═══ FLUXOS DE BLOCOS (Walter e Gabriela, 01/12/2026: o ranking, a retenção
     e outras listas ficavam atrás do rodapé quando a linha crescia). As seções
     com lista viraram uma sequência de blocos soltos: cada bloco é medido de
     verdade na largura da folha e o que não cabe acima do rodapé desce pra
     folha seguinte, com "(continuação)". Nada some. */
  const igTopo = perf.has ? (
    <div>
      {/* Os números grandes num bloco em degradê rosa, laranja e amarelo, com
          cartões brancos (rebranding 01/12/2026). Os mesmos números de antes. */}
      <div style={{ borderRadius: 26, padding: "20px 22px", background: "linear-gradient(135deg, #FFE3EF 0%, #FFF1EB 50%, #FFF7D6 100%)" }}>
      {sectionTitle(`Desempenho no Instagram (${perf.posts} post${perf.posts === 1 ? "" : "s"})`, C.azul)}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {statCard("Alcance", nb(perf.reach), C.ink, igDelta.has ? igDelta.reach : undefined, "", false, "#fff")}
        {statCard("Visualizações", nb(perf.views), C.ink, igDelta.has ? igDelta.views : undefined, "", false, "#fff")}
        {statCard("Interações", nb(perf.interactions), C.ink, igDelta.has ? igDelta.interactions : undefined, "", false, "#fff")}
        {statCard("Salvamentos", nb(perf.saved), C.ink, undefined, "", false, "#fff")}
        {perf.engRate !== null && statCard(
          "Taxa de engajamento",
          `${perf.engRate.toFixed(1).replace(".", ",")}%`,
          perf.engRate >= 3 ? C.green : C.ink,
          igDelta.engRate ?? undefined,
          "%",
          false,
          "#fff",
        )}
      </div>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
        {statCard("Curtidas", nb(perf.likes))}
        {statCard("Comentários", nb(perf.comments))}
        {followers && (
          <div key="seguidores" style={{ flex: 1, minWidth: 118, border: `1px solid ${C.line}`, borderRadius: 18, padding: "13px 15px", background: C.cremeCard }}>
            <div style={{ fontFamily: BALOO, fontSize: 26, fontWeight: 800, lineHeight: 1, color: followers.delta >= 0 ? C.green : C.orange }}>
              {followers.delta >= 0 ? "+" : ""}{nb(followers.delta)}
            </div>
            <div style={{ fontSize: 10.5, color: C.sub, marginTop: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>Seguidores no período</div>
            <div style={{ fontSize: 10, color: C.sub, marginTop: 5 }}>de {nb(followers.start)} para {nb(followers.end)}</div>
            {seguidores.dosPosts > 0 && (
              <div style={{ fontSize: 10, color: C.sub, marginTop: 3 }}>{nb(seguidores.dosPosts)} vieram direto dos posts</div>
            )}
          </div>
        )}
        {/* Sem saldo do período ainda: o número de hoje e desde quando mede. */}
        {!followers && seguidores.hoje != null && (
          <div key="seguidores-hoje" style={{ flex: 1, minWidth: 118, border: `1px solid ${C.line}`, borderRadius: 18, padding: "13px 15px", background: C.cremeCard }}>
            <div style={{ fontFamily: BALOO, fontSize: 26, fontWeight: 800, lineHeight: 1, color: C.ink }}>{nb(seguidores.hoje)}</div>
            <div style={{ fontSize: 10.5, color: C.sub, marginTop: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>Seguidores hoje</div>
            {seguidores.desde && <div style={{ fontSize: 10, color: C.sub, marginTop: 5 }}>medindo desde {parseDateOnly(seguidores.desde).toLocaleDateString("pt-BR")}</div>}
          </div>
        )}
        {/* Seguidores que os posts trouxeram, quando não há saldo pra mostrar junto. */}
        {!followers && seguidores.dosPosts > 0 && (
          <div key="seguidores-posts" style={{ flex: 1, minWidth: 118, border: `1px solid ${C.line}`, borderRadius: 18, padding: "13px 15px", background: C.cremeCard }}>
            <div style={{ fontFamily: BALOO, fontSize: 26, fontWeight: 800, lineHeight: 1, color: C.green }}>+{nb(seguidores.dosPosts)}</div>
            <div style={{ fontSize: 10.5, color: C.sub, marginTop: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>Seguidores vindos dos posts</div>
            <div style={{ fontSize: 10, color: C.sub, marginTop: 5 }}>soma de {seguidores.postsComDado} post{seguidores.postsComDado === 1 ? "" : "s"} do período</div>
          </div>
        )}
      </div>
      {!igDelta.has && (
        <div style={{ fontSize: 10, color: C.sub, marginTop: 8 }}>
          Não há medição do Instagram em {prevPeriod.label}, então este é o primeiro período com comparação possível.
        </div>
      )}
    </div>
  ) : null;
  // Linha compacta do ranking: visualizações em destaque e o resto numa linha
  // menor, com números abreviados (3,5 mil), pra caber sem quebrar em duas.
  const linhaRanking = (r: IgMediaRow, i: number) => {
    const views = viewsOf(r.metrics);
    const alcance = Number(r.metrics?.reach) || 0;
    return (
      <div key={`rk-${i}`} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", borderRadius: 16, marginBottom: 6, background: C.cremeCard }}>
        <div style={{ width: 26, height: 26, borderRadius: 99, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", paddingBottom: 3, boxSizing: "border-box", fontSize: 13, fontWeight: 800, lineHeight: 1, background: i === 0 ? C.amarelo : "#fff", color: C.ink }}>{i + 1}</div>
        <div style={{ width: 40, height: 40, borderRadius: 8, background: C.soft, overflow: "hidden", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {r.thumbnail_url
            ? <img src={r.thumbnail_url} alt="" crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            : <span style={{ fontSize: 9, color: C.sub }}>{MEDIA_PT[r.media_type ?? ""] ?? "post"}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
          <div style={{ fontSize: 10.5, color: C.sub }}>{MEDIA_PT[r.media_type ?? ""] ?? r.media_type ?? "Post"} · {dtFmt(r.posted_at)}</div>
          <div style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
            {views ? `${views.toLocaleString("pt-BR")} visualizações` : `${alcance.toLocaleString("pt-BR")} alcance`}
          </div>
          <div style={{ fontSize: 10, color: C.sub }}>
            {views ? `${numCurto(alcance)} alcance · ` : ""}{numCurto(Number(r.metrics?.likes) || 0)} curtidas · {numCurto(Number(r.metrics?.comments) || 0)} coment.
          </div>
        </div>
        <div style={{ fontFamily: BALOO, fontSize: 15, fontWeight: 800, color: C.brand, whiteSpace: "nowrap" }}>{engOf(r.metrics)} interações</div>
      </div>
    );
  };
  const fluxoIg: ReactNode[] = perf.has ? [
    igTopo,
    ...(ranking.length > 0 ? [
      <div key="rk-titulo" style={{ fontFamily: BALOO, fontSize: 18, fontWeight: 800, color: C.ink, margin: "16px 0 8px", lineHeight: 1.3 }}>
        Ranking de posts{bestHour ? <span style={{ fontFamily: "inherit", fontSize: 12, fontWeight: 700, color: C.sub }}>{` · top post publicado às ${bestHour}`}</span> : ""}
      </div>,
      ...ranking.map(linhaRanking),
    ] : []),
  ] : [];

  const fluxoProduzimos: ReactNode[] = perf.has && pieces.length > 0 ? [
    <div key="pz-titulo">{sectionTitle(`${incluiFora ? "As publicações" : "As peças que produzimos"} e o que renderam (${pieces.length})`, C.verde)}</div>,
    ...pieces.map((p, i) => (
      <div key={`pz-${i}`} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", borderRadius: 16, marginBottom: 6, background: C.cremeCard }}>
        <div style={{ width: 40, height: 40, borderRadius: 8, background: C.soft, overflow: "hidden", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {p.thumbnail_url
            ? <img src={p.thumbnail_url} alt="" crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            : <span style={{ fontSize: 9, color: C.sub }}>{p.format ? (FORMAT_LABELS[p.format] ?? p.format) : "post"}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: C.ink }}>{truncaPdf(p.title, 78)}</div>
          <div style={{ fontSize: 10.5, color: C.sub }}>
            {p.format ? (FORMAT_LABELS[p.format] ?? cap(p.format)) : "Post"}{p.posted_at ? ` · ${dtFmt(p.posted_at)}` : ""}
          </div>
        </div>
        <div style={{ textAlign: "right", whiteSpace: "nowrap", lineHeight: 1.35 }}>
          {/* Visualizações em destaque quando o Instagram manda; sem elas
              (post antigo), o alcance continua sendo o número da frente. */}
          <div style={{ fontSize: 12, fontWeight: 800, color: C.ink }}>
            {p.views > 0 ? `${p.views.toLocaleString("pt-BR")} visualizações` : `${p.reach.toLocaleString("pt-BR")} alcance`}
          </div>
          <div style={{ fontSize: 10, color: C.sub }}>
            {p.views > 0 ? `${numCurto(p.reach)} alcance · ` : ""}{numCurto(p.saved)} salvos · {numCurto(p.interactions)} inter.
          </div>
        </div>
      </div>
    )),
  ] : [];

  const temDirecionamento = perf.has && (byProducedFormat.length > 0 || byProducedHook.length > 0 || crossHl.length > 0 || cross.hasData || topReels.length > 0);
  const fluxoDirecionamento: ReactNode[] = !temDirecionamento ? [] : [
    <div key="dr-titulo">
      {sectionTitle("Direcionamento do período", C.lilas)}
      {crossHl.length > 0 && (
        <div style={{ padding: "12px 14px", border: `1px solid ${C.line}`, borderRadius: 18, background: C.soft, marginBottom: 14 }}>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {crossHl.map((h, i) => (
              <li key={i} style={{ fontSize: 11.5, color: C.ink, marginBottom: 5, lineHeight: 1.5 }}>{h}</li>
            ))}
          </ul>
        </div>
      )}
    </div>,
    byProducedFormat.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 8 }}>{incluiFora ? "Alcance médio por formato da peça" : "Alcance médio por formato que produzimos"}</div>
          {(() => { const mx = Math.max(...byProducedFormat.map((r) => r.avg), 0); return byProducedFormat.map((r) => crossRow(FORMAT_LABELS[r.f] ?? cap(r.f), r.avg, r.n, mx)); })()}
        </div>
    ),
    byProducedHook.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 8 }}>{incluiFora ? "Alcance médio por hook" : "Alcance médio por hook que produzimos"}</div>
          {(() => { const mx = Math.max(...byProducedHook.map((r) => r.avg), 0); return byProducedHook.map((r) => crossRow(r.h, r.avg, r.n, mx, true)); })()}
        </div>
    ),
    cross.hasData && (
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginBottom: 12 }}>
          {cross.byFormat.length > 0 && (
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 8 }}>Alcance médio por formato</div>
              {(() => { const mx = Math.max(...cross.byFormat.map((r) => r.avgReach), 0); return cross.byFormat.map((r) => crossRow(r.label, r.avgReach, r.count, mx)); })()}
            </div>
          )}
          {cross.byWeekday.length > 1 && (
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 8 }}>Alcance médio por dia</div>
              {(() => { const mx = Math.max(...cross.byWeekday.map((r) => r.avgReach), 0); return cross.byWeekday.map((r) => crossRow(r.label, r.avgReach, r.count, mx)); })()}
            </div>
          )}
          {cross.byTime.length > 1 && (
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 8 }}>Alcance médio por período</div>
              {(() => { const mx = Math.max(...cross.byTime.map((r) => r.avgReach), 0); return cross.byTime.map((r) => crossRow(r.label, r.avgReach, r.count, mx)); })()}
            </div>
          )}
        </div>
    ),
    ...(topReels.length > 0 ? [
      <div key="rt-titulo" style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 8, lineHeight: 1.4 }}>Reels com mais retenção (tempo médio assistido)</div>,
      ...topReels.map(({ r, watch, views }, i) => (
        <div key={`rt-${i}`} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", borderRadius: 16, marginBottom: 6, background: C.cremeCard }}>
          <div style={{ width: 20, fontSize: 13, fontWeight: 800, color: C.brand, textAlign: "center" }}>{i + 1}</div>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: C.soft, overflow: "hidden", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {r.thumbnail_url
              ? <img src={r.thumbnail_url} alt="" crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              : <span style={{ fontSize: 9, color: C.sub }}>Reels</span>}
          </div>
          <div style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.ink }}>{r.caption ? r.caption.slice(0, 60) : "Reels"}</div>
            <div style={{ fontSize: 10.5, color: C.sub }}>{fmtWatch(watch)} assistidos em média{views ? ` · ${fmtNum(views)} visualizações` : ""}</div>
          </div>
        </div>
      )),
    ] : []),
  ].filter(Boolean) as ReactNode[];

  const fluxoAudiencia: ReactNode[] = [
      audience.hasData && (
        <div key="aud">
          {sectionTitle(`Perfil de audiência${audience.source === "engaged" ? " (com base nos engajados)" : ""}`)}
          {(audience.age.length > 0 || audience.gender.length > 0) && (
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
              {audience.age.length > 0 && audienceCol("Faixa etária", audience.age)}
              {audience.gender.length > 0 && audienceCol("Gênero", audience.gender)}
            </div>
          )}
        </div>
      ),
      audience.hasData && (audience.city.length > 0 || audience.country.length > 0) && (
            <div key="aud-lugares" style={{ display: "flex", gap: 24, marginTop: 12, flexWrap: "wrap" }}>
              {audience.city.length > 0 && audienceCol("Principais cidades", audience.city)}
              {audience.country.length > 0 && audienceCol("Principais países", audience.country)}
            </div>
      ),
      stories.hasData && (
        <div key="st" style={{ paddingTop: audience.hasData ? 18 : 0 }}>
          {sectionTitle(`Stories (${stories.count} no período)`, C.rosa)}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {statCard("Alcance", nb(stories.reach))}
            {statCard("Alcance médio", nb(stories.avgReach))}
            {statCard("Respostas", nb(stories.replies))}
            {statCard("Taxa de resposta", `${stories.replyRate.toFixed(1).replace(".", ",")}%`)}
            {stories.navigation > 0 && statCard("Navegação", nb(stories.navigation))}
          </div>
        </div>
      ),
  ].filter(Boolean) as ReactNode[];

  const shotsPages = metricShots.map((s, si) => (
    <div key={s.path} style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {sectionTitle(metricShots.length > 1 ? `Métricas do Instagram · print ${si + 1} de ${metricShots.length}` : "Métricas do Instagram", C.azul)}
      <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "flex-start", justifyContent: "center" }}>
        <img src={s.url} alt="Print das métricas do Instagram" crossOrigin="anonymous" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 10, border: `1px solid ${C.line}` }} />
      </div>
    </div>
  ));

  const captacaoRow = (c: CaptureRow) => {
    const st = c.status === "concluida" ? { t: "Concluída", cor: C.green }
      : c.status === "cancelada" ? { t: "Cancelada", cor: C.sub }
      : { t: "Agendada", cor: C.amber };
    const dia = parseDateOnly(c.capture_date).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
    const local = [c.location, c.team].filter(Boolean).join(" · ");
    return (
      <div key={c.id} style={{ display: "flex", gap: 12, padding: "10px 13px", borderRadius: 16, marginBottom: 6, background: C.cremeCard, opacity: c.status === "cancelada" ? 0.6 : 1 }}>
        <div style={{ width: 56, flexShrink: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>{dia}</div>
          {(c.capture_time || c.duration_hours) && (
            <div style={{ fontSize: 10.5, color: C.sub }}>
              {[c.capture_time ? c.capture_time.slice(0, 5) : null, c.duration_hours ? (c.duration_hours >= 5 ? "+5h" : `${c.duration_hours}h`) : null].filter(Boolean).join(" · ")}
            </div>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, color: C.ink, lineHeight: 1.45, whiteSpace: "pre-wrap" }}>
            {c.note?.trim() ? c.note.trim() : <span style={{ color: C.sub, fontStyle: "italic" }}>Sem nota registrada.</span>}
          </div>
          {local && <div style={{ fontSize: 10.5, color: C.sub, marginTop: 3 }}>{local}</div>}
        </div>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: st.cor, whiteSpace: "nowrap", flexShrink: 0 }}>{st.t}</div>
      </div>
    );
  };
  /* Sem captação, a folha não sai (02/12/2026): ia uma página inteira dizendo
     "nenhuma captação" ou "vincule este cliente", que é assunto interno. */
  const fluxoCaptacao: ReactNode[] = (!client.crm_client_id || captureList.length === 0) ? [] : [
    <div key="cp-topo" style={{ marginBottom: 12 }}>
      {sectionTitle("Captação do período", C.rosa)}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {statCard(captureSummary.total === 1 ? "Captação" : "Captações", nb(captureSummary.total))}
        {statCard("Concluídas", nb(captureSummary.done), C.green)}
        {captureSummary.last && statCard("Última captação", parseDateOnly(captureSummary.last).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }))}
      </div>
    </div>,
    ...captureList.map(captacaoRow),
    captureSummary.cancelled > 0 && (
      <div key="cp-canceladas" style={{ fontSize: 10, color: C.sub, paddingTop: 2 }}>
        {captureSummary.cancelled === 1 ? "1 captação foi cancelada" : `${captureSummary.cancelled} captações foram canceladas`} no período.
      </div>
    ),
  ].filter(Boolean) as ReactNode[];

  // Reuniões do período: página(s) logo depois da captação, só quando existem.
  // Reuniões em blocos medidos (01/12/2026), como Materiais.
  const fluxoReunioes: ReactNode[] = reunioes.length === 0 ? [] : [
    <div key="rn-topo">{sectionTitle(`Reuniões do período (${reunioes.length})`, C.lilas)}</div>,
    ...reunioes.map((r) => (
              <div key={r.id} style={{ display: "flex", gap: 12, padding: "10px 13px", borderRadius: 16, marginBottom: 6, background: C.cremeCard }}>
                <div style={{ width: 56, flexShrink: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>{parseDateOnly(r.day).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</div>
                  {r.event_time && <div style={{ fontSize: 10.5, color: C.sub }}>{r.event_time.slice(0, 5)}</div>}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: C.ink }}>{r.title?.trim() || "Reunião"}</div>
                  {r.note?.trim() && <div style={{ fontSize: 11, color: C.sub, marginTop: 2, lineHeight: 1.45, whiteSpace: "pre-wrap" }}>{r.note.trim()}</div>}
                  {r.team && <div style={{ fontSize: 10.5, color: C.sub, marginTop: 2 }}>{r.team}</div>}
                </div>
              </div>
            )),
  ];

  // Materiais do período: só quando existem. Título, tipo, quem pediu, prazo,
  // status e a descrição (o briefing do pedido), que é o que o Walter pediu
  // pra aparecer.
  const MAT_TIPO: Record<string, string> = { apresentacao: "Apresentação", flyer: "Flyer", arte_avulsa: "Arte avulsa", post_carrossel: "Post / Carrossel", logo: "Logo", outro: "Outro" };
  const MAT_ST: Record<string, { txt: string; cor: string }> = {
    solicitado: { txt: "Recebido", cor: C.amber }, a_fazer: { txt: "Na fila", cor: C.sub },
    em_aprovacao: { txt: "Em aprovação", cor: C.azul }, aprovado: { txt: "Aprovado", cor: C.green }, ajuste: { txt: "Em ajuste", cor: C.orange },
    finalizado: { txt: "Entregue", cor: C.green },
  };
  // Materiais em blocos medidos (01/12/2026): a descrição longa de um pedido
  // empurrava a folha pra fora; agora cada pedido é um bloco e desce sozinho.
  const fluxoMateriais: ReactNode[] = materiais.length === 0 ? [] : [
    <div key="mt-topo" style={{ marginBottom: 12 }}>
      {sectionTitle(`Materiais do período (${materiais.length})`, C.amarelo)}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {statCard(materiais.length === 1 ? "Material" : "Materiais", nb(materiais.length))}
        {statCard("Pedidos pelo cliente", nb(materiais.filter((m) => m.requested_by === "cliente").length))}
        {statCard("Entregues", nb(materiais.filter((m) => m.status === "finalizado").length), C.green)}
      </div>
    </div>,
    ...materiais.flatMap((m) => {
              const st = MAT_ST[m.status] ?? MAT_ST.a_fazer;
              // Briefing longo em partes: a 1ª vai com o cabeçalho do pedido e
              // as outras viram blocos próprios, que descem de folha se preciso.
              const partes = partesDoTexto(m.description?.trim() ?? "");
              return [(
                <div key={m.id} style={{ display: "flex", gap: 12, padding: "10px 13px", borderRadius: partes.length > 1 ? "16px 16px 0 0" : 16, marginBottom: partes.length > 1 ? 0 : 6, background: C.cremeCard }}>
                  <div style={{ width: 56, flexShrink: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: C.ink }}>{parseDateOnly(m.created_at.slice(0, 10)).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</div>
                    <div style={{ fontSize: 10, color: C.sub }}>{m.requested_by === "cliente" ? "pedido seu" : "nossa iniciativa"}</div>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{m.title}</span>
                      <span style={{ fontSize: 10, fontWeight: 700, color: C.sub, background: C.soft, borderRadius: 999, padding: "0 8px 2px", height: 18, boxSizing: "border-box", display: "inline-flex", alignItems: "center", lineHeight: 1 }}>{MAT_TIPO[m.kind] ?? "Material"}</span>
                      <span style={{ fontSize: 10, fontWeight: 800, color: st.cor, border: `1px solid ${st.cor}`, borderRadius: 999, padding: "0 8px 2px", height: 18, boxSizing: "border-box", display: "inline-flex", alignItems: "center", lineHeight: 1 }}>{st.txt}</span>
                      {m.due_date && <span style={{ fontSize: 10, color: C.sub }}>pra {parseDateOnly(m.due_date).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</span>}
                    </div>
                    {partes[0] && <div style={{ fontSize: 11, color: C.sub, marginTop: 3, lineHeight: 1.45, whiteSpace: "pre-wrap" }}>{partes[0]}</div>}
                  </div>
                </div>
              ), ...partes.slice(1).map((parte, pi) => (
                <div key={`${m.id}-${pi}`} style={{ padding: "0 13px 10px 81px", borderRadius: pi === partes.length - 2 ? "0 0 16px 16px" : 0, marginBottom: pi === partes.length - 2 ? 6 : 0, background: C.cremeCard }}>
                  <div style={{ fontSize: 11, color: C.sub, lineHeight: 1.45, whiteSpace: "pre-wrap" }}>{parte}</div>
                </div>
              ))];
            }),
  ];

  // Próximos passos: página(s) opcional(is) no final, com a mesma formatação
  // rica do recado (negrito, tópicos, divisor) e continuação quando longo.
  const proximosLinhas = proximos.trim() ? proximos.trim().split("\n") : [];
  const proximosPages = proximosLinhas.length
    ? pack(proximosLinhas, estLinhas, 34).map((grupo, gi, all) => (
        <div key={`prox-${gi}`}>
          {sectionTitle(all.length > 1 ? `Próximos passos · parte ${gi + 1}` : "Próximos passos", C.verde)}
          <div style={{ padding: "12px 14px", border: `1px solid ${C.line}`, borderLeft: `3px solid ${C.verde}`, borderRadius: 12, background: C.cremeCard, fontSize: 12.5, color: C.ink, lineHeight: 1.6 }}>
            {renderTextoRico(grupo)}
          </div>
        </div>
      ))
    : [];

  // ── Sequência final das páginas ──
  const defs: { key: string; body: ReactNode; semChrome?: boolean; pularSeVazia?: boolean }[] = [
    { key: "capa", body: paginaCapa, semChrome: true },
  ];
  recadoPages.forEach((b, i) => defs.push({ key: `recado-${i}`, body: b }));
  /* FOLHAS CHEIAS (Gabriela, 02/12/2026): cada seção abria uma página própria
     e o PDF saía com várias folhas quase vazias. Agora as seções correm em
     cadeia: a próxima começa logo abaixo da anterior quando o título e o
     primeiro bloco dela cabem; senão, vai pra folha seguinte. Cada bloco é
     medido de verdade (provaFluxoRef), então nada é cortado. */
  const fluxos: { key: string; nome: string; blocos: ReactNode[] }[] = [
    { key: "resumo", nome: "Resumo", blocos: (stats.total === 0 && !perf.has ? [recadoNode, emptyNode] : [recadoNode, entregaNode, breakdownNode]).filter(Boolean) as ReactNode[] },
    { key: "leitura", nome: "O que o período mostrou", blocos: mostraSecao("leitura") ? fluxoLeitura : [] },
    { key: "pecas", nome: "Peças do período", blocos: mostraSecao("pecas") ? fluxoPecas : [] },
    { key: "ig", nome: "Desempenho no Instagram", blocos: mostraSecao("ig") ? fluxoIg : [] },
    { key: "produzimos", nome: incluiFora ? "As publicações" : "As peças que produzimos", blocos: mostraSecao("produzimos") ? fluxoProduzimos : [] },
    { key: "direcionamento", nome: "Direcionamento do período", blocos: mostraSecao("direcionamento") ? fluxoDirecionamento : [] },
    { key: "audiencia", nome: "Audiência", blocos: mostraSecao("audiencia") ? fluxoAudiencia : [] },
    { key: "captacao", nome: "Captação do período", blocos: mostraSecao("captacao") ? fluxoCaptacao : [] },
    { key: "reunioes", nome: "Reuniões do período", blocos: mostraSecao("reunioes") ? fluxoReunioes : [] },
    { key: "materiais", nome: "Materiais do período", blocos: mostraSecao("materiais") ? fluxoMateriais : [] },
  ];
  const RESERVA_CONTINUACAO = 26;
  const ALTURA_DE_TITULO = 140; // título, com os cartões de resumo dele quando há
  const ESPACO_ENTRE_SECOES = 22;
  type Pedaco = { no: ReactNode; h: number; secao: string; primeiro: boolean };
  const pushCadeia = (nome: string, keys: string[]) => {
    const partes = fluxos.filter((f) => keys.includes(f.key) && f.blocos.length > 0);
    if (partes.length === 0) return;
    const disponivel = caixaFolha.altura - 4;
    const medido = disponivel > 0 && partes.every((f) => alturasFluxo[f.key]?.length === f.blocos.length);
    // Antes da primeira medida: uma folha por seção, e a rede de segurança segura.
    const folhas: Pedaco[][] = [];
    if (!medido) {
      partes.forEach((f) => folhas.push(f.blocos.map((no, i) => ({ no, h: 0, secao: f.nome, primeiro: i === 0 }))));
    } else {
      const fila: Pedaco[] = partes.flatMap((f) => f.blocos.map((no, i) => ({ no, h: alturasFluxo[f.key][i], secao: f.nome, primeiro: i === 0 })));
      let atual: Pedaco[] = []; let soma = 0;
      for (const p of fila) {
        const extra = p.primeiro && atual.length > 0 ? ESPACO_ENTRE_SECOES : 0;
        const teto = atual.length > 0 && !atual[0].primeiro ? disponivel - RESERVA_CONTINUACAO : disponivel;
        if (atual.length && soma + extra + p.h > teto) {
          // Título sozinho no pé da folha não fica: desce junto com o bloco dele.
          const ultimo = atual[atual.length - 1];
          const levar = atual.length > 1 && ultimo.h < ALTURA_DE_TITULO && (ultimo.primeiro || !p.primeiro) && ehTitulo(ultimo.no) ? [atual.pop() as Pedaco] : [];
          folhas.push(atual);
          atual = levar; soma = levar.reduce((t, k) => t + k.h, 0);
          atual.push(p); soma += p.h;
        } else {
          atual.push(p); soma += extra + p.h;
        }
      }
      if (atual.length) folhas.push(atual);
    }
    folhas.forEach((g, gi) => defs.push({
      key: `${nome}-${gi}`,
      body: (
        <>
          {!g[0].primeiro && !ehTitulo(g[0].no) && <div style={{ fontSize: 10.5, fontWeight: 700, color: C.sub, marginBottom: 8, lineHeight: 1.6 }}>{g[0].secao} (continuação)</div>}
          {g.map((p, i) => <div key={i} style={{ display: "flow-root", paddingTop: p.primeiro && i > 0 ? ESPACO_ENTRE_SECOES : 0 }}>{p.no}</div>)}
        </>
      ),
    }));
  };
  /* A análise fica fixa logo depois do resumo: se mudasse de lugar conforme tem
     texto ou não, o editor perderia o cursor na primeira letra. Por isso a
     leitura abre a cadeia dos números, em vez de sobrar sozinha numa folha. */
  pushCadeia("abertura", ["resumo"]);
  // A página da análise só SAI NO PDF quando há texto. Vazia, ela aparece na
  // prévia (pra dar onde escrever) mas não vai pra visualização do cliente.
  defs.push({ key: "analise", body: analiseNode, pularSeVazia: true });
  // Sem print no meio, captação, reuniões e materiais seguem na mesma cadeia.
  const campo = ["captacao", "reunioes", "materiais"];
  pushCadeia("numeros", ["leitura", "pecas", "ig", "produzimos", "direcionamento", "audiencia", ...(shotsPages.length === 0 ? campo : [])]);
  shotsPages.forEach((b, i) => defs.push({ key: `print-${i}`, body: b }));
  if (shotsPages.length > 0) pushCadeia("campo", campo);
  proximosPages.forEach((b, i) => defs.push({ key: `proximos-${i}`, body: b }));
  defs.push({ key: "final", body: paginaFinal, semChrome: true });

  const sai = (p: { pularSeVazia?: boolean }) => !(p.pularSeVazia && !analiseTemTexto);
  const totalPaginas = defs.filter(sai).length;
  let numeroCorrente = 0;
  /* A primeira folha com moldura vira a RÉGUA: é dela que sai a largura e a
     altura reais da área de conteúdo, usadas pra medir o recado. */
  let jaMarcouRegua = false;
  const paginasRender = defs.map((p) => {
    const entra = sai(p);
    if (entra) numeroCorrente += 1;
    const numero = numeroCorrente;
    const ehRegua = !p.semChrome && !jaMarcouRegua;
    if (ehRegua) jaMarcouRegua = true;
    return (
      <div key={p.key} style={{ boxShadow: "0 6px 20px -12px rgba(0,0,0,.35)", borderRadius: 6, overflow: "hidden", border: `1px solid ${C.line}`, opacity: entra ? 1 : 0.8 }}>
        <div data-pdf-page data-pdf-skip={entra ? undefined : "1"} style={{ width: "100%", aspectRatio: "210 / 297", background: "#ffffff", display: "flex", flexDirection: "column", overflow: "hidden", boxSizing: "border-box", fontFamily: "Inter, system-ui, sans-serif", color: C.ink }}>
          {p.semChrome ? p.body : (
            <>
              {cabecalhoPagina}
              {/* data-pdf-cabe: a rede de segurança (encaixarFolhas) reduz o
                  conteúdo se ele ainda passar do rodapé. */}
              <div ref={ehRegua ? folhaRef : undefined} data-pdf-cabe="" style={{ flex: 1, minHeight: 0, overflow: "hidden", padding: "14px 32px 6px" }}><div>{p.body}</div></div>
              {entra
                ? rodapePagina(numero, totalPaginas)
                : (
                  <div style={{ padding: "10px 32px 16px", borderTop: `1px solid ${C.line}`, background: C.cremeCard, fontSize: 9.5, color: C.sub, textAlign: "center", flexShrink: 0 }}>
                    Esta página só entra no PDF quando a análise tiver texto.
                  </div>
                )}
            </>
          )}
        </div>
      </div>
    );
  });


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl md:max-w-6xl rounded-2xl p-0 overflow-hidden">
        <div className="sm:max-h-[90vh] overflow-y-auto md:overflow-hidden md:flex md:flex-col p-6">
        <DialogHeader>
          <DialogTitle className="font-display">Relatório do cliente</DialogTitle>
        </DialogHeader>

        {/* Desktop (md+): editor à esquerda, prévia à direita, cada coluna com o
            próprio scroll. Mobile continua empilhado num scroll só. */}
        <div className="md:mt-2 md:grid md:grid-cols-[380px_minmax(0,1fr)] md:gap-5 md:flex-1 md:min-h-0">
        <div className="report-col md:min-h-0 md:overflow-y-auto md:rounded-2xl md:border md:border-border md:bg-card/60 md:p-4">

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-body text-muted-foreground">Período:</span>
          {periods.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setPeriodKey(m.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-body border transition-colors ${
                periodKey === m.key
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Extrair por data específica: escolhe De/Até e o relatório passa a usar
            esse intervalo (vira a opção "Período personalizado" selecionada). */}
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div className="flex flex-col">
            <label htmlFor="rep-de" className="text-[11px] font-body text-muted-foreground mb-0.5">De</label>
            <input
              id="rep-de"
              type="date"
              value={customFrom}
              max={customTo || undefined}
              onChange={(e) => { setCustomFrom(e.target.value); if (e.target.value && customTo) setPeriodKey("custom"); }}
              className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-body text-foreground outline-none focus:border-primary"
            />
          </div>
          <div className="flex flex-col">
            <label htmlFor="rep-ate" className="text-[11px] font-body text-muted-foreground mb-0.5">Até</label>
            <input
              id="rep-ate"
              type="date"
              value={customTo}
              min={customFrom || undefined}
              onChange={(e) => { setCustomTo(e.target.value); if (customFrom && e.target.value) setPeriodKey("custom"); }}
              className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-body text-foreground outline-none focus:border-primary"
            />
          </div>
          {customPeriod && periodKey === "custom" && (
            <span className="text-[11px] font-body text-primary pb-1.5">Usando {customPeriod.label}</span>
          )}
        </div>

        {/* O que entra: formatos e seções (Gabriela, 02/12/2026). */}
        <div className="mt-3 rounded-2xl border border-border bg-muted/30 p-3">
          <p className="text-xs font-body font-semibold text-foreground">
            O que entra no relatório <span className="font-normal text-muted-foreground">(toque pra tirar ou devolver)</span>
          </p>
          {([
            ["Formatos", GRUPOS_FORMATO.map((g) => ({ k: `f:${g.key}`, label: g.label }))],
            ["Instagram", [{ k: CHAVE_FORA, label: "Posts fora do Cria" }]],
            ["Seções", SECOES_RELATORIO.map((x) => ({ k: `s:${x.key}`, label: x.label }))],
          ] as [string, { k: string; label: string }[]][]).map(([titulo, itens]) => (
            <div key={titulo} className="mt-2">
              <p className="mb-1 text-[11px] font-body text-muted-foreground">{titulo}</p>
              <div className="flex flex-wrap gap-1.5">
                {itens.map(({ k, label }) => {
                  const fora = k === CHAVE_FORA ? !incluiFora : escondidos.includes(k);
                  return (
                    <button key={k} type="button" aria-pressed={!fora} onClick={() => alternarFiltro(k)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-body transition-colors ${fora
                        ? "border-dashed border-border text-muted-foreground line-through"
                        : "border-primary/30 bg-primary/10 font-semibold text-foreground"}`}>
                      {!fora && <Check className="h-3 w-3 text-primary" />}{label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {escondidos.length > 0 && (
            <p className="mt-2 text-[11px] font-body text-muted-foreground">
              Os números já seguem o que você escolheu. Fica salvo pra este cliente neste aparelho. Se a análise já estava escrita, gere de novo.
            </p>
          )}
        </div>

        <p className="mt-2 text-[11px] font-body text-muted-foreground">
          {linked
            ? "✨ A análise da Cria IA vai usar a persona e o segmento do cadastro central deste cliente."
            : "Dica: vincule este cliente ao cadastro central (no cadastro do Cria Post) pra uma análise mais rica."}
        </p>

        {/* Recado da social mídia: texto livre que abre o relatório pro cliente.
            Persistido por cliente+período quando há cadastro central vinculado. */}
        <div className="mt-3">
          <div className="flex items-center justify-between">
            <label htmlFor="report-notes" className="text-xs font-body font-semibold text-foreground">
              Recado da social mídia <span className="font-normal text-muted-foreground">(aparece no início do relatório)</span>
            </label>
            <div className="flex items-center gap-2">
              {notesSaving && <span className="text-[11px] font-body text-muted-foreground">salvando…</span>}
              {canPersistNotes && (
                <button
                  type="button"
                  onClick={async () => { await saveNotes(); toast.success("Nota e análise salvas pra este período."); }}
                  className="rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-body text-foreground hover:bg-accent"
                >
                  Salvar nota
                </button>
              )}
            </div>
          </div>
          <EditorRico innerRef={recadoRef} valor={notes} onChange={setNotes}
            placeholder="Ex.: um resumo do mês, os próximos passos, um recado pro cliente." />
          <p className="text-[11px] font-body text-muted-foreground mt-1">
            {canPersistNotes
              ? "Salva sozinho enquanto você escreve, por período. O botão Salvar nota serve pra confirmar na hora."
              : "Vincule o cliente ao cadastro central pra guardar o recado entre sessões. Por ora ele sai só neste PDF."}
          </p>
        </div>

        {/* Próximos passos: opcional, sai no FINAL do relatório (antes da contracapa). */}
        <div className="mt-3">
          <label htmlFor="report-next" className="text-xs font-body font-semibold text-foreground">
            Próximos passos <span className="font-normal text-muted-foreground">(opcional, vira uma página no final do relatório)</span>
          </label>
          <EditorRico valor={proximos} onChange={setProximos} minHeight={80}
            placeholder="Ex.: a perspectiva pro próximo mês, o que vamos priorizar, campanhas previstas." />
        </div>

        {/* Prints das métricas do Instagram: sobe a imagem e ela entra no relatório */}
        <div className="mt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-body font-semibold text-foreground">
              Métricas do Instagram <span className="font-normal text-muted-foreground">(suba o print do app, entra no relatório)</span>
            </span>
            {uploadingShot && <span className="text-[11px] font-body text-muted-foreground">enviando…</span>}
          </div>
          <input
            ref={shotInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => onPickShots(e.target.files)}
            className="hidden"
          />
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {metricShots.map((s) => (
              <div key={s.path} className="relative h-16 w-16 overflow-hidden rounded-lg border border-border bg-muted">
                <img src={s.url} alt="Print das métricas" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeShot(s.path)}
                  title="Remover print"
                  className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white text-xs leading-none"
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => shotInputRef.current?.click()}
              disabled={uploadingShot}
              className="flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-border text-muted-foreground hover:border-primary hover:text-foreground disabled:opacity-50"
            >
              {uploadingShot ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="text-lg leading-none">+</span>}
              <span className="text-[10px]">print</span>
            </button>
          </div>
          <p className="text-[11px] font-body text-muted-foreground mt-1">
            {canPersistNotes
              ? "Ótimo pra cliente sem o Instagram conectado. Salvo por cliente e período."
              : "Vincule o cliente ao cadastro central pra guardar os prints entre sessões. Por ora saem só neste PDF."}
          </p>
        </div>

        {/* Barra de formatação (fora do que vira PDF) */}
        <style>{`.report-col::-webkit-scrollbar{width:8px;}
.report-col::-webkit-scrollbar-thumb{background:hsl(var(--border));border-radius:999px;}
.report-col::-webkit-scrollbar-track{background:transparent;border-radius:999px;}
.report-col{scrollbar-width:thin;scrollbar-color:hsl(var(--border)) transparent;}
.report-editor:empty:before{content:attr(data-placeholder);color:#9ca3af;}
.editor-rico:empty:before{content:attr(data-placeholder);color:#9ca3af;}
.report-editor ul{list-style:disc;padding-left:22px;margin:6px 0;} .report-editor ol{list-style:decimal;padding-left:22px;margin:6px 0;} .report-editor li{margin-bottom:4px;} .report-editor p{margin:0 0 8px;}`}</style>
        {(analiseTemTexto || analiseFocada) && (
          <div className="mt-3 flex items-center gap-1">
            <span className="text-xs font-body text-muted-foreground mr-1">Formatar análise:</span>
            {([
              ["Negrito", "bold", "B", "font-bold"],
              ["Itálico", "italic", "I", "italic"],
              ["Lista com marcadores", "insertUnorderedList", "•", ""],
              ["Lista numerada", "insertOrderedList", "1.", ""],
            ] as [string, string, string, string][]).map(([label, cmd, icon, cls]) => (
              <button
                key={cmd}
                type="button"
                title={label}
                aria-pressed={!!active[cmd]}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => exec(cmd)}
                className={`h-8 w-8 rounded-lg border text-sm transition-colors ${cls} ${
                  active[cmd]
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-foreground border-border hover:bg-accent"
                }`}
              >
                {icon}
              </button>
            ))}
          </div>
        )}

        {/* Por que o saldo de seguidores não saiu (só na tela, não vai pro PDF). */}
        {perf.has && seguidores.motivo && (
          <p className="mt-3 rounded-xl border border-border bg-muted/40 px-3 py-2 text-[0.75rem] font-body leading-relaxed text-muted-foreground">
            <b className="text-foreground">Seguidores:</b> {seguidores.motivo}
          </p>
        )}

        {/* Gerar análise faz parte de MONTAR o relatório, então o botão vive aqui,
            perto das métricas (era duplicado no rodapé e confundia). */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={genAI} disabled={aiLoading}>
            {aiLoading ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Analisando…</> : <><Sparkles className="h-4 w-4 mr-1.5" /> Gerar análise (Cria IA)</>}
          </Button>
          <span className="text-[11px] font-body text-muted-foreground">Entra na seção “Análise do período” da prévia (e dá pra editar por lá).</span>
        </div>

        {/* Compartilhar: link público do PDF + WhatsApp + e-mail (mora na coluna
            do editor; a prévia fica inteira pra coluna da direita no desktop) */}
        <div className="mt-4 rounded-2xl border border-border bg-muted/30 p-3 sm:p-4">
          <p className="text-xs font-body font-semibold text-foreground">Compartilhar com o cliente</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={copyShareLink} disabled={sharing !== null}>
              {sharing === "link" ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5 mr-1.5" />} Copiar link
            </Button>
            <Button variant="outline" size="sm" onClick={sendWhatsApp} disabled={sharing !== null}>
              {sharing === "wa" ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5 mr-1.5" />} Enviar por WhatsApp
            </Button>
            <Button variant="outline" size="sm" onClick={sendEmail} disabled={sharing !== null}>
              {sharing === "mail" ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Mail className="h-3.5 w-3.5 mr-1.5" />} Enviar por e-mail
            </Button>
          </div>
          <p className="text-[11px] font-body text-muted-foreground mt-2">
            O link publica o PDF deste período pra você mandar direto.
            {!waPhone && " Dica: cadastre o telefone na ficha do cliente pro WhatsApp abrir já na conversa dele."}
          </p>
        </div>

        </div>

        {/* Prévia paginada (coluna direita no desktop): cada folha é uma página
            A4 REAL do PDF (o exportador fotografa folha por folha). */}
        <div ref={colunaPreviaRef} className="report-col mt-3 md:mt-0 md:min-h-0 md:overflow-y-auto md:rounded-2xl md:border md:border-border md:bg-muted/30 md:p-4">
          <div className="mb-1 text-xs font-body font-semibold text-foreground">
            Prévia do relatório <span className="font-normal text-muted-foreground">(cada folha é uma página A4 do PDF. Pra editar a análise, clique no texto dela e digite.)</span>
          </div>
          <div style={{ height: alturaPrevia ?? undefined, overflow: "hidden" }}>
            <div ref={escalaRef} style={{ width: LARGURA_FOLHA, transform: `scale(${escalaPrevia})`, transformOrigin: "top left" }}>
              <div ref={reportRef} style={{ display: "flex", flexDirection: "column", gap: 14, width: LARGURA_FOLHA }}>
                {paginasRender}
              </div>
            </div>
          </div>
          {/* Fora do reportRef de propósito: é régua, não entra no PDF. */}
          {provaDoRecado}
          {/* Clone invisível dos fluxos, na largura da folha, pra medir. */}
          {caixaFolha.largura > 0 && (
            <div aria-hidden ref={provaFluxoRef} style={{ position: "fixed", left: -99999, top: 0, width: caixaFolha.largura, pointerEvents: "none", opacity: 0, fontFamily: "Inter, system-ui, sans-serif", color: C.ink }}>
              {fluxos.map((f) => (
                <div key={f.key} data-fluxo={f.key}>
                  {f.blocos.map((b, i) => <div key={i} style={{ display: "flow-root" }}>{b}</div>)}
                </div>
              ))}
            </div>
          )}
        </div>

        </div>

        {/* O Gerar análise vive SÓ na coluna do editor. O rodapé fica pra
            fechar/baixar. */}
        <DialogFooter className="mt-4">
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
            <Button onClick={download} disabled={downloading}>
              {downloading ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Gerando…</> : <><Download className="h-4 w-4 mr-1.5" /> Baixar PDF</>}
            </Button>
          </div>
        </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
