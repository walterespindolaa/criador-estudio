/* ═══════════════════════════════════════════════════════════════════════════
   MODELOS DE CONTRATO DO PRESTADOR (Walter, 29/12/2026)

   Designer, editor de vídeo e filmmaker. Curto e em português de gente: o
   combinado que hoje fica solto no WhatsApp (o que entrega, até quando, quanto,
   quantos ajustes, o que acontece se passar disso).

   ATENÇÃO: são MODELOS DE APOIO. Não substituem advogado e precisam de uma
   revisão jurídica antes do lançamento (está no relatório da entrega). O aviso
   AVISO_MODELO aparece em toda tela que monta ou mostra um modelo.

   O número de rodadas e o preço do ajuste extra saem daqui pro banco como
   colunas próprias (não só como texto): é o que liga o contrato ao contador de
   revisões da peça. Ver situacaoDasRodadas em contratoModelos.ts.
   ═══════════════════════════════════════════════════════════════════════════ */
import {
  dataPorExtenso, preencher, reaisDoContrato,
  type ClausulaContrato, type DocumentoContrato, type ParteContrato,
} from "@/lib/contratoModelos";

export const AVISO_MODELO =
  "Modelo de apoio do Cria. Não substitui a orientação de um advogado: revise as cláusulas com um profissional antes de usar em trabalhos de maior valor ou risco.";

/* ── Plano (Parceiro Pro) ───────────────────────────────────────────────────
   Walter, 29/12/2026: gostou do Parceiro Pro (R$ 29,90 por mês) com o contrato
   editável como recurso pago. O plano ainda NÃO existe, então a trava nasce
   DESLIGADA: todo mundo edita e usa a própria logo. No dia em que o plano
   existir, basta virar esta constante pra true e passar `ehPro` de verdade.
   Grátis = aceitar o modelo padrão. Pro = cláusulas editáveis e logo própria. */
export const TRAVA_PARCEIRO_PRO_LIGADA = false;

export function podeEditarClausulas(ehPro: boolean): boolean {
  return !TRAVA_PARCEIRO_PRO_LIGADA || ehPro;
}
export function podeUsarLogoPropria(ehPro: boolean): boolean {
  return !TRAVA_PARCEIRO_PRO_LIGADA || ehPro;
}

/* ── Variáveis ──────────────────────────────────────────────────────────── */

export type FuncaoPrestador = "designer" | "editor_video" | "filmmaker";

export const ROTULO_FUNCAO: Record<FuncaoPrestador, string> = {
  designer: "Design",
  editor_video: "Edição de vídeo",
  filmmaker: "Filmagem",
};

/** Papel do vínculo (manager_members.role ou função do Criakut) -> modelo. */
export function funcaoDoPapel(papel: string | null | undefined): FuncaoPrestador {
  const p = (papel ?? "").toLowerCase();
  if (p.includes("film") || p.includes("video_maker") || p.includes("videomaker")) return "filmmaker";
  if (p.includes("editor") || p.includes("edic")) return "editor_video";
  return "designer";
}

export type FormaPagamento = "na_entrega" | "sinal" | "parcelas" | "antecipado";

export type VariaveisPrestador = {
  funcao: FuncaoPrestador;
  contratante: ParteContrato;
  contratado: ParteContrato;
  /** Marca final atendida, quando quem contrata é a social mídia. */
  cliente_final?: string | null;
  /** O que vai ser feito, em uma frase. */
  escopo: string;
  /** Lista do que é entregue (uma linha por item ou texto corrido). */
  entregaveis: string;
  prazo: string | null;
  valor_centavos: number | null;
  pagamento: FormaPagamento;
  sinal_pct?: number | null;
  parcelas?: number | null;
  chave_pix?: string | null;
  /** Dias depois da entrega (ou da aprovação) pra pagar. */
  vence_em_dias?: number | null;
  rodadas_incluidas: number;
  ajuste_extra_centavos: number | null;
  /** Arquivos brutos ou abertos entram no preço? */
  brutos_inclusos: boolean;
  /** Onde a peça pode ser usada. */
  uso: string;
  /** O prestador pode mostrar no portfólio? */
  portfolio: boolean;
  /** Só filmmaker. */
  data_gravacao?: string | null;
  local_gravacao?: string | null;
  horas_gravacao?: number | null;
  foro?: string | null;
};

