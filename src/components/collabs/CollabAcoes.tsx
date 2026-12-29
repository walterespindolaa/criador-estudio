import type { ReactNode } from "react";
import { Archive, ArchiveRestore, Check, ExternalLink, FolderOpen, Pencil, Trash2, Wallet } from "lucide-react";
import { COLLAB_STATUSES, COLLAB_STATUS_LABEL, type CollabStatus, type CollabWithDeliverables } from "@/hooks/useCollabs";
import { useIsMobile } from "@/hooks/use-mobile";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { brlReais } from "@/lib/money";
import { isRefLink, parseRefLinks, refLinkHref, refLinkLabel } from "@/lib/refLinks";
import { cn } from "@/lib/utils";
import { STATUS_PILULA, dataCurta } from "./collabsVisual";

/* FOLHA DE AÇÕES DA COLLAB (Walter, 29/12/2026: "mais utilizável"). No celular
   arrastar a pasta entre colunas não funciona com o dedo (a coluna ocupa a tela
   inteira), e a lista tinha três ícones de 28px. Agora os três pontinhos abrem
   esta folha, igual ao menu de um post no Instagram: a etapa muda em um toque e
   as outras ações ficam embaixo, todas com 48px de altura. */

/** Folha que sobe no celular e janela no meio no computador. */
export function FolhaOuJanela({ aberta, onFechar, titulo, children }: {
  aberta: boolean; onFechar: () => void; titulo: string; children: ReactNode;
}) {
  const isMobile = useIsMobile();
  if (isMobile) {
    return (
      <Sheet open={aberta} onOpenChange={(o) => { if (!o) onFechar(); }}>
        <SheetContent side="bottom" className="max-h-[88dvh] overflow-y-auto rounded-t-[26px] p-0 gap-0 bg-card">
          <SheetTitle className="sr-only">{titulo}</SheetTitle>
          <div className="px-4 pt-5 pb-[max(16px,env(safe-area-inset-bottom))]">{children}</div>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={aberta} onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="max-w-sm max-h-[88vh] overflow-y-auto rounded-[22px] p-5">
        <DialogTitle className="sr-only">{titulo}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function Linha({ onClick, icone, children, perigo, href }: {
  onClick?: () => void; icone: ReactNode; children: ReactNode; perigo?: boolean; href?: string;
}) {
  const cls = cn("flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-[0.875rem] font-body font-bold transition-colors hover:bg-muted",
    perigo ? "text-[#D93A12]" : "text-foreground");
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={cls}>{icone}<span className="min-w-0 flex-1 truncate">{children}</span></a>;
  return <button type="button" onClick={onClick} className={cls}>{icone}<span className="min-w-0 flex-1 truncate">{children}</span></button>;
}

export function CollabAcoes({ collab, onFechar, onMover, onAbrir, onEditar, onArquivar, onExcluir }: {
  collab: CollabWithDeliverables | null;
  onFechar: () => void;
  onMover: (c: CollabWithDeliverables, para: CollabStatus) => void;
  onAbrir: (c: CollabWithDeliverables) => void;
  onEditar: (c: CollabWithDeliverables) => void;
  onArquivar: (c: CollabWithDeliverables) => void;
  onExcluir: (c: CollabWithDeliverables) => void;
}) {
  const c = collab;
  const links = c ? parseRefLinks(c.briefing_url).filter(isRefLink) : [];
  const fazer = (f: (c: CollabWithDeliverables) => void) => () => { if (c) { onFechar(); f(c); } };
  return (
    <FolhaOuJanela aberta={!!c} onFechar={onFechar} titulo={c ? `Ações de ${c.brand}` : "Ações"}>
      {c && (
        <>
          <p className="pr-10 font-display text-[1.125rem] font-extrabold leading-tight text-foreground break-words">{c.brand}</p>
          <p className="mt-0.5 text-[0.8125rem] font-body text-muted-foreground tabular-nums">
            {c.value != null ? brlReais(c.value) : "cachê a definir"}{c.deadline ? ` · prazo ${dataCurta(c.deadline)}` : ""}
          </p>

          <p className="mt-4 mb-1.5 text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground">Mover pra</p>
          <div className="grid gap-1.5">
            {COLLAB_STATUSES.map((s) => {
              const atual = s === c.status;
              return (
                <button key={s} type="button" disabled={atual} aria-pressed={atual}
                  onClick={() => { onFechar(); onMover(c, s); }}
                  className={cn("flex min-h-12 w-full items-center gap-3 rounded-2xl border px-3 text-left text-[0.875rem] font-body font-extrabold text-[#1d1b18] transition-transform active:scale-[0.99]",
                    atual ? "border-foreground" : "border-transparent")}
                  style={{ background: STATUS_PILULA[s] }}>
                  {s === "pago" ? <Wallet className="h-4 w-4 shrink-0" /> : <span className="h-4 w-4 shrink-0" />}
                  <span className="flex-1">{s === "pago" ? "Pago (marcar como recebido)" : COLLAB_STATUS_LABEL[s]}</span>
                  {atual && <span className="inline-flex items-center gap-1 text-[0.6875rem] font-bold"><Check className="h-3.5 w-3.5" /> está aqui</span>}
                </button>
              );
            })}
          </div>

          <div className="mt-3 border-t border-border pt-2">
            <Linha onClick={fazer(onAbrir)} icone={<FolderOpen className="h-4 w-4 shrink-0" />}>Abrir contrato e entregáveis</Linha>
            <Linha onClick={fazer(onEditar)} icone={<Pencil className="h-4 w-4 shrink-0" />}>Editar dados</Linha>
            {links.map((l, i) => (
              <Linha key={l + i} href={refLinkHref(l)} onClick={onFechar} icone={<ExternalLink className="h-4 w-4 shrink-0" />}>
                {links.length > 1 ? `Briefing ${i + 1}: ` : "Briefing: "}{refLinkLabel(l, 28)}
              </Linha>
            ))}
            <Linha onClick={fazer(onArquivar)} icone={c.archived ? <ArchiveRestore className="h-4 w-4 shrink-0" /> : <Archive className="h-4 w-4 shrink-0" />}>
              {c.archived ? "Voltar pro funil" : "Arquivar"}
            </Linha>
            <Linha perigo onClick={fazer(onExcluir)} icone={<Trash2 className="h-4 w-4 shrink-0" />}>Excluir</Linha>
          </div>
        </>
      )}
    </FolhaOuJanela>
  );
}
