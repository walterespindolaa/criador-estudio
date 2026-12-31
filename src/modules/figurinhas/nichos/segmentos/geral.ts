/* Figurinhas do segmento Geral (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { carimbo, duplo, etiqueta, faixa, fig, fitaTexto, pautado, placaRua, plaquinha, selo, seta, ticket, type FigNicho } from "../formatos";

/* O que serve pra qualquer ofício. Fica enxuto de propósito: o que tem cara de uma
   profissão mora no segmento dela. */
export const figurinhas: FigNicho[] = [
  fig("ger-toca-aqui", "Toca aqui", "toca aqui seta link clique", seta("Toca aqui")),
  fig("ger-novidade", "Novidade", "novidade lancamento faixa novo", faixa("Novidade")),
  fig("ger-promo", "Promoção com preço", "promocao preco valor oferta etiqueta", etiqueta("Só hoje", "R$ 99")),
  fig("ger-mito-verdade", "Mito ou verdade", "mito verdade quiz", duplo("Mito", "Verdade")),
  fig("ger-agenda", "Agenda aberta", "agenda aberta horario marcar ingresso", ticket("Agenda aberta", "Garanta seu horário")),
  fig("ger-ultimas-vagas", "Últimas vagas", "ultimas vagas carimbo urgencia acabando", carimbo("Últimas vagas", "Corre que acaba")),
  fig("ger-avaliacao", "Quem conhece, indica", "selo avaliacao depoimento indica cliente", selo("Quem conhece", "indica", "Cliente satisfeito")),
  fig("ger-dica", "Dica do dia", "dica do dia caderno bilhete", pautado("Dica do dia", "Escreva sua dica aqui")),
  fig("ger-horario", "Horário de atendimento", "horario atendimento funcionamento plaquinha aberto", plaquinha("Atendimento", "Seg a sex, 9h às 18h", "preto")),
  fig("ger-endereco", "Onde estamos", "endereco local onde estamos mapa placa rua", placaRua("Onde estamos", "Rua Exemplo, 123")),
  fig("ger-link-na-bio", "Link na bio", "link bio perfil fita", fitaTexto("link na bio")),
  fig("ger-direct", "Chama no direct", "direct mensagem chama contato seta", seta("Chama no direct", "direita", "cor")),
];
