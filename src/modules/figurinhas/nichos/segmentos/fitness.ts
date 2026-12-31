/* Figurinhas do segmento Fitness (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { carimbo, carimboNome, cursiva, escudo, fig, frase, lista, mancha, quadrinhos, selo, triangulo, type FigNicho } from "../formatos";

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
];
