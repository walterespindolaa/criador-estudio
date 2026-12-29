import { describe, it, expect } from "vitest";
import {
  bytesEstimados, editorMudou, escolherMime, extensaoDoMime, fatias, FATIA_BYTES, fracaoNaPalavra, lerRascunho,
  limitarWpm, limparMarcacao, LIMITE_IPHONE_BYTES, mensagemErroMidia, rascunhoServe, rolagemDaAncora,
  sanearAjustes, situacaoDaGravacao, tempoMMSS, tirarMarcadorDeLista,
} from "./prompterLogica";

describe("formato do vídeo gravado", () => {
  it("iPhone (só MP4) grava MP4; Chrome antigo (só WebM) grava WebM", () => {
    expect(escolherMime((m) => m.startsWith("video/mp4"))).toBe("video/mp4;codecs=avc1.640028,mp4a.40.2");
    expect(escolherMime((m) => m === "video/mp4")).toBe("video/mp4");
    expect(escolherMime((m) => m.startsWith("video/webm"))).toBe("video/webm;codecs=vp9,opus");
    expect(escolherMime((m) => m === "video/webm")).toBe("video/webm");
  });
  it("nenhum formato conhecido, ou navegador que estoura ao perguntar: deixa o aparelho escolher", () => {
    expect(escolherMime(() => false)).toBe("");
    expect(escolherMime(() => { throw new Error("x"); })).toBe("");
  });
  it("extensão segue o formato", () => {
    expect(extensaoDoMime("video/mp4;codecs=avc1")).toBe("mp4");
    expect(extensaoDoMime("video/webm;codecs=vp9,opus")).toBe("webm");
    expect(extensaoDoMime("")).toBe("webm");
  });
});

describe("tempo e velocidade", () => {
  it("tempo em mm:ss, sem negativo nem NaN", () => {
    expect(tempoMMSS(0)).toBe("00:00");
    expect(tempoMMSS(75.9)).toBe("01:15");
    expect(tempoMMSS(3600)).toBe("60:00");
    expect(tempoMMSS(-5)).toBe("00:00");
    expect(tempoMMSS(NaN)).toBe("00:00");
  });
  it("palavras por minuto fica entre 60 e 300", () => {
    expect(limitarWpm(10)).toBe(60);
    expect(limitarWpm(999)).toBe(300);
    expect(limitarWpm("150")).toBe(150);
    expect(limitarWpm("abc")).toBe(140);
    expect(limitarWpm(undefined)).toBe(140);
  });
});

describe("ajustes salvos quebrados não travam o player", () => {
  const padrao = { font: 42, wpm: 140, readPos: 35, count: 3, line: 1.25, mirX: false, mode: "voice", camRes: "max" };
  it("número virou texto, sumiu ou saiu da faixa: volta pro padrão ou pro limite", () => {
    const s = sanearAjustes({ ...padrao, font: 0, wpm: "abc", readPos: 900, count: null, line: "1.5" } as never, padrao);
    expect(s.font).toBe(20);
    expect(s.wpm).toBe(140);
    expect(s.readPos).toBe(50);
    expect(s.count).toBe(3);
    expect(s.line).toBe(1.5);
  });
  it("liga/desliga e texto com tipo errado voltam pro padrão; o que está certo fica", () => {
    const s = sanearAjustes({ ...padrao, mirX: "sim", mode: 7, camRes: "1280x720", font: 56 } as never, padrao);
    expect(s.mirX).toBe(false);
    expect(s.mode).toBe("voice");
    expect(s.camRes).toBe("1280x720");
    expect(s.font).toBe(56);
  });
});

describe("erro de câmera e microfone em português", () => {
  it("permissão negada devolve null (abre a folha de ajuda)", () => {
    expect(mensagemErroMidia("NotAllowedError", "camera")).toBeNull();
    expect(mensagemErroMidia("SecurityError", "mic")).toBeNull();
  });
  it("cada caso tem um texto com saída, sem inglês", () => {
    expect(mensagemErroMidia("NotFoundError", "camera")).toContain("Não achei câmera");
    expect(mensagemErroMidia("NotReadableError", "camera")).toContain("ocupada");
    expect(mensagemErroMidia("NotReadableError", "mic")).toContain("ocupado");
    expect(mensagemErroMidia("OverconstrainedError", "camera")).toContain("qualidade");
    expect(mensagemErroMidia("TypeError", "camera")).toContain("navegador");
    expect(mensagemErroMidia(undefined, "camera")).toContain("Não consegui ligar a câmera");
    expect(mensagemErroMidia("QualquerCoisa", "mic")).toContain("microfone");
  });
});

describe("gravação longa no iPhone", () => {
  it("1080p a 30 quadros (7,5 Mbps) chega no limite perto de 16 minutos", () => {
    const vbr = Math.round(1920 * 1080 * 30 * 0.12);
    const porMin = bytesEstimados(vbr, 192_000, 60);
    expect(porMin / 1048576).toBeGreaterThan(50);
    expect(porMin / 1048576).toBeLessThan(60);
    expect(situacaoDaGravacao(bytesEstimados(vbr, 192_000, 5 * 60))).toBe("ok");
    expect(situacaoDaGravacao(bytesEstimados(vbr, 192_000, 14.5 * 60))).toBe("avisar");
    expect(situacaoDaGravacao(bytesEstimados(vbr, 192_000, 17 * 60))).toBe("parar");
  });
  it("limites exatos", () => {
    expect(situacaoDaGravacao(LIMITE_IPHONE_BYTES)).toBe("parar");
    expect(situacaoDaGravacao(LIMITE_IPHONE_BYTES * 0.85)).toBe("avisar");
    expect(situacaoDaGravacao(LIMITE_IPHONE_BYTES * 0.84)).toBe("ok");
    expect(bytesEstimados(1000, 0, -3)).toBe(0);
  });
});

