import { describe, expect, it } from "vitest";
import { temLacuna, textoCanonico, type DocumentoContrato, type RegraRodadas } from "@/lib/contratoModelos";
import { numeroDoExtra } from "@/lib/contratoAjusteExtra";
import {
  AVISO_MODELO, TRAVA_PARCEIRO_PRO_LIGADA, chaveDoModelo, clausulasDoPrestador, funcaoDoPapel, montarContratoPrestador,
  podeEditarClausulas, podeUsarLogoPropria, relacaoDaOrigem, textoForo, variaveisIniciais,
  type FormaPagamento, type FuncaoPrestador, type RelacaoPrestador, type VariaveisPrestador,
} from "@/lib/contratoPrestador";
import { MODELO_SOCIAL_MEDIA, clausulasSocialMedia, montarContratoSocialMedia, type ContractData } from "@/lib/contratoSocialMedia";

const FUNCOES: FuncaoPrestador[] = ["designer", "editor_video", "filmmaker"];
const RELACOES: RelacaoPrestador[] = ["agencia", "proposta", "cliente_proprio"];
const PAGAMENTOS: FormaPagamento[] = ["na_entrega", "sinal", "parcelas", "antecipado"];

const base = (funcao: FuncaoPrestador, relacao: RelacaoPrestador = "agencia") => ({
  ...variaveisIniciais({
    funcao, relacao,
    contratante: { nome: "Agência Ação" },
    contratado: { nome: "João Conceição" },
    escopo: "4 peças para o lançamento",
    prazo: "2027-01-15",
    valor_centavos: 80000,
    foro: "Campo Grande/MS",
  }),
  entregaveis: "4 artes em PNG",
  local_gravacao: "Estúdio da marca",
});

/** Só o obrigatório do formulário (nomes, o que será feito, valor) e o prazo.
 *  Todo o resto vazio, zerado ou nulo. */
const soObrigatorio = (funcao: FuncaoPrestador, relacao: RelacaoPrestador, pagamento: FormaPagamento): VariaveisPrestador => ({
  funcao, relacao, pagamento,
  contratante: { nome: "Maria Souza", documento: null, qualificacao: null },
  contratado: { nome: "João Conceição", documento: "", qualificacao: "" },
  cliente_final: null, escopo: "Vídeo de lançamento.", entregaveis: "", prazo: "2027-02-01", valor_centavos: 100000,
  sinal_pct: null, parcelas: null, chave_pix: "  ", vence_em_dias: null,
  rodadas_incluidas: 0, ajuste_extra_centavos: null, brutos_inclusos: false, uso: "", portfolio: false,
  data_gravacao: null, local_gravacao: "", horas_gravacao: null, foro: null,
});

const SM: ContractData = {
  company: { legalName: "Estúdio Sol Ltda", document: "11.222.333/0001-81", personType: "pj" },
  socialNetwork: "Instagram",
  ctName: "Café Aroma", ctDoc: "", ctAddress: "", ctCep: "", ctCity: "", ctUf: "",
  postsPerMonth: 12, carrosseis: 4, videos: 4, recHours: 2, reelsEdit: true, meetings: 1, report: true, supportHours: "9h às 18h",
  value: 1500, valueExtenso: "", dueDay: 10,
  termText: "6 meses", startDate: "2027-01-05", autoRenew: true, multaPct: 20,
  foroCity: "Campo Grande", foroUf: "MS",
  repName: "", repRole: "", repEmail: "", repPhone: "",
  signCity: "Campo Grande", signDate: "2027-01-05", witness1: "", witness2: "",
};

/** Social mídia só com o essencial: tudo que é opcional vazio ou zerado. */
const SM_MINIMO: ContractData = {
  ...SM,
  company: { legalName: "Ana Lima", personType: "pf" },
  socialNetwork: "", carrosseis: 0, videos: 0, recHours: 0, reelsEdit: false, meetings: 0, report: false, supportHours: "",
  revisionRounds: 0, multaPct: 0, autoRenew: false, foroCity: "", foroUf: "", signCity: "",
};

