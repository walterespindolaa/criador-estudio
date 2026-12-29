/* VIBRAÇÃO DO APP (Walter, 29/12/2026: "sobre a vibracao, pode avaliar pra
   incluir"). Até aqui só o Android vibrava (navigator.vibrate); o iPhone não
   expõe essa API pro navegador e ficava mudo. O pacote oficial
   @capacitor/haptics 8.0.3 foi lido antes de instalar (avaliação em
   Recursos/ferramentas/repositorios-avaliados do cofre): no app de loja ele
   chama o motor de toque do aparelho; no site e no PWA segue o
   navigator.vibrate de antes.

   Um lugar só, com nomes de intenção em vez de milissegundos soltos:
   - leve:    toque de interface (aba, abrir menu ao segurar).
   - medio:   pegou ou soltou um card.
   - selecao: passou por um ponto de encaixe (puxar pra atualizar, guia).
   - sucesso: publicou, agendou, aprovou, conquista.
   - aviso:   vai apagar ou confirmar algo sem volta.
   - erro:    não deu certo.

   Nunca lança erro e nunca espera resposta: vibração é enfeite. Desliga
   sozinha pra quem pediu menos movimento no sistema e pra quem desligou no
   interruptor de Configurações (vale pro aparelho). */

import { ehAppNativo } from "@/lib/nativo";

export type Toque = "leve" | "medio" | "selecao" | "sucesso" | "aviso" | "erro";

/* Padrões do navegador (ms vibrando, ms parado, ...). Curtos de propósito:
   motor de Android barato transforma qualquer coisa acima de 40 ms em zumbido. */
export const PADRAO_WEB: Record<Toque, number | number[]> = {
  leve: 8,
  medio: 14,
  selecao: 6,
  sucesso: [12, 50, 22],
  aviso: [18, 60, 18],
  erro: [26, 45, 26, 45, 34],
};

const CHAVE_DESLIGADA = "cria_vibracao_desligada";

type Armazem = Pick<Storage, "getItem" | "setItem" | "removeItem">;
function armazem(): Armazem | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

/** Vibração ligada neste aparelho (o padrão é ligada). */
export function vibracaoLigada(a: Armazem | null = armazem()): boolean {
  try { return a?.getItem(CHAVE_DESLIGADA) !== "1"; } catch { return true; }
}

export function ligarVibracao(ligar: boolean, a: Armazem | null = armazem()): void {
  try {
    if (ligar) a?.removeItem(CHAVE_DESLIGADA);
    else a?.setItem(CHAVE_DESLIGADA, "1");
  } catch { /* sem gravar, fica como estava */ }
}

function pediuMenosMovimento(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch { return false; }
}

/** Decide se vibra agora. Separada pra ser testada sem aparelho. */
export function podeVibrar(a: Armazem | null = armazem(), menosMovimento = pediuMenosMovimento()): boolean {
  return !menosMovimento && vibracaoLigada(a);
}

/* Um toque de aba a cada 60 ms no máximo: rolar o dedo pela barra não vira
   metralhadora. Os outros tipos não passam por aqui. */
let ultimoLeve = 0;

export function vibrar(tipo: Toque = "leve"): void {
  try {
    if (!podeVibrar()) return;
    if (tipo === "leve" || tipo === "selecao") {
      const agora = Date.now();
      if (agora - ultimoLeve < 60) return;
      ultimoLeve = agora;
    }
    if (ehAppNativo()) { void vibrarNoApp(tipo); return; }
    navigator.vibrate?.(PADRAO_WEB[tipo]);
  } catch { /* enfeite: sem vibração, segue */ }
}

async function vibrarNoApp(tipo: Toque): Promise<void> {
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import("@capacitor/haptics");
    if (tipo === "leve") await Haptics.impact({ style: ImpactStyle.Light });
    else if (tipo === "medio") await Haptics.impact({ style: ImpactStyle.Medium });
    else if (tipo === "selecao") {
      // O gerador de seleção precisa de início e fim; aqui é um ponto só.
      await Haptics.selectionStart();
      await Haptics.selectionChanged();
      await Haptics.selectionEnd();
    } else if (tipo === "sucesso") await Haptics.notification({ type: NotificationType.Success });
    else if (tipo === "aviso") await Haptics.notification({ type: NotificationType.Warning });
    else await Haptics.notification({ type: NotificationType.Error });
  } catch {
    // Plugin fora do binário (app antigo na loja): cai no que o aparelho tiver.
    try { navigator.vibrate?.(PADRAO_WEB[tipo]); } catch { /* segue mudo */ }
  }
}
