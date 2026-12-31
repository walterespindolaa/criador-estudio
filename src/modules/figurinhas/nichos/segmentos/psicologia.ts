/* Figurinhas do segmento Psicologia (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases de acolhimento, sem promessa de cura.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimboNome, pautado, plaquinha, selo, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("psi-cuidado", "Terapia é cuidado", "terapia cuidado saude mental selo", selo("Terapia", "é cuidado", "Saúde mental importa")),
  fig("psi-horario", "Horário disponível", "horario disponivel vaga sessao plaquinha", plaquinha("Horário disponível", "Quinta, às 15h")),
  fig("psi-online", "Atendimento online", "atendimento online sessao agendar", ticket("Atendimento online", "Agende sua sessão")),
  fig("psi-em-sessao", "Em sessão", "em sessao ja retorno plaquinha porta", plaquinha("Em sessão", "Já retorno", "branco")),
  fig("psi-reflexao", "Reflexão do dia", "reflexao do dia pensamento caderno", pautado("Reflexão do dia", "Escreva aqui")),
  fig("psi-identificacao", "Carimbo com CRP", "crp nome psicologa registro carimbo", carimboNome("Nome Sobrenome", "Psicóloga, CRP 00/00000")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("psi-l-terapia", L.diaDe("dia de", "Terapia")),
  lt("psi-l-um-passo", L.italica("Um passo por vez", "no seu tempo")),
  lt("psi-l-online", L.oval("Atendimento online", "horários da semana")),
  lt("psi-l-sentir", L.aspas("Sentir também é parte do caminho.", "recado de hoje")),
  lt("psi-l-se-escutou", L.lembrete("psicologia-caderno-com-cha", "Você já se escutou hoje?", "pausa do dia")),
  lt("psi-l-terapia-em-dia", L.arco("cuidar da mente é cuidar da vida", "psicologia-cerebro-de-flores", "Terapia em dia")),
  lt("psi-l-horario", L.linhaBolinha("Horário disponível", "me chama pra agendar")),
  lt("psi-l-tudo-bem", L.balao("Tá tudo bem não estar bem.", "psicologia-coracao-com-curativo")),
  lt("psi-l-respira", L.sobreposta("Respira", "devagar")),
  lt("psi-l-alma-leve", L.ondulado("Terapia feita, alma leve", "sessão de hoje")),
  lt("psi-l-acolhimento", L.silabas("A CO LHI MEN TO", "Acolhimento", "psicologia-planta")),
  lt("psi-l-sessao", L.pesadaCapsula("Sessão", "sigilo e escuta")),
];
