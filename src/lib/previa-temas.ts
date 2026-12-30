/* ═══════════════════════════════════════════════════════════════════════════
   AS ARTES DAS PRÉVIAS DE LINK (Walter, 30/12/2026: "melhore as imagens quando
   enviar o link do cria no whatsapp, aqueles mockups pra ficarem mais bonitos
   e criativos na pegada do cria")

   Uma tabela só diz como é a arte de cada tipo de link: cor de fundo da paleta
   da marca, frase grande, linha de apoio, pílula e adesivo. Dois lugares leem
   daqui:
     · scripts/gerar-previas.mjs desenha os PNG de public/og (com a Fleur Porta,
       a fonte oficial, que é paga e por isso NÃO vai pra public/fonts: ela só
       existe dentro da imagem já pronta);
     · src/lib/previa-arte.ts escreve por cima da base, na hora, o que muda de
       link pra link (quem enviou, cliente, mês).
   Mudou texto ou cor aqui: rode o script de novo e suba VERSAO_ARTE, senão o
   WhatsApp continua mostrando a imagem antiga que ele guardou.

   Arquivo puro e sem sintaxe que o Node não apague sozinho (o script importa
   este .ts direto).
   ═══════════════════════════════════════════════════════════════════════════ */

/** Paleta do Cria (motion-cria.md). O preto é o dos prints da loja de apps. */
export const PALETA = {
  laranja: "#EA4918",
  creme: "#F5F3E7",
  rosa: "#FF77B9",
  verde: "#01A652",
  azul: "#0061EE",
  amarelo: "#FFCF03",
  preto: "#0A0A0A",
} as const;

export type Fundo = "laranja" | "creme" | "amarelo" | "rosa" | "azul" | "verde";

/** Cor do texto, da palavra de acento e da logo em cada fundo. Regra da logo:
 *  laranja no creme e no amarelo, branca nas outras cores. */
export function tintaDoFundo(f: Fundo): { texto: string; acento: string; logo: "laranja" | "branco" } {
  if (f === "creme" || f === "amarelo") return { texto: PALETA.preto, acento: PALETA.laranja, logo: "laranja" };
  if (f === "rosa") return { texto: PALETA.preto, acento: PALETA.creme, logo: "branco" };
  return { texto: PALETA.creme, acento: PALETA.amarelo, logo: "branco" };
}

export type Arte = {
  fundo: Fundo;
  /** Frase grande. O trecho entre *asteriscos* sai na letra de acento. */
  frase: string;
  /** Linha de apoio da versão pronta (a base, que recebe texto na hora, não tem). */
  sub: string;
  pilula: string;
  /** Adesivo redondo com texto. "|" quebra a linha. */
  adesivo: { texto: string; cor: Fundo };
  /** Selo da marca (arquivo de public/stickers) no outro canto. */
  selo: string;
  /** Link de cliente de agência: o topo mostra quem enviou, não a logo do Cria. */
  marcaDeQuemEnvia?: boolean;
  /** Tem versão base (public/og/base) pra receber a linha de cada link. */
  comBase?: boolean;
};

const CLIENTE = { marcaDeQuemEnvia: true, comBase: true, pilula: "Toque pra ver · feito no Cria" } as const;

