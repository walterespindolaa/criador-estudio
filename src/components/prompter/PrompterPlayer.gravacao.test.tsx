import { render, fireEvent, act } from "@testing-library/react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { PrompterPlayer } from "./PrompterPlayer";
import { descartarVideoPendenteDoPrompter, videoPendenteDoPrompter } from "./videoPendente";

/* Walter, 29/12/2026 ("valide a parte do cria prompter inteiro pra nao ter
   travas e bugs"). Câmera, microfone e gravador de mentira, pra provar o que
   não dá pra ver lendo o código: dois toques não criam dois gravadores, sair
   no meio não perde o vídeo, nada fica ligado depois de sair, e fechar a tela
   de salvar não joga a tomada fora com um toque. */

type Trilha = { kind: string; readyState: string; muted: boolean; onended: unknown; stop(): void; clone(): Trilha; getSettings(): object };
let trilhas: Trilha[] = [];
let gravadores: FakeRecorder[] = [];

function trilha(kind: string): Trilha {
  const t: Trilha = {
    kind, readyState: "live", muted: false, onended: null,
    stop() { t.readyState = "ended"; },
    clone() { return trilha(kind); },
    getSettings() { return { width: 1280, height: 720, frameRate: 30 }; },
  };
  trilhas.push(t);
  return t;
}
class FakeStream {
  constructor(private ts: Trilha[] = []) {}
  getTracks() { return this.ts; }
  getVideoTracks() { return this.ts.filter((t) => t.kind === "video"); }
  getAudioTracks() { return this.ts.filter((t) => t.kind === "audio"); }
}
class FakeRecorder {
  static isTypeSupported(m: string) { return m.startsWith("video/webm"); }
  state = "inactive"; mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public stream: FakeStream, o: { mimeType?: string } = {}) { this.mimeType = o.mimeType ?? "video/webm"; gravadores.push(this); }
  start() { this.state = "recording"; }
  stop() {
    if (this.state === "inactive") throw new Error("InvalidStateError");
    this.state = "inactive";
    setTimeout(() => { this.ondataavailable?.({ data: new Blob(["video-de-teste"]) }); this.onstop?.(); }, 5);
  }
}
const espera = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
/* espera a condição em vez de um tempo fixo: com a máquina ocupada, 30 ms não
   bastavam e o teste falhava sem ter defeito nenhum */
const ate = async (cond: () => boolean, limite = 15000) => {
  const t0 = Date.now();
  while (!cond() && Date.now() - t0 < limite) await espera(25);
};

beforeEach(() => {
  trilhas = []; gravadores = [];
  descartarVideoPendenteDoPrompter();
  localStorage.clear();
  /* sem contagem, rolagem automática, sem espelho por canvas (o jsdom não desenha) */
  localStorage.setItem("cria_prompter_settings_v1", JSON.stringify({ count: 0, mode: "auto", fixMirror: false, layoutV: 2 }));
  localStorage.setItem("cria_prompter_perm_seen", "1");
  localStorage.setItem("cria_prompter_hint_v2", "1");
  vi.stubGlobal("MediaStream", FakeStream);
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async (c: { audio?: unknown; video?: unknown }) => new FakeStream([trilha(c.video ? "video" : "audio")])),
      enumerateDevices: async () => [],
      addEventListener() {}, removeEventListener() {},
    },
  });
  URL.createObjectURL = vi.fn(() => "blob:teste");
  URL.revokeObjectURL = vi.fn();
  HTMLMediaElement.prototype.play = vi.fn(async () => {});
  HTMLMediaElement.prototype.load = vi.fn();
  HTMLMediaElement.prototype.pause = vi.fn();
});
afterEach(() => { vi.unstubAllGlobals(); });

function montar() {
  const onExit = vi.fn();
  const r = render(<PrompterPlayer title="t" text={"Olá pessoal tudo bem com vocês hoje"} onExit={onExit} />);
  const todos = document.querySelectorAll(".cpr");
  const root = todos[todos.length - 1] as HTMLElement;
  const q = (s: string) => root.querySelector(s) as HTMLElement;
  return { ...r, root, q, onExit };
}
async function ligarCamera(q: (s: string) => HTMLElement, root: HTMLElement) {
  fireEvent.click(q("#shutter"));
  await ate(() => root.classList.contains("camOn"));
  expect(root.classList.contains("camOn")).toBe(true);
}

