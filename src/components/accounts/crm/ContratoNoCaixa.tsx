/* O CONTRATO DO CLIENTE NO CAIXA (Walter, 29/12/2026: contrato entra no Caixa
   com renovação e aviso de vencimento, "sim").

   Popup central que OFERECE, nunca cria sozinho: mostra o que vai acontecer no
   Caixa e só grava quando a social mídia toca no botão. Se o cliente já tem
   mensalidade, mostra a que existe e oferece ligar em vez de criar outra
   (mensalidade em dobro é o erro que mais custa caro aqui).

   A decisão do que mostrar é pura (planoDoCaixa, em src/lib/contratoVigencia);
   a gravação reaproveita os dois caminhos que o Caixa já tem
   (src/hooks/useContratoCaixa).

   Walter, 31/12/2026: a mensalidade para sozinha no fim do contrato ("sim"), e
   a tela diz isso antes de ligar e depois de ligado, com a data. */
import { useNavigate } from "react-router-dom";
import { Link2, Loader2, Unlink, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { confirmar } from "@/components/shared/Confirm";
import { useCrmContracts, type CrmClient, type CrmContract } from "@/hooks/useCrm";
import { useFinRecurring } from "@/hooks/useFinance";
import { useContratoNoCaixa } from "@/hooks/useContratoCaixa";
import { brlReais } from "@/lib/money";
import { hojeBR } from "@/lib/date-br";
import { diaNoCaixa, fimDaMensalidade, fraseDoFimDaMensalidade, planoDoCaixa, resumoDaMensalidade, type MensalidadeExistente } from "@/lib/contratoVigencia";

const SEM_DATA_DE_FIM = "Este contrato não tem data de fim: a mensalidade segue sendo lançada até você encerrar o contrato ou marcar uma data.";

const dataBR = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");

export function ContratoNoCaixa({ contrato, cliente, aoFechar }: {
  contrato: CrmContract | null;
  cliente: CrmClient | null;
  aoFechar: () => void;
}) {
  const navigate = useNavigate();
  const { data: recorrentes = [] } = useFinRecurring();
  const gravar = useContratoNoCaixa();
  const { data: contratos = [] } = useCrmContracts();
  if (!contrato) return null;

  // Depois de ligado vale o maior fim entre os contratos da mesma mensalidade
  // (a renovação herda a ligação). Antes de ligar, vale o fim deste contrato.
  const hoje = hojeBR();
  const fimLigado = contrato.caixa_vinculo === "recorrente" && contrato.fin_recurring_id
    ? fimDaMensalidade(contratos, { recorrenteId: contrato.fin_recurring_id })
    : contrato.caixa_vinculo === "mensalidade_cliente" && contrato.crm_client_id
      ? fimDaMensalidade(contratos, { clienteId: contrato.crm_client_id })
      : null;
  const fraseLigado = fraseDoFimDaMensalidade(fimLigado, hoje) ?? SEM_DATA_DE_FIM;
  const fraseAntes = fraseDoFimDaMensalidade(contrato.end_date, hoje) ?? SEM_DATA_DE_FIM;

  const nomeCliente = cliente ? (cliente.display_name?.trim() || cliente.name) : null;
  const plano = planoDoCaixa(contrato, cliente ? { id: cliente.id, name: nomeCliente ?? cliente.name, monthly_value: cliente.monthly_value, payment_day: cliente.payment_day, contract_date: cliente.contract_date } : null, recorrentes);
  const fazer = (acao: Parameters<typeof gravar.mutate>[0]["acao"]) =>
    gravar.mutate({ contratoId: contrato.id, acao }, { onSuccess: aoFechar });
  const valor = Number(contrato.monthly_value) || 0;
  const abrirCaixa = () => { aoFechar(); navigate("/socialmidia/criacaixa/empresa/mensalidades"); };

  const ligar = (e: MensalidadeExistente) =>
    fazer(e.origem === "cliente" ? { tipo: "ligar_cliente" } : { tipo: "ligar_recorrente", recorrenteId: e.recorrenteId });

  const atualizarCliente = async (e: Extract<MensalidadeExistente, { origem: "cliente" }>) => {
    const dia = diaNoCaixa(contrato.due_day ?? e.dia, "cliente");
    if (!(await confirmar({
      titulo: "Atualizar a mensalidade deste cliente?",
      descricao: `Hoje o Caixa tem ${resumoDaMensalidade(e)}. Passa a ser ${resumoDaMensalidade({ valor, dia })}, como está no contrato. Os meses já recebidos não mudam.`,
      acao: "Atualizar mensalidade", cancelar: "Voltar", destrutivo: false,
    }))) return;
    fazer({ tipo: "mensalidade_do_cliente", clienteId: e.clienteId, valor, dia, inicio: contrato.start_date ?? null, manterInicio: true });
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) aoFechar(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-left">
            <Wallet className="h-5 w-5 shrink-0 text-primary" /> Contrato no Caixa
          </DialogTitle>
          <DialogDescription className="text-left text-sm">
            {contrato.title}{valor > 0 ? ` · ${brlReais(valor)} por mês` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {plano.tipo === "sem_valor" && (
            <p className="rounded-[22px] border border-border bg-card p-4 text-sm leading-snug text-foreground">
              Este contrato está sem valor mensal. Preencha o valor no contrato pra poder criar a mensalidade no Caixa.
            </p>
          )}

          {plano.tipo === "ligado" && (
            <>
              <div className="rounded-[22px] border border-border bg-card p-4">
                <p className="font-display text-sm font-bold text-foreground">Este contrato já está no Caixa</p>
                <p className="mt-1 text-sm leading-snug text-muted-foreground">
                  {plano.existente
                    ? `${plano.existente.descricao}: ${resumoDaMensalidade(plano.existente)}.`
                    : "A mensalidade que estava ligada não existe mais no Caixa. Solte a ligação pra criar outra."}
                </p>
                {plano.existente && <p className="mt-2 text-sm leading-snug text-foreground">{fraseLigado}</p>}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button variant="ghost" className="h-11 rounded-xl text-muted-foreground" disabled={gravar.isPending}
                  onClick={async () => {
                    if (!(await confirmar({ titulo: "Soltar este contrato do Caixa?", descricao: "Só a ligação sai. A mensalidade continua no Caixa como está e deixa de parar no fim deste contrato. Você pode ligar de novo depois.", acao: "Soltar", cancelar: "Voltar", destrutivo: false }))) return;
                    fazer({ tipo: "desligar" });
                  }}>
                  <Unlink className="mr-1.5 h-4 w-4" /> Soltar do Caixa
                </Button>
                <Button className="h-11 rounded-xl" onClick={abrirCaixa}>Abrir o Caixa</Button>
              </div>
            </>
          )}

          {plano.tipo === "existe" && (
            <>
              <p className="text-sm leading-snug text-foreground">
                {plano.existentes.length === 1 ? "Já existe uma mensalidade no Caixa pra este contrato" : "Já existem mensalidades no Caixa pra este contrato"}.
                Não criei outra pra não entrar em dobro. Ligue o contrato à que já existe.
              </p>
              <p className="text-sm leading-snug text-muted-foreground">Depois de ligar: {fraseAntes}</p>
              {plano.existentes.map((e) => (
                <div key={e.origem + (e.origem === "cliente" ? e.clienteId : e.recorrenteId)} className="rounded-[22px] border border-border bg-card p-4">
                  <p className="font-display text-sm font-bold text-foreground">{e.descricao}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {resumoDaMensalidade(e)}{e.origem === "recorrente" ? " · conta recorrente" : " · mensalidade do cliente"}
                  </p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Button className="h-11 flex-1 rounded-xl" disabled={gravar.isPending} onClick={() => ligar(e)}>
                      {gravar.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Link2 className="mr-1.5 h-4 w-4" />} Ligar a este contrato
                    </Button>
                    {e.origem === "cliente" && plano.difere && (
                      <Button variant="outline" className="h-11 flex-1 rounded-xl" disabled={gravar.isPending} onClick={() => void atualizarCliente(e)}>
                        Atualizar pra {brlReais(valor)}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {plano.difere && (
                <p className="text-xs leading-snug text-muted-foreground">
                  O valor ou o dia do contrato é diferente do que está no Caixa. Ligar não muda nada no Caixa; atualizar troca pelo do contrato.
                </p>
              )}
            </>
          )}

          {plano.tipo === "criar" && (
            <>
              <div className="rounded-[22px] border border-border bg-card p-4">
                <p className="font-display text-sm font-bold text-foreground">Criar a mensalidade no Caixa?</p>
                <p className="mt-1 text-sm leading-snug text-muted-foreground">
                  {plano.via === "cliente"
                    ? `O Caixa passa a mostrar a mensalidade de ${nomeCliente}: ${resumoDaMensalidade({ valor: plano.valor, dia: plano.dia })}${cliente?.contract_date ? "" : `, a partir de ${dataBR(plano.inicio) || "hoje"}`}. Todo mês ela aparece em Mensalidades e você marca quando receber.`
                    : `Este contrato não está ligado a um cliente da carteira. Entra no Caixa uma conta recorrente de entrada: ${resumoDaMensalidade({ valor: plano.valor, dia: plano.dia })}${plano.inicio ? `, a partir de ${dataBR(plano.inicio)}` : ""}${plano.fim ? `, até ${dataBR(plano.fim)}` : ""}.`}
                </p>
                <p className="mt-2 text-xs leading-snug text-muted-foreground">
                  {fraseAntes} O Cria avisa 30, 15 e 3 dias antes e no dia. O que já foi lançado não é apagado.
                  {plano.via === "cliente" ? "" : " Dia de vencimento acima de 28 entra como 28, que é o limite da conta recorrente."}
                </p>
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" className="h-11 rounded-xl" disabled={gravar.isPending} onClick={aoFechar}>Agora não</Button>
                <Button className="h-11 rounded-xl" disabled={gravar.isPending}
                  onClick={() => fazer(plano.via === "cliente" && cliente
                    ? { tipo: "mensalidade_do_cliente", clienteId: cliente.id, valor: plano.valor, dia: plano.dia, inicio: plano.inicio, manterInicio: !!cliente.contract_date }
                    : { tipo: "criar_recorrente", descricao: `Mensalidade, ${contrato.title.replace(/^contrato\s*-?\s*/i, "") || "contrato"}`, valor: plano.valor, dia: plano.dia, inicio: plano.inicio, fim: plano.fim })}>
                  {gravar.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Wallet className="mr-1.5 h-4 w-4" />} Criar mensalidade no Caixa
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
