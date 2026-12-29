import { describe, expect, it, vi } from "vitest";

// O cliente do Supabase não entra no teste: a chamada é conferida por um dublê.
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({}), rpc: () => ({}) } }));

import { agendarEmLote } from "./usePublicacaoAgenda";

// Walter, 29/12/2026: "Agendar todos" nunca publica na hora e nunca pula a
// regra do banco. Aqui não sai nada de verdade: só confere o que seria chamado.
describe("agendarEmLote", () => {
  it("chama a RPC da conferência uma vez por post, no horário do post e sem motivo", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const r = await agendarEmLote(["a", "b", "a"], rpc);
    expect(rpc.mock.calls).toEqual([
      ["ig_conferir_publicacao", { _post_id: "a", _motivo: null, _agora: false }],
      ["ig_conferir_publicacao", { _post_id: "b", _motivo: null, _agora: false }],
    ]);
    expect(r).toEqual([{ id: "a", ok: true, erro: null }, { id: "b", ok: true, erro: null }]);
  });

  it("um post recusado pelo banco não derruba os outros e leva o motivo", async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: null, error: { message: "Este post já foi (ou está sendo) publicado." } })
      .mockRejectedValueOnce(new Error("Failed to fetch"))
      .mockResolvedValueOnce({ data: null, error: null });
    const r = await agendarEmLote(["a", "b", "c"], rpc);
    expect(r).toEqual([
      { id: "a", ok: false, erro: "Este post já foi (ou está sendo) publicado." },
      { id: "b", ok: false, erro: "Failed to fetch" },
      { id: "c", ok: true, erro: null },
    ]);
  });
});
