/* MODELO DE CONTRATO DA SOCIAL MÍDIA, no mesmo formato do prestador.

   Walter, 29/12/2026: o texto deste modelo morava dentro do componente do PDF
   (ContractPdfTemplate), montado em JSX. Não dava pra mandar por link nem
   carimbar. Aqui ele vira lista de cláusulas, igual aos modelos do prestador,
   e o mesmo motor (contratoModelos.ts) serve aos dois. O texto das cláusulas é
   o que já estava em uso: só mudou de lugar. */
import type { ContractCompany } from "@/hooks/useModules";
import { dataPorExtenso, reaisDoContrato, type ClausulaContrato, type DocumentoContrato } from "@/lib/contratoModelos";

export type ContractData = {
  company: ContractCompany;
  socialNetwork: string;
  ctName: string; ctDoc: string; ctAddress: string; ctCep: string; ctCity: string; ctUf: string;
  postsPerMonth: number; carrosseis: number; videos: number;
  recHours: number; reelsEdit: boolean; meetings: number; report: boolean; supportHours: string;
  /** Valor mensal em reais. Era texto solto ("1500" ou "1.500,00"): o PDF saía
   *  "R$ 1500" e o que ia pro CRM virava zero quando tinha ponto ou vírgula. */
  value: number | null;
  valueExtenso: string; dueDay: number;
  termText: string; startDate: string; autoRenew: boolean;
  multaPct: number;
  foroCity: string; foroUf: string;
  repName: string; repRole: string; repEmail: string; repPhone: string;
  signCity: string; signDate: string;
  witness1: string; witness2: string;
};

export const MODELO_SOCIAL_MEDIA = "social_media_v1";

const L = (s: string | null | undefined, vazio = "____") => (s ?? "").trim() || vazio;

/** Qualificação da CONTRATADA (a social mídia), a partir de "Dados da minha empresa". */
export function qualificacaoDaContratada(c: ContractCompany): string {
  const pj = (c.personType ?? "pj") === "pj";
  const sede = `${L(c.address)}${c.cep ? `, CEP ${c.cep}` : ""}, ${L(c.city)}/${L(c.uf, "__")}`;
  if (!pj) return `residente e domiciliado(a) na ${sede}`;
  return `pessoa jurídica de direito privado, com sede na ${sede}, neste ato representada por ${L(c.repName)}`
    + `${c.repNationality ? `, ${c.repNationality}` : ""}${c.repProfession ? `, ${c.repProfession}` : ""}`
    + `${c.repRg ? `, portador(a) da cédula de identidade nº ${c.repRg}` : ""}${c.repCpf ? `, inscrito(a) no CPF sob nº ${c.repCpf}` : ""}`;
}

export function qualificacaoDoContratante(d: ContractData): string {
  return `com sede na ${L(d.ctAddress)}${d.ctCep ? `, CEP ${d.ctCep}` : ""}, ${L(d.ctCity)}/${L(d.ctUf, "__")}`;
}

/** Letras a), b), c)... na ordem, pulando os itens desligados. */
function itens(linhas: (string | false | null)[]): string {
  return linhas.filter((l): l is string => !!l)
    .map((l, i) => `${String.fromCharCode(97 + i)}) ${l}`).join("\n");
}

