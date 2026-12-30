import { useEffect, useRef, useState } from "react";
import { AVISO_MODELO } from "@/lib/contratoPrestador";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Download, Loader2, AlertTriangle, Link2, Send } from "lucide-react";
import { toast } from "sonner";
import { useCrmClients } from "@/hooks/useCrm";
import { useActiveAccount } from "@/contexts/AccountContext";
import { linkDoContrato, useCriarLinhaDoCrm, useEnviarContrato, useSalvarContrato } from "@/hooks/useContratos";
import { useManagerProfile } from "@/hooks/useModules";
import { LARGURA_A4, usePdfExport } from "@/hooks/usePdfExport";
import { ContractPdfTemplate, type ContractData } from "@/components/pdf/ContractPdfTemplate";
import { ContratoDocumento } from "@/components/contratos/ContratoDocumento";
import { AssinarForm } from "@/components/contratos/AssinarForm";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { MODELO_SOCIAL_MEDIA, montarContratoSocialMedia } from "@/lib/contratoSocialMedia";
import { compartilharLink } from "@/lib/copiarECompartilhar";
import { cn } from "@/lib/utils";
import { toISODateBR } from "@/lib/date-br";
import { fimDoContrato, mesesDaDuracao } from "@/lib/contratoVigencia";

const today = () => toISODateBR(new Date());
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cliente";

type Props = { open: boolean; onOpenChange: (o: boolean) => void };

