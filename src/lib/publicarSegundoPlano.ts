/* ═══════════════════════════════════════════════════════════════════════════
   PUBLICAR EM SEGUNDO PLANO (Walter, 31/12/2026: "ta demorando mt pra fazer as
   postagens pelo Cria, a gabriela reclamou").

   O servidor não estava travado: foto leva uns 17 s, carrossel de 20 a 60 s e
   Reels de 40 a 115 s, quase tudo esperando o Instagram processar a mídia. O
   problema era a tela: ela ficava presa num carregando esse tempo todo. Agora
   o toque dispara a publicação e a pessoa segue usando o Cria; quem conta o
   que aconteceu é o banco (publish_status), não a resposta da chamada.

   Aqui fica só a lógica pura (sem rede, sem tela), pra dar pra testar:
     1. a trava do aparelho contra toque duplo;
     2. a leitura do estado do post: segue esperando ou acabou, e como.

   A trava de verdade contra post repetido é a do servidor (ig_travar_publicacao,
   um UPDATE atômico: só um pedido leva o post pra "publicando"). A daqui só
   evita mandar pedido à toa.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── 1. Trava do aparelho ─────────────────────────────────────────────────── */

const emCurso = new Set<string>();

/** Reserva o post pra um disparo. Devolve false se já tem um em curso. */
export function reservarDisparo(postId: string): boolean {
  if (emCurso.has(postId)) return false;
  emCurso.add(postId);
  return true;
}
export function liberarDisparo(postId: string): void { emCurso.delete(postId); }
export function disparoEmCurso(postId: string | null | undefined): boolean { return !!postId && emCurso.has(postId); }
/** Só pros testes. */
export function limparDisparos(): void { emCurso.clear(); }

/* ── 2. Leitura do estado ─────────────────────────────────────────────────── */

/** O que a tela leu do post no banco. */
export type LinhaPublicacao = {
  publish_status: string | null;
  publish_error: string | null;
  publish_started_at: string | null;
  ig_permalink?: string | null;
};

/** O que a função respondeu (quando a resposta chega; pode nunca chegar). */
export type RespostaPublicar = { estado?: string; mensagem?: string; error?: string } | null;

export type ContextoAcompanhar = {
  /** publish_started_at lido ANTES do disparo. Se mudou, alguém pegou a trava
   *  depois do toque (a função chamada ou o robô): a tentativa começou. */
  inicioAntes: string | null;
  /** Já viu o post em "publicando" depois do toque. */
  viuPublicando: boolean;
  /** A chamada respondeu. */
  resposta: RespostaPublicar;
  /** A chamada falhou sem resposta (sem conexão, queda no meio). Há quantos ms. */
  falhouHaMs: number | null;
  /** O post já estava na fila com a hora vencida (conferência com "agora"):
   *  se a chamada se perder, o robô de cada minuto publica. */
  roboAssume: boolean;
  /** Tempo desde o toque. */
  decorridoMs: number;
};

export type Desfecho =
  | { fim: false }
  | { fim: true; tipo: "publicado"; permalink: string | null }
  | { fim: true; tipo: "erro"; mensagem: string }
  /** Voltou pra fila: o Cria tenta de novo sozinho (Instagram ainda processando). */
  | { fim: true; tipo: "aguardando"; mensagem: string }
  /** O pedido não chegou no servidor: nada foi publicado. */
  | { fim: true; tipo: "nao_iniciou"; mensagem: string }
  /** Outro pedido já estava publicando este post, ou ele já tinha saído. */
  | { fim: true; tipo: "ocupado"; mensagem: string }
  /** Passou do tempo de acompanhar: segue no servidor, o sino avisa. */
  | { fim: true; tipo: "demorando"; mensagem: string };

/** Quanto tempo a tela acompanha antes de largar pro sino. */
export const TETO_ACOMPANHAR_MS = 5 * 60_000;
/** Depois que a chamada falha, espera isso antes de dizer que não chegou: o
 *  pedido pode ter chegado e só a resposta ter se perdido. */
