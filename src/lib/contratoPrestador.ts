/* ═══════════════════════════════════════════════════════════════════════════
   MODELOS DE CONTRATO DO PRESTADOR (Walter, 29/12/2026)

   Designer, editor de vídeo e filmmaker. Curto e em português de gente: o
   combinado que hoje fica solto no WhatsApp (o que entrega, até quando, quanto,
   quantos ajustes, o que acontece se passar disso).

   ATENÇÃO: são MODELOS DE APOIO. Não substituem advogado. Passaram por uma
   revisão de conteúdo em 30/12/2026 (Walter: "revisar os modelos de contrato"),
   mas os pontos de risco listados no relatório daquela entrega ainda pedem a
   confirmação de um advogado. O aviso AVISO_MODELO aparece em toda tela que
   monta ou mostra um modelo.

   O número de rodadas e o preço do ajuste extra saem daqui pro banco como
   colunas próprias (não só como texto): é o que liga o contrato ao contador de
   revisões da peça. Ver situacaoDasRodadas em contratoModelos.ts.
   ═══════════════════════════════════════════════════════════════════════════ */
import {
  dataPorExtenso, reaisDoContrato,
  type ClausulaContrato, type DocumentoContrato, type ParteContrato,
} from "@/lib/contratoModelos";

// Walter, 30/12/2026: "precisa deixar um disclaimer que aquilo são só modelos de
// contratos para auxiliar e que não descarta a necessidade de um advogado".
export const AVISO_MODELO =
  "Este é só um modelo de contrato pra te ajudar. Não é assessoria jurídica e não dispensa a orientação de um advogado: revise as cláusulas com um profissional antes de usar. O Cria não é parte do contrato e não responde pelo que for combinado nele.";

/* ── Plano (Parceiro Pro) ───────────────────────────────────────────────────
   Walter, 29/12/2026: gostou do Parceiro Pro com o contrato editável como
   recurso pago, e a trava nasceu desligada porque o plano não existia.
   Walter, 31/12/2026: o plano existe (R$ 14,90 por mês) e a decisão é "trava
   para o modelo do parceiro pro somente". Trava LIGADA:
   Grátis = aceitar o modelo padrão. Pro = cláusulas editáveis e logo própria.
   Contrato já feito continua como está. Quem diz quem é Pro é o banco
   (eh_parceiro_pro), e ele repete esta regra num gatilho de contratos_aceite. */
export const TRAVA_PARCEIRO_PRO_LIGADA = true;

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

/** Walter, 30/12/2026: de onde vem o contrato muda o texto de três cláusulas
 *  (ajuste extra, repasse da licença e ressalva do consumidor).
 *  - agencia: peça delegada pela social mídia (origem "demanda"). Só aqui o
 *    Cria soma o ajuste extra sozinho ao cachê.
 *  - proposta: quem fechou proposta no Criakut.
 *  - cliente_proprio: cliente do próprio prestador (origem "avulso"). */
export type RelacaoPrestador = "agencia" | "proposta" | "cliente_proprio";

export function relacaoDaOrigem(origem: string | null | undefined): RelacaoPrestador {
  return origem === "demanda" ? "agencia" : origem === "proposta" ? "proposta" : "cliente_proprio";
}

