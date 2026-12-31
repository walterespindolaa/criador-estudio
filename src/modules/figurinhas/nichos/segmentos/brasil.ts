/* Figurinhas do segmento Brasil (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { carimbo, cartaz, cursiva, fig, frase, placaRua, rotulo, tag, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

/* Brasilidades originais. Sem bandeira, sem escudo de time, sem marca de produto e sem símbolo oficial. */
export const figurinhas: FigNicho[] = [
  // casa, praia e bicho
  fig("bra-caramelo", "Vira-lata caramelo", "vira lata caramelo cachorro patrimonio humor rotulo", rotulo("Vira-lata caramelo", "Patrimônio", "Nacional"), "jeito"),
  // expressões
  fig("bra-bora", "Bora", "bora vamos expressao", tag("bora"), "expressoes"),
  fig("bra-sextou", "Sextou", "sextou sexta feira expressao", frase("preto", ["Finalmente", "sextou"]), "expressoes"),
  fig("bra-e-sobre-isso", "É sobre isso", "e sobre isso expressao", frase("cor", ["É sobre", "isso"]), "expressoes"),
  fig("bra-orgulho", "Orgulho de ser daqui", "orgulho de ser daqui brasil", cursiva("preto", "orgulho de ser", "daqui"), "expressoes"),
  fig("bra-feito-no-brasil", "Feito no Brasil", "feito no brasil nacional carimbo", carimbo("Feito no Brasil", "Com muito orgulho"), "expressoes"),
  fig("bra-cartaz", "Cartaz de oferta", "cartaz oferta mercado promocao letreiro", cartaz("Oferta", "Só hoje", "enquanto durar o estoque"), "expressoes"),
  fig("bra-boleto", "A vida não é só boleto", "cartaz vida boleto humor", cartaz("Aviso", "Hoje não", "tem boleto, tem praia"), "expressoes"),
  fig("bra-rua", "Rua do sossego", "placa rua azul sossego", placaRua("Rua", "do sossego"), "expressoes"),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("bra-l-cafezinho", L.objetoMeio("Hora", "brasil-cafe-coado", "do", "cafezinho"), "comida"),
  lt("bra-l-pao-de-queijo", L.selo("pão de queijo quentinho, uai", "brasil-pao-de-queijo"), "comida"),
  lt("bra-l-pastel", L.balao("Um pastel e um caldo, por favor.", "brasil-pastel"), "comida"),
  lt("bra-l-feijoada", L.cursivaPesada("hoje tem", "Feijoada"), "comida"),
  lt("bra-l-caramelo", L.arco("patrimônio nacional de quatro patas", "brasil-caramelo", "Caramelo"), "jeito"),
  lt("bra-l-brasilidade", L.italica("Brasilidade", "do nosso jeito"), "jeito"),
  lt("bra-l-chinelo", L.lembrete("brasil-chinelos", "Chinelo virado dá azar, desvira.", "sabedoria de vó"), "jeito"),
  lt("bra-l-eita", L.gordinha("Eita", "que dia bom"), "expressoes"),
  lt("bra-l-sextou", L.neon("Sextou", "com saudade do sofá"), "expressoes"),
  lt("bra-l-bom-demais", L.pincelada("deu", "bom demais"), "expressoes"),
  lt("bra-l-feito-no", L.diaDe("feito no", "Brasil"), "expressoes"),
  lt("bra-l-vai-dar-certo", L.marcaTexto("Vai dar certo", "confia"), "expressoes"),
];