/** Sinais de frase montada com variável vazia. Devolve o que achou (vazio = texto limpo). */
function frasesQuebradas(texto: string): string[] {
  const sinais: [string, RegExp][] = [
    ["dinheiro sem número", /R\$\s*([,.;:)]|$)/m],
    ["dois espaços", / {2,}/],
    ["espaço antes de pontuação", / [,.;:!?)]/],
    ["parênteses vazios", /\(\s*\)/],
    ["valor técnico vazando", /undefined|null|NaN|\[object/],
    ["pontuação em dobro", /\.\.|,,|;;|,\.|;\.|:\.|\.,|:,/],
    ["quantidade vazia", /\b(até|mais de|menos de)\s+(dias?|horas?|rodadas?|parcelas?)\b/i],
    ["quantidade zerada", /(^|[^\d,.])0 (horas?|reuni|rodadas?|carross|vídeos?|publica|dias?|parcelas?)/im],
    ["preposição solta", /\b(de|em|até|na|no|para)\s*[.,;:]/i],
    ["linha vazia", /\n[ \t]*\n[ \t]*\n/],
    ["cláusula sem texto", /\n\d+\. [^\n]+\n?$/],
  ];
  return sinais.filter(([, re]) => re.test(texto)).map(([nome]) => nome);
}

/** Todos os modelos, cada um com tudo preenchido e com os opcionais vazios. */
const TODOS: [string, DocumentoContrato][] = [
  ...FUNCOES.flatMap((f) => RELACOES.flatMap((r) => [
    [`${f} com ${r}, completo`, montarContratoPrestador({ ...base(f, r), cliente_final: "Vetor", chave_pix: "joao@exemplo.com", data_gravacao: "2027-01-10" })] as [string, DocumentoContrato],
    ...PAGAMENTOS.map((p) => [`${f} com ${r}, opcionais vazios, ${p}`, montarContratoPrestador(soObrigatorio(f, r, p))] as [string, DocumentoContrato]),
  ])),
  ["social mídia, completo", montarContratoSocialMedia({ ...SM, repName: "Carla", repRole: "Sócia", repEmail: "carla@exemplo.com", repPhone: "(67) 99999-0000", ctAddress: "Rua A, 10", ctCep: "79000-000", ctCity: "Campo Grande", ctUf: "ms" }, { aceiteEletronico: true })],
  ["social mídia, opcionais vazios, por link", montarContratoSocialMedia(SM_MINIMO, { aceiteEletronico: true })],
  ["social mídia, opcionais vazios, em papel", montarContratoSocialMedia(SM_MINIMO)],
];

