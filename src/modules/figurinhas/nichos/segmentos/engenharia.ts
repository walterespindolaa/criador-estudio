/* Figurinhas do segmento Engenharia (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Walter, 31/12/2026: as peças de OBJETO desenhadas em código saíram daqui ("ta mt zoado esses...
   assim como vc fez ta mt generico todos"). Os objetos deste segmento agora são as figurinhas
   pintadas, cadastradas em ../pintadas.ts. Aqui ficam só as peças de texto (frase, placa, selo,
   utilitário), em que a pessoa troca o texto e a cor. */
import { aviso, balao, checklist, duplo, escudo, fig, frase, icoFrase, listrada, placa, selo, teclas, triangulo, type FigNicho } from "../formatos";
import { I } from "../icones";

export const figurinhas: FigNicho[] = [
  // humor e orgulho da área
  fig("eng-planilha", "Na planilha fechou", "planilha calculo orcamento humor", frase("preto", ["Na planilha", "fechou"])),
  fig("eng-confia", "Confia, sou engenheiro", "confia engenheiro orgulho", icoFrase(I.capaceteObra, "branco", "Confia,", "sou engenheiro")),
  fig("eng-obra-assim", "Obra é assim mesmo", "obra imprevisto humor", balao("branco", "Obra é assim", "mesmo")),
  fig("eng-papel", "O papel aceita tudo", "papel projeto execucao humor", frase("cor", ["O papel", "aceita tudo"])),
  fig("eng-ctrl-z", "Ctrl Z na obra", "ctrl z desfazer atalho obra humor", teclas("Ctrl", "Z", "na obra não existe")),
  // placas e selos
  fig("eng-cuidado", "Cuidado: engenheira trabalhando", "placa cuidado engenheira trabalhando", placa("Cuidado", "Engenheira", "trabalhando")),
  fig("eng-prazo", "Cuidado: prazo apertado", "triangulo atencao prazo cronograma", triangulo("Cuidado", "Prazo apertado")),
  fig("eng-area-de-obra", "Área de obra", "fita zebrada area obra isolamento", listrada("Área de obra")),
  fig("eng-selo", "Do projeto à entrega", "selo engenharia civil projeto entrega", selo(I.engrenagens, "Engenharia civil", "Do projeto à entrega")),
  fig("eng-orgulho", "Orgulho de ser engenheira", "escudo orgulho engenheira turma", escudo("Orgulho de ser", "Engenheira", "Calcula e resolve")),
  // utilitários do story
  fig("eng-vistoria", "Vistoria de hoje", "vistoria checklist inspecao", checklist("Vistoria de hoje", "Estrutura", "Elétrica", "Hidráulica")),
  fig("eng-antes-depois", "Antes e depois", "antes depois obra reforma", duplo("Antes", "Depois", "seta")),
  fig("eng-identificacao", "Identificação com CREA", "crea nome engenheiro responsavel tecnico", aviso(I.nivel, "Eng. civil, CREA 000000", "Nome Sobrenome")),
];
