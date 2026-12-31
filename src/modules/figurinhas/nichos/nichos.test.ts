import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { FAMILIAS, FICHAS_NICHO, SEGMENTOS, carregarFigurinhas, carregarSegmento, fichasDoSegmento, modeloNichoCarregado } from "./catalogo";
import { PINTADAS, urlMiniPintada, urlPintada } from "./pintadas";
import { ESPESSURA_BORDA, filtroBorda, podeTerBorda } from "./borda";
import type { Lettering } from "./lettering";
import { PALETAS } from "../nucleo/paletas";
import { MODELOS } from "../nucleo/modelos";
import { FIGURINHAS } from "@/lib/figurinhas";
import {
  LIMITE_RECENTES, PREFS_VAZIAS, alternar, buscar, comRecente, favoritasPrimeiro, filtrar, filtrosAtivos, limparPrefs, moverSegmento, nichosDaBusca, normalizar,
  ordenarSegmentos, segmentoDoNicho, segmentosVisiveis, type PrefsNicho,
} from "./preferencias";

const PASTA = path.resolve(__dirname);
const ids = (l: { id: string }[]) => l.map((x) => x.id);

describe("catálogo por nicho", () => {
  it("tem os 21 segmentos (dez nichos novos na terceira leva), cada um com pelo menos 12 figurinhas", () => {
    expect(ids(SEGMENTOS)).toEqual(["geral", "arquitetura", "engenharia", "gastronomia", "fitness", "nutricao", "saude", "odontologia", "psicologia", "fisio", "direito", "financas", "imoveis", "beleza", "moda", "pet", "eventos", "educacao", "diaadia", "brasil", "papelaria"]);
    // Walter, 31/12/2026: "Fitness" virou "Academia e fitness", com o mesmo id (favorito de ninguém se perde)
    expect(SEGMENTOS.find((x) => x.id === "fitness")?.nome).toBe("Academia e fitness");
    for (const s of SEGMENTOS) expect(fichasDoSegmento(s.id).length, s.id).toBeGreaterThanOrEqual(12);
  });

  it("ids únicos, estáveis no formato e sem bater com as outras coleções", () => {
    const todos = ids(FICHAS_NICHO);
    expect(new Set(todos).size).toBe(todos.length);
    for (const id of todos) expect(id).toMatch(/^[a-z]{3}-[a-z0-9-]+$/);
    const outros = new Set([...ids(MODELOS), ...ids(FIGURINHAS)]);
    expect(todos.filter((id) => outros.has(id))).toEqual([]);
  });

  it("toda ficha tem nome, palavras de busca, família e segmento que existem; subgrupo só se o segmento tem", () => {
    const fams = new Set(FAMILIAS.map((f) => f.id as string));
    for (const f of FICHAS_NICHO) {
      const seg = SEGMENTOS.find((s) => s.id === f.seg);
      expect(seg, f.id).toBeTruthy();
      expect(f.nome.trim().length, f.id).toBeGreaterThan(1);
      expect(f.palavras.trim().split(/\s+/).length, f.id).toBeGreaterThanOrEqual(2);
      expect(fams.has(f.fam), f.id).toBe(true);
      if (seg?.grupos) expect(seg.grupos.some((g) => g.id === f.grupo), `${f.id}: grupo ${f.grupo}`).toBe(true);
      else expect(f.grupo, f.id).toBeUndefined();
    }
    for (const s of SEGMENTOS) {
      expect(PALETAS.some((p) => p.id === s.paleta), s.id).toBe(true);
      // subgrupo vazio seria um filtro que não mostra nada
      for (const g of s.grupos ?? []) expect(FICHAS_NICHO.some((f) => f.seg === s.id && f.grupo === g.id), `${s.id}/${g.id}`).toBe(true);
    }
  });

  it("curadoria: no máximo 2 pílulas por nicho; nicho de ofício tem objeto, frase e placa", () => {
    for (const s of SEGMENTOS) {
      const fichas = fichasDoSegmento(s.id);
      expect(fichas.filter((f) => f.pilula).length, s.id).toBeLessThanOrEqual(2);
      if (["arquitetura", "engenharia", "gastronomia", "fitness"].includes(s.id)) {
        for (const fam of ["objeto", "humor", "placa"]) expect(fichas.filter((f) => f.fam === fam).length, `${s.id}/${fam}`).toBeGreaterThanOrEqual(3);
      }
      // segmento novo da segunda leva: pelo menos 6 peças de texto editáveis, além das pintadas
      // terceira leva: cada nicho novo tem pelo menos 6 placas e selos editáveis, além das pintadas e do lettering
      if (["nutricao", "psicologia", "odontologia", "fisio", "imoveis", "pet", "moda", "eventos", "educacao", "financas"].includes(s.id)) {
        expect(fichas.filter((f) => !f.img && f.fam !== "lettering").length, s.id).toBeGreaterThanOrEqual(6);
        expect(fichas.filter((f) => f.img).length, s.id).toBeGreaterThanOrEqual(7);
      }
      if (["saude", "direito", "beleza"].includes(s.id)) {
        expect(fichas.filter((f) => !f.img && f.fam !== "lettering").length, s.id).toBeGreaterThanOrEqual(6);
        for (const fam of ["objeto", "humor", "placa", "util"]) expect(fichas.filter((f) => f.fam === fam).length, `${s.id}/${fam}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("a ficha leve está em dia com os desenhos de cada segmento (rodar o gerador se falhar)", async () => {
    for (const s of SEGMENTOS) {
      const modelos = await carregarSegmento(s.id);
      // a pintada é imagem, não tem desenho em código: fica fora desta conferência
      expect(ids(modelos), s.id).toEqual(ids(fichasDoSegmento(s.id).filter((f) => !f.img)));
      for (const m of modelos) {
        expect(m.nome).toBe(FICHAS_NICHO.find((f) => f.id === m.id)?.nome);
        for (const c of m.campos) expect(c.padrao.length, `${m.id}.${c.id}`).toBeLessThanOrEqual(c.max);
      }
    }
  }, 30000);

  it("carrega só o que foi pedido e acha o modelo depois", async () => {
    const [m] = await carregarFigurinhas(["bra-bora"]);
    expect(m?.id).toBe("bra-bora");
    expect(modeloNichoCarregado("bra-bora")).toBe(m);
    expect(await carregarFigurinhas(["nao-existe"])).toEqual([]);
    // pintada não tem modelo pra baixar
    expect(await carregarFigurinhas(["pin-brasil-chope"])).toEqual([]);
  }, 30000);

  it("nenhum texto com travessão e nenhum nome de programa registrado", async () => {
    for (const arq of readdirSync(path.join(PASTA, "segmentos"))) expect(readFileSync(path.join(PASTA, "segmentos", arq), "utf8"), arq).not.toContain("\u2014");
    const marca = /\b(revit|autocad|sketchup|photoshop|excel|ifood|whatsapp|instagram)\b/i;
    for (const s of SEGMENTOS) for (const m of await carregarSegmento(s.id)) {
      const texto = [m.nome, ...m.campos.map((c) => c.padrao)].join(" ");
      expect(marca.test(texto), `${m.id}: ${texto}`).toBe(false);
    }
  }, 30000);
});

/* Walter, 31/12/2026: as figurinhas pintadas são os objetos de cada segmento, no lugar dos
   objetos desenhados em código que ele reprovou. */
describe("figurinhas pintadas", () => {
  const PUBLICO = path.resolve(PASTA, "../../../../public");
  it("todo objeto do catálogo é pintado (nenhum objeto desenhado em código sobrou)", () => {
    const objetos = FICHAS_NICHO.filter((f) => f.fam === "objeto");
    expect(objetos.length).toBe(PINTADAS.length);
    expect(objetos.every((f) => !!f.img)).toBe(true);
    expect(FICHAS_NICHO.filter((f) => f.img).every((f) => f.fam === "objeto")).toBe(true);
  });
  it("em cada segmento as pintadas vêm antes das de texto", () => {
    for (const s of SEGMENTOS) {
      const l = fichasDoSegmento(s.id), primeiraDeTexto = l.findIndex((f) => !f.img);
      if (primeiraDeTexto >= 0) expect(l.slice(primeiraDeTexto).some((f) => f.img), s.id).toBe(false);
    }
    for (const s of SEGMENTOS) if (s.id !== "geral") expect(fichasDoSegmento(s.id)[0]?.img, s.id).toBeTruthy();
  });
  it("cada pintada tem o arquivo e a miniatura em public, leves e com nome sem acento", () => {
    for (const x of PINTADAS) {
      expect(x.arq, x.id).toMatch(/^[a-z0-9-]+$/);
      for (const [url, teto] of [[urlPintada(x.arq), 64], [urlMiniPintada(x.arq), 18]] as const) {
        const arq = path.join(PUBLICO, url);
        expect(existsSync(arq), url).toBe(true);
        expect(statSync(arq).size / 1024, url).toBeLessThan(teto);
      }
    }
  });
  it("não sobra arquivo de pintada sem ficha", () => {
    const usados = new Set(PINTADAS.map((x) => `${x.arq}.webp`));
    for (const pasta of ["figurinhas/pintadas", "figurinhas/pintadas/mini"]) {
      const soltos = readdirSync(path.join(PUBLICO, pasta)).filter((a) => a.endsWith(".webp") && !usados.has(a));
      expect(soltos, pasta).toEqual([]);
    }
  });
  it("Gastronomia divide as pintadas entre restaurante, delivery, cafeteria e bar", () => {
    const por = (g: string) => FICHAS_NICHO.filter((f) => f.seg === "gastronomia" && f.img && f.grupo === g).length;
    // Walter, 31/12/2026: a sacola e a moto de entrega foram pro subgrupo Delivery
    expect([por("restaurante"), por("delivery"), por("cafeteria"), por("bar")]).toEqual([14, 2, 10, 6]);
  });
  it("segunda leva: cada folha caiu no segmento e no subgrupo certos", () => {
    const pin = (seg: string, g?: string) => FICHAS_NICHO.filter((f) => f.seg === seg && f.img && (g === undefined || f.grupo === g)).length;
    // Walter, 31/12/2026: a fita transparente saiu (veio cinza opaca), por isso 31 na Papelaria.
    expect([pin("saude"), pin("direito"), pin("beleza"), pin("papelaria")]).toEqual([8, 8, 16, 31]);
    // Brasil: 5 da primeira leva + 16 da folha de comida. Dia a dia: 14 de rotina (perfume e fone ficaram de fora), 16 patches, 16 de verão
    expect(pin("brasil", "comida")).toBe(21);
    expect([pin("diaadia", "rotina"), pin("diaadia", "patches"), pin("diaadia", "verao")]).toEqual([14, 16, 16]);
    expect(ids(FICHAS_NICHO)).toContain("pin-brasil-carro-amarelo");
    for (const fora of ["pin-rotina-perfume", "pin-rotina-fone"]) expect(ids(FICHAS_NICHO)).not.toContain(fora);
  });
  it("terceira leva: 8 pintadas por nicho novo (eventos com 7, a câmera ficou de fora)", () => {
    const pin = (seg: string) => FICHAS_NICHO.filter((f) => f.seg === seg && f.img).length;
    expect(["nutricao", "psicologia", "odontologia", "fisio", "imoveis", "pet", "moda", "eventos", "educacao", "financas"].map(pin)).toEqual([8, 8, 8, 8, 8, 8, 8, 7, 8, 8]);
    expect(PINTADAS).toHaveLength(299);
    // a capa de cada nicho na primeira tela é uma pintada que existe
    for (const s of SEGMENTOS) if (s.capa) expect(PINTADAS.some((x) => x.arq === s.capa), s.id).toBe(true);
  });
});

/* Walter, 31/12/2026: "nao pode ter essa borda branca em todas... tem q ser opcional". */
describe("borda branca opcional", () => {
  it("patch bordado e papelaria nunca têm borda; o resto pode ter", () => {
    expect(podeTerBorda("patch-coracao")).toBe(false);
    expect(podeTerBorda("papelaria-clipe-rosa")).toBe(false);
    expect(podeTerBorda("arquitetura-poltrona")).toBe(true);
    expect(podeTerBorda(undefined)).toBe(false);
  });
  it("o filtro da tela soma a mesma espessura do canvas", () => {
    // oito sombras em cadeia somam 2,4 passos pra cada lado: 2,4 x passo = espessura
    const passo = Number(filtroBorda(1000).match(/drop-shadow\(([\d.]+)px/)?.[1]);
    expect(passo * 2.4).toBeCloseTo(1000 * ESPESSURA_BORDA, 0);
    expect(filtroBorda(1000).match(/drop-shadow/g)).toHaveLength(8);
    expect(filtroBorda(132, true).match(/drop-shadow/g)).toHaveLength(4);
  });
  it("desligada por padrão e guardada com as preferências", () => {
    expect(PREFS_VAZIAS.borda).toBe(false);
    expect(limparPrefs({ borda: true }, [], []).borda).toBe(true);
    expect(limparPrefs({ borda: "sim" }, [], []).borda).toBe(false);
  });
});

/* Walter, 31/12/2026: "precisa ser umas mais bonitas e diferentes". */
describe("lettering por nicho", () => {
  it("todo nicho tem de 10 a 20 peças, nos três climas, e pelo menos 3 com pintada do próprio nicho", async () => {
    const comps = new Set<string>();
    for (const s of SEGMENTOS) {
      const m = (await import(`./segmentos/${s.id}.ts`)) as { figurinhas: (Lettering & { id: string })[] };
      const l = m.figurinhas.filter((f) => f.fam === "lettering");
      expect(l.length, s.id).toBeGreaterThanOrEqual(10);
      expect(l.length, s.id).toBeLessThanOrEqual(20);
      expect(new Set(l.map((f) => f.clima)).size, s.id).toBe(3);
      for (const f of l) { comps.add(f.comp); expect(f.id, f.id).toMatch(/^[a-z]{3}-l-/); }
      const imagens = l.flatMap((f) => f.imagens ?? []);
      // o Geral não tem pintada própria, então fica só com texto
      if (s.id !== "geral") expect(l.filter((f) => f.imagens?.length).length, s.id).toBeGreaterThanOrEqual(3);
      for (const arq of imagens) expect(PINTADAS.find((x) => x.arq === arq)?.seg, `${s.id}: ${arq}`).toBe(s.id);
    }
    expect(comps.size).toBeGreaterThanOrEqual(18);
  }, 30000);
  it("nutrição não promete emagrecimento nem resultado de saúde", async () => {
    const m = (await import("./segmentos/nutricao.ts")) as { figurinhas: { campos: { padrao: string }[] }[] };
    const texto = m.figurinhas.flatMap((f) => f.campos.map((c) => c.padrao)).join(" ").toLowerCase();
    expect(/emagre|perca|quilos|kg|seca |cura/.test(texto)).toBe(false);
  });
});

describe("segmento do nicho do perfil", () => {
  it("lê texto livre, com acento e mais de um nicho", () => {
    expect(segmentoDoNicho("Arquitetura e interiores", SEGMENTOS)).toBe("arquitetura");
    expect(segmentoDoNicho("Engenheira civil", SEGMENTOS)).toBe("engenharia");
    expect(segmentoDoNicho("Confeitaria artesanal", SEGMENTOS)).toBe("gastronomia");
    expect(segmentoDoNicho("viagens, Personal trainer", SEGMENTOS)).toBe("fitness");
    expect(segmentoDoNicho("Bar e petiscos", SEGMENTOS)).toBe("gastronomia");
  });
  it("leva pros segmentos novos: saúde, direito e beleza", () => {
    expect(segmentoDoNicho("Harmonização orofacial", SEGMENTOS)).toBe("saude");
    expect(segmentoDoNicho("Médica dermatologista", SEGMENTOS)).toBe("saude");
    expect(segmentoDoNicho("Advogada previdenciária", SEGMENTOS)).toBe("direito");
    expect(segmentoDoNicho("Salão de beleza", SEGMENTOS)).toBe("beleza");
    expect(segmentoDoNicho("Nail designer", SEGMENTOS)).toBe("beleza");
  });
  it("leva pros nichos da terceira leva", () => {
    expect(segmentoDoNicho("Dentista", SEGMENTOS)).toBe("odontologia");
    expect(segmentoDoNicho("Nutricionista", SEGMENTOS)).toBe("nutricao");
    expect(segmentoDoNicho("Psicóloga clínica", SEGMENTOS)).toBe("psicologia");
    expect(segmentoDoNicho("Estúdio de pilates", SEGMENTOS)).toBe("fisio");
    expect(segmentoDoNicho("Corretora de imóveis", SEGMENTOS)).toBe("imoveis");
    expect(segmentoDoNicho("Pet shop", SEGMENTOS)).toBe("pet");
    expect(segmentoDoNicho("Loja de roupas", SEGMENTOS)).toBe("moda");
    expect(segmentoDoNicho("Fotógrafa de casamento", SEGMENTOS)).toBe("eventos");
    expect(segmentoDoNicho("Professora de inglês", SEGMENTOS)).toBe("educacao");
    expect(segmentoDoNicho("Contabilidade", SEGMENTOS)).toBe("financas");
  });
  it("termo curto só vale como palavra inteira", () => {
    expect(segmentoDoNicho("Barbearia", SEGMENTOS)).toBeNull();
    expect(segmentoDoNicho("Manobras radicais", SEGMENTOS)).toBeNull();
  });
  it("sem nicho, ou nicho que não conhece, não escolhe nada", () => {
    expect(segmentoDoNicho(null, SEGMENTOS)).toBeNull();
    expect(segmentoDoNicho("", SEGMENTOS)).toBeNull();
    expect(segmentoDoNicho("astronomia amadora", SEGMENTOS)).toBeNull();
  });
});

describe("ordem dos segmentos", () => {
  const prefs = (p: Partial<PrefsNicho>): PrefsNicho => ({ ...PREFS_VAZIAS, ...p });
  it("automática: nicho do perfil, depois Geral, depois o catálogo", () => {
    expect(ids(ordenarSegmentos(SEGMENTOS, PREFS_VAZIAS, "fitness")).slice(0, 3)).toEqual(["fitness", "geral", "arquitetura"]);
    expect(ids(ordenarSegmentos(SEGMENTOS, PREFS_VAZIAS, null))[0]).toBe("geral");
    expect(ordenarSegmentos(SEGMENTOS, PREFS_VAZIAS, "brasil")).toHaveLength(SEGMENTOS.length);
  });
  it("fixados vão na frente, na ordem base", () => {
    const o = ids(ordenarSegmentos(SEGMENTOS, prefs({ fixos: ["papelaria", "brasil"] }), "fitness"));
    expect(o.slice(0, 4)).toEqual(["brasil", "papelaria", "fitness", "geral"]);
  });
  it("ordem da pessoa ganha do nicho do perfil, e segmento novo entra no fim", () => {
    const o = ids(ordenarSegmentos(SEGMENTOS, prefs({ ordem: ["papelaria", "brasil"] }), "fitness"));
    expect(o.slice(0, 3)).toEqual(["papelaria", "brasil", "geral"]);
    expect(new Set(o).size).toBe(SEGMENTOS.length);
  });
  it("escondido some da tela; esconder todos não deixa a tela vazia", () => {
    const v = ids(segmentosVisiveis(SEGMENTOS, prefs({ ocultos: ["geral", "papelaria"] }), null));
    expect(v).not.toContain("geral");
    expect(v).toHaveLength(SEGMENTOS.length - 2);
    expect(segmentosVisiveis(SEGMENTOS, prefs({ ocultos: ids(SEGMENTOS) }), null)).toHaveLength(SEGMENTOS.length);
  });
  it("mover troca de lugar e segura o índice dentro da lista", () => {
    expect(moverSegmento(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moverSegmento(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moverSegmento(["a", "b"], 0, 5)).toEqual(["b", "a"]);
    const l = ["a", "b"];
    expect(moverSegmento(l, 5, 0)).toBe(l);
    expect(moverSegmento(l, 1, 1)).toBe(l);
  });
  it("fixado não desce pro meio dos soltos, e solto não sobe pro meio dos fixados", () => {
    const l = ["f1", "f2", "s1", "s2"];
    expect(moverSegmento(l, 0, 3, 2)).toEqual(["f2", "f1", "s1", "s2"]);
    expect(moverSegmento(l, 3, 0, 2)).toEqual(["f1", "f2", "s2", "s1"]);
    expect(moverSegmento(l, 2, 1, 2)).toBe(l);
  });
});

describe("filtro da gaveta", () => {
  it("por segmento, subgrupo e tipo de peça", () => {
    const tudo = filtrar(FICHAS_NICHO, { seg: "gastronomia", grupo: null, fams: [] });
    expect(tudo).toHaveLength(fichasDoSegmento("gastronomia").length);
    const bar = filtrar(FICHAS_NICHO, { seg: "gastronomia", grupo: "bar", fams: [] });
    expect(bar.length).toBeGreaterThan(0);
    expect(bar.every((f) => f.grupo === "bar")).toBe(true);
    const objetos = filtrar(FICHAS_NICHO, { seg: "gastronomia", grupo: "bar", fams: ["objeto"] });
    expect(objetos.every((f) => f.fam === "objeto" && f.grupo === "bar")).toBe(true);
    const dois = filtrar(FICHAS_NICHO, { seg: "engenharia", grupo: null, fams: ["objeto", "placa"] });
    // 16 pintadas (objetos) + 5 placas e selos
    expect(dois).toHaveLength(21);
    expect(dois.slice(0, 16).every((f) => !!f.img)).toBe(true);
  });
  it("conta os filtros ligados além do segmento", () => {
    expect(filtrosAtivos({ seg: "geral", grupo: null, fams: [] })).toBe(0);
    expect(filtrosAtivos({ seg: "gastronomia", grupo: "bar", fams: ["objeto", "humor"] })).toBe(3);
  });
});

describe("favoritas e recentes", () => {
  it("favoritar põe na frente e desfavoritar tira", () => {
    expect(alternar(["a"], "b")).toEqual(["b", "a"]);
    expect(alternar(["b", "a"], "b")).toEqual(["a"]);
  });
  it("favoritas aparecem primeiro, na ordem em que foram marcadas", () => {
    const itens = [{ id: "x" }, { id: "y" }, { id: "z" }, { id: "w" }];
    expect(ids(favoritasPrimeiro(itens, ["w", "y"]))).toEqual(["w", "y", "x", "z"]);
    expect(ids(favoritasPrimeiro(itens, []))).toEqual(["x", "y", "z", "w"]);
  });
  it("recente sobe pra frente sem repetir e respeita o limite", () => {
    expect(comRecente(["a", "b"], "b")).toEqual(["b", "a"]);
    const cheia = Array.from({ length: LIMITE_RECENTES }, (_, i) => `f${i}`);
    expect(comRecente(cheia, "novo")).toHaveLength(LIMITE_RECENTES);
  });
  it("limpa o que veio estragado do armazenamento (inclusive id do catálogo antigo)", () => {
    // "bra-coxinha" e "eng-capacete" eram objetos desenhados em código, tirados em 31/12/2026: favorito antigo some sem quebrar a tela.
    // "ger-pergunta", "dia-flor" e "fit-bateria" são peças de texto cortadas na revisão da segunda leva: mesma coisa.
    const p = limparPrefs({ favoritas: ["bra-coxinha", "ger-pergunta", "pin-brasil-chope", "pet-pata", "dia-flor", "pin-brasil-chope", 3], recentes: ["eng-capacete", "fit-bateria", "bra-bora"], fixos: ["brasil", "petx"], ocultos: ["geral", 7], ordem: "x", minhaCor: "sim" }, ids(FICHAS_NICHO), ids(SEGMENTOS));
    expect(p).toEqual({ favoritas: ["pin-brasil-chope"], recentes: ["bra-bora"], fixos: ["brasil"], ordem: [], ocultos: ["geral"], minhaCor: false, borda: false });
    expect(limparPrefs(null, [], [])).toEqual(PREFS_VAZIAS);
  });
});

describe("busca", () => {
  it("ignora acento e maiúscula", () => {
    expect(normalizar("  Promoção ")).toBe("promocao");
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "PROMOCAO"))).toContain("ger-promo");
  });
  it("acha pelo nome, pela palavra-chave e pelo segmento", () => {
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "chope"))[0]).toBe("pin-brasil-chope");
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "boteco"))).toEqual(expect.arrayContaining(["pin-brasil-chope", "pin-cafebar-chope", "pin-brasil-mesa-de-bar"]));
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "capacete"))[0]).toBe("pin-engenharia-capacete");
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "link bio"))).toContain("ger-link-na-bio");
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "papelaria", 100).length).toBeGreaterThanOrEqual(12);
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "estetoscopio"))[0]).toBe("pin-saude-estetoscopio");
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "agenda aberta", 100))).toEqual(expect.arrayContaining(["ger-agenda", "sau-agenda", "bel-agenda"]));
  });
  it("acha o nicho pelo nome da profissão (Walter, 31/12/2026)", () => {
    const nicho = (t: string) => ids(nichosDaBusca(SEGMENTOS, t));
    expect(nicho("academia")).toEqual(["fitness"]);
    expect(nicho("advogado")).toEqual(["direito"]);
    expect(nicho("nutri")).toEqual(["nutricao"]);
    expect(nicho("psico")).toEqual(["psicologia"]);
    expect(nicho("dentista")).toEqual(["odontologia"]);
    expect(nicho("pet")).toEqual(["pet"]);
    expect(nicho("imobiliária")).toEqual(["imoveis"]);
    expect(nicho("loja")).toEqual(["moda"]);
    expect(nicho("festa")).toEqual(["eventos"]);
    expect(nicho("professor")).toEqual(["educacao"]);
    expect(nicho("contador")).toEqual(["financas"]);
    // termo curto não casa no meio de outra palavra
    expect(nicho("barbearia")).toEqual([]);
    // e as figurinhas do nicho vêm junto
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "advogado").every((f) => f.seg === "direito")).toBe(true);
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "advogado").length).toBeGreaterThan(10);
  });
  it("todas as palavras precisam bater; vazio não traz nada", () => {
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "coxinha capacete")).toEqual([]);
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "   ")).toEqual([]);
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "xyzabc")).toEqual([]);
  });
});