export function clausulasSocialMedia(d: ContractData, opcoes?: { aceiteEletronico?: boolean }): ClausulaContrato[] {
  const rede = L(d.socialNetwork, "Instagram");
  const valor = `${d.value != null && d.value > 0 ? reaisDoContrato(Math.round(d.value * 100)) : "R$ ____"}${d.valueExtenso.trim() ? ` (${d.valueExtenso.trim()})` : ""}`;
  const inicio = dataPorExtenso(d.startDate) || "____ de __________ de ____";
  const lista: ClausulaContrato[] = [
    {
      titulo: "Objeto",
      texto: `O presente instrumento tem como objeto a prestação de serviços digitais, no formato on-line, para gerenciamento da rede social “${rede}”, abrangendo a criação da estratégia, monitoramento, gerenciamento e publicação de postagens.`,
    },
    {
      titulo: "Da Prestação dos Serviços",
      texto: `A gestão da rede social “${rede}” abrangerá os seguintes serviços:\n` + itens([
        "Estratégia de conteúdo, envolvendo planejamento estratégico, posicionamento, objetivos e linha editorial;",
        `Execução de ${d.postsPerMonth} publicações mensais (a depender da estratégia do mês, esses números podem variar), distribuídas em ${d.carrosseis} carrosséis e ${d.videos} vídeos;`,
        `${d.recHours} horas de gravações mensais;`,
        d.reelsEdit && "Edição de reels;",
        `Até ${d.meetings} reuniões mensais;`,
        d.report && "Envio de relatório de métricas ao final de cada mês;",
        `Atendimento via WhatsApp ${L(d.supportHours, "das 9h às 19h, de segunda a sexta-feira")}.`,
      ]) + "\nTodas as publicações deverão ser, previamente, avaliadas e aprovadas pela CONTRATANTE.",
    },
    {
      titulo: "Planejamento de Conteúdo",
      texto: itens([
        "A CONTRATANTE é livre para sugerir conteúdo informativo de suas páginas, sendo integralmente responsável pelos efeitos dessas informações, respondendo civil e criminalmente por atos contrários à lei, propaganda enganosa, atos obscenos e violação de direitos autorais.",
        "A CONTRATADA fica autorizada a utilizar o conteúdo produzido nas plataformas e formatos disponibilizados.",
        "A CONTRATADA enviará as publicações até três dias antes da data de postagem, para aprovação da CONTRATANTE.",
        "Alterações poderão ser solicitadas via WhatsApp; o prazo de conclusão será ajustado de comum acordo conforme a complexidade da demanda.",
        "O prazo para início das postagens é de 15 dias úteis a contar da reunião de briefing, período em que serão entregues a estratégia, o posicionamento e o cronograma para aprovação.",
      ]),
    },
    {
      titulo: "Preços e Pagamentos",
      texto: `Pelos serviços prestados, a CONTRATANTE pagará à CONTRATADA a importância de ${valor}, com vencimento no dia ${d.dueDay} de cada mês.\nParágrafo primeiro: o atraso implicará multa moratória de 2% sobre o valor devido, juros de mora de 1% ao mês (pro rata die) e correção pelo IGPM/FGV até o efetivo pagamento.\nParágrafo segundo: não havendo provimento dos requisitos ou pagamento, os trabalhos serão suspensos e retomados após a regularização, acrescido das multas e perdas e danos, se houver.`,
    },
    {
      titulo: "Prazo",
      texto: `O prazo de vigência será de ${L(d.termText)} a contar de ${inicio}${d.autoRenew ? ", podendo ser renovado, de forma automática, por iguais e sucessivos períodos." : ", sem renovação automática."}`,
    },
    {
      titulo: "Rescisão",
      texto: `Caso a CONTRATANTE opte por rescindir o contrato antes do término do prazo, sem justa causa, pagará à CONTRATADA multa compensatória equivalente a ${d.multaPct}% do valor total dos serviços restantes até o final do contrato.\nParágrafo primeiro: a multa não será devida em caso de rescisão por descumprimento contratual comprovado da CONTRATADA.\nParágrafo segundo: após o prazo e em caso de renovação, qualquer das partes poderá rescindir mediante comunicação escrita com 30 dias de antecedência.`,
    },
    {
      titulo: "Sigilo / Confidencialidade",
      texto: "Toda informação transferida entre as partes será considerada confidencial e não poderá ser divulgada a terceiros sem prévia e expressa autorização.",
    },
    {
      titulo: "Da Propriedade Intelectual",
      texto: "A CONTRATADA não disponibiliza os arquivos abertos do conteúdo criado para modificação pela CONTRATANTE.",
    },
    {
      titulo: "Disposições Finais",
      texto: itens([
        "A CONTRATADA não se responsabiliza por perdas ou prejuízos decorrentes de ataques de terceiros ou situações fora de seu controle.",
        "As partes atuarão em conformidade com a legislação de proteção de dados, em especial a Lei nº 13.709/2018 (LGPD).",
      ]),
    },
    {
      titulo: "Foro",
      texto: `As partes elegem o foro de ${L(d.foroCity)} - ${L(d.foroUf, "__")} para dirimir eventuais dúvidas oriundas deste instrumento, com renúncia a qualquer outro.`,
    },
    {
      titulo: "Do Representante para Contato",
      texto: `Para fins de comunicação e aprovação de demandas, a CONTRATANTE indica como representante ${L(d.repName)}${d.repRole ? `, ${d.repRole}` : ""}${d.repEmail ? `, e-mail ${d.repEmail}` : ""}${d.repPhone ? `, telefone ${d.repPhone}` : ""}. Qualquer alteração deverá ser comunicada formalmente, por escrito, com 2 dias úteis de antecedência.`,
    },
  ];
  if (opcoes?.aceiteEletronico) {
    lista.push({
      titulo: "Do Aceite Eletrônico",
      texto: "As partes reconhecem como válido o aceite eletrônico deste instrumento feito pelo Cria, com registro de nome, documento, data, hora, endereço de IP e código de integridade do texto, nos termos do art. 10, § 2º, da Medida Provisória 2.200-2/2001, dispensada a assinatura em papel.",
    });
  }
  return lista;
}

/** O contrato da social mídia como documento do motor comum. */
export function montarContratoSocialMedia(d: ContractData, opcoes?: { aceiteEletronico?: boolean }): DocumentoContrato {
  const c = d.company ?? {};
  return {
    titulo: "CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE GERENCIAMENTO DE REDES SOCIAIS",
    partes: {
      // Na social mídia quem presta o serviço é a agência (CONTRATADA) e o
      // cliente é o CONTRATANTE.
      contratante: { nome: d.ctName.trim(), documento: d.ctDoc.trim() || null, qualificacao: qualificacaoDoContratante(d) },
      contratado: { nome: (c.legalName ?? "").trim(), documento: (c.document ?? "").trim() || null, qualificacao: qualificacaoDaContratada(c) },
    },
    clausulas: clausulasSocialMedia(d, opcoes),
    local_data: `${L(d.signCity)}, ${dataPorExtenso(d.signDate) || "____ de __________ de ____"}.`,
  };
}
