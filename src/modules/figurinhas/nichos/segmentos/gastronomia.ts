/* Figurinhas do segmento Gastronomia (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Walter, 31/12/2026: as peças de OBJETO desenhadas em código saíram daqui ("ta mt zoado esses...
   assim como vc fez ta mt generico todos"). Os objetos deste segmento agora são as figurinhas
   pintadas, cadastradas em ../pintadas.ts. Aqui ficam só as peças de texto (frase, placa, selo,
   utilitário), em que a pessoa troca o texto e a cor. */
import { arcoFrase, balao, carimbo, etiqueta, fig, frase, mancha, placa, type FigNicho } from "../formatos";
import { I } from "../icones";

/* Três subconjuntos (grupo): restaurante, cafeteria e bar. O acabamento principal é o das
   referências de restaurante: traço escuro sobre creme, com a frase contornando o recorte. */
export const figurinhas: FigNicho[] = [
  // restaurante e delivery
  fig("gas-em-preparo", "Seu pedido está sendo preparado", "pedido preparo cozinha panela delivery", arcoFrase(I.panela, "Seu pedido está", "sendo preparado"), "restaurante"),
  fig("gas-saiu-entrega", "Saiu pra entrega", "pedido saiu entrega motoboy delivery caminho", arcoFrase(I.scooter, "Seu pedido", "saiu pra entrega"), "restaurante"),
  fig("gas-reserva", "Reserva confirmada", "reserva mesa confirmada agenda", arcoFrase(I.calendario, "Reserva", "confirmada"), "restaurante"),
  fig("gas-bom-apetite", "Bom apetite", "bom apetite servido prato", arcoFrase(I.cloche, "Bom apetite"), "restaurante"),
  fig("gas-obrigado", "Obrigado pela visita", "obrigado visita volte sempre agradecimento", arcoFrase(I.coracao, "Obrigado pela visita", "Volte sempre"), "restaurante"),
  fig("gas-aberto", "Aberto hoje", "aberto hoje horario funcionamento", arcoFrase(I.chapeu, "Aberto hoje", "das 18h às 23h"), "restaurante"),
  fig("gas-esgotou", "Esgotou", "esgotou acabou vendido carimbo", carimbo("Esgotou", "Amanhã tem mais", "creme"), "restaurante"),
  fig("gas-receita-nova", "Não é erro, é receita nova", "chef erro receita humor cozinha", balao("branco", "Não é erro,", "é receita nova"), "restaurante"),
  fig("gas-prato-do-dia", "Prato do dia", "prato do dia preco valor almoco", etiqueta("Prato do dia", "R$ 29,90"), "restaurante"),
  // cafeteria e confeitaria
  fig("gas-antes-cafe", "Mas antes, café", "cafe antes lettering manha", mancha("mas antes,", "café"), "cafeteria"),
  fig("gas-cafe-passado", "Café passado agora", "cafe passado agora fresco coado", arcoFrase(I.xicara, "Café passado", "agorinha"), "cafeteria"),
  fig("gas-fornada", "Fornada do dia", "fornada dia forno confeitaria feito hoje", arcoFrase(I.cupcake, "Fornada do dia", "Feito hoje"), "cafeteria"),
  fig("gas-vida-cafe", "A vida começa depois do café", "vida comeca depois cafe frase", frase("creme", ["A vida começa", "depois do", "café"]), "cafeteria"),
  // bar e drinques
  fig("gas-brinde", "Um brinde a hoje", "brinde tacas comemorar saude", arcoFrase(I.tacas, "Um brinde", "a hoje"), "bar"),
  fig("gas-happy-hour", "Hoje tem happy hour", "happy hour hoje promocao bar", placa("Hoje tem", "Happy hour", "das 18h às 20h"), "bar"),
  fig("gas-gelada", "Tá gelada", "gelada cerveja chope bar", frase("cor", ["Tá", "gelada"]), "bar"),
  fig("gas-sextou", "Sextou", "sextou sexta feira lettering", mancha("sextou"), "bar"),
];
