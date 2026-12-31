/* Figurinhas do segmento Fotografia e Eventos (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases de quem fotografa e de quem faz festa.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, faixa, lista, plaquinha, selo, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("eve-data", "Data reservada", "data reservada contrato carimbo", carimbo("Data reservada", "Contrato assinado")),
  fig("eve-orcamento", "Orçamento aberto", "orcamento aberto agenda proximo ano", ticket("Orçamento aberto", "Agenda do próximo ano")),
  fig("eve-guarde", "Guarde a data", "guarde a data convite festa selo", selo("Guarde", "a data", "Vem festa por aí")),
  fig("eve-gravando", "Gravando", "gravando silencio set plaquinha", plaquinha("Gravando", "Silêncio no set")),
  fig("eve-checklist", "Checklist da festa", "checklist festa bolo musica fotos lista", lista("Checklist da festa", "Bolo", "Música", "Fotos")),
  fig("eve-previa", "Prévia do ensaio", "previa ensaio fotos faixa", faixa("Prévia do ensaio")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("eve-l-data-reservada", L.capsulaOuro("Data reservada", "contrato assinado")),
  lt("eve-l-orcamento", L.italica("Orçamento aberto", "agenda do próximo ano")),
  lt("eve-l-ensaio", L.diaDe("dia de", "Ensaio")),
  lt("eve-l-gravacao", L.objetoMeio("Hoje", "eventos-claquete", "tem", "gravação")),
  lt("eve-l-brinde", L.arco("o grande dia chegou", "eventos-champanhe", "Um brinde")),
  lt("eve-l-bolo", L.balao("Bolo cortado, festa aprovada.", "eventos-bolo")),
  lt("eve-l-bastidores", L.tresLinhas("making of", "Bastidores", "do evento")),
  lt("eve-l-previa", L.palavraIcone("camera", "Prévia", "do ensaio de hoje")),
  lt("eve-l-sim", L.louro("Eles disseram", "sim")),
  lt("eve-l-festa", L.gordinha("Festa", "montagem concluída")),
  lt("eve-l-decoracao", L.linhaBolinha("Detalhe da decoração", "cada cantinho pensado")),
  lt("eve-l-por-ultimo", L.rabisco("fotógrafa come", "por último")),
];