export function ContractGeneratorDialog({ open, onOpenChange }: Props) {
  const { data: clients = [] } = useCrmClients();
  const { profile } = useManagerProfile();
  const { agencyOwnerId } = useActiveAccount();
  const criarLinha = useCriarLinhaDoCrm();
  const salvar = useSalvarContrato();
  const enviar = useEnviarContrato();
  const { exportPdf } = usePdfExport();
  const pdfRef = useRef<HTMLDivElement>(null);
  const [clientId, setClientId] = useState("");
  const [busy, setBusy] = useState(false);
  /* Walter, 29/12/2026 (pente fino dos contratos). Cada "Baixar" criava OUTRA
     linha em Contratos, então baixar duas vezes o mesmo contrato deixava dois
     registros. A linha do CRM nasce uma vez por contrato montado nesta tela. */
  const [linhaId, setLinhaId] = useState<string | null>(null);
  // Enviar pra aceite por link: assina aqui, o cliente aceita sem conta.
  const [assinando, setAssinando] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  const company = profile?.contract_company ?? {};
  const [d, setD] = useState<ContractData>(() => baseData(company));
  const set = (patch: Partial<ContractData>) => setD((x) => ({ ...x, ...patch }));

  // reset defaults ao abrir
  useEffect(() => {
    if (open) { setClientId(""); setD(baseData(profile?.contract_company ?? {})); setLinhaId(null); setAssinando(false); setLink(null); }
  }, [open, profile]);

  // ao escolher cliente, pré-preenche o lado CONTRATANTE
  useEffect(() => {
    const cl = clients.find((c) => c.id === clientId);
    if (!cl) return;
    setD((x) => ({
      ...x,
      ctName: cl.name ?? "", repName: cl.name ?? "", repEmail: cl.email ?? "", repPhone: cl.phone ?? "",
      value: cl.monthly_value ? Number(cl.monthly_value) : x.value,
      startDate: cl.contract_date ?? x.startDate,
    }));
  }, [clientId, clients]);

  const clientName = clients.find((c) => c.id === clientId)?.name ?? d.ctName;

  const garantirLinha = async (): Promise<string> => {
    if (linhaId) return linhaId;
    const id = await criarLinha.mutateAsync({
      title: `Contrato - ${clientName || "cliente"}`,
      crm_client_id: clientId || null,
      monthly_value: d.value ?? 0,
      sent_date: today(),
      // Walter, 29/12/2026: a vigência e o dia de vencimento do contrato gerado
      // vão pra linha do CRM, que é de onde saem o aviso de vencimento, a
      // renovação e a oferta de mensalidade no Caixa.
      start_date: d.startDate || null,
      duration_months: mesesDaDuracao(d.termText),
      end_date: fimDoContrato(d.startDate, mesesDaDuracao(d.termText)),
      due_day: d.dueDay >= 1 && d.dueDay <= 31 ? Math.floor(d.dueDay) : null,
    });
    setLinhaId(id);
    return id;
  };

  const generate = async () => {
    setBusy(true);
    try {
      await exportPdf(pdfRef, `contrato-${slug(clientName || "cliente")}`, { larguraFixa: LARGURA_A4, margemFolhaMm: 14 });
      await garantirLinha();
      toast.success("Contrato gerado e baixado!");
    } catch (e) {
      console.error(e); toast.error("Erro ao gerar o contrato.");
    } finally { setBusy(false); }
  };

  const enviarPorLink = async (a: { nome: string; documento: string }) => {
    if (!agencyOwnerId) return;
    setBusy(true);
    try {
      const crmId = await garantirLinha();
      const id = await salvar.mutateAsync({
        dados: {
          origem: "cliente_crm", manager_id: agencyOwnerId, crm_client_id: clientId || null, crm_contract_id: crmId,
          contraparte_nome: d.ctName.trim(), contraparte_email: d.repEmail.trim() || null,
          modelo: MODELO_SOCIAL_MEDIA,
          documento: montarContratoSocialMedia({ ...d, company }, { aceiteEletronico: true }),
          valor_centavos: d.value != null ? Math.round(d.value * 100) : null,
        },
      });
      const r = await enviar.mutateAsync({ id, nome: a.nome, documento: a.documento });
      setAssinando(false);
      setLink(r.token ? linkDoContrato(r.token) : null);
      toast.success("Contrato enviado. Mande o link pro cliente aceitar.");
    } catch { /* o aviso de erro já apareceu */ } finally { setBusy(false); }
  };

  const mandarLink = async () => {
    if (!link) return;
    const r = await compartilharLink({ titulo: "Contrato", texto: `${d.ctName.trim()}, segue o contrato pra você ler e aceitar:`, url: link });
    if (r === "copiou") toast.success("Link copiado. É só colar na conversa.");
    if (r === "falhou") toast.error("Não consegui copiar o link.");
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-display">Gerar contrato</DialogTitle>
            <DialogDescription className="font-body text-sm">Contrato de gestão de redes sociais. Revise os campos antes de enviar.</DialogDescription>
          </DialogHeader>
          {/* Walter, 30/12/2026: aviso visível de que é só um modelo de apoio. */}
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-500/40 dark:bg-amber-500/10">
            <p className="text-xs leading-snug text-amber-900 dark:text-amber-200">{AVISO_MODELO}</p>
          </div>

          {(!company.legalName) && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 text-amber-800 px-3 py-2.5 text-xs flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" /> Preencha “Dados da minha empresa” em Configurações pra qualificar a CONTRATADA.
            </div>
          )}

          <div className="space-y-5 mt-2">
            <Sec title="Cliente (CONTRATANTE)">
              <Fld label="Selecionar cliente da carteira (opcional)" full>
                <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm">
                  <option value="">preencher manualmente</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Fld>
              <Grid>
                <Fld label="Razão social / nome" full><Input value={d.ctName} onChange={(e) => set({ ctName: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="CNPJ / CPF"><Input value={d.ctDoc} onChange={(e) => set({ ctDoc: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="CEP"><Input value={d.ctCep} onChange={(e) => set({ ctCep: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Endereço" full><Input value={d.ctAddress} onChange={(e) => set({ ctAddress: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Cidade"><Input value={d.ctCity} onChange={(e) => set({ ctCity: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="UF"><Input value={d.ctUf} maxLength={2} onChange={(e) => set({ ctUf: e.target.value })} className="rounded-xl" /></Fld>
              </Grid>
            </Sec>

            <Sec title="Escopo dos serviços">
              <Grid>
                <Fld label="Rede social"><Input value={d.socialNetwork} onChange={(e) => set({ socialNetwork: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Publicações/mês"><Input type="number" inputMode="numeric" value={d.postsPerMonth} onChange={(e) => set({ postsPerMonth: Number(e.target.value) })} className="rounded-xl" /></Fld>
                <Fld label="Carrosséis"><Input type="number" inputMode="numeric" value={d.carrosseis} onChange={(e) => set({ carrosseis: Number(e.target.value) })} className="rounded-xl" /></Fld>
                <Fld label="Vídeos"><Input type="number" inputMode="numeric" value={d.videos} onChange={(e) => set({ videos: Number(e.target.value) })} className="rounded-xl" /></Fld>
                <Fld label="Horas de gravação/mês"><Input type="number" value={d.recHours} onChange={(e) => set({ recHours: Number(e.target.value) })} className="rounded-xl" /></Fld>
                <Fld label="Reuniões/mês"><Input type="number" inputMode="numeric" value={d.meetings} onChange={(e) => set({ meetings: Number(e.target.value) })} className="rounded-xl" /></Fld>
                {/* Walter, 30/12/2026 (revisão dos modelos): o contrato passou a dizer quantas rodadas de ajuste cada conteúdo inclui. */}
                <Fld label="Rodadas de ajuste por conteúdo"><Input type="number" inputMode="numeric" min={0} max={10} value={d.revisionRounds ?? 2} onChange={(e) => set({ revisionRounds: Number(e.target.value) })} className="rounded-xl" /></Fld>
                <Fld label="Atendimento (horário)" full><Input value={d.supportHours} onChange={(e) => set({ supportHours: e.target.value })} className="rounded-xl" /></Fld>
              </Grid>
              <div className="flex gap-4 mt-1">
                <Chk label="Edição de reels" v={d.reelsEdit} on={(b) => set({ reelsEdit: b })} />
                <Chk label="Relatório de métricas" v={d.report} on={(b) => set({ report: b })} />
              </div>
            </Sec>

            <Sec title="Preço e prazo">
              <Grid>
                <Fld label="Valor mensal"><MoneyInput value={d.value} onChange={(n) => set({ value: n })} className="rounded-xl" /></Fld>
                <Fld label="Valor por extenso (opcional)"><Input value={d.valueExtenso} onChange={(e) => set({ valueExtenso: e.target.value })} placeholder="mil reais" className="rounded-xl" /></Fld>
                <Fld label="Dia de vencimento"><Input type="number" inputMode="numeric" value={d.dueDay} onChange={(e) => set({ dueDay: Number(e.target.value) })} className="rounded-xl" /></Fld>
                <Fld label="Multa por sair antes do prazo (%), vale pros dois lados"><Input type="number" value={d.multaPct} onChange={(e) => set({ multaPct: Number(e.target.value) })} className="rounded-xl" /></Fld>
                <Fld label="Duração"><Input value={d.termText} onChange={(e) => set({ termText: e.target.value })} placeholder="3 meses" className="rounded-xl" /></Fld>
                <Fld label="Início"><Input type="date" value={d.startDate} onChange={(e) => set({ startDate: e.target.value })} className="rounded-xl" /></Fld>
              </Grid>
              <div className="mt-1"><Chk label="Renovação automática" v={d.autoRenew} on={(b) => set({ autoRenew: b })} /></div>
            </Sec>

            <Sec title="Representante para contato (CONTRATANTE)">
              <Grid>
                <Fld label="Nome"><Input value={d.repName} onChange={(e) => set({ repName: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Cargo"><Input value={d.repRole} onChange={(e) => set({ repRole: e.target.value })} placeholder="Proprietária" className="rounded-xl" /></Fld>
                <Fld label="E-mail"><Input value={d.repEmail} onChange={(e) => set({ repEmail: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Telefone"><Input value={d.repPhone} onChange={(e) => set({ repPhone: e.target.value })} className="rounded-xl" /></Fld>
              </Grid>
            </Sec>

            <Sec title="Foro, assinatura e testemunhas">
              <Grid>
                <Fld label="Foro, cidade"><Input value={d.foroCity} onChange={(e) => set({ foroCity: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Foro, UF"><Input value={d.foroUf} maxLength={2} onChange={(e) => set({ foroUf: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Cidade da assinatura"><Input value={d.signCity} onChange={(e) => set({ signCity: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Data da assinatura"><Input type="date" value={d.signDate} onChange={(e) => set({ signDate: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Testemunha 1 (nome)"><Input value={d.witness1} onChange={(e) => set({ witness1: e.target.value })} className="rounded-xl" /></Fld>
                <Fld label="Testemunha 2 (nome)"><Input value={d.witness2} onChange={(e) => set({ witness2: e.target.value })} className="rounded-xl" /></Fld>
              </Grid>
            </Sec>
          </div>

          {/* Prévia que se ajusta à tela (no celular a folha de 794px fixos
              pedia rolagem pros lados). A fonte do PDF é a folha A4 lá embaixo. */}
          <div className="mt-6">
            <p className="text-xs font-medium text-muted-foreground mb-2">Pré-visualização do contrato</p>
            <div className="rounded-xl border border-border bg-white overflow-auto" style={{ maxHeight: "55vh" }}>
              {link || assinando
                ? <ContratoDocumento doc={montarContratoSocialMedia({ ...d, company }, { aceiteEletronico: true })} />
                : <ContractPdfTemplate folha={false} data={{ ...d, company }} />}
            </div>
          </div>

          {link ? (
            <div className="mt-6 space-y-3 rounded-[22px] border border-border bg-card p-4">
              <p className="font-display text-base font-bold text-foreground">Falta o cliente aceitar</p>
              <p className="text-sm leading-snug text-muted-foreground">Quem abrir o link lê o contrato e aceita com nome e CPF ou CNPJ, sem precisar de conta. O link vale por 30 dias e o contrato aparece em Contratos como aguardando aceite.</p>
              <p className="break-all rounded-xl bg-muted px-3 py-2 font-mono text-xs text-foreground">{link}</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button className="h-11 rounded-xl" onClick={() => void mandarLink()}><Link2 className="mr-1.5 h-4 w-4" /> Mandar o link</Button>
                <Button variant="outline" className="h-11 rounded-xl" onClick={() => onOpenChange(false)}>Fechar</Button>
              </div>
            </div>
          ) : assinando ? (
            <div className="mt-6 rounded-[22px] border border-border bg-card p-4">
              <p className="mb-3 font-display text-base font-bold text-foreground">Assinar e enviar pro cliente</p>
              <AssinarForm
                rotuloBotao="Assinar e gerar o link"
                declaracao="Li o contrato e assino como está. Depois de enviado, o texto não muda mais."
                nomeInicial={company.repName || company.legalName}
                documentoInicial={company.personType === "pf" ? company.document : (company.repCpf || company.document)}
                enviando={busy}
                aoCancelar={() => setAssinando(false)}
                aoAssinar={(a) => void enviarPorLink(a)}
              />
            </div>
          ) : (
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" className="h-11 rounded-xl" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
              <Button variant="outline" className="h-11 rounded-xl" onClick={generate} disabled={busy || !d.ctName.trim()}>{busy ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Download className="h-3.5 w-3.5 mr-1.5" />}Baixar em PDF</Button>
              {/* Sem os dados da empresa o contrato sairia com a CONTRATADA em branco. */}
              <Button className="h-11 rounded-xl" onClick={() => setAssinando(true)} disabled={busy || !d.ctName.trim() || !company.legalName}>
                <Send className="h-3.5 w-3.5 mr-1.5" />Enviar pra aceite por link
              </Button>
            </div>
          )}

          {/* Folha A4 fora da tela: é ela que vira o PDF, no celular e no computador. */}
          <div aria-hidden style={{ position: "fixed", left: -99999, top: 0, pointerEvents: "none" }}>
            <ContractPdfTemplate ref={pdfRef} data={{ ...d, company }} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function baseData(company: import("@/hooks/useModules").ContractCompany): ContractData {
  return {
    company, socialNetwork: "Instagram",
    ctName: "", ctDoc: "", ctAddress: "", ctCep: "", ctCity: "", ctUf: "",
    postsPerMonth: 6, carrosseis: 3, videos: 3, recHours: 2, reelsEdit: true, meetings: 2, report: true, revisionRounds: 2,
    supportHours: "das 9h às 19h, de segunda a sexta-feira",
    value: null, valueExtenso: "", dueDay: 10,
    termText: "3 meses", startDate: today(), autoRenew: true, multaPct: 20,
    foroCity: company.city ?? "", foroUf: company.uf ?? "",
    repName: "", repRole: "", repEmail: "", repPhone: "",
    signCity: company.city ?? "", signDate: today(), witness1: "", witness2: "",
  };
}

function Sec({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-2"><h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>{children}</section>;
}
function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>;
}
function Fld({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return <div className={cn("space-y-1.5", full && "sm:col-span-2")}><Label className="text-xs">{label}</Label>{children}</div>;
}
function Chk({ label, v, on }: { label: string; v: boolean; on: (b: boolean) => void }) {
  return <button type="button" onClick={() => on(!v)} className={cn("flex items-center gap-2 text-sm font-body", v ? "text-foreground" : "text-muted-foreground")}>
    <span className={cn("w-4 h-4 rounded border flex items-center justify-center text-[11px]", v ? "bg-primary border-primary text-primary-foreground" : "border-border")}>{v ? "✓" : ""}</span>{label}
  </button>;
}
