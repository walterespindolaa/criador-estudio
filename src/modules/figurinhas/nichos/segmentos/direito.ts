/* Figurinhas do segmento Direito (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno).
   Segmento novo da segunda leva: frases do jeito que advogada e advogado falam com cliente. */
import { carimbo, carimboNome, duplo, fig, frase, placa, rotulador, selo, ticket, triangulo, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // humor e orgulho da área
  fig("dir-depende", "A resposta é: depende", "depende resposta humor advogado", frase("creme", ["A resposta é:", "depende"])),
  fig("dir-seu-direito", "É seu direito", "seu direito voce sabia informacao", frase("cor", ["Você sabia? É", "seu direito"])),
  fig("dir-audiencia", "Em audiência, já volto", "audiencia ja volto humor rotulo", rotulador("EM AUDIÊNCIA, JÁ VOLTO")),
  // placas e selos
  fig("dir-causa-ganha", "Causa ganha", "causa ganha vitoria carimbo", carimbo("Causa ganha", "Justiça feita")),
  fig("dir-leia", "Leia antes de assinar", "leia antes assinar contrato placa atencao", placa("Atenção", "Leia antes", "de assinar")),
  fig("dir-prazo", "Prazo correndo", "prazo correndo atencao triangulo", triangulo("Atenção", "Prazo correndo")),
  fig("dir-sigilo", "Atendimento sigiloso", "sigilo atendimento confianca selo", selo("Atendimento", "sigiloso", "Seu caso em boas mãos")),
  // utilitários do story
  fig("dir-consulta", "Consulta agendada", "consulta agendada horario marcado", ticket("Consulta agendada", "Atendimento com hora marcada")),
  fig("dir-pode", "Pode ou não pode", "pode nao pode quiz duvida", duplo("Pode", "Não pode")),
  fig("dir-identificacao", "Carimbo com OAB", "oab nome advogada advogado registro carimbo", carimboNome("Nome Sobrenome", "Advogada, OAB/UF 000000")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("dir-l-audiencia", L.diaDe("dia de", "Audiência")),
  lt("dir-l-seu-direito", L.louro("Seu direito", "importa")),
  lt("dir-l-atendimento", L.pesadaCapsula("Atendimento", "online e presencial")),
  lt("dir-l-peticao", L.silabas("PE TI ÇÃO", "Petição", "direito-documento")),
  lt("dir-l-cafe-prazo", L.ondulado("Café, prazo e protocolo", "rotina de escritório")),
  lt("dir-l-consultoria", L.oval("Consultoria", "jurídica")),
  lt("dir-l-leu-o-contrato", L.lembrete("direito-assinatura", "Leu o contrato antes de assinar?", "lembrete da advogada")),
  lt("dir-l-informacao", L.aspas("Informação também é defesa.", "direito no dia a dia")),
  lt("dir-l-depende", L.balao("Depende. Mas eu explico.", "direito-balanca")),
  lt("dir-l-acordo", L.capsulaOuro("Acordo fechado", "bom pra todo mundo")),
  lt("dir-l-voce-sabia", L.marcaTexto("Você sabia?", "isso é direito seu")),
  lt("dir-l-expediente", L.rabisco("fim do expediente,", "será?")),
];
