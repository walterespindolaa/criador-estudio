/* ═══════════════════════════════════════════════════════════════════════════
   MOTOR DOS CONTRATOS COM ACEITE (Walter, 29/12/2026)

   "preciso que valide tambem a parte de contratos de social media e tal e como
   podemos adapta-los para os prestadores de servico"

   Até aqui o contrato da social mídia era só um PDF baixado e uma linha no CRM.
   Não havia link, aceite nem prova. Este arquivo é a parte PURA do motor novo,
   igual pra social mídia e pra prestador (designer, editor de vídeo, filmmaker):
   o formato do documento, o texto que é carimbado, as variáveis dos modelos, a
   máquina de status e a regra das rodadas de ajuste.

   O texto canônico daqui tem que bater LETRA POR LETRA com a função
   public.contrato_texto() do banco (migration 20261229000900): é dele que sai o
   código de integridade (SHA-256) gravado no envio e conferido no aceite.
   ═══════════════════════════════════════════════════════════════════════════ */

export type ParteContrato = {
  nome: string;
  /** CPF ou CNPJ, como a pessoa digitou. */
  documento?: string | null;
  /** Texto livre de qualificação (endereço, representante). Entra no documento. */
  qualificacao?: string | null;
};

export type ClausulaContrato = { titulo: string; texto: string };

export type DocumentoContrato = {
  titulo: string;
  partes: { contratante: ParteContrato; contratado: ParteContrato };
  clausulas: ClausulaContrato[];
  /** Logo de quem emite (recurso do Parceiro Pro quando a trava for ligada).
   *  Fica FORA do texto carimbado: é aparência, não combinado. */
  logo_url?: string | null;
  /** Cidade e data por extenso, no pé do documento. Também fora do carimbo. */
  local_data?: string | null;
};

/* ── Texto canônico e código de integridade ─────────────────────────────── */

/** Tira diferenças invisíveis antes de carimbar: acento composto de dois jeitos
 *  (NFC), quebra de linha do Windows e espaço sobrando nas pontas. */
export function limparTexto(s: string | null | undefined): string {
  return (s ?? "").normalize("NFC").replace(/\r\n?/g, "\n").trim();
}

const linhaParte = (rotulo: string, p: ParteContrato | undefined) => {
  const nome = limparTexto(p?.nome);
  const doc = limparTexto(p?.documento);
  const qual = limparTexto(p?.qualificacao);
  return `${rotulo}: ${nome}${doc ? ` (${doc})` : ""}${qual ? `, ${qual}` : ""}\n`;
};

/** O texto que é assinado. Espelho de public.contrato_texto(jsonb). */
export function textoCanonico(doc: DocumentoContrato): string {
  return (
    `${limparTexto(doc.titulo)}\n\n` +
    linhaParte("CONTRATANTE", doc.partes?.contratante) +
    linhaParte("CONTRATADO", doc.partes?.contratado) +
    (doc.clausulas ?? [])
      .map((c, i) => `\n${i + 1}. ${limparTexto(c.titulo)}\n${limparTexto(c.texto)}`)
      .join("")
  );
}

/** Deixa o documento do jeito que vai pro banco (mesma limpeza do texto
 *  canônico), pra o que aparece na tela ser exatamente o que foi carimbado. */
export function normalizarDocumento(doc: DocumentoContrato): DocumentoContrato {
  const parte = (p: ParteContrato): ParteContrato => ({
    nome: limparTexto(p?.nome),
    documento: limparTexto(p?.documento) || null,
    qualificacao: limparTexto(p?.qualificacao) || null,
  });
  return {
    titulo: limparTexto(doc.titulo),
    partes: { contratante: parte(doc.partes.contratante), contratado: parte(doc.partes.contratado) },
    clausulas: doc.clausulas
      .map((c) => ({ titulo: limparTexto(c.titulo), texto: limparTexto(c.texto) }))
      .filter((c) => c.titulo || c.texto),
    logo_url: doc.logo_url?.trim() || null,
    local_data: limparTexto(doc.local_data) || null,
  };
}

/** SHA-256 em hexadecimal do texto, em UTF-8. O banco calcula o mesmo com
 *  pgcrypto; aqui serve pra conferir na tela e nos testes. */
export async function hashDoTexto(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(texto);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const hashDoDocumento = (doc: DocumentoContrato) => hashDoTexto(textoCanonico(doc));

/** Código curto pra mostrar na tela (os 12 primeiros do SHA-256, em blocos). */
export function hashCurto(hash: string | null | undefined): string {
  const h = (hash ?? "").slice(0, 12).toUpperCase();
  return h ? h.replace(/(.{4})(?=.)/g, "$1 ") : "";
}

/* ── Variáveis dos modelos ──────────────────────────────────────────────── */

/** Troca {{chave}} pelo valor. Chave sem valor vira uma lacuna visível
 *  ("____"), nunca some: contrato com buraco escondido é pior que com buraco
 *  aparente. */
export function preencher(modelo: string, vars: Record<string, string | number | null | undefined>): string {
  return modelo.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_m, chave: string) => {
    const v = vars[chave];
    const s = v == null ? "" : String(v).trim();
    return s || "____";
  });
}

