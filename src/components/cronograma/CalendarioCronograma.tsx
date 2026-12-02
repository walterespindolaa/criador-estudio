import { useMemo, useState, type DragEvent } from "react";
import { Check, ChevronLeft, ChevronRight, PartyPopper, Pencil, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { hojeBR } from "@/lib/date-br";
import { AlcaMover, useMoverPorToque } from "@/components/shared/MoverPorToque";
import { FORMAT_BORDER_CLASS, FORMAT_DOT_CLASS, FORMAT_TEXT_CLASS, formatColorVars } from "@/lib/format-colors";
import { resolverDataComemorativa } from "@/lib/datasComemorativas";
import { DIAS_CURTOS, formatoPraCor, iconeDoTipo, mesEscrito, rotuloDoTipo, semanasDoMes, somarMes } from "@/lib/cronogramaTipos";

/* PRÉVIA EM CALENDÁRIO (Gabriela, 02/12/2026: "ver os posts que eu inserir no
   cronograma e organizar em uma prévia de calendário, do que só colocar a data").
   No board ela arrasta o post pro dia, ou toca no post e depois no dia (é assim
   que funciona no celular). Na página do cliente é só leitura: sem `onMover`,
   nada se mexe e o toque leva ao post.

   ARRASTE NATIVO E CARD QUADRADO (Gabriela, 02/12/2026: "ta meio bugado pra
   arrastar ali", "deixa como quadrado tipo oq é na agenda do cliente"). O
   @hello-pangea/dnd mira pelo MEIO do card: a faixa larga do "Sem data" acendia
   sempre o sábado, longe do mouse. O arraste do navegador mira pelo ponteiro,
   igual ao calendário do Cria Post. No toque, quem arrasta é a alça. */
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
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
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
  // Destino vem do elemento embaixo do ponteiro: um dia ou a caixa "Sem data".
  const soltarEm = (id: string, destino: string) => mover(id, destino === SEM_DATA ? null : destino);
  const toque = useMoverPorToque(editavel ? soltarEm : undefined);
  const tocar = (id: string) => {
    if (!editavel) { onAbrir(id); return; }
    setEscolhido((p) => (p === id ? null : id));
  };
  // Toque rápido na alça é a mesma escolha de tocar no card: uma barra só, com Abrir e Tirar a data.
  const alca = { ...toque, movendo: escolhido, iniciar: tocar };

  const alvo = (destino: string) => editavel ? {
    "data-mover-destino": destino,
    // Aceita já na entrada: solta rápida, antes do primeiro dragover, também vale.
    onDragEnter: (e: DragEvent) => { if (!arrastando) return; e.preventDefault(); setSobre(destino); },
    onDragOver: (e: DragEvent) => { if (!arrastando) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (sobre !== destino) setSobre(destino); },
    // Passar por cima de um card dentro do mesmo dia não é sair do dia.
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre((o) => (o === destino ? null : o)); },
    onDrop: (e: DragEvent) => { e.preventDefault(); if (arrastando) soltarEm(arrastando, destino); setArrastando(null); setSobre(null); },
  } : {};
  const aceso = (destino: string) => sobre === destino || toque.sobre === destino;

  /* No dia, em 390px, só cabem o ícone e o número do post. No "Sem data"
     (`solto`) tem largura: o card aparece inteiro também no celular. */
  const card = (it: ItemCalendario, solto = false) => {
    const Icone = iconeDoTipo(it.type);
    const cheio = solto ? "" : "hidden sm:block";
    return (
      <div key={it.id} className="relative w-full min-w-0">
        {editavel && <span className={cheio}><AlcaMover mover={alca} id={it.id} className="absolute -right-1.5 -top-1.5 z-10" /></span>}
        <div role="button" tabIndex={0} title={nomeDe(it)} draggable={editavel}
          onDragStart={(e) => { e.dataTransfer.setData("text/plain", it.id); e.dataTransfer.effectAllowed = "move"; setArrastando(it.id); }}
          onDragEnd={() => { setArrastando(null); setSobre(null); }}
          onClick={(e) => { e.stopPropagation(); tocar(it.id); }}
          onDoubleClick={() => { if (editavel) onAbrir(it.id); }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tocar(it.id); } }}
          style={{ ...formatColorVars(formatoPraCor(it.type)), borderLeftWidth: 3 }}
          className={cn("w-full min-w-0 select-none overflow-hidden rounded border border-border bg-card px-1 py-1 sm:rounded-lg text-left transition-shadow hover:bg-muted/40 sm:px-1.5", FORMAT_BORDER_CLASS,
            solto && "h-full rounded-lg px-2 py-1.5 sm:px-2 [@media(hover:none)]:pr-7", editavel ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
            escolhido === it.id && "ring-2 ring-primary", (arrastando === it.id || toque.arraste?.id === it.id) && "opacity-50")}>
          <p className={cn("line-clamp-2 text-[0.6875rem] font-body font-semibold leading-tight text-foreground", cheio && "hidden sm:[display:-webkit-box]")}>{nomeDe(it)}</p>
          <span className={cn("flex min-w-0 items-center gap-1", solto ? "mt-1" : "justify-center sm:mt-1 sm:justify-start", FORMAT_TEXT_CLASS)}>
            <Icone className="h-3 w-3 shrink-0" />
            <span className={cn("min-w-0 truncate text-[0.5625rem] font-body font-bold uppercase", cheio)}>{rotuloDoTipo(it.type ?? "")}</span>
            {!solto && <span className="text-[0.625rem] font-body font-bold sm:hidden">{numero.get(it.id)}</span>}
            {it.approval_status === "aprovado" && <Check className={cn("ml-auto h-3 w-3 shrink-0 text-green-700 dark:text-green-400", cheio)} strokeWidth={3} />}
            {PONTO[it.approval_status] && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full sm:ml-auto", PONTO[it.approval_status])} />}
          </span>
        </div>
      </div>
    );
  };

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
              {/* No celular o card do dia é pequeno demais pra ter alça: arrasta por esta. */}
              <AlcaMover mover={alca} id={atual.id} />
              <button type="button" onClick={() => onAbrir(atual.id)} className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card px-3 font-semibold"><Pencil className="h-3 w-3" /> Abrir</button>
              {atual.date && <button type="button" onClick={() => mover(atual.id, null)} className="inline-flex h-8 items-center rounded-full border border-border bg-card px-3 font-semibold">Tirar a data</button>}
              <button type="button" aria-label="Cancelar" onClick={() => setEscolhido(null)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-card"><X className="h-3.5 w-3.5" /></button>
            </>
          ) : "Arraste o post pro dia, ou toque nele e depois no dia."}
        </div>
      )}

      {toque.banner}
      <div className="grid grid-cols-7 gap-1 pb-1 sm:gap-2">
        {DIAS_CURTOS.map((d) => <span key={d} className="text-center text-[0.625rem] font-body font-bold uppercase text-muted-foreground">{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {semanasDoMes(mes).flat().map((dia, i) => {
          if (!dia) return <div key={`v${i}`} />;
          const doDia = porDia.get(dia) ?? [];
          const fest = comemorativas.get(dia) ?? [];
          return (
            <div key={dia} {...alvo(dia)} onClick={() => { if (atual) mover(atual.id, dia); }}
              className={cn("flex min-h-[64px] min-w-0 flex-col gap-1 rounded-md border p-1 transition-colors sm:min-h-[112px] sm:rounded-xl sm:gap-1.5 sm:p-2",
                dia === hoje ? "border-primary bg-primary/5" : "border-border bg-card",
                atual && "cursor-pointer border-primary/40 hover:bg-primary/10", aceso(dia) && "border-primary bg-primary/10 ring-2 ring-primary/40")}>
              <div className="flex items-center justify-between">
                <span className={cn("font-display text-xs font-bold sm:text-sm", dia === hoje ? "text-primary" : "text-foreground")}>{Number(dia.slice(8))}</span>
                {fest.length > 0 && <PartyPopper className="h-3 w-3 text-primary sm:hidden" aria-label={fest.map((f) => f.label).join(", ")} />}
                {onNovo && (
                  <button type="button" aria-label={`Novo post no dia ${Number(dia.slice(8))}`} onClick={(e) => { e.stopPropagation(); onNovo(dia); }}
                    className="-mr-1 hidden h-6 w-6 place-items-center rounded-full text-muted-foreground hover:text-primary sm:grid"><Plus className="h-3.5 w-3.5" /></button>
                )}
              </div>
              {fest.map((f) => (
                <span key={f.id} title={f.label} className="hidden min-w-0 items-center gap-1 text-[0.625rem] font-body leading-tight text-muted-foreground sm:flex">
                  <PartyPopper className="h-2.5 w-2.5 shrink-0 text-primary" /><span className="line-clamp-2">{f.label}</span>
                </span>
              ))}
              {doDia.map((it) => card(it))}
            </div>
          );
        })}
      </div>

      {(editavel || semData.length > 0) && (
        <div {...alvo(SEM_DATA)} className={cn("mt-4 rounded-xl border border-dashed border-border p-3 transition-colors", aceso(SEM_DATA) && "border-primary bg-primary/10")}>
          <p className="mb-2 text-[0.75rem] font-body font-bold text-foreground">Sem data ({semData.length})</p>
          {semData.length === 0
            ? <p className="py-1 text-center text-[0.75rem] font-body text-muted-foreground">Todos os posts têm dia marcado.</p>
            : <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">{semData.map((it) => card(it, true))}</div>}
        </div>
      )}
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
