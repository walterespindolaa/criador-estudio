import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useAuth } from "@/contexts/AuthContext";
import { origemPublica } from "@/lib/nativo";

/* ═══════════════════════════════════════════════════════════════════════════
   AGENDA DE CAPTAÇÃO (Gabriela e Walter, 19/10/2026; mockup aprovado)

   A social mídia libera horários, cada cliente tem um link próprio
   (/agendar/:token) e pede um horário. Tabelas: captacao_slots,
   captacao_pedidos, captacao_links, captacao_agenda_config. O cliente nunca
   lê tabela: só as RPCs agenda_publica e pedir_horario.
   ═══════════════════════════════════════════════════════════════════════════ */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbFrom = (t: string) => (supabase as any).from(t);
type AnyRpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

export type PedidoDoSlot = {
  id: string; crm_client_id: string; ideias: string | null; recado: string | null;
  status: "pendente" | "confirmado" | "recusado"; created_at: string; capture_id: string | null;
};
export type SlotCaptacao = {
  id: string; manager_id: string; dia: string; hora: string; duracao: number; local: string | null;
  para_todos: boolean; clientes: string[]; status: "livre" | "pedido" | "confirmado"; criado_por: string | null;
  /** Pedidos do horário (o calendário mostra QUEM marcou). */
  pedidos?: PedidoDoSlot[];
};

/** O pedido que ocupa o horário agora (esperando ou confirmado). */
export function pedidoAtivo(s: SlotCaptacao): PedidoDoSlot | null {
  return (s.pedidos ?? []).find((p) => p.status === "pendente" || p.status === "confirmado") ?? null;
}
export type PedidoCaptacao = {
  id: string; slot_id: string; crm_client_id: string; ideias: string | null; recado: string | null;
  status: "pendente" | "confirmado" | "recusado"; capture_id: string | null; created_at: string; decidido_em: string | null;
  slot: { dia: string; hora: string; duracao: number; local: string | null } | null;
};
export type DiaSemanaPadrao = { dow: number; horas: string[] };
export type OpcoesMsg = { ideias: boolean; roteiros: boolean; checklist: boolean; link_roteiros: boolean; assinatura: boolean };
export const OPCOES_PADRAO: OpcoesMsg = { ideias: true, roteiros: true, checklist: true, link_roteiros: false, assinatura: true };
export const CHECKLIST_PADRAO = ["Ambiente arrumado e iluminado", "Uniforme da equipe", "Produto que vai aparecer separado"];
export type ConfigAgenda = {
  semana: DiaSemanaPadrao[]; duracao: number; local: string | null; modelo_msg: string | null;
  msg_opcoes: Partial<OpcoesMsg>; checklist: string[];
};

export const MODELO_PADRAO = `Captação confirmada
{data}, às {hora} ({duracao})
Local: {local}
Ideias do cliente: {ideias}
Qualquer mudança, avisa aqui.`;

