/* Figurinhas do segmento Direito (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno).
   Segmento novo da segunda leva: frases do jeito que advogada e advogado falam com cliente. */
import { carimbo, carimboNome, duplo, fig, frase, placa, rotulador, selo, ticket, triangulo, type FigNicho } from "../formatos";

export const figurinhas: FigNicho[] = [
  // humor e orgulho da área
  fig("dir-depende", "A resposta é: depende", "depende resposta humor advogado", frase("creme", ["A resposta é:", "depende"])),
  fig("dir-seu-direito", "É seu direito", "seu direito voce sabia informacao", frase("cor", ["Você sabia? É", "seu direito"])),
  fig("dir-audiencia", "Em audiência, já volto", "audiencia ja volto humor rotulo", rotulador("EM AUDIÊNCIA, JÁ VOLTO")),
  // placas e selos
  fig("dir-causa-ganha", "Causa ganha", "causa ganha vitoria carimbo", carimbo("Causa ganha", "Justiça feita")),
  fig("dir-leia", "Leia antes de assinar", "leia antes assinar contrato placa atencao", placa("Atenção", "Leia antes", "de assinar")),
  fig("dir-prazo", "Prazo correndo", "prazo correndo atencao triangulo", triangulo("Atenção", "Prazo correndo")),
  fig("dir-sigilo", "Atendimento sigiloso", "sigilo atendimento confianca selo", selo("Atendimento", "sigiloso", "Seu caso em boas mãos")),
  // utilitários do story
  fig("dir-consulta", "Consulta agendada", "consulta agendada horario marcado", ticket("Consulta agendada", "Atendimento com hora marcada")),
  fig("dir-pode", "Pode ou não pode", "pode nao pode quiz duvida", duplo("Pode", "Não pode")),
  fig("dir-identificacao", "Carimbo com OAB", "oab nome advogada advogado registro carimbo", carimboNome("Nome Sobrenome", "Advogada, OAB/UF 000000")),
];
