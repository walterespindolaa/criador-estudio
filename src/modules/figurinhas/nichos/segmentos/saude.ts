/* Figurinhas do segmento Saúde (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno).
   Segmento novo da segunda leva: frases do jeito que o profissional de saúde fala no consultório. */
import { carimbo, carimboNome, cursiva, fig, frase, lista, pautado, plaquinha, selo, ticket, type FigNicho } from "../formatos";

export const figurinhas: FigNicho[] = [
  // humor e cuidado
  fig("sau-plantao", "Sobrevivi ao plantão", "plantao sobrevivi humor hospital", frase("preto", ["Sobrevivi ao", "plantão"])),
  fig("sau-cuide", "Cuide de você", "cuide de voce autocuidado saude", cursiva("cor", "Cuide de", "você", "Sua saúde agradece")),
  // placas e selos
  fig("sau-retorno", "Retorno marcado", "retorno marcado consulta carimbo", carimbo("Retorno marcado", "Te espero")),
  fig("sau-check-up", "Check-up em dia", "check up exames prevencao selo", selo("Check-up", "em dia", "Prevenir é cuidar")),
  fig("sau-em-atendimento", "Em atendimento", "em atendimento consulta plaquinha porta", plaquinha("Em atendimento", "Já te chamo")),
  // utilitários do story
  fig("sau-agenda", "Agenda aberta", "agenda aberta consulta marcar horario", ticket("Agenda aberta", "Marque sua consulta")),
  fig("sau-orientacao", "Orientação do dia", "orientacao dica saude caderno", pautado("Orientação do dia", "Beba água e durma bem")),
  fig("sau-receita", "Receita de hoje", "receita lista habitos saude", lista("Receita de hoje", "Água", "Sono em dia", "Movimento")),
  fig("sau-identificacao", "Carimbo com registro", "crm cro crefito crn nome registro carimbo", carimboNome("Dra. Nome Sobrenome", "CRM 000000 UF")),
];
