/* Figurinhas do segmento Odontologia (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases do consultório do dentista.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, carimboNome, duplo, lista, plaquinha, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("odo-agenda", "Agenda aberta", "agenda aberta avaliacao marcar horario", ticket("Agenda aberta", "Marque sua avaliação")),
  fig("odo-sorriso-novo", "Sorriso novo", "sorriso novo resultado carimbo", carimbo("Sorriso novo", "Resultado de hoje")),
  fig("odo-antes-depois", "Antes e depois", "antes depois resultado tratamento", duplo("Antes", "Depois", "seta")),
  fig("odo-horario", "Horário vago", "horario vago encaixe hoje plaquinha", plaquinha("Horário vago", "Hoje, às 16h")),
  fig("odo-cuidados", "Cuidados em casa", "cuidados casa escovar fio dental lista", lista("Cuidados em casa", "Escovar", "Fio dental", "Voltar em 6 meses")),
  fig("odo-identificacao", "Carimbo com CRO", "cro nome dentista registro carimbo", carimboNome("Dra. Nome Sobrenome", "CRO 00000 UF")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("odo-l-clareamento", L.diaDe("dia de", "Clareamento")),
  lt("odo-l-paciente", L.tresLinhas("hoje tem", "Paciente", "do dia")),
  lt("odo-l-antes-depois", L.italica("Antes & depois", "resultado de hoje")),
  lt("odo-l-agendou", L.moldura("Já agendou seu horário?", "agenda aberta")),
  lt("odo-l-sorria", L.objetoMeio("Sorria", "odonto-dente", "mais", "o dentista aprova")),
  lt("odo-l-sorriso-em-dia", L.selo("sorriso em dia, consulta em dia", "odonto-dente")),
  lt("odo-l-fio-dental", L.balao("Fio dental todo dia, combinado?", "odonto-fio-dental")),
  lt("odo-l-sorrisos", L.pastel("Sorrisos", "por aqui é rotina")),
  lt("odo-l-primeira-consulta", L.capsulaOuro("Primeira consulta", "agende a sua")),
  lt("odo-l-prevencao", L.palavraIcone("dente", "Prevenção", "consulta de rotina")),
  lt("odo-l-sem-medo", L.ondulado("Sem medo de dentista", "aqui é tranquilo")),
  lt("odo-l-manutencao", L.silabas("MA NU TEN ÇÃO", "Manutenção", "odonto-aparelho")),
];
