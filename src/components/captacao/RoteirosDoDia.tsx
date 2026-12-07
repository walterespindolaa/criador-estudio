import { useState, type ReactNode } from "react";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { GripVertical, Plus, Trash2, Play, Copy, Pencil, Check, Loader2, CalendarArrowUp, CalendarPlus, MoreHorizontal } from "lucide-react";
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
  destinos, onMover, onMoverParaNovaData, infoBarra, itensMenuDia, tourMenuDia,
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
  /** Texto curto à esquerda da barra do dia (cliente, cidade, horário). */
  infoBarra?: ReactNode;
  /** Itens do menu "•••" do dia (concluída, virar post), além do "Levar não gravados". */
  itensMenuDia?: ReactNode;
  /** data-tour do menu do dia (o tour aponta pra concluída e virar post ali). */
  tourMenuDia?: string;
}) {
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const copiar = (s: CaptureScript) => { void navigator.clipboard.writeText(s.content || ""); toast.success("Roteiro copiado."); };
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

  /* LINHAS COMPACTAS (Gabriela, 07/12/2026: "muito confuso, uma caixa em
     cima da outra"; mockup aprovado pelo Walter no mesmo dia). Antes eram três
     caixas (o dia, o cliente, "Roteiros desta gravação") e um cartão por
     roteiro com o texto aberto e quatro botões. Agora a barra do dia junta as
     ações desta gravação, e cada roteiro é uma linha: check, título, uma ou
     duas linhas do texto, Teleprompter à mão e o resto no menu. Tocar abre o
     texto inteiro. Nenhuma ação saiu: Copiar, Editar, Mover e Excluir moram no
     "•••". */
  return (
    <div data-tour="cap-roteiro">
      <div className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-muted/20 border-b border-border">
        <span className="min-w-0 flex-1 truncate text-[0.75rem] font-body text-muted-foreground">
          {roteiros.length > 0 && <span className="font-semibold text-foreground">{gravados}/{roteiros.length} gravados</span>}
          {roteiros.length > 0 && infoBarra ? <span className="hidden sm:inline"> · </span> : null}
          {infoBarra && <span className={cn(roteiros.length > 0 && "hidden sm:inline")}>{infoBarra}</span>}
        </span>
        {acaoExtra}
        <Button size="sm" variant="outline" onClick={onAdicionar} disabled={salvando}
          className="rounded-xl h-8 hidden sm:inline-flex" title="Adiciona mais um vídeo pra gravar neste dia">
          {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><Plus className="h-3.5 w-3.5 mr-1" /> Roteiro</>}
        </Button>
        {(itensMenuDia || (temDestinos && pendentes.length > 0 && proxima)) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" data-tour={tourMenuDia} aria-label="Mais ações desta gravação"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              {itensMenuDia}
              {temDestinos && pendentes.length > 0 && proxima && (
                <DropdownMenuItem onClick={async () => {
                  const ok = await confirmar({
                    titulo: `Levar ${pendentes.length === 1 ? "o roteiro não gravado" : `os ${pendentes.length} roteiros não gravados`} pra ${proxima.rotulo}?`,
                    descricao: "Eles saem deste dia e entram no fim da lista da próxima gravação, com cenas, referência e aprovação do cliente. Os já gravados ficam aqui.",
                    acao: "Levar",
                  });
                  if (ok) onMover!(pendentes.map((x) => x.id), proxima.id);
                }}>
                  <CalendarArrowUp className="h-3.5 w-3.5 mr-2" /> Levar não gravados pra {proxima.rotulo}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {roteiros.length === 0 ? (
        <p className="px-3 sm:px-4 py-3 text-[0.75rem] font-body text-muted-foreground">
          Nenhum roteiro neste dia ainda. Adicione um por vídeo que vai ser gravado: cada um com cenas, direção e referência.
        </p>
      ) : (
        <DragDropContext onDragEnd={arrastou}>
          <Droppable droppableId="roteiros-do-dia">
            {(drop) => (
              <div ref={drop.innerRef} {...drop.droppableProps} className="divide-y divide-border/60">
                {roteiros.map((s, i) => {
                  const cenas = cenasDe(s);
                  const previa = (cenas[0]?.fala || s.content || "").replace(/\s+/g, " ").trim();
                  const inteiro = (s.content || "").trim();
                  const aberto = abertoId === s.id;
                  const formato = s.format ? s.format.charAt(0).toUpperCase() + s.format.slice(1) : null;
                  const detalhe = [formato, cenas.length > 0 ? `${cenas.length} ${cenas.length === 1 ? "cena" : "cenas"}` : null].filter(Boolean).join(" · ");
                  return (
                    <Draggable key={s.id} draggableId={s.id} index={i}>
                      {(drag, snap) => (
                        <div ref={drag.innerRef} {...drag.draggableProps}
                          className={cn("flex items-start gap-1.5 sm:gap-2 px-2 sm:px-4 py-2.5 bg-card",
                            aberto && "bg-muted/30", snap.isDragging && "shadow-lg ring-2 ring-primary/40 rounded-xl")}>
                          <span {...drag.dragHandleProps}
                            className="mt-1 grid h-7 w-5 sm:w-6 shrink-0 place-items-center text-muted-foreground/40 hover:text-foreground cursor-grab active:cursor-grabbing"
                            aria-label="Mudar a ordem de gravação">
                            <GripVertical className="h-4 w-4" />
                          </span>
                          <button type="button" onClick={() => onToggleGravado(s)}
                            aria-label={s.done ? "Marcar como não gravado" : "Marcar como gravado"}
                            title={s.done ? "Gravado. Toque pra desmarcar." : "Marcar como gravado"}
                            className={cn("mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-colors",
                              s.done ? "bg-[hsl(var(--cria-verde))] border-[hsl(var(--cria-verde))] text-white" : "border-border text-transparent hover:border-[hsl(var(--cria-verde))] hover:text-[hsl(var(--cria-verde))]")}>
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          </button>

                          <div className="min-w-0 flex-1">
                            <button type="button" onClick={() => setAbertoId(aberto ? null : s.id)} aria-expanded={aberto}
                              className="block w-full text-left py-0.5">
                              <span className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[0.75rem] font-display font-extrabold text-primary tabular-nums shrink-0">{i + 1}</span>
                                <span className={cn("text-[0.84375rem] font-display font-bold truncate", s.done ? "text-muted-foreground line-through" : "text-foreground")}>
                                  {s.title?.trim() || `Vídeo ${i + 1}`}
                                </span>
                                {detalhe && <span className="hidden sm:inline shrink-0 text-[0.6875rem] font-body font-semibold text-muted-foreground">· {detalhe}</span>}
                              </span>
                              {(aberto ? inteiro : previa) && (
                                <span className={cn("mt-0.5 block text-[0.75rem] font-body text-muted-foreground leading-relaxed", aberto ? "whitespace-pre-wrap break-words" : "line-clamp-2")}>
                                  {aberto ? inteiro : previa}
                                </span>
                              )}
                            </button>
                            {aberto && (
                              <>
                                {detalhe && <p className="sm:hidden mt-1 text-[0.6875rem] font-body font-semibold text-muted-foreground">{detalhe}</p>}
                                <ListaReferencias valor={s.reference_url} className="mt-2" />
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  <Button size="sm" variant="outline" className="rounded-lg h-8" onClick={() => copiar(s)}>
                                    <Copy className="h-3 w-3 mr-1" /> Copiar
                                  </Button>
                                  <Button size="sm" variant="outline" className="rounded-lg h-8" onClick={() => onEditar(s)}>
                                    <Pencil className="h-3 w-3 mr-1" /> Editar
                                  </Button>
                                </div>
                              </>
                            )}
                            {!aberto && <ListaReferencias valor={s.reference_url} compacto className="mt-1" />}
                          </div>

                          <Button size="sm" data-tour={i === 0 ? "cap-teleprompter" : undefined} onClick={() => onTeleprompter(s)}
                            className="rounded-full sm:rounded-lg h-8 w-8 sm:w-auto p-0 sm:px-3 shrink-0"
                            aria-label="Teleprompter" title="Abre este roteiro no teleprompter">
                            <Play className="h-3.5 w-3.5 sm:mr-1" /><span className="hidden sm:inline">Teleprompter</span>
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button type="button" aria-label="Mais ações do roteiro"
                                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              <DropdownMenuItem onClick={() => copiar(s)}><Copy className="h-3.5 w-3.5 mr-2" /> Copiar texto</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => onEditar(s)}><Pencil className="h-3.5 w-3.5 mr-2" /> Editar</DropdownMenuItem>
                              {podeMover && <DropdownMenuSeparator />}
                              {temDestinos && (
                                <>
                                  <DropdownMenuLabel className="text-xs">Mover pra gravação de</DropdownMenuLabel>
                                  {destinos!.map((d) => (
                                    <DropdownMenuItem key={d.id} onClick={() => onMover!([s.id], d.id)}>
                                      <CalendarArrowUp className="h-3.5 w-3.5 mr-2" /> {d.rotulo}
                                    </DropdownMenuItem>
                                  ))}
                                </>
                              )}
                              {onMoverParaNovaData && (
                                <DropdownMenuItem onClick={() => setNovaData({ ids: [s.id], data: "", hora: "" })}>
                                  <CalendarPlus className="h-3.5 w-3.5 mr-2" /> {temDestinos ? "Outra data..." : "Mover pra outra data..."}
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={async () => {
                                const ok = await confirmar({
                                  titulo: "Excluir este roteiro?",
                                  descricao: `"${s.title?.trim() || "Roteiro"}" sai deste dia de gravação. Não dá pra desfazer.`,
                                  acao: "Excluir",
                                });
                                if (ok) onExcluir(s);
                              }}>
                                <Trash2 className="h-3.5 w-3.5 mr-2" /> Excluir
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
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
      {/* No celular o "+ Roteiro" da barra não cabe: vira a última linha da lista. */}
      <button type="button" onClick={onAdicionar} disabled={salvando}
        className="sm:hidden w-full border-t border-border/60 px-4 py-3 text-left text-[0.8125rem] font-body font-bold text-primary inline-flex items-center gap-1.5">
        <Plus className="h-3.5 w-3.5" /> Roteiro neste dia
      </button>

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
