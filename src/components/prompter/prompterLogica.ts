/* ═══════════════════════════════════════════════════════════════════════════
   LÓGICA PURA DO CRIA PROMPTER (Walter, 29/12/2026: "valide a parte do cria
   prompter inteiro pra nao ter travas e bugs por favor, sendo versatil").

   O player é uma engine imperativa depurada no aparelho. O que dá pra provar
   com teste (escolha do formato do vídeo, textos de erro, limites, âncora da
   leitura, rascunho do roteiro) mora aqui, sem DOM, e o player só chama.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Ordem de preferência do vídeo gravado: MP4 (iPhone, e o que o Instagram e o
 *  CapCut aceitam sem converter) antes de WebM (Chrome antigo, Firefox). */
export const MIMES_VIDEO = [
  "video/mp4;codecs=avc1.640028,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

/** Primeiro formato que o aparelho grava. "" = deixa o navegador escolher. */
export function escolherMime(suporta: (mime: string) => boolean): string {
  for (const m of MIMES_VIDEO) {
    try { if (suporta(m)) return m; } catch { /* navegador antigo: tenta o próximo */ }
  }
  return "";
}

export function extensaoDoMime(mime: string): "mp4" | "webm" {
  return /mp4/i.test(mime) ? "mp4" : "webm";
}

/** 75 → "01:15". Nunca negativo, nunca NaN. */
export function tempoMMSS(segundos: number): string {
  const s = Number.isFinite(segundos) ? Math.max(0, Math.floor(segundos)) : 0;
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

export const WPM_MIN = 60;
export const WPM_MAX = 300;
export function limitarWpm(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 140;
  return Math.max(WPM_MIN, Math.min(WPM_MAX, Math.round(n)));
}

/* Ajustes salvos no aparelho podem vir quebrados (versão antiga, outro app
   mexeu no armazenamento, valor virou texto). Número fora da faixa travava o
   player: wpm NaN deixava o texto parado, fonte 0 sumia com o roteiro. */
const FAIXAS: Record<string, [number, number]> = {
  font: [20, 90], margin: [0, 30], line: [0.9, 2.2], weight: [300, 800],
  wpm: [WPM_MIN, WPM_MAX], count: [0, 10], readPos: [12, 50], cardH: [15, 70], cardW: [50, 100], fps: [15, 60],
};
export function sanearAjustes<T extends Record<string, unknown>>(salvo: T, padrao: T): T {
  const s: Record<string, unknown> = { ...salvo };
  for (const [k, [min, max]] of Object.entries(FAIXAS)) {
    if (!(k in padrao)) continue;
    const n = Number(s[k]);
    s[k] = Number.isFinite(n) && s[k] !== null && s[k] !== "" ? Math.max(min, Math.min(max, n)) : padrao[k];
  }
  for (const k of Object.keys(padrao)) {
    if (typeof padrao[k] === "boolean" && typeof s[k] !== "boolean") s[k] = padrao[k];
    if (typeof padrao[k] === "string" && typeof s[k] !== "string") s[k] = padrao[k];
  }
  return s as T;
}

/** Erro do getUserMedia em português, com o que a pessoa pode fazer.
 *  null = permissão negada: quem chama abre a folha de ajuda de permissão. */
export function mensagemErroMidia(nome: string | undefined, qual: "camera" | "mic"): string | null {
  const cam = qual === "camera";
  switch (nome) {
    case "NotAllowedError":
    case "SecurityError":
    case "PermissionDeniedError":
      return null;
    case "NotFoundError":
    case "DevicesNotFoundError":
      return cam ? "Não achei câmera neste aparelho. Dá pra ler o texto e gravar com outra câmera." : "Não achei microfone neste aparelho.";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return cam
        ? "A câmera está ocupada por outro app. Feche o outro app (câmera, chamada de vídeo) e toque de novo."
        : "O microfone está ocupado por outro app (ligação, gravador). Feche e toque de novo.";
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return cam ? "Esta câmera não aceita a qualidade escolhida. Troque a qualidade nos Ajustes." : "Este microfone não aceitou a configuração. Escolha outro nos Ajustes.";
    case "TypeError":
    case "NotSupportedError":
      return cam
        ? "Este navegador não libera a câmera aqui. Abra o Cria pelo app ou pelo Safari ou Chrome atualizado."
        : "Este navegador não libera o microfone aqui. Abra o Cria pelo app ou pelo Safari ou Chrome atualizado.";
    default:
      return cam ? "Não consegui ligar a câmera. Toque de novo; se continuar, feche e abra o app." : "Não consegui ligar o microfone. Confira a permissão e toque de novo.";
  }
}

/* GRAVAÇÃO LONGA NO IPHONE. O iPhone só entrega o vídeo inteiro no fim (em
   fatias o arquivo sai sem duração e o Fotos recusa). Então a gravação mora
   na memória até parar; passando de um certo tamanho o navegador cai e leva
   o vídeo junto. Melhor parar sozinho e salvar do que perder tudo. */
export const LIMITE_IPHONE_BYTES = 900 * 1024 * 1024;
export function bytesEstimados(videoBps: number, audioBps: number, segundos: number): number {
  return Math.max(0, ((videoBps + audioBps) / 8) * Math.max(0, segundos));
}
/** "ok" segue; "avisar" a partir de 85% do limite; "parar" no limite. */
export function situacaoDaGravacao(bytes: number, limite = LIMITE_IPHONE_BYTES): "ok" | "avisar" | "parar" {
  if (bytes >= limite) return "parar";
  if (bytes >= limite * 0.85) return "avisar";
  return "ok";
}

/* ÂNCORA DA LEITURA. Girar o celular, mudar a letra ou ligar a câmera refaz
   as linhas, e a mesma rolagem em pixels passa a apontar pra outro trecho: a
   pessoa perdia o lugar no meio da fala. A âncora guarda a palavra que estava
   na linha de leitura e em que altura dela a linha cruzava (0 = topo, 1 = pé);
   depois do novo layout a rolagem volta pro mesmo ponto. */
export function fracaoNaPalavra(linha: number, topoPalavra: number, alturaPalavra: number): number {
  if (!(alturaPalavra > 0)) return 0;
  return Math.max(0, Math.min(1, (linha - topoPalavra) / alturaPalavra));
}
export function rolagemDaAncora(topoPalavra: number, alturaPalavra: number, fracao: number, alturaTela: number, leituraPct: number): number {
  return Math.max(0, Math.round(topoPalavra + alturaPalavra * fracao - alturaTela * (leituraPct / 100)));
}

/** Tira marcação que não se lê em voz alta ("*assim*", "_assim_", crase) da
 *  ponta da palavra. "**" é tratado antes (vira destaque). "" = só marcação. */
export function limparMarcacao(palavra: string): string {
  return palavra.replace(/^[*_`]+|[*_`]+$/g, "");
}
/** Marcador de lista no começo da linha ("- ", "* ", "• ", "> ") não é fala. */
export function tirarMarcadorDeLista(linha: string): string {
  return linha.replace(/^\s*(?:[-*•>]\s+)+/, "");
}

/** Tamanho da fatia pra gravar no aparelho. Múltiplo de 3 bytes: cada fatia
 *  vira base64 sem "=" no meio, então as fatias coladas formam o arquivo certo. */
export const FATIA_BYTES = 3 * 1024 * 1024;
export function fatias(total: number, tamanho = FATIA_BYTES): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < total; i += tamanho) out.push([i, Math.min(total, i + tamanho)]);
  return out;
}

