/* Figurinhas do segmento Engenharia (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { carimboNome, escudo, fig, frase, lista, listrada, mancha, placa, selo, teclas, triangulo, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // humor e orgulho da área
  fig("eng-planilha", "Na planilha fechou", "planilha calculo orcamento humor", frase("preto", ["Na planilha", "fechou"])),
  fig("eng-obra-assim", "Obra é assim mesmo", "obra imprevisto humor", mancha("obra é assim", "mesmo", "creme")),
  fig("eng-papel", "O papel aceita tudo", "papel projeto execucao humor", frase("cor", ["O papel aceita", "tudo"])),
  fig("eng-ctrl-z", "Ctrl Z na obra", "ctrl z desfazer atalho obra humor", teclas("Ctrl", "Z", "na obra não existe")),
  // placas e selos
  fig("eng-cuidado", "Cuidado: engenheira trabalhando", "placa cuidado engenheira trabalhando", placa("Cuidado", "Engenheira", "trabalhando")),
  fig("eng-prazo", "Cuidado: prazo apertado", "triangulo atencao prazo cronograma", triangulo("Cuidado", "Prazo apertado")),
  fig("eng-area-de-obra", "Área de obra", "fita zebrada area obra isolamento", listrada("Área de obra")),
  fig("eng-selo", "Do projeto à entrega", "selo engenharia civil projeto entrega", selo("Engenharia civil", "calculado", "Do projeto à entrega")),
  fig("eng-orgulho", "Orgulho de ser engenheira", "escudo orgulho engenheira turma", escudo("Orgulho de ser", "Engenheira", "Calcula e resolve")),
  // utilitários do story
  fig("eng-vistoria", "Vistoria de hoje", "vistoria lista inspecao caderno", lista("Vistoria de hoje", "Estrutura", "Elétrica", "Hidráulica")),
  fig("eng-identificacao", "Carimbo com CREA", "crea nome engenheiro responsavel tecnico carimbo", carimboNome("Nome Sobrenome", "Eng. civil, CREA 000000")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("eng-l-obra-em-dia", L.contornoCheia("Obra", "em dia")),
  lt("eng-l-concretagem", L.diaDe("dia de", "Concretagem")),
  lt("eng-l-seguranca", L.raios("capacete", "Segurança", "em primeiro lugar")),
  lt("eng-l-no-prumo", L.objetoMeio("Tá", "engenharia-nivel", "no", "prumo")),
  lt("eng-l-etapa", L.linhaBolinha("Etapa concluída", "cronograma da semana")),
  lt("eng-l-mediu", L.balao("Mediu duas vezes? Então corta.", "engenharia-trena")),
  lt("eng-l-vistoria", L.italica("Vistoria", "laudo técnico")),
  lt("eng-l-visita-tecnica", L.marcaTexto("Visita técnica", "hoje")),
  lt("eng-l-bom-dia-obra", L.arco("café forte e projeto aprovado", "engenharia-caneca", "Bom dia, obra")),
  lt("eng-l-orcamento", L.pesadaCapsula("Orçamento", "fale com o engenheiro")),
  lt("eng-l-na-obra", L.tresLinhas("status", "Na obra", "volto com poeira")),
  lt("eng-l-entregue", L.louro("Entregue", "no prazo")),
];
