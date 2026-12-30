/* ═══════════════════════════════════════════════════════════════════════════
   REVISÃO DA LEITURA DO BRANDBOOK: AS REGRAS PURAS

   Walter, 30/12/2026 (lapidar o leitor): antes de gravar, a pessoa vê o que
   foi encontrado por seção, o que já existe contra o que chegou, e ESCOLHE o
   que entra. A regra que não se negocia: campo que já tem conteúdo só é
   trocado se ela marcar. Fica aqui, sem React, pra ter teste.
   ═══════════════════════════════════════════════════════════════════════════ */

/** `aoExistir` diz o que o SALVAR de cada tela faz quando o campo já tem
 *  conteúdo, pra revisão mostrar a verdade (Walter, 29/12/2026):
 *  · sem valor: substitui (ficha do cliente). Só entra se a pessoa marcar.
 *  · "soma": o que é novo entra junto e nada sai (cores, fontes do criador).
 *  · "mantem": o que a pessoa escreveu fica; a leitura só entra em campo vazio. */
export type CampoDef = {
  chave: string; rotulo: string; ajuda?: string; multi?: boolean;
  aoExistir?: "soma" | "mantem";
  /** Seção do Brandbook onde o campo mora (agrupa a revisão). */
  secao?: string;
};

export type EstadoCampo = "nao" | "novo" | "igual" | "muda" | "soma" | "mantem";

const SECAO_PADRAO = "Marca";

export function estadoDoCampo(def: CampoDef, atual: string | undefined, lido: string | undefined): EstadoCampo {
  const novo = (lido ?? "").trim();
  const tinha = (atual ?? "").trim();
  if (!novo) return "nao";
  if (!tinha) return "novo";
  if (tinha === novo) return "igual";
  return def.aoExistir ?? "muda";
}

/** Dá pra escolher se o campo entra? "igual" não muda nada e "mantem" a tela
 *  de destino não troca, então não faz sentido oferecer a caixa. */
export function podeMarcar(estado: EstadoCampo): boolean {
  return estado === "novo" || estado === "soma" || estado === "muda";
}

/** Como a caixa nasce. Novo e "entra junto" não apagam nada: nascem marcados.
 *  "Vai mudar" apaga o que estava: nasce DESMARCADO e só entra por escolha. */
export function marcadoDePartida(estado: EstadoCampo): boolean {
  return estado === "novo" || estado === "soma";
}

export function marcacaoInicial(
  campos: CampoDef[],
  atual: Record<string, string | undefined>,
  lidos: Record<string, string | undefined>,
): Record<string, boolean> {
  const m: Record<string, boolean> = {};
  for (const c of campos) m[c.chave] = marcadoDePartida(estadoDoCampo(c, atual[c.chave], lidos[c.chave]));
  return m;
}

/** O que vai de fato pro salvar: só campo encontrado, marcado e com texto.
 *  Campo preenchido que a pessoa não marcou fica de fora, intacto. */
export function valoresASalvar(
  campos: CampoDef[],
  atual: Record<string, string | undefined>,
  lidos: Record<string, string | undefined>,
  rascunho: Record<string, string>,
  marcados: Record<string, boolean>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of campos) {
    const estado = estadoDoCampo(c, atual[c.chave], lidos[c.chave]);
    if (!podeMarcar(estado) || !marcados[c.chave]) continue;
    const v = (rascunho[c.chave] ?? "").trim();
    if (!v) continue;
    // Editou até ficar igual ao que já estava: não há o que gravar.
    if (v === (atual[c.chave] ?? "").trim()) continue;
    out[c.chave] = v;
  }
  return out;
}

export type GrupoRevisao = { secao: string; achados: CampoDef[] };

/** Separa o que foi encontrado (agrupado por seção, na ordem da tela) do que
 *  não foi. O "não encontrei" aparece junto no fim, pra ninguém achar que a
 *  leitura cobriu tudo. */
export function agruparRevisao(
  campos: CampoDef[],
  lidos: Record<string, string | undefined>,
): { grupos: GrupoRevisao[]; naoEncontrados: CampoDef[] } {
  const grupos: GrupoRevisao[] = [];
  const naoEncontrados: CampoDef[] = [];
  for (const c of campos) {
    if (!(lidos[c.chave] ?? "").trim()) { naoEncontrados.push(c); continue; }
    const secao = c.secao ?? SECAO_PADRAO;
    let g = grupos.find((x) => x.secao === secao);
    if (!g) { g = { secao, achados: [] }; grupos.push(g); }
    g.achados.push(c);
  }
  return { grupos, naoEncontrados };
}
