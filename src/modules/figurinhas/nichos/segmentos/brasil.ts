/* Figurinhas do segmento Brasil (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Walter, 31/12/2026: as peças de OBJETO desenhadas em código saíram daqui ("ta mt zoado esses...
   assim como vc fez ta mt generico todos"). Os objetos deste segmento agora são as figurinhas
   pintadas, cadastradas em ../pintadas.ts. Aqui ficam só as peças de texto (frase, placa, selo,
   utilitário), em que a pessoa troca o texto e a cor. */
import { arcoFrase, balao, carimbo, cartaz, cursiva, fig, frase, mancha, placaRua, selo, tag, type FigNicho } from "../formatos";
import { I } from "../icones";

/* Brasilidades originais: comida de todo dia, objeto de casa e de praia, bicho e expressão.
   Sem bandeira, sem escudo de time, sem marca de produto e sem símbolo oficial. */
export const figurinhas: FigNicho[] = [
  // casa, praia e bicho
  fig("bra-caramelo", "Vira-lata caramelo", "vira lata caramelo cachorro patrimonio humor", arcoFrase(I.caramelo, "Vira-lata caramelo", "Patrimônio nacional"), "jeito"),
  // expressões
  fig("bra-bora", "Bora", "bora vamos expressao", tag("bora"), "expressoes"),
  fig("bra-partiu", "Partiu", "partiu saida expressao", mancha("partiu"), "expressoes"),
  fig("bra-sextou", "Sextou", "sextou sexta feira expressao", frase("preto", ["Sextou"]), "expressoes"),
  fig("bra-e-sobre-isso", "É sobre isso", "e sobre isso expressao", frase("cor", ["É sobre", "isso"]), "expressoes"),
  fig("bra-tudo-certo", "Tudo certo", "tudo certo beleza expressao", balao("branco", "Tudo certo", "por aqui"), "expressoes"),
  fig("bra-orgulho", "Orgulho de ser daqui", "orgulho de ser daqui brasil", cursiva("preto", "orgulho de ser", "daqui"), "expressoes"),
  fig("bra-feito-no-brasil", "Feito no Brasil", "feito no brasil nacional carimbo", carimbo("Feito no Brasil", "Com muito orgulho"), "expressoes"),
  fig("bra-cartaz", "Cartaz de oferta", "cartaz oferta mercado promocao letreiro", cartaz("Oferta", "Só hoje", "enquanto durar o estoque"), "expressoes"),
  fig("bra-boleto", "A vida não é só boleto", "cartaz vida boleto humor", cartaz("Aviso", "Hoje não", "tem boleto, tem praia"), "expressoes"),
  fig("bra-rua", "Rua do sossego", "placa rua azul sossego", placaRua("Rua", "do sossego"), "expressoes"),
  fig("bra-selo", "Feito aqui", "selo feito aqui producao local", selo(I.folhaBananeira, "Feito aqui", "Do nosso jeito"), "expressoes"),
];