describe("todos os modelos (revisão de 30/12/2026)", () => {
  it("o detector de frase quebrada pega o que tem que pegar", () => {
    expect(frasesQuebradas("O valor é de R$ , pago no prazo de  dias.")).toEqual(["dinheiro sem número", "dois espaços", "espaço antes de pontuação"]);
    expect(frasesQuebradas("Entrega em até dias. Foro de .")).toEqual(["espaço antes de pontuação", "quantidade vazia", "preposição solta"]);
    expect(frasesQuebradas("Inclui 0 horas de gravação e undefined.")).toEqual(["valor técnico vazando", "quantidade zerada"]);
    expect(frasesQuebradas("Texto inteiro, com 10 horas e R$ 50,00.")).toEqual([]);
  });

  it.each(TODOS)("%s: sem travessão e sem frase quebrada", (_nome, doc) => {
    const texto = textoCanonico(doc);
    expect(texto).not.toContain("\u2014");
    expect(frasesQuebradas(texto)).toEqual([]);
    for (const c of doc.clausulas) {
      expect(c.titulo.trim()).not.toBe("");
      expect(c.texto.trim().length).toBeGreaterThan(40);
    }
  });

  it.each(TODOS.filter(([nome]) => nome.includes("opcionais vazios")))("%s: opcional vazio não vira lacuna", (_nome, doc) => {
    expect(temLacuna(doc)).toBe(false);
    expect(textoCanonico(doc)).not.toMatch(/_{2,}/);
  });

  it.each(TODOS.filter(([nome]) => !nome.includes("em papel")))("%s: tem as cláusulas essenciais", (_nome, doc) => {
    const titulos = doc.clausulas.map((c) => c.titulo).join(" | ");
    const texto = textoCanonico(doc);
    expect(titulos).toMatch(/objeto|o que será feito/i);
    expect(titulos).toMatch(/valor e pagamento/i);
    expect(titulos).toMatch(/prazo/i);
    expect(titulos).toMatch(/direitos autorais/i);
    expect(titulos).toMatch(/rescisão|cancelamento/i);
    expect(titulos).toMatch(/dados pessoais/i);
    expect(titulos).toMatch(/foro/i);
    expect(titulos).toMatch(/aceite eletrônico/i);
    // Direitos autorais, LGPD com papéis e aceite com a base legal.
    expect(texto).toContain("Lei 9.610/1998");
    expect(texto).toContain("Lei 13.709/2018");
    expect(texto).toMatch(/controlador/);
    expect(texto).toMatch(/operador/);
    expect(texto).toContain("Medida Provisória 2.200-2/2001");
    expect(texto).toContain("Lei 14.063/2020");
    expect(texto).toMatch(/SHA-256/);
    // Atraso dentro do razoável, sem vínculo e sem promessa de resultado.
    expect(texto).toMatch(/multa de 2%/);
    expect(texto).toMatch(/juros de 1% ao mês/);
    expect(texto).toMatch(/IPCA/);
    expect(texto).toMatch(/vínculo de emprego/);
    expect(texto).toMatch(/não garante resultado/);
    expect(texto).toMatch(/força maior/);
    expect(texto).toMatch(/inteligência artificial/);
    expect(texto).toMatch(/sem compartilhar senha/);
  });

  it("o texto chama as partes como o cabeçalho do documento (CONTRATANTE e CONTRATADO)", () => {
    for (const [, doc] of TODOS) expect(textoCanonico(doc)).not.toMatch(/CONTRATADA\b/);
  });

  it("sem o essencial (o que será feito, prazo, valor) a lacuna fica visível", () => {
    const v = variaveisIniciais({ funcao: "designer", contratante: { nome: "A" }, contratado: { nome: "B" } });
    expect(temLacuna(montarContratoPrestador(v))).toBe(true);
    expect(temLacuna(montarContratoPrestador(base("designer")))).toBe(false);
    expect(temLacuna(montarContratoSocialMedia({ ...SM, value: null }))).toBe(true);
    expect(temLacuna(montarContratoSocialMedia({ ...SM, termText: "" }))).toBe(true);
    expect(temLacuna(montarContratoSocialMedia({ ...SM, postsPerMonth: 0 }))).toBe(true);
    expect(temLacuna(montarContratoSocialMedia({ ...SM, dueDay: 0 }))).toBe(true);
    expect(temLacuna(montarContratoSocialMedia(SM))).toBe(false);
  });
});

