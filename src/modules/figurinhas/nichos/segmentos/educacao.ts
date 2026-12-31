/* Figurinhas do segmento Educação (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases da professora e da escola.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, faixa, lista, pautado, plaquinha, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("edu-matriculas", "Matrículas abertas", "matriculas abertas vagas faixa", faixa("Matrículas abertas")),
  fig("edu-aula", "Aula nova", "aula nova hoje horario", ticket("Aula nova", "Hoje, às 19h")),
  fig("edu-dica", "Dica de estudo", "dica estudo caderno", pautado("Dica de estudo", "Escreva sua dica aqui")),
  fig("edu-aprovado", "Aprovado", "aprovado parabens resultado carimbo", carimbo("Aprovado", "Parabéns")),
  fig("edu-tarefa", "Tarefa de casa", "tarefa casa licao lista", lista("Tarefa de casa", "Ler o capítulo", "Resumo", "Exercícios")),
  fig("edu-em-aula", "Em aula", "em aula intervalo plaquinha", plaquinha("Em aula", "Volto no intervalo")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("edu-l-matriculas", L.capsulaOuro("Matrículas abertas", "garanta sua vaga")),
  lt("edu-l-aula-nova", L.cursivaPesada("hoje tem", "Aula nova")),
  lt("edu-l-prova", L.diaDe("dia de", "Prova")),
  lt("edu-l-estudar", L.objetoMeio("Bora", "educacao-livros", "estudar", "sem drama")),
  lt("edu-l-desenhe", L.balao("Entendeu ou quer que desenhe?", "educacao-lapis-e-borracha")),
  lt("edu-l-revisao", L.lembrete("educacao-caderno", "Revisão de hoje: só vinte minutinhos.", "lembrete da prof")),
  lt("edu-l-aprovada", L.selo("aprovada com louvor", "educacao-capelo")),
  lt("edu-l-formatura", L.italica("Formatura", "valeu cada página")),
  lt("edu-l-duvida", L.moldura("Qual a sua dúvida de hoje?", "pergunta pra prof")),
  lt("edu-l-recreio", L.pastel("Recreio", "o melhor horário")),
  lt("edu-l-dica", L.linhaBolinha("Dica de estudo", "anota aí")),
  lt("edu-l-turma-nova", L.marcaTexto("Turma nova", "últimas vagas")),
];
