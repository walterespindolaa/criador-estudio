/* Figurinhas do segmento Gastronomia (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { carimbo, cursiva, etiqueta, faixa, fig, frase, mancha, placa, plaquinha, rotulo, selo, ticket, type FigNicho } from "../formatos";

/* Três subconjuntos (grupo): restaurante, cafeteria e bar. */
export const figurinhas: FigNicho[] = [
  // restaurante e delivery
  fig("gas-em-preparo", "Seu pedido está sendo preparado", "pedido preparo cozinha fogo delivery rotulo", rotulo("Seu pedido está", "No fogo", "Sendo preparado"), "restaurante"),
  fig("gas-saiu-entrega", "Saiu pra entrega", "pedido saiu entrega motoboy delivery caminho rotulo", rotulo("Seu pedido", "Saiu", "Pra entrega", "cor"), "restaurante"),
  fig("gas-reserva", "Reserva confirmada", "reserva mesa confirmada agenda ingresso", ticket("Reserva confirmada", "Mesa pra dois, às 20h"), "restaurante"),
  fig("gas-obrigado", "Obrigado pela visita", "obrigado visita volte sempre agradecimento selo", selo("Obrigado pela visita", "volte sempre", "", "cor"), "restaurante"),
  fig("gas-aberto", "Aberto hoje", "aberto hoje horario funcionamento plaquinha", plaquinha("Aberto", "Hoje, das 18h às 23h"), "restaurante"),
  fig("gas-esgotou", "Esgotou", "esgotou acabou vendido carimbo", carimbo("Esgotou", "Amanhã tem mais", "creme"), "restaurante"),
  fig("gas-receita-nova", "Não é erro, é receita nova", "chef erro receita humor cozinha", frase("preto", ["Não é erro, é", "receita nova"]), "restaurante"),
  fig("gas-prato-do-dia", "Prato do dia", "prato do dia preco valor almoco etiqueta", etiqueta("Prato do dia", "R$ 29,90"), "restaurante"),
  // cafeteria e confeitaria
  fig("gas-antes-cafe", "Mas antes, café", "cafe antes lettering manha", mancha("mas antes,", "café"), "cafeteria"),
  fig("gas-cafe-passado", "Café passado agora", "cafe passado agora fresco coado rotulo", rotulo("Café passado", "Agorinha", "Coado na hora"), "cafeteria"),
  fig("gas-fornada", "Fornada do dia", "fornada dia forno confeitaria feito hoje faixa", faixa("Fornada do dia", "creme"), "cafeteria"),
  fig("gas-vida-cafe", "A vida começa depois do café", "vida comeca depois cafe frase", frase("creme", ["A vida começa depois do", "café"]), "cafeteria"),
  // bar e drinques
  fig("gas-brinde", "Um brinde a hoje", "brinde tacas comemorar saude", cursiva("preto", "Um brinde", "a hoje"), "bar"),
  fig("gas-happy-hour", "Hoje tem happy hour", "happy hour hoje promocao bar", placa("Hoje tem", "Happy hour", "das 18h às 20h"), "bar"),
  fig("gas-gelada", "Tá gelada", "gelada cerveja chope bar", frase("cor", ["Tá", "gelada"]), "bar"),
];
