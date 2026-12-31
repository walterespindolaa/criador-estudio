/* Figurinhas do segmento Papelaria (Walter, 31/12/2026). Arte própria do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Servem pra "prender" foto e outras figurinhas no story.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Walter, 31/12/2026: as peças de OBJETO desenhadas em código saíram daqui ("ta mt zoado esses...
   assim como vc fez ta mt generico todos"). Os objetos deste segmento agora são as figurinhas
   pintadas, cadastradas em ../pintadas.ts. Aqui ficam só as peças de texto (frase, placa, selo,
   utilitário), em que a pessoa troca o texto e a cor. */
import { fig, postit, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  fig("pap-bilhete", "Bilhete colado", "bilhete post it recado lembrete", { ...postit("não", "esquecer"), paleta: "obra" }),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("pap-l-feito-a-mao", L.italica("Feito à mão", "com carinho")),
  lt("pap-l-planner", L.cursivaPesada("planner do", "Mês")),
  lt("pap-l-nao-esquecer", L.objetoMeio("Não", "papelaria-clipe-rosa", "esquecer", "de jeito nenhum")),
  lt("pap-l-anota-ai", L.lembrete("papelaria-post-it", "Anota aí pra não esquecer.", "recado")),
  lt("pap-l-lista", L.diaDe("lista de", "Hoje")),
  lt("pap-l-memorias", L.arco("guardado com carinho", "papelaria-coracao-de-papel", "Memórias")),
  lt("pap-l-prioridade", L.rabisco("isso aqui é", "prioridade")),
  lt("pap-l-ideias", L.pastel("Ideias", "pra tirar do papel")),
  lt("pap-l-meta", L.marcaTexto("Meta da semana", "organizar tudo")),
  lt("pap-l-diario", L.oval("Diário", "páginas de hoje")),
];
