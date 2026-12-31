/* CATÁLOGO DAS FIGURINHAS POR NICHO (Walter, 31/12/2026: "valide figurinhas la
   nos stories tambem por nicho, por exemplo gastronomia... engenheiro, direito,
   médico").

   Este arquivo é leve: só os segmentos e a ficha de cada figurinha (id, nome,
   segmento e palavras da busca). O desenho de cada segmento mora em
   segmentos/<id>.ts e só é baixado quando a pessoa abre aquele segmento
   (import dinâmico), pra não pesar na entrada do app.

   A ficha é dado estruturado de propósito: id estável, segmento e palavras
   (mais o tipo de peça e o subgrupo)
   servem pra busca e pro filtro de hoje e pro conector de IA sugerir figurinha depois. */
import type { Modelo } from "../nucleo/tipos";
import { semContornoDeFora, type FigNicho } from "./formatos";
import { enriquecer } from "./busca";
import { FICHAS } from "./fichas.gerado";
import { carregarPintadas } from "./imagens";
import { PINTADAS } from "./pintadas";

export interface Grupo { id: string; nome: string }

export interface Segmento {
  id: string;
  nome: string;
  /** nome curto, pro chip */
  curto: string;
  /** paleta que abre (a pessoa troca no editor, ou liga "minha cor") */
  paleta: string;
  /** termos do nicho do perfil que levam a este segmento (sem acento, minúsculos) */
  termos: string[];
  /** subconjuntos dentro do segmento (na Gastronomia: restaurante, cafeteria, bar) */
  grupos?: Grupo[];
  /** pintada que faz a capa do nicho na primeira tela (nome do arquivo). Sem capa, vai o ícone. */
  capa?: string;
}

/** Tipo de peça, pro filtro. */
export type Familia = "objeto" | "humor" | "placa" | "util" | "lettering";
export const FAMILIAS: { id: Familia; nome: string }[] = [
  // Walter, 31/12/2026: lettering é o texto solto por cima da foto (sem placa e sem borda)
  { id: "lettering", nome: "Lettering" },
  { id: "objeto", nome: "Objetos" },
  { id: "humor", nome: "Frases" },
  { id: "placa", nome: "Placas e selos" },
  { id: "util", nome: "Utilitários" },
];

/** Ficha leve de uma figurinha. */
export interface Ficha {
  id: string; nome: string; seg: string; palavras: string; fam: Familia; grupo?: string; pilula?: boolean;
  /** figurinha pintada (imagem pronta): nome do arquivo em public/figurinhas/pintadas. Não troca de cor nem tem texto. */
  img?: string;
  /* Busca por palavra (Walter, 31/12/2026: "tagear as palavras tambem, ou descrever as imagens"). Ver busca.ts. */
  /** o que aparece na peça, em uma linha: é o texto alternativo e o dado pro conector de IA */
  descricao: string;
  /** sinônimos, tema e ocasião, sem acento */
  tags: string[];
  /** o texto escrito na peça (lettering, placa e selo) */
  texto?: string;
  /** "mascote": objeto com carinha, braços e pernas (grupo Mascotes da gaveta) */
  estilo?: "mascote";
  /** outros nichos em que a mesma peça aparece, sem duplicar arquivo */
  tambem?: string[];
}

/* A ordem daqui é a ordem padrão da tela, depois do segmento do nicho da pessoa e do Geral.
   Walter, 31/12/2026: primeira leva com poucos segmentos bem feitos em vez de dezessete mornos.
   Segunda leva (Walter, 31/12/2026): entraram Saúde, Direito e Beleza. Os outros ofícios (moda,
   imóveis, pet, educação, finanças, fotografia, eventos, e um Retrô) ficam pra próxima, no mesmo molde. */
/* Terceira leva (Walter, 31/12/2026: "falta mais nichos, cade o de academia, o de direito, nutrição,
   psicologa, etc"): dez nichos novos, cada um com o nome dele na primeira tela (Nutrição e Psicologia
   não ficam escondidas dentro de Saúde, porque ele citou as duas como nicho). Saúde segue como o
   segmento do médico e da clínica. "Fitness" virou "Academia e fitness" (o id continua `fitness`,
   pra não perder favorito de ninguém).
   Os `termos` também valem na busca da gaveta ("advogado", "dentista", "loja", "festa", "contador"). */
