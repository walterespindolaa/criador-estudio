/* Figurinhas do segmento Brasil (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { arcoFrase, balao, carimbo, cartaz, cursiva, fig, frase, mancha, objeto, placaRua, selo, tag, type FigNicho } from "../formatos";
import { I } from "../icones";

/* Brasilidades originais: comida de todo dia, objeto de casa e de praia, bicho e expressão.
   Sem bandeira, sem escudo de time, sem marca de produto e sem símbolo oficial. */
export const figurinhas: FigNicho[] = [
  // comida e bebida de todo dia
  fig("bra-coxinha", "Coxinha", "coxinha salgado lanchonete", objeto(I.coxinha), "comida"),
  fig("bra-pao-de-queijo", "Pão de queijo", "pao de queijo mineiro quentinho", objeto(I.paoQueijo, "Quentinho"), "comida"),
  fig("bra-acai", "Tigela de açaí", "acai tigela banana granola", objeto(I.acai), "comida"),
  fig("bra-brigadeiro", "Brigadeiro", "brigadeiro doce festa", objeto(I.brigadeiro), "comida"),
  fig("bra-cafe-coado", "Café coado", "cafe coado coador pano", objeto(I.cafeCoado, "Passado na hora"), "comida"),
  fig("bra-caipirinha", "Caipirinha", "caipirinha limao drinque", objeto(I.caipirinha), "comida"),
  fig("bra-coco", "Coco verde", "coco verde agua de coco praia", objeto(I.cocoVerde), "comida"),
  fig("bra-pastel", "Pastel de feira", "pastel feira frito", objeto(I.pastel, "De feira"), "comida"),
  // casa, praia e bicho
  fig("bra-cadeira-de-praia", "Cadeira de praia", "cadeira praia verao areia", objeto(I.cadeiraPraia), "jeito"),
  fig("bra-chinelo", "Chinelo", "chinelo de dedo praia casa", objeto(I.chinelo), "jeito"),
  fig("bra-filtro", "Filtro de barro", "filtro de barro agua casa de vo", objeto(I.filtroBarro, "Casa de vó"), "jeito"),
  fig("bra-tucano", "Tucano", "tucano ave natureza", objeto(I.tucano), "jeito"),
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
