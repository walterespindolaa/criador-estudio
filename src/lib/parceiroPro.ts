/* ═══════════════════════════════════════════════════════════════════════════
   PARCEIRO PRO: AS REGRAS (Walter, 31/12/2026)

   Plano pago do prestador (designer, editor de vídeo, filmmaker). Aqui moram
   as regras em função pura, pra tela e pro teste usarem a mesma conta.

   QUEM MANDA É O BANCO. Tudo o que está aqui tem um par em
   supabase/migrations/20270101000100 e 000101 (eh_parceiro_pro,
   parceiro_destaque_usados, crm_cliente_travado). A tela usa estas funções só
   pra desenhar; quem libera ou barra é o servidor. Mudou lá, muda aqui.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Walter, 31/12/2026: "ele pode fazer por 15 dias por mes deixar um anuncio
 *  ativo no criakut, podendo comprar + 15 dias dai no avulso". */
export const DIAS_DESTAQUE_POR_MES = 15;
export const DIAS_DESTAQUE_AVULSO = 15;

/** Walter, 31/12/2026: "o Pro da o mesmo que o essencial". O Essencial do
 *  criador tem 10 gerações por mês (bump_ai_quota). Só pra texto: a cota que
 *  vale vem do banco. */
export const COTA_IA_DO_PRO = 10;

/** Clientes próprios no grátis. O teto real vem de cria_limite_info. */
export const CLIENTES_NO_GRATIS = 3;

/** R$ 14,90 por mês no cartão; 3 meses no Pix por R$ 39,90 (mesmos valores
 *  do mockup aprovado). Em centavos, pra passar por brlReais. */
export const PRECO_PRO_CENTAVOS = 1490;
export const PRECO_PRO_PIX_CENTAVOS = 3990;

const DIA_MS = 86_400_000;

/* ── Quem é Pro ─────────────────────────────────────────────────────────── */

export type EstadoDaAssinatura = {
  /** Status da assinatura no Stripe. 'none' é de quem só pagou no Pix. */
  status: string | null;
  /** Até quando o Pix pago vale. */
  pix_ate: string | null;
};

/** Mesma regra de eh_parceiro_pro no banco. `past_due` conta: enquanto o
 *  Stripe ainda tenta cobrar, a pessoa não perde o plano. */
export function ehProPeloEstado(e: EstadoDaAssinatura | null | undefined, agora: Date = new Date()): boolean {
  if (!e) return false;
  if (e.status === "active" || e.status === "trialing" || e.status === "past_due") return true;
  return !!e.pix_ate && new Date(e.pix_ate).getTime() > agora.getTime();
}

/* ── Saldo de dias de Destaque ──────────────────────────────────────────── */

export type TrechoDeDestaque = {
  origem: "pro" | "avulso";
  /** Começo do ciclo de cobrança em que o trecho foi ligado (só origem pro). */
  ciclo_inicio: string | null;
  inicio: string;
  fim: string;
  estornado_em?: string | null;
};

/** Dias do ciclo já gastos. Dia começado conta inteiro: ligar e desligar na
 *  mesma hora gasta 1 dia, senão dava pra ficar ligando sem nunca gastar.
 *  Trecho ainda ligado conta só até agora. Compra avulsa não gasta o saldo. */
export function diasUsadosNoCiclo(trechos: TrechoDeDestaque[], cicloInicio: string, agora: Date = new Date()): number {
  const ciclo = new Date(cicloInicio).getTime();
  return trechos.reduce((soma, t) => {
    if (t.origem !== "pro" || t.estornado_em || !t.ciclo_inicio) return soma;
    if (new Date(t.ciclo_inicio).getTime() !== ciclo) return soma;
    const inicio = new Date(t.inicio).getTime();
    if (inicio > agora.getTime()) return soma;
    const fim = Math.min(new Date(t.fim).getTime(), agora.getTime());
    return soma + Math.max(1, Math.ceil((fim - inicio) / DIA_MS));
  }, 0);
}

/** Quanto resta no ciclo. Não acumula: o que sobrou no ciclo anterior não
 *  entra na conta do atual, porque só somam os trechos do ciclo pedido. */
export function diasRestantesNoCiclo(trechos: TrechoDeDestaque[], cicloInicio: string, agora: Date = new Date()): number {
  return Math.max(0, DIAS_DESTAQUE_POR_MES - diasUsadosNoCiclo(trechos, cicloInicio, agora));
}

/** Tem anúncio ligado agora? O trecho do Pro só vale enquanto a pessoa é Pro;
 *  o avulso foi pago à parte e vale até o fim. */
export function destaqueLigado(trechos: TrechoDeDestaque[], ehPro: boolean, agora: Date = new Date()): boolean {
  const t = agora.getTime();
  return trechos.some((x) => !x.estornado_em
    && new Date(x.inicio).getTime() <= t && new Date(x.fim).getTime() > t
    && (x.origem === "avulso" || ehPro));
}