export const PADRAO_POR_FUNCAO: Record<FuncaoPrestador, Pick<VariaveisPrestador, "rodadas_incluidas" | "brutos_inclusos" | "uso" | "pagamento" | "sinal_pct">> = {
  designer: { rodadas_incluidas: 2, brutos_inclusos: false, uso: "redes sociais e materiais digitais da marca", pagamento: "na_entrega", sinal_pct: 50 },
  editor_video: { rodadas_incluidas: 2, brutos_inclusos: false, uso: "redes sociais da marca, em publicações orgânicas", pagamento: "na_entrega", sinal_pct: 50 },
  filmmaker: { rodadas_incluidas: 1, brutos_inclusos: false, uso: "redes sociais e site da marca", pagamento: "sinal", sinal_pct: 50 },
};

/* ── Texto das cláusulas ────────────────────────────────────────────────────
   Cada modelo é uma lista de { titulo, texto } com {{variáveis}}. O que muda
   por função é o objeto, os arquivos de origem, o uso e o cancelamento. */

const NOME_DO_ARQUIVO_DE_ORIGEM: Record<FuncaoPrestador, string> = {
  designer: "arquivos abertos e editáveis (PSD, AI, Figma, Canva e afins)",
  editor_video: "projeto de edição e arquivos de trabalho (projeto do editor, trilhas e efeitos separados)",
  filmmaker: "material bruto de câmera (todos os takes, sem edição nem cor)",
};

const OBJETO: Record<FuncaoPrestador, string> = {
  designer: "criação de peças de design",
  editor_video: "edição de vídeo",
  filmmaker: "captação de imagens (filmagem)",
};

function textoPagamento(v: VariaveisPrestador): string {
  const valor = v.valor_centavos != null ? reaisDoContrato(v.valor_centavos) : "____";
  const pix = v.chave_pix?.trim() ? ` por Pix na chave ${v.chave_pix.trim()}` : " por Pix";
  const dias = Math.max(0, Math.floor(v.vence_em_dias ?? 5));
  const quando = dias === 0 ? "no dia da entrega" : `em até ${dias} dias corridos depois da entrega`;
  if (v.pagamento === "antecipado") {
    return `O valor total é de ${valor}, pago${pix} antes do início do trabalho. O prazo de entrega começa a contar a partir do pagamento.`;
  }
  if (v.pagamento === "sinal") {
    const pct = Math.min(90, Math.max(10, Math.round(v.sinal_pct ?? 50)));
    const sinal = v.valor_centavos != null ? reaisDoContrato(Math.round((v.valor_centavos * pct) / 100)) : "____";
    const saldo = v.valor_centavos != null ? reaisDoContrato(v.valor_centavos - Math.round((v.valor_centavos * pct) / 100)) : "____";
    return `O valor total é de ${valor}, pago${pix} em duas partes: sinal de ${pct}% (${sinal}) no aceite deste contrato, que reserva a agenda, e o saldo de ${saldo} ${quando}. O trabalho começa depois do sinal.`;
  }
  if (v.pagamento === "parcelas") {
    const n = Math.min(12, Math.max(2, Math.round(v.parcelas ?? 2)));
    const parcela = v.valor_centavos != null ? reaisDoContrato(Math.round(v.valor_centavos / n)) : "____";
    return `O valor total é de ${valor}, pago${pix} em ${n} parcelas de ${parcela}: a primeira no aceite deste contrato e as demais a cada 30 dias.`;
  }
  return `O valor total é de ${valor}, pago${pix} de uma vez, ${quando}.`;
}

