/* BUSCA POR PALAVRA NAS FIGURINHAS (Walter, 31/12/2026: "se tiver como tagear as palavras tambem, ou
   descrever as imagens etc para ter uma barra de pesquisar... e ai ela pesquisa bom dia e vem todos que
   tem bom dia por exemplo"; "ou ela falar brasil, e tudo q for relacionado a brasil estar la.... ou
   colocar a profissao e aparecer").

   Duas partes, as duas sem rede e sem dependência de tela:
   1) `enriquecer`: dá a cada ficha uma DESCRIÇÃO curta do que aparece (serve de texto alternativo e de
      dado pro conector de IA) e as TAGS (palavras da ficha, tema, ocasião). O gerador do catálogo
      (scripts/figurinhas/gerar-catalogo-nichos.ts) usa nas fichas de texto e grava no arquivo gerado;
      as pintadas passam pela mesma regra em catalogo.ts.
   2) `criarIndice` e `procurar`: índice montado uma vez em memória, busca por palavras em qualquer
      ordem, sem acento, por prefixo e com plural simples. Nome do nicho, do subgrupo e os termos do
      nicho contam como tag de toda ficha dele (tema e profissão). */

export function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
const palavrasDe = (s: string) => semAcento(s).split(" ").filter(Boolean);
/** Plural simples: "cafés" e "café", "flores" e "flor", "patches" e "patch" caem na mesma palavra. */
const singular = (p: string) => (p.length > 4 && /(r|z|ch)es$/.test(p) ? p.slice(0, -2) : p.length > 3 && p.endsWith("s") ? p.slice(0, -1) : p);

/* ── Temas transversais ──────────────────────────────────────────────────── */
/* Cada regra olha o nome, as palavras e o texto da peça (sem acento) e acrescenta as tags do tema.
   É assim que "café" traz a xícara da Arquitetura e o cappuccino da Gastronomia, e "brasil" traz a
   caipirinha e a coxinha de qualquer nicho. */
const TEMAS: [RegExp, string[]][] = [
  [/\bbom dia\b/, ["bom dia", "manha"]],
  [/\bboa noite\b/, ["boa noite", "noite"]],
  [/\bboa tarde\b/, ["boa tarde", "tarde"]],
  [/\b(cafe|espresso|cappuccino|cafeteira|moka|latte|xicara|caneca)\b/, ["cafe", "manha", "pausa"]],
  [/\b(promo\w*|oferta\w*|desconto\w*|liquida\w*|cupom|black)\b/, ["promocao", "oferta", "venda"]],
  [/\b(agenda\w*|horario\w*|vaga\w*|marque|agende)\b/, ["agenda", "horario", "marcar"]],
  [/\b(obrigad\w*|gratid\w*|agradec\w*)\b/, ["obrigado", "gratidao", "agradecimento"]],
  [/\b(anivers\w*|parabens|baloes|bexigas|velinha)\b/, ["aniversario", "festa", "parabens"]],
  [/\b(novo|nova|novidade\w*|chegou|lancamento\w*|estreia)\b/, ["novidade", "lancamento"]],
  [/\b(praia|verao|guarda sol|coqueiro|concha|protetor solar|chinelo|piscina|picole)\b/, ["verao", "praia", "calor"]],
  [/\b(natal|papai noel|rena|pinheiro de natal|ceia)\b/, ["natal", "fim de ano"]],
  [/\b(festa\w*|confete\w*|brinde|champanhe|comemora\w*|globo de espelhos|carnaval)\b/, ["festa", "comemoracao"]],
  [/\b(tucano|arara|capivara|caipirinha|feijoada|bandeirinha\w*|junina|futebol|carnaval|coxinha|brigadeiro|acai|pao de queijo|chope|boteco|verde e amarelo|fitinha|samba|cuscuz|pastel de feira|tapioca|guarana)\b/, ["brasil", "brasilidade"]],
  [/\b(segunda|segundou)\b/, ["segunda", "comeco da semana"]],
  [/\b(sexta|sextou)\b/, ["sexta", "fim de semana"]],
  [/\b(domingo|sabado|fim de semana|folga)\b/, ["fim de semana", "descanso"]],
  [/\b(duvida\w*|pergunta\w*|me chama|fale com|chama no)\b/, ["duvida", "contato", "atendimento"]],
  [/\b(dica\w*|anota|lembrete\w*|salva)\b/, ["dica", "lembrete"]],
  [/\b(coracao|amor|amo|apaixonad\w*)\b/, ["amor", "carinho"]],
  [/\b(video|reels|ao vivo|live|no ar)\b/, ["video", "conteudo"]],
  [/\b(antes|depois|resultado\w*)\b/, ["resultado"]],
  [/\b(aberto|aberta|abrimos|funcionamento)\b/, ["aberto", "funcionamento"]],
  [/\b(deus|fe|oracao|culto|louvor|devocional|igreja|biblia|amem)\b/, ["fe", "cristao", "igreja"]],
];

