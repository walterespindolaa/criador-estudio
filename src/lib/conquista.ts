import { segundaDaSemana } from "@/lib/sequencia";

/* ═══════════════════════════════════════════════════════════════════════════
   MOMENTOS DE CONQUISTA (Walter, 29/12/2026: comemorar quando a pessoa conquista
   algo, no estilo dos melhores apps do iPhone, sem travar o fluxo).

   Aqui mora só a regra, sem tela: quais momentos existem, a frase de cada um e
   a memória de "já mostrei" no aparelho, pra cada momento sair UMA vez por
   período (semana, dia ou uma vez só). A tela fica em components/conquista.

   Duas decisões antigas continuam valendo, e por isso duas chaves são as de
   antes:
   · Gabriela, 09/10/2026: festa de publicação só no primeiro publicado da
     semana (quem publica em lote não quer festa a cada post). O momento
     "post_publicado" usa a mesma chave de lib/confetti, então o selo do editor
     e este cartão nunca saem os dois na mesma semana.
   · A meta da semana já comemorava uma vez por semana e por conta
     (cria_meta_batida). "meta_semana" e "sequencia_cresceu" dividem essa chave:
     bater a meta e a sequência crescer são o mesmo instante, sai um cartão só.

   Se o navegador não deixa gravar, não comemora: melhor faltar festa do que
   repetir toda vez que a tela abre.
   ═══════════════════════════════════════════════════════════════════════════ */

export type Momento =
  | "meta_semana"
  | "sequencia_cresceu"
  | "post_publicado"
  | "primeiro_post"
  | "tarefas_do_dia"
  | "brandbook_completo";

export type Periodo = "semana" | "dia" | "sempre";
export type TomConquista = "azul" | "laranja" | "rosa" | "verde" | "amarelo" | "lilas";
export type DadosConquista = { n?: number };

type Receita = {
  titulo: (d: DadosConquista) => string;
  linha: (d: DadosConquista) => string;
  periodo: Periodo;
  /** Quando duas chegam juntas, fica a de número maior. */
  peso: number;
  tom: TomConquista;
  /** Chave no aparelho. Sem ela, vale o padrão cria_conquista:pessoa:momento[:conta]. */
  chave?: (pessoa: string, conta: string) => string;
};

const chaveDaMeta = (pessoa: string, conta: string) => `cria_meta_batida:${conta || pessoa}`;

export const MOMENTOS: Record<Momento, Receita> = {
  meta_semana: {
    titulo: () => "Meta da semana batida",
    linha: () => "O que sair daqui pra frente é bônus.",
    periodo: "semana", peso: 3, tom: "verde", chave: chaveDaMeta,
  },
  sequencia_cresceu: {
    titulo: (d) => `${Math.max(2, d.n ?? 2)} semanas seguidas`,
    linha: () => "Constância é isso. Sua sequência cresceu.",
    periodo: "semana", peso: 4, tom: "laranja", chave: chaveDaMeta,
  },
  post_publicado: {
    titulo: () => "Publicado",
    linha: () => "Primeiro post da semana no ar. Boa.",
    periodo: "semana", peso: 1, tom: "azul",
    chave: (pessoa) => `cria_festa_publicado:${pessoa}`,
  },
  primeiro_post: {
    titulo: () => "Seu primeiro post saiu",
    linha: () => "O mais difícil era começar. Agora é manter.",
    periodo: "sempre", peso: 5, tom: "rosa",
  },
  tarefas_do_dia: {
    titulo: () => "Tudo feito por hoje",
    linha: () => "Lista zerada. Pode fechar o dia em paz.",
    periodo: "dia", peso: 2, tom: "amarelo",
  },
  brandbook_completo: {
    titulo: () => "Marca pronta",
    linha: () => "A Cria IA já escreve com a sua voz.",
    periodo: "sempre", peso: 5, tom: "lilas",
  },
};

export const TODOS_OS_MOMENTOS = Object.keys(MOMENTOS) as Momento[];

export function textoDaConquista(momento: Momento, dados: DadosConquista = {}): { titulo: string; linha: string } {
  const r = MOMENTOS[momento];
  return { titulo: r.titulo(dados), linha: r.linha(dados) };
}

/** O valor que identifica o período de hoje (AAAA-MM-DD no fuso BR). */
export function periodoDe(momento: Momento, hoje: string): string {
  const p = MOMENTOS[momento].periodo;
  if (p === "semana") return segundaDaSemana(hoje);
  if (p === "dia") return hoje;
  return "sempre";
}

export function chaveDe(momento: Momento, pessoa: string, conta = ""): string {
  const r = MOMENTOS[momento];
  if (r.chave) return r.chave(pessoa, conta);
  return `cria_conquista:${pessoa}:${momento}${conta ? `:${conta}` : ""}`;
}

/** Só o que a regra usa do localStorage, pra o teste passar um de mentira. */
export type Armazem = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function armazemDoAparelho(): Armazem | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

const CHAVE_DESLIGADO = "cria_conquista_desligada";

/** Comemorações ligadas neste aparelho (o padrão é ligado). */
export function comemoracoesLigadas(armazem: Armazem | null = armazemDoAparelho()): boolean {
  try { return armazem?.getItem(CHAVE_DESLIGADO) !== "1"; } catch { return true; }
}

export function ligarComemoracoes(ligar: boolean, armazem: Armazem | null = armazemDoAparelho()): void {
  try {
    if (ligar) armazem?.removeItem(CHAVE_DESLIGADO);
    else armazem?.setItem(CHAVE_DESLIGADO, "1");
  } catch { /* sem gravar, fica como estava */ }
}

export type PedidoConquista = { momento: Momento; pessoa: string | null | undefined; hoje: string; conta?: string | null };

/**
 * Diz se este momento deve sair agora e, se sim, já marca como mostrado.
 * Com as comemorações desligadas não marca nada: quem religar não perde a
 * próxima.
 */
export function registrarConquista(p: PedidoConquista, armazem: Armazem | null = armazemDoAparelho()): boolean {
  if (!p.pessoa || !armazem) return false;
  if (!comemoracoesLigadas(armazem)) return false;
  const chave = chaveDe(p.momento, p.pessoa, p.conta ?? "");
  const periodo = periodoDe(p.momento, p.hoje);
  try {
    if (armazem.getItem(chave) === periodo) return false;
    armazem.setItem(chave, periodo);
    return true;
  } catch {
    return false;
  }
}

/* TOQUE. O pacote de vibração do Capacitor (@capacitor/haptics) não está no
   projeto e a regra foi não instalar nada, então vale o navigator.vibrate:
   Android responde (navegador e app), iPhone não expõe a API e fica em
   silêncio. Dois toques curtos, o segundo um pouco mais forte. */
export function tocarConquista(): void {
  try { navigator.vibrate?.([12, 50, 22]); } catch { /* enfeite: sem vibração, segue */ }
}
