/* CONTAS DA TELA DE ARQUIVOS (Walter, 29/12/2026: "ajuste principalmente a
   parte de Arquivos"). Tipo, tamanho, busca, filtro e ordem moram aqui, sem
   React e sem banco, pra ter teste. A tela só desenha. */

export type TipoArquivo = "imagem" | "video" | "pdf" | "outro";
export type OrigemArquivo = "upload" | "posts";
export type OrdemArquivos = "recentes" | "nome" | "tamanho";
export type AbaArquivos = "tudo" | TipoArquivo | "vencendo";

export type FichaBase = {
  chave: string;
  nome: string;
  tipo: TipoArquivo;
  origem: OrigemArquivo;
  categoria: string | null;
  tags: string[];
  /** Dias até o temporário sumir; null = permanente. */
  dias: number | null;
  postId: string | null;
  postTitulo: string | null;
  tamanho: number | null;
  criado: string;
};

/** Cor de cada tipo: a mesma no filtro, na etiqueta e no fundo da ficha sem imagem. */
export const COR_DO_TIPO: Record<TipoArquivo, string> = {
  imagem: "#D7E3FF", video: "#FFD3E8", pdf: "#FFE58A", outro: "#F0F0F4",
};
export const NOME_DO_TIPO: Record<TipoArquivo, string> = { imagem: "Imagem", video: "Vídeo", pdf: "PDF", outro: "Arquivo" };

export function tipoDoArquivo(mime: string | null | undefined, nome: string | null | undefined): TipoArquivo {
  const m = (mime ?? "").toLowerCase();
  const n = (nome ?? "").toLowerCase();
  if (m.startsWith("image/") || /\.(jpe?g|png|webp|gif|heic|avif)$/.test(n)) return "imagem";
  if (m.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/.test(n)) return "video";
  if (m.includes("pdf") || /\.pdf$/.test(n)) return "pdf";
  return "outro";
}

/** "812 KB", "2,4 MB", "1,25 GB". Antes a tela parava em MB e um vídeo de
    3 GB aparecia como "3072.0MB", com ponto no lugar da vírgula. */
export function tamanhoLegivel(bytes: number | null | undefined): string {
  const b = Number(bytes);
  if (!Number.isFinite(b) || b <= 0) return "";
  const br = (v: number, casas: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas });
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${Math.round(b / 1024)} KB`;
  if (b < 1024 ** 3) return `${br(b / 1024 ** 2, 1)} MB`;
  return `${br(b / 1024 ** 3, 2)} GB`;
}

export function diasAteSumir(expiraEm: string | null | undefined, agora: number = Date.now()): number | null {
  if (!expiraEm) return null;
  const t = new Date(expiraEm).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.ceil((t - agora) / 86400000);
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Busca por nome, etiqueta, categoria e pelo post onde o arquivo foi usado.
    Várias palavras: todas precisam bater (em qualquer um dos campos). */
export function bateNaBusca(f: FichaBase, busca: string): boolean {
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return true;
  const onde = semAcento([f.nome, f.categoria ?? "", f.postTitulo ?? "", ...f.tags].join(" "));
  return palavras.every((p) => onde.includes(p));
}

export function naAba(f: FichaBase, aba: AbaArquivos): boolean {
  if (aba === "tudo") return true;
  if (aba === "vencendo") return f.dias !== null && f.dias <= 7;
  return f.tipo === aba;
}

/** origem: "todas", "posts", "uploads" ou o nome de uma categoria de upload. */
export function naOrigem(f: FichaBase, origem: string): boolean {
  if (origem === "todas") return true;
  if (origem === "posts") return f.origem === "posts";
  if (origem === "uploads") return f.origem === "upload";
  return f.origem === "upload" && (f.categoria ?? "geral") === origem;
}

export function ordenarArquivos<T extends FichaBase>(itens: T[], ordem: OrdemArquivos): T[] {
  const lista = [...itens];
  if (ordem === "nome") return lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true, sensitivity: "base" }));
  if (ordem === "tamanho") return lista.sort((a, b) => (b.tamanho ?? -1) - (a.tamanho ?? -1));
  return lista.sort((a, b) => (b.criado > a.criado ? 1 : b.criado < a.criado ? -1 : 0));
}

export type UsoDoEspaco = { pct: number; tom: "ok" | "atencao" | "cheio"; livre: number };

export function usoDoEspaco(usado: number, cota: number): UsoDoEspaco {
  const pct = cota > 0 ? Math.min(100, Math.max(0, (usado / cota) * 100)) : 100;
  return { pct, tom: pct >= 90 ? "cheio" : pct >= 60 ? "atencao" : "ok", livre: Math.max(0, cota - usado) };
}

/** Nome de arquivo que o aparelho aceita ao salvar (sem barra nem caractere de controle). */
export function nomeParaSalvar(nome: string | null | undefined, tipo: TipoArquivo): string {
  // eslint-disable-next-line no-control-regex
  const limpo = (nome ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  if (limpo) return limpo;
  return tipo === "imagem" ? "imagem.jpg" : tipo === "video" ? "video.mp4" : tipo === "pdf" ? "arquivo.pdf" : "arquivo";
}