export const SEGMENTOS: Segmento[] = [
  { id: "geral", nome: "Geral", curto: "Geral", paleta: "laranja", termos: [] },
  { id: "arquitetura", capa: "arquitetura-maquete", nome: "Arquitetura e Interiores", curto: "Arquitetura", paleta: "azul", termos: ["arquitet", "interiores", "decoracao de interiores", "design de interiores", "paisagis", "urbanis"] },
  { id: "engenharia", capa: "engenharia-capacete", nome: "Engenharia e Obra", curto: "Engenharia", paleta: "obra", termos: ["engenh", "construcao", "construtora", "obra", "reforma", "empreiteir"] },
  { id: "gastronomia", capa: "cozinha-chapeu-de-chef", nome: "Gastronomia", curto: "Gastronomia", paleta: "laranja", termos: ["gastronomia", "restaurante", "confeitaria", "cafe", "cafeteria", "doceria", "padaria", "pizzaria", "hamburgueria", "bar", "culinaria", "comida", "food", "delivery", "bolo", "doces", "chef", "cozinha", "marmita", "acai", "sorveteria"],
    grupos: [{ id: "restaurante", nome: "Restaurante" }, { id: "delivery", nome: "Delivery" }, { id: "cafeteria", nome: "Cafeteria e confeitaria" }, { id: "bar", nome: "Bar e drinques" }] },
  { id: "fitness", capa: "fitness-halter", nome: "Academia e fitness", curto: "Academia e fitness", paleta: "laranja", termos: ["fitness", "personal", "academia", "treino", "crossfit", "yoga", "corrida", "musculacao", "esporte", "educacao fisica"] },
  { id: "nutricao", capa: "nutricao-salada", nome: "Nutrição", curto: "Nutrição", paleta: "esmeralda", termos: ["nutri", "dieta", "alimentacao", "reeducacao alimentar"] },
  { id: "saude", capa: "saude-estetoscopio", nome: "Saúde", curto: "Saúde", paleta: "esmeralda", termos: ["saude", "medic", "clinica", "enfermag", "biomedic", "harmonizacao", "dermato", "farmac", "terapeut"] },
  { id: "odontologia", capa: "odonto-dente", nome: "Odontologia", curto: "Odontologia", paleta: "azul", termos: ["odonto", "odontolog", "dentista", "dente", "ortodont", "sorriso"] },
  { id: "psicologia", capa: "psicologia-cerebro-de-flores", nome: "Psicologia", curto: "Psicologia", paleta: "lilas", termos: ["psico", "psicolog", "psiquiatr", "terapia", "psicanal", "saude mental"] },
  { id: "fisio", capa: "fisio-bola", nome: "Fisioterapia e Pilates", curto: "Fisio e pilates", paleta: "esmeralda", termos: ["fisio", "fisioterap", "pilates", "quiropra", "osteopat", "reabilitacao", "rpg"] },
  { id: "direito", capa: "direito-balanca", nome: "Direito", curto: "Direito", paleta: "vinho", termos: ["direito", "advog", "advocacia", "juridic", "previdenciar", "trabalhista"] },
  /* Walter, 31/12/2026: "mas coloca dentro do mercado financeiro e tal pra nao ficar varios nichos". Um nicho só de
     dinheiro, com subgrupos como os da Gastronomia. O id continua "financas" (favorito e ordem guardada não se perdem). */
  { id: "financas", capa: "mercado-touro", nome: "Mercado financeiro", curto: "Mercado financeiro", paleta: "esmeralda",
    termos: ["financ", "mercado financeiro", "contab", "contad", "investiment", "investidor", "imposto", "fiscal", "bpo", "economista", "bolsa", "trader", "day trade", "cripto", "acoes", "assessor de investimentos", "planejador financeiro", "consultor financeiro", "educacao financeira", "orcamento", "aposentadoria", "previdencia"],
    grupos: [{ id: "investimentos", nome: "Investimentos" }, { id: "planejamento", nome: "Planejamento financeiro" }, { id: "contabilidade", nome: "Contabilidade" }] },
  { id: "imoveis", capa: "imoveis-casa", nome: "Imobiliário", curto: "Imóveis", paleta: "marinho", termos: ["imobiliari", "imovel", "imoveis", "corretor", "corretora de imoveis", "aluguel"] },
  { id: "beleza", capa: "beleza-secador", nome: "Beleza", curto: "Beleza", paleta: "rosa", termos: ["beleza", "salao", "cabelo", "cabeleir", "manicure", "unhas", "nail", "estetica", "esteticista", "maquiagem", "maquiador", "sobrancelha", "cilios", "lash", "trancista"] },
  { id: "moda", capa: "moda-vestido", nome: "Moda e Loja", curto: "Moda e loja", paleta: "vinho", termos: ["moda", "loja", "boutique", "roupa", "vestuario", "brecho", "atelie", "costura", "varejo", "calcado", "acessorio"] },
  { id: "pet", capa: "pet-cachorro", nome: "Pet", curto: "Pet", paleta: "laranja", termos: ["pet", "veterinar", "vet", "banho e tosa", "petshop", "pet shop", "cachorro", "gato", "adestra"] },
  { id: "eventos", capa: "eventos-baloes", nome: "Fotografia e Eventos", curto: "Foto e eventos", paleta: "ouro", termos: ["fotograf", "evento", "festa", "casamento", "cerimonial", "filmmaker", "videomaker", "buffet", "decoracao de festa", "aniversario", "dj"] },
  { id: "educacao", capa: "educacao-livros", nome: "Educação", curto: "Educação", paleta: "azul", termos: ["educacao", "professor", "escola", "curso", "aula", "pedagog", "idioma", "ingles", "reforco", "mentoria", "ensino"] },
  /* Quarta leva (Walter, 31/12/2026: "um cristao tambem"). Tom respeitoso, sem denominação. */
  { id: "fe", capa: "fe-pomba", nome: "Fé cristã", curto: "Fé cristã", paleta: "ouro", termos: ["cristao", "cristianismo", "igreja", "gospel", "evangelic", "catolic", "culto", "missa", "devocional", "louvor", "pastor", "ministerio", "biblia", "celula de igreja"] },
  { id: "diaadia", capa: "rotina-cafe-gelado", nome: "Dia a dia", curto: "Dia a dia", paleta: "rosa", termos: ["lifestyle", "estilo de vida", "blog", "influenc", "criador", "criadora", "rotina", "maternidade", "viagem"],
    grupos: [{ id: "rotina", nome: "Rotina" }, { id: "patches", nome: "Patches" }, { id: "verao", nome: "Verão e praia" }] },
  /* Quarta leva (Walter, 31/12/2026: "outro tipo o da imagem 3 em diante"): mascotes, doodles e o "Monte o seu". */
  { id: "divertidas", capa: "mascote-cafe", nome: "Divertidas", curto: "Divertidas", paleta: "rosa", termos: ["mascote", "doodle", "divertid", "humor", "personagem", "carinha", "meme"],
    grupos: [{ id: "mascotes-comida", nome: "Mascotes de comida" }, { id: "mascotes-oficio", nome: "Mascotes de ofício" }, { id: "doodles", nome: "Doodles" }, { id: "monte", nome: "Monte o seu" }] },
  { id: "brasil", capa: "brasil-tucano", nome: "Brasil", curto: "Brasil", paleta: "esmeralda", termos: ["brasil", "brasilidade", "artesanato", "turismo", "regional"],
    grupos: [{ id: "comida", nome: "Comida e bebida" }, { id: "jeito", nome: "Casa, praia e bicho" }, { id: "expressoes", nome: "Expressões" }] },
  { id: "papelaria", capa: "papelaria-clipe-rosa", nome: "Papelaria", curto: "Papelaria", paleta: "rosa", termos: ["papelaria", "planner", "scrapbook", "encadern"] },
];