describe("modelos do prestador", () => {
  const clausula = (v: VariaveisPrestador, re: RegExp) => clausulasDoPrestador(v).find((c) => re.test(c.titulo))!.texto;

  it.each(FUNCOES)("%s: cobre os pontos combinados", (funcao) => {
    const doc = montarContratoPrestador(base(funcao));
    const texto = textoCanonico(doc);
    expect(doc.clausulas.length).toBeGreaterThanOrEqual(13);
    expect(texto).toContain("Agência Ação");
    expect(texto).toContain("João Conceição");
    expect(texto).toContain("4 peças para o lançamento");
    expect(texto).toContain("15 de janeiro de 2027");
    expect(texto).toContain("R$ 800,00");
    for (const assunto of [/ajuste/i, /direito/i, /sigilo|confidenc/i, /atraso/i, /cancel/i, /pix/i]) expect(texto).toMatch(assunto);
  });

  it("filmmaker fala de gravação, remarcação, material bruto, imagem e voz; designer fala de arquivo de origem", () => {
    const filme = textoCanonico(montarContratoPrestador(base("filmmaker")));
    expect(filme).toMatch(/remarca/i);
    expect(filme).toMatch(/bruto/i);
    expect(filme).toMatch(/grava/i);
    expect(filme).toMatch(/uso de imagem e de voz/);
    expect(filme).toMatch(/Criança ou adolescente/);
    const design = textoCanonico(montarContratoPrestador(base("designer")));
    expect(design).toMatch(/arquivos? (de origem|abertos e edit[aá]ve)/i);
    expect(design).not.toMatch(/Imagem, voz e local/);
    // Concordância do arquivo de origem em cada função (o v1 dizia "Os material bruto").
    expect(filme).toContain("O material bruto de câmera (todos os takes, sem edição nem cor) não faz parte do preço e pode ser comprado à parte");
    expect(design).toContain("Os arquivos abertos e editáveis (PSD, AI, Figma, Canva e afins) não fazem parte do preço e podem ser comprados à parte");
    const comBrutos = textoCanonico(montarContratoPrestador({ ...base("filmmaker"), brutos_inclusos: true }));
    expect(comBrutos).toContain("o CONTRATADO entrega o material bruto de câmera (todos os takes, sem edição nem cor) depois do pagamento integral");
  });

  it("gravação sem data, local ou horas não deixa buraco: diz que será combinado", () => {
    const v = { ...base("filmmaker"), data_gravacao: null, local_gravacao: null, horas_gravacao: null };
    expect(clausula(v, /o que será feito/i)).toContain("A data, o local e a duração da gravação são combinados por escrito entre as partes.");
    const so = { ...v, horas_gravacao: 1 };
    expect(clausula(so, /o que será feito/i)).toContain("A gravação acontece com duração de até 1 hora.");
    const tudo = { ...v, data_gravacao: "2027-01-10", local_gravacao: "Estúdio da marca.", horas_gravacao: 2.5 };
    expect(clausula(tudo, /o que será feito/i)).toContain("A gravação acontece no dia 10 de janeiro de 2027, em Estúdio da marca, com duração de até 2,5 horas.");
  });

  it("entregas digitadas uma por linha viram texto corrido, sem ponto em dobro", () => {
    const v = { ...base("designer"), escopo: "8 artes de feed.", entregaveis: "8 artes em PNG.\n2 carrosséis;\n" };
    const t = clausula(v, /o que será feito/i);
    expect(t).toContain(": 8 artes de feed. ");
    expect(t).toContain("Entregas combinadas: 8 artes em PNG; 2 carrosséis.");
  });

  /* O contrato tem que contar a mesma história do produto (contratoAjusteExtra.ts
     e o gatilho do banco): a rodada N+1 é o ajuste extra 1. */
  it("ajuste extra na peça de agência: bate com a conta do Cria", () => {
    const v = { ...base("editor_video", "agencia"), rodadas_incluidas: 2, ajuste_extra_centavos: 4500 };
    const t = clausula(v, /ajuste/i);
    expect(t).toContain("O valor inclui 2 rodadas de ajuste.");
    expect(t).toContain("A partir da 3ª rodada, cada pedido de ajuste soma R$ 45,00 ao valor desta peça.");
    expect(t).toMatch(/antes de pedir, o CONTRATANTE vê o valor e confirma/);
    expect(t).toMatch(/o CONTRATADO é avisado na hora/);
    expect(t).toMatch(/dispensada, com o motivo registrado/);
    expect(t).toMatch(/depois do aceite deste contrato/);
    const regra: RegraRodadas = { rodadas_incluidas: v.rodadas_incluidas, ajuste_extra_centavos: v.ajuste_extra_centavos, revisoes_base: 0 };
    expect(numeroDoExtra(2, regra)).toBe(0);
    expect(numeroDoExtra(3, regra)).toBe(1);
  });

  it("sem rodada incluída, o primeiro ajuste já é extra (no texto e na conta)", () => {
    const v = { ...base("designer", "agencia"), rodadas_incluidas: 0, ajuste_extra_centavos: 3000 };
    const t = clausula(v, /ajuste/i);
    expect(t).toContain("O valor não inclui rodada de ajuste.");
    expect(t).toContain("A partir da 1ª rodada, cada pedido de ajuste soma R$ 30,00");
    expect(numeroDoExtra(1, { rodadas_incluidas: 0, ajuste_extra_centavos: 3000, revisoes_base: 0 })).toBe(1);
  });

  it("fora da peça de agência o contrato não promete soma automática pelo Cria", () => {
    for (const relacao of ["proposta", "cliente_proprio"] as const) {
      const t = clausula({ ...base("designer", relacao), rodadas_incluidas: 1, ajuste_extra_centavos: 5000 }, /ajuste/i);
      expect(t).toContain("O valor inclui 1 rodada de ajuste.");
      expect(t).toContain("A partir da 2ª rodada, cada pedido de ajuste custa R$ 50,00.");
      expect(t).not.toMatch(/pelo Cria|soma R\$/);
    }
  });

  it("sem preço de ajuste extra, nada é somado: o ajuste é orçado antes", () => {
    const t = clausula({ ...base("designer"), rodadas_incluidas: 2, ajuste_extra_centavos: null }, /ajuste/i);
    expect(t).toContain("Rodada além das incluídas é orçada e aprovada pelo CONTRATANTE antes de ser feita.");
    expect(t).not.toMatch(/soma|custa/);
  });

  it("sugere o ajuste extra em 20% do valor, com piso de R$ 20", () => {
    expect(base("designer").ajuste_extra_centavos).toBe(16000);
    expect(variaveisIniciais({ funcao: "designer", contratante: { nome: "A" }, contratado: { nome: "B" }, valor_centavos: 5000 }).ajuste_extra_centavos).toBe(2000);
  });

  it("sinal e parcelas mudam a cláusula de pagamento", () => {
    const pagamento = (v: VariaveisPrestador) => clausulasDoPrestador(v).find((c) => /pagamento/i.test(c.titulo) && !/atraso/i.test(c.titulo))!.texto;
    const sinal = pagamento({ ...base("designer"), pagamento: "sinal", sinal_pct: 30 });
    expect(sinal).toContain("sinal de 30% (R$ 240,00)");
    expect(sinal).toContain("o saldo de R$ 560,00");
    expect(pagamento({ ...base("designer"), pagamento: "parcelas", parcelas: 4 })).toContain("em 4 parcelas iguais de R$ 200,00");
    expect(pagamento({ ...base("designer"), pagamento: "na_entrega", vence_em_dias: 1 })).toContain("em até 1 dia corrido depois da entrega");
    expect(pagamento({ ...base("designer"), pagamento: "na_entrega", vence_em_dias: 0 })).toContain("no dia da entrega");
    expect(pagamento({ ...base("designer"), chave_pix: " 11999990000 " })).toContain("O pagamento é feito por Pix, na chave 11999990000.");
    expect(pagamento(base("designer"))).toContain("O pagamento é feito por Pix, em chave informada pelo CONTRATADO.");
  });

  it("parcelas somam o valor total: a sobra da divisão vai na primeira", () => {
    const t = clausulasDoPrestador({ ...base("designer"), valor_centavos: 10000, pagamento: "parcelas", parcelas: 3 })
      .find((c) => c.titulo === "Valor e pagamento")!.texto;
    expect(t).toContain("em 3 parcelas, a primeira de R$ 33,34 e as demais de R$ 33,33");
  });

  it("cancelamento com o trabalho em andamento: o já feito e metade do que faltava", () => {
    const t = clausula(base("designer"), /^cancelamento/i);
    expect(t).toContain("paga a parte já feita e metade do valor da parte que faltava");
    expect(t).not.toMatch(/mínimo de 50%/);
  });

  it("licença de uso: a agência pode repassar ao cliente final; uso vazio cai no padrão da função", () => {
    const agencia = clausula({ ...base("designer", "agencia"), cliente_final: "Vetor" }, /direitos/i);
    expect(agencia).toContain("O CONTRATANTE pode repassar essa licença ao cliente para quem o trabalho é feito (Vetor).");
    expect(clausula(base("designer", "cliente_proprio"), /direitos/i)).not.toMatch(/repassar/);
    expect(clausula({ ...base("editor_video"), uso: " " }, /direitos/i)).toContain("em redes sociais da marca, em publicações orgânicas, no Brasil");
    expect(clausula({ ...base("designer"), portfolio: false }, /direitos/i)).toContain("não divulga o trabalho no próprio portfólio");
  });

  it("foro: cidade informada, domicílio do contratado quando vazio e ressalva do consumidor", () => {
    expect(textoForo("Campo Grande/MS.", false)).toBe("Fica eleito o foro de Campo Grande/MS para resolver qualquer questão deste contrato.");
    expect(textoForo("", false)).toBe("As questões deste contrato são resolvidas no foro do domicílio do CONTRATADO.");
    expect(textoForo("Dourados/MS", true)).toMatch(/Código de Defesa do Consumidor.*domicílio dele.*7 dias/);
    // Agência contratando prestador não é relação de consumo; cliente próprio e proposta podem ser.
    expect(clausula(base("designer", "agencia"), /foro/i)).not.toMatch(/consumidor/);
    expect(clausula(base("designer", "cliente_proprio"), /foro/i)).toMatch(/consumidor/);
    expect(clausula(base("designer", "proposta"), /foro/i)).toMatch(/consumidor/);
  });

  it("chave do modelo, papel do vínculo e relação pela origem", () => {
    expect(chaveDoModelo("filmmaker")).toBe("prestador_filmmaker_v2");
    expect(funcaoDoPapel("editor_video")).toBe("editor_video");
    expect(funcaoDoPapel("filmmaker")).toBe("filmmaker");
    expect(funcaoDoPapel("social_media")).toBe("designer");
    expect(funcaoDoPapel(null)).toBe("designer");
    expect(relacaoDaOrigem("demanda")).toBe("agencia");
    expect(relacaoDaOrigem("proposta")).toBe("proposta");
    expect(relacaoDaOrigem("avulso")).toBe("cliente_proprio");
    expect(relacaoDaOrigem(null)).toBe("cliente_proprio");
  });

  // Walter, 31/12/2026: "trava para o modelo do parceiro pro somente".
  it("trava do Parceiro Pro ligada: só o Pro edita cláusula e usa a própria logo", () => {
    expect(TRAVA_PARCEIRO_PRO_LIGADA).toBe(true);
    expect(podeEditarClausulas(false)).toBe(false);
    expect(podeUsarLogoPropria(false)).toBe(false);
    expect(podeEditarClausulas(true)).toBe(true);
    expect(podeUsarLogoPropria(true)).toBe(true);
  });

  it("aviso de modelo fala em advogado e não tem travessão", () => {
    expect(AVISO_MODELO).toMatch(/advogad/i);
    expect(AVISO_MODELO).not.toContain("\u2014");
  });
});