function textoRodadas(v: VariaveisPrestador): string {
  const n = Math.max(0, Math.floor(v.rodadas_incluidas));
  const extra = v.ajuste_extra_centavos != null && v.ajuste_extra_centavos > 0
    ? reaisDoContrato(v.ajuste_extra_centavos)
    : "um valor combinado antes de começar";
  const incluidas = n === 0
    ? "O valor não inclui rodada de ajuste."
    : `O valor inclui ${n} ${n === 1 ? "rodada" : "rodadas"} de ajuste.`;
  return `${incluidas} Cada rodada é um pedido único, com todos os ajustes reunidos em um texto só, feito em até 5 dias úteis depois da entrega. Ajuste é correção dentro do que foi pedido no briefing aprovado. Troca de briefing, de conceito ou de roteiro é trabalho novo e será orçada à parte. Cada rodada além das incluídas custa ${extra} e é somada ao valor deste contrato. Passados 5 dias úteis da entrega sem pedido de ajuste, a entrega é considerada aprovada.`;
}

function textoBrutos(v: VariaveisPrestador): string {
  const o = NOME_DO_ARQUIVO_DE_ORIGEM[v.funcao];
  return v.brutos_inclusos
    ? `Além dos arquivos finais, o CONTRATADO entrega os ${o} depois do pagamento integral. O CONTRATADO guarda cópia por 30 dias depois da entrega e, passado esse prazo, pode apagar.`
    : `A entrega são os arquivos finais, prontos pra uso. Os ${o} não fazem parte do preço e podem ser comprados à parte, por valor a combinar. O CONTRATADO guarda os arquivos por 30 dias depois da entrega e, passado esse prazo, pode apagar.`;
}

function textoUso(v: VariaveisPrestador): string {
  const base = `Depois do pagamento integral, o CONTRATANTE pode usar o que foi entregue em ${v.uso?.trim() || "____"}, sem limite de tempo. Outros usos (anúncio pago, TV, impressos de grande tiragem, revenda ou uso por outra marca) pedem autorização por escrito e podem ter valor adicional. Enquanto o pagamento não for concluído, o uso não está liberado.`;
  const terceiros = v.funcao === "filmmaker"
    ? " A autorização de uso de imagem e de voz das pessoas filmadas, e a liberação do local, são responsabilidade do CONTRATANTE, que deve entregá-las por escrito antes da gravação."
    : " Fontes, imagens, músicas e outros itens de banco seguem as licenças de quem os fornece, e a compra de licença, quando necessária, é por conta do CONTRATANTE.";
  const portfolio = v.portfolio
    ? " O CONTRATADO pode mostrar o trabalho no próprio portfólio depois que ele for publicado, salvo aviso contrário por escrito."
    : " O CONTRATADO não divulga o trabalho no próprio portfólio sem autorização por escrito.";
  return base + terceiros + portfolio;
}

function textoCancelamento(v: VariaveisPrestador): string {
  if (v.funcao === "filmmaker") {
    return "Remarcação pedida pelo CONTRATANTE com 72 horas ou mais de antecedência não tem custo, e a nova data depende da agenda do CONTRATADO. Com menos de 72 horas, o sinal fica retido e a nova data pede novo sinal. Cancelamento com menos de 48 horas, ou ausência no dia, gera cobrança de 50% do valor total. Chuva ou impedimento do local em gravação externa permite uma remarcação sem custo. Se o CONTRATADO não puder comparecer, devolve o que recebeu ou remarca sem custo, à escolha do CONTRATANTE. Tempo de gravação além do combinado é cobrado por hora adicional, por valor informado antes de continuar.";
  }
  return "Qualquer das partes pode cancelar por escrito. Se o CONTRATANTE cancelar antes do início do trabalho, o sinal pago fica retido pela reserva de agenda. Se cancelar com o trabalho em andamento, paga a parte já feita, calculada em proporção ao que foi entregue ou produzido, com mínimo de 50% do valor. Se o CONTRATADO cancelar, devolve o que recebeu pela parte não entregue.";
}

