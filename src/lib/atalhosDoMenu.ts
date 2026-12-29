/* ATALHOS DO MENU (Walter, 29/12/2026: "a parte do você mais usa poderia ter a
   opção da pessoa de adicionar/editar/ajustar a ordem etc pra ser mais útil
   além de ser só os mais acessados"). Aqui mora só a conta, sem tela e sem
   banco: a lista é um vetor de chaves, na ordem em que as bolinhas aparecem.
   `null` quer dizer "automático" (os mais usados), lista (mesmo vazia) quer
   dizer que a pessoa escolheu. */

/** Oito bolinhas: duas "telas" de rolagem no celular, sem virar outro menu. */
export const LIMITE_ATALHOS = 8;

/** Criador e social mídia têm menus diferentes, então cada um guarda a sua lista. */
export type PerfilAtalhos = "criador" | "social";

/* A chave é a ROTA quando existe: o nome da tela muda (Cria Frase virou Cria
   Manchete) e o id do item no menu do criador leva o nome junto. Com a rota, o
   atalho sobrevive à troca de nome e vale igual no celular e no computador. */
export const chaveDoAtalho = (item: { id: string; to?: string }) => item.to ?? item.id;

export function adicionarAtalho(lista: string[], chave: string): string[] {
  if (lista.includes(chave) || lista.length >= LIMITE_ATALHOS) return lista;
  return [...lista, chave];
}

export function removerAtalho(lista: string[], chave: string): string[] {
  return lista.filter((c) => c !== chave);
}

/** Tira da posição `de` e põe na posição `para`. Fora da lista, devolve igual. */
export function moverAtalho(lista: string[], de: number, para: number): string[] {
  if (de === para || de < 0 || para < 0 || de >= lista.length || para >= lista.length) return lista;
  const nova = [...lista];
  const [quem] = nova.splice(de, 1);
  nova.splice(para, 0, quem);
  return nova;
}

/** O que vem do aparelho ou do banco pode estar torto: só passa vetor de texto, sem repetir, até o limite. */
export function limparAtalhos(valor: unknown): string[] | null {
  if (!Array.isArray(valor)) return null;
  const vistos = new Set<string>();
  for (const v of valor) {
    if (typeof v === "string" && v && v.length <= 200) vistos.add(v);
  }
  return [...vistos].slice(0, LIMITE_ATALHOS);
}
