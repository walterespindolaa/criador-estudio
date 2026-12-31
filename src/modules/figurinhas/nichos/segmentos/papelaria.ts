/* Figurinhas do segmento Papelaria (Walter, 31/12/2026). Arte própria do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Servem pra "prender" foto e outras figurinhas no story.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { fig, fita, objeto, postit, type FigNicho } from "../formatos";
import { I } from "../icones";

export const figurinhas: FigNicho[] = [
  fig("pap-tachinha", "Tachinha", "tachinha percevejo prender mural", objeto(I.tachinha)),
  fig("pap-tachinha-azul", "Tachinha azul", "tachinha percevejo azul prender", { ...objeto(I.tachinha), paleta: "azul" }),
  fig("pap-tachinha-amarela", "Tachinha amarela", "tachinha percevejo amarela prender", { ...objeto(I.tachinha), paleta: "obra" }),
  fig("pap-clipe", "Clipe de papel", "clipe papel prender", objeto(I.clipe)),
  fig("pap-prendedor", "Prendedor de papel", "prendedor papel binder", { ...objeto(I.prendedor), paleta: "preto" }),
  fig("pap-pregador", "Pregador de madeira", "pregador madeira varal foto", objeto(I.pregador)),
  fig("pap-alfinete", "Alfinete de segurança", "alfinete seguranca prender", objeto(I.alfinete)),
  fig("pap-fita-lisa", "Fita adesiva lisa", "fita adesiva washi lisa colar", fita("lisa")),
  fig("pap-fita-xadrez", "Fita adesiva xadrez", "fita adesiva washi xadrez colar", fita("xadrez")),
  fig("pap-fita-bolinha", "Fita adesiva de bolinha", "fita adesiva washi bolinha poa colar", fita("bolinha")),
  fig("pap-fita-crepe", "Fita crepe", "fita crepe rasgada colar", fita("crepe")),
  fig("pap-bilhete", "Bilhete colado", "bilhete post it recado lembrete", { ...postit("não", "esquecer"), paleta: "obra" }),
];