/* Walter, 31/12/2026: em cada segmento as pintadas vêm primeiro (são os objetos) e depois as de texto.
   No filtro "Tipo de peça" elas são "Objetos". */
export const FICHAS_NICHO: Ficha[] = SEGMENTOS.flatMap((s) => [
  // as pintadas seguem a ordem dos subgrupos do nicho (no Mercado financeiro, Investimentos vem antes de Contabilidade)
  ...PINTADAS.filter((x) => x.seg === s.id).sort((a, b) => (s.grupos?.findIndex((g) => g.id === a.grupo) ?? 0) - (s.grupos?.findIndex((g) => g.id === b.grupo) ?? 0)).map((x): Ficha => ({
    id: x.id, nome: x.nome, seg: x.seg, palavras: x.palavras, fam: "objeto", img: x.arq, ...(x.grupo ? { grupo: x.grupo } : {}),
    ...(x.estilo ? { estilo: x.estilo } : {}), ...(x.tambem ? { tambem: x.tambem } : {}),
    // a pintada não passa pelo gerador (não tem desenho em código): descrição e tags saem da mesma regra, aqui
    ...enriquecer({ id: x.id, nome: x.nome, palavras: x.palavras, fam: "objeto", img: x.arq }),
  })),
  ...FICHAS.filter((f) => f.seg === s.id),
]);

