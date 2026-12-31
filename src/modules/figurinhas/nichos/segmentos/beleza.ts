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
import * as L from "../lettering";
import { lt } from "../lettering";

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
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("bel-l-agenda", L.capsulaOuro("Agenda aberta", "garanta seu horário")),
  lt("bel-l-antes-depois", L.italica("Antes & depois", "transformação de hoje")),
  lt("bel-l-cliente", L.tresLinhas("a", "Cliente", "do dia")),
  lt("bel-l-unha-feita", L.objetoMeio("Dia", "beleza-esmalte", "de", "unha feita")),
  lt("bel-l-glow", L.gordinha("Glow", "do salão pra vida")),
  lt("bel-l-cabelo-pronto", L.balao("Cabelo pronto. Autoestima também.", "beleza-secador")),
  lt("bel-l-escova", L.diaDe("dia de", "Escova")),
  lt("bel-l-se-achando", L.pincelada("saiu daqui", "se achando")),
  lt("bel-l-corte-novo", L.palavraIcone("tesoura", "Corte novo", "vida nova")),
  lt("bel-l-cor-de-hoje", L.moldura("Qual a cor de hoje?", "esmaltaria")),
  lt("bel-l-maos-feitas", L.selo("mãos feitas, humor em dia", "beleza-unhas")),
  lt("bel-l-horario-vago", L.oval("Horário vago", "hoje à tarde")),
];
