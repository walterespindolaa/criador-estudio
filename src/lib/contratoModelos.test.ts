import { describe, expect, it } from "vitest";
import {
  dataPorExtenso, documentoValido, formatarDocumento, fraseDasRodadas, hashCurto, hashDoDocumento, hashDoTexto,
  lacunas, mascararDocumento, normalizarDocumento, podeEditarConteudo, preencher, proximoStatus, reaisDoContrato,
  situacaoDasRodadas, statusVisivel, temLacuna, textoCanonico,
  type DocumentoContrato, type StatusContrato,
} from "@/lib/contratoModelos";

const DOC: DocumentoContrato = {
  titulo: "CONTRATO DE TESTE",
  partes: {
    contratante: { nome: "Agência Ação", documento: "12.345.678/0001-95", qualificacao: "com sede em São Paulo/SP" },
    contratado: { nome: "João Conceição", documento: null },
  },
  clausulas: [
    { titulo: "O que será feito", texto: "Edição de 4 vídeos.\nEntrega em MP4." },
    { titulo: "Rodadas de ajuste", texto: "O valor inclui 2 rodadas. Cada extra custa R$ 50,00." },
  ],
};

describe("texto canônico e código de integridade", () => {
  it("monta o texto na ordem: título, partes, cláusulas numeradas", () => {
    expect(textoCanonico(DOC)).toBe(
      "CONTRATO DE TESTE\n\n" +
      "CONTRATANTE: Agência Ação (12.345.678/0001-95), com sede em São Paulo/SP\n" +
      "CONTRATADO: João Conceição\n" +
      "\n1. O que será feito\nEdição de 4 vídeos.\nEntrega em MP4." +
      "\n2. Rodadas de ajuste\nO valor inclui 2 rodadas. Cada extra custa R$ 50,00.",
    );
  });

  it("SHA-256 conhecido (vetor padrão) e o do documento de teste, igual ao que o banco calcula", async () => {
    expect(await hashDoTexto("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    // Mesmo valor conferido no Postgres com o corpo de public.contrato_texto + digest (29/12/2026).
    expect(await hashDoDocumento(DOC)).toBe(HASH_DO_DOC);
  });

  it("qualquer mudança no texto muda o código; logo e data do rodapé não mudam", async () => {
    const base = await hashDoDocumento(DOC);
    const mexido = { ...DOC, clausulas: [DOC.clausulas[0], { ...DOC.clausulas[1], texto: DOC.clausulas[1].texto.replace("2 rodadas", "3 rodadas") }] };
    expect(await hashDoDocumento(mexido)).not.toBe(base);
    expect(await hashDoDocumento({ ...DOC, partes: { ...DOC.partes, contratado: { nome: "Joao Conceição" } } })).not.toBe(base);
    expect(await hashDoDocumento({ ...DOC, logo_url: "https://exemplo.com/logo.png", local_data: "Campo Grande, 29 de dezembro de 2026." })).toBe(base);
  });

  it("acento composto de dois jeitos, quebra do Windows e espaço nas pontas não mudam o código", async () => {
    const sujo: DocumentoContrato = {
      ...DOC,
      titulo: "  CONTRATO DE TESTE \n",
      partes: { ...DOC.partes, contratado: { nome: "Joa\u0303o Conceic\u0327a\u0303o " } },
      clausulas: [{ titulo: "O que será feito", texto: "Edição de 4 vídeos.\r\nEntrega em MP4." }, DOC.clausulas[1]],
    };
    expect(await hashDoDocumento(sujo)).toBe(await hashDoDocumento(DOC));
    expect(normalizarDocumento(sujo).partes.contratado.nome).toBe("João Conceição");
  });

  it("normalizar tira cláusula vazia e mantém a ordem", () => {
    const n = normalizarDocumento({ ...DOC, clausulas: [DOC.clausulas[0], { titulo: " ", texto: "" }, DOC.clausulas[1]] });
    expect(n.clausulas.map((c) => c.titulo)).toEqual(["O que será feito", "Rodadas de ajuste"]);
  });

  it("código curto em blocos de 4", () => {
    expect(hashCurto("ba7816bf8f01cfea4141")).toBe("BA78 16BF 8F01");
    expect(hashCurto(null)).toBe("");
  });
});

// Calculado uma vez e conferido contra o Postgres (ver relatório da entrega).
const HASH_DO_DOC = "4d9dce0b3f1eac761d06388bbfc7ae1b57ca21419314d1edb2dc3312af5f0639";

describe("variáveis dos modelos", () => {
  it("troca as chaves e deixa lacuna visível no que falta", () => {
    expect(preencher("Entrega até {{prazo}} por {{ valor }}.", { prazo: "5 de janeiro de 2027", valor: "R$ 300,00" }))
      .toBe("Entrega até 5 de janeiro de 2027 por R$ 300,00.");
    expect(preencher("Local: {{local}}. Foro: {{foro}}.", { local: "  ", foro: null })).toBe("Local: ____. Foro: ____.");
    expect(preencher("Horas: {{horas}}", { horas: 0 })).toBe("Horas: 0");
  });

  it("lista as chaves sem valor, sem repetir", () => {
    expect(lacunas("{{a}} {{b}} {{a}} {{c}}", { b: "x" })).toEqual(["a", "c"]);
  });

  it("detecta lacuna no documento pronto", () => {
    expect(temLacuna(DOC)).toBe(false);
    expect(temLacuna({ ...DOC, clausulas: [{ titulo: "Foro", texto: "Foro de ____." }] })).toBe(true);
  });

  it("data por extenso e dinheiro saem iguais em qualquer ambiente", () => {
    expect(dataPorExtenso("2027-01-05")).toBe("5 de janeiro de 2027");
    expect(dataPorExtenso("2026-03-31")).toBe("31 de março de 2026");
    expect(dataPorExtenso(null)).toBe("");
    expect(reaisDoContrato(123456)).toBe("R$ 1.234,56");
    expect(reaisDoContrato(5000)).toBe("R$ 50,00");
    expect(reaisDoContrato(100000000)).toBe("R$ 1.000.000,00");
    expect(reaisDoContrato(null)).toBe("R$ 0,00");
  });
});

describe("CPF e CNPJ", () => {
  it("aceita documento com dígito certo, com ou sem máscara", () => {
    expect(documentoValido("529.982.247-25")).toBe(true);
    expect(documentoValido("52998224725")).toBe(true);
    expect(documentoValido("11.222.333/0001-81")).toBe(true);
  });
  it("recusa dígito errado, tamanho errado e sequência repetida", () => {
    expect(documentoValido("529.982.247-26")).toBe(false);
    expect(documentoValido("11.222.333/0001-82")).toBe(false);
    expect(documentoValido("111.111.111-11")).toBe(false);
    expect(documentoValido("1234")).toBe(false);
    expect(documentoValido(null)).toBe(false);
  });
  it("máscara de digitação e máscara de exibição", () => {
    expect(formatarDocumento("52998224725")).toBe("529.982.247-25");
    expect(formatarDocumento("5299")).toBe("529.9");
    expect(formatarDocumento("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarDocumento("112223330001819999")).toBe("11.222.333/0001-81");
    expect(mascararDocumento("52998224725")).toBe("*********25");
    expect(mascararDocumento("12")).toBe("");
  });
});

describe("máquina de status", () => {
  it("caminho feliz: rascunho, enviado, visto, aceito", () => {
    expect(proximoStatus("rascunho", "enviar")).toBe("enviado");
    expect(proximoStatus("enviado", "ver")).toBe("visto");
    expect(proximoStatus("visto", "aceitar")).toBe("aceito");
    expect(proximoStatus("enviado", "aceitar")).toBe("aceito");
  });
  it("rascunho não é aceito nem recusado", () => {
    expect(proximoStatus("rascunho", "aceitar")).toBeNull();
    expect(proximoStatus("rascunho", "recusar")).toBeNull();
  });
  it("aceito, recusado, cancelado e expirado são fim de linha", () => {
    const fins: StatusContrato[] = ["aceito", "recusado", "cancelado", "expirado"];
    for (const s of fins) {
      for (const a of ["enviar", "ver", "aceitar", "recusar", "cancelar", "expirar"] as const) {
        expect(proximoStatus(s, a)).toBeNull();
      }
    }
  });
  it("conteúdo só muda no rascunho", () => {
    expect(podeEditarConteudo("rascunho")).toBe(true);
    for (const s of ["enviado", "visto", "aceito", "recusado", "cancelado", "expirado"] as const) expect(podeEditarConteudo(s)).toBe(false);
  });
  it("enviado ou visto vencido aparece como expirado; aceito nunca expira", () => {
    const agora = new Date("2027-02-01T12:00:00Z");
    expect(statusVisivel("enviado", "2027-01-31T12:00:00Z", agora)).toBe("expirado");
    expect(statusVisivel("visto", "2027-01-31T12:00:00Z", agora)).toBe("expirado");
    expect(statusVisivel("enviado", "2027-02-02T12:00:00Z", agora)).toBe("enviado");
    expect(statusVisivel("aceito", "2027-01-31T12:00:00Z", agora)).toBe("aceito");
    expect(statusVisivel("enviado", null, agora)).toBe("enviado");
  });
});

describe("rodadas de ajuste e ajuste extra", () => {
  const regra = { rodadas_incluidas: 2, ajuste_extra_centavos: 5000, revisoes_base: 0 };

  it("sem contrato com rodadas, nada a sinalizar", () => {
    expect(situacaoDasRodadas(3, null)).toBeNull();
    expect(situacaoDasRodadas(3, { rodadas_incluidas: null, ajuste_extra_centavos: null, revisoes_base: 0 })).toBeNull();
  });

  it("dentro do incluído", () => {
    const s = situacaoDasRodadas(1, regra)!;
    expect(s).toMatchObject({ usadas: 1, incluidas: 2, restantes: 1, extras: 0, proximoEhExtra: false, atualEhExtra: false });
    expect(fraseDasRodadas(s)).toBe("1 de 2 ajustes incluídos usados");
  });

  it("usou todas: o próximo já é extra", () => {
    const s = situacaoDasRodadas(2, regra)!;
    expect(s).toMatchObject({ restantes: 0, extras: 0, proximoEhExtra: true, atualEhExtra: false });
    expect(fraseDasRodadas(s)).toBe("2 de 2 ajustes usados. O próximo é extra: R$ 50,00");
  });

  it("passou do incluído: ajuste extra com o preço combinado e o total", () => {
    const um = situacaoDasRodadas(3, regra)!;
    expect(um).toMatchObject({ extras: 1, atualEhExtra: true, totalExtrasCentavos: 5000 });
    expect(fraseDasRodadas(um)).toBe("Ajuste extra 1: R$ 50,00 cada");
    const dois = situacaoDasRodadas(4, regra)!;
    expect(dois).toMatchObject({ extras: 2, totalExtrasCentavos: 10000 });
    expect(fraseDasRodadas(dois)).toBe("Ajuste extra 2: R$ 50,00 cada, total R$ 100,00");
  });

  it("revisões de antes do aceite não contam contra o combinado", () => {
    const s = situacaoDasRodadas(3, { ...regra, revisoes_base: 2 })!;
    expect(s).toMatchObject({ usadas: 1, extras: 0, restantes: 1 });
  });

  it("zero rodadas incluídas: todo ajuste é extra", () => {
    const zero = { rodadas_incluidas: 0, ajuste_extra_centavos: 3000, revisoes_base: 0 };
    expect(fraseDasRodadas(situacaoDasRodadas(0, zero)!)).toBe("Sem ajuste incluído. Cada ajuste: R$ 30,00");
    expect(situacaoDasRodadas(1, zero)).toMatchObject({ extras: 1, totalExtrasCentavos: 3000 });
  });

  it("sem preço combinado, diz que é a combinar e não inventa total", () => {
    const s = situacaoDasRodadas(3, { rodadas_incluidas: 2, ajuste_extra_centavos: null, revisoes_base: 0 })!;
    expect(s.totalExtrasCentavos).toBe(0);
    expect(fraseDasRodadas(s)).toBe("Ajuste extra 1: valor a combinar cada");
  });
});
