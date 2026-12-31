/* Figurinhas do nicho Fé cristã (Walter, 31/12/2026: "tem como fazer um pra mercado financeiro tambem? um
   cristao tambem"). Arte e frases próprias do Cria.
   Tom respeitoso: sem piada com o sagrado, sem denominação e sem versículo inventado. A única referência é
   curta e editável ("Salmo 23"), pra pessoa trocar pela leitura dela.
   Clima próprio, retrô anos 70 (ver lettering.ts): letra gordinha, selo redondo com frase em círculo, sol com
   raios atrás da palavra, em mostarda, azul, terracota e creme.
   Os OBJETOS deste nicho são as figurinhas pintadas (../pintadas.ts).
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, pautado, placa, ticket, type FigNicho } from "../formatos";
import { fig } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  lt("cri-l-gratidao", L.retroSol("Gratidão", "todo dia"), undefined, ["obrigado", "agradecer"]),
  lt("cri-l-deus-e-bom", L.retroSelo("Deus é bom o tempo todo", "Amém"), undefined, ["louvor", "frase"]),
  lt("cri-l-culto", L.retroEco("hoje tem", "Culto"), undefined, ["missa", "celebracao", "agenda", "igreja"]),
  lt("cri-l-palavra", L.retroArco("Palavra", "do dia"), undefined, ["biblia", "leitura", "versiculo"]),
  lt("cri-l-devocional", L.retroFita("Devocional", "do dia"), undefined, ["leitura", "manha", "oracao"]),
  lt("cri-l-celula", L.retroPlaca("dia de", "Célula", "te esperamos"), undefined, ["grupo", "encontro", "agenda"]),
  lt("cri-l-louvor", L.retroSol("Louvor", "e adoração"), undefined, ["musica", "gospel", "culto"]),
  lt("cri-l-boas-novas", L.selo("compartilhe as boas novas", "fe-pomba"), undefined, ["evangelho", "novidade"]),
  lt("cri-l-fe-pra-hoje", L.retroEco("fé pra", "Hoje"), undefined, ["bom dia", "manha", "esperanca"]),
  lt("cri-l-amado", L.retroFita("Amado", "por Deus"), undefined, ["amor", "carinho"]),
  lt("cri-l-salmo", L.retroArco("Salmo 23", "leitura de hoje"), undefined, ["biblia", "versiculo", "referencia"]),
  lt("cri-l-oracao-da-manha", L.retroPlaca("oração", "Da manhã", "comece com Deus"), undefined, ["bom dia", "manha"]),
  lt("cri-l-leitura", L.lembrete("fe-biblia", "Leia um capítulo hoje.", "plano de leitura"), undefined, ["biblia", "devocional"]),
  lt("cri-l-juntos", L.arco("juntos em", "fe-maos-em-oracao", "Oração"), undefined, ["pedido de oracao", "intercessao"]),
  // placas e selos (texto e cor editáveis)
  fig("cri-culto-de-hoje", "Culto de hoje", "culto hoje horario missa celebracao igreja placa", placa("Hoje", "Culto às", "19h30")),
  fig("cri-pedido-de-oracao", "Pedido de oração", "pedido oracao escreva caderno", pautado("Pedido de oração", "Escreva aqui o seu pedido")),
  fig("cri-bem-vindo", "Seja bem-vindo", "bem vindo visitante igreja carimbo", carimbo("Seja bem-vindo", "Você é esperado")),
  fig("cri-encontro", "Encontro de jovens", "encontro jovens sabado ingresso agenda", ticket("Encontro de jovens", "Sábado, 19h")),
];