/** Monta as cláusulas do modelo da função, já com as variáveis no lugar. */
export function clausulasDoPrestador(v: VariaveisPrestador): ClausulaContrato[] {
  const prazo = dataPorExtenso(v.prazo);
  const vars = {
    objeto: OBJETO[v.funcao],
    escopo: v.escopo,
    entregaveis: v.entregaveis,
    prazo,
    cliente_final: v.cliente_final ?? "",
    data_gravacao: dataPorExtenso(v.data_gravacao),
    local_gravacao: v.local_gravacao ?? "",
    horas_gravacao: v.horas_gravacao != null && v.horas_gravacao > 0 ? String(v.horas_gravacao).replace(".", ",") : "",
    foro: v.foro ?? "",
  };

  const marca = v.cliente_final?.trim() ? " O trabalho é feito para a marca {{cliente_final}}." : "";
  const objeto = v.funcao === "filmmaker"
    ? `O CONTRATADO fará a {{objeto}} para o CONTRATANTE: {{escopo}}.${marca} A gravação acontece em {{data_gravacao}}, em {{local_gravacao}}, com duração de até {{horas_gravacao}} horas. Entregas combinadas: {{entregaveis}}. O que não está descrito aqui não faz parte deste contrato e, se for pedido, será orçado à parte.`
    : `O CONTRATADO fará a {{objeto}} para o CONTRATANTE: {{escopo}}.${marca} Entregas combinadas: {{entregaveis}}. O que não está descrito aqui não faz parte deste contrato e, se for pedido, será orçado à parte.`;

  const material = v.funcao === "editor_video"
    ? "o material gravado, o roteiro, a marca e as referências"
    : v.funcao === "filmmaker"
      ? "o roteiro ou a pauta de captação, o acesso ao local e as pessoas que aparecem"
      : "o briefing, os textos, a marca e as referências";

  const lista: ClausulaContrato[] = [
    { titulo: "O que será feito", texto: objeto },
    {
      titulo: "Prazo",
      texto: `A entrega será feita até {{prazo}}. Para isso o CONTRATANTE envia ${material} com antecedência suficiente. Cada dia de atraso no envio do material ou na resposta a uma entrega empurra o prazo pelo mesmo número de dias.`,
    },
    { titulo: "Valor e pagamento", texto: textoPagamento(v) },
    { titulo: "Rodadas de ajuste", texto: textoRodadas(v) },
    { titulo: v.funcao === "filmmaker" ? "Material bruto" : "Arquivos de origem", texto: textoBrutos(v) },
    { titulo: "Direitos de uso", texto: textoUso(v) },
    { titulo: v.funcao === "filmmaker" ? "Remarcação e cancelamento" : "Cancelamento", texto: textoCancelamento(v) },
    {
      titulo: "Sigilo",
      texto: "As partes mantêm em sigilo o que souberem uma da outra por causa deste trabalho: estratégia, lançamentos, valores, acessos e dados de clientes. Material ainda não publicado não é mostrado a terceiros. Dados pessoais são tratados só para cumprir este contrato, conforme a Lei 13.709/2018 (LGPD).",
    },
    {
      titulo: "Atraso no pagamento",
      texto: "Pagamento em atraso tem multa de 2% sobre o valor devido e juros de 1% ao mês, contados por dia. Com parcela em atraso, o CONTRATADO pode suspender as entregas e o uso do material até a regularização, sem que isso conte como atraso dele.",
    },
    {
      titulo: "Disposições gerais",
      texto: "Este é um contrato de prestação de serviço autônomo, sem vínculo de emprego, sociedade ou exclusividade entre as partes. O aceite eletrônico feito pelo Cria, com registro de nome, documento, data, hora, endereço de IP e código de integridade do texto, vale como assinatura entre as partes, nos termos do art. 10, § 2º, da Medida Provisória 2.200-2/2001. Mudança no combinado só vale por escrito, em novo aceite. Fica eleito o foro de {{foro}} para resolver qualquer questão deste contrato.",
    },
  ];
  return lista.map((c) => ({ titulo: c.titulo, texto: preencher(c.texto, vars) }));
}