const WD_LONGO = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "Quarta, 04 de novembro" */
export function dataPorExtenso(dia: string): string {
  const [y, m, d] = dia.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${WD_LONGO[dt.getDay()]}, ${String(d).padStart(2, "0")} de ${MESES_LONGOS[m - 1]}`;
}

export function horaCurta(h: string): string {
  return h.endsWith(":00") ? `${h.slice(0, 2)}h` : h.slice(0, 5).replace(":", "h");
}

/** "14h às 16h" (início + duração). */
export function faixaDeHorario(hora: string, duracao: number): string {
  const [h, m] = hora.split(":").map(Number);
  const fimMin = h * 60 + (m || 0) + Math.round(duracao * 60);
  const fh = Math.floor(fimMin / 60) % 24, fm = fimMin % 60;
  const fim = `${String(fh).padStart(2, "0")}:${String(fm).padStart(2, "0")}`;
  return `${horaCurta(hora)} às ${horaCurta(fim)}`;
}

/** Quebra as ideias do cliente em itens curtos (linha, ponto e vírgula ou vírgula). */
export function itensDasIdeias(ideias: string | null | undefined): string[] {
  const t = (ideias ?? "").trim();
  if (!t) return [];
  const partes = t.split(/\n|;|,(?!\d)/).map((x) => x.replace(/^[\s\-·*]+/, "").trim()).filter(Boolean);
  return partes.map((x) => x.charAt(0).toUpperCase() + x.slice(1).replace(/\.$/, ""));
}

/** Mensagem pro grupo (Walter, 19/10/2026: "achei muito simples"). Parte vazia some. */
export function montarMensagemGrupo(v: {
  cliente: string; dia: string; hora: string; duracao: number; local?: string | null; ideias?: string | null;
  roteiros?: string[]; linkRoteiros?: string | null; checklist?: string[]; opcoes?: Partial<OpcoesMsg>; assinatura?: string | null;
}): string {
  const o = { ...OPCOES_PADRAO, ...(v.opcoes ?? {}) };
  const blocos: string[][] = [];
  blocos.push(["Captação confirmada", v.cliente ? `${v.cliente}, tá marcado!` : "Tá marcado!"]);
  const quando = [dataPorExtenso(v.dia), faixaDeHorario(v.hora, v.duracao)];
  if ((v.local ?? "").trim()) quando.push(`Local: ${(v.local ?? "").trim()}`);
  blocos.push(quando);
  const gravar = [
    ...(o.ideias ? itensDasIdeias(v.ideias) : []),
    ...(o.roteiros ? (v.roteiros ?? []).map((r) => r.trim()).filter(Boolean) : []),
  ].filter((x, i, a) => a.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i);
  if (gravar.length) blocos.push(["O que vamos gravar", ...gravar.map((x) => `· ${x}`)]);
  if (o.link_roteiros && v.linkRoteiros) blocos.push([`Roteiros: ${v.linkRoteiros}`]);
  const check = (v.checklist ?? []).map((x) => x.trim()).filter(Boolean);
  if (o.checklist && check.length) blocos.push(["Pra deixar pronto", ...check.map((x) => `· ${x}`)]);
  const fim = ["Qualquer mudança, avisa aqui no grupo."];
  if (o.assinatura && (v.assinatura ?? "").trim()) fim.push((v.assinatura ?? "").trim());
  blocos.push(fim);
  return blocos.map((b) => b.join("\n")).join("\n\n");
}

export function dataLonga(dia: string): string {
  const [y, m, d] = dia.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${WD_LONGO[dt.getDay()]}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

/** Monta a mensagem do grupo a partir do modelo. Linha com campo vazio some. */
export function montarMensagem(modelo: string, v: { cliente: string; dia: string; hora: string; duracao: number; local?: string | null; ideias?: string | null }): string {
  const mapa: Record<string, string> = {
    cliente: v.cliente, data: dataLonga(v.dia), hora: v.hora.replace(":00", "h").replace(":", "h"),
    duracao: `${v.duracao}h`, local: (v.local ?? "").trim(), ideias: (v.ideias ?? "").trim(),
  };
  return modelo.split("\n")
    // Linha com local ou ideias vazio some, em vez de sair "Local: ".
    .filter((linha) => !(/\{local\}/.test(linha) && !mapa.local) && !(/\{ideias\}/.test(linha) && !mapa.ideias))
    .map((linha) => linha.replace(/\{(\w+)\}/g, (_, k: string) => mapa[k] ?? `{${k}}`))
    .join("\n").trim();
}

export function linkDoAgendamento(token: string) {
  return `${origemPublica()}/agendar/${token}`;
}

function intervaloDoMes(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const fim = new Date(y, m, 0).getDate();
  return { de: `${ym}-01`, ate: `${ym}-${String(fim).padStart(2, "0")}` };
}

export function useAgendaConta() {
  const { agencyOwnerId } = useActiveAccount();
  return agencyOwnerId ?? null;
}

export function useSlotsDoMes(ym: string) {
  const mgr = useAgendaConta();
  return useQuery<SlotCaptacao[]>({
    queryKey: ["captacao-slots", mgr, ym],
    enabled: !!mgr,
    // O calendário também: o horário que o cliente pegou vira "pedido esperando você".
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { de, ate } = intervaloDoMes(ym);
      const { data, error } = await sbFrom("captacao_slots")
        .select("*, pedidos:captacao_pedidos(id, crm_client_id, ideias, recado, status, created_at, capture_id)")
        .eq("manager_id", mgr).gte("dia", de).lte("dia", ate).order("dia").order("hora");
      if (error) throw error;
      return (data ?? []) as SlotCaptacao[];
    },
  });
}

export function useConfigAgenda() {
  const mgr = useAgendaConta();
  const qc = useQueryClient();
  const q = useQuery<ConfigAgenda>({
    queryKey: ["captacao-config", mgr],
    enabled: !!mgr,
    queryFn: async () => {
      /* Walter, 29/12/2026: a falha de leitura era engolida e a tela recebia o
         padrão vazio como se fosse a configuração de verdade. Agora o erro sobe. */
      const { data, error } = await sbFrom("captacao_agenda_config").select("semana, duracao, local, modelo_msg, msg_opcoes, checklist").eq("manager_id", mgr).maybeSingle();
      if (error) throw error;
      const c = data as Partial<ConfigAgenda> | null;
      return {
        semana: (c?.semana as DiaSemanaPadrao[]) ?? [], duracao: c?.duracao ?? 2, local: c?.local ?? null, modelo_msg: c?.modelo_msg ?? null,
        msg_opcoes: (c?.msg_opcoes as Partial<OpcoesMsg>) ?? {}, checklist: Array.isArray(c?.checklist) ? (c?.checklist as string[]) : [],
      };
    },
  });
  const salvar = useMutation({
    mutationFn: async (patch: Partial<ConfigAgenda>) => {
      /* Walter, 29/12/2026: grava SÓ o que mudou. Antes ia a configuração inteira
         que estava na tela; se a leitura tinha falhado (ou ainda não tinha
         chegado), salvar o modelo da mensagem apagava o atalho da semana e o
         checklist com o padrão vazio. Coluna que não vai no upsert fica como
         está no banco (ou nasce com o padrão da tabela na primeira vez). */
      const { error } = await sbFrom("captacao_agenda_config").upsert({ manager_id: mgr, ...patch, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["captacao-config", mgr] }),
    onError: () => toast.error("Não consegui salvar. Tenta de novo."),
  });
  return { ...q, salvar };
}

const JA_PEDIDO = "Esse horário acabou de receber um pedido. Olha na aba Pedidos.";

export type NovoSlot = { dia: string; hora: string; duracao: number; local?: string | null; para_todos?: boolean; clientes?: string[] };

export function useSlotsMutations() {
  const mgr = useAgendaConta();
  const { user } = useAuth();
  const qc = useQueryClient();
  const recarregar = () => qc.invalidateQueries({ queryKey: ["captacao-slots", mgr] });
  const adicionar = useMutation({
    mutationFn: async (lista: NovoSlot[]) => {
      if (!lista.length) return 0;
      const rows = lista.map((s) => ({
        manager_id: mgr, dia: s.dia, hora: s.hora, duracao: s.duracao, local: s.local ?? null,
        para_todos: s.para_todos ?? true, clientes: s.clientes ?? [], criado_por: user?.id ?? null,
      }));
      // Horário que já existe naquele dia fica como está (não duplica nem sobrescreve).
      const { error } = await sbFrom("captacao_slots").upsert(rows, { onConflict: "manager_id,dia,hora", ignoreDuplicates: true });
      if (error) throw error;
      return rows.length;
    },
    onSuccess: recarregar,
    onError: () => toast.error("Não consegui liberar os horários. Tenta de novo."),
  });
  const remover = useMutation({
    mutationFn: async (id: string) => {
      // Só sai horário LIVRE: com pedido ou confirmado, trata o pedido antes.
      /* Walter, 29/12/2026: se o cliente pediu o horário um segundo antes, o
         filtro "só livre" apagava zero linhas sem erro e a tela dizia
         "Horário removido". Agora confere o que saiu de verdade. */
      const { data, error } = await sbFrom("captacao_slots").delete().eq("id", id).eq("status", "livre").select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error(JA_PEDIDO);
    },
    onSuccess: recarregar,
    onError: (e: unknown) => {
      recarregar();
      toast.error(e instanceof Error && e.message === JA_PEDIDO ? JA_PEDIDO : "Não consegui tirar esse horário.");
    },
  });
  /* Tirar vários de uma vez (Walter, 20/10/2026: "não consigo selecionar e
     excluir a data"). Mesma regra do remover: só sai o que está LIVRE. */
  const removerVarios = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!ids.length) return 0;
      // Devolve quantos saíram de verdade (horário que ganhou pedido no meio fica).
      const { data, error } = await sbFrom("captacao_slots").delete().in("id", ids).eq("status", "livre").select("id");
      if (error) throw error;
      return (data as unknown[] | null)?.length ?? 0;
    },
    onSuccess: recarregar,
    onError: () => toast.error("Não consegui tirar esses horários."),
  });
  const editar = useMutation({
    mutationFn: async (v: { id: string; para_todos: boolean; clientes: string[] }) => {
      const { error } = await sbFrom("captacao_slots").update({ para_todos: v.para_todos, clientes: v.clientes }).eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: recarregar,
    // Walter, 29/12/2026: sem aviso, o "Pra quem" falhava calado.
    onError: () => toast.error("Não consegui salvar pra quem é esse horário."),
  });
  return { adicionar, remover, removerVarios, editar };
}

export function usePedidosCaptacao() {
  const mgr = useAgendaConta();
  return useQuery<PedidoCaptacao[]>({
    queryKey: ["captacao-pedidos", mgr],
    enabled: !!mgr,
    /* 15s (era 60s). Gabriela, 20/10/2026: o cliente marcou e a aba Pedidos
       continuou vazia; o pedido estava no banco, a tela só ia buscar de novo
       depois de 1 minuto. */
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const desde = new Date(Date.now() - 30 * 86400000).toISOString();
      const { data, error } = await sbFrom("captacao_pedidos")
        .select("*, slot:captacao_slots(dia, hora, duracao, local)")
        .eq("manager_id", mgr)
        .or(`status.eq.pendente,created_at.gte.${desde}`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as PedidoCaptacao[];
    },
  });
}

const jaDecidido = (e: unknown) => e instanceof Error && e.message.includes("pedido_ja_decidido");

export function useDecidirPedido() {
  const mgr = useAgendaConta();
  const qc = useQueryClient();
  const depois = () => {
    qc.invalidateQueries({ queryKey: ["captacao-pedidos", mgr] });
    qc.invalidateQueries({ queryKey: ["captacao-slots", mgr] });
    qc.invalidateQueries({ queryKey: ["agenda-captures"] });
    qc.invalidateQueries({ queryKey: ["captures"] });
  };
  const confirmar = useMutation({
    mutationFn: async (pedidoId: string) => {
      const { data, error } = await sbRpc("confirmar_pedido_captacao", { _pedido: pedidoId });
      if (error) throw new Error(error.message);
      return data as string;
    },
    onSuccess: depois,
    // Walter, 29/12/2026: duas pessoas da equipe na mesma aba Pedidos. Quem
    // chega depois vê o porquê e a lista se atualiza, em vez de "tenta de novo".
    onError: (e: unknown) => { depois(); toast.error(jaDecidido(e) ? "Esse pedido já foi decidido por outra pessoa." : "Não consegui confirmar. Tenta de novo."); },
  });
  const recusar = useMutation({
    mutationFn: async (pedidoId: string) => {
      const { error } = await sbRpc("recusar_pedido_captacao", { _pedido: pedidoId });
      if (error) throw new Error(error.message);
    },
    onSuccess: depois,
    onError: (e: unknown) => { depois(); toast.error(jaDecidido(e) ? "Esse pedido já foi decidido por outra pessoa." : "Não consegui liberar o horário. Tenta de novo."); },
  });
  return { confirmar, recusar };
}

export function useLinksCaptacao() {
  const mgr = useAgendaConta();
  return useQuery<{ crm_client_id: string; token: string }[]>({
    queryKey: ["captacao-links", mgr],
    enabled: !!mgr,
    queryFn: async () => {
      const { data, error } = await sbFrom("captacao_links").select("crm_client_id, token").eq("manager_id", mgr).eq("ativo", true);
      if (error) throw error;
      return (data ?? []) as { crm_client_id: string; token: string }[];
    },
  });
}

/** Pega (ou cria) o link do cliente, sem copiar. */
export async function linkDoCliente(crmClientId: string): Promise<string | null> {
  const { data, error } = await sbRpc("captacao_link_cliente", { _client: crmClientId });
  if (error || !data) return null;
  return linkDoAgendamento(String(data));
}

/** Troca o link do cliente por um novo: o antigo para de abrir na hora.
 *  Walter, 29/12/2026: o link não expira e não tinha como desligar um que foi
 *  parar na mão errada. RPC captacao_link_renovar (migration 20261229000770). */
export async function renovarLinkDoCliente(crmClientId: string): Promise<string | null> {
  const { data, error } = await sbRpc("captacao_link_renovar", { _client: crmClientId });
  if (error || !data) return null;
  return linkDoAgendamento(String(data));
}

/** Pega (ou cria) o link do cliente e copia. */
export async function copiarLinkDoCliente(crmClientId: string, nome?: string): Promise<string | null> {
  const url = await linkDoCliente(crmClientId);
  if (!url) { toast.error("Não consegui gerar o link desse cliente."); return null; }
  try { await navigator.clipboard.writeText(url); toast.success(nome ? `Link de ${nome} copiado` : "Link copiado"); }
  catch { toast.message(url); }
  return url;
}

/** Horários livres que um cliente enxerga (pra montar a mensagem de "sugerir outro"). */
export function livresDoCliente(slots: SlotCaptacao[], crmClientId: string, hoje: string): SlotCaptacao[] {
  return slots.filter((s) => s.status === "livre" && s.dia >= hoje && (s.para_todos || s.clientes.includes(crmClientId)));
}
