/* Figurinhas do segmento Dia a dia (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { cursiva, fig, lista, mancha, patchCoracao, tag, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // rotina
  fig("dia-bom-dia", "Bom dia", "bom dia manha rotulo", cursiva("creme", "Pra você", "bom dia"), "rotina"),
  fig("dia-lista", "Lista de hoje", "lista hoje rotina tarefas caderno", lista("Hoje", "Skincare", "Treino", "Ler dez páginas"), "rotina"),
  // patches bordados, pra combinar com os pintados
  fig("dia-amor-proprio", "Amor próprio", "amor proprio coracao patch", patchCoracao("amor", "próprio"), "patches"),
  fig("dia-sorte", "Sorte", "sorte etiqueta palavra bordada", tag("sorte"), "patches"),
  fig("dia-paz", "Modo paz", "modo paz calma etiqueta bordada", tag("modo paz", "preto"), "patches"),
  // verão e praia
  fig("dia-partiu-praia", "Partiu praia", "partiu praia verao lettering", mancha("partiu", "praia"), "verao"),
  fig("dia-verao", "Verão", "verao etiqueta palavra bordada", tag("verão", "branco"), "verao"),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("dia-l-rotina", L.cursivaPesada("minha", "Rotina"), "rotina"),
  lt("dia-l-diario", L.diaDe("diário de", "Hoje"), "rotina"),
  lt("dia-l-cafe-e-coragem", L.objetoMeio("Café", "rotina-cafe-gelado", "e", "coragem"), "rotina"),
  lt("dia-l-uma-coisa", L.lembrete("rotina-planner", "Uma coisa de cada vez.", "lembrete de hoje"), "rotina"),
  lt("dia-l-domingo", L.italica("Domingo", "sem pressa nenhuma"), "rotina"),
  lt("dia-l-boa-noite", L.neon("Boa noite", "até amanhã"), "rotina"),
  lt("dia-l-devagar", L.aspas("Devagar também é um ritmo.", "nota pra mim"), "rotina"),
  lt("dia-l-produtivo", L.ondulado("Dia produtivo", "ou quase"), "rotina"),
  lt("dia-l-amor-proprio", L.arco("sorte de quem me tem", "patch-coracao", "Amor próprio"), "patches"),
  lt("dia-l-fofo", L.pastel("Fofo", "demais pra lidar"), "patches"),
  lt("dia-l-hoje-tem-praia", L.objetoMeio("Hoje", "verao-sol", "tem", "praia"), "verao"),
  lt("dia-l-pe-na-areia", L.sobreposta("Verão", "pé na areia"), "verao"),
  lt("dia-l-fui", L.rabisco("avisa que eu", "fui"), "verao"),
];
