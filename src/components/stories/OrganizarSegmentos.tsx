import { useState } from "react";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, RotateCcw, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Segmento } from "@/modules/figurinhas/nichos/catalogo";
import { moverSegmento } from "@/modules/figurinhas/nichos/preferencias";
import type { PrefsNichoApi } from "@/hooks/usePrefsNicho";

/* ORGANIZAR OS SEGMENTOS (Walter, 31/12/2026: "pode ajustar a ordem das páginas",
   fixar e esconder o que não usa). Mesmo desenho do "Editar atalhos" do menu: alça pra
   arrastar e setas de subir e descer pra quem não arrasta ou usa leitor de tela.
   Fixado fica sempre na frente. Cada mudança já vale e já é guardada.
   Carregado só quando a pessoa abre "Organizar": o arrasto (@hello-pangea/dnd, que o
   projeto já tem) não precisa pesar pra quem só escolhe figurinha. */
const BOTAO = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground active:bg-muted disabled:opacity-30 transition-colors";

export default function OrganizarSegmentos({ ordem, api, quantos }: { ordem: Segmento[]; api: PrefsNichoApi; quantos: (seg: string) => number }) {
  const { prefs } = api;
  const [aviso, setAviso] = useState("");
  const ids = ordem.map((s) => s.id), nFixos = ordem.filter((s) => prefs.fixos.includes(s.id)).length;
  const mover = (de: number, para: number) => {
    const nova = moverSegmento(ids, de, para, nFixos);
    if (nova === ids) return;
    api.ordenar(nova);
    setAviso(`${ordem[de]!.nome} agora é o ${nova.indexOf(ids[de]!) + 1}º.`);
  };
  const aoSoltar = (r: DropResult) => { if (r.destination) mover(r.source.index, r.destination.index); };
  const mexeu = prefs.ordem.length > 0 || prefs.fixos.length > 0 || prefs.ocultos.length > 0;

  return (
    <div>
      <p className="mb-2 text-[0.8125rem] text-muted-foreground">Segure a alça e arraste, ou use as setas. A estrela fixa na frente; o olho esconde o que você não usa.</p>
      <p role="status" aria-live="polite" className="sr-only">{aviso}</p>
      <DragDropContext onDragEnd={aoSoltar}>
        <Droppable droppableId="segmentos-figurinhas">
          {(dp) => (
            <ol ref={dp.innerRef} {...dp.droppableProps} aria-label="Segmentos, na ordem" className="flex flex-col">
              {ordem.map((s, i) => {
                const fixo = prefs.fixos.includes(s.id), oculto = prefs.ocultos.includes(s.id);
                const limiteCima = fixo ? 0 : nFixos, limiteBaixo = fixo ? nFixos - 1 : ordem.length - 1;
                return (
                  <Draggable key={s.id} draggableId={s.id} index={i}>
                    {(dd, snap) => (
                      <li ref={dd.innerRef} {...dd.draggableProps}
                        className={cn("mb-1.5 flex min-h-[52px] items-center rounded-[16px] border border-border bg-card", snap.isDragging && "shadow-lg", oculto && "opacity-60")}>
                        <span {...dd.dragHandleProps} aria-label={`Arrastar ${s.nome}`}
                          className="flex h-11 w-8 shrink-0 touch-none items-center justify-center text-muted-foreground">
                          <GripVertical className="h-[18px] w-[18px]" strokeWidth={2} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.875rem] font-bold text-foreground">{s.curto}</span>
                          <span className="block text-[0.6875rem] text-muted-foreground">{oculto ? "escondido" : fixo ? "fixado" : `${quantos(s.id)} figurinhas`}</span>
                        </span>
                        <button type="button" disabled={i <= limiteCima} onClick={() => mover(i, i - 1)} aria-label={`Subir ${s.nome}`} className={BOTAO}>
                          <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2} />
                        </button>
                        <button type="button" disabled={i >= limiteBaixo} onClick={() => mover(i, i + 1)} aria-label={`Descer ${s.nome}`} className={BOTAO}>
                          <ArrowDown className="h-[18px] w-[18px]" strokeWidth={2} />
                        </button>
                        <button type="button" aria-pressed={fixo} onClick={() => { api.alternarFixo(s.id); setAviso(fixo ? `${s.nome} solto.` : `${s.nome} fixado na frente.`); }}
                          aria-label={fixo ? `Desafixar ${s.nome}` : `Fixar ${s.nome} na frente`} className={BOTAO}>
                          <Star className={cn("h-[18px] w-[18px]", fixo && "fill-primary text-primary")} strokeWidth={2} />
                        </button>
                        <button type="button" aria-pressed={oculto} onClick={() => { api.alternarOculto(s.id); setAviso(oculto ? `${s.nome} voltou a aparecer.` : `${s.nome} escondido.`); }}
                          aria-label={oculto ? `Mostrar ${s.nome}` : `Esconder ${s.nome}`} className={BOTAO}>
                          {oculto ? <EyeOff className="h-[18px] w-[18px]" strokeWidth={2} /> : <Eye className="h-[18px] w-[18px]" strokeWidth={2} />}
                        </button>
                      </li>
                    )}
                  </Draggable>
                );
              })}
              {dp.placeholder}
            </ol>
          )}
        </Droppable>
      </DragDropContext>
      {mexeu && (
        <button type="button" onClick={() => { api.ordemAutomatica(); setAviso("Ordem automática de volta."); }}
          className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card text-[0.8125rem] font-bold active:scale-[0.98]">
          <RotateCcw className="h-4 w-4" strokeWidth={2} /> Voltar pra ordem automática
        </button>
      )}
    </div>
  );
}
