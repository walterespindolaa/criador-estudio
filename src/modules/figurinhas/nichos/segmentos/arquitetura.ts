/* Figurinhas do segmento Arquitetura (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
/* Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam só as peças
   de texto, em que a pessoa troca o texto e a cor.
   Walter, 31/12/2026 (segunda leva): revisão peça a peça pra não destoar das pintadas. Saiu o que
   era genérico, repetido ou com forma de botão; o que ficou virou coisa impressa de verdade
   (cartaz, carimbo, selo, plaquinha, etiqueta, ingresso, folha de caderno). */
import { carimboNome, cursiva, duplo, faixa, fig, frase, placa, postit, rotulador, selo, ticket, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // humor e orgulho da área
  fig("arq-render", "Não é pausa, é render", "render pausa humor computador", frase("preto", ["Não é pausa,", "é render"])),
  fig("arq-final", "Arquivo final final", "arquivo final versao revisao humor rotulo", rotulador("PROJETO_FINAL_FINAL_AGORAVAI")),
  fig("arq-ajustezinho", "Só um ajustezinho", "cliente ajuste alteracao humor bilhete", postit("só um", "ajustezinho", "humor")),
  fig("arq-3d", "No 3D estava lindo", "3d render expectativa humor", frase("cor", ["No 3D estava", "lindo"])),
  fig("arq-confia", "Confia, sou arquiteta", "confia arquiteta orgulho", cursiva("creme", "Confia, sou", "arquiteta")),
  // placas e selos
  fig("arq-criando", "Atenção: arquiteta criando", "placa atencao criando concentracao", placa("Atenção", "Arquiteta", "criando")),
  fig("arq-selo", "Projeto autoral", "selo projeto autoral interiores", selo("Arquitetura e interiores", "autoral", "Projeto exclusivo")),
  fig("arq-entregue", "Obra entregue", "faixa obra entregue chaves", faixa("Obra entregue")),
  // utilitários do story
  fig("arq-antes-depois", "Antes e depois", "antes depois reforma ambiente", duplo("Antes", "Depois", "seta")),
  fig("arq-identificacao", "Carimbo com CAU", "cau nome arquiteta urbanista responsavel carimbo", carimboNome("Nome Sobrenome", "Arquiteta e urbanista, CAU A000000")),
  fig("arq-orcamento", "Peça seu orçamento", "orcamento contato proposta ingresso", ticket("Peça seu orçamento", "Projeto sob medida")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("arq-l-projeto-entregue", L.italica("Projeto entregue", "do croqui à chave")),
  lt("arq-l-em-projeto", L.tresLinhas("em", "Projeto", "aguarde o render")),
  lt("arq-l-branco-gelo", L.lembrete("arquitetura-leque-de-cores", "Branco gelo não é branco neve.", "recado da arquiteta")),
  lt("arq-l-luz-certa", L.objetoMeio("Luz", "arquitetura-pendente", "certa", "muda tudo")),
  lt("arq-l-interiores", L.oval("Interiores", "projeto e execução")),
  lt("arq-l-reformar", L.moldura("Reformar ou construir do zero?", "me pergunta")),
  lt("arq-l-marcenaria", L.linhaBolinha("Marcenaria sob medida", "detalhe do projeto")),
  lt("arq-l-detalhe", L.silabas("DE TA LHE", "Detalhe", "arquitetura-poltrona")),
  lt("arq-l-revisao", L.pincelada("só mais uma", "revisão")),
  lt("arq-l-chaves", L.capsulaOuro("Chaves na mão", "obra concluída")),
  lt("arq-l-antes-depois", L.contornoCheia("Antes", "depois")),
  lt("arq-l-visita", L.diaDe("visita à", "Obra")),
];
