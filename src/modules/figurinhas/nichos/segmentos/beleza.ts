/* Figurinhas do segmento Beleza (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno).
   Segmento novo da segunda leva: frases do jeito que salão, manicure e maquiadora falam. */
import { cursiva, duplo, etiqueta, fig, frase, lista, mancha, plaquinha, selo, ticket, type FigNicho } from "../formatos";

export const figurinhas: FigNicho[] = [
  // humor e orgulho da área
  fig("bel-dia-de-salao", "Hoje é dia de salão", "dia de salao hoje cabelo", frase("preto", ["Hoje é dia de", "salão"])),
  fig("bel-unhas", "Unhas feitas", "unhas feitas manicure esmalte", cursiva("cor", "Unhas", "feitas", "Amor próprio em dia")),
  fig("bel-cabelo-novo", "Cabelo novo, vida nova", "cabelo novo vida nova corte transformacao", mancha("cabelo novo,", "vida nova")),
  // placas e selos
  fig("bel-horario-vago", "Horário vago", "horario vago encaixe hoje plaquinha", plaquinha("Horário vago", "Hoje, às 15h")),
  fig("bel-cliente", "Cliente satisfeita", "cliente satisfeita amei resultado selo", selo("Cliente satisfeita", "amei", "Resultado de hoje", "cor")),
  // utilitários do story
  fig("bel-agenda", "Agenda aberta", "agenda aberta horario marcar semana", ticket("Agenda aberta", "Garanta seu horário")),
  fig("bel-antes-depois", "Antes e depois", "antes depois transformacao resultado", duplo("Antes", "Depois", "seta")),
  fig("bel-preco", "Serviço com preço", "preco valor servico escova etiqueta", etiqueta("Escova", "R$ 60")),
  fig("bel-cuidados", "Cuidados em casa", "cuidados casa manutencao lista", lista("Cuidados em casa", "Hidratar", "Protetor térmico", "Voltar em 30 dias")),
];
