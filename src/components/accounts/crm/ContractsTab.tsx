import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, FileText, Pencil, Trash2, RefreshCw, Wallet } from "lucide-react";
import {
  useCrmContracts, useCreateCrmContract, useUpdateCrmContract, useDeleteCrmContract,
  useCrmClients, type CrmContract, type CrmContractInput,
} from "@/hooks/useCrm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ContractGeneratorDialog } from "@/components/accounts/crm/ContractGeneratorDialog";
import { toast } from "sonner";
import { toISODateBR } from "@/lib/date-br";

import { formatBRL, parseBRL } from "@/lib/money";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { confirmar } from "@/components/shared/Confirm";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useContratos } from "@/hooks/useContratos";
import { ContratoAbertoDialog } from "@/components/contratos/ContratoAbertoDialog";
import { SeloStatusContrato } from "@/components/contratos/SeloStatusContrato";
import { ContratoNoCaixa } from "@/components/accounts/crm/ContratoNoCaixa";
import { useFinRecurring } from "@/hooks/useFinance";
import { useRenovarContrato } from "@/hooks/useContratoCaixa";
import { hojeBR } from "@/lib/date-br";
import { cn } from "@/lib/utils";
import {
  estaVencendo, fimDoContrato, fraseDoCaixaNaLista, idsRenovados, mesesEntre, planoDoCaixa, rascunhoDaRenovacao, seloDeVencimento,
} from "@/lib/contratoVigencia";
const dataBR = (iso?: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
const brl = (v?: number | null) => formatBRL(v, { zeroAsDash: false });
const STATUS_LABEL: Record<string, string> = { enviado: "Enviado", fechado: "Fechado", encerrado: "Encerrado" };

export function ContractsTab() {
  const { data: contracts = [], isLoading } = useCrmContracts();
  const { data: clients = [] } = useCrmClients();
  const create = useCreateCrmContract();
  const update = useUpdateCrmContract();
  const del = useDeleteCrmContract();
  const [genOpen, setGenOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CrmContract | null>(null);
  /* ACEITE POR LINK (Walter, 29/12/2026): o contrato enviado pelo "Gerar
     contrato" agora tem aceite do cliente. Aqui a linha mostra em que pé está
     (aguardando, visto, aceito) e abre o registro com nome, documento e data. */
  const { agencyOwnerId } = useActiveAccount();
  const { data: aceites = [] } = useContratos({ tipo: "social_media", managerId: agencyOwnerId, ativo: !!agencyOwnerId });
  // A lista vem do mais novo pro mais antigo: fica o envio mais recente de cada linha.
  const aceiteDe = (crmId: string) => aceites.find((a) => a.crm_contract_id === crmId && a.status !== "cancelado") ?? null;
  const [aceiteAberto, setAceiteAberto] = useState<string | null>(null);

  /* VIGÊNCIA, CAIXA E RENOVAÇÃO (Walter, 29/12/2026: "sim"). O contrato fechado
     com data de fim ganha o selo "Vence em N dias", entra no filtro "Vencendo"
     e pode ser renovado: nasce um contrato novo com as datas seguintes e o
     antigo fica como está. O Caixa é sempre OFERECIDO, nunca criado sozinho. */
  const [params, setParams] = useSearchParams();
  const { data: recorrentes = [] } = useFinRecurring();
  const renovar = useRenovarContrato();
  const hoje = hojeBR();
  const renovados = useMemo(() => idsRenovados(contracts), [contracts]);
  const vencendo = useMemo(() => contracts.filter((c) => estaVencendo(c, hoje, renovados)), [contracts, hoje, renovados]);
  // O aviso de vencimento abre a aba já no filtro (?vencendo=1).
  const [soVencendo, setSoVencendo] = useState(params.get("vencendo") === "1");
  useEffect(() => { if (params.get("vencendo") === "1") setSoVencendo(true); }, [params]);
  const filtrar = (v: boolean) => {
    setSoVencendo(v);
    const p = new URLSearchParams(params);
    if (v) p.set("vencendo", "1"); else p.delete("vencendo");
    setParams(p, { replace: true });
  };
  const visiveis = soVencendo ? vencendo : contracts;
  const [caixaDe, setCaixaDe] = useState<string | null>(null);
  const contratoDoCaixa = contracts.find((c) => c.id === caixaDe) ?? null;
  const clienteDe = (id: string | null) => clients.find((c) => c.id === id) ?? null;
  const planoDe = (c: CrmContract) => {
    const cl = clienteDe(c.crm_client_id);
    return planoDoCaixa(c, cl ? { id: cl.id, name: cl.name, monthly_value: cl.monthly_value, payment_day: cl.payment_day, contract_date: cl.contract_date } : null, recorrentes);
  };
  // Antes da migration 000912 o select("*") não traz as colunas novas.
  const temVigencia = contracts.some((c) => "end_date" in c);
  const renovarContrato = async (c: CrmContract) => {
    const novo = rascunhoDaRenovacao(c, hoje);
    if (!(await confirmar({
      titulo: "Renovar este contrato?",
      descricao: `Nasce um contrato novo${novo.end_date ? `, de ${dataBR(novo.start_date)} a ${dataBR(novo.end_date)}` : `, começando em ${dataBR(novo.start_date)}`}, no mesmo valor (${brl(novo.monthly_value)} por mês). O atual continua como está, ligado ao novo. Você revisa as datas e o valor antes de enviar pro cliente.`,
      acao: "Criar renovação", cancelar: "Agora não", destrutivo: false,
    }))) return;
    const criado = await renovar.mutateAsync(c).catch(() => null);
    if (criado) { toast.success("Renovação criada como rascunho. Confira e envie pro cliente."); filtrar(false); openEdit(criado); }
  };

  const clientName = (id: string | null) => clients.find((c) => c.id === id)?.name ?? "-";
  const openNew = () => { setEditing(null); setDialogOpen(true); };
  const openEdit = (c: CrmContract) => { setEditing(c); setDialogOpen(true); };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-sm font-display font-bold text-foreground">Contratos</h3>
        <div className="flex items-center gap-2">
          <Button size="sm" className="min-h-[44px]" onClick={() => setGenOpen(true)}><FileText className="h-3.5 w-3.5 mr-1.5" /> Gerar contrato</Button>
          <Button size="sm" variant="outline" className="min-h-[44px]" onClick={openNew}><Plus className="h-3.5 w-3.5 mr-1.5" /> Novo contrato</Button>
        </div>
      </div>

      {/* Disclaimer jurídico */}
      <div className="flex items-start gap-2 rounded-xl border border-amber-300/40 bg-amber-50/60 px-4 py-3">
        <span className="text-amber-600 mt-0.5 shrink-0">⚖️</span>
        <p className="text-[0.78125rem] font-body text-amber-900/90 leading-relaxed">
          <strong>Aviso:</strong> os contratos aqui são <strong>modelos de apoio</strong> pra agilizar seu dia a dia, não substituem orientação jurídica.
          Cada caso pode exigir cláusulas diferentes. Recomendamos a revisão de um advogado antes de enviar ao cliente, pro seu devido respaldo legal.
        </p>
      </div>
      {/* RESUMO NO TOPO (Walter, 29/12/2026, pente fino): quanto está fechado por
          mês e quanto ainda espera resposta, sem somar de cabeça. */}
      {!isLoading && contracts.length > 0 && (() => {
        const soma = (st: string) => contracts.filter((c) => c.status === st).reduce((t, c) => t + Math.round((Number(c.monthly_value) || 0) * 100), 0) / 100;
        const n = (st: string) => contracts.filter((c) => c.status === st).length;
        return (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[22px] border border-border bg-card px-4 py-3">
              <p className="text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground">Fechados ({n("fechado")})</p>
              <p className="mt-0.5 text-base font-display font-extrabold text-foreground">{brl(soma("fechado"))}<span className="text-xs font-body font-semibold text-muted-foreground">/mês</span></p>
            </div>
            <div className="rounded-[22px] border border-border bg-card px-4 py-3">
              <p className="text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground">Aguardando ({n("enviado")})</p>
              <p className="mt-0.5 text-base font-display font-extrabold text-foreground">{brl(soma("enviado"))}<span className="text-xs font-body font-semibold text-muted-foreground">/mês</span></p>
            </div>
          </div>
        );
      })()}
      {/* Filtro "Vencendo": só aparece quando há contrato perto do fim. */}
      {!isLoading && (vencendo.length > 0 || soVencendo) && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar contratos">
          {([[false, "Todos"], [true, `Vencendo (${vencendo.length})`]] as const).map(([v, nome]) => (
            <button key={nome} type="button" role="tab" aria-selected={soVencendo === v} onClick={() => filtrar(v)}
              className={cn("h-11 shrink-0 rounded-2xl border px-4 text-sm font-medium transition-colors",
                soVencendo === v ? "border-primary bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground")}>
              {nome}
            </button>
          ))}
        </div>
      )}
      {isLoading ? (
        <div className="h-24 rounded-2xl bg-muted animate-pulse" />
      ) : soVencendo && vencendo.length === 0 ? (
        <p className="rounded-[22px] border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nenhum contrato vencendo nos próximos 30 dias.</p>
      ) : contracts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3"><FileText className="h-5 w-5 text-muted-foreground" /></div>
          <p className="text-sm font-body text-foreground font-medium">Nenhum contrato ainda</p>
          <p className="text-xs text-muted-foreground font-body mt-1">Contratos também nascem quando um lead vai pra “Fechado” no pipeline.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {visiveis.map((c) => {
            const selo = seloDeVencimento(c, hoje, renovados);
            const caixa = c.status === "fechado" ? fraseDoCaixaNaLista(planoDe(c)) : null;
            const origem = c.renovado_de ? contracts.find((x) => x.id === c.renovado_de) : null;
            return (
            /* 390px (Walter, 29/12/2026): valor, selo e dois botões numa linha só
               deixavam uns 90px pro título. No celular o valor desce pra segunda linha. */
            <div key={c.id} className="group rounded-2xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 hover:border-primary/40 transition-colors">
              <button type="button" onClick={() => openEdit(c)} className="min-w-0 basis-full sm:basis-0 flex-1 text-left min-h-[44px]">
                <p className="text-sm font-display font-bold text-foreground truncate">{c.title}</p>
                <p className="text-xs text-muted-foreground font-body">{clientName(c.crm_client_id)}{c.closed_date ? ` · fechado em ${new Date(c.closed_date + "T00:00:00").toLocaleDateString("pt-BR")}` : ""}</p>
                {(c.start_date || c.end_date || origem || renovados.has(c.id)) && (
                  <p className="mt-0.5 text-xs text-muted-foreground font-body">
                    {c.start_date && c.end_date ? `Vigência: ${dataBR(c.start_date)} a ${dataBR(c.end_date)}` : c.end_date ? `Fim em ${dataBR(c.end_date)}` : c.start_date ? `Início em ${dataBR(c.start_date)}` : ""}
                    {origem ? `${c.start_date || c.end_date ? " · " : ""}renovação de "${origem.title}"` : ""}
                    {renovados.has(c.id) ? `${c.start_date || c.end_date || origem ? " · " : ""}já renovado` : ""}
                  </p>
                )}
              </button>
              {(selo || caixa) && (
                <div className="flex basis-full flex-wrap items-center gap-2">
                  {selo && (
                    <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-[0.6875rem] font-bold leading-none",
                      selo.tom === "atencao" ? "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300" : "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300")}>
                      {selo.texto}
                    </span>
                  )}
                  {selo && (
                    <Button size="sm" variant="outline" className="h-11 rounded-xl px-3 text-xs" disabled={renovar.isPending} onClick={() => void renovarContrato(c)}>
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Renovar
                    </Button>
                  )}
                  {caixa && (
                    <Button size="sm" variant={caixa.pedeAcao ? "default" : "ghost"} onClick={() => setCaixaDe(c.id)}
                      className={cn("h-11 rounded-xl px-3 text-xs", !caixa.pedeAcao && "text-muted-foreground")}>
                      <Wallet className="mr-1.5 h-3.5 w-3.5" /> {caixa.pedeAcao ? (caixa.texto.startsWith("Já existe") ? "Ligar ao Caixa" : "Criar mensalidade no Caixa") : caixa.texto}
                    </Button>
                  )}
                </div>
              )}
              {aceiteDe(c.id) && (
                <button type="button" onClick={() => setAceiteAberto(aceiteDe(c.id)!.id)}
                  className="flex min-h-[44px] basis-full items-center gap-2 text-left text-xs font-body text-muted-foreground">
                  Aceite por link: <SeloStatusContrato status={aceiteDe(c.id)!.status} />
                  <span className="font-bold text-primary">Ver</span>
                </button>
              )}
              <div className="flex w-full items-center justify-between gap-3 shrink-0 sm:w-auto sm:justify-end">
                <span className="text-sm font-display font-bold text-primary">{brl(c.monthly_value)}/mês</span>
                <Badge variant={c.status === "fechado" ? "default" : c.status === "encerrado" ? "secondary" : "outline"} className="text-[0.6875rem]">{STATUS_LABEL[c.status]}</Badge>
                <div className="flex items-center gap-1">
                  <Button aria-label="Editar" variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:text-primary" onClick={() => openEdit(c)}><Pencil className="h-4 w-4" /></Button>
                  <Button aria-label="Excluir" variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:text-destructive" onClick={async () => { if (await confirmar({ titulo: `Excluir o contrato "${c.title}"?`, descricao: "O contrato sai do sistema. O que já foi assinado fora dele continua valendo." })) await del.mutateAsync(c.id); }}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}
      {dialogOpen && (
        <ContractDialog
          key={editing?.id ?? "new"}
          contract={editing}
          clients={clients}
          saving={create.isPending || update.isPending}
          temVigencia={temVigencia}
          onClose={() => { setDialogOpen(false); setEditing(null); }}
          onCreate={async (input) => { await create.mutateAsync(input); setDialogOpen(false); }}
          onUpdate={async (id, updates) => {
            const fechouAgora = updates.status === "fechado" && editing?.status !== "fechado";
            await update.mutateAsync({ id, ...updates }); toast.success("Contrato atualizado!"); setDialogOpen(false); setEditing(null);
            // Fechado à mão: oferece o Caixa na hora (nunca cria sozinho).
            if (fechouAgora && (Number(updates.monthly_value) || 0) > 0 && !editing?.caixa_vinculo) setCaixaDe(id);
          }}
          onDelete={async (id) => { if (await confirmar({ titulo: "Excluir este contrato?" })) { await del.mutateAsync(id); setDialogOpen(false); setEditing(null); } }}
        />
      )}
      <ContractGeneratorDialog open={genOpen} onOpenChange={setGenOpen} />
      <ContratoAbertoDialog id={aceiteAberto} aoFechar={() => setAceiteAberto(null)} />
      <ContratoNoCaixa contrato={contratoDoCaixa} cliente={clienteDe(contratoDoCaixa?.crm_client_id ?? null)} aoFechar={() => setCaixaDe(null)} />
    </div>
  );
}

function ContractDialog({ contract, clients, saving, temVigencia, onClose, onCreate, onUpdate, onDelete }: {
  contract: CrmContract | null;
  clients: { id: string; name: string }[];
  saving: boolean;
  /** As colunas de vigência já existem no banco (migration 000912). */
  temVigencia: boolean;
  onClose: () => void;
  onCreate: (i: CrmContractInput) => void;
  onUpdate: (id: string, u: Partial<CrmContractInput>) => void;
  onDelete: (id: string) => void;
}) {
  const [title, setTitle] = useState(contract?.title ?? "");
  const [clientId, setClientId] = useState(contract?.crm_client_id ?? "");
  const [value, setValue] = useState<number | null>(contract?.monthly_value ?? null);
  const [status, setStatus] = useState<CrmContract["status"]>(contract?.status ?? "enviado");
  const [notes, setNotes] = useState(contract?.notes ?? "");
  /* Vigência e vencimento da mensalidade (Walter, 29/12/2026). Tudo opcional:
     com data de fim o Cria avisa 30, 15 e 3 dias antes e no dia. Início e
     duração calculam o fim; mexer no fim à mão vale por cima. */
  const [inicio, setInicio] = useState(contract?.start_date ?? "");
  const [meses, setMeses] = useState<string>(
    contract?.duration_months != null ? String(contract.duration_months)
      : contract?.start_date && contract?.end_date ? String(mesesEntre(contract.start_date, contract.end_date) ?? "") : "");
  const [fim, setFim] = useState(contract?.end_date ?? "");
  const [diaVenc, setDiaVenc] = useState<string>(contract?.due_day != null ? String(contract.due_day) : "");
  const recalcularFim = (i: string, m: string) => { const f = fimDoContrato(i, Number(m)); if (f) setFim(f); };

  const submit = () => {
    if (!title.trim()) { toast.error("Título é obrigatório."); return; }
    if (inicio && fim && fim < inicio) { toast.error("O fim do contrato não pode ser antes do início."); return; }
    const mv = value ?? 0;
    const base: CrmContractInput = {
      title: title.trim(),
      crm_client_id: clientId || null,
      monthly_value: mv,
      contract_value: mv,
      status,
      notes: notes.trim() || null,
    };
    const nMeses = Math.floor(Number(meses));
    const nDia = Math.floor(Number(diaVenc));
    const vigencia = {
      start_date: inicio || null, end_date: fim || null,
      duration_months: nMeses >= 1 && nMeses <= 120 ? nMeses : null,
      due_day: nDia >= 1 && nDia <= 31 ? nDia : null,
    };
    // Sem a migration, só manda os campos se a pessoa preencheu algum.
    if (temVigencia || Object.values(vigencia).some((x) => x != null)) Object.assign(base, vigencia);
    if (contract) {
      const updates: Partial<CrmContractInput> = { ...base };
      if (status === "fechado" && !contract.closed_date) updates.closed_date = toISODateBR(new Date());
      if (status === "encerrado" && !contract.ended_date) updates.ended_date = toISODateBR(new Date());
      onUpdate(contract.id, updates);
    } else {
      onCreate({ ...base, sent_date: toISODateBR(new Date()) });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle className="font-display">{contract ? "Editar contrato" : "Novo contrato"}</DialogTitle></DialogHeader>
        <div className="space-y-3 mt-2">
          <div className="space-y-1.5"><Label className="text-xs">Título *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Contrato - Café Aroma" className="rounded-xl" /></div>
          <div className="space-y-1.5"><Label className="text-xs">Cliente</Label>
            <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full h-11 rounded-xl border border-input bg-card px-3 text-sm">
              <option value="">-</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label className="text-xs">Valor mensal</Label><MoneyInput value={value} onChange={setValue} /></div>
            <div className="space-y-1.5"><Label className="text-xs">Status</Label>
              <select value={status} onChange={(e) => setStatus(e.target.value as CrmContract["status"])} className="w-full h-11 rounded-xl border border-input bg-card px-3 text-sm">
                <option value="enviado">Enviado</option><option value="fechado">Fechado</option><option value="encerrado">Encerrado</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label className="text-xs">Início</Label>
              <Input type="date" value={inicio} onChange={(e) => { setInicio(e.target.value); recalcularFim(e.target.value, meses); }} className="h-11 rounded-xl" /></div>
            <div className="space-y-1.5"><Label className="text-xs">Duração (meses)</Label>
              <Input type="number" inputMode="numeric" min={1} max={120} value={meses} placeholder="Ex.: 6"
                onChange={(e) => { setMeses(e.target.value); recalcularFim(inicio, e.target.value); }} className="h-11 rounded-xl" /></div>
            <div className="space-y-1.5"><Label className="text-xs">Fim</Label>
              <Input type="date" value={fim} min={inicio || undefined} onChange={(e) => setFim(e.target.value)} className="h-11 rounded-xl" /></div>
            <div className="space-y-1.5"><Label className="text-xs">Dia de vencimento</Label>
              <Input type="number" inputMode="numeric" min={1} max={31} value={diaVenc} placeholder="Ex.: 10"
                onChange={(e) => setDiaVenc(e.target.value)} className="h-11 rounded-xl" /></div>
          </div>
          <p className="text-xs leading-snug text-muted-foreground">
            Datas são opcionais. Com o fim preenchido, o Cria avisa 30, 15 e 3 dias antes e no dia, e o contrato ganha o botão Renovar. A mensalidade só entra no Caixa quando você confirmar, depois de fechar.
          </p>
          <div className="space-y-1.5"><Label className="text-xs">Notas</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-xl text-sm" /></div>
        </div>
        <div className="flex items-center justify-between gap-2 mt-5">
          {contract ? <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => onDelete(contract.id)}><Trash2 className="h-4 w-4 mr-1.5" /> Excluir</Button> : <span />}
          <div className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={submit} disabled={!title.trim() || saving}>{contract ? "Salvar" : "Criar"}</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
