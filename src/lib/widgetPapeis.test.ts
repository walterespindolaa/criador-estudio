import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { contadorDoPapel, horaCurta, montarPrestador, montarSocial, papelDaRota, rotuloDoDia } from "./widgetPapeis";
import { rotaDoAtalho, rotaSegura } from "./atalhosNativos";

describe("pedaços", () => {
  it("hora curta", () => {
    expect(horaCurta("18:00:00")).toBe("18h");
    expect(horaCurta("09:30")).toBe("9h30");
    expect(horaCurta(null)).toBeNull();
  });
  it("rótulo do dia", () => {
    expect(rotuloDoDia("2026-11-29", "2026-11-29")).toBe("Hoje");
    expect(rotuloDoDia("2026-11-30", "2026-11-29")).toBe("Amanhã");
    expect(rotuloDoDia("2026-12-02", "2026-11-29")).toBe("Qua");
    expect(rotuloDoDia("2026-12-20", "2026-11-29")).toBe("20/12");
  });
  it("papel pela tela aberta", () => {
    expect(papelDaRota("/app/criando", ["criador", "social"], false)).toBe("criador");
    expect(papelDaRota("/socialmidia/dashboard", ["criador", "social"], false)).toBe("social");
    expect(papelDaRota("/socialmidia/demandas", ["social", "prestador"], false)).toBe("prestador");
    expect(papelDaRota("/socialmidia/dashboard", ["prestador"], true)).toBe("prestador");
    expect(papelDaRota("/app", ["prestador"], true)).toBe("prestador");
  });
});

describe("social mídia", () => {
  const agora = new Date("2026-11-29T12:00:00-03:00");
  const base = {
    hoje: "2026-11-29", agora,
    clientesPortal: new Map([["e1", { nome: "Studio Bela", crm: "c1" }], ["e2", { nome: "Padaria", crm: null }]]),
    aprovacoesCria: [{ post_id: "x", client_name: "Clínica", title: "T", approval_status: "pendente", approval_updated_at: "2026-11-28T12:00:00-03:00" }],
    revisar: [{ id: "r1", title: "Capa", external_client_id: "e2", user_id: "a" }],
    hojeCria: [{ id: "h1", user_id: "dono", title: "Reels", scheduled_time: "18:00:00" }],
    donoCria: new Map([["dono", { nome: "Clínica", crm: "c3" }]]),
    captacao: { capture_date: "2026-11-30", capture_time: "09:00:00", location: "Loja", client_name: "Padaria" },
    compromissos: [{ hora: "10:00:00", cliente: "Clínica", texto: "Reunião", rota: "/socialmidia/agenda" }],
    clientes: [{ id: "c1", nome: "Studio Bela" }],
  };
  it("conta aprovações, entregas e posts de hoje de todos os clientes", () => {
    const s = montarSocial({
      ...base,
      portal: [
        { id: "p1", title: "Carrossel", external_client_id: "e1", approval_status: "pendente", approval_updated_at: "2026-11-27T12:00:00-03:00", created_at: "2026-11-20T00:00:00Z", scheduled_date: null, scheduled_time: null },
        { id: "p2", title: "Ajuste", external_client_id: "e1", approval_status: "ajuste_solicitado", approval_updated_at: null, created_at: "2026-11-28T00:00:00Z", scheduled_date: null, scheduled_time: null },
        { id: "p3", title: "Sai hoje", external_client_id: "e2", approval_status: "aprovado", approval_updated_at: null, created_at: "2026-11-20T00:00:00Z", scheduled_date: "2026-11-29", scheduled_time: "14:00:00" },
      ],
    });
    expect(s.aprovacoes).toBe(2);
    expect(s.maisAntiga).toEqual({ cliente: "Studio Bela", dias: 2 });
    expect(s.revisar).toBe(1);
    expect(s.saemHoje).toBe(2);
    expect(s.itens[0]).toMatchObject({ cliente: "Studio Bela", texto: "Aprovação parada há 2 dias", rota: "/socialmidia/clientes/c1/posts?post=p1" });
    expect(s.itens.some((i) => i.texto === "Ajuste pedido")).toBe(true);
    expect(s.itens.some((i) => i.rota === "/socialmidia/equipe/producao?post=r1")).toBe(true);
    expect(s.captacao).toEqual({ quando: "Amanhã · 9h", cliente: "Padaria", onde: "Loja", rota: "/socialmidia/agenda", dia: "2026-11-30", hora: "9h" });
    expect(s.agenda.map((a) => a.hora)).toEqual(["10h", "14h", "18h"]);
    // 29/12/2026: os minutos deixam o widget riscar o que já passou.
    expect(s.agenda.map((a) => a.min)).toEqual([600, 840, 1080]);
    expect([s.erros, s.comParceiros, s.atrasadasParceiros]).toEqual([0, 0, 0]);
    expect(contadorDoPapel("social", s, null)).toBe(3);
  });
  it("erro ao publicar vem primeiro e conta as peças na mão dos parceiros", () => {
    const s = montarSocial({
      ...base,
      portal: [
        { id: "p9", title: "Reels novo", external_client_id: "e1", approval_status: "aprovado", approval_updated_at: null, created_at: "2026-11-20T00:00:00Z", scheduled_date: "2026-11-28", scheduled_time: "10:00:00", publish_status: "erro" },
      ],
      comParceiros: [
        { producao_status: "em_producao", prazo_producao: "2026-11-27" },
        { producao_status: "aguardando", prazo_producao: "2026-12-02T18:00:00Z" },
        { producao_status: "ajuste", prazo_producao: null },
        { producao_status: "entregue", prazo_producao: "2026-11-20" },
      ],
    });
    expect(s.erros).toBe(1);
    expect(s.itens[0]).toMatchObject({ cliente: "Studio Bela", texto: "Erro ao publicar: Reels novo" });
    expect(s.saemHoje).toBe(1); // o de ontem com erro não entra no "saem hoje"
    expect([s.comParceiros, s.atrasadasParceiros]).toEqual([3, 1]);
  });
});