export const ARTES = {
  /* ── a marca: site, raiz do app e qualquer rota sem prévia própria ── */
  cria: { fundo: "laranja", frase: "Da ideia ao *post*", sub: "Planeje, produza, aprove e publique.",
    pilula: "7 dias grátis · criasocialclub.com.br", adesivo: { texto: "numa|aba só", cor: "amarelo" }, selo: "selo-sem-formula.png" },
  login: { fundo: "creme", frase: "Bom te ver de *novo*", sub: "Entre e continue de onde parou.",
    pilula: "Entrar no Cria", adesivo: { texto: "bora|criar", cor: "azul" }, selo: "selo-social-club-amarelo.png" },
  signup: { fundo: "amarelo", frase: "Comece seu Cria *hoje*", sub: "Da ideia ao post, numa aba só.",
    pilula: "7 dias grátis pra testar", adesivo: { texto: "7 dias|grátis", cor: "rosa" }, selo: "selo-social-club-azul.png" },
  agencia: { fundo: "azul", frase: "Seus clientes numa aba *só*", sub: "Aprovação por link, CRM e financeiro.",
    pilula: "Conta grátis pra social mídia", adesivo: { texto: "conta|grátis", cor: "amarelo" }, selo: "selo-social-club-verde.png" },
  ativar: { fundo: "verde", frase: "Seu acesso está *pronto*", sub: "Toque pra ativar sua conta no Cria.",
    pilula: "Ativar meu acesso", adesivo: { texto: "chega|mais", cor: "amarelo" }, selo: "selo-social-club-azul.png" },
  senha: { fundo: "rosa", frase: "Crie sua senha *nova*", sub: "Toque pra escolher uma senha nova.",
    pilula: "Trocar minha senha", adesivo: { texto: "é|rapidinho", cor: "amarelo" }, selo: "selo-social-club-verde.png" },
  kit: { fundo: "amarelo", frase: "Mídia kit *no ar*", sub: "Números e trabalhos num link só.",
    pilula: "Toque pra ver · feito no Cria", adesivo: { texto: "mídia|kit", cor: "azul" }, selo: "selo-da-ideia-ao-post-rosa.png" },
  /* ── link com texto de cada envio (base + linha escrita na hora) ── */
  contrato: { fundo: "creme", frase: "Seu contrato *chegou*", sub: "Leia e aceite pelo celular.",
    pilula: "Toque pra ler · feito no Cria", adesivo: { texto: "aceite|online", cor: "verde" }, selo: "selo-social-club-amarelo.png", comBase: true },
  indicacao: { fundo: "rosa", frase: "Tem convite pra *você*", sub: "7 dias grátis pra testar o Cria.",
    pilula: "Toque pra ver · criasocialclub.com.br", adesivo: { texto: "convite", cor: "amarelo" }, selo: "selo-sem-formula.png", comBase: true },
  /* ── link de cliente que não deu pra ler (vencido, revogado, banco fora) ── */
  link: { fundo: "creme", frase: "Tem link pra *você*", sub: "Abra pra ver.",
    pilula: "Feito no Cria", adesivo: { texto: "olha|aqui", cor: "rosa" }, selo: "selo-social-club-azul.png" },
  /* ── links que a agência ou a criadora manda pro cliente ── */
  aprovar: { ...CLIENTE, fundo: "amarelo", frase: "Seus posts *chegaram*", sub: "Veja, comente e aprove pelo celular.",
    adesivo: { texto: "pra você|aprovar", cor: "verde" }, selo: "selo-da-ideia-ao-post-rosa.png" },
  stories: { ...CLIENTE, fundo: "rosa", frase: "Seus stories *chegaram*", sub: "Veja dia por dia e aprove.",
    adesivo: { texto: "pra você|aprovar", cor: "amarelo" }, selo: "selo-social-club-azul.png" },
  materiais: { ...CLIENTE, fundo: "verde", frase: "Seus materiais estão *aqui*", sub: "Fotos e vídeos num lugar só.",
    adesivo: { texto: "fotos e|vídeos", cor: "amarelo" }, selo: "selo-da-ideia-ao-post-rosa.png" },
  roteiros: { ...CLIENTE, fundo: "azul", frase: "Seus roteiros *chegaram*", sub: "Leia e aprove antes da gravação.",
    adesivo: { texto: "pra você|revisar", cor: "amarelo" }, selo: "selo-da-ideia-ao-post-rosa.png" },
  cronograma: { ...CLIENTE, fundo: "laranja", frase: "Seu cronograma está *pronto*", sub: "Veja o que vai ao ar no mês.",
    adesivo: { texto: "o mês|inteiro", cor: "amarelo" }, selo: "selo-social-club-azul.png" },
  proposta: { ...CLIENTE, fundo: "creme", frase: "Sua proposta *chegou*", sub: "Veja as entregas e responda por aqui.",
    adesivo: { texto: "collab", cor: "rosa" }, selo: "selo-social-club-amarelo.png" },
  agendar: { ...CLIENTE, fundo: "amarelo", frase: "Bora marcar a *captação*?", sub: "Escolha o melhor dia pra você.",
    adesivo: { texto: "escolha|o dia", cor: "azul" }, selo: "selo-da-ideia-ao-post-rosa.png" },
  cadastro: { ...CLIENTE, fundo: "rosa", frase: "Falta pouco: seu *cadastro*", sub: "Preencha seus dados pra começar.",
    adesivo: { texto: "pra|começar", cor: "amarelo" }, selo: "selo-social-club-verde.png" },
  acessos: { ...CLIENTE, fundo: "azul", frase: "Envio seguro de *acessos*", sub: "Sem mandar senha pelo WhatsApp.",
    adesivo: { texto: "seguro", cor: "amarelo" }, selo: "selo-social-club-verde.png" },
  conectar: { ...CLIENTE, fundo: "laranja", frase: "Conecte seu *Instagram*", sub: "Pra ver os resultados do seu perfil.",
    adesivo: { texto: "pra|conectar", cor: "amarelo" }, selo: "selo-social-club-azul.png" },
} satisfies Record<string, Arte>;

export type NomeArte = keyof typeof ARTES;

/** Entra no endereço da imagem. Suba a cada mudança de desenho ou de texto. */
export const VERSAO_ARTE = "20261230a";

/** Medidas que o desenho pronto e o texto escrito na hora dividem (1200x630). */
export const MEDIDAS = {
  largura: 1200,
  altura: 630,
  /** Faixa do topo: logo do Cria ou a marca de quem enviou. */
  topoY: 40, topoAltura: 76,
  /** Faixa da linha de apoio (ou da linha de cada link). */
  linhaY: 408, linhaAltura: 48,
} as const;

/** Endereço da arte pronta. */
export function caminhoDaArte(nome: NomeArte): string {
  return `/og/${nome}.png?v=${VERSAO_ARTE}`;
}
/** Endereço da base (sem linha de apoio, pronta pra receber texto). */
export function caminhoDaBase(nome: NomeArte): string {
  return `/og/base/${nome}.png`;
}
