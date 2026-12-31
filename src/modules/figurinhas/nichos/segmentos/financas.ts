/* Figurinhas do nicho Mercado financeiro (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"; depois "tem como fazer um pra mercado financeiro tambem?" e
   "mas coloca dentro do mercado financeiro e tal pra nao ficar varios nichos"). Um nicho só, com três
   subgrupos: Investimentos, Planejamento financeiro e Contabilidade (o que era o nicho Finanças).
   Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases do contador e do escritório.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, carimboNome, lista, pautado, placa, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  /* INVESTIMENTOS (Walter, 31/12/2026: "tem como trazer mais coisas pro de mercado financeiro? tipo escrita de:
     agenda cheia hoje, ou jargoes do mercado e tal? pra ter variaveis escritas"). Rotina, jargão e mentalidade.
     TRAVA (teste automático): nada de promessa de ganho, "lucro garantido", percentual de retorno, recomendação
     de compra ou venda, nome de ativo, moeda, índice ou corretora. Horário, mês e ano são texto editável. */
  // rotina
  lt("mer-l-agenda-cheia", L.patchEtiqueta("agenda", "Cheia hoje", "verde"), "investimentos", ["agenda", "rotina"]),
  lt("mer-l-reuniao", L.linhaBolinha("Reunião com cliente", "hoje às 15h"), "investimentos", ["agenda", "rotina"]),
  lt("mer-l-mercado-aberto", L.neon("Mercado aberto", "bom pregão"), "investimentos", ["rotina", "abertura"]),
  lt("mer-l-fechamento-do-dia", L.patchFaixa("Fechamento do dia", "rosa"), "investimentos", ["rotina", "resumo"]),
  lt("mer-l-pregao", L.diaDe("pregão de", "Hoje"), "investimentos", ["rotina", "bolsa"]),
  lt("mer-l-bom-dia", L.balao("Bom dia, mercado!", "mercado-touro"), "investimentos", ["bom dia", "manha"]),
  lt("mer-l-call", L.tresLinhas("call das", "9h", "ao vivo"), "investimentos", ["agenda", "reuniao", "live"]),
  lt("mer-l-resultados", L.patchRedondo("semana de", "Resultados", "ouro"), "investimentos", ["balanco", "temporada"]),
  lt("mer-l-aporte", L.pesadaCapsula("Dia de aporte", "todo mês"), "investimentos", ["rotina", "investir"]),
  lt("mer-l-home-broker", L.lembrete("mercado-notebook", "Home broker aberto.", "bora trabalhar"), "investimentos", ["rotina", "trabalho"]),
  lt("mer-l-plantao", L.raios("grafico", "Plantão", "de mercado"), "investimentos", ["rotina", "ao vivo"]),
  lt("mer-l-relatorio", L.botao("grafico", "Relatório no ar"), "investimentos", ["novidade", "conteudo"]),
  // jargão
  lt("mer-l-bull", L.arco("temporada de", "mercado-touro", "Bull market"), "investimentos", ["jargao", "alta", "touro"]),
  lt("mer-l-bear", L.arco("temporada de", "mercado-urso", "Bear market"), "investimentos", ["jargao", "baixa", "urso"]),
  lt("mer-l-stopado", L.rabisco("hoje fui", "Stopado"), "investimentos", ["jargao", "stop", "humor"]),
  lt("mer-l-no-gain", L.patchEscudo("No", "gain", "verde"), "investimentos", ["jargao", "day trade"]),
  lt("mer-l-no-loss", L.patchEscudo("No", "loss", "rosa"), "investimentos", ["jargao", "day trade"]),
  lt("mer-l-circuit-breaker", L.marcaTexto("Circuit breaker", "respira e espera"), "investimentos", ["jargao", "queda"]),
  lt("mer-l-lateral", L.gordinha("Tá lateral", "e segue o jogo"), "investimentos", ["jargao", "humor"]),
  lt("mer-l-volatilidade", L.patchFaixa("Dia de volatilidade", "ouro"), "investimentos", ["jargao", "risco"]),
  lt("mer-l-realizando", L.italica("Realizando", "com calma"), "investimentos", ["jargao"]),
  lt("mer-l-sardinha", L.pincelada("sardinha", "não mais"), "investimentos", ["jargao", "humor", "iniciante"]),
  lt("mer-l-tubarao", L.pastel("Tubarão", "modo ligado"), "investimentos", ["jargao", "humor"]),
  lt("mer-l-mao-de-alface", L.ondulado("Mão de alface", "hoje não"), "investimentos", ["jargao", "humor"]),
  lt("mer-l-diamond-hands", L.objetoMeio("Diamond", "mercado-diamante", "hands", "segura firme"), "investimentos", ["jargao", "diamante"]),
  lt("mer-l-buy-and-hold", L.cursivaPesada("buy and", "Hold"), "investimentos", ["jargao", "longo prazo"]),
  lt("mer-l-day-trade", L.patchEtiqueta("operação", "Day trade", "rosa"), "investimentos", ["jargao", "trader"]),
  lt("mer-l-swing-trade", L.patchEtiqueta("operação", "Swing trade", "ouro"), "investimentos", ["jargao", "trader"]),
  lt("mer-l-juros-compostos", L.louro("Juros compostos", "o tempo trabalha"), "investimentos", ["jargao", "longo prazo"]),
  lt("mer-l-dividendo", L.neon("Dividendo caiu", "dia bom"), "investimentos", ["jargao", "proventos"]),
  // mentalidade e conteúdo
  lt("mer-l-disciplina", L.aspas("Disciplina é liberdade.", "regra do trader"), "investimentos", ["mentalidade", "frase"]),
  lt("mer-l-paciencia", L.oval("Paciência", "paga"), "investimentos", ["mentalidade", "longo prazo"]),
  lt("mer-l-stop-no-lugar", L.patchEscudo("Stop", "no lugar", "ouro"), "investimentos", ["mentalidade", "risco"]),
  lt("mer-l-risco", L.patchRedondo("gerenciamento de", "Risco", "verde"), "investimentos", ["mentalidade", "protecao"]),
  lt("mer-l-estude", L.moldura("Estude antes", "regra número um"), "investimentos", ["mentalidade", "estudo", "dica"]),
  lt("mer-l-carteira", L.tresLinhas("carteira do mês", "Janeiro", "revisada"), "investimentos", ["conteudo", "mes"]),
  lt("mer-l-analise", L.palavraIcone("grafico", "Análise do dia", "gráfico na tela"), "investimentos", ["conteudo", "grafico"]),
  lt("mer-l-tese", L.capsulaOuro("Tese", "de investimento"), "investimentos", ["conteudo", "estudo"]),
  lt("mer-l-longo-prazo", L.sobreposta("Longo", "prazo"), "investimentos", ["mentalidade", "paciencia"]),
  lt("mer-l-reserva-primeiro", L.lembrete("mercado-saco-de-moedas", "Reserva primeiro.", "depois o resto"), "investimentos", ["mentalidade", "reserva"]),
  lt("mer-l-duvidas", L.balao("Dúvidas? Me chama.", "mercado-celular"), "investimentos", ["duvida", "contato"]),
  lt("mer-l-novo-video", L.botao("camera", "Novo vídeo no ar"), "investimentos", ["novidade", "video"]),

  /* PLANEJAMENTO FINANCEIRO (Walter, 31/12/2026: "da pra colocar coisas de planejamento financeiro, etc").
     Mesma trava: sem promessa de resultado, sem percentual, sem produto, banco, corretora ou seguradora. */
  lt("pla-l-planejamento", L.patchEtiqueta("planejamento", "Financeiro", "verde"), "planejamento", ["planejador", "consultor"]),
  lt("pla-l-reserva", L.lembrete("financas-cofrinho", "Reserva de emergência.", "antes de tudo"), "planejamento", ["poupar", "seguranca"]),
  lt("pla-l-orcamento", L.tresLinhas("orçamento de", "Janeiro", "fechado"), "planejamento", ["orcamento", "mes", "contas"]),
  lt("pla-l-meta", L.diaDe("meta de", "2027"), "planejamento", ["meta", "ano", "objetivo"]),
  lt("pla-l-sonho", L.pincelada("sonho", "no papel"), "planejamento", ["meta", "objetivo"]),
  lt("pla-l-pague-se", L.marcaTexto("Pague-se primeiro", "o resto vem depois"), "planejamento", ["poupar", "educacao financeira"]),
  lt("pla-l-contas", L.ondulado("Dia de organizar as contas", "planilha aberta"), "planejamento", ["orcamento", "organizacao"]),
  lt("pla-l-dividas", L.rabisco("saindo das", "Dívidas"), "planejamento", ["divida", "educacao financeira"]),
  lt("pla-l-aposentadoria", L.louro("Aposentadoria", "tranquila"), "planejamento", ["previdencia", "futuro"]),
  lt("pla-l-independencia", L.cursivaPesada("independência", "Financeira"), "planejamento", ["liberdade", "futuro"]),
  lt("pla-l-protecao", L.patchEscudo("Proteção", "da família", "verde"), "planejamento", ["seguro", "familia"]),
  lt("pla-l-sucessao", L.oval("Sucessão", "e herança"), "planejamento", ["heranca", "familia", "patrimonio"]),
  lt("pla-l-consultoria", L.capsulaOuro("Consultoria", "financeira"), "planejamento", ["consultor", "planejador"]),
  lt("pla-l-diagnostico", L.palavraIcone("grafico", "Diagnóstico", "financeiro"), "planejamento", ["consultoria", "analise"]),
  lt("pla-l-revisao", L.linhaBolinha("Revisão de carteira", "uma vez por ano"), "planejamento", ["consultoria", "investimento"]),
  lt("pla-l-agende", L.botao("relogio", "Agende sua consultoria"), "planejamento", ["agenda", "contato"]),

  /* CONTABILIDADE: o que era o nicho Finanças e Contabilidade (os ids "fin-" continuam, favorito de ninguém se perde). */
  // placas e selos
  fig("fin-prazo", "Prazo do imposto", "prazo imposto atencao vencimento placa", placa("Atenção", "Prazo do", "imposto"), "contabilidade"),
  fig("fin-dica", "Dica do contador", "dica contador caderno", pautado("Dica do contador", "Escreva sua dica aqui"), "contabilidade"),
  fig("fin-em-dia", "Imposto em dia", "imposto em dia declarado carimbo", carimbo("Imposto em dia", "Tudo declarado"), "contabilidade"),
  fig("fin-agenda", "Agenda aberta", "agenda aberta contador atendimento", ticket("Agenda aberta", "Fale com o contador"), "contabilidade"),
  fig("fin-declarar", "Pra declarar", "declarar informes recibos notas lista", lista("Pra declarar", "Informes", "Recibos", "Notas"), "contabilidade"),
  fig("fin-identificacao", "Carimbo com CRC", "crc nome contador registro carimbo", carimboNome("Nome Sobrenome", "Contador, CRC 000000/O"), "contabilidade"),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("fin-l-imposto", L.diaDe("prazo do", "Imposto"), "contabilidade"),
  lt("fin-l-dica", L.italica("Dica do contador", "anota pra não esquecer"), "contabilidade"),
  lt("fin-l-fechamento", L.pesadaCapsula("Fechamento", "do mês em dia"), "contabilidade"),
  lt("fin-l-guarda", L.objetoMeio("Guarda", "financas-cofrinho", "um", "pouquinho"), "contabilidade"),
  lt("fin-l-prazo", L.lembrete("financas-calendario", "O prazo vence nesta semana.", "lembrete do escritório"), "contabilidade"),
  lt("fin-l-nota-fiscal", L.balao("Nota fiscal, por favor.", "financas-calculadora"), "contabilidade"),
  lt("fin-l-resultado", L.palavraIcone("grafico", "Resultado", "balanço do mês"), "contabilidade"),
  lt("fin-l-abra-empresa", L.capsulaOuro("Abra sua empresa", "fale com a gente"), "contabilidade"),
  lt("fin-l-dorme", L.rabisco("contador também", "dorme"), "contabilidade"),
  lt("fin-l-renda", L.marcaTexto("Imposto de renda", "já separou os papéis?"), "contabilidade"),
  lt("fin-l-reserva", L.arco("quem guarda sempre tem", "financas-moedas-e-notas", "Reserva"), "contabilidade"),
  lt("fin-l-fechada", L.tresLinhas("planilha", "Fechada", "sem um centavo sobrando"), "contabilidade"),

];
