import { describe, expect, it } from "vitest";
import { botaoNoCartao, colunasPorQuantidade, corDoTopo, descricaoDaPagina, telefoneLegivel } from "./bioPublico";
import { MODELOS } from "./bioTemplates";
import { BLOCOS, BLOCOS_SITE, faltaNoBloco, linkSeguro } from "./bioBlocks";

describe("cor do topo do Clássico", () => {
  it("fundo escuro sem cartão ganha letra clara (era cinza escuro fixo)", () => {
    expect(corDoTopo({ bgType: "color", bgColor: "#0F0F17" })).toBe("#FFFFFF");
  });
  it("fundo claro fica com letra escura", () => {
    expect(corDoTopo({ bgType: "color", bgColor: "#FFF7ED" })).toBe("#1A1626");
  });
  it("cartão manda no fundo, e a cor escolhida manda em tudo", () => {
    expect(corDoTopo({ bgType: "color", bgColor: "#FFFFFF", columnColor: "#123524" })).toBe("#FFFFFF");
    expect(corDoTopo({ bgType: "color", bgColor: "#000000", headerColor: "#FFCF03" })).toBe("#FFCF03");
  });
  it("degradê mede a média das cores; sem cor legível cai no escuro", () => {
    expect(corDoTopo({ bgType: "gradient", bgGradient: "linear-gradient(135deg, #9333ea 0%, #db2777 100%)" })).toBe("#FFFFFF");
    expect(corDoTopo({ bgType: "gradient", bgGradient: "nada" })).toBe("#1A2420");
  });
});

describe("descrição da página", () => {
  it("usa o primeiro candidato com texto, numa linha, até 160", () => {
    expect(descricaoDaPagina([null, "  Pão de\nverdade  ", "outro"], [])).toBe("Pão de verdade");
    expect(descricaoDaPagina(["a".repeat(300)], [])).toHaveLength(160);
  });
  it("no Site cai na frase da capa", () => {
    expect(descricaoDaPagina(["", null], [
      { kind: "contato", data: {} },
      { kind: "capa", data: { frase: "Consultoria de processos" } },
    ])).toBe("Consultoria de processos");
    expect(descricaoDaPagina([], [{ kind: "apresentacao", data: { profissao: "Nutrição esportiva" } }])).toBe("Nutrição esportiva");
    expect(descricaoDaPagina([], [])).toBe("");
  });
});

describe("telefone do rodapé", () => {
  it("escreve com DDD e traço", () => {
    expect(telefoneLegivel("47999990000")).toBe("(47) 99999-0000");
    expect(telefoneLegivel("4733440000")).toBe("(47) 3344-0000");
    expect(telefoneLegivel("+55 47 99999-0000")).toBe("(47) 99999-0000");
  });
  it("o que não é telefone brasileiro sai como veio", () => {
    expect(telefoneLegivel("0800 123")).toBe("0800 123");
    expect(telefoneLegivel("")).toBe("");
  });
});

describe("botão dentro do cartão", () => {
  it("botão da cor do cartão inverte; com contraste fica como é", () => {
    expect(botaoNoCartao("#FFFFFF", "#1A1030", "#FFFFFF")).toEqual({ backgroundColor: "#1A1030", color: "#FFFFFF" });
    expect(botaoNoCartao("#C2410C", "#FFFFFF", "#FFFFFF")).toEqual({ backgroundColor: "#C2410C", color: "#FFFFFF" });
    expect(botaoNoCartao("#FFFFFF", "#111111", "#1F1C19")).toEqual({ backgroundColor: "#FFFFFF", color: "#111111" });
    expect(botaoNoCartao("var(--x)", "#111111")).toEqual({ backgroundColor: "var(--x)", color: "#111111" });
  });
});

describe("grade conforme a quantidade", () => {
  it("um, dois e muitos", () => {
    expect(colunasPorQuantidade(1)).not.toContain("grid-cols");
    expect(colunasPorQuantidade(2)).toContain("cq-sm:grid-cols-2");
    expect(colunasPorQuantidade(5)).toContain("cq-lg:grid-cols-3");
  });
});

/* Os modelos são o primeiro contato da pessoa com o link na bio. Modelo com
   tipo de bloco que não existe, ou de outro estilo, aplica e some. */
describe("modelos prontos", () => {
  const tipos = new Map([...BLOCOS, ...BLOCOS_SITE].map((b) => [b.tipo, b]));
  const hex = /^#[0-9a-fA-F]{6}$/;
  // Contraste WCAG entre duas cores.
  const lum = (h: string) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contraste = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };

  it("ids únicos", () => {
    expect(new Set(MODELOS.map((m) => m.id)).size).toBe(MODELOS.length);
  });
  it.each(MODELOS.map((m) => [m.id, m] as const))("%s: blocos existem e são do estilo do modelo", (_id, m) => {
    expect(m.blocos.length).toBeGreaterThan(2);
    for (const b of m.blocos) {
      const meta = tipos.get(b.kind);
      expect(meta, `tipo ${b.kind}`).toBeTruthy();
      if (m.estilo === "classico") expect(meta!.estilos ?? [], `${b.kind} no clássico`).not.toContain("site");
    }
  });
  it.each(MODELOS.map((m) => [m.id, m] as const))("%s: botão e cartão passam no contraste AA", (_id, m) => {
    const a = m.aparencia;
    for (const c of [a.bgColor, a.buttonColor, a.buttonTextColor, a.cardColor, a.cardTextColor]) expect(c).toMatch(hex);
    expect(contraste(a.buttonColor, a.buttonTextColor), "texto do botão").toBeGreaterThanOrEqual(4.5);
    expect(contraste(a.cardColor, a.cardTextColor), "texto do cartão").toBeGreaterThanOrEqual(4.5);
  });
  it.each(MODELOS.filter((m) => m.estilo === "classico").map((m) => [m.id, m] as const))(
    "%s: a prévia do Clássico mostra todos os blocos preenchidos e com link seguro", (_id, m) => {
      m.blocos.forEach((b, i) => {
        const d = { ...b.data, ...(m.previa?.blocos?.[i] ?? {}) };
        if (b.kind === "captura" || b.kind === "parceria" || b.kind === "titulo") return;
        expect(faltaNoBloco({ kind: b.kind, data: d }), `${b.kind} #${i}`).toBeNull();
        if (b.kind === "link") expect(linkSeguro(d.url)).toMatch(/^https:\/\//);
      });
    });
});
