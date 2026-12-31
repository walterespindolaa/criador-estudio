/* ═══════════════════════════════════════════════════════════════════════════
   EDITAR PELA AGENDA: as regras, sem tela e sem banco.

   Walter, 31/12/2026: "tanto no da agência quanto no da social media, ela está
   na agenda e clica num post, e os dois estão vindo diferente, um dá para
   editar legenda, o outro não. Precisa caminhar tudo na mesma direção."

   O popup da agenda (PublicarPelaAgenda) virou um só e passou a editar título,
   legenda e etapa. Aqui mora a decisão do que ainda falta gravar e de quando
   dá pra fechar, pra tela nunca perder o que foi digitado.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Limite de caracteres da legenda no Instagram. Só aviso: quem recusa é a rede. */
export const LIMITE_LEGENDA_IG = 2200;

/** Espera depois da última tecla antes de gravar sozinho. */
export const ESPERA_GRAVAR_MS = 900;

/** Etapas que o seletor oferece (as mesmas do popup antigo "Editar post"). */
export const ETAPAS_DA_AGENDA = ["em_producao", "pendente", "ajuste_solicitado", "aprovado", "postado"] as const;

/** Título vazio vira "Post", igual ao popup antigo fazia ao salvar. */
export const tituloPraGravar = (t: string | null | undefined) => (t ?? "").trim() || "Post";
/** Legenda vazia grava nulo, igual ao popup antigo. */
export const legendaPraGravar = (t: string | null | undefined) => (t ?? "").trim() || null;

export type TextoSalvo = { title: string | null; caption: string | null };
export type TextoNaTela = { title: string; caption: string };

/** O que ainda não foi pro banco. null = nada pendente (não gasta uma gravação).
 *  Compara já normalizado: espaço sobrando no fim não conta como mudança. */
export function oQueFaltaGravar(salvo: TextoSalvo, tela: TextoNaTela): { title?: string; caption?: string | null } | null {
  const patch: { title?: string; caption?: string | null } = {};
  const titulo = tituloPraGravar(tela.title);
  if (titulo !== tituloPraGravar(salvo.title)) patch.title = titulo;
  const legenda = legendaPraGravar(tela.caption);
  if (legenda !== legendaPraGravar(salvo.caption)) patch.caption = legenda;
  return Object.keys(patch).length ? patch : null;
}

/** Contador da legenda. Conta o texto como está no campo (o Instagram conta
 *  quebra de linha e emoji também). */
export function contarLegenda(texto: string | null | undefined, limite = LIMITE_LEGENDA_IG) {
  const n = (texto ?? "").length;
  return { n, limite, passou: n > limite, sobra: limite - n };
}

/** Fechar o popup (ou sair pra outra tela) com texto que não gravou.
 *  Primeira falha: fica aberto e avisa, pra ela tentar de novo ou copiar.
 *  Segunda tentativa seguida: deixa sair, ela já foi avisada e não pode ficar presa. */
export function decidirSaida(o: { gravou: boolean; jaAvisou: boolean }): "sair" | "ficar_e_avisar" {
  if (o.gravou) return "sair";
  return o.jaAvisou ? "sair" : "ficar_e_avisar";
}
