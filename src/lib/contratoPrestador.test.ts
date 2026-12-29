import { describe, expect, it } from "vitest";
import { temLacuna, textoCanonico } from "@/lib/contratoModelos";
import {
  AVISO_MODELO, TRAVA_PARCEIRO_PRO_LIGADA, chaveDoModelo, clausulasDoPrestador, funcaoDoPapel, montarContratoPrestador,
  podeEditarClausulas, podeUsarLogoPropria, variaveisIniciais, type FuncaoPrestador,
} from "@/lib/contratoPrestador";
import { MODELO_SOCIAL_MEDIA, montarContratoSocialMedia, type ContractData } from "@/lib/contratoSocialMedia";

const FUNCOES: FuncaoPrestador[] = ["designer", "editor_video", "filmmaker"];

const base = (funcao: FuncaoPrestador) => ({
  ...variaveisIniciais({
    funcao,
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

describe("modelos do prestador", () => {
  it.each(FUNCOES)("%s: cobre os pontos combinados e não tem travessão", (funcao) => {
    const doc = montarContratoPrestador(base(funcao));
    const texto = textoCanonico(doc);
    expect(texto).not.toContain("\u2014");
    expect(doc.clausulas.length).toBeGreaterThanOrEqual(9);
    expect(texto).toContain("Agência Ação");
    expect(texto).toContain("João Conceição");
    expect(texto).toContain("4 peças para o lançamento");
    expect(texto).toContain("15 de janeiro de 2027");
    expect(texto).toContain("R$ 800,00");
    for (const assunto of [/ajuste/i, /direito/i, /sigilo|confidenc/i, /atraso/i, /cancel/i, /pix/i]) expect(texto).toMatch(assunto);
  });

  it("filmmaker fala de diária, remarcação e material bruto; designer fala de arquivo de origem", () => {
    const filme = textoCanonico(montarContratoPrestador(base("filmmaker")));
    expect(filme).toMatch(/remarca/i);
    expect(filme).toMatch(/bruto/i);
    expect(filme).toMatch(/grava/i);
    const design = textoCanonico(montarContratoPrestador(base("designer")));
    expect(design).toMatch(/arquivos? (de origem|edit[aá]ve)/i);
  });

  it("rodadas e preço do ajuste extra entram no texto com os números combinados", () => {
    const v = { ...base("editor_video"), rodadas_incluidas: 3, ajuste_extra_centavos: 4500 };
    const rodadas = clausulasDoPrestador(v).find((c) => /ajuste/i.test(c.titulo))!;
    expect(rodadas.texto).toMatch(/3 rodadas/);
    expect(rodadas.texto).toContain("R$ 45,00");
  });

  it("sugere o ajuste extra em 20% do valor, com piso de R$ 20", () => {
    expect(base("designer").ajuste_extra_centavos).toBe(16000);
    expect(variaveisIniciais({ funcao: "designer", contratante: { nome: "A" }, contratado: { nome: "B" }, valor_centavos: 5000 }).ajuste_extra_centavos).toBe(2000);
  });

  it("sinal e parcelas mudam a cláusula de pagamento", () => {
    const pagamento = (v: ReturnType<typeof base>) => clausulasDoPrestador(v).find((c) => /pagamento/i.test(c.titulo) && !/atraso/i.test(c.titulo))!.texto;
    expect(pagamento({ ...base("designer"), pagamento: "sinal" as const, sinal_pct: 50 })).toMatch(/50%/);
    expect(pagamento({ ...base("designer"), pagamento: "parcelas" as const, parcelas: 3 })).toMatch(/3 parcelas/);
  });

  it("sem escopo ou prazo o documento fica com lacuna visível, e o envio é barrado por isso", () => {
    const v = variaveisIniciais({ funcao: "designer", contratante: { nome: "A" }, contratado: { nome: "B" } });
    expect(temLacuna(montarContratoPrestador(v))).toBe(true);
    expect(temLacuna(montarContratoPrestador(base("designer")))).toBe(false);
  });

  it("chave do modelo e papel do vínculo", () => {
    expect(chaveDoModelo("filmmaker")).toBe("prestador_filmmaker_v1");
    expect(funcaoDoPapel("editor_video")).toBe("editor_video");
    expect(funcaoDoPapel("filmmaker")).toBe("filmmaker");
    expect(funcaoDoPapel("social_media")).toBe("designer");
    expect(funcaoDoPapel(null)).toBe("designer");
  });

  it("trava do Parceiro Pro nasce desligada: todo mundo edita cláusula e usa logo", () => {
    expect(TRAVA_PARCEIRO_PRO_LIGADA).toBe(false);
    expect(podeEditarClausulas(false)).toBe(true);
    expect(podeUsarLogoPropria(false)).toBe(true);
  });

  it("aviso de modelo fala em advogado e não tem travessão", () => {
    expect(AVISO_MODELO).toMatch(/advogad/i);
    expect(AVISO_MODELO).not.toContain("\u2014");
  });
});

describe("modelo da social mídia", () => {
  const d: ContractData = {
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

  it("valor sai em reais formatados (antes saía R$ 1500)", () => {
    const texto = textoCanonico(montarContratoSocialMedia(d));
    expect(texto).toContain("R$ 1.500,00");
    expect(texto).not.toContain("R$ 1500");
    expect(texto).not.toContain("\u2014");
    expect(texto).toContain("Café Aroma");
  });

  it("aceite eletrônico acrescenta a cláusula própria", () => {
    const papel = montarContratoSocialMedia(d);
    const link = montarContratoSocialMedia(d, { aceiteEletronico: true });
    expect(link.clausulas.length).toBe(papel.clausulas.length + 1);
    expect(textoCanonico(link)).toMatch(/aceite eletr[oô]nico/i);
    expect(MODELO_SOCIAL_MEDIA).toMatch(/social/);
  });
});
