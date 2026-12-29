/* REGRAS DOS AVISOS (Walter, 29/12/2026: "preciso que lapidemos 100% a parte de
   notificacoes, principalmente que será o nosso principal meio de puxar as
   pessoas de volta pro cria de forma gratuita").

   Aqui mora só a regra, sem banco e sem rede: quando cada aviso de retorno
   dispara, o texto de cada um por papel, a chave que impede o mesmo aviso de
   sair duas vezes e a janela de silêncio. O robô diário (daily-notifications)
   e o app (src/lib/avisosNativos, sino, Configurações) leem daqui, e os testes
   ficam em src/lib/avisosRegras.test.ts.

   Arquivo sem import nenhum de propósito: roda igual no Deno e no navegador. */

export type Papel = "criador" | "social" | "parceiro";
export type TextoDoAviso = { title: string; description: string; link: string };

export function papelDaConta(accountType: string | null | undefined): Papel {
  if (accountType === "manager") return "social";
  if (accountType === "parceiro") return "parceiro";
  return "criador";
}

const DIA = 86_400_000;
const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

/* ── CHAVE DO AVISO ───────────────────────────────────────────────────────────
   Um aviso do robô tem uma chave única por pessoa (coluna notifications.chave,
   índice único). Rodar o robô duas vezes no mesmo dia tenta gravar a mesma
   chave e o banco recusa a segunda: é o que garante "não manda em dobro" sem
   depender de janela de horas. Partes vazias são puladas. */
export function chaveDoAviso(tipo: string, ...partes: (string | number | null | undefined)[]): string {
  return [tipo, ...partes.filter((p) => p !== null && p !== undefined && String(p) !== "").map(String)].join(":").slice(0, 180);
}

/* Data de calendário (AAAA-MM-DD) num fuso. Padrão Brasília. */
export function diaNoFuso(quando: Date | number, fuso = "America/Sao_Paulo"): string {
  const d = typeof quando === "number" ? new Date(quando) : quando;
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  }
}

/* ── SILÊNCIO DA NOITE ────────────────────────────────────────────────────────
   Das 22h às 7h nenhum aviso de rotina vira push (a mesma janela está na função
   quer_push do banco; mudar aqui exige mudar lá). Fuso: o da pessoa quando o
   aparelho informou (notification_prefs.fuso), senão Brasília. */
export const SILENCIO_INICIO = 22;
export const SILENCIO_FIM = 7;

export function horaNoFuso(quando: Date | number, fuso = "America/Sao_Paulo"): number {
  const d = typeof quando === "number" ? new Date(quando) : quando;
  const ler = (tz: string) => Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(d));
  try { return ler(fuso); } catch { return ler("America/Sao_Paulo"); }
}

export function horaEmSilencio(hora: number): boolean {
  return hora >= SILENCIO_INICIO || hora < SILENCIO_FIM;
}

/* Avisos que só valem na hora e por isso atravessam o silêncio. Espelha o
   _na_hora do quer_push. */
export const TIPOS_NA_HORA = ["lead", "comentario_cliente", "cria_post", "post_saiu", "publicacao_instagram", "publicacao_falhou"] as const;

export function viraPushAgora(tipo: string, quando: Date | number, fuso?: string): boolean {
  if ((TIPOS_NA_HORA as readonly string[]).includes(tipo)) return true;
  return !horaEmSilencio(horaNoFuso(quando, fuso));
}

/* ── VOLTA (quem parou de abrir) ──────────────────────────────────────────────
   Uma sequência só: 3, 7 e 14 dias sem abrir, um texto diferente em cada, e
   para. Antes era um aviso único aos 5 dias ("Sentimos sua falta!"), igual pra
   todo mundo e sem dizer o que fazer. O robô roda uma vez por dia; a janela de
   cada etapa tem dois dias pra uma rodada perdida não pular a etapa, e a chave
   (etapa + dia em que a pessoa sumiu) garante uma vez por sumiço. */
export const ETAPAS_DA_VOLTA = [3, 7, 14] as const;
export type EtapaDaVolta = (typeof ETAPAS_DA_VOLTA)[number];

export function diasSemAbrir(ultimaVisita: string | null | undefined, agora: number): number | null {
  if (!ultimaVisita) return null;
  const t = Date.parse(ultimaVisita);
  if (Number.isNaN(t)) return null;
  return Math.floor((agora - t) / DIA);
}

export function etapaDaVolta(dias: number | null): EtapaDaVolta | null {
  if (dias === null) return null;
  for (const e of ETAPAS_DA_VOLTA) if (dias === e || dias === e + 1) return e;
  return null;
}

export type DadosDaVolta = { prontos?: number; aprovacoes?: number; demandas?: number };