/* Marcadas à mão (Walter, 31/12/2026: "marque essas com a tag brasil à mão no gerador"): peça de
   outro nicho que tem relação com o tema e que a regra de cima não pega pelo nome. */
const A_MAO: Record<string, string[]> = {
  "pin-cafebar-chope": ["brasil", "boteco"],
  "pin-eventos-globo-de-espelhos": ["festa", "carnaval", "brasil"],
  "pin-verao-coqueiro": ["brasil", "tropical"],
  "pin-verao-chapeu-de-palha": ["brasil"],
  "pin-verao-guarda-sol": ["brasil"],
  "pin-rotina-cafe-gelado": ["cafe"],
  "pin-cafebar-cafe-gelado": ["cafe", "verao"],
  "pin-cafebar-copo-pra-viagem": ["cafe", "manha"],
  "pin-mascote-cafe": ["cafe", "bom dia", "manha"],
  "pin-mascote-copo-de-cafe": ["cafe", "bom dia", "manha"],
  "pin-patch-sol": ["bom dia", "verao"],
  "pin-doodle-sol": ["bom dia", "verao"],
  "pin-verao-sol": ["bom dia"],
  "pin-fe-sol-nascendo": ["bom dia", "manha"],
  "pin-eventos-presente": ["natal", "aniversario"],
  "pin-moda-sacola": ["promocao", "compras"],
  "pin-mascote-ingresso": ["festa", "evento"],
  "pin-mascote-bolo": ["aniversario", "festa"],
  "pin-cafebar-bolo": ["aniversario", "festa"],
  "pin-eventos-bolo": ["aniversario", "festa"],
};

/** Palavras que não ajudam ninguém a achar a peça. */
const VAZIAS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "com", "pra", "para", "em", "no", "na", "um", "uma", "lettering", "elegante", "clean", "divertido", "retro", "doodle", "que", "the", "and"]);

export interface ParaEnriquecer {
  id: string; nome: string; palavras: string; fam: string;
  /** o texto escrito na peça (lettering, placa, selo) */
  texto?: string;
  /** arquivo da pintada */
  img?: string;
  /** descrição escrita à mão (vence a automática) */
  desc?: string;
  /** tags escritas à mão, somadas às automáticas */
  mais?: string[];
}

function descreverPintada(nome: string, arq: string): string {
  const n = nome.charAt(0).toLowerCase() + nome.slice(1);
  if (arq.startsWith("mercado-")) return `Patch bordado: ${n}, em verde, rosa e dourado`;
  if (arq.startsWith("patch-")) return `Patch bordado: ${n}`;
  if (arq.startsWith("mascote-")) return `Mascote: ${n} com carinha, braços e pernas`;
  if (arq.startsWith("doodle-")) return `Desenho de traço colorido: ${n}`;
  if (arq.startsWith("rosto-")) return `Carinha ${n}, pra pôr em cima de outra figurinha`;
  if (arq.startsWith("braco-")) return `Par de braços de luva: ${n.replace(/^braço /, "")}, pra montar um mascote`;
  if (arq.startsWith("pernas-")) return `Par de pernas de tênis: ${n.replace(/^pernas /, "")}, pra montar um mascote`;
  if (arq.startsWith("fe-")) return `Ilustração de traço retrô: ${n}`;
  if (arq.startsWith("papelaria-") || arq.startsWith("fita")) return `Papelaria de colagem: ${n}`;
  return `Ilustração pintada: ${n}`;
}

/** Descrição e tags de uma ficha. Sempre devolve pelo menos três tags. */
export function enriquecer(e: ParaEnriquecer): { descricao: string; tags: string[] } {
  const texto = (e.texto ?? "").replace(/\s+/g, " ").trim();
  const descricao = e.desc ?? (e.img ? descreverPintada(e.nome, e.img)
    : e.fam === "lettering" ? `Texto solto por cima da foto: "${texto || e.nome}"`
    : `Placa ou selo com o texto "${texto || e.nome}"`);
  const base = semAcento(`${e.nome} ${e.palavras} ${texto}`);
  const tags: string[] = [];
  const por = (t: string) => { const n = semAcento(t); if (n && !tags.includes(n)) tags.push(n); };
  for (const p of palavrasDe(e.palavras)) if (!VAZIAS.has(p) && p.length > 1) por(p);
  for (const [re, ts] of TEMAS) if (re.test(base)) ts.forEach(por);
  (A_MAO[e.id] ?? []).forEach(por);
  (e.mais ?? []).forEach(por);
  // tipo de peça: ajuda quem busca "patch", "mascote", "frase"
  if (e.img) por(e.img.startsWith("mascote-") ? "mascote" : e.img.startsWith("mercado-") || e.img.startsWith("patch-") ? "patch" : "ilustracao");
  else por(e.fam === "lettering" ? "frase" : "placa");
  if (tags.length < 3) for (const p of palavrasDe(e.nome)) if (!VAZIAS.has(p)) por(p);
  if (tags.length < 3) por("figurinha");
  if (tags.length < 3) por("story");
  return { descricao, tags };
}

