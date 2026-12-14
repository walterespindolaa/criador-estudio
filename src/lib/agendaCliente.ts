import { hojeBR, parseDateOnly } from "@/lib/date-br";

/* Contas de dia e semana da agenda de stories (Gabriela, 14/12/2026). Servem a
   grade da social mídia e a agenda do cliente no link, pra as duas contarem a
   semana do mesmo jeito (segunda a domingo). */

export const DIAS_SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const somaDias = (iso: string, n: number) => { const d = parseDateOnly(iso); d.setDate(d.getDate() + n); return ymd(d); };
export const segundaDe = (iso: string) => { const d = parseDateOnly(iso); return somaDias(iso, -((d.getDay() + 6) % 7)); };
export const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const diaPorExtenso = (iso: string) => {
  const t = parseDateOnly(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
export const primeiroDoMes = (iso: string) => `${iso.slice(0, 7)}-01`;
export const ultimoDoMes = (iso: string) => ymd(new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0));

/** Semanas (segunda a domingo) que cobrem o intervalo inteiro. */
export function semanasDoIntervalo(inicio: string, fim: string): string[][] {
  const out: string[][] = [];
  for (let s = segundaDe(inicio); s <= fim; s = somaDias(s, 7)) {
    out.push(Array.from({ length: 7 }, (_, i) => somaDias(s, i)));
  }
  return out;
}

/** Da segunda da primeira data ao domingo da última. null se não há data. */
export function semanasQueCobrem(datas: (string | null)[]): [string, string] | null {
  const d = datas.filter((x): x is string => !!x).sort();
  return d.length ? [segundaDe(d[0]), somaDias(segundaDe(d[d.length - 1]), 6)] : null;
}

// Pela extensão também: HEIC e MOV chegam sem tipo em parte dos navegadores.
export const ehVideoArquivo = (f: { type: string; name: string }) => f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
export const ehImagemArquivo = (f: { type: string; name: string }) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name);

/** Hora de agora em Brasília (HH:MM), no mesmo relógio do banco. */
export const horaBR = (d: Date = new Date()) =>
  d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false });

type PostDaGrade = {
  scheduled_date: string | null; scheduled_time?: string | null; publish_status?: string | null;
  auto_publish?: boolean | null; approval_status?: string | null; status?: string | null;
};

export const jaPublicado = (p: PostDaGrade) =>
  p.publish_status === "publicado" || p.approval_status === "postado" || p.status === "publicado";

/** O dia passou e o post não foi publicado nem marcado como postado. */
export function naoSaiu(p: PostDaGrade, hoje: string = hojeBR()): boolean {
  return !!p.scheduled_date && p.scheduled_date < hoje && !jaPublicado(p)
    && p.publish_status !== "publicando" && p.approval_status !== "arquivado";
}

/** Por que este card não pode ir pra este dia. null = pode.
 *  Post agendado pra sair sozinho não vai pro passado: o banco refaz a hora de
 *  publicação a partir da data, e ele sairia na mesma hora, sem ninguém pedir. */
export function motivoNaoMover(p: PostDaGrade, dia: string, hoje: string = hojeBR(), agora: string = horaBR()): string | null {
  if (jaPublicado(p)) return "Esse story já foi publicado, a data dele não muda.";
  if (p.publish_status === "publicando") return "Esse story está saindo agora. Espere terminar.";
  if (p.publish_status === "na_fila" && p.auto_publish
    && (dia < hoje || (dia === hoje && (p.scheduled_time ?? "00:00").slice(0, 5) <= agora))) {
    return "Esse story está agendado pra sair sozinho e esse horário já passou. Mude o horário antes de trazer pra cá.";
  }
  return null;
}
