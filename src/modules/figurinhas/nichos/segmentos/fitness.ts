/* Figurinhas do segmento Fitness (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { aviso, bateria, carimbo, checklist, cursiva, escudo, fig, frase, icoFrase, objeto, quadrinhos, selo, triangulo, type FigNicho } from "../formatos";
import { I } from "../icones";

export const figurinhas: FigNicho[] = [
  // objetos do ofício
  fig("fit-halter", "Halter", "halter peso musculacao", objeto(I.halter)),
  fig("fit-kettlebell", "Kettlebell", "kettlebell peso funcional", objeto(I.kettlebell)),
  fig("fit-coqueteleira", "Coqueteleira", "coqueteleira shake pos treino", objeto(I.coqueteleira, "Pós-treino")),
  fig("fit-whey", "Pote de proteína", "pote proteina whey suplemento", objeto(I.whey)),
  fig("fit-mascote", "Gato fortão", "gato fortao mascote treino humor", objeto(I.gatoForte, "Hoje tem")),
  // humor e orgulho da área
  fig("fit-bateria", "Bateria: falta proteína", "bateria energia proteina cansado humor", bateria("Bateria", "falta proteína")),
  fig("fit-so-mais-uma", "Só mais uma", "so mais uma repeticao serie humor", icoFrase(I.biceps, "preto", "Só mais", "uma")),
  fig("fit-repete", "Come, dorme, treina, repete", "come dorme treina repete rotina", frase("cor", ["Come, dorme,", "treina,", "repete"])),
  fig("fit-era", "Na minha era fitness", "era fitness fase rotina", cursiva("preto", "na minha era", "fitness")),
  fig("fit-foco", "Foco", "foco concentracao quadradinhos", quadrinhos("FOCO", "e constância")),
  fig("fit-descanso", "Descanso também é treino", "descanso recuperacao treino", frase("branco", ["Descanso", "também é", "treino"], 0)),
  // placas e selos
  fig("fit-anticardio", "Clube do anticárdio", "clube anticardio selo humor esteira", selo(I.halter, "Clube do anticárdio", "Membro oficial")),
  fig("fit-rato", "Rato de academia certificado", "rato academia certificado escudo humor", escudo("Certificado", "Rato", "de academia")),
  fig("fit-treino-pago", "Treino pago", "treino pago feito carimbo", carimbo("Treino pago", "Hoje teve")),
  fig("fit-dia-de-perna", "Cuidado: dia de perna", "dia de perna atencao humor escada", triangulo("Cuidado", "Dia de perna")),
  // utilitários do story
  fig("fit-treino-de-hoje", "Treino de hoje", "treino hoje lista exercicios ficha", checklist("Treino de hoje", "Agachamento", "Leg press", "Panturrilha")),
  fig("fit-identificacao", "Identificação com CREF", "cref nome personal profissional", aviso(I.cronometro, "Personal, CREF 000000-G/UF", "Nome Sobrenome")),
];
