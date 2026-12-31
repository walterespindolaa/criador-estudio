/* Figurinhas do segmento Dia a dia (Walter, 31/12/2026). Arte e frases próprias do Cria:
   as referências do Pinterest serviram só de régua de estilo, nada foi copiado.
   Depois de mexer aqui, rode: npx vite-node scripts/figurinhas/gerar-catalogo-nichos.ts */
import { fig, mancha, objeto, patch, patchCoracao, tag, type FigNicho } from "../formatos";
import { I } from "../icones";

/* Acabamento de patch bordado (pesponto na borda e fio sugerido por hachura) e, no grupo
   de verão, recortes de fruta e bebida no clima de colagem. */
export const figurinhas: FigNicho[] = [
  // patches do dia a dia
  fig("dia-amor-proprio", "Amor próprio", "amor proprio coracao patch", patchCoracao("amor", "próprio"), "rotina"),
  fig("dia-cafe-primeiro", "Café primeiro", "cafe primeiro manha rotina patch", patch(I.xicara, "Café primeiro", "Depois o mundo"), "rotina"),
  fig("dia-bom-dia", "Bom dia, sol", "bom dia sol manha patch", patch(I.solSorriso, "Bom dia", "Sol na cara", "branco"), "rotina"),
  fig("dia-flor", "Flor do dia", "flor do dia florescer patch", patch(I.flor, "Flor do dia", "Florescendo", "preto"), "rotina"),
  fig("dia-olho-grego", "Só coisa boa", "olho grego protecao coisa boa patch", patch(I.olhoGrego, "Só coisa boa", "Protegida", "branco"), "rotina"),
  fig("dia-arco-iris", "Depois da chuva", "arco iris depois chuva esperanca patch", patch(I.arcoiris, "Depois da chuva", "", "branco"), "rotina"),
  fig("dia-morango", "Doce rotina", "morango doce rotina patch", patch(I.morango, "Doce rotina", "Um dia de cada vez", "branco"), "rotina"),
  fig("dia-estrela", "Você consegue", "estrela voce consegue incentivo patch", patch(I.estrela, "Você consegue", "", "preto"), "rotina"),
  fig("dia-sorte", "Sorte", "sorte etiqueta palavra", tag("sorte"), "rotina"),
  fig("dia-paz", "Modo paz", "modo paz calma etiqueta", tag("modo paz", "preto"), "rotina"),
  // verão e praia
  fig("dia-ferias", "Modo férias", "ferias praia guarda sol patch", patch(I.guardaSol, "Modo férias", "Ativado"), "verao"),
  fig("dia-partiu-praia", "Partiu praia", "partiu praia verao lettering", mancha("partiu", "praia"), "verao"),
  fig("dia-verao", "Verão", "verao etiqueta palavra", tag("verão", "branco"), "verao"),
  fig("dia-laranja", "Fatia de laranja", "laranja fatia fruta citrico", objeto(I.laranjaFatia), "verao"),
  fig("dia-melancia", "Melancia", "melancia fatia fruta verao", objeto(I.melancia), "verao"),
  fig("dia-limao", "Limão", "limao rodela fruta citrico", objeto(I.limao), "verao"),
  fig("dia-oculos", "Óculos de sol", "oculos sol praia verao", objeto(I.oculos), "verao"),
  fig("dia-cafe-gelado", "Café gelado", "cafe gelado copo canudo verao", objeto(I.cafeGelado), "verao"),
];
