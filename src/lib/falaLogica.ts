/* ═══════════════════════════════════════════════════════════════════════════
   REGRAS DO MICROFONE, SEM TELA E SEM REDE (Walter, 29/12/2026)

   Walter pediu pra validar o microfone do brandbook, do onboarding e das
   ideias "100% e adaptado para iPhone e Android". Tudo que dá pra conferir
   sem falar num aparelho mora aqui, em função pura, e tem teste em
   falaLogica.test.ts: o formato do áudio por aparelho, as fases da gravação,
   o tempo mínimo e máximo e o texto de cada erro. O gravador de verdade
   (src/lib/falaNaNuvem.ts) só obedece a estas regras.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ─── FORMATO DO ÁUDIO ───────────────────────────────────────────────────── */

/* Ordem de preferência. Android (Chrome e WebView) grava webm/opus. iPhone
   (Safari e o WebView do app) grava mp4/AAC; os mais novos também aceitam
   webm. O que importa é mandar pro servidor o MESMO tipo que foi gravado. */
export const TIPOS_DE_AUDIO = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"] as const;

export function escolherTipoDeAudio(suporta: (tipo: string) => boolean): string {
  for (const t of TIPOS_DE_AUDIO) {
    try { if (suporta(t)) return t; } catch { /* navegador antigo joga erro: tenta o próximo */ }
  }
  return "";
}

export function ehAparelhoApple(ua: string, toques = 0): boolean {
  // iPad novo se apresenta como Mac; o que entrega é ter tela de toque.
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && toques > 1);
}

/** Tipo que vai no Content-Type do envio: o que o gravador disse que gravou,
 *  sem o ";codecs=". Se ele não disse nada (iPhone antigo), vale o padrão do
 *  aparelho: mp4 na Apple, webm no resto. Nunca rotular mp4 como webm. */
export function tipoParaEnvio(tipoGravado: string | undefined | null, ua: string, toques = 0): string {
  const limpo = String(tipoGravado ?? "").split(";")[0].trim().toLowerCase();
  if (limpo.startsWith("audio/") || limpo.startsWith("video/")) return limpo;
  return ehAparelhoApple(ua, toques) ? "audio/mp4" : "audio/webm";
}

export function extensaoDoAudio(tipo: string): string {
  const t = tipo.split(";")[0].trim().toLowerCase();
  if (t.endsWith("/mp4") || t.endsWith("/aac") || t.endsWith("/x-m4a")) return "m4a";
  if (t.endsWith("/ogg")) return "ogg";
  if (t.endsWith("/wav") || t.endsWith("/x-wav")) return "wav";
  if (t.endsWith("/mpeg")) return "mp3";
  return "webm";
}

/* ─── TEMPO ──────────────────────────────────────────────────────────────── */

/** Toque sem querer: menos que isso nem sobe pro servidor. */
export const MIN_MS_FALA = 700;
/** 3 minutos por gravação. A 32 kbps dá uns 720 KB, longe do teto de 8 MB. */
export const MAX_SEGUNDOS_FALA = 180;
/** Faltando isto, o relógio avisa que está acabando. */
export const AVISO_FIM_SEGUNDOS = 15;

export const curtaDemais = (ms: number) => ms < MIN_MS_FALA;
export const chegouNoLimite = (segundos: number, max = MAX_SEGUNDOS_FALA) => segundos >= max;
export const acabando = (segundos: number, max = MAX_SEGUNDOS_FALA) => max - segundos <= AVISO_FIM_SEGUNDOS && segundos < max;
export const relogio = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/* ─── FASES DA GRAVAÇÃO ──────────────────────────────────────────────────── */

export type FaseFala = "parado" | "pedindo" | "gravando" | "enviando" | "erro";
export type EventoFala =
  | "pedir"     // tocou no microfone
  | "abriu"     // o aparelho liberou o microfone
  | "parar"     // tocou em parar, bateu o limite ou o app foi pro fundo
  | "curto"     // parou cedo demais: descarta
  | "cancelar"  // descartou
  | "pronto"    // o texto voltou (com ou sem fala)
  | "falhou"    // permissão negada, microfone ocupado, rede, servidor
  | "tentar";   // tentar de novo com o áudio guardado