/* ── Índice e busca ──────────────────────────────────────────────────────── */
export interface FichaBusca { id: string; nome: string; seg: string; grupo?: string; palavras: string; descricao: string; tags: string[]; texto?: string; tambem?: string[] }
export interface NichoBusca { id: string; nome: string; curto: string; termos: string[]; grupos?: { id: string; nome: string }[] }
interface Linha<T> { f: T; frase: string; texto: string[]; tags: string[]; desc: string[]; nicho: string[]; termos: string[]; segs: string[] }
export interface Indice<T> { linhas: Linha<T>[] }

export function criarIndice<T extends FichaBusca>(fichas: T[], nichos: NichoBusca[]): Indice<T> {
  const porId = new Map(nichos.map((n) => [n.id, n]));
  return {
    linhas: fichas.map((f) => {
      const segs = [f.seg, ...(f.tambem ?? [])], ns = segs.map((s) => porId.get(s)).filter((n): n is NichoBusca => !!n);
      const dono = porId.get(f.seg), grupo = dono?.grupos?.find((g) => g.id === f.grupo)?.nome ?? "";
      const frase = semAcento(`${f.texto ?? ""} ${f.nome}`);
      return {
        f, frase, segs,
        texto: [...new Set(palavrasDe(frase).map(singular))],
        tags: [...new Set(palavrasDe(`${f.tags.join(" ")} ${f.palavras}`).map(singular))],
        desc: [...new Set(palavrasDe(f.descricao).map(singular))],
        nicho: [...new Set(palavrasDe(`${ns.map((n) => `${n.nome} ${n.curto}`).join(" ")} ${grupo}`).filter((p) => !VAZIAS.has(p)).map(singular))],
        termos: [...new Set(ns.flatMap((n) => n.termos.flatMap((t) => palavrasDe(t))))],
      };
    }),
  };
}

const comeca = (lista: string[], q: string) => lista.some((p) => p.startsWith(q));
/** Termo de profissão: "advog" casa com "advogada"; termo curto ("bar", "pet") só casa por prefixo do que foi digitado. */
const bateTermo = (termos: string[], q: string) => q.length >= 3 && termos.some((t) => t.startsWith(q) || (t.length > 4 && q.startsWith(t)));

/** Todas as palavras digitadas precisam bater. Ordem: texto da peça, depois tag, depois descrição,
    depois tema do nicho; no empate, nicho preferido (do perfil, favorito ou em uso) primeiro. */
export function procurar<T extends FichaBusca>(indice: Indice<T>, termo: string, o: { preferidos?: string[]; limite?: number } = {}): T[] {
  const qs = palavrasDe(termo).map(singular);
  if (!qs.length) return [];
  const frase = semAcento(termo), preferidos = new Set(o.preferidos ?? []);
  const achados: { f: T; nota: number }[] = [];
  for (const l of indice.linhas) {
    let nota = 0, bateu = true;
    for (const q of qs) {
      if (l.texto.includes(q)) nota += 10;
      else if (comeca(l.texto, q)) nota += 8;
      else if (comeca(l.tags, q)) nota += 4;
      else if (comeca(l.desc, q)) nota += 2;
      else if (comeca(l.nicho, q) || bateTermo(l.termos, q)) nota += 1;
      else { bateu = false; break; }
    }
    if (!bateu) continue;
    if (qs.length > 1 && l.frase.includes(frase)) nota += 20;
    if (l.segs.some((s) => preferidos.has(s))) nota += 0.5;
    achados.push({ f: l.f, nota });
  }
  return achados.sort((a, b) => b.nota - a.nota).slice(0, o.limite ?? 240).map((x) => x.f);
}

/** Atalhos da barra vazia e da busca sem resultado. */
export const SUGESTOES_DE_BUSCA = ["bom dia", "promoção", "agenda", "obrigado", "novidade", "café"];