export const acharSegmento = (id: string) => SEGMENTOS.find((s) => s.id === id);
export const acharFicha = (id: string) => FICHAS_NICHO.find((f) => f.id === id);
/** As peças do nicho e, no fim, as que moram em outro nicho e aparecem aqui também (o mascote de dente na
    Odontologia). A repetida é a MESMA ficha (mesmo id e arquivo), só sem o subgrupo do nicho de origem. */
export function fichasDoSegmento(seg: string): Ficha[] {
  const visitas = FICHAS_NICHO.filter((f) => f.seg !== seg && f.tambem?.includes(seg)).map(({ grupo: _g, ...f }): Ficha => f);
  return [...FICHAS_NICHO.filter((f) => f.seg === seg), ...visitas];
}

/* Um arquivo por segmento, cada um no seu pedaço do pacote. A lista é escrita por extenso
   porque o Vite só separa em pedaços o import() que ele consegue ler aqui. */
const CARGAS: Record<string, () => Promise<{ figurinhas: FigNicho[] }>> = {
  geral: () => import("./segmentos/geral"),
  arquitetura: () => import("./segmentos/arquitetura"),
  engenharia: () => import("./segmentos/engenharia"),
  gastronomia: () => import("./segmentos/gastronomia"),
  fitness: () => import("./segmentos/fitness"),
  saude: () => import("./segmentos/saude"),
  direito: () => import("./segmentos/direito"),
  beleza: () => import("./segmentos/beleza"),
  diaadia: () => import("./segmentos/diaadia"),
  brasil: () => import("./segmentos/brasil"),
  papelaria: () => import("./segmentos/papelaria"),
  nutricao: () => import("./segmentos/nutricao"),
  psicologia: () => import("./segmentos/psicologia"),
  odontologia: () => import("./segmentos/odontologia"),
  fisio: () => import("./segmentos/fisio"),
  imoveis: () => import("./segmentos/imoveis"),
  pet: () => import("./segmentos/pet"),
  moda: () => import("./segmentos/moda"),
  eventos: () => import("./segmentos/eventos"),
  educacao: () => import("./segmentos/educacao"),
  financas: () => import("./segmentos/financas"),
  fe: () => import("./segmentos/fe"),
  divertidas: () => import("./segmentos/divertidas"),
};

/** A figurinha do nicho no formato do editor que já existe (texto e cor editáveis). */
function paraModelo(f: FigNicho, seg: Segmento): Modelo {
  // Walter, 31/12/2026: "acho que pode tirar todas que tem a borda branca". Na aba Por nicho a placa e o selo saem sem o
  // contorno branco de adesivo em volta (só a sombra curta). O formato em si continua com o contorno por padrão.
  return { id: f.id, nome: f.nome, familia: "quadro", nichos: [seg.id], campos: f.campos, paleta: f.paleta ?? seg.paleta, desenhar: (d, ler, p) => semContornoDeFora(() => f.desenhar(d, ler, p)) };
}

const carregados = new Map<string, Modelo>();
const pedidos = new Map<string, Promise<Modelo[]>>();

/** Baixa (uma vez) os desenhos de um segmento. */
export function carregarSegmento(id: string): Promise<Modelo[]> {
  const ja = pedidos.get(id);
  if (ja) return ja;
  const seg = acharSegmento(id), carga = CARGAS[id];
  if (!seg || !carga) return Promise.resolve([]);
  // lettering com objeto (Walter, 31/12/2026): o desenho é síncrono, então as pintadas que ele usa são baixadas antes
  const p = carga().then(async (m) => {
    await carregarPintadas(m.figurinhas.flatMap((f) => f.imagens ?? []));
    return m.figurinhas.map((f) => { const mod = paraModelo(f, seg); carregados.set(mod.id, mod); return mod; });
  });
  // falhou (sem rede): deixa tentar de novo na próxima
  p.catch(() => pedidos.delete(id));
  pedidos.set(id, p);
  return p;
}

/** Modelo já baixado nesta sessão (o montador usa pra reabrir a figurinha no editor). */
export const modeloNichoCarregado = (id: string) => carregados.get(id);

/** Baixa só os segmentos necessários pra uma lista de ids (favoritas, recentes, busca).
    Figurinha pintada não tem desenho em código: é ignorada aqui (a tela mostra a imagem dela direto). */
export async function carregarFigurinhas(ids: string[]): Promise<Modelo[]> {
  const segs = [...new Set(ids.map((id) => acharFicha(id)).filter((f): f is Ficha => !!f && !f.img).map((f) => f.seg))];
  await Promise.all(segs.map(carregarSegmento));
  return ids.map((id) => carregados.get(id)).filter((m): m is Modelo => !!m);
}
