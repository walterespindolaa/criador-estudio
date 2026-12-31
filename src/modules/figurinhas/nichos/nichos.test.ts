import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { FAMILIAS, FICHAS_NICHO, SEGMENTOS, carregarFigurinhas, carregarSegmento, fichasDoSegmento, modeloNichoCarregado } from "./catalogo";
import { PALETAS } from "../nucleo/paletas";
import { MODELOS } from "../nucleo/modelos";
import { FIGURINHAS } from "@/lib/figurinhas";
import {
  LIMITE_RECENTES, PREFS_VAZIAS, alternar, buscar, comRecente, favoritasPrimeiro, filtrar, filtrosAtivos, limparPrefs, moverSegmento, normalizar,
  ordenarSegmentos, segmentoDoNicho, segmentosVisiveis, type PrefsNicho,
} from "./preferencias";

const PASTA = path.resolve(__dirname);
const ids = (l: { id: string }[]) => l.map((x) => x.id);

describe("catálogo por nicho", () => {
  it("tem os 8 segmentos da primeira leva, cada um com pelo menos 12 figurinhas", () => {
    expect(ids(SEGMENTOS)).toEqual(["geral", "arquitetura", "engenharia", "gastronomia", "fitness", "diaadia", "brasil", "papelaria"]);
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
    }
  });

  it("a ficha leve está em dia com os desenhos de cada segmento (rodar o gerador se falhar)", async () => {
    for (const s of SEGMENTOS) {
      const modelos = await carregarSegmento(s.id);
      expect(ids(modelos), s.id).toEqual(ids(fichasDoSegmento(s.id)));
      for (const m of modelos) {
        expect(m.nome).toBe(FICHAS_NICHO.find((f) => f.id === m.id)?.nome);
        for (const c of m.campos) expect(c.padrao.length, `${m.id}.${c.id}`).toBeLessThanOrEqual(c.max);
      }
    }
  });

  it("carrega só o que foi pedido e acha o modelo depois", async () => {
    const [m] = await carregarFigurinhas(["bra-coxinha"]);
    expect(m?.id).toBe("bra-coxinha");
    expect(modeloNichoCarregado("bra-coxinha")).toBe(m);
    expect(await carregarFigurinhas(["nao-existe"])).toEqual([]);
  });

  it("nenhum texto com travessão e nenhum nome de programa registrado", async () => {
    for (const arq of readdirSync(path.join(PASTA, "segmentos"))) expect(readFileSync(path.join(PASTA, "segmentos", arq), "utf8"), arq).not.toContain("\u2014");
    const marca = /\b(revit|autocad|sketchup|photoshop|excel|ifood|whatsapp|instagram)\b/i;
    for (const s of SEGMENTOS) for (const m of await carregarSegmento(s.id)) {
      const texto = [m.nome, ...m.campos.map((c) => c.padrao)].join(" ");
      expect(marca.test(texto), `${m.id}: ${texto}`).toBe(false);
    }
  });
});

describe("segmento do nicho do perfil", () => {
  it("lê texto livre, com acento e mais de um nicho", () => {
    expect(segmentoDoNicho("Arquitetura e interiores", SEGMENTOS)).toBe("arquitetura");
    expect(segmentoDoNicho("Engenheira civil", SEGMENTOS)).toBe("engenharia");
    expect(segmentoDoNicho("Confeitaria artesanal", SEGMENTOS)).toBe("gastronomia");
    expect(segmentoDoNicho("moda, Personal trainer", SEGMENTOS)).toBe("fitness");
    expect(segmentoDoNicho("Bar e petiscos", SEGMENTOS)).toBe("gastronomia");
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
    expect(dois).toHaveLength(10);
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
    const p = limparPrefs({ favoritas: ["bra-coxinha", "pet-pata", "bra-coxinha", 3], fixos: ["brasil", "pet"], ocultos: ["geral", 7], ordem: "x", minhaCor: "sim" }, ids(FICHAS_NICHO), ids(SEGMENTOS));
    expect(p).toEqual({ favoritas: ["bra-coxinha"], recentes: [], fixos: ["brasil"], ordem: [], ocultos: ["geral"], minhaCor: false });
    expect(limparPrefs(null, [], [])).toEqual(PREFS_VAZIAS);
  });
});

describe("busca", () => {
  it("ignora acento e maiúscula", () => {
    expect(normalizar("  Promoção ")).toBe("promocao");
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "PROMOCAO"))).toContain("ger-promo");
  });
  it("acha pelo nome, pela palavra-chave e pelo segmento", () => {
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "coxinha"))[0]).toBe("bra-coxinha");
    expect(ids(buscar(FICHAS_NICHO, SEGMENTOS, "link bio"))).toContain("ger-link-na-bio");
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "papelaria", 100).length).toBeGreaterThanOrEqual(12);
  });
  it("todas as palavras precisam bater; vazio não traz nada", () => {
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "coxinha capacete")).toEqual([]);
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "   ")).toEqual([]);
    expect(buscar(FICHAS_NICHO, SEGMENTOS, "xyzabc")).toEqual([]);
  });
});