/** Começo do ciclo atual. No cartão é o período que o Stripe cobrou. No Pix
 *  (3 meses de uma vez) cada fatia de 30 dias a partir do pagamento é um ciclo. */
export function cicloAtual(
  a: { via: "cartao" | "pix" | null; periodo_inicio?: string | null; pix_inicio?: string | null },
  agora: Date = new Date(),
): string | null {
  if (a.via === "cartao") return a.periodo_inicio ?? null;
  if (a.via === "pix" && a.pix_inicio) {
    const inicio = new Date(a.pix_inicio).getTime();
    const fatias = Math.floor((agora.getTime() - inicio) / (30 * DIA_MS));
    return new Date(inicio + Math.max(0, fatias) * 30 * DIA_MS).toISOString();
  }
  return null;
}

/* ── Cadeado dos clientes excedentes ────────────────────────────────────── */

/** Teto acima disto é o "sem limite" do Pro (cria_limite_clientes devolve
 *  1.000.000 pra quem é Pro). */
export function semLimiteDeClientes(teto: number | null | undefined): boolean {
  return (teto ?? 0) >= 100_000;
}

/** Walter, 31/12/2026: saindo do Pro com mais clientes do que o teto, os
 *  excedentes "ficam com um cadeado". Ficam livres os MAIS ANTIGOS, até o teto
 *  (3, mais os pacotes comprados). Só vale pra quem já foi Pro e não é mais:
 *  quem nunca assinou não ganha cadeado. Mesma regra de crm_cliente_travado. */
export function clientesComCadeado(
  clientes: { id: string; created_at: string }[],
  o: { teto: number; ehPro: boolean; jaFoiPro: boolean },
): Set<string> {
  if (o.ehPro || !o.jaFoiPro || semLimiteDeClientes(o.teto)) return new Set();
  const porIdade = [...clientes].sort((a, b) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id.localeCompare(b.id));
  return new Set(porIdade.slice(Math.max(0, o.teto)).map((c) => c.id));
}

/* ── O que a tela lê do banco (RPC parceiro_pro_meu) ────────────────────── */

export type MotivoSemDestaque = "criakut_pausado" | "sem_pagina" | "criadora" | "pagina_escondida";

export type MeuParceiroPro = {
  eh_pro: boolean;
  ja_foi_pro: boolean;
  eh_prestador: boolean;
  /** Venda ligada pelo Walter (criakut_config 'parceiro_pro_ativo'). */
  a_venda: boolean;
  via: "cartao" | "pix" | null;
  status: string | null;
  atrasado: boolean;
  cancela_no_fim: boolean;
  /** Cartão: próxima cobrança (ou o último dia, se cancelou). Pix: até quando vale. */
  vale_ate: string | null;
  preco_centavos: number | null;
  desde: string | null;
  destaque: {
    dias_do_ciclo: number;
    usados: number;
    restantes: number;
    ciclo_inicio: string | null;
    ligado: boolean;
    ligado_ate: string | null;
    via: "pro" | "avulso" | "assinatura_antiga" | null;
    impedimento: MotivoSemDestaque | null;
    avulso_a_venda: boolean;
  };
  ia: { cota: number; usadas: number };
  clientes_travados: number;
};

export const TEXTO_SEM_DESTAQUE: Record<MotivoSemDestaque, string> = {
  criakut_pausado: "O Criakut está em pausa. Assim que voltar, você liga o anúncio.",
  sem_pagina: "Monte a sua página no Criakut pra ligar o anúncio.",
  criadora: "O anúncio é pra página de prestador. Troque a função da sua página no Criakut.",
  pagina_escondida: "Deixe a sua página visível na busca do Criakut pra ligar o anúncio.",
};

/** Erro do banco ou do checkout em frase de gente. */
export function mensagemDoPro(codigo: string | null | undefined): string {
  const c = codigo ?? "";
  if (/parceiro_pro_necessario|precisa_ser_pro/.test(c)) return "Isso faz parte do Parceiro Pro.";
  if (/cliente_travado_pro/.test(c)) return "Este cliente está com cadeado. Volte ao Parceiro Pro pra abrir.";
  if (/sem_saldo/.test(c)) return "Os dias de anúncio deste mês acabaram.";
  if (/ja_ligado/.test(c)) return "Seu anúncio já está ligado.";
  if (/ja_ativo_pix/.test(c)) return "Você já é Pro pelo Pix. Dá pra passar pro cartão quando ele acabar.";
  if (/ja_ativo/.test(c)) return "Você já é Parceiro Pro.";
  if (/desligado/.test(c)) return "Ainda não está à venda. Falta pouco.";
  if (/nao_e_prestador/.test(c)) return "O Parceiro Pro é o plano de quem presta serviço (design, edição, filmagem).";
  if (/sem_assinatura/.test(c)) return "Não achei uma assinatura no cartão pra mexer.";
  for (const m of Object.keys(TEXTO_SEM_DESTAQUE) as MotivoSemDestaque[]) if (c.includes(m)) return TEXTO_SEM_DESTAQUE[m];
  return "Não deu certo agora. Tente de novo em instantes.";
}
