/* Figurinhas do segmento Fitness (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { carimbo, carimboNome, cursiva, escudo, fig, frase, lista, mancha, quadrinhos, selo, triangulo, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // humor e orgulho da área
  fig("fit-so-mais-uma", "Só mais uma", "so mais uma repeticao serie humor", mancha("só mais", "uma", "preto")),
  fig("fit-repete", "Come, dorme, treina, repete", "come dorme treina repete rotina", frase("cor", ["Come, dorme, treina,", "repete"])),
  fig("fit-era", "Na minha era fitness", "era fitness fase rotina", cursiva("preto", "na minha era", "fitness")),
  fig("fit-foco", "Foco", "foco concentracao pecinhas letras", quadrinhos("FOCO", "e constância")),
  fig("fit-descanso", "Descanso também é treino", "descanso recuperacao treino", frase("creme", ["Descanso", "também é treino"], 0)),
  // placas e selos
  fig("fit-anticardio", "Clube do anticárdio", "clube anticardio selo humor esteira", selo("Clube do anticárdio", "membro", "Carteirinha oficial")),
  fig("fit-rato", "Rato de academia certificado", "rato academia certificado escudo humor", escudo("Certificado", "Rato", "de academia")),
  fig("fit-treino-pago", "Treino pago", "treino pago feito carimbo", carimbo("Treino pago", "Hoje teve")),
  fig("fit-dia-de-perna", "Cuidado: dia de perna", "dia de perna atencao humor escada", triangulo("Cuidado", "Dia de perna")),
  // utilitários do story
  fig("fit-treino-de-hoje", "Treino de hoje", "treino hoje lista exercicios ficha caderno", lista("Treino de hoje", "Agachamento", "Leg press", "Panturrilha")),
  fig("fit-identificacao", "Carimbo com CREF", "cref nome personal profissional carimbo", carimboNome("Nome Sobrenome", "Personal, CREF 000000-G/UF")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("fit-l-treino-pago", L.contornoCheia("Treino", "pago")),
  lt("fit-l-dia-de-perna", L.objetoMeio("Dia", "fitness-halter", "de", "perna")),
  lt("fit-l-sem-desculpa", L.marcaTexto("Sem desculpa", "hoje")),
  lt("fit-l-bora-treinar", L.neon("Bora treinar", "sem negociar com a preguiça")),
  lt("fit-l-modo-treino", L.raios("haltere", "Modo treino", "ativado")),
  lt("fit-l-dificil", L.aspas("O difícil de hoje é o aquecimento de amanhã.", "recado do treino")),
  lt("fit-l-shake", L.arco("vim pelo treino, fiquei pelo pós", "fitness-coqueteleira", "Shake na mão")),
  lt("fit-l-forca", L.gordinha("Força", "e constância")),
  lt("fit-l-carga-nova", L.linhaBolinha("Carga nova", "progresso da semana")),
  lt("fit-l-descanso", L.sobreposta("Descanso", "também é treino")),
  lt("fit-l-cheguei", L.balao("Cheguei. Agora o corpo que lute.", "fitness-capivara")),
  lt("fit-l-constancia", L.italica("Constância", "um treino por vez")),
];
