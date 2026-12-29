import { describe, expect, it } from "vitest";
import {
  MAX_SEGUNDOS_FALA, MIN_MS_FALA, acabando, chegouNoLimite, curtaDemais, escolherTipoDeAudio, extensaoDoAudio,
  falhaDaTranscricao, mensagemErroMicrofone, ondeRoda, proximaFase, relogio, tipoParaEnvio,
  type EventoFala, type FaseFala,
} from "./falaLogica";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

describe("formato do áudio por aparelho", () => {
  it("Android (Chrome e WebView) grava webm com opus", () => {
    const tipo = escolherTipoDeAudio((t) => t.startsWith("audio/webm"));
    expect(tipo).toBe("audio/webm;codecs=opus");
    expect(tipoParaEnvio(tipo, ANDROID)).toBe("audio/webm");
    expect(extensaoDoAudio(tipo)).toBe("webm");
  });
  it("iPhone (Safari e WebView do app) grava mp4, e vai como mp4", () => {
    const tipo = escolherTipoDeAudio((t) => t === "audio/mp4");
    expect(tipo).toBe("audio/mp4");
    expect(tipoParaEnvio("audio/mp4;codecs=mp4a.40.2", IPHONE)).toBe("audio/mp4");
    expect(extensaoDoAudio("audio/mp4;codecs=mp4a.40.2")).toBe("m4a");
  });
  it("gravador que não diz o tipo: mp4 na Apple, webm no resto (nunca mp4 rotulado de webm)", () => {
    expect(tipoParaEnvio("", IPHONE)).toBe("audio/mp4");
    expect(tipoParaEnvio(undefined, MAC, 5)).toBe("audio/mp4"); // iPad se passando por Mac
    expect(tipoParaEnvio("", ANDROID)).toBe("audio/webm");
    expect(tipoParaEnvio(null, MAC, 0)).toBe("audio/webm");
  });
  it("nenhum tipo suportado ou navegador que joga erro: devolve vazio", () => {
    expect(escolherTipoDeAudio(() => false)).toBe("");
    expect(escolherTipoDeAudio(() => { throw new Error("x"); })).toBe("");
  });
  it("extensões", () => {
    expect(extensaoDoAudio("audio/ogg;codecs=opus")).toBe("ogg");
    expect(extensaoDoAudio("audio/wav")).toBe("wav");
    expect(extensaoDoAudio("audio/mpeg")).toBe("mp3");
  });
});

describe("tempo", () => {
  it("toque sem querer é descartado", () => {
    expect(curtaDemais(MIN_MS_FALA - 1)).toBe(true);
    expect(curtaDemais(MIN_MS_FALA)).toBe(false);
  });
  it("para sozinho no limite e avisa nos últimos 15 s", () => {
    expect(chegouNoLimite(MAX_SEGUNDOS_FALA - 1)).toBe(false);
    expect(chegouNoLimite(MAX_SEGUNDOS_FALA)).toBe(true);
    expect(chegouNoLimite(10, 10)).toBe(true);
    expect(acabando(164)).toBe(false);
    expect(acabando(165)).toBe(true);
    expect(acabando(180)).toBe(false);
  });
  it("relógio", () => {
    expect(relogio(0)).toBe("0:00");
    expect(relogio(65)).toBe("1:05");
    expect(relogio(180)).toBe("3:00");
  });
});

