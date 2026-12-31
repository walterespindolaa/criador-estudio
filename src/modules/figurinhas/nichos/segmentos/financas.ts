/* Figurinhas do segmento Finanças e Contabilidade (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases do contador e do escritório.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, carimboNome, lista, pautado, placa, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("fin-prazo", "Prazo do imposto", "prazo imposto atencao vencimento placa", placa("Atenção", "Prazo do", "imposto")),
  fig("fin-dica", "Dica do contador", "dica contador caderno", pautado("Dica do contador", "Escreva sua dica aqui")),
  fig("fin-em-dia", "Imposto em dia", "imposto em dia declarado carimbo", carimbo("Imposto em dia", "Tudo declarado")),
  fig("fin-agenda", "Agenda aberta", "agenda aberta contador atendimento", ticket("Agenda aberta", "Fale com o contador")),
  fig("fin-declarar", "Pra declarar", "declarar informes recibos notas lista", lista("Pra declarar", "Informes", "Recibos", "Notas")),
  fig("fin-identificacao", "Carimbo com CRC", "crc nome contador registro carimbo", carimboNome("Nome Sobrenome", "Contador, CRC 000000/O")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("fin-l-imposto", L.diaDe("prazo do", "Imposto")),
  lt("fin-l-dica", L.italica("Dica do contador", "anota pra não esquecer")),
  lt("fin-l-fechamento", L.pesadaCapsula("Fechamento", "do mês em dia")),
  lt("fin-l-guarda", L.objetoMeio("Guarda", "financas-cofrinho", "um", "pouquinho")),
  lt("fin-l-prazo", L.lembrete("financas-calendario", "O prazo vence nesta semana.", "lembrete do escritório")),
  lt("fin-l-nota-fiscal", L.balao("Nota fiscal, por favor.", "financas-calculadora")),
  lt("fin-l-resultado", L.palavraIcone("grafico", "Resultado", "balanço do mês")),
  lt("fin-l-abra-empresa", L.capsulaOuro("Abra sua empresa", "fale com a gente")),
  lt("fin-l-dorme", L.rabisco("contador também", "dorme")),
  lt("fin-l-renda", L.marcaTexto("Imposto de renda", "já separou os papéis?")),
  lt("fin-l-reserva", L.arco("quem guarda sempre tem", "financas-moedas-e-notas", "Reserva")),
  lt("fin-l-fechada", L.tresLinhas("planilha", "Fechada", "sem um centavo sobrando")),
];