describe("modelo da social mídia", () => {
  const clausula = (d: ContractData, re: RegExp) => clausulasSocialMedia(d).find((c) => re.test(c.titulo))!.texto;

  it("valor sai em reais formatados (antes saía R$ 1500)", () => {
    const texto = textoCanonico(montarContratoSocialMedia(SM));
    expect(texto).toContain("R$ 1.500,00 por mês, com vencimento no dia 10 de cada mês");
    expect(texto).not.toContain("R$ 1500");
    expect(texto).toContain("Café Aroma");
  });

  it("aceite eletrônico acrescenta a cláusula própria", () => {
    const papel = montarContratoSocialMedia(SM);
    const link = montarContratoSocialMedia(SM, { aceiteEletronico: true });
    expect(link.clausulas.length).toBe(papel.clausulas.length + 1);
    expect(textoCanonico(link)).toMatch(/aceite eletr[oô]nico/i);
    expect(textoCanonico(papel)).not.toMatch(/2\.200-2/);
    expect(MODELO_SOCIAL_MEDIA).toBe("social_media_v2");
  });

  it("serviços: quantidade concorda com o número e item zerado some da lista", () => {
    const t = clausula(SM, /serviços/i);
    expect(t).toContain("12 publicações por mês, sendo 4 carrosséis e 4 vídeos.");
    expect(t).toContain("2 horas de gravação por mês");
    expect(t).toContain("Até 1 reunião por mês;");
    expect(t).not.toMatch(/podem variar/);
    const um = clausula({ ...SM, postsPerMonth: 1, carrosseis: 1, videos: 0, recHours: 1 }, /serviços/i);
    expect(um).toContain("1 publicação por mês, sendo 1 carrossel.");
    expect(um).toContain("1 hora de gravação por mês");
    const minimo = clausula(SM_MINIMO, /serviços/i);
    expect(minimo).not.toMatch(/gravação|reuni|Relatório|reels/);
    // As letras seguem na ordem mesmo com item pulado.
    expect(minimo).toMatch(/a\) Estratégia[^\n]*\nb\) 12 publicações[^\n]*\nc\) Atendimento por WhatsApp, das 9h às 19h/);
  });

  it("aprovação é condição pra publicar, e as rodadas de ajuste entram com o número combinado", () => {
    const t = clausula({ ...SM, revisionRounds: 1 }, /aprovação/i);
    expect(t).toContain("Nada é publicado sem a aprovação dele.");
    expect(t).toContain("Cada conteúdo inclui 1 rodada de ajuste");
    expect(clausula(SM, /aprovação/i)).toContain("Cada conteúdo inclui 2 rodadas de ajuste");
    expect(clausula({ ...SM, revisionRounds: 0 }, /aprovação/i)).not.toMatch(/rodada/);
  });

  it("acessos, resultado e verba de anúncio", () => {
    const t = clausula(SM, /responsabilidades/i);
    expect(t).toMatch(/sem compartilhar senha/);
    expect(t).toMatch(/seguidores e os dados da conta são do CONTRATANTE/);
    expect(t).toMatch(/não garante resultado de alcance, seguidores, engajamento ou vendas/);
    expect(t).toMatch(/paga pelo CONTRATANTE direto à plataforma/);
    // Só fala de autorização de imagem em gravação quando há gravação no escopo.
    expect(t).toMatch(/Nas gravações/);
    expect(clausula({ ...SM, recHours: 0 }, /responsabilidades/i)).not.toMatch(/Nas gravações/);
  });

  it("pagamento: atraso razoável e reajuste anual pelo IPCA", () => {
    const t = clausula(SM, /valor e pagamento/i);
    expect(t).toMatch(/multa de 2% sobre o valor devido, juros de 1% ao mês, contados por dia, e correção pelo IPCA/);
    expect(t).toMatch(/A cada 12 meses de contrato, o valor é reajustado pela variação do IPCA/);
    expect(t).not.toMatch(/IGP/);
  });

  it("prazo e renovação: automática avisa como sair; sem renovação, termina", () => {
    expect(clausula(SM, /prazo/i)).toBe("Este contrato vale por 6 meses a contar de 5 de janeiro de 2027. Ao fim desse prazo, é renovado automaticamente por períodos iguais, a não ser que uma das partes avise por escrito, com 30 dias de antecedência, que não quer renovar.");
    expect(clausula({ ...SM, autoRenew: false }, /prazo/i)).toMatch(/ele termina, e a continuidade depende de novo contrato\.$/);
  });

  it("rescisão: multa proporcional e igual pros dois lados; sem multa quando zerada", () => {
    const t = clausula(SM, /rescisão/i);
    expect(t).toContain("quem encerra paga à outra multa de 20% das mensalidades que faltavam até o fim do prazo");
    expect(t).toMatch(/aviso por escrito de 30 dias/);
    expect(t).toMatch(/Depois da primeira renovação/);
    expect(t).toMatch(/paga os serviços prestados até a data do encerramento/);
    const semMulta = clausula({ ...SM, multaPct: 0 }, /rescisão/i);
    expect(semMulta).toMatch(/sem precisar de motivo e sem multa/);
    expect(semMulta).not.toMatch(/multa de/);
    expect(clausula({ ...SM, autoRenew: false }, /rescisão/i)).not.toMatch(/renovação/);
    // Cláusula penal não passa do que faltava receber (art. 412 do Código Civil).
    expect(clausula({ ...SM, multaPct: 300 }, /rescisão/i)).toContain("multa de 100% das mensalidades");
  });

  it("representante: com dados entra por inteiro; sem dados, o próprio cliente aprova", () => {
    expect(clausula({ ...SM, repName: "Carla", repRole: "Sócia", repEmail: "c@exemplo.com", repPhone: "" }, /representante/i))
      .toContain("indica como representante Carla, Sócia, e-mail c@exemplo.com. O que essa pessoa aprovar");
    expect(clausula(SM, /representante/i)).toMatch(/^As comunicações e aprovações são feitas pelo próprio CONTRATANTE\./);
  });

  it("qualificação das partes só traz o que foi preenchido", () => {
    const vazio = montarContratoSocialMedia(SM);
    expect(vazio.partes.contratante.qualificacao).toBeNull();
    expect(vazio.partes.contratado.qualificacao).toBe("pessoa jurídica de direito privado");
    expect(textoCanonico(vazio)).toContain("CONTRATANTE: Café Aroma\nCONTRATADO: Estúdio Sol Ltda (11.222.333/0001-81), pessoa jurídica de direito privado\n");
    const cheio = montarContratoSocialMedia({
      ...SM, ctDoc: "529.982.247-25", ctAddress: "Rua das Flores, 10", ctCep: "79000-000", ctCity: "Campo Grande", ctUf: "ms",
      company: { ...SM.company, address: "Av. Central, 200.", city: "Dourados", uf: "MS", repName: "Ana Lima", repCpf: "111.444.777-35" },
    });
    expect(cheio.partes.contratante.qualificacao).toBe("com endereço na Rua das Flores, 10, CEP 79000-000, Campo Grande/MS");
    expect(cheio.partes.contratado.qualificacao).toBe("pessoa jurídica de direito privado, com sede na Av. Central, 200, Dourados/MS, neste ato representada por Ana Lima, inscrito(a) no CPF sob nº 111.444.777-35");
    const pf = montarContratoSocialMedia({ ...SM, ctCity: "Bonito", company: { legalName: "Ana Lima", personType: "pf", city: "Campo Grande", uf: "MS" } });
    expect(pf.partes.contratado.qualificacao).toBe("residente e domiciliado(a) em Campo Grande/MS");
    expect(pf.partes.contratante.qualificacao).toBe("com endereço em Bonito");
    expect(montarContratoSocialMedia(SM_MINIMO).partes.contratado.qualificacao).toBeNull();
  });

  it("foro e rodapé sem cidade não deixam buraco", () => {
    expect(clausula(SM, /foro/i)).toMatch(/^Fica eleito o foro de Campo Grande\/MS para resolver/);
    expect(clausula(SM, /foro/i)).not.toMatch(/renúncia/);
    expect(clausula(SM_MINIMO, /foro/i)).toMatch(/^As questões deste contrato são resolvidas no foro do domicílio do CONTRATADO\./);
    expect(montarContratoSocialMedia(SM).local_data).toBe("Campo Grande, 5 de janeiro de 2027.");
    expect(montarContratoSocialMedia(SM_MINIMO).local_data).toBe("5 de janeiro de 2027.");
  });
});
