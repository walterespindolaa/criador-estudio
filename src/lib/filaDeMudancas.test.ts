import { describe, it, expect, vi, beforeEach } from "vitest";

const servidor: Record<string, string> = {};
const gravados: Array<{ id: string; v: Record<string, unknown> }> = [];

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: async (nome: string, args: Record<string, unknown>) => { gravados.push({ id: `rpc:${nome}:${args._post_id}`, v: args }); return { error: null }; },
    auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } } }) },
    from: () => ({
      select: () => ({ eq: (_k: string, id: string) => ({ maybeSingle: async () => ({ data: servidor[id] ? { updated_at: servidor[id] } : null, error: null }) }) }),
      update: (v: Record<string, unknown>) => ({ eq: async (_k: string, id: string) => { gravados.push({ id, v }); return { error: null }; } }),
    }),
  },
}));

import { gravarOuGuardar, guardarMudanca, mudancasNaFila, subirFila } from "./filaDeMudancas";

const base = (min: number) => new Date(Date.UTC(2026, 10, 29, 12, min)).toISOString();

describe("fila de mudanças sem internet", () => {
  beforeEach(() => {
    localStorage.clear();
    gravados.length = 0;
    for (const k of Object.keys(servidor)) delete servidor[k];
    vi.useFakeTimers();
  });

  it("junta duas edições da mesma linha numa só", () => {
    vi.setSystemTime(new Date(base(1)));
    guardarMudanca({ tabela: "posts", linha: "p1", patch: { title: "a" }, base: base(0), rotulo: "o post", usuario: "u1" });
    guardarMudanca({ tabela: "posts", linha: "p1", patch: { status: "pronto" }, base: base(1), rotulo: "o post", usuario: "u1" });
    expect(mudancasNaFila("u1")).toBe(1);
  });

  it("sobe quando ninguém mexeu, e vale a mais recente no conflito", async () => {
    vi.setSystemTime(new Date(base(10)));
    servidor.semConflito = base(0);
    servidor.outroAntes = base(5);   // outro aparelho mexeu antes da minha edição (10)
    servidor.outroDepois = base(20); // outro aparelho mexeu depois
    for (const linha of ["semConflito", "outroAntes", "outroDepois"]) {
      guardarMudanca({ tabela: "tasks", linha, patch: { title: linha }, base: base(0), rotulo: linha, usuario: "u1" });
    }
    vi.useRealTimers();
    const r = await subirFila("u1");
    expect(r.subiram).toBe(2);
    expect(r.substituiuOutro).toEqual(["outroAntes"]);
    expect(r.ficouOutro).toEqual(["outroDepois"]);
    expect(gravados.map((g) => g.id).sort()).toEqual(["outroAntes", "semConflito"]);
    expect(mudancasNaFila("u1")).toBe(0);
  });

  it("marcar entrega sem internet sobe pela função do banco", async () => {
    vi.setSystemTime(new Date(base(10)));
    servidor.p9 = base(0);
    guardarMudanca({ tabela: "posts", linha: "p9", patch: {}, rpc: { nome: "parceiro_marcar", args: { _post_id: "p9", _status: "entregue" } }, base: base(0), rotulo: "a peça", usuario: "u1" });
    vi.useRealTimers();
    const r = await subirFila("u1");
    expect(r.subiram).toBe(1);
    expect(gravados.map((g) => g.id)).toEqual(["rpc:parceiro_marcar:p9"]);
  });

  /* Walter, 02/01/2027: o Chrome do Mac dizia "sem rede" com internet e o post
     novo ia calado pra fila, que nunca subia. */
  it("grava direto mesmo com o aparelho dizendo que está sem rede", async () => {
    const espiao = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    let chamou = 0;
    const gravou = await gravarOuGuardar({ tabela: "posts", linha: "p9", patch: { title: "a" }, base: null, rotulo: "o post" }, async () => { chamou++; });
    expect(gravou).toBe(true);
    expect(chamou).toBe(1);
    expect(mudancasNaFila("u1")).toBe(0);
    espiao.mockRestore();
  });

  it("guarda só quando o envio falha por rede, e sobe mesmo com o aparelho dizendo sem rede", async () => {
    const gravou = await gravarOuGuardar({ tabela: "posts", linha: "p9", patch: { title: "a" }, base: null, rotulo: "o post" }, async () => { throw new Error("Failed to fetch"); });
    expect(gravou).toBe(false);
    expect(mudancasNaFila("u1")).toBe(1);
    servidor.p9 = base(0);
    const espiao = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const r = await subirFila("u1");
    espiao.mockRestore();
    expect(r.subiram).toBe(1);
    expect(mudancasNaFila("u1")).toBe(0);
  });
});