describe("âncora da leitura (não perder o lugar ao girar ou mudar a letra)", () => {
  it("layout igual devolve a mesma rolagem (resize à toa não mexe no texto)", () => {
    // tela de 800, leitura em 35%, palavra com topo 1000 e altura 50, rolagem 740
    const linha = 740 + 800 * 0.35; // 1020
    const f = fracaoNaPalavra(linha, 1000, 50);
    expect(f).toBeCloseTo(0.4);
    expect(rolagemDaAncora(1000, 50, f, 800, 35)).toBe(740);
  });
  it("letra maior ou tela deitada: a mesma palavra volta pra linha de leitura", () => {
    const f = fracaoNaPalavra(1020, 1000, 50);
    // depois do giro: tela de 390, palavra foi pra 2400 com altura 60
    const y = rolagemDaAncora(2400, 60, f, 390, 35);
    expect(Math.abs(y + 390 * 0.35 - (2400 + 60 * 0.4))).toBeLessThanOrEqual(1); // arredonda pro pixel
  });
  it("nunca rola pra antes do começo e aguenta palavra sem altura", () => {
    expect(rolagemDaAncora(10, 40, 0, 800, 35)).toBe(0);
    expect(fracaoNaPalavra(100, 90, 0)).toBe(0);
    expect(fracaoNaPalavra(500, 90, 20)).toBe(1);
  });
});

describe("marcação que não se lê", () => {
  it("asterisco, sublinhado e crase na ponta da palavra somem", () => {
    expect(limparMarcacao("*assim*")).toBe("assim");
    expect(limparMarcacao("_assim_")).toBe("assim");
    expect(limparMarcacao("`código`")).toBe("código");
    expect(limparMarcacao("*")).toBe("");
    expect(limparMarcacao("3*4")).toBe("3*4");
    expect(limparMarcacao("você 🎉".split(" ")[1])).toBe("🎉");
  });
  it("marcador de lista some, negrito no começo fica", () => {
    expect(tirarMarcadorDeLista("- primeiro ponto")).toBe("primeiro ponto");
    expect(tirarMarcadorDeLista("  * segundo")).toBe("segundo");
    expect(tirarMarcadorDeLista("• terceiro")).toBe("terceiro");
    expect(tirarMarcadorDeLista("> citação")).toBe("citação");
    expect(tirarMarcadorDeLista("**gancho** forte")).toBe("**gancho** forte");
    expect(tirarMarcadorDeLista("-colado")).toBe("-colado");
  });
});

describe("fatias pra gravar o vídeo no aparelho", () => {
  it("cobrem o arquivo inteiro, sem buraco, e a fatia é múltipla de 3 bytes", () => {
    expect(FATIA_BYTES % 3).toBe(0);
    const total = FATIA_BYTES * 2 + 1234;
    const f = fatias(total);
    expect(f.length).toBe(3);
    expect(f[0]).toEqual([0, FATIA_BYTES]);
    expect(f[2]).toEqual([FATIA_BYTES * 2, total]);
    expect(fatias(0)).toEqual([]);
    expect(fatias(10)).toEqual([[0, 10]]);
  });
});

describe("rascunho do roteiro", () => {
  const agora = 1_800_000_000_000;
  const bruto = (r: object) => JSON.stringify(r);
  it("lê o rascunho válido e recusa lixo, vazio e velho demais", () => {
    expect(lerRascunho(bruto({ id: null, title: "t", script: "texto", folder: "", em: agora - 1000 }), agora))
      .toEqual({ id: null, title: "t", script: "texto", folder: "", em: agora - 1000 });
    expect(lerRascunho(null, agora)).toBeNull();
    expect(lerRascunho("{quebrado", agora)).toBeNull();
    expect(lerRascunho(bruto({ title: "t", script: 3, em: agora }), agora)).toBeNull();
    expect(lerRascunho(bruto({ id: null, title: " ", script: "  ", folder: "", em: agora }), agora)).toBeNull();
    expect(lerRascunho(bruto({ id: null, title: "t", script: "x", folder: "", em: agora - 15 * 86400000 }), agora)).toBeNull();
  });
  it("rascunho de roteiro novo só serve pra roteiro novo; de edição, pro mesmo roteiro", () => {
    const novo = { id: null, title: "", script: "x", folder: "", em: 1 };
    const edicao = { id: "abc", title: "", script: "x", folder: "", em: 1 };
    expect(rascunhoServe(novo, undefined)).toBe(true);
    expect(rascunhoServe(novo, "abc")).toBe(false);
    expect(rascunhoServe(edicao, "abc")).toBe(true);
    expect(rascunhoServe(edicao, "outro")).toBe(false);
    expect(rascunhoServe(null, undefined)).toBe(false);
  });
  it("sabe quando o editor tem texto não salvo", () => {
    const o = { title: "a", script: "b", folder: "" };
    expect(editorMudou({ ...o }, o)).toBe(false);
    expect(editorMudou({ ...o, script: "b " }, o)).toBe(true);
    expect(editorMudou({ ...o, folder: "x" }, o)).toBe(true);
  });
});
