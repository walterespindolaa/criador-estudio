/* UM CONTRATO ABERTO, POR DENTRO DO APP (Walter, 29/12/2026).
   Serve aos dois lados: quem emitiu copia o link, baixa ou cancela; quem
   recebeu lê e aceita (ou recusa) com nome e documento. Popup central, igual
   aos outros do Cria. */
import { useRef, useState } from "react";
import { Ban, Check, Download, FileSignature, Link2, Loader2, PencilLine, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErroAoCarregar } from "@/components/shared/ErroAoCarregar";
import { confirmar, perguntar } from "@/components/shared/Confirm";
import { ContratoDocumento } from "@/components/contratos/ContratoDocumento";
import { AssinarForm } from "@/components/contratos/AssinarForm";
import { SeloStatusContrato } from "@/components/contratos/SeloStatusContrato";
import { linkDoContrato, useCancelarContrato, useContrato, useResponderContrato } from "@/hooks/useContratos";
import { LARGURA_A4, usePdfExport } from "@/hooks/usePdfExport";
import { compartilharLink } from "@/lib/copiarECompartilhar";
import { AVISO_MODELO } from "@/lib/contratoPrestador";
import { QUEM_ACEITA_PELA_AGENCIA, type StatusContrato } from "@/lib/contratoModelos";

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "contrato";

