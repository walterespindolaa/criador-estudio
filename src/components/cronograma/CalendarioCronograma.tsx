import { useMemo, useState, type ReactNode } from "react";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { Check, ChevronLeft, ChevronRight, PartyPopper, Pencil, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { hojeBR } from "@/lib/date-br";
import { FORMAT_CHIP_SOFT_CLASS, FORMAT_DOT_CLASS, formatColorVars } from "@/lib/format-colors";
import { resolverDataComemorativa } from "@/lib/datasComemorativas";
import { DIAS_CURTOS, formatoPraCor, iconeDoTipo, mesEscrito, rotuloDoTipo, semanasDoMes, somarMes } from "@/lib/cronogramaTipos";

/* PRÉVIA EM CALENDÁRIO (Gabriela, 02/12/2026: "ver os posts que eu inserir no
   cronograma e organizar em uma prévia de calendário, do que só colocar a data").
   No board ela arrasta o post pro dia, ou toca no post e depois no dia (é assim
   que funciona no celular). Na página do cliente é só leitura: sem `onMover`,
   nada se mexe e o toque leva ao post. */
export type ItemCalendario = {
  id: string; title: string | null; copy: string | null; date: string | null; type: string | null; approval_status: string;
};
type DataMarcada = { id: string; label: string; day_label: string | null; selected: boolean };

const SEM_DATA = "sem-data";
const PONTO: Record<string, string> = { recusado: "bg-red-600", ajuste: "bg-amber-500" };

// Copy de post sem nome costuma começar por "CAPA" ou "SLIDE 1": isso não identifica nada.
const MARCACAO = /^(capa|slide\s*\d*|cena\s*\d*|gancho|hook|cta|legenda|copy|t[íi]tulo)\s*[:.-]?\s*$/i;
function nomeDe(it: ItemCalendario): string {
  const nome = it.title?.trim() || (it.copy ?? "").split("\n").map((l) => l.trim()).find((l) => l && !MARCACAO.test(l)) || rotuloDoTipo(it.type ?? "") || "Sem nome";
  return nome.length > 60 ? `${nome.slice(0, 57)}...` : nome;
}

export function CalendarioCronograma({ itens, mesRef, datas = [], onMover, onAbrir, onNovo }: {
  itens: ItemCalendario[];
  mesRef?: string | null;
  datas?: DataMarcada[];
  onMover?: (id: string, data: string | null) => void;
  onAbrir: (id: string) => void;
  onNovo?: (data: string) => void;
}) {
  const primeira = itens.map((i) => i.date).filter(Boolean).sort()[0];
  const [mes, setMes] = useState(() => (mesRef ?? primeira ?? hojeBR()).slice(0, 7));
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const hoje = hojeBR();
  const editavel = !!onMover;
  const numero = useMemo(() => new Map(itens.map((it, i) => [it.id, i + 1])), [itens]);

  const porDia = useMemo(() => {
    const m = new Map<string, ItemCalendario[]>();
    itens.forEach((it) => { const k = it.date?.slice(0, 10) ?? SEM_DATA; m.set(k, [...(m.get(k) ?? []), it]); });
    return m;
  }, [itens]);

  const [ano, mesN] = mes.split("-").map(Number);
  const { comemorativas, doMes } = useMemo(() => {
    const dias = new Map<string, DataMarcada[]>(); const inteiro: DataMarcada[] = [];
    datas.forEach((d) => {
      const r = resolverDataComemorativa(d.label, d.day_label, ano);
      if (r.tipo === "indefinido" || r.mes !== mesN - 1) return;
      if (r.tipo === "mes") { inteiro.push(d); return; }
      const k = `${mes}-${String(r.dia).padStart(2, "0")}`;
      dias.set(k, [...(dias.get(k) ?? []), d]);
    });
    return { comemorativas: dias, doMes: inteiro };
  }, [datas, ano, mesN, mes]);

  const semData = porDia.get(SEM_DATA) ?? [];
  const noMes = itens.filter((i) => i.date?.startsWith(mes)).length;
  const atual = escolhido ? itens.find((i) => i.id === escolhido) ?? null : null;

  const mover = (id: string, data: string | null) => {
    const it = itens.find((i) => i.id === id);
    if (it && (it.date?.slice(0, 10) ?? null) !== data) onMover?.(id, data);
    setEscolhido(null);
  };
  const soltar = (r: DropResult) => {
    if (!r.destination || r.destination.droppableId === r.source.droppableId) return;
    mover(r.draggableId, r.destination.droppableId === SEM_DATA ? null : r.destination.droppableId);
  };

  const conteudo = (it: ItemCalendario) => {
    const Icone = iconeDoTipo(it.type);
    return (
      <>
        <Icone className="h-3 w-3 shrink-0" />
        <span className="hidden min-w-0 flex-1 truncate sm:inline">{nomeDe(it)}</span>
        <span className="text-[0.625rem] font-bold sm:hidden">{numero.get(it.id)}</span>
        {it.approval_status === "aprovado" && <Check className="hidden h-3 w-3 shrink-0 text-green-700 dark:text-green-400 sm:block" strokeWidth={3} />}
        {PONTO[it.approval_status] && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", PONTO[it.approval_status])} />}
      </>
    );
  };
  const classeChip = (id: string) => cn(
    "flex w-full min-w-0 items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-left text-[0.6875rem] font-body font-semibold leading-none sm:justify-start sm:px-1.5",
    FORMAT_CHIP_SOFT_CLASS, escolhido === id && "ring-2 ring-primary",
  );
  const tocar = (id: string) => {
    if (!editavel) { onAbrir(id); return; }
    setEscolhido((p) => (p === id ? null : id));
  };
  const chip = (it: ItemCalendario, i: number): ReactNode => editavel ? (
    <Draggable key={it.id} draggableId={it.id} index={i}>
      {(p, s) => (
        <div ref={p.innerRef} {...p.draggableProps} {...p.dragHandleProps} title={nomeDe(it)}
          onClick={(e) => { e.stopPropagation(); tocar(it.id); }} onDoubleClick={() => onAbrir(it.id)}
          style={{ ...formatColorVars(formatoPraCor(it.type)), ...p.draggableProps.style }}
          className={cn(classeChip(it.id), "cursor-grab", s.isDragging && "bg-card shadow-lg")}>
          {conteudo(it)}
        </div>
      )}
    </Draggable>
  ) : (
    <button key={it.id} type="button" title={nomeDe(it)} onClick={() => tocar(it.id)}
      style={formatColorVars(formatoPraCor(it.type))} className={classeChip(it.id)}>
      {conteudo(it)}
    </button>
  );

  const seta = "grid h-9 w-9 place-items-center rounded-full border border-border text-foreground transition-colors hover:bg-muted";
  return (
    <div className="rounded-3xl border border-border bg-card p-3 sm:p-4">
      <div className="mb-3 flex items-center gap-2">
        <button type="button" className={seta} aria-label="Mês anterior" onClick={() => setMes(somarMes(mes, -1))}><ChevronLeft className="h-4 w-4" /></button>
        <div className="min-w-0 flex-1 text-center">
          <p className="font-display text-base font-extrabold leading-tight text-foreground sm:text-lg">{mesEscrito(mes)}</p>
          <p className="text-[0.6875rem] font-body text-muted-foreground">{noMes === 1 ? "1 post neste mês" : `${noMes} posts neste mês`}</p>
        </div>
        <button type="button" className={seta} aria-label="Próximo mês" onClick={() => setMes(somarMes(mes, 1))}><ChevronRight className="h-4 w-4" /></button>
      </div>

      {doMes.length > 0 && (
        <p className="mb-2 flex items-center gap-1.5 text-[0.75rem] font-body text-muted-foreground">
          <PartyPopper className="h-3.5 w-3.5 shrink-0 text-primary" /> No mês todo: {doMes.map((d) => d.label).join(", ")}
        </p>
      )}

      {editavel && (
        <div className={cn("mb-3 flex min-h-[44px] flex-wrap items-center gap-2 rounded-2xl px-3 py-2 text-[0.75rem] font-body", atual ? "bg-primary/10 text-foreground" : "bg-muted/50 text-muted-foreground")}>
          {atual ? (
            <>
              <span className="min-w-0 flex-1 basis-40"><b>{nomeDe(atual)}</b>: toque no dia pra marcar.</span>
              <button type="button" onClick={() => onAbrir(atual.id)} className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card px-3 font-semibold"><Pencil className="h-3 w-3" /> Abrir</button>
              {atual.date && <button type="button" onClick={() => mover(atual.id, null)} className="inline-flex h-8 items-center rounded-full border border-border bg-card px-3 font-semibold">Tirar a data</button>}
              <button type="button" aria-label="Cancelar" onClick={() => setEscolhido(null)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-card"><X className="h-3.5 w-3.5" /></button>
            </>
          ) : "Arraste o post pro dia, ou toque nele e depois no dia."}
        </div>
      )}

      <DragDropContext onDragEnd={soltar}>
        <div className="grid grid-cols-7 gap-1 pb-1">
          {DIAS_CURTOS.map((d) => <span key={d} className="text-center text-[0.625rem] font-body font-bold uppercase text-muted-foreground">{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {semanasDoMes(mes).flat().map((dia, i) => {
            if (!dia) return <div key={`v${i}`} />;
            const doDia = porDia.get(dia) ?? [];
            const fest = comemorativas.get(dia) ?? [];
            return (
              <Droppable key={dia} droppableId={dia} isDropDisabled={!editavel}>
                {(p, s) => (
                  <div ref={p.innerRef} {...p.droppableProps}
                    onClick={() => { if (atual) mover(atual.id, dia); }}
                    className={cn("group/dia flex min-h-[64px] min-w-0 flex-col gap-1 rounded-xl border p-1 transition-colors sm:min-h-[104px] sm:p-1.5",
                      doDia.length ? "border-border bg-card" : "border-transparent bg-muted/40",
                      atual && "cursor-pointer border-primary/40 hover:bg-primary/10", s.isDraggingOver && "border-primary bg-primary/10")}>
                    <div className="flex items-center justify-between">
                      <span className={cn("grid h-5 min-w-5 place-items-center rounded-full px-1 text-[0.6875rem] font-body font-bold", dia === hoje ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{Number(dia.slice(8))}</span>
                      {fest.length > 0 && <PartyPopper className="h-3 w-3 text-primary sm:hidden" aria-label={fest.map((f) => f.label).join(", ")} />}
                      {onNovo && !atual && (
                        <button type="button" aria-label={`Novo post no dia ${Number(dia.slice(8))}`} onClick={(e) => { e.stopPropagation(); onNovo(dia); }}
                          className="hidden h-5 w-5 place-items-center rounded-full text-muted-foreground opacity-0 transition-opacity hover:bg-primary hover:text-primary-foreground focus-visible:opacity-100 group-hover/dia:opacity-100 sm:grid"><Plus className="h-3 w-3" /></button>
                      )}
                    </div>
                    {fest.map((f) => (
                      <span key={f.id} title={f.label} className="hidden min-w-0 items-center gap-1 text-[0.625rem] font-body leading-tight text-muted-foreground sm:flex">
                        <PartyPopper className="h-2.5 w-2.5 shrink-0 text-primary" /><span className="line-clamp-2">{f.label}</span>
                      </span>
                    ))}
                    {doDia.map(chip)}
                    {p.placeholder}
                  </div>
                )}
              </Droppable>
            );
          })}
        </div>

        {(editavel || semData.length > 0) && (
          <div className="mt-3">
            <p className="mb-1 text-[0.75rem] font-body font-bold text-foreground">Sem data ({semData.length})</p>
            <Droppable droppableId={SEM_DATA} isDropDisabled={!editavel}>
              {(p, s) => (
                <div ref={p.innerRef} {...p.droppableProps}
                  className={cn("flex min-h-[48px] flex-col gap-1 rounded-2xl border border-dashed border-border p-2", s.isDraggingOver && "border-primary bg-primary/10")}>
                  {semData.length === 0 && !s.isDraggingOver && <span className="py-1 text-center text-[0.75rem] font-body text-muted-foreground">Todos os posts têm dia marcado.</span>}
                  {/* Aqui tem largura de sobra até no celular: o nome aparece inteiro. */}
                  {semData.map((it, i) => <div key={it.id} className="[&_span.hidden]:inline [&>*]:justify-start">{chip(it, i)}</div>)}
                  {p.placeholder}
                </div>
              )}
            </Droppable>
          </div>
        )}
      </DragDropContext>
    </div>
  );
}

/* MINI CALENDÁRIO do "Novo item": mostra os dias que já têm post (a bolinha é a
   cor do formato), pra escolher a data vendo o mês. Tocar no dia marcado desmarca. */
export function MiniCalendario({ valor, onChange, mesRef, ocupados }: {
  valor: string | null; onChange: (d: string | null) => void; mesRef?: string | null;
  ocupados: { date: string | null; type: string | null }[];
}) {
  const [mes, setMes] = useState(() => (valor ?? mesRef ?? hojeBR()).slice(0, 7));
  return (
    <div className="rounded-2xl border border-border bg-card p-2.5">
      <div className="mb-1 flex items-center justify-between">
        <button type="button" aria-label="Mês anterior" onClick={() => setMes(somarMes(mes, -1))} className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted"><ChevronLeft className="h-4 w-4" /></button>
        <span className="font-display text-sm font-bold text-foreground">{mesEscrito(mes)}</span>
        <button type="button" aria-label="Próximo mês" onClick={() => setMes(somarMes(mes, 1))} className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {DIAS_CURTOS.map((d) => <span key={d} className="text-[0.625rem] font-body text-muted-foreground">{d}</span>)}
        {semanasDoMes(mes).flat().map((dia, i) => {
          if (!dia) return <span key={i} />;
          const posts = ocupados.filter((o) => o.date?.startsWith(dia));
          const ativo = valor?.slice(0, 10) === dia;
          return (
            <button key={dia} type="button" aria-pressed={ativo} onClick={() => onChange(ativo ? null : dia)}
              className={cn("flex h-9 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-body font-semibold transition-colors",
                ativo ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted")}>
              {Number(dia.slice(8))}
              <span className="flex h-1.5 gap-0.5">
                {posts.slice(0, 3).map((o, n) => <span key={n} style={formatColorVars(formatoPraCor(o.type))} className={cn("h-1.5 w-1.5 rounded-full", ativo ? "bg-white" : FORMAT_DOT_CLASS)} />)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