export const CARENCIA_FALHA_MS = 8_000;

export function avaliarPublicacao(linha: LinhaPublicacao | null, c: ContextoAcompanhar): Desfecho {
  const st = linha?.publish_status ?? null;
  const comecou = c.viuPublicando || (!!linha && (linha.publish_started_at ?? null) !== (c.inicioAntes ?? null));

  if (st === "publicado") return { fim: true, tipo: "publicado", permalink: linha?.ig_permalink ?? null };

  if (st === "publicando") {
    if (c.decorridoMs > TETO_ACOMPANHAR_MS) {
      return { fim: true, tipo: "demorando", mensagem: "O Instagram ainda está processando. O Cria avisa no sino quando sair." };
    }
    return { fim: false };
  }

  if (comecou) {
    // A tentativa rodou e terminou sem publicar.
    const msg = (linha?.publish_error ?? "").trim();
    if (st === "na_fila") {
      return { fim: true, tipo: "aguardando", mensagem: msg ? `${msg.replace(/\s*Tente de novo.*$/i, "")} O Cria tenta de novo sozinho.` : "O Cria tenta de novo sozinho em alguns minutos." };
    }
    return { fim: true, tipo: "erro", mensagem: msg || c.resposta?.mensagem || "Não deu pra publicar agora." };
  }

  // Daqui pra baixo a tentativa ainda não apareceu no banco.
  const r = c.resposta;
  if (r) {
    if (r.error) return { fim: true, tipo: "erro", mensagem: r.error };
    if (r.estado === "ocupado") return { fim: true, tipo: "ocupado", mensagem: r.mensagem || "Este post já está sendo publicado." };
    if (r.estado === "erro") return { fim: true, tipo: "erro", mensagem: r.mensagem || "Não deu pra publicar agora." };
    // "publicado" ou "aguardando" na resposta: a próxima leitura do banco confirma.
  }
  if (c.falhouHaMs !== null && c.falhouHaMs >= CARENCIA_FALHA_MS) {
    // Sem resposta e sem sinal no banco. Se o post está na fila vencida, o robô assume.
    if (!(c.roboAssume && st === "na_fila")) {
      return { fim: true, tipo: "nao_iniciou", mensagem: "Sem conexão: o pedido não chegou e nada foi publicado. Tente de novo quando a internet voltar." };
    }
  }
  if (c.decorridoMs > TETO_ACOMPANHAR_MS) {
    return { fim: true, tipo: "demorando", mensagem: "Ainda não saiu. O Cria continua tentando e avisa no sino." };
  }
  return { fim: false };
}

/* ── 3. Textos ────────────────────────────────────────────────────────────── */

/** Uma linha honesta sobre a espera, sem culpar ninguém. */
export function textoEspera(formato: string | null | undefined): string {
  const f = (formato ?? "").trim().toLowerCase();
  if (f === "foto" || f === "imagem") return "Foto sai em uns 20 segundos.";
  if (f === "carrossel") return "Carrossel leva até 1 ou 2 minutos: o Instagram processa cada mídia.";
  if (f === "story" || f === "stories") return "Story com vídeo leva até 1 minuto: o Instagram processa o vídeo.";
  return "Reels leva até 1 ou 2 minutos: o Instagram processa o vídeo.";
}

/** Erro passageiro, em que repetir na hora faz sentido. Fica de fora de
 *  propósito o "não deu pra confirmar se o post saiu" (29/12/2026): ali a
 *  pessoa precisa olhar o perfil antes, senão pode sair repetido. */
export function podeTentarDeNovo(mensagem: string | null | undefined): boolean {
  const m = mensagem ?? "";
  if (/confirmar se o post saiu|publicar repetido|Confira o perfil/i.test(m)) return false;
  return /demorou demais|ainda está processando|Sem conexão/i.test(m);
}