/** Quais {{chaves}} do modelo ficaram sem valor. A tela usa pra avisar antes de enviar. */
export function lacunas(modelo: string, vars: Record<string, string | number | null | undefined>): string[] {
  const faltam = new Set<string>();
  for (const m of modelo.matchAll(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi)) {
    const v = vars[m[1]];
    if (v == null || !String(v).trim()) faltam.add(m[1]);
  }
  return Array.from(faltam);
}

/** O documento ainda tem lacuna ("____")? Envio com lacuna pede confirmação. */
export function temLacuna(doc: DocumentoContrato): boolean {
  return /_{4,}/.test(textoCanonico(doc));
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "2026-12-29" -> "29 de dezembro de 2026". Sem data, devolve vazio. */
export function dataPorExtenso(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return "";
  return `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}

/** Centavos -> "R$ 1.234,56" (sem depender do Intl do ambiente: o texto do
 *  contrato tem que sair igual no celular, no computador e no teste). */
export function reaisDoContrato(centavos: number | null | undefined): string {
  const c = Math.round(Number(centavos) || 0);
  const inteiro = Math.floor(Math.abs(c) / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${c < 0 ? "-" : ""}R$ ${inteiro},${(Math.abs(c) % 100).toString().padStart(2, "0")}`;
}

/* ── Documento (CPF / CNPJ) ─────────────────────────────────────────────── */

export const soDigitos = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

function cpfValido(d: string): boolean {
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

function cnpjValido(d: string): boolean {
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

/** CPF ou CNPJ com dígito verificador certo. */
export function documentoValido(s: string | null | undefined): boolean {
  const d = soDigitos(s);
  return d.length === 11 ? cpfValido(d) : d.length === 14 ? cnpjValido(d) : false;
}

/** Máscara de digitação: CPF até 11 dígitos, CNPJ a partir do 12º. */
export function formatarDocumento(s: string | null | undefined): string {
  const d = soDigitos(s).slice(0, 14);
  const junta = (partes: [string, string][]) => partes.filter(([p]) => p).map(([p, sep], i) => (i === 0 ? p : sep + p)).join("");
  if (d.length <= 11) {
    return junta([[d.slice(0, 3), ""], [d.slice(3, 6), "."], [d.slice(6, 9), "."], [d.slice(9, 11), "-"]]);
  }
  return junta([[d.slice(0, 2), ""], [d.slice(2, 5), "."], [d.slice(5, 8), "."], [d.slice(8, 12), "/"], [d.slice(12, 14), "-"]]);
}

/** Mostra só o fim do documento ("***.***.***-12"): quem abre o link público
 *  não precisa do CPF inteiro de ninguém. */
export function mascararDocumento(s: string | null | undefined): string {
  const d = soDigitos(s);
  if (d.length < 4) return "";
  return `${"*".repeat(d.length - 2)}${d.slice(-2)}`;
}

/* ── Máquina de status ──────────────────────────────────────────────────── */

export type StatusContrato = "rascunho" | "enviado" | "visto" | "aceito" | "recusado" | "cancelado" | "expirado";
export type AcaoContrato = "enviar" | "ver" | "aceitar" | "recusar" | "cancelar" | "expirar";

const TRANSICOES: Record<StatusContrato, Partial<Record<AcaoContrato, StatusContrato>>> = {
  rascunho: { enviar: "enviado", cancelar: "cancelado" },
  enviado: { ver: "visto", aceitar: "aceito", recusar: "recusado", cancelar: "cancelado", expirar: "expirado" },
  visto: { aceitar: "aceito", recusar: "recusado", cancelar: "cancelado", expirar: "expirado" },
  // Daqui pra baixo é fim de linha: contrato aceito não volta, não edita e não
  // cancela. Combinado novo é contrato novo.
  aceito: {},
  recusado: {},
  cancelado: {},
  expirado: {},
};

/** Próximo status, ou null se a ação não cabe no status atual. */
export function proximoStatus(atual: StatusContrato, acao: AcaoContrato): StatusContrato | null {
  return TRANSICOES[atual]?.[acao] ?? null;
}

/** O conteúdo só muda enquanto é rascunho. */
export const podeEditarConteudo = (s: StatusContrato) => s === "rascunho";

/** Status que a tela mostra: enviado ou visto que passou da validade vira expirado. */
export function statusVisivel(status: StatusContrato, expiraEm: string | null | undefined, agora: Date = new Date()): StatusContrato {
  if ((status === "enviado" || status === "visto") && expiraEm && new Date(expiraEm).getTime() < agora.getTime()) return "expirado";
  return status;
}

export const ROTULO_STATUS: Record<StatusContrato, string> = {
  rascunho: "Rascunho",
  enviado: "Aguardando aceite",
  visto: "Visto, aguardando aceite",
  aceito: "Aceito",
  recusado: "Recusado",
  cancelado: "Cancelado",
  expirado: "Expirado",
};

/* ── Quem aceita pela agência ───────────────────────────────────────────────
   Walter, 29/12/2026: "a dona e quem ela disponibilizar no acesso". É a chave
   "Gerenciar produção com parceiros" (parceiros_producao) de Equipe > Pessoas,
   a mesma que o banco confere em contrato_responde_pela_agencia (migration
   20261229000911). Uma frase só, usada em toda tela que fala disso. */
export const QUEM_ACEITA_PELA_AGENCIA =
  "Quem pode aceitar contrato pela agência: a dona da conta e quem tem acesso a Parceiros (a chave \"Gerenciar produção com parceiros\", em Equipe > Pessoas).";

/* ── Rodadas de ajuste ──────────────────────────────────────────────────── */

export type RegraRodadas = {
  /** Rodadas incluídas no combinado. null = contrato não fala de rodadas. */
  rodadas_incluidas: number | null;
  /** Preço de cada rodada além das incluídas, em centavos. */
  ajuste_extra_centavos: number | null;
  /** Quantas revisões a peça já tinha quando o contrato foi aceito: essas não
   *  contam contra o combinado novo. */
  revisoes_base: number;
};

export type SituacaoRodadas = {
  /** Ajustes pedidos depois do aceite. */
  usadas: number;
  incluidas: number;
  restantes: number;
  /** Quantos ajustes já passaram do combinado. */
  extras: number;
  /** O PRÓXIMO pedido de ajuste já é extra. */
  proximoEhExtra: boolean;
  /** O ajuste em andamento (o último pedido) é extra. */
  atualEhExtra: boolean;
  valorExtraCentavos: number;
  /** Total devido pelos extras já pedidos. */
  totalExtrasCentavos: number;
};

/** Cruza o contador de revisões da peça (posts.revisoes) com o que foi
 *  combinado. Sem regra (contrato sem rodadas), devolve null: nada a sinalizar. */
export function situacaoDasRodadas(revisoes: number | null | undefined, regra: RegraRodadas | null | undefined): SituacaoRodadas | null {
  if (!regra || regra.rodadas_incluidas == null) return null;
  const incluidas = Math.max(0, Math.floor(regra.rodadas_incluidas));
  const usadas = Math.max(0, Math.floor(Number(revisoes) || 0) - Math.max(0, regra.revisoes_base || 0));
  const extras = Math.max(0, usadas - incluidas);
  const valor = Math.max(0, Math.round(regra.ajuste_extra_centavos ?? 0));
  return {
    usadas, incluidas,
    restantes: Math.max(0, incluidas - usadas),
    extras,
    proximoEhExtra: usadas >= incluidas,
    atualEhExtra: usadas > incluidas,
    valorExtraCentavos: valor,
    totalExtrasCentavos: extras * valor,
  };
}

/** O que conta como rodada, dito igual pros dois lados onde o contador aparece
 *  (Walter, 31/12/2026: "ok combinado"). No banco é assim desde sempre: o
 *  contador (posts.revisoes) só sobe quando a peça volta pra "ajuste"
 *  (carimbar_entregue_em). Subir arquivo e marcar como entregue não mexem nele. */
export const O_QUE_CONTA_COMO_RODADA = "Rodada é cada pedido de mudança. Entregar o arquivo, inclusive o final, não conta.";

/** Frase curta pro card, igual dos dois lados. */
export function fraseDasRodadas(s: SituacaoRodadas): string {
  const preco = s.valorExtraCentavos > 0 ? reaisDoContrato(s.valorExtraCentavos) : "valor a combinar";
  if (s.extras > 0) {
    return `Ajuste extra ${s.extras}: ${preco} cada${s.extras > 1 && s.valorExtraCentavos > 0 ? `, total ${reaisDoContrato(s.totalExtrasCentavos)}` : ""}`;
  }
  if (s.incluidas === 0) return `Sem ajuste incluído. Cada ajuste: ${preco}`;
  if (s.proximoEhExtra) return `${s.usadas} de ${s.incluidas} ajustes usados. O próximo é extra: ${preco}`;
  return `${s.usadas} de ${s.incluidas} ajustes incluídos usados`;
}