describe("prestador", () => {
  it("próxima entrega, semana, cachê e contadores", () => {
    const p = montarPrestador({
      hoje: "2026-11-27",
      fila: [
        { post_id: "a", titulo: "Carrossel", producao_status: "em_producao", prazo_producao: "2026-11-27", cliente_nome: "Padaria", agencia_nome: "Ag", urgente: false },
        { post_id: "b", titulo: "Capa", producao_status: "ajuste", prazo_producao: "2026-11-28", cliente_nome: null, agencia_nome: "Ag", urgente: false },
        { post_id: "c", titulo: "Vlog", producao_status: "aguardando", prazo_producao: "2026-12-10", cliente_nome: "Studio", agencia_nome: "Ag", urgente: false },
        { post_id: "d", titulo: "Sem prazo", producao_status: "aguardando", prazo_producao: null, cliente_nome: "Studio", agencia_nome: "Ag", urgente: false },
      ],
      caches: [{ pendente: "800", pendente_qtd: 2 }, { pendente: 440, pendente_qtd: 1 }],
    });
    expect(p.proxima).toEqual({ quando: "Hoje", titulo: "Carrossel", cliente: "Padaria", rota: "/socialmidia/demandas?post=a", dia: "2026-11-27", hora: null });
    expect(p.semana.map((d) => d.diaIso)).toEqual(["2026-11-27", "2026-11-28"]);
    expect(p.atrasadas).toBe(0);
    expect(p.semana.map((d) => [d.dia, d.status, d.cliente])).toEqual([["Hoje", "fazendo", "Padaria"], ["Amanhã", "ajuste", "Ag"]]);
    expect(p.receber?.pecas).toBe(3);
    expect(p.receber?.valor.replace(/\s/g, " ")).toBe("R$ 1.240");
    expect([p.hoje, p.ajustes, p.novas]).toEqual([1, 1, 2]);
    expect(contadorDoPapel("prestador", null, p)).toBe(3);
  });
});

describe("atalhos por papel", () => {
  it("abre só telas do Cria", () => {
    expect(rotaSegura("/socialmidia/demandas?post=1")).toBe("/socialmidia/demandas?post=1");
    expect(rotaSegura("//evil.com")).toBeNull();
    expect(rotaSegura("https://evil.com")).toBeNull();
    expect(rotaSegura("/admin")).toBeNull();
  });
  it("traduz os atalhos", async () => {
    expect(await rotaDoAtalho("br.com.criasocialclub.app://atalho/aprovacoes")).toBe("/socialmidia/aprovacoes");
    expect(await rotaDoAtalho("br.com.criasocialclub.app://atalho/abrir?rota=%2Fsocialmidia%2Fagenda")).toBe("/socialmidia/agenda");
    expect(await rotaDoAtalho("br.com.criasocialclub.app://atalho/novo-post?cliente=1b2c3d4e-0000-4000-8000-000000000000")).toBe("/socialmidia/clientes/1b2c3d4e-0000-4000-8000-000000000000/posts");
    expect(await rotaDoAtalho("br.com.criasocialclub.app://atalho/cliente?id=../x")).toBe("/socialmidia/clientes");
  });
});
