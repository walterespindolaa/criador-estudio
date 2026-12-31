/* Figurinhas do segmento Nutrição (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases do jeito que a nutri fala, sem promessa de emagrecimento nem de resultado de saúde.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, carimboNome, duplo, lista, pautado, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("nut-plano", "Plano alimentar", "plano alimentar cardapio individual carimbo", carimbo("Plano alimentar", "Feito pra você")),
  fig("nut-receita", "Receita do dia", "receita do dia preparo caderno", pautado("Receita do dia", "Escreva o preparo aqui")),
  fig("nut-agenda", "Agenda aberta", "agenda aberta consulta marcar horario", ticket("Agenda aberta", "Marque sua consulta")),
  fig("nut-feira", "Lista da feira", "lista feira compras frutas legumes", lista("Lista da feira", "Folhas", "Frutas", "Legumes")),
  fig("nut-mito", "Mito ou verdade", "mito verdade quiz alimentacao", duplo("Mito", "Verdade")),
  fig("nut-identificacao", "Carimbo com CRN", "crn nome nutricionista registro carimbo", carimboNome("Nome Sobrenome", "Nutricionista, CRN 00000")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("nut-l-prato-do-dia", L.tresLinhas("hoje tem", "Prato", "do dia")),
  lt("nut-l-sem-culpa", L.cursivaPesada("comer bem", "sem culpa")),
  lt("nut-l-agua", L.objetoMeio("Bora", "nutricao-garrafa", "beber", "água")),
  lt("nut-l-comida-de-verdade", L.selo("comida de verdade todo dia", "nutricao-salada")),
  lt("nut-l-marmitas", L.lembrete("nutricao-marmita", "Já montou as marmitas da semana?", "lembrete da nutri")),
  lt("nut-l-equilibrio", L.italica("Equilíbrio", "sem terrorismo no prato")),
  lt("nut-l-fala-com-a-nutri", L.botao("maca", "Fala com a nutri")),
  lt("nut-l-colorido", L.pastel("Colorido", "quanto mais cor no prato, melhor")),
  lt("nut-l-feira", L.diaDe("dia de", "Feira")),
  lt("nut-l-abacate", L.balao("Abacate é vida. Pode confiar.", "nutricao-abacate")),
  lt("nut-l-no-prato", L.moldura("O que tem no seu prato hoje?", "me conta")),
  lt("nut-l-agenda", L.oval("Agenda aberta", "consultas da semana")),
];
