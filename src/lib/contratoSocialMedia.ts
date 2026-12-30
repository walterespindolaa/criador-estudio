/* MODELO DE CONTRATO DA SOCIAL MÍDIA, no mesmo formato do prestador.

   Walter, 29/12/2026: o texto deste modelo morava dentro do componente do PDF
   (ContractPdfTemplate), montado em JSX. Não dava pra mandar por link nem
   carimbar. Aqui ele vira lista de cláusulas, igual aos modelos do prestador,
   e o mesmo motor (contratoModelos.ts) serve aos dois.

   Walter, 30/12/2026: "revisar os modelos de contrato". O conteúdo das
   cláusulas foi revisto (ver o comentário de clausulasSocialMedia). É MODELO
   DE APOIO: não substitui advogado. */
import type { ContractCompany } from "@/hooks/useModules";
import { dataPorExtenso, reaisDoContrato, type ClausulaContrato, type DocumentoContrato } from "@/lib/contratoModelos";
import { TEXTO_ACEITE_ELETRONICO, textoForo } from "@/lib/contratoPrestador";

export type ContractData = {
  company: ContractCompany;
  socialNetwork: string;
  ctName: string; ctDoc: string; ctAddress: string; ctCep: string; ctCity: string; ctUf: string;
  postsPerMonth: number; carrosseis: number; videos: number;
  recHours: number; reelsEdit: boolean; meetings: number; report: boolean; supportHours: string;
  /** Rodadas de ajuste incluídas em cada conteúdo. Sem valor, 2. */
  revisionRounds?: number;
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

/* v2 desde a revisão de 30/12/2026 (Walter: "revisar os modelos de contrato").
   Contrato já enviado ou aceito guarda o próprio texto: nada muda neles. */
export const MODELO_SOCIAL_MEDIA = "social_media_v2";

const limpo = (s: string | null | undefined) => (s ?? "").trim();
const L = (s: string | null | undefined, vazio = "____") => limpo(s) || vazio;
const semPontoFinal = (s: string | null | undefined) => limpo(s).replace(/[\s.;,:]+$/, "");
const inteiro = (n: number | null | undefined) => (Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))) : 0);
const plural = (n: number, um: string, varios: string) => `${String(n).replace(".", ",")} ${n === 1 ? um : varios}`;

/** "na Rua X, CEP 0, Cidade/UF" ou "em Cidade/UF". Sem nada preenchido, vazio:
 *  qualificação com buraco ("com sede na ____, ____/__") só sujava o contrato. */
function onde(endereco?: string | null, cep?: string | null, cidade?: string | null, uf?: string | null): string {
  const rua = semPontoFinal(endereco);
  const local = [limpo(cidade), limpo(uf).toUpperCase()].filter(Boolean).join("/");
  const partes = [rua, limpo(cep) && `CEP ${limpo(cep)}`, local].filter(Boolean);
  if (!partes.length) return "";
  return `${rua ? "na" : "em"} ${partes.join(", ")}`;
}

/** Qualificação do CONTRATADO (a social mídia), a partir de "Dados da minha empresa". */
export function qualificacaoDaContratada(c: ContractCompany): string {
  const pj = (c.personType ?? "pj") === "pj";
  const sede = onde(c.address, c.cep, c.city, c.uf);
  if (!pj) return sede ? `residente e domiciliado(a) ${sede}` : "";
  const rep = limpo(c.repName);
  return [
    "pessoa jurídica de direito privado",
    sede && `com sede ${sede}`,
    rep && `neste ato representada por ${rep}`
      + `${c.repNationality ? `, ${c.repNationality}` : ""}${c.repProfession ? `, ${c.repProfession}` : ""}`
      + `${c.repRg ? `, portador(a) da cédula de identidade nº ${c.repRg}` : ""}${c.repCpf ? `, inscrito(a) no CPF sob nº ${c.repCpf}` : ""}`,
  ].filter(Boolean).join(", ");
}

export function qualificacaoDoContratante(d: ContractData): string {
  // "com endereço" serve a empresa e a pessoa física (o cliente pode ser os dois).
  const sede = onde(d.ctAddress, d.ctCep, d.ctCity, d.ctUf);
  return sede ? `com endereço ${sede}` : "";
}

/** Letras a), b), c)... na ordem, pulando os itens desligados. */
function itens(linhas: (string | false | null | 0 | "")[]): string {
  return linhas.filter((l): l is string => !!l)
    .map((l, i) => `${String.fromCharCode(97 + i)}) ${l}`).join("\n");
}

