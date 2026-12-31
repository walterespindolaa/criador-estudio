/* Figurinhas do segmento Moda e Loja (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases da loja e do ateliê.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, etiqueta, faixa, plaquinha, selo, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("mod-chegou", "Chegou", "chegou novidade colecao faixa", faixa("Chegou")),
  fig("mod-ultimas", "Últimas peças", "ultimas pecas acabando carimbo", carimbo("Últimas peças", "Corre que acaba")),
  fig("mod-provador", "Provador", "provador experimentar plaquinha", plaquinha("Provador", "Entre e experimente")),
  fig("mod-preco", "Peça com preço", "preco valor vestido etiqueta", etiqueta("Vestido", "R$ 199")),
  fig("mod-cupom", "Cupom da semana", "cupom desconto primeira compra", ticket("Cupom da semana", "10% na primeira compra")),
  fig("mod-feito-a-mao", "Feito à mão", "feito a mao exclusiva atelie selo", selo("Feito", "à mão", "Peça exclusiva")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("mod-l-chegou", L.italica("Chegou", "coleção nova na arara")),
  lt("mod-l-ultimas-pecas", L.diaDe("últimas", "Peças")),
  lt("mod-l-provador", L.capsulaOuro("Provador", "vem experimentar")),
  lt("mod-l-look", L.objetoMeio("Look", "moda-vestido", "do", "dia")),
  lt("mod-l-levei-tres", L.balao("Só vim olhar. Levei três.", "moda-sacola")),
  lt("mod-l-reposicao", L.pesadaCapsula("Reposição", "do P ao GG")),
  lt("mod-l-envio", L.selo("comprou hoje, enviamos hoje", "moda-bolsa")),
  lt("mod-l-liquida", L.contornoCheia("Liquida", "de verdade")),
  lt("mod-l-vitrine", L.tresLinhas("novidade na", "Vitrine", "corre pra ver")),
  lt("mod-l-tendencia", L.sobreposta("Tendência", "da estação")),
  lt("mod-l-tecido", L.linhaBolinha("Detalhe do tecido", "toque pra ver de perto")),
  lt("mod-l-aberto", L.neon("Aberto", "loja física e online")),
];
