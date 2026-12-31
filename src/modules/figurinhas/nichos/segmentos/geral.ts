/* Figurinhas do segmento Geral (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { aviso, balao, cartao, duplo, estrelas, etiqueta, faixa, fig, pergunta, pilula, seta, type FigNicho } from "../formatos";
import { I } from "../icones";

/* O que serve pra qualquer ofício. Fica enxuto de propósito: o que tem cara de uma
   profissão mora no segmento dela. */
export const figurinhas: FigNicho[] = [
  fig("ger-toca-aqui", "Toca aqui", "toca aqui seta link clique", seta("Toca aqui")),
  fig("ger-olha-isso", "Olha isso aqui", "olha isso balao atencao", balao("preto", "Olha isso", "aqui")),
  fig("ger-novidade", "Novidade", "novidade lancamento faixa novo", faixa("Novidade")),
  fig("ger-promo", "Promoção com preço", "promocao preco valor oferta etiqueta", etiqueta("Só hoje", "R$ 99")),
  fig("ger-mito-verdade", "Mito ou verdade", "mito verdade quiz", duplo("Mito", "Verdade")),
  fig("ger-pergunta", "Me conta aqui", "pergunta caixa resposta duvida", pergunta("Me conta aqui")),
  fig("ger-avaliacao", "Quem conhece, indica", "estrelas avaliacao depoimento indica", estrelas("Quem conhece, indica")),
  fig("ger-dica", "Dica do dia", "dica do dia cartao", cartao(I.lampada, "Dica do dia", "Escreva sua dica aqui")),
  fig("ger-horario", "Horário de atendimento", "horario atendimento funcionamento", aviso(I.relogio, "Horário", "Seg a sex, 9h às 18h")),
  fig("ger-endereco", "Onde estamos", "endereco local onde estamos mapa", aviso(I.pin, "Onde estamos", "Rua Exemplo, 123")),
  fig("ger-link-na-bio", "Link na bio", "link bio perfil", pilula(I.link, "Link na bio")),
  fig("ger-direct", "Chama no direct", "direct mensagem chama contato", pilula(I.chat, "Chama no direct", "cor")),
];