export type VariaveisPrestador = {
  funcao: FuncaoPrestador;
  /** Sem valor, vale "cliente_proprio" (o texto mais cauteloso). */
  relacao?: RelacaoPrestador;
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
   Walter, 30/12/2026: "revisar os modelos de contrato". Revisão cláusula por
   cláusula, à luz do Código Civil, da Lei 9.610/1998 (direitos autorais), da
   LGPD e do CDC. O que mudou em relação ao v1 e por quê:
   - Frase montada por partes: campo opcional vazio (entregas, local, horas,
     chave Pix, foro) some da frase em vez de deixar buraco. Só o que é
     essencial (o que será feito, prazo e valor) vira lacuna visível ("____").
   - O ajuste extra é descrito como o produto faz (contratoAjusteExtra.ts):
     a partir da rodada N+1 cada pedido soma um valor fixo, quem contrata vê e
     confirma antes, o prestador é avisado e a cobrança pode ser dispensada
     com motivo. Isso só é automático na peça de agência (relacao "agencia").
   - Direitos autorais viraram licença de uso escrita (a lei interpreta a
     cessão de forma restrita), com repasse ao cliente final quando quem
     contrata é a agência, materiais de terceiros, IA e crédito.
   - Cancelamento com o trabalho em andamento segue o art. 603 do Código
     Civil (o já feito mais metade do que faltava) no lugar do "mínimo de 50%
     do valor", que podia cobrar mais do que o trabalho feito.
   - LGPD com papéis (controlador e operador), autonomia sem subordinação,
     força maior, comunicação eletrônica, aceite (MP 2.200-2/2001 e Lei
     14.063/2020) e foro com ressalva do consumidor.
   O FORMATO do documento (título, partes, cláusulas) não mudou: é ele que o
   banco carimba em public.contrato_texto(). */

/* Com o artigo e a concordância de cada um: o v1 dizia "Os material bruto". */
const ARQUIVO_DE_ORIGEM: Record<FuncaoPrestador, { nome: string; plural: boolean }> = {
  designer: { nome: "os arquivos abertos e editáveis (PSD, AI, Figma, Canva e afins)", plural: true },
  editor_video: { nome: "o projeto de edição e os arquivos de trabalho (trilhas e efeitos separados)", plural: true },
  filmmaker: { nome: "o material bruto de câmera (todos os takes, sem edição nem cor)", plural: false },
};

const OBJETO: Record<FuncaoPrestador, string> = {
  designer: "criação de peças de design",
  editor_video: "edição de vídeo",
  filmmaker: "captação de imagens (filmagem)",
};

const LACUNA = "____";
const limpo = (s: string | null | undefined) => (s ?? "").trim();
/** Tira a pontuação do fim, pra frase não sair com ".." ou ";.". */
const semPontoFinal = (s: string | null | undefined) => limpo(s).replace(/[\s.;,:]+$/, "");
/** Lista digitada uma por linha vira texto corrido, separado por ponto e vírgula. */
const emLinhaSo = (s: string | null | undefined) =>
  limpo(s).split(/\n+/).map((l) => semPontoFinal(l)).filter(Boolean).join("; ");
const plural = (n: number, um: string, varios: string) => `${String(n).replace(".", ",")} ${n === 1 ? um : varios}`;

function textoObjeto(v: VariaveisPrestador): string {
  const relacao = v.relacao ?? "cliente_proprio";
  const partes = [`O CONTRATADO fará a ${OBJETO[v.funcao]} para o CONTRATANTE: ${semPontoFinal(v.escopo) || LACUNA}.`];
  const marca = semPontoFinal(v.cliente_final);
  if (marca) {
    partes.push(relacao === "agencia"
      ? `O trabalho é feito para a marca ${marca}, cliente do CONTRATANTE.`
      : `O trabalho é feito para a marca ${marca}.`);
  }
  if (v.funcao === "filmmaker") {
    const dia = dataPorExtenso(v.data_gravacao);
    const local = semPontoFinal(v.local_gravacao);
    const horas = v.horas_gravacao != null && v.horas_gravacao > 0 ? v.horas_gravacao : null;
    const gravacao = [
      dia && `no dia ${dia}`,
      local && `em ${local}`,
      horas != null && `com duração de até ${plural(horas, "hora", "horas")}`,
    ].filter(Boolean);
    partes.push(gravacao.length
      ? `A gravação acontece ${gravacao.join(", ")}.`
      : "A data, o local e a duração da gravação são combinados por escrito entre as partes.");
    partes.push("Deslocamento para outra cidade, aluguel de local ou de equipamento especial, figurino e equipe extra não estão incluídos no valor, salvo se descritos nesta cláusula.");
  }
  const entregas = emLinhaSo(v.entregaveis);
  if (entregas) partes.push(`Entregas combinadas: ${entregas}.`);
  partes.push("O que não está descrito aqui não faz parte deste contrato e, se for pedido, é orçado antes de ser feito.");
  return partes.join(" ");
}

function textoPrazo(v: VariaveisPrestador): string {
  const material = v.funcao === "editor_video"
    ? "o material gravado, o roteiro, a marca e as referências"
    : v.funcao === "filmmaker"
      ? "o roteiro ou a pauta de captação, o acesso ao local e as pessoas que aparecem"
      : "o briefing, os textos, a marca e as referências";
  return `A entrega será feita até ${dataPorExtenso(v.prazo) || LACUNA}. Esse prazo conta com o CONTRATANTE fornecendo, completos e a tempo, ${material}. Cada dia de atraso do CONTRATANTE no envio do material, no pagamento que libera o início ou na resposta a uma entrega adia o prazo pelo mesmo número de dias. Se o CONTRATADO atrasar a entrega por mais de 10 dias corridos sem motivo justificado, o CONTRATANTE pode cancelar este contrato e receber de volta o que pagou pela parte não entregue.`;
}

function textoPagamento(v: VariaveisPrestador): string {
  const total = v.valor_centavos != null && v.valor_centavos > 0 ? v.valor_centavos : null;
  const valor = total != null ? reaisDoContrato(total) : LACUNA;
  const chave = limpo(v.chave_pix);
  const pix = chave ? ` O pagamento é feito por Pix, na chave ${chave}.` : " O pagamento é feito por Pix, em chave informada pelo CONTRATADO.";
  const dias = Math.max(0, Math.floor(v.vence_em_dias ?? 5));
  const quando = dias === 0 ? "no dia da entrega" : `em até ${plural(dias, "dia corrido", "dias corridos")} depois da entrega`;
  const tributos = pix + " Cada parte paga os próprios tributos, e o CONTRATADO emite nota fiscal quando a lei exigir ou quando isso for combinado.";
  if (v.pagamento === "antecipado") {
    return `O valor total é de ${valor}, pago antes do início do trabalho.${tributos}`;
  }
  if (v.pagamento === "sinal") {
    const pct = Math.min(90, Math.max(10, Math.round(v.sinal_pct ?? 50)));
    const sinalCentavos = total != null ? Math.round((total * pct) / 100) : null;
    const sinal = sinalCentavos != null ? ` (${reaisDoContrato(sinalCentavos)})` : "";
    const saldo = total != null && sinalCentavos != null ? ` de ${reaisDoContrato(total - sinalCentavos)}` : "";
    return `O valor total é de ${valor}, pago em duas partes: sinal de ${pct}%${sinal} no aceite deste contrato, que confirma o combinado e reserva a agenda, e o saldo${saldo} ${quando}. O trabalho começa depois do sinal.${tributos}`;
  }
  if (v.pagamento === "parcelas") {
    const n = Math.min(12, Math.max(2, Math.round(v.parcelas ?? 2)));
    // A soma das parcelas tem que dar o total: o que sobra da divisão vai na primeira.
    const demais = total != null ? Math.floor(total / n) : null;
    const primeira = total != null && demais != null ? total - demais * (n - 1) : null;
    const quanto = primeira == null || demais == null ? ""
      : primeira === demais ? ` iguais de ${reaisDoContrato(demais)}`
      : `, a primeira de ${reaisDoContrato(primeira)} e as demais de ${reaisDoContrato(demais)}`;
    return `O valor total é de ${valor}, pago em ${n} parcelas${quanto}: a primeira no aceite deste contrato e as outras a cada 30 dias.${tributos}`;
  }
  return `O valor total é de ${valor}, pago de uma vez, ${quando}.${tributos}`;
}

/* A regra daqui tem que contar a mesma história de contratoAjusteExtra.ts
   (fraseNoContrato e textoDaConfirmacao) e do gatilho do banco. Mudou lá,
   muda aqui. */
function textoRodadas(v: VariaveisPrestador): string {
  const relacao = v.relacao ?? "cliente_proprio";
  const n = Math.max(0, Math.floor(v.rodadas_incluidas));
  const preco = v.ajuste_extra_centavos != null && v.ajuste_extra_centavos > 0 ? reaisDoContrato(v.ajuste_extra_centavos) : null;
  const partes = [
    n === 0 ? "O valor não inclui rodada de ajuste." : `O valor inclui ${plural(n, "rodada", "rodadas")} de ajuste.`,
    "Cada rodada é um pedido único, com todos os ajustes reunidos de uma vez, feito em até 5 dias úteis depois da entrega.",
    "Ajuste é correção dentro do que foi combinado no briefing. Mudança de briefing, de conceito ou de roteiro é trabalho novo e é orçada antes de ser feita.",
  ];
  if (!preco) {
    partes.push(n === 0
      ? "Cada pedido de ajuste é orçado e aprovado pelo CONTRATANTE antes de ser feito."
      : "Rodada além das incluídas é orçada e aprovada pelo CONTRATANTE antes de ser feita.");
  } else if (relacao === "agencia") {
    partes.push(
      `A partir da ${n + 1}ª rodada, cada pedido de ajuste soma ${preco} ao valor desta peça.`,
      "O pedido é feito pelo Cria: antes de pedir, o CONTRATANTE vê o valor e confirma, e o CONTRATADO é avisado na hora.",
      "Contam as rodadas pedidas depois do aceite deste contrato.",
      "Ajuste que só corrige erro do CONTRATADO em relação ao briefing não é cobrado. A cobrança de um ajuste extra pode ser dispensada, com o motivo registrado e visível para as duas partes, e o CONTRATADO pode contestar por escrito a dispensa com a qual não concorde.",
    );
  } else {
    partes.push(
      `A partir da ${n + 1}ª rodada, cada pedido de ajuste custa ${preco}. O CONTRATADO avisa que o pedido é extra antes de começar, e o valor é somado ao deste contrato.`,
      "Ajuste que só corrige erro do CONTRATADO em relação ao briefing não é cobrado.",
    );
  }
  partes.push("Passados 5 dias úteis da entrega sem pedido de ajuste, ela é considerada aprovada.");
  return partes.join(" ");
}

function textoBrutos(v: VariaveisPrestador): string {
  const o = ARQUIVO_DE_ORIGEM[v.funcao];
  const comMaiuscula = o.nome.charAt(0).toUpperCase() + o.nome.slice(1);
  return v.brutos_inclusos
    ? `Além dos arquivos finais, o CONTRATADO entrega ${o.nome} depois do pagamento integral. O CONTRATADO guarda cópia por 30 dias depois da entrega e, passado esse prazo, pode apagar.`
    : `A entrega são os arquivos finais, prontos para uso. ${comMaiuscula} ${o.plural ? "não fazem parte do preço e podem ser comprados" : "não faz parte do preço e pode ser comprado"} à parte, por valor a combinar. O CONTRATADO guarda os arquivos por 30 dias depois da entrega e, passado esse prazo, pode apagar.`;
}

function textoUso(v: VariaveisPrestador): string {
  const relacao = v.relacao ?? "cliente_proprio";
  const uso = semPontoFinal(v.uso) || PADRAO_POR_FUNCAO[v.funcao].uso;
  const marca = semPontoFinal(v.cliente_final);
  const partes = [
    "O trabalho é obra protegida pela Lei 9.610/1998, e a autoria é do CONTRATADO.",
    `Com o pagamento integral, o CONTRATANTE recebe licença para usar o material final entregue em ${uso}, no Brasil e no exterior, sem limite de tempo. O CONTRATADO não cede o mesmo material a outra pessoa ou marca.`,
  ];
  if (relacao === "agencia") {
    partes.push(`O CONTRATANTE pode repassar essa licença ao cliente para quem o trabalho é feito${marca ? ` (${marca})` : ""}.`);
  }
  partes.push(
    "Outros usos (anúncio pago, TV, impressos de grande tiragem, revenda ou uso por outra marca) dependem de autorização por escrito e podem ter valor adicional.",
    "Enquanto o pagamento não for concluído, o uso não está liberado.",
    "Adaptar tamanho e formato para publicar está liberado; outras alterações no material dependem de acordo com o CONTRATADO. As publicações podem sair sem crédito de autoria, salvo combinado diferente por escrito.",
  );
  partes.push(v.funcao === "filmmaker"
    ? "Músicas, marcas e obras de terceiros que entrem no material seguem a licença de quem as fornece, e a compra de licença, quando necessária, é por conta do CONTRATANTE, avisado antes."
    : "O CONTRATANTE garante que tem direito sobre o que envia (marca, textos, fotos, vídeos, músicas e imagem de pessoas) e responde por isso. Fontes, imagens, músicas e outros itens de banco seguem a licença de quem os fornece, e a compra de licença, quando necessária, é por conta do CONTRATANTE, avisado antes.");
  partes.push("O CONTRATADO pode usar ferramentas de inteligência artificial como apoio e responde pelo que entrega do mesmo jeito. Imagem ou voz de pessoa real só é criada ou alterada por inteligência artificial com autorização por escrito dessa pessoa.");
  partes.push(v.portfolio
    ? "O CONTRATADO pode mostrar o trabalho no próprio portfólio depois que ele for publicado, salvo aviso contrário por escrito."
    : "O CONTRATADO não divulga o trabalho no próprio portfólio sem autorização por escrito.");
  return partes.join(" ");
}

const TEXTO_IMAGEM_E_LOCAL =
  "A autorização de uso de imagem e de voz de quem aparece na gravação e a liberação do local são responsabilidade do CONTRATANTE, que as obtém por escrito antes da gravação e responde por elas. Criança ou adolescente só é filmado com autorização por escrito dos responsáveis. Sem a autorização, o CONTRATADO pode deixar de gravar a pessoa ou o local, sem desconto no valor.";

function textoCancelamento(v: VariaveisPrestador): string {
  const descumprimento = "Se uma parte descumprir o combinado e não corrigir em 5 dias úteis depois de avisada por escrito, a outra pode encerrar o contrato sem pagar multa.";
  if (v.funcao === "filmmaker") {
    return "Remarcação pedida pelo CONTRATANTE com 72 horas ou mais de antecedência não tem custo, e a nova data depende da agenda do CONTRATADO. Com menos de 72 horas, o sinal pago, se houver, fica com o CONTRATADO e a nova data pede novo sinal. Se o CONTRATANTE cancelar com 48 horas ou mais de antecedência, o sinal pago, se houver, fica com o CONTRATADO pela reserva da data. Cancelamento com menos de 48 horas, ou ausência no dia, gera cobrança de 50% do valor total, já contado o sinal. Chuva ou impedimento do local em gravação externa permite uma remarcação sem custo. Se o CONTRATADO não puder comparecer, avisa assim que souber e, à escolha do CONTRATANTE, remarca sem custo ou devolve em até 5 dias úteis tudo o que recebeu. Tempo de gravação além do combinado é cobrado por hora adicional, por valor informado e aceito antes de continuar. "
      + descumprimento;
  }
  // Art. 603 do Código Civil: quem dispensa o prestador sem justa causa paga o
  // que já foi feito e metade do que faltava. Antes o modelo dizia "mínimo de
  // 50% do valor", o que podia cobrar mais do que o trabalho feito.
  return "Qualquer das partes pode cancelar este contrato por escrito. Se o CONTRATANTE cancelar antes do início do trabalho, o sinal pago, se houver, fica com o CONTRATADO pela reserva de agenda. Se cancelar com o trabalho em andamento, paga a parte já feita e metade do valor da parte que faltava. Se o CONTRATADO cancelar, devolve em até 5 dias úteis o que recebeu pela parte não entregue. "
    + descumprimento;
}

const TEXTO_SIGILO_E_DADOS =
  "As partes mantêm em sigilo o que souberem uma da outra por causa deste trabalho (estratégia, lançamentos, valores, acessos e dados de clientes), durante o contrato e por 2 anos depois dele. Material ainda não publicado não é mostrado a terceiros. O acesso a contas e ferramentas é dado por convite ou perfil próprio, sem compartilhar senha sempre que a plataforma permitir, e é retirado ao fim do trabalho. Quanto aos dados pessoais (Lei 13.709/2018, LGPD), o CONTRATANTE decide sobre os dados que entrega ou a que dá acesso, como controlador ou em nome do cliente dele, e o CONTRATADO atua como operador: usa esses dados só para fazer este trabalho, seguindo as orientações do CONTRATANTE, guarda com cuidado, avisa assim que souber de um vazamento e apaga ou devolve os dados ao fim do contrato, salvo o que a lei mandar guardar.";

const TEXTO_ATRASO =
  "Pagamento em atraso tem multa de 2% sobre o valor devido, juros de 1% ao mês, contados por dia, e correção pelo IPCA até o pagamento. Com mais de 5 dias de atraso, o CONTRATADO pode suspender as entregas até a regularização, sem que isso conte como atraso dele.";

const TEXTO_AUTONOMIA =
  "Este é um contrato de prestação de serviço autônomo. Não cria vínculo de emprego, sociedade nem exclusividade: o CONTRATADO decide como, onde e em que horário trabalha, usa os próprios equipamentos, pode atender outros clientes e responde pelos próprios tributos e encargos.";

const TEXTO_GERAIS =
  "Nenhuma das partes responde por atraso causado por fato fora do seu controle, como doença, falta de energia ou de internet, queda de plataforma ou outro caso de força maior, desde que avise a outra assim que possível. Nesse caso o prazo é adiado pelo tempo do impedimento. O CONTRATADO não garante resultado de alcance, engajamento ou vendas do material. Mensagens por e-mail, por aplicativo de mensagem ou pelo Cria valem como comunicação por escrito. Mudança de valor, de prazo ou do que será feito só vale por escrito, em novo contrato aceito pelas duas partes. O Cria é a ferramenta em que este contrato fica registrado: não é parte dele, não recebe os pagamentos e não responde pelo serviço.";

/** Vale pra todos os modelos (prestador e social mídia): o que fica gravado no
 *  aceite é o que as funções do banco registram (nome, documento, data, hora,
 *  IP, navegador e SHA-256 do texto). */
export const TEXTO_ACEITE_ELETRONICO =
  "As partes aceitam este contrato por meio eletrônico, pelo Cria, e reconhecem esse aceite como assinatura válida, nos termos do art. 10, § 2º, da Medida Provisória 2.200-2/2001 e da Lei 14.063/2020 (assinatura eletrônica simples), dispensada a assinatura em papel. Ficam registrados o nome, o CPF ou CNPJ, a data, a hora, o endereço de IP, o navegador e o código de integridade (SHA-256) do texto aceito. Quem aceita declara que leu o contrato inteiro e que pode assinar em nome da parte que representa.";

/** Foro com ressalva do consumidor. Sem cidade informada, vale o domicílio de
 *  quem presta o serviço, em vez de deixar "foro de ____". Com `consumidor`,
 *  lembra que o CDC prevalece (foro do domicílio dele e desistência em 7 dias
 *  na contratação à distância): cláusula que nega isso é nula. */
export function textoForo(foro: string | null | undefined, consumidor: boolean): string {
  const cidade = semPontoFinal(foro);
  const base = cidade
    ? `Fica eleito o foro de ${cidade} para resolver qualquer questão deste contrato.`
    : "As questões deste contrato são resolvidas no foro do domicílio do CONTRATADO.";
  return consumidor
    ? `${base} Se o CONTRATANTE for consumidor, valem as regras do Código de Defesa do Consumidor, inclusive o foro do domicílio dele e o direito de desistir em até 7 dias da contratação feita à distância.`
    : base;
}

/** Monta as cláusulas do modelo da função, já com as variáveis no lugar. */
export function clausulasDoPrestador(v: VariaveisPrestador): ClausulaContrato[] {
  const filme = v.funcao === "filmmaker";
  // Agência contratando prestador é relação entre profissionais. Nos outros
  // dois casos quem contrata pode ser pessoa física consumidora.
  const podeSerConsumidor = (v.relacao ?? "cliente_proprio") !== "agencia";
  const lista: (ClausulaContrato | false)[] = [
    { titulo: "O que será feito", texto: textoObjeto(v) },
    { titulo: "Prazo", texto: textoPrazo(v) },
    { titulo: "Valor e pagamento", texto: textoPagamento(v) },
    { titulo: "Atraso no pagamento", texto: TEXTO_ATRASO },
    { titulo: "Rodadas de ajuste", texto: textoRodadas(v) },
    { titulo: filme ? "Material bruto" : "Arquivos de origem", texto: textoBrutos(v) },
    { titulo: "Direitos autorais e de uso", texto: textoUso(v) },
    filme && { titulo: "Imagem, voz e local", texto: TEXTO_IMAGEM_E_LOCAL },
    { titulo: filme ? "Remarcação e cancelamento" : "Cancelamento", texto: textoCancelamento(v) },
    { titulo: "Sigilo e dados pessoais", texto: TEXTO_SIGILO_E_DADOS },
    { titulo: "Autonomia", texto: TEXTO_AUTONOMIA },
    { titulo: "Disposições gerais", texto: TEXTO_GERAIS },
    { titulo: "Aceite eletrônico", texto: TEXTO_ACEITE_ELETRONICO },
    { titulo: "Foro", texto: textoForo(v.foro, podeSerConsumidor) },
  ];
  return lista.filter((c): c is ClausulaContrato => !!c);
}

const TITULO: Record<FuncaoPrestador, string> = {
  designer: "CONTRATO DE PRESTAÇÃO DE SERVIÇO DE DESIGN",
  editor_video: "CONTRATO DE PRESTAÇÃO DE SERVIÇO DE EDIÇÃO DE VÍDEO",
  filmmaker: "CONTRATO DE PRESTAÇÃO DE SERVIÇO DE FILMAGEM",
};

/* v2 desde a revisão de 30/12/2026. Contrato já enviado ou aceito guarda o
   próprio texto e a chave do modelo com que nasceu: nada muda neles. */
export const chaveDoModelo = (f: FuncaoPrestador) => `prestador_${f}_v2`;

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
  relacao?: RelacaoPrestador;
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
    relacao: a.relacao ?? "cliente_proprio",
    contratante: { nome: a.contratante?.nome ?? "", documento: a.contratante?.documento ?? null, qualificacao: a.contratante?.qualificacao ?? null },
    contratado: { nome: a.contratado?.nome ?? "", documento: a.contratado?.documento ?? null, qualificacao: a.contratado?.qualificacao ?? null },
    cliente_final: a.cliente_final ?? null,
    escopo: a.escopo?.trim() || peca || "",
    entregaveis: peca ? `1 peça (${peca}), no formato final para publicação` : "",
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