export function textoDaVolta(etapa: EtapaDaVolta, papel: Papel, d: DadosDaVolta = {}): TextoDoAviso {
  if (papel === "social") {
    const aprov = d.aprovacoes ?? 0;
    if (etapa === 3) return {
      title: aprov > 0 ? `${aprov} ${plural(aprov, "post espera", "posts esperam")} o cliente aprovar` : "A semana dos seus clientes está aberta",
      description: aprov > 0 ? "Cobre a aprovação pelo link e libere o que já está pronto." : "Veja o que sai nos próximos dias e o que ainda falta produzir.",
      link: aprov > 0 ? "/socialmidia/aprovacoes" : "/socialmidia/criapost",
    };
    if (etapa === 7) return {
      title: "Uma semana sem abrir o Cria",
      description: "O cronograma dos clientes está como você deixou. Cinco minutos colocam a semana em dia.",
      link: "/socialmidia/criapost",
    };
    return {
      title: "Último lembrete por aqui",
      description: "Clientes, posts e cobranças seguem guardados. Quando quiser retomar, é só abrir.",
      link: "/socialmidia",
    };
  }
  if (papel === "parceiro") {
    const dem = d.demandas ?? 0;
    if (etapa === 3) return {
      title: dem > 0 ? `${dem} ${plural(dem, "demanda aberta", "demandas abertas")} na sua fila` : "Sua fila de demandas está aqui",
      description: dem > 0 ? "Briefing, prazo e material estão no card. Abra e confirme o prazo." : "Quando uma agência delegar uma peça, ela aparece na fila com prazo e briefing.",
      link: "/socialmidia/demandas",
    };
    if (etapa === 7) return {
      title: "Uma semana sem abrir a fila",
      description: "Confira prazos e cachês em aberto pra nada passar da data.",
      link: "/socialmidia/demandas",
    };
    return {
      title: "Último lembrete por aqui",
      description: "Suas entregas e seu extrato seguem guardados. Quando quiser, é só abrir.",
      link: "/socialmidia/demandas",
    };
  }
  const prontos = d.prontos ?? 0;
  if (etapa === 3) return {
    title: prontos > 0 ? `${prontos} ${plural(prontos, "post pronto", "posts prontos")} esperando você` : "Seu próximo post começa com uma ideia",
    description: prontos > 0 ? "Falta só publicar. Abra e escolha o dia." : "Escolha uma ideia do banco e deixe o post de amanhã marcado.",
    link: "/app/criando",
  };
  if (etapa === 7) return {
    title: "Uma semana sem postar pelo Cria",
    description: "Um post simples hoje retoma o ritmo. A Cria IA monta o roteiro com você.",
    link: "/app/criando",
  };
  return {
    title: "Último lembrete por aqui",
    description: "Suas ideias e seus posts seguem guardados. Quando quiser voltar, é só abrir.",
    link: "/app",
  };
}

/* ── TESTE ACABANDO ───────────────────────────────────────────────────────────
   Teste de 7 dias: aviso no dia 5 (faltam até 2 dias) e no dia 7 (último dia).
   Quem já assinou não recebe. */
export type EtapaDoTeste = "d5" | "d7";

export function etapaDoTeste(fimDoTeste: string | null | undefined, agora: number): EtapaDoTeste | null {
  if (!fimDoTeste) return null;
  const t = Date.parse(fimDoTeste);
  if (Number.isNaN(t)) return null;
  const falta = t - agora;
  if (falta <= 0) return null;
  if (falta <= DIA) return "d7";
  if (falta <= 2 * DIA) return "d5";
  return null;
}

export function textoDoTeste(etapa: EtapaDoTeste, papel: Papel): TextoDoAviso {
  const link = papel === "social" ? "/app/modulos" : "/app/assinar";
  if (etapa === "d5") return {
    title: "Seu teste acaba em 2 dias",
    description: papel === "social"
      ? "Veja o que continua liberado depois do teste e escolha o que faz sentido pra sua operação."
      : "Escolha um plano pra seguir com seus posts, suas ideias e a Cria IA.",
    link,
  };
  return {
    title: "Hoje é o último dia do seu teste",
    description: "Tudo que você criou continua guardado. Escolha como seguir pra não perder o acesso.",
    link,
  };
}

/* ── PAGAMENTO NÃO PASSOU ─────────────────────────────────────────────────────
   Assinatura com cartão recusado (past_due). Avisa no dia e de novo a cada 3
   dias enquanto durar: o "bloco" entra na chave. */
export function blocoDoPagamento(agora: number): number {
  return Math.floor(agora / (3 * DIA));
}

export function textoDoPagamento(papel: Papel): TextoDoAviso {
  return {
    title: "O pagamento da sua assinatura não passou",
    description: "Atualize o cartão pra não perder o acesso. Leva um minuto.",
    link: papel === "social" ? "/socialmidia/configuracoes" : "/app/configuracoes",
  };
}

/* ── RESUMO DA SEMANA ─────────────────────────────────────────────────────────
   Segunda de manhã: o que saiu na semana passada e o que já está marcado pra
   esta. Semana vazia dos dois lados não gera aviso (quem sumiu recebe a
   sequência da volta, não um resumo em branco). */
export type SemanaResumida = { publicados: number; marcados: number; aprovacoes?: number };

export function textoDoResumoDaSemana(papel: Papel, s: SemanaResumida): TextoDoAviso | null {
  const aprov = s.aprovacoes ?? 0;
  if (s.publicados <= 0 && s.marcados <= 0 && aprov <= 0) return null;
  const partes: string[] = [];
  partes.push(s.publicados > 0
    ? `${s.publicados} ${plural(s.publicados, "post saiu", "posts saíram")} na semana passada`
    : "Nenhum post saiu na semana passada");
  partes.push(s.marcados > 0
    ? `${s.marcados} ${plural(s.marcados, "marcado", "marcados")} pra esta`
    : "nenhum marcado pra esta");
  if (papel === "social" && aprov > 0) partes.push(`${aprov} esperando aprovação`);
  const fim = s.marcados > 0 ? "" : " Marque o primeiro agora.";
  return {
    title: papel === "social" ? "A semana dos seus clientes" : "Sua semana no Cria",
    description: `${partes.join(", ")}.${fim}`,
    link: papel === "social" ? "/socialmidia/criapost" : "/app/criando",
  };
}