/* Walter, 30/12/2026: revisão cláusula por cláusula. O que mudou e por quê:
   - As partes são chamadas como no cabeçalho do documento (CONTRATANTE e
     CONTRATADO). O texto antigo dizia "a CONTRATADA", que não existe lá.
   - Quantidade zerada some da lista (antes saía "0 horas de gravações" e
     "Até 0 reuniões"), e singular e plural concordam com o número.
   - O objeto ficou mensurável: saiu o "esses números podem variar".
   - Entraram aprovação como condição pra publicar, rodadas de ajuste, acesso
     às contas sem senha compartilhada, resultado não garantido, verba de
     anúncio paga direto à plataforma, reajuste anual, direitos autorais com
     licença de uso (Lei 9.610/1998), LGPD com papéis, autonomia e força maior.
   - A multa de rescisão antecipada vale pros dois lados e é proporcional ao
     que faltava. Só de um lado, a cláusula é o tipo de coisa que juiz derruba.
   - Correção pelo IPCA no lugar do IGP-M, que oscila demais.
   - Foro sem "renúncia a qualquer outro" e com ressalva do consumidor. */
export function clausulasSocialMedia(d: ContractData, opcoes?: { aceiteEletronico?: boolean }): ClausulaContrato[] {
  const rede = L(d.socialNetwork, "Instagram");
  const valor = `${d.value != null && d.value > 0 ? reaisDoContrato(Math.round(d.value * 100)) : "R$ ____"}${limpo(d.valueExtenso) ? ` (${limpo(d.valueExtenso)})` : ""}`;
  const inicio = dataPorExtenso(d.startDate) || "____ de __________ de ____";
  const posts = inteiro(d.postsPerMonth), carrosseis = inteiro(d.carrosseis), videos = inteiro(d.videos);
  const horas = Number(d.recHours) > 0 ? Number(d.recHours) : 0;
  const reunioes = inteiro(d.meetings);
  const rodadas = inteiro(d.revisionRounds ?? 2);
  const dia = inteiro(d.dueDay) >= 1 && inteiro(d.dueDay) <= 31 ? String(inteiro(d.dueDay)) : "____";
  const multa = Math.min(100, Math.max(0, Number(d.multaPct) || 0));
  const formatos = [
    carrosseis > 0 && plural(carrosseis, "carrossel", "carrosséis"),
    videos > 0 && plural(videos, "vídeo", "vídeos"),
  ].filter(Boolean).join(" e ");
  const representante = [limpo(d.repName), limpo(d.repRole), limpo(d.repEmail) && `e-mail ${limpo(d.repEmail)}`, limpo(d.repPhone) && `telefone ${limpo(d.repPhone)}`]
    .filter(Boolean).join(", ");

  const lista: ClausulaContrato[] = [
    {
      titulo: "Objeto",
      texto: `Este contrato trata da prestação de serviços de gestão da rede social “${rede}” do CONTRATANTE, feita à distância: estratégia, planejamento, criação, publicação e acompanhamento de conteúdo, nos limites da cláusula 2.`,
    },
    {
      titulo: "Serviços incluídos",
      texto: `A gestão da rede social “${rede}” inclui:\n` + itens([
        "Estratégia de conteúdo: planejamento, posicionamento, objetivos e linha editorial;",
        `${posts > 0 ? plural(posts, "publicação", "publicações") : "____ publicações"} por mês${formatos ? `, sendo ${formatos}` : ""}. A divisão entre formatos pode mudar de um mês para o outro por acordo entre as partes, mantido o total;`,
        horas > 0 && `${plural(horas, "hora", "horas")} de gravação por mês, em data combinada com antecedência;`,
        d.reelsEdit && "Edição dos vídeos curtos (reels);",
        reunioes > 0 && `Até ${plural(reunioes, "reunião", "reuniões")} por mês;`,
        d.report && "Relatório de métricas enviado ao fim de cada mês;",
        `Atendimento por WhatsApp, ${semPontoFinal(d.supportHours) || "das 9h às 19h, de segunda a sexta-feira"}.`,
      ]) + "\nO que não está nesta lista (por exemplo: gestão de anúncios pagos, cobertura de eventos, identidade visual e site) não faz parte deste contrato e, se for pedido, é orçado antes de ser feito.",
    },
    {
      titulo: "Aprovação e publicação",
      texto: itens([
        "O CONTRATADO envia cada conteúdo para aprovação pelo menos 3 dias antes da data de publicação, pelo link de aprovação ou por mensagem.",
        "O CONTRATANTE responde em até 2 dias úteis. Nada é publicado sem a aprovação dele. Conteúdo sem resposta a tempo tem a publicação remarcada, sem que isso conte como atraso do CONTRATADO.",
        rodadas > 0
          ? `Cada conteúdo inclui ${plural(rodadas, "rodada", "rodadas")} de ajuste, com todos os pedidos reunidos de uma vez. Ajuste além disso, ou mudança de direção depois de aprovado o planejamento, é orçado antes de ser feito.`
          : "Ajuste em conteúdo já entregue, ou mudança de direção depois de aprovado o planejamento, é orçado antes de ser feito.",
        "Publicação que deixar de sair por falta de material, de informação ou de aprovação do CONTRATANTE não acumula para o mês seguinte nem gera desconto, salvo acordo entre as partes.",
        "As publicações começam em até 15 dias úteis depois da reunião de briefing. Nesse período o CONTRATADO entrega a estratégia, o posicionamento e o calendário para aprovação.",
      ]),
    },
    {
      titulo: "Responsabilidades e acessos",
      texto: itens([
        "O CONTRATANTE fornece a tempo as informações, fotos, vídeos e acessos necessários, e garante que tem direito sobre o que envia (marca, textos, imagens, músicas, depoimentos e imagem de pessoas).",
        "O CONTRATANTE responde pelas informações que fornece e pelo conteúdo que aprova, inclusive preços, promoções, promessas sobre produto ou serviço e as regras de publicidade da sua profissão ou do seu setor.",
        "O CONTRATADO responde pelo que cria: não copia obra de terceiros e usa imagens, fontes e músicas com licença.",
        horas > 0 && "Nas gravações, a autorização de uso de imagem e de voz de quem aparece (equipe, clientes e terceiros) é obtida pelo CONTRATANTE, por escrito.",
        "O acesso às contas é dado por convite ou função da própria plataforma, sem compartilhar senha sempre que ela permitir. Se a senha for necessária, o CONTRATADO a guarda em sigilo e o CONTRATANTE a troca ao fim do contrato. As contas, o nome de usuário, os seguidores e os dados da conta são do CONTRATANTE.",
        "O CONTRATADO não garante resultado de alcance, seguidores, engajamento ou vendas, que dependem das plataformas e de fatores fora do seu controle. A obrigação dele é entregar o que está na cláusula 2, com qualidade e no prazo.",
        "Verba de anúncio e de impulsionamento não faz parte do valor deste contrato. Quando houver, é paga pelo CONTRATANTE direto à plataforma.",
        "O CONTRATADO não responde por bloqueio, queda, mudança de regra ou de algoritmo das plataformas, nem por invasão de conta que não tenha causado.",
      ]),
    },
    {
      titulo: "Valor e pagamento",
      texto: `Pelos serviços, o CONTRATANTE paga ao CONTRATADO ${valor} por mês, com vencimento no dia ${dia} de cada mês.`
        + "\nO atraso gera multa de 2% sobre o valor devido, juros de 1% ao mês, contados por dia, e correção pelo IPCA até o pagamento."
        + "\nCom mais de 10 dias de atraso, o CONTRATADO pode suspender os serviços, depois de avisar por escrito, e os retoma quando o pagamento for regularizado."
        + "\nA cada 12 meses de contrato, o valor é reajustado pela variação do IPCA acumulada no período, ou pelo índice que o substituir."
        + "\nCada parte paga os próprios tributos, e o CONTRATADO emite nota fiscal quando a lei exigir ou quando isso for combinado.",
    },
    {
      titulo: "Prazo e renovação",
      texto: `Este contrato vale por ${L(d.termText)} a contar de ${inicio}.`
        + (d.autoRenew
          ? " Ao fim desse prazo, é renovado automaticamente por períodos iguais, a não ser que uma das partes avise por escrito, com 30 dias de antecedência, que não quer renovar."
          : " Ao fim desse prazo ele termina, e a continuidade depende de novo contrato."),
    },
    {
      titulo: "Rescisão",
      texto: (multa > 0
        ? `Qualquer das partes pode encerrar este contrato antes do fim do prazo, sem precisar de motivo, com aviso por escrito de 30 dias. Nesse caso, quem encerra paga à outra multa de ${String(multa).replace(".", ",")}% das mensalidades que faltavam até o fim do prazo, contadas a partir do fim do aviso.`
          + "\nA multa não é devida quando o encerramento é causado por descumprimento da outra parte que não foi corrigido em 10 dias depois de aviso por escrito."
          + (d.autoRenew ? "\nDepois da primeira renovação, qualquer das partes pode encerrar o contrato com aviso de 30 dias, sem multa." : "")
        : "Qualquer das partes pode encerrar este contrato, sem precisar de motivo e sem multa, com aviso por escrito de 30 dias."
          + "\nDescumprimento que não for corrigido em 10 dias depois de aviso por escrito permite encerrar o contrato de imediato.")
        + "\nEm qualquer caso, o CONTRATANTE paga os serviços prestados até a data do encerramento, e o CONTRATADO entrega os conteúdos já aprovados e pagos e deixa os acessos às contas em até 5 dias úteis.",
    },
    {
      titulo: "Direitos autorais e uso do conteúdo",
      texto: "Os conteúdos criados pelo CONTRATADO são obras protegidas pela Lei 9.610/1998. Com o pagamento de cada mês, o CONTRATANTE recebe licença para usar os conteúdos finais daquele mês, aprovados e pagos, nos seus canais digitais e materiais de divulgação, no Brasil e no exterior, sem limite de tempo, inclusive depois do fim do contrato."
        + "\nOs arquivos abertos e editáveis não fazem parte da entrega e podem ser negociados à parte."
        + "\nImagens, fontes, músicas e modelos de banco seguem a licença de quem os fornece."
        + "\nO CONTRATADO pode usar ferramentas de inteligência artificial como apoio e responde pelo que entrega do mesmo jeito. Imagem ou voz de pessoa real só é criada ou alterada por inteligência artificial com autorização por escrito dessa pessoa."
        + "\nO CONTRATADO pode mostrar os conteúdos já publicados no próprio portfólio, salvo aviso contrário por escrito do CONTRATANTE.",
    },
    {
      titulo: "Sigilo e dados pessoais",
      texto: "As partes mantêm em sigilo as informações que receberem uma da outra por causa deste contrato (estratégia, lançamentos, valores, acessos e dados de clientes), durante o contrato e por 2 anos depois dele, e não as passam a terceiros sem autorização por escrito. Não é sigilosa a informação que já é pública ou que a lei mandar revelar."
        + "\nQuanto aos dados pessoais (Lei 13.709/2018, LGPD), o CONTRATANTE é o controlador dos dados de seus clientes, seguidores e equipe, e o CONTRATADO é o operador: trata esses dados só para prestar os serviços deste contrato, seguindo as orientações do CONTRATANTE, guarda com cuidado, avisa assim que souber de um vazamento e apaga ou devolve os dados ao fim do contrato, salvo o que a lei mandar guardar.",
    },
    {
      titulo: "Autonomia",
      texto: "Este é um contrato de prestação de serviços entre partes independentes. Não cria vínculo de emprego, sociedade nem exclusividade: o CONTRATADO organiza o próprio trabalho, sem subordinação e sem controle de jornada, pode atender outros clientes e pode contar com equipe e parceiros sob sua responsabilidade.",
    },
    {
      titulo: "Comunicação e representante",
      texto: (representante
        ? `Para comunicação e aprovação, o CONTRATANTE indica como representante ${representante}. O que essa pessoa aprovar vale como aprovação do CONTRATANTE, e a troca de representante é avisada por escrito com 2 dias úteis de antecedência.`
        : "As comunicações e aprovações são feitas pelo próprio CONTRATANTE. Se ele indicar outra pessoa para aprovar, avisa por escrito.")
        + " Mensagens por e-mail, por aplicativo de mensagem ou pelo link de aprovação valem como comunicação por escrito.",
    },
    {
      titulo: "Disposições gerais",
      texto: "Nenhuma das partes responde por atraso causado por fato fora do seu controle, como doença, falta de energia ou de internet, queda de plataforma ou outro caso de força maior, desde que avise a outra assim que possível. Nesse caso o prazo é adiado pelo tempo do impedimento."
        + "\nMudança no que foi combinado só vale por escrito, aceita pelas duas partes. Se uma cláusula for considerada inválida, as outras continuam valendo.",
    },
    {
      titulo: "Foro",
      // Cliente da social mídia costuma ser empresa, mas pode ser pessoa física
      // (marca pessoal): a ressalva do consumidor fica sempre.
      texto: textoForo([limpo(d.foroCity), limpo(d.foroUf).toUpperCase()].filter(Boolean).join("/"), true),
    },
  ];
  if (opcoes?.aceiteEletronico) {
    lista.push({
      titulo: "Aceite eletrônico",
      texto: `${TEXTO_ACEITE_ELETRONICO} O Cria é a ferramenta em que este contrato fica registrado: não é parte dele, não recebe os pagamentos e não responde pelo serviço.`,
    });
  }
  return lista;
}

/** O contrato da social mídia como documento do motor comum. */
export function montarContratoSocialMedia(d: ContractData, opcoes?: { aceiteEletronico?: boolean }): DocumentoContrato {
  const c = d.company ?? {};
  const data = dataPorExtenso(d.signDate) || "____ de __________ de ____";
  return {
    titulo: "CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE GESTÃO DE REDES SOCIAIS",
    partes: {
      // Na social mídia quem presta o serviço é a agência (CONTRATADO) e o
      // cliente é o CONTRATANTE.
      contratante: { nome: d.ctName.trim(), documento: d.ctDoc.trim() || null, qualificacao: qualificacaoDoContratante(d) || null },
      contratado: { nome: (c.legalName ?? "").trim(), documento: (c.document ?? "").trim() || null, qualificacao: qualificacaoDaContratada(c) || null },
    },
    clausulas: clausulasSocialMedia(d, opcoes),
    local_data: `${limpo(d.signCity) ? `${limpo(d.signCity)}, ` : ""}${data}.`,
  };
}
