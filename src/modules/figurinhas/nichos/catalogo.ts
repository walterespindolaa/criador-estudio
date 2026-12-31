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
import type { FigNicho } from "./formatos";
import { FICHAS } from "./fichas.gerado";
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
}

/** Tipo de peça, pro filtro. */
export type Familia = "objeto" | "humor" | "placa" | "util";
export const FAMILIAS: { id: Familia; nome: string }[] = [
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
}

/* A ordem daqui é a ordem padrão da tela, depois do segmento do nicho da pessoa e do Geral.
   Walter, 31/12/2026: primeira leva com poucos segmentos bem feitos em vez de dezessete mornos.
   Segunda leva (Walter, 31/12/2026): entraram Saúde, Direito e Beleza. Os outros ofícios (moda,
   imóveis, pet, educação, finanças, fotografia, eventos, e um Retrô) ficam pra próxima, no mesmo molde. */
export const SEGMENTOS: Segmento[] = [
  { id: "geral", nome: "Geral", curto: "Geral", paleta: "laranja", termos: [] },
  { id: "arquitetura", nome: "Arquitetura e Interiores", curto: "Arquitetura", paleta: "azul", termos: ["arquitet", "interiores", "decoracao de interiores", "design de interiores", "paisagis", "urbanis"] },
  { id: "engenharia", nome: "Engenharia e Obra", curto: "Engenharia", paleta: "obra", termos: ["engenh", "construcao", "construtora", "obra", "reforma", "empreiteir"] },
  { id: "gastronomia", nome: "Gastronomia", curto: "Gastronomia", paleta: "laranja", termos: ["gastronomia", "restaurante", "confeitaria", "cafe", "cafeteria", "doceria", "padaria", "pizzaria", "hamburgueria", "bar", "culinaria", "comida", "food", "delivery", "bolo", "doces", "chef", "cozinha", "marmita", "acai", "sorveteria"],
    grupos: [{ id: "restaurante", nome: "Restaurante e delivery" }, { id: "cafeteria", nome: "Cafeteria e confeitaria" }, { id: "bar", nome: "Bar e drinques" }] },
  { id: "fitness", nome: "Fitness e Academia", curto: "Fitness", paleta: "laranja", termos: ["fitness", "personal", "academia", "treino", "crossfit", "pilates", "yoga", "corrida", "musculacao", "esporte", "educacao fisica"] },
  { id: "saude", nome: "Saúde", curto: "Saúde", paleta: "esmeralda", termos: ["saude", "medic", "clinica", "odonto", "dentista", "fisioterap", "nutri", "psicolog", "enfermag", "biomedic", "harmonizacao", "dermato", "farmac", "terapeut"] },
  { id: "direito", nome: "Direito", curto: "Direito", paleta: "vinho", termos: ["direito", "advog", "advocacia", "juridic", "previdenciar", "trabalhista"] },
  { id: "beleza", nome: "Beleza", curto: "Beleza", paleta: "rosa", termos: ["beleza", "salao", "cabelo", "cabeleir", "manicure", "unhas", "nail", "estetica", "esteticista", "maquiagem", "maquiador", "sobrancelha", "cilios", "lash", "trancista"] },
  { id: "diaadia", nome: "Dia a dia", curto: "Dia a dia", paleta: "rosa", termos: ["lifestyle", "estilo de vida", "blog", "influenc", "criador", "criadora", "rotina", "maternidade", "viagem"],
    grupos: [{ id: "rotina", nome: "Rotina" }, { id: "patches", nome: "Patches" }, { id: "verao", nome: "Verão e praia" }] },
  { id: "brasil", nome: "Brasil", curto: "Brasil", paleta: "esmeralda", termos: ["brasil", "brasilidade", "artesanato", "turismo", "regional"],
    grupos: [{ id: "comida", nome: "Comida e bebida" }, { id: "jeito", nome: "Casa, praia e bicho" }, { id: "expressoes", nome: "Expressões" }] },
  { id: "papelaria", nome: "Papelaria", curto: "Papelaria", paleta: "rosa", termos: ["papelaria", "planner", "scrapbook", "encadern"] },
];

/* Walter, 31/12/2026: em cada segmento as pintadas vêm primeiro (são os objetos) e depois as de texto.
   No filtro "Tipo de peça" elas são "Objetos". */
export const FICHAS_NICHO: Ficha[] = SEGMENTOS.flatMap((s) => [
  ...PINTADAS.filter((x) => x.seg === s.id).map((x): Ficha => ({ id: x.id, nome: x.nome, seg: x.seg, palavras: x.palavras, fam: "objeto", img: x.arq, ...(x.grupo ? { grupo: x.grupo } : {}) })),
  ...FICHAS.filter((f) => f.seg === s.id),
]);

export const acharSegmento = (id: string) => SEGMENTOS.find((s) => s.id === id);
export const acharFicha = (id: string) => FICHAS_NICHO.find((f) => f.id === id);
export const fichasDoSegmento = (seg: string) => FICHAS_NICHO.filter((f) => f.seg === seg);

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
};

/** A figurinha do nicho no formato do editor que já existe (texto e cor editáveis). */
function paraModelo(f: FigNicho, seg: Segmento): Modelo {
  return { id: f.id, nome: f.nome, familia: "quadro", nichos: [seg.id], campos: f.campos, paleta: f.paleta ?? seg.paleta, desenhar: f.desenhar };
}

const carregados = new Map<string, Modelo>();
const pedidos = new Map<string, Promise<Modelo[]>>();

/** Baixa (uma vez) os desenhos de um segmento. */
export function carregarSegmento(id: string): Promise<Modelo[]> {
  const ja = pedidos.get(id);
  if (ja) return ja;
  const seg = acharSegmento(id), carga = CARGAS[id];
  if (!seg || !carga) return Promise.resolve([]);
  const p = carga().then((m) => m.figurinhas.map((f) => { const mod = paraModelo(f, seg); carregados.set(mod.id, mod); return mod; }));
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
