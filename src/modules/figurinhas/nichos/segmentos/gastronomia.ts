/* Figurinhas do segmento Gastronomia (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { carimbo, cursiva, etiqueta, faixa, fig, frase, mancha, placa, plaquinha, rotulo, selo, ticket, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

/* Quatro subconjuntos (grupo): restaurante, delivery (Walter, 31/12/2026: chamada de venda, pedido,
   cardápio, horário e entrega), cafeteria e bar. */
export const figurinhas: FigNicho[] = [
  // restaurante e delivery (as duas de pedido ficam no grupo delivery)
  fig("gas-em-preparo", "Seu pedido está sendo preparado", "pedido preparo cozinha fogo delivery rotulo", rotulo("Seu pedido está", "No fogo", "Sendo preparado"), "delivery"),
  fig("gas-saiu-entrega", "Saiu pra entrega", "pedido saiu entrega motoboy delivery caminho rotulo", rotulo("Seu pedido", "Saiu", "Pra entrega", "cor"), "delivery"),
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
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("gas-l-prato-do-dia", L.diaDe("prato do", "Dia"), "restaurante"),
  lt("gas-l-reserve", L.capsulaOuro("Reserve sua mesa", "jantar de hoje"), "restaurante"),
  lt("gas-l-bom-apetite", L.arco("feito na hora, servido com gosto", "cozinha-cloche", "Bom apetite"), "restaurante"),
  lt("gas-l-menu", L.italica("Menu da casa", "sugestão do chef"), "restaurante"),
  lt("gas-l-chef-avisa", L.rabisco("o chef avisa:", "tá demais"), "restaurante"),
  lt("gas-l-fome-zero", L.objetoMeio("Fome", "cozinha-hamburguer", "zero", "pede que chega"), "delivery"),
  lt("gas-l-capricha", L.balao("Pediu, a gente capricha.", "cozinha-sacola"), "delivery"),
  lt("gas-l-pizza", L.selo("pizza quentinha na sua porta", "cozinha-pizza"), "delivery"),
  lt("gas-l-marmita", L.lembrete("cozinha-prato-feito", "Marmita de hoje saindo até as 14h.", "peça a sua"), "delivery"),
  lt("gas-l-peca-pelo-link", L.botao("talher", "Peça pelo link"), "delivery"),
  lt("gas-l-abertos", L.pesadaCapsula("Estamos abertos", "das 18h às 23h"), "delivery"),
  lt("gas-l-sobremesa", L.arco("o doce que faltava no seu dia", "cozinha-pudim", "Tem sobremesa"), "delivery"),
  lt("gas-l-cardapio-novo", L.marcaTexto("Cardápio novo", "corre pra ver"), "delivery"),
  lt("gas-l-entrega-rapida", L.ondulado("Entrega rápida", "do forno pra sua casa"), "delivery"),
  lt("gas-l-aberto", L.neon("Aberto", "pedidos até meia-noite"), "delivery"),
  lt("gas-l-saiu-do-forno", L.cursivaPesada("saiu do", "Forno"), "cafeteria"),
  lt("gas-l-pausa-cafe", L.objetoMeio("Pausa", "cafebar-cappuccino", "pro", "café"), "cafeteria"),
  lt("gas-l-cafe-da-tarde", L.oval("Café da tarde", "bolo e conversa"), "cafeteria"),
  lt("gas-l-brinde", L.sobreposta("Brinde", "à sexta"), "bar"),
  lt("gas-l-drinque", L.linhaBolinha("Drinque da casa", "pergunte ao bartender"), "bar"),
];