/* tempo folgado: monta o player inteiro e espera câmera e gravador de mentira */
describe("gravação do Prompter (câmera e gravador de mentira)", { timeout: 60000 }, () => {
  it("dois toques no gravar criam UM gravador; parar abre a tela de salvar", async () => {
    const { root, q, unmount } = montar();
    await ligarCamera(q, root);
    fireEvent.click(q("#shutter"));
    fireEvent.click(q("#shutter")); // segundo toque antes do microfone novo chegar
    await ate(() => gravadores[0]?.state === "recording");
    await espera();
    expect(gravadores.length).toBe(1);
    expect(gravadores[0].state).toBe("recording");
    expect(q("#shutter").classList.contains("rec")).toBe(true);

    fireEvent.click(q("#shutter")); // parar
    fireEvent.click(q("#shutter")); // toque enquanto finaliza: não começa outra
    await ate(() => q("#saveSheet").classList.contains("show"));
    await espera();
    expect(gravadores.length).toBe(1);
    expect(q("#saveSheet").classList.contains("show")).toBe(true);
    expect(q("#shutter").classList.contains("rec")).toBe(false);
    expect(q("#ssMeta").textContent).toContain("WebM");
    unmount();
  });

  it("fechar a tela de salvar sem salvar pede um segundo toque", async () => {
    const { root, q, unmount } = montar();
    await ligarCamera(q, root);
    fireEvent.click(q("#shutter")); await ate(() => gravadores[0]?.state === "recording");
    fireEvent.click(q("#shutter")); await ate(() => q("#saveSheet").classList.contains("show"));
    expect(q("#saveSheet").classList.contains("show")).toBe(true);
    fireEvent.click(q("#ssClose"));
    expect(q("#saveSheet").classList.contains("show")).toBe(true);
    expect(q("#ssClose").textContent).toContain("Descartar");
    fireEvent.click(q("#ssClose"));
    expect(q("#saveSheet").classList.contains("show")).toBe(false);
    unmount();
    expect(videoPendenteDoPrompter()).toBeNull(); // descartou de propósito: nada guardado
  });

  it("sair do player gravando guarda o vídeo e desliga câmera e microfone", async () => {
    const { root, q, unmount } = montar();
    await ligarCamera(q, root);
    fireEvent.click(q("#shutter")); await ate(() => gravadores[0]?.state === "recording");
    expect(gravadores[0].state).toBe("recording");
    unmount(); // voltar do celular no meio da tomada
    await ate(() => videoPendenteDoPrompter() !== null);
    const p = videoPendenteDoPrompter();
    expect(p).not.toBeNull();
    expect(p!.mb).toBeGreaterThan(0);
    /* nada ligado depois de sair: câmera, microfone e a cópia feita pra gravação */
    await ate(() => trilhas.every((t) => t.readyState === "ended"), 3000);
    expect(trilhas.length).toBeGreaterThanOrEqual(3);
    expect(trilhas.filter((t) => t.readyState !== "ended")).toEqual([]);

    /* abrir o player de novo mostra a tela de salvar com o vídeo guardado */
    const de_novo = montar();
    await ate(() => de_novo.q("#saveSheet").classList.contains("show"));
    expect(de_novo.q("#saveSheet").classList.contains("show")).toBe(true);
    expect(videoPendenteDoPrompter()).toBeNull();
    de_novo.unmount();
    await ate(() => videoPendenteDoPrompter() !== null);
    expect(videoPendenteDoPrompter()).not.toBeNull(); // saiu de novo sem salvar: continua guardado
  });

  it("gravador que para sozinho (erro do aparelho) devolve o botão e abre o salvar", async () => {
    const { root, q, unmount } = montar();
    await ligarCamera(q, root);
    fireEvent.click(q("#shutter")); await ate(() => gravadores[0]?.state === "recording");
    const g = gravadores[0];
    act(() => { g.onerror?.(); });
    await ate(() => q("#saveSheet").classList.contains("show"));
    expect(q("#shutter").classList.contains("rec")).toBe(false);
    expect(q("#saveSheet").classList.contains("show")).toBe(true);
    unmount();
  });

  it("sair com o aviso de permissão na tela não deixa a câmera ligada", async () => {
    let soltar: ((s: FakeStream) => void) | null = null;
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockImplementation((c: { video?: unknown }) =>
      c.video ? new Promise<FakeStream>((ok) => { soltar = ok; }) : Promise.resolve(new FakeStream([trilha("audio")])));
    const { q, unmount } = montar();
    fireEvent.click(q("#shutter"));
    await ate(() => soltar !== null); // o pedido de câmera saiu e está esperando a resposta
    unmount(); // saiu antes de responder o aviso
    await act(async () => { soltar!(new FakeStream([trilha("video")])); await new Promise((r) => setTimeout(r, 20)); });
    await ate(() => trilhas.every((t) => t.readyState === "ended"), 3000);
    expect(trilhas.filter((t) => t.readyState !== "ended")).toEqual([]);
  });

  it("roteiro vazio mostra aviso em vez de tela preta; marcação some do texto", () => {
    const vazio = render(<PrompterPlayer title="t" text={"  \n\n "} onExit={() => {}} />);
    let todos = document.querySelectorAll(".cpr");
    expect(todos[todos.length - 1].querySelector("#prompterText")!.textContent).toContain("roteiro está vazio");
    vazio.unmount();
    const r = render(<PrompterPlayer title="t" text={"- primeiro *ponto* aqui\n* segundo _item_ 🎉\n### Parte dois\nfim"} onExit={() => {}} />);
    todos = document.querySelectorAll(".cpr");
    const root = todos[todos.length - 1];
    const palavras = [...root.querySelectorAll("#prompterText .w")].map((w) => w.textContent!.trim());
    expect(palavras).toEqual(["primeiro", "ponto", "aqui", "segundo", "item", "🎉", "fim"]);
    expect(root.querySelector(".scene")!.textContent).toBe("Parte dois");
    r.unmount();
  });

  it("ajuste salvo quebrado não trava: velocidade volta pra faixa", () => {
    localStorage.setItem("cria_prompter_settings_v1", JSON.stringify({ wpm: "abc", font: 0, count: 0, mode: "auto", layoutV: 2 }));
    const { q, unmount } = montar();
    expect(q("#spVal").textContent).toBe("140");
    expect((q("#prompterText") as HTMLElement).style.fontSize).toBe("20px");
    unmount();
  });
});
