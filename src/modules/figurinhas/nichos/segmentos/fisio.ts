/* Figurinhas do segmento Fisioterapia e Pilates (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases do estúdio e do consultório.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, carimboNome, lista, plaquinha, selo, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("fis-agenda", "Agenda aberta", "agenda aberta aula sessao marcar", ticket("Agenda aberta", "Aulas e sessões")),
  fig("fis-exercicio", "Exercício de casa", "exercicio casa alongar fortalecer lista", lista("Exercício de casa", "Alongar", "Fortalecer", "Respirar")),
  fig("fis-em-atendimento", "Em atendimento", "em atendimento sessao plaquinha porta", plaquinha("Em atendimento", "Já retorno")),
  fig("fis-aula-feita", "Aula feita", "aula feita pilates carimbo", carimbo("Aula feita", "O corpo agradece")),
  fig("fis-postura", "Postura em dia", "postura em dia movimento selo", selo("Postura", "em dia", "Movimento é cuidado")),
  fig("fis-identificacao", "Carimbo com CREFITO", "crefito nome fisioterapeuta registro carimbo", carimboNome("Nome Sobrenome", "Fisioterapeuta, CREFITO 000000-F")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("fis-l-pilates", L.diaDe("dia de", "Pilates")),
  lt("fis-l-movimento", L.italica("Movimento", "do seu jeito, no seu ritmo")),
  lt("fis-l-agenda", L.capsulaOuro("Agenda aberta", "aulas e sessões")),
  lt("fis-l-postura", L.objetoMeio("Postura", "fisio-coluna", "em", "dia")),
  lt("fis-l-alongou", L.balao("Alongou hoje? A coluna agradece.", "fisio-tapete")),
  lt("fis-l-sessao", L.tresLinhas("hoje tem", "Sessão", "de reabilitação")),
  lt("fis-l-corpo", L.contornoCheia("Corpo", "em movimento")),
  lt("fis-l-respira", L.selo("respira, alonga e solta", "fisio-bola")),
  lt("fis-l-exercicio", L.linhaBolinha("Exercício da semana", "faz devagar")),
  lt("fis-l-senta-direito", L.ondulado("Senta direito", "recado da fisio")),
  lt("fis-l-avaliacao", L.palavraIcone("coluna", "Avaliação", "com hora marcada")),
  lt("fis-l-experimental", L.oval("Aula experimental", "pilates")),
];
