import { describe, it, expect, beforeEach } from "vitest";
import {
  CARTAO_ESCURO, CHAVE_CORES, contrasteEntre, lerCoresDasTelas, salvarCoresDasTelas, tonsDaMinhaCor,
  SOBRE_CLARO, SOBRE_ESCURO,
} from "./coresDasTelas";
import { applyAccent, corLegivelDoTema, definirCoresDasTelas } from "./applyTheme";
import { TOM, TOM_CRIA, corDaBola, tomVars, tomVarsFixo } from "./visualCriador";

/* Walter, 29/12/2026: "a pessoa tem q ter a opcao de ter a cor q ela selecionou
   ou a padrao do sistema em todas as telas". Aqui fica travado o que não pode
   quebrar: o padrão é a cor da pessoa, a cor de status não muda e o texto
   sempre dá pra ler, com qualquer cor escolhida, no claro e no escuro. */

// Laranja do Cria, um azul bem escuro, um amarelo bem claro e os extremos.
const CORES = ["#EA4918", "#1E3A8A", "#FFE680", "#0B0B0B", "#FFFFFF", "#FF77B9", "#01A652", "#808080"];

/** O que o applyAccent entrega: no claro, cor fraca escurece; no escuro, troca o texto. */
function doBotao(hex: string, modo: "light" | "dark"): [string, string] {
  const fraco = contrasteEntre(hex, SOBRE_CLARO) < 3;
  return modo === "light" ? [fraco ? corLegivelDoTema(hex) : hex, SOBRE_CLARO] : [hex, fraco ? SOBRE_ESCURO : SOBRE_CLARO];
}

describe("opção Cores das telas", () => {
  beforeEach(() => localStorage.clear());

  it("o padrão de todo mundo é a cor da pessoa", () => {
    expect(lerCoresDasTelas()).toBe("minha");
    localStorage.setItem(CHAVE_CORES, "qualquer coisa");
    expect(lerCoresDasTelas()).toBe("minha");
  });

  it("guarda a escolha no aparelho", () => {
    salvarCoresDasTelas("cria");
    expect(lerCoresDasTelas()).toBe("cria");
    salvarCoresDasTelas("minha");
    expect(lerCoresDasTelas()).toBe("minha");
  });
});

describe("tons calculados da cor da pessoa", () => {
  for (const modo of ["light", "dark"] as const) {
    for (const hex of CORES) {
      it(`${hex} no ${modo === "light" ? "claro" : "escuro"}: dá pra ler`, () => {
        const [forteBase, sobreBase] = doBotao(hex, modo);
        const t = tonsDaMinhaCor(forteBase, sobreBase, modo);
        expect(contrasteEntre(t.texto, t.claro)).toBeGreaterThanOrEqual(4.5);
        expect(contrasteEntre(t.sobre, t.forte)).toBeGreaterThanOrEqual(3);
        if (modo === "dark") expect(contrasteEntre(t.forte, CARTAO_ESCURO)).toBeGreaterThanOrEqual(3);
        for (const cor of Object.values(t)) expect(cor).toMatch(/^#[0-9a-f]{6}$/i);
      });
    }
  }

  it("no claro, a faixa é a mesma cor do botão principal", () => {
    expect(tonsDaMinhaCor("#EA4918", SOBRE_CLARO, "light").forte).toBe("#EA4918");
  });

  it("cor inválida cai no laranja do Cria", () => {
    expect(tonsDaMinhaCor("azul", "", "light").forte).toBe("#EA4918");
  });
});

describe("tom de área e tom de status", () => {
  it("o tom de área aponta pra cor da pessoa, com a cor do Cria de reserva", () => {
    expect(TOM.rosa.forte).toBe("var(--minha-forte, #FF77B9)");
    expect(tomVars("verde")["--tom-claro" as never]).toBe("var(--minha-claro, #E6F7EE)");
    expect(tomVars("azul")["--tom-sobre" as never]).toBe("var(--minha-sobre, #FFFFFF)");
    expect(corDaBola("amarelo")).toBe("var(--minha-bola, #FFCF03)");
  });

  it("todos os tons de área resolvem pra MESMA variável", () => {
    const fortes = (["laranja", "rosa", "azul", "verde", "amarelo", "lilas"] as const).map((t) => TOM[t].forte.split(",")[0]);
    expect(new Set(fortes).size).toBe(1);
  });

  it("o cinza neutro não segue a cor da pessoa", () => {
    expect(TOM.areia.forte).toBe("#A0A0AA");
    expect(tomVars("areia")["--tom-forte" as never]).toBe("#A0A0AA");
  });

  it("cor de status fica a do Cria", () => {
    expect(tomVarsFixo("verde")["--tom-forte" as never]).toBe(TOM_CRIA.verde.forte);
    expect(tomVarsFixo("verde")["--tom-texto" as never]).toBe("#017A3D");
    expect(String(tomVarsFixo("amarelo")["--tom-texto-escuro" as never])).not.toContain("--minha");
  });
});

describe("pintura no <html>", () => {
  const raiz = document.documentElement;
  beforeEach(() => { localStorage.clear(); raiz.classList.remove("dark"); });

  it("Minha cor escreve as variáveis a partir do destaque", () => {
    applyAccent("#1E3A8A");
    expect(raiz.getAttribute("data-cores")).toBe("minha");
    expect(raiz.style.getPropertyValue("--minha-forte").toLowerCase()).toBe("#1e3a8a");
    expect(raiz.style.getPropertyValue("--minha-claro")).not.toBe("");
  });

  it("Cores do Cria tira as variáveis e Minha cor devolve", () => {
    applyAccent("#1E3A8A");
    definirCoresDasTelas("cria");
    expect(raiz.getAttribute("data-cores")).toBe("cria");
    expect(raiz.style.getPropertyValue("--minha-forte")).toBe("");
    definirCoresDasTelas("minha");
    expect(raiz.style.getPropertyValue("--minha-forte").toLowerCase()).toBe("#1e3a8a");
  });

  it("amarelo claro no modo claro escurece junto com o botão", () => {
    applyAccent("#FFE680");
    const forte = raiz.style.getPropertyValue("--minha-forte");
    expect(contrasteEntre(forte, SOBRE_CLARO)).toBeGreaterThanOrEqual(4.5);
  });

  it("no escuro, azul escuro clareia pra aparecer", () => {
    raiz.classList.add("dark");
    applyAccent("#1E3A8A");
    expect(contrasteEntre(raiz.style.getPropertyValue("--minha-forte"), CARTAO_ESCURO)).toBeGreaterThanOrEqual(3);
  });
});
