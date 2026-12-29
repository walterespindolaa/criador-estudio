/* ═══════════════════════════════════════════════════════════════════════════
   ENDEREÇO DO LINK NA BIO (criaclub.bio/nome) · regras num lugar só
   (Walter, 29/12/2026: pente fino do link na bio)

   Antes a lista de nomes proibidos morava em previa-bio.ts, a limpeza do nome
   dentro de LinkInBio.tsx e o banco só conferia "já existe?". Faltavam rotas
   novas do app (suporte, stories, oauth, mcp...) e nada impedia alguém de
   pegar "suporte", "oficial" ou "cria" pra se passar pelo Cria.

   Este arquivo é puro (sem React, sem Supabase) porque o middleware da Vercel
   também importa daqui. A MESMA lista está no banco, em bio_slug_reservado
   (migration 20261229000860): o teste bioSlug.test.ts confere as duas, e
   confere que toda rota de um trecho só do App.tsx está na lista.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Rotas do app e pastas de arquivo: como bio, o endereço nunca abriria. */
const ROTAS_E_ARQUIVOS = [
  "app", "api", "auth", "login", "signup", "cadastrar", "entrar", "onboarding", "obrigado", "termos",
  "privacidade", "excluir-dados", "reset-password", "socialmidia", "parceiro", "parceiros", "admin",
  "aprovar", "materiais", "roteiros", "cronograma", "proposta", "agendar", "cadastro", "acessos",
  "conectar", "p", "assets", "fonts", "icons", "bio", "ativar", "comecar-agencia",
  // Faltavam (29/12/2026): rotas criadas depois da primeira lista.
  "comecar-parceiro", "calendario", "clientes", "contratos", "contrato", "email", "entrar-google", "gravar",
  "linkbio", "metas", "oauth", "pipeline", "semanastories", "stories", "suporte", "tarefas",
  "mcp", "well-known", "kit", "blog", "figurinhas", "stickers", "tutoriais", "tutorial",
  "static", "public", "index", "sitemap", "robots", "manifest", "sw", "favicon", "www",
];

/** Nomes que deixariam alguém se passar pelo Cria, por um canal oficial ou
 *  por uma rede: é o caminho clássico de golpe em página de link. */
const MARCA_E_SISTEMA = [
  "cria", "criaclub", "criasocial", "criasocialclub", "cria-social-club", "criakut",
  "oficial", "official", "support", "ajuda", "help", "atendimento", "contato", "seguranca", "security",
  "financeiro", "cobranca", "pagamento", "pagamentos", "checkout", "assinatura", "planos", "precos",
  "administrador", "root", "staff", "equipe", "moderacao", "sistema", "system", "status", "conta",
  "senha", "password", "verificacao", "verificar", "home", "inicio", "dashboard", "painel",
  "configuracoes", "null", "undefined",
  "instagram", "facebook", "meta", "whatsapp", "tiktok", "youtube", "google", "apple", "pix",
];

/** Arquivos da raiz: nunca passam no formato (têm ponto), mas o middleware
 *  lê o caminho cru e precisa saber que não são bio. */
const ARQUIVOS_DA_RAIZ = ["favicon.ico", "manifest.webmanifest", "manifest.json", "sw.js", "robots.txt", "sitemap.xml", ".well-known"];

/** O que o banco também recusa (bio_slug_reservado). */
export const SLUGS_RESERVADOS_NO_BANCO: readonly string[] = [...ROTAS_E_ARQUIVOS, ...MARCA_E_SISTEMA];

/** ROTEAMENTO: primeiro trecho do caminho que nunca é bio (rota do app ou
 *  arquivo). É o que o middleware da prévia usa. Os nomes de marca ficam de
 *  fora daqui de propósito: quem já tinha um deles antes da lista (a bio do
 *  próprio Cria, criaclub.bio/criasocialclub) continua abrindo e com prévia. */
export const RESERVADOS = new Set<string>([...ROTAS_E_ARQUIVOS, ...ARQUIVOS_DA_RAIZ]);

/** ESCOLHA: tudo que ninguém pode pegar como endereço novo. */
export const SLUGS_PROIBIDOS = new Set<string>([...SLUGS_RESERVADOS_NO_BANCO, ...ARQUIVOS_DA_RAIZ]);

export const SLUG_MIN = 2;
export const SLUG_MAX = 40;

/** Formato que o banco aceita: letra minúscula, número, hífen e sublinhado;
 *  começa com letra ou número; 2 a 40 caracteres. Sem ponto, barra, espaço
 *  ou letra parecida de outro alfabeto (o "а" cirílico que imita o "a"). */
export const SLUG_FORMATO = /^[a-z0-9][a-z0-9_-]{1,39}$/;

/** O que a pessoa digita vira um endereço que cabe na regra: tira acento,
 *  troca o resto por hífen, sem hífen sobrando nas pontas. */
export function normalizarSlug(entrada: string): string {
  return (entrada ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[-_]+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
}

export type ProblemaDoSlug = "vazio" | "curto" | "formato" | "reservado";

/** Por que este endereço não pode ser usado; null quando pode. Recebe o
 *  texto JÁ normalizado ou cru: confere o que de fato seria gravado. */
export function problemaDoSlug(slug: string): ProblemaDoSlug | null {
  const s = (slug ?? "").trim().toLowerCase();
  if (!s) return "vazio";
  if (s.length < SLUG_MIN) return "curto";
  if (!SLUG_FORMATO.test(s)) return "formato";
  if (SLUGS_PROIBIDOS.has(s)) return "reservado";
  return null;
}

export const slugValido = (slug: string) => problemaDoSlug(slug) === null;

/** Texto pra tela de cada problema. */
export function avisoDoSlug(p: ProblemaDoSlug): string {
  switch (p) {
    case "vazio": return "Escolha um nome para o seu link público.";
    case "curto": return "O nome do link precisa de pelo menos 2 caracteres.";
    case "formato": return "Use só letras, números e hífen no nome do link.";
    case "reservado": return "Esse nome é do sistema ou de uma marca. Escolha outro.";
  }
}

/** Erro do banco ao gravar o endereço, traduzido. O gatilho devolve
 *  "endereco_em_uso" ou "endereco_invalido"; o índice único devolve
 *  "duplicate key". Qualquer outro erro volta null (quem chama mostra o seu). */
export function erroDeSlugDoBanco(mensagem: string | null | undefined): string | null {
  const m = (mensagem ?? "").toLowerCase();
  if (m.includes("endereco_em_uso") || m.includes("duplicate") || m.includes("já está em uso")) {
    return "Esse nome de link já está em uso. Escolha outro.";
  }
  if (m.includes("endereco_invalido")) return "Esse nome de link não pode ser usado. Escolha outro.";
  return null;
}
