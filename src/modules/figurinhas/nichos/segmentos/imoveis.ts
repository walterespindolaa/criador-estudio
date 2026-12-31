/* Figurinhas do segmento Imobiliário (Walter, 31/12/2026: "falta mais nichos, cade o de academia,
   o de direito, nutrição, psicologa, etc"). Arte e frases próprias do Cria.
   Os OBJETOS deste segmento são as figurinhas pintadas (../pintadas.ts). Aqui ficam as placas e
   selos (texto e cor editáveis) e o lettering: frases do corretor.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { carimbo, carimboNome, etiqueta, faixa, ticket, fig, type FigNicho } from "../formatos";
import * as L from "../lettering";
import { lt } from "../lettering";

export const figurinhas: FigNicho[] = [
  // placas e selos
  fig("imo-vendido", "Vendido", "vendido venda fechada carimbo", carimbo("Vendido", "Parabéns aos novos donos")),
  fig("imo-alugado", "Alugado", "alugado locacao contrato carimbo", carimbo("Alugado", "Contrato assinado", "creme")),
  fig("imo-novidade", "Novidade no bairro", "novidade bairro lancamento faixa", faixa("Novidade no bairro")),
  fig("imo-visita", "Agende sua visita", "agende visita plantao horario", ticket("Agende sua visita", "Plantão no local")),
  fig("imo-preco", "Imóvel com valor", "preco valor quartos etiqueta", etiqueta("3 quartos", "R$ 000 mil")),
  fig("imo-identificacao", "Carimbo com CRECI", "creci nome corretor registro carimbo", carimboNome("Nome Sobrenome", "Corretor, CRECI 00000")),
  /* LETTERING (Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes"): texto solto por cima
     da foto, sem placa e sem borda, nos três climas (elegante, clean, divertido). Metade serviço e
     agenda, metade humor do ofício; algumas levam uma pintada do próprio nicho junto do texto. */
  lt("imo-l-vendido", L.contornoCheia("Vendido", "parabéns")),
  lt("imo-l-alugado", L.louro("Alugado", "contrato assinado")),
  lt("imo-l-bairro", L.diaDe("novidade no", "Bairro")),
  lt("imo-l-visita", L.capsulaOuro("Agende sua visita", "plantão de vendas")),
  lt("imo-l-casa-nova", L.objetoMeio("Casa", "imoveis-casa", "nova", "chaves na mão")),
  lt("imo-l-achei", L.balao("Achei. É a sua cara.", "imoveis-chaves")),
  lt("imo-l-visita-de-hoje", L.tresLinhas("visita de", "Hoje", "com café e planta baixa")),
  lt("imo-l-lancamento", L.palavraIcone("casa", "Lançamento", "tabela na mão")),
  lt("imo-l-mudanca", L.arco("dia de mudança, dia de festa", "imoveis-caixa-de-mudanca", "Mudança")),
  lt("imo-l-exclusivo", L.italica("Exclusivo", "imóvel da semana")),
  lt("imo-l-financiamento", L.marcaTexto("Aceita financiamento", "consulte condições")),
  lt("imo-l-corretor", L.rabisco("corretor não para,", "nunca")),
];
