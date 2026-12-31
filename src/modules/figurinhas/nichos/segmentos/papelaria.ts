/* Figurinhas do segmento Papelaria (Walter, 31/12/2026). Arte própria do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Servem pra "prender" foto e outras figurinhas no story.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Walter, 31/12/2026: as peças de OBJETO desenhadas em código saíram daqui ("ta mt zoado esses...
   assim como vc fez ta mt generico todos"). Os objetos deste segmento agora são as figurinhas
   pintadas, cadastradas em ../pintadas.ts. Aqui ficam só as peças de texto (frase, placa, selo,
   utilitário), em que a pessoa troca o texto e a cor. */
import { fig, postit, type FigNicho } from "../formatos";

export const figurinhas: FigNicho[] = [
  fig("pap-bilhete", "Bilhete colado", "bilhete post it recado lembrete", { ...postit("não", "esquecer"), paleta: "obra" }),
];
