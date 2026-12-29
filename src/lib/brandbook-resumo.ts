/* O RESUMO DA MARCA (Walter, 29/12/2026: "melhore a página do media kit e
   biblioteca e talvez o brandbook"). Contas puras do cartão que abre o
   Brandbook: achar a cor de um item, a promessa em uma linha e as etiquetas.
   Ficam fora da tela pra ter teste e pra tela não refazer conta a cada tecla. */

type ItemDeCor = { name: string; value?: string | null };

const HEX = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i;
const HEX_SEM_CERQUILHA = /^([0-9a-f]{6})$/i;

/** O hex de um item de cor. A cor chega de três jeitos: nome + hex no valor
 *  (digitada na tela), hex no próprio nome (importada do PDF) e "Laranja
 *  #C4622D" tudo junto. Sem hex nenhum devolve null e a tela mostra só o nome. */
export function corDoItem(item: ItemDeCor): string | null {
  for (const texto of [item.value ?? "", item.name ?? ""]) {
    const t = texto.trim();
    const achado = t.match(HEX);
    if (achado) return `#${achado[1].toUpperCase()}`;
    const solto = t.match(HEX_SEM_CERQUILHA);
    if (solto) return `#${solto[1].toUpperCase()}`;
  }
  return null;
}

/** Texto longo em etiquetas curtas (vírgula, ponto e vírgula ou linha). O que
 *  passa de 32 letras é frase, não etiqueta, e fica de fora. */
export function emEtiquetas(texto: string | null | undefined, max = 6): string[] {
  const vistas = new Set<string>();
  const saida: string[] = [];
  for (const pedaco of (texto ?? "").split(/[,;\n]+/)) {
    const p = pedaco.trim().replace(/^["'“”]+|["'“”.]+$/g, "");
    if (!p || p.length > 32) continue;
    const chave = p.toLowerCase();
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    saida.push(p);
    if (saida.length >= max) break;
  }
  return saida;
}

type Respostas = Record<string, Record<string, string> | undefined>;

/* Onde procurar a promessa, do mais direto pro mais distante. */
const FONTES_DA_PROMESSA: ReadonlyArray<readonly [string, string]> = [
  ["linha-editorial", "ideia-central"],
  ["linha-editorial", "lema"],
  ["linha-editorial", "transformacao"],
  ["moodboard-contexto", "diferencial"],
  ["moodboard-contexto", "por-que"],
];

/** A promessa da marca em uma linha: a primeira resposta preenchida entre as
 *  que dizem o que a pessoa entrega, cortada na primeira frase. */
export function promessaDaMarca(respostas: Respostas): string {
  for (const [secao, chave] of FONTES_DA_PROMESSA) {
    const bruto = (respostas[secao]?.[chave] ?? "").trim();
    if (!bruto) continue;
    const primeiraLinha = bruto.split(/\n+/)[0].trim();
    const frase = primeiraLinha.match(/^.{20,}?[.!?](?=\s|$)/)?.[0] ?? primeiraLinha;
    return frase.length > 180 ? `${frase.slice(0, 177).trimEnd()}...` : frase;
  }
  return "";
}

/** Parte de 100 que já está feita, sem passar de 100 nem dividir por zero. */
export function porcentagem(feitas: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((feitas / total) * 100)));
}