/* ── Rascunho do roteiro ─────────────────────────────────────────────────────
   Escrever o roteiro no celular e trocar de app pra copiar um trecho: o
   iPhone derruba a página e o texto ia embora (o editor só salvava no botão).
   O rascunho fica no aparelho enquanto a pessoa digita e some ao salvar. */
export type RascunhoRoteiro = { id: string | null; title: string; script: string; folder: string; em: number };
export const chaveRascunho = (userId: string | null | undefined) => `cria.prompter.rascunho.${userId ?? "anon"}`;
const VALIDADE_RASCUNHO_MS = 14 * 24 * 60 * 60 * 1000;

export function lerRascunho(bruto: string | null, agora = Date.now()): RascunhoRoteiro | null {
  if (!bruto) return null;
  try {
    const r = JSON.parse(bruto) as Partial<RascunhoRoteiro> | null;
    if (!r || typeof r.script !== "string" || typeof r.title !== "string") return null;
    const em = Number(r.em);
    if (!Number.isFinite(em) || agora - em > VALIDADE_RASCUNHO_MS) return null;
    if (!r.script.trim() && !r.title.trim()) return null;
    return { id: typeof r.id === "string" ? r.id : null, title: r.title, script: r.script, folder: typeof r.folder === "string" ? r.folder : "", em };
  } catch { return null; }
}

/** O rascunho vale pra este editor? Roteiro novo com novo; edição com o mesmo id. */
export function rascunhoServe(r: RascunhoRoteiro | null, id: string | undefined): r is RascunhoRoteiro {
  return !!r && (r.id ?? null) === (id ?? null);
}

type CamposEditor = { title: string; script: string; folder: string };
export function editorMudou(atual: CamposEditor, original: CamposEditor): boolean {
  return atual.title !== original.title || atual.script !== original.script || atual.folder !== original.folder;
}
