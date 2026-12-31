/* Figurinhas do segmento Brasil (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { carimbo, cartaz, cursiva, fig, frase, placaRua, rotulo, tag, type FigNicho } from "../formatos";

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
];
