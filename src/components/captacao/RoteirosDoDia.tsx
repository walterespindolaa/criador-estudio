import { useState, type ReactNode } from "react";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { GripVertical, Plus, Trash2, Play, Copy, Pencil, FileText, Check, Loader2, CalendarArrowUp } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { hojeBR } from "@/lib/date-br";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { confirmar } from "@/components/shared/Confirm";
import { cenasDe, type CaptureScript } from "@/hooks/useCaptureScripts";
import { ListaReferencias } from "@/components/captacao/Referencias";

/* ═══════════════════════════════════════════════════════════════════════════
   OS ROTEIROS DE UM DIA DE GRAVAÇÃO

   O modelo antigo tinha UM campo de roteiro por captação. Quem grava cinco
   vídeos numa tarde não tinha onde colocar os outros quatro, e o texto escrito
   ali não podia ser reordenado, marcado como gravado nem excluído.

   Aqui o dia tem uma LISTA: cada vídeo é um card com número, título, cenas,
   referência e as ações que importam na hora da gravação (teleprompter,
   copiar, editar, marcar gravado, excluir). O "+" adiciona mais um, e arrastar
   define a ordem em que vão ser gravados.
   ═══════════════════════════════════════════════════════════════════════════ */

export function RoteirosDoDia({
  roteiros, onAdicionar, onEditar, onExcluir, onToggleGravado, onReordenar, onTeleprompter, salvando, acaoExtra,
  destinos, onMover, onMoverParaNovaData,
}: {
  roteiros: CaptureScript[];
  onAdicionar: () => void;
  onEditar: (s: CaptureScript) => void;
  onExcluir: (s: CaptureScript) => void;
  onToggleGravado: (s: CaptureScript) => void;
  onReordenar: (ids: string[]) => void;
  onTeleprompter: (s: CaptureScript) => void;
  salvando?: boolean;
  /* Ação a mais no CABEÇALHO da lista, ao lado de "Adicionar roteiro"
     (Gabriela, 23/09/2026: "não gostei aqui embaixo"). O "Enviar esta gravação"
     tinha nascido solto no rodapé, depois do último card e antes das Tomadas,
     como se fosse de outra seção. As ações desta lista moram no topo dela. */
  acaoExtra?: ReactNode;
  /* MOVER PRA OUTRA GRAVAÇÃO (Walter, 22/10/2026: "não consegui gravar e
     queria jogar pra próxima captação"). As próximas gravações AGENDADAS do
     mesmo cliente, da mais perto pra mais longe. Vazio = não aparece. */
  destinos?: { id: string; rotulo: string }[];
  onMover?: (ids: string[], destinoId: string) => void;
  /* OUTRA DATA (Walter, 28/10/2026: "não consigo mover esses roteiros pra
     outra data"). O Mover só aparecia quando já existia OUTRA gravação
     agendada do mesmo cliente; sem ela, o botão sumia. Agora sempre dá pra
     escolher um dia novo: nasce uma gravação desse cliente nesse dia e os
     roteiros vão pra ela. */
  onMoverParaNovaData?: (ids: string[], data: string, hora: string | null) => Promise<void> | void;
}) {
  const [novaData, setNovaData] = useState<{ ids: string[]; data: string; hora: string } | null>(null);
  const [movendo, setMovendo] = useState(false);
  const arrastou = (r: DropResult) => {
    if (!r.destination || r.destination.index === r.source.index) return;
    const ids = roteiros.map((s) => s.id);
    const [m] = ids.splice(r.source.index, 1);
    ids.splice(r.destination.index, 0, m);
    onReordenar(ids);
  };

  const gravados = roteiros.filter((s) => s.done).length;
  const pendentes = roteiros.filter((s) => !s.done);
  const temDestinos = !!onMover && (destinos?.length ?? 0) > 0;
  const podeMover = temDestinos || !!onMoverParaNovaData;
  const proxima = destinos?.[0];

  return (
    <div data-tour="cap-roteiro" className="mt-3 rounded-xl border border-border bg-muted/20 p-3">
      <div className="flex items-center gap-2 flex-wrap">
        <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="text-xs font-body font-semibold text-foreground">
          Roteiros desta gravação {roteiros.length > 0 && <span className="text-muted-foreground">({gravados}/{roteiros.length} gravados)</span>}
        </span>
        <div className="ml-auto flex items-center gap-2 flex-wrap justify-end">
          {temDestinos && pendentes.length > 0 && proxima && (
            <Button size="sm" variant="outline" className="rounded-xl h-8"
              title="Leva os roteiros que ainda não foram gravados pra próxima gravação deste cliente"
              onClick={async () => {
                const ok = await confirmar({
                  titulo: `Levar ${pendentes.length === 1 ? "o roteiro não gravado" : `os ${pendentes.length} roteiros não gravados`} pra ${proxima.rotulo}?`,
                  descricao: "Eles saem deste dia e entram no fim da lista da próxima gravação, com cenas, referência e aprovação do cliente. Os já gravados ficam aqui.",
                  acao: "Levar",
                });
                if (ok) onMover!(pendentes.map((x) => x.id), proxima.id);
              }}>
              <CalendarArrowUp className="h-3.5 w-3.5 mr-1" /> Levar não gravados pra {proxima.rotulo}
            </Button>
          )}
          {acaoExtra}
          <Button aria-label="Adiciona mais um vídeo pra gravar neste dia" size="sm" variant="outline" onClick={onAdicionar} disabled={salvando}
            className="rounded-xl h-8" title="Adiciona mais um vídeo pra gravar neste dia">
            {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><Plus className="h-3.5 w-3.5 mr-1" /> Adicionar roteiro</>}
          </Button>
        </div>
      </div>

      {roteiros.length === 0 ? (
        <p className="mt-2 text-[0.75rem] font-body text-muted-foreground">
          Nenhum roteiro neste dia ainda. Adicione um por vídeo que vai ser gravado: cada um com cenas, direção e referência.
        </p>
      ) : (
        <DragDropContext onDragEnd={arrastou}>
          <Droppable droppableId="roteiros-do-dia">
            {(drop) => (
              <div ref={drop.innerRef} {...drop.droppableProps} className="mt-2.5 space-y-2">
                {roteiros.map((s, i) => {
                  const cenas = cenasDe(s);
                  const previa = (cenas[0]?.fala || s.content || "").replace(/\s+/g, " ").trim();
                  return (
                    <Draggable key={s.id} draggableId={s.id} index={i}>
                      {(drag, snap) => (
                        <div ref={drag.innerRef} {...drag.draggableProps}
                          className={cn("rounded-xl border border-border bg-card p-2.5", snap.isDragging && "shadow-lg ring-2 ring-primary/40")}>
                          <div className="flex items-start gap-2">
                            <span {...drag.dragHandleProps}
                              className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground/50 hover:text-foreground cursor-grab active:cursor-grabbing"
                              aria-label="Mudar a ordem de gravação">
                              <GripVertical className="h-4 w-4" />
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[0.6875rem] font-display font-extrabold text-primary">{i + 1}</span>
                                <span className={cn("text-[0.8125rem] font-display font-bold truncate", s.done ? "text-muted-foreground line-through" : "text-foreground")}>
                                  {s.title?.trim() || `Vídeo ${i + 1}`}
                                </span>
                                {cenas.length > 0 && (
                                  <span className="shrink-0 text-[0.6875rem] font-body font-semibold px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground">
                                    {cenas.length} {cenas.length === 1 ? "cena" : "cenas"}
                                  </span>
                                )}
                                {s.format && (
                                  <span className="shrink-0 text-[0.6875rem] font-body font-semibold px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground capitalize">{s.format}</span>
                                )}
                                <ListaReferencias valor={s.reference_url} compacto />
                              </div>
                              {previa && <p className="mt-1 text-[0.75rem] font-body text-muted-foreground line-clamp-2 leading-relaxed">{previa}</p>}
                              <ListaReferencias valor={s.reference_url} className="mt-2" />

                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                <Button size="sm" data-tour="cap-teleprompter" onClick={() => onTeleprompter(s)} className="rounded-lg h-8"
                                  title="Abre este roteiro no teleprompter">
                                  <Play className="h-3 w-3 mr-1" /> Teleprompter
                                </Button>
                                <Button size="sm" variant="outline" className="rounded-lg h-8"
                                  onClick={() => { void navigator.clipboard.writeText(s.content || ""); toast.success("Roteiro copiado."); }}>
                                  <Copy className="h-3 w-3 mr-1" /> Copiar
                                </Button>
                                <Button size="sm" variant="ghost" className="rounded-lg h-8" onClick={() => onEditar(s)}>
                                  <Pencil className="h-3 w-3 mr-1" /> Editar
                                </Button>
                                {podeMover && (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button size="sm" variant="ghost" className="rounded-lg h-8" title="Mover este roteiro pra outra gravação">
                                        <CalendarArrowUp className="h-3 w-3 mr-1" /> Mover
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="start">
                                      {temDestinos && (
                                        <>
                                          <DropdownMenuLabel className="text-xs">Mover pra gravação de</DropdownMenuLabel>
                                          {destinos!.map((d) => (
                                            <DropdownMenuItem key={d.id} onClick={() => onMover!([s.id], d.id)}>{d.rotulo}</DropdownMenuItem>
                                          ))}
                                        </>
                                      )}
                                      {onMoverParaNovaData && (
                                        <>
                                          {temDestinos && <DropdownMenuSeparator />}
                                          <DropdownMenuItem onClick={() => setNovaData({ ids: [s.id], data: "", hora: "" })}>
                                            Outra data...
                                          </DropdownMenuItem>
                                        </>
                                      )}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                )}
                              </div>
                            </div>

                            {/* Check de gravado + excluir: as duas ações que sumiram no
                                modelo antigo e obrigavam a caçar dentro de um modal. */}
                            <div className="flex flex-col items-center gap-1 shrink-0">
                              <button type="button" onClick={() => onToggleGravado(s)}
                                aria-label={s.done ? "Marcar como não gravado" : "Marcar como gravado"}
                                title={s.done ? "Gravado. Clique pra desmarcar." : "Marcar como gravado"}
                                className={cn("grid h-7 w-7 place-items-center rounded-lg border transition-colors",
                                  s.done ? "bg-emerald-500 border-emerald-500 text-white" : "border-border text-muted-foreground/60 hover:border-emerald-500 hover:text-emerald-600")}>
                                <Check className="h-3.5 w-3.5" strokeWidth={3} />
                              </button>
                              <button type="button" aria-label="Excluir roteiro" title="Excluir roteiro"
                                onClick={async () => {
                                  const ok = await confirmar({
                                    titulo: "Excluir este roteiro?",
                                    descricao: `"${s.title?.trim() || "Roteiro"}" sai deste dia de gravação. Não dá pra desfazer.`,
                                    acao: "Excluir",
                                  });
                                  if (ok) onExcluir(s);
                                }}
                                className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground/50 hover:text-destructive hover:bg-destructive/5 transition-colors">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </Draggable>
                  );
                })}
                {drop.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>
      )}

      <Dialog open={!!novaData} onOpenChange={(o) => { if (!o && !movendo) setNovaData(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display">Mover pra outra data</DialogTitle>
            <DialogDescription className="font-body text-[0.8125rem]">
              Cria uma gravação deste cliente no dia escolhido e leva o roteiro pra ela, com cenas, referência e aprovação.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[0.75rem] font-body text-muted-foreground">Dia
              <Input type="date" min={hojeBR()} value={novaData?.data ?? ""} className="mt-1 h-10 rounded-xl"
                onChange={(e) => setNovaData((v) => (v ? { ...v, data: e.target.value } : v))} />
            </label>
            <label className="text-[0.75rem] font-body text-muted-foreground">Horário (opcional)
              <Input type="time" value={novaData?.hora ?? ""} className="mt-1 h-10 rounded-xl"
                onChange={(e) => setNovaData((v) => (v ? { ...v, hora: e.target.value } : v))} />
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" disabled={movendo} onClick={() => setNovaData(null)}>Cancelar</Button>
            <Button disabled={movendo || !novaData?.data} onClick={async () => {
              if (!novaData?.data || !onMoverParaNovaData) return;
              setMovendo(true);
              try { await onMoverParaNovaData(novaData.ids, novaData.data, novaData.hora || null); setNovaData(null); }
              finally { setMovendo(false); }
            }}>
              {movendo ? <Loader2 className="h-4 w-4 animate-spin" /> : "Mover"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