const TITULO: Record<FuncaoPrestador, string> = {
  designer: "CONTRATO DE PRESTAÇÃO DE SERVIÇO DE DESIGN",
  editor_video: "CONTRATO DE PRESTAÇÃO DE SERVIÇO DE EDIÇÃO DE VÍDEO",
  filmmaker: "CONTRATO DE PRESTAÇÃO DE SERVIÇO DE FILMAGEM",
};

export const chaveDoModelo = (f: FuncaoPrestador) => `prestador_${f}_v1`;

/** O documento inteiro, pronto pra revisar, editar (se o plano deixar) e enviar. */
export function montarContratoPrestador(v: VariaveisPrestador): DocumentoContrato {
  return {
    titulo: TITULO[v.funcao],
    partes: { contratante: v.contratante, contratado: v.contratado },
    clausulas: clausulasDoPrestador(v),
  };
}

/** Ponto de partida das variáveis a partir do que o Cria já sabe (demanda ou
 *  proposta): cliente, cachê, prazo. O resto vem do padrão da função. */
export function variaveisIniciais(a: {
  funcao: FuncaoPrestador;
  contratante?: Partial<ParteContrato>;
  contratado?: Partial<ParteContrato>;
  cliente_final?: string | null;
  titulo_da_peca?: string | null;
  formato?: string | null;
  escopo?: string | null;
  prazo?: string | null;
  /** Em reais, como o cachê do card (posts.cache_parceiro). */
  valor_reais?: number | null;
  valor_centavos?: number | null;
  foro?: string | null;
}): VariaveisPrestador {
  const p = PADRAO_POR_FUNCAO[a.funcao];
  const centavos = a.valor_centavos ?? (a.valor_reais != null ? Math.round(a.valor_reais * 100) : null);
  const peca = [a.formato?.trim(), a.titulo_da_peca?.trim()].filter(Boolean).join(": ");
  return {
    funcao: a.funcao,
    contratante: { nome: a.contratante?.nome ?? "", documento: a.contratante?.documento ?? null, qualificacao: a.contratante?.qualificacao ?? null },
    contratado: { nome: a.contratado?.nome ?? "", documento: a.contratado?.documento ?? null, qualificacao: a.contratado?.qualificacao ?? null },
    cliente_final: a.cliente_final ?? null,
    escopo: a.escopo?.trim() || peca || "",
    entregaveis: peca ? `1 peça (${peca}), no formato final pra publicação` : "",
    prazo: a.prazo ?? null,
    valor_centavos: centavos,
    pagamento: p.pagamento,
    sinal_pct: p.sinal_pct,
    parcelas: 2,
    chave_pix: null,
    vence_em_dias: 5,
    rodadas_incluidas: p.rodadas_incluidas,
    // Sugestão de partida: 20% do valor por rodada extra, com piso de R$ 20.
    // É só um ponto de partida editável; o que vale é o número que for aceito.
    ajuste_extra_centavos: centavos != null && centavos > 0 ? Math.max(2000, Math.round((centavos * 0.2) / 100) * 100) : null,
    brutos_inclusos: p.brutos_inclusos,
    uso: p.uso,
    portfolio: true,
    data_gravacao: a.funcao === "filmmaker" ? a.prazo ?? null : null,
    local_gravacao: null,
    horas_gravacao: a.funcao === "filmmaker" ? 2 : null,
    foro: a.foro ?? null,
  };
}