describe("fases da gravação", () => {
  const anda = (ini: FaseFala, ...evs: EventoFala[]) => evs.reduce(proximaFase, ini);
  it("caminho feliz", () => {
    expect(anda("parado", "pedir", "abriu", "parar", "pronto")).toBe("parado");
  });
  it("toque duplo não abre segunda gravação", () => {
    expect(anda("parado", "pedir", "pedir")).toBe("pedindo");
    expect(anda("parado", "pedir", "abriu", "pedir")).toBe("gravando");
  });
  it("não começa outra enquanto a primeira ainda envia", () => {
    expect(anda("parado", "pedir", "abriu", "parar", "pedir")).toBe("enviando");
    expect(anda("parado", "pedir", "abriu", "parar", "cancelar")).toBe("enviando");
  });
  it("permissão negada cai em erro e dá pra tentar gravar de novo", () => {
    expect(anda("parado", "pedir", "falhou")).toBe("erro");
    expect(anda("parado", "pedir", "falhou", "pedir")).toBe("pedindo");
  });
  it("cancelar e toque curto voltam pro começo", () => {
    expect(anda("parado", "pedir", "cancelar")).toBe("parado");
    expect(anda("parado", "pedir", "abriu", "cancelar")).toBe("parado");
    expect(anda("parado", "pedir", "abriu", "curto")).toBe("parado");
  });
  it("envio que falha guarda o áudio: tentar de novo reenvia, descartar zera", () => {
    expect(anda("parado", "pedir", "abriu", "parar", "falhou")).toBe("erro");
    expect(anda("erro", "tentar")).toBe("enviando");
    expect(anda("erro", "tentar", "pronto")).toBe("parado");
    expect(anda("erro", "tentar", "falhou")).toBe("erro");
    expect(anda("erro", "cancelar")).toBe("parado");
  });
  it("evento fora de hora é ignorado", () => {
    expect(proximaFase("parado", "pronto")).toBe("parado");
    expect(proximaFase("parado", "tentar")).toBe("parado");
    expect(proximaFase("gravando", "abriu")).toBe("gravando");
  });
});

describe("texto dos erros", () => {
  it("sabe onde está rodando", () => {
    expect(ondeRoda(IPHONE, true)).toBe("iphone-app");
    expect(ondeRoda(IPHONE, false)).toBe("iphone");
    expect(ondeRoda(ANDROID, true)).toBe("android-app");
    expect(ondeRoda(ANDROID, false)).toBe("android");
    expect(ondeRoda(MAC, false)).toBe("computador");
    expect(ondeRoda(MAC, false, 5)).toBe("iphone");
  });
  it("permissão bloqueada explica o caminho de cada aparelho", () => {
    expect(mensagemErroMicrofone("NotAllowedError", "iphone-app")).toMatch(/Ajustes do iPhone/);
    expect(mensagemErroMicrofone("NotAllowedError", "android-app")).toMatch(/Configurações do celular/);
    expect(mensagemErroMicrofone("NotAllowedError", "iphone")).toMatch(/Ajustes do Site/);
    expect(mensagemErroMicrofone("NotAllowedError", "android")).toMatch(/cadeado/);
    expect(mensagemErroMicrofone("SecurityError", "computador")).toMatch(/cadeado/);
  });
  it("sem microfone, microfone ocupado e erro desconhecido", () => {
    expect(mensagemErroMicrofone("NotFoundError", "android")).toMatch(/Não achei microfone/);
    expect(mensagemErroMicrofone("NotReadableError", "iphone-app")).toMatch(/ocupado/);
    expect(mensagemErroMicrofone(undefined, "computador")).toMatch(/Não consegui abrir/);
  });
  it("nenhuma mensagem tem travessão nem código cru", () => {
    const nomes = ["NotAllowedError", "NotFoundError", "NotReadableError", "TypeError", undefined];
    const ondes = ["iphone-app", "android-app", "iphone", "android", "computador"] as const;
    for (const n of nomes) for (const o of ondes) {
      const m = mensagemErroMicrofone(n, o);
      expect(m).not.toMatch(/\u2014|Error|undefined/);
    }
  });
  it("falha da transcrição: o que guarda o áudio e o que não", () => {
    expect(falhaDaTranscricao(0, null, false)).toMatchObject({ podeTentar: true });
    expect(falhaDaTranscricao(0, null, false).mensagem).toMatch(/Sem internet/);
    expect(falhaDaTranscricao(0, null, true).mensagem).toMatch(/conexão caiu/);
    expect(falhaDaTranscricao(429, "Muitas gravações nesta hora.", true)).toEqual({ mensagem: "Muitas gravações nesta hora.", podeTentar: true });
    expect(falhaDaTranscricao(429, null, true).mensagem).toMatch(/Muitas gravações/);
    expect(falhaDaTranscricao(413, null, true).podeTentar).toBe(false);
    expect(falhaDaTranscricao(400, "Não recebi áudio.", true).podeTentar).toBe(false);
    expect(falhaDaTranscricao(401, null, true).mensagem).toMatch(/sessão expirou/);
    expect(falhaDaTranscricao(502, null, true)).toMatchObject({ podeTentar: true });
    expect(falhaDaTranscricao(500, null, true).mensagem).not.toMatch(/500|non-2xx/);
  });
});