export function ContratoAbertoDialog({ id, aoFechar, aoEditar }: {
  id: string | null;
  aoFechar: () => void;
  /** Rascunho: volta pro editor. */
  aoEditar?: (id: string) => void;
}) {
  const q = useContrato(id);
  const responder = useResponderContrato();
  const cancelar = useCancelarContrato();
  const { exportPdf } = usePdfExport();
  const folhaRef = useRef<HTMLDivElement>(null);
  const [assinando, setAssinando] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const c = q.data;
  const status = (c?.status ?? "rascunho") as StatusContrato;

  const baixar = async () => {
    if (!c) return;
    setBaixando(true);
    try {
      await exportPdf(folhaRef, `contrato-${slug(c.contraparte_nome || c.titulo)}`, { larguraFixa: LARGURA_A4, margemFolhaMm: 14 });
    } catch {
      toast.error("Não consegui gerar o PDF. Tente de novo.");
    } finally { setBaixando(false); }
  };

  const compartilhar = async () => {
    if (!c?.token) return;
    const r = await compartilharLink({ titulo: c.titulo, texto: "Segue o contrato pra você ler e aceitar:", url: linkDoContrato(c.token) });
    if (r === "copiou") toast.success("Link copiado. É só colar na conversa.");
    if (r === "falhou") toast.error("Não consegui copiar o link.");
  };

  const assinaturas = c ? {
    emissor: c.emissor?.em ? c.emissor : null,
    aceite: c.aceite,
    emissorPapel: c.emissor_papel,
    hash: c.enviado_em ? c.conteudo_hash : null,
  } : null;

  return (
    <Dialog open={!!id} onOpenChange={(o) => { if (!o) { setAssinando(false); aoFechar(); } }}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-10 font-display text-left">
            <FileSignature className="h-5 w-5 shrink-0 text-primary" />
            <span className="min-w-0 break-words">Contrato</span>
            {c && <SeloStatusContrato status={status} />}
          </DialogTitle>
          <DialogDescription className="text-left text-sm">
            {c ? `Com ${c.eu_sou === "emissor" ? c.contraparte_nome : (c.emissor?.nome ?? "quem enviou")}.` : "Carregando o contrato."}
          </DialogDescription>
        </DialogHeader>

        {q.isLoading ? (
          <div className="h-48 animate-pulse rounded-2xl bg-muted" />
        ) : q.isError ? (
          <ErroAoCarregar oQue="o contrato" aoTentarDeNovo={() => void q.refetch()} tentando={q.isFetching} />
        ) : !c ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Contrato não encontrado. Ele pode ter sido cancelado ou você não tem acesso.
          </p>
        ) : (
          <div className="space-y-4">
            {status === "recusado" && c.recusa_motivo && (
              <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-foreground">
                <strong>Motivo da recusa:</strong> {c.recusa_motivo}
              </p>
            )}
            {status === "expirado" && (
              <p className="rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground">
                O prazo de 30 dias pra aceitar passou. Cancele este e envie de novo.
              </p>
            )}

            <div className="overflow-hidden rounded-2xl border border-border bg-white">
              <div className="max-h-[52dvh] overflow-y-auto">
                <ContratoDocumento doc={c.documento} {...assinaturas} />
              </div>
            </div>

            {/* Contrato de peça esperando a agência: diz quem pode aceitar
                (Walter, 29/12/2026: "a dona e quem ela disponibilizar no acesso"). */}
            {c.origem === "demanda" && c.emissor_papel === "contratado" && (status === "enviado" || status === "visto") && (
              <p className="rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-xs leading-snug text-foreground">
                {c.respondo_pela_agencia ? "Você aceita em nome da agência, e o aceite fica registrado com o seu nome. " : ""}
                {QUEM_ACEITA_PELA_AGENCIA}
              </p>
            )}

            {c.posso_responder && !assinando && (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button className="h-11 flex-1 rounded-xl" onClick={() => setAssinando(true)}>
                  <Check className="mr-1.5 h-4 w-4" /> Aceitar o contrato
                </Button>
                <Button variant="outline" className="h-11 rounded-xl" disabled={responder.isPending}
                  onClick={async () => {
                    const motivo = await perguntar({ titulo: "Recusar o contrato?", descricao: "Diga o que não fechou, pra quem enviou poder ajustar e mandar outro.", placeholder: "Ex.: o prazo ficou curto", acao: "Recusar" });
                    if (motivo == null) return;
                    await responder.mutateAsync({ id: c.id, aceita: false, motivo });
                    toast.success("Recusa registrada. Quem enviou foi avisado.");
                  }}>
                  <X className="mr-1.5 h-4 w-4" /> Recusar
                </Button>
              </div>
            )}

            {c.posso_responder && assinando && (
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="mb-3 font-display text-sm font-bold text-foreground">Assinar o aceite</p>
                <AssinarForm
                  rotuloBotao="Aceitar e assinar"
                  declaracao="Li o contrato inteiro e aceito o que está combinado nele."
                  enviando={responder.isPending}
                  aoCancelar={() => setAssinando(false)}
                  aoAssinar={async (v) => {
                    await responder.mutateAsync({ id: c.id, aceita: true, nome: v.nome, documento: v.documento });
                    setAssinando(false);
                    toast.success("Contrato aceito. Os dois lados ficam com o registro.");
                  }}
                />
              </div>
            )}

            {!assinando && (
              <div className="flex flex-wrap gap-2">
                {c.eu_sou === "emissor" && status === "rascunho" && aoEditar && c.id && (
                  <Button className="h-11 rounded-xl" onClick={() => aoEditar(c.id!)}>
                    <PencilLine className="mr-1.5 h-4 w-4" /> Continuar e enviar
                  </Button>
                )}
                {c.token && (status === "enviado" || status === "visto") && (
                  <Button className="h-11 rounded-xl" onClick={() => void compartilhar()}>
                    <Link2 className="mr-1.5 h-4 w-4" /> Mandar o link
                  </Button>
                )}
                <Button variant="outline" className="h-11 rounded-xl" disabled={baixando} onClick={() => void baixar()}>
                  {baixando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />} Baixar PDF
                </Button>
                {c.eu_sou === "emissor" && ["rascunho", "enviado", "visto", "expirado"].includes(status) && c.id && (
                  <Button variant="ghost" className="h-11 rounded-xl text-destructive hover:text-destructive" disabled={cancelar.isPending}
                    onClick={async () => {
                      if (!(await confirmar({ titulo: "Cancelar este contrato?", descricao: "Quem recebeu não consegue mais aceitar. Pra mudar o combinado, emita outro.", acao: "Cancelar contrato", cancelar: "Voltar", destrutivo: true }))) return;
                      await cancelar.mutateAsync(c.id!);
                    }}>
                    <Ban className="mr-1.5 h-4 w-4" /> Cancelar
                  </Button>
                )}
              </div>
            )}

            {status === "aceito" && (
              <p className="text-xs leading-snug text-muted-foreground">
                Contrato aceito não muda mais. Se o combinado mudar, emita um novo: ele passa a valer no lugar deste.
              </p>
            )}
            <p className="text-xs leading-snug text-muted-foreground">{AVISO_MODELO}</p>

            {/* Cópia em folha A4, fora da tela: é ela que vira o PDF. */}
            <div aria-hidden style={{ position: "fixed", left: -99999, top: 0, pointerEvents: "none" }}>
              <ContratoDocumento ref={folhaRef} folha doc={c.documento} {...assinaturas} />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