const TRANSICOES: Record<FaseFala, Partial<Record<EventoFala, FaseFala>>> = {
  parado: { pedir: "pedindo" },
  pedindo: { abriu: "gravando", falhou: "erro", cancelar: "parado" },
  gravando: { parar: "enviando", curto: "parado", cancelar: "parado", falhou: "erro" },
  // Enquanto envia não começa outra: "pedir" aqui é ignorado de propósito.
  enviando: { pronto: "parado", falhou: "erro" },
  erro: { pedir: "pedindo", tentar: "enviando", cancelar: "parado" },
};

/** Evento que não cabe na fase atual é ignorado (toque duplo, por exemplo). */
export function proximaFase(fase: FaseFala, evento: EventoFala): FaseFala {
  return TRANSICOES[fase][evento] ?? fase;
}

/* ─── TEXTO DOS ERROS ────────────────────────────────────────────────────── */

export type OndeRoda = "iphone-app" | "android-app" | "iphone" | "android" | "computador";

export function ondeRoda(ua: string, appNativo: boolean, toques = 0): OndeRoda {
  if (ehAparelhoApple(ua, toques)) return appNativo ? "iphone-app" : "iphone";
  if (/Android/i.test(ua)) return appNativo ? "android-app" : "android";
  return "computador";
}

const COMO_LIBERAR: Record<OndeRoda, string> = {
  "iphone-app": "Abre os Ajustes do iPhone, entra em Cria e liga o Microfone.",
  "android-app": "Abre as Configurações do celular, Apps, Cria, Permissões, e libera o Microfone.",
  iphone: "Toca no botão ao lado do endereço do site, depois em Ajustes do Site, e permite o Microfone.",
  android: "Toca no cadeado ao lado do endereço do site, depois em Permissões, e libera o Microfone.",
  computador: "Clica no cadeado ao lado do endereço do site e libera o Microfone.",
};

/** Erro do getUserMedia em português, com o caminho certo pra cada aparelho. */
export function mensagemErroMicrofone(nome: string | undefined, onde: OndeRoda): string {
  switch (nome) {
    case "NotAllowedError":
    case "SecurityError":
    case "PermissionDeniedError":
      return `O microfone está bloqueado. ${COMO_LIBERAR[onde]} Se preferir, digita aqui mesmo.`;
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return "Não achei microfone neste aparelho. Pode digitar aqui mesmo.";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "O microfone está ocupado por outro app (ligação, chamada de vídeo, gravador). Fecha o outro e toca de novo.";
    case "TypeError":
    case "NotSupportedError":
      return "Este navegador não libera o microfone aqui. Abre o Cria pelo app, pelo Safari ou pelo Chrome atualizado, ou digita aqui mesmo.";
    default:
      return "Não consegui abrir o microfone. Toca de novo ou digita aqui mesmo.";
  }
}

export type FalhaTranscricao = { mensagem: string; podeTentar: boolean };

/** Resposta ruim da transcrição virando frase. `status` 0 = nem chegou no
 *  servidor (sem internet, queda, prazo estourado). `podeTentar` diz se vale
 *  guardar o áudio pra pessoa tentar de novo sem falar tudo outra vez. */
export function falhaDaTranscricao(status: number, doServidor: string | null | undefined, online: boolean): FalhaTranscricao {
  if (!online) return { mensagem: "Sem internet agora. O que você falou ficou guardado: toca em tentar de novo quando a conexão voltar.", podeTentar: true };
  if (status === 0) return { mensagem: "A conexão caiu no meio do envio. O que você falou ficou guardado: toca em tentar de novo.", podeTentar: true };
  if (status === 401 || status === 403) return { mensagem: "Sua sessão expirou. Entra de novo no Cria e toca em tentar de novo.", podeTentar: true };
  if (status === 413) return { mensagem: doServidor || "Gravação longa demais. Fala em partes menores.", podeTentar: false };
  if (status === 400) return { mensagem: "Não consegui ler esse áudio. Grava de novo ou digita aqui mesmo.", podeTentar: false };
  if (status === 429) return { mensagem: doServidor || "Muitas gravações nesta hora. Tenta de novo daqui a pouco ou digita.", podeTentar: true };
  return { mensagem: doServidor || "Não consegui transcrever agora. O que você falou ficou guardado: toca em tentar de novo.", podeTentar: true };
}
