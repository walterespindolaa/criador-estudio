import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { ArrowRight, ChevronRight, FileText, Handshake, MoreHorizontal, Plus, Search, X } from "lucide-react";
import { TituloTela } from "@/components/TituloTela";
import { tomVars } from "@/lib/visualCriador";
import { useDragScroll } from "@/hooks/useDragScroll";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  useCollabs, COLLAB_STATUSES, COLLAB_STATUS_LABEL,
  type CollabStatus, type CollabWithDeliverables,
} from "@/hooks/useCollabs";
import { useCollabAcoes } from "@/hooks/useCollabAcoes";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CollabDialog } from "@/components/collabs/CollabDialog";
import { CollabPainel } from "@/components/collabs/CollabPainel";
import { CollabAcoes } from "@/components/collabs/CollabAcoes";
import { CollabRapida } from "@/components/collabs/CollabRapida";
import { MAO, STATUS_PILULA, dataCurta, linhaDaProposta, Clipe, Carimbo, Quadradinhos } from "@/components/collabs/collabsVisual";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { hojeBR } from "@/lib/date-br";
import { brlReais } from "@/lib/money";
import {
  filtrarCollabs, historicoPorMes, noFunil, ordenarPorUrgencia, prazoDaCollab, proximoPasso, resumoDoFunil,
  type FiltroCollab,
} from "@/lib/collabsFunil";

/* COLLABS (Walter, 06/11/2026, mockup aprovado "pasta de cliente"; lapidada em
   29/12/2026: "deixar melhor e mais utilizável").
   A pasta continua a mesma. O que mudou é o uso no celular:
   - o funil mostra UMA etapa por tela, com as etapas em pílulas em cima (tocar
     pula pra etapa, deslizar troca), no lugar de colunas cortadas a 82%;
   - cada pasta diz o próximo passo e avança de etapa em um toque; os três
     pontinhos abrem a folha de ações (arrastar com o dedo não dá);
   - "+" em cada etapa abre o cadastro de três campos;
   - o topo soma o que está em negociação, o que fechou e o que caiu no mês;
   - o Histórico soma as pagas por mês.
   As contas moram em src/lib/collabsFunil.ts. */

const MAO_DA_COLUNA: Record<CollabStatus, string> = {
  lead: "na mesa", negociando: "em jogo", fechado: "fechado", entregue: "a receber", pago: "este mês",
};

type Acoes = {
  onOpen: (c: CollabWithDeliverables) => void;
  onMais: (c: CollabWithDeliverables) => void;
  onAvancar: (c: CollabWithDeliverables, para: CollabStatus) => void;
  onNova: (etapa: CollabStatus) => void;
};

export default function Collabs() {
  const navigate = useNavigate();
  const { collabs, isLoading, deleteCollab } = useCollabs();
  const { mover, arquivar } = useCollabAcoes();
  const [aba, setAba] = useState("pipeline");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const [acoesId, setAcoesId] = useState<string | null>(null);
  const [rapida, setRapida] = useState<CollabStatus | null>(null);
  const [confirmDel, setConfirmDel] = useState<CollabWithDeliverables | null>(null);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroCollab>("todas");

  const hoje = hojeBR(); // fuso BR
  const resumo = useMemo(() => resumoDoFunil(collabs, hoje), [collabs, hoje]);
  const doFunil = useMemo(() => noFunil(collabs, hoje), [collabs, hoje]);
  const visiveis = useMemo(() => filtrarCollabs(doFunil, busca, filtro, hoje), [doFunil, busca, filtro, hoje]);
  const aberta = abertaId ? collabs.find((c) => c.id === abertaId) ?? null : null;
  const comAcoes = acoesId ? collabs.find((c) => c.id === acoesId) ?? null : null;
  const mesNome = new Date(hoje.slice(0, 7) + "-15T12:00:00").toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");

  const openNew = () => { setEditingId(null); setDialogOpen(true); };
  const openEdit = (c: CollabWithDeliverables) => { setEditingId(c.id); setDialogOpen(true); };
  const acoes: Acoes = {
    onOpen: (c) => setAbertaId(c.id),
    onMais: (c) => setAcoesId(c.id),
    onAvancar: mover,
    onNova: setRapida,
  };
  const filtrando = busca.trim() !== "" || filtro !== "todas";
  const limpar = () => { setBusca(""); setFiltro("todas"); };
  const aReceberQtd = doFunil.filter((c) => c.status === "fechado" || c.status === "entregue").length;

  const FILTROS: { k: FiltroCollab; r: string; n: number }[] = [
    { k: "todas", r: "Todas", n: doFunil.length },
    { k: "atrasadas", r: "Atrasadas", n: resumo.atrasadas },
    { k: "perto", r: "Vence em 7 dias", n: resumo.pertoDoPrazo },
    { k: "receber", r: "A receber", n: aReceberQtd },
  ];
  const vazio = <Ensina onNova={() => setRapida("lead")} onKit={() => navigate("/app/media-kit")} temHistorico={collabs.length > 0} />;

  return (
    <div className="pb-24 md:pb-0" style={tomVars("amarelo")}>
      {/* Walter, 29/12/2026: título no padrão das telas secundárias (quadradinho
          amarelo, junto da Minha marca e do Media Kit). No computador o nome já
          está na barra de cima, então aqui é só no celular. */}
      <div className="mb-3 min-w-0 md:hidden">
        <TituloTela tom="amarelo" icone={Handshake} titulo="Collabs" />
        <p className="text-muted-foreground font-body text-[0.8125rem] mt-0.5">Suas publis, do lead ao Pix.</p>
      </div>

      {/* Totais. 390px: 358 de área útil, 2 colunas com 8 de vão = 175 cada. */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 mb-4">
        <Kpi rotulo="Em negociação" valor={brlReais(resumo.emNegociacao)} />
        <Kpi rotulo={`Fechado em ${mesNome}`} valor={brlReais(resumo.fechadoNoMes)} bg="#00A652" claro />
        <Kpi rotulo="A receber" valor={brlReais(resumo.aReceber)} bg="#FFCF03"
          onClick={() => { setFiltro("receber"); setAba("lista"); }} />
        <Kpi rotulo={`Recebido em ${mesNome}`} valor={brlReais(resumo.recebidoNoMes)} onClick={() => setAba("historico")} />
      </div>

      <Tabs value={aba} onValueChange={setAba} className="w-full">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <TabsList data-tour="collabs-abas" className="bg-transparent p-0 h-auto gap-1.5 grid grid-cols-3 w-full sm:flex sm:w-auto">
            {[["pipeline", "Funil"], ["lista", "Lista"], ["historico", "Histórico"]].map(([v, l]) => (
              <TabsTrigger key={v} value={v}
                /* A cor do escolhido vai com "!" porque a aba do shadcn pinta o fundo por conta própria. */
                className="tom-claro min-w-0 h-11 rounded-2xl px-4 py-0 text-[0.8125rem] font-body font-extrabold data-[state=active]:!bg-[var(--tom-forte)] data-[state=active]:!text-[var(--tom-sobre)] data-[state=active]:shadow-none">
                {l}
              </TabsTrigger>
            ))}
          </TabsList>
          {/* 390px: dois botões dividem os 358 (175 cada). */}
          <div className="grid w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto">
            <button type="button" onClick={() => navigate("/app/media-kit")}
              className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-full bg-[#0061EE] px-4 text-[0.8125rem] font-body font-bold text-white">
              <FileText className="h-4 w-4 shrink-0" /> <span className="truncate">Mídia Kit<span className="hidden sm:inline"> · link e PDF</span></span>
            </button>
            <button type="button" onClick={() => setRapida("lead")}
              className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-full bg-[#EB4918] px-4 text-[0.8125rem] font-body font-bold text-white">
              <Plus className="h-4 w-4 shrink-0" /> Nova collab
            </button>
          </div>
        </div>

        {/* Busca e filtros valem pro Funil e pra Lista. A busca só aparece quando
            já tem collab suficiente pra se perder (6 ou mais). */}
        {aba !== "historico" && doFunil.length > 0 && (
          <div className="mb-3 space-y-2">
            {doFunil.length >= 6 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                {/* text-base no celular: abaixo de 16px o iPhone dá zoom ao focar. */}
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar marca ou contato" aria-label="Buscar collab"
                  className="h-11 w-full rounded-2xl border border-border bg-card pl-10 pr-11 text-base sm:text-[0.875rem] font-body outline-none focus:border-foreground/40" />
                {busca && (
                  <button type="button" onClick={() => setBusca("")} aria-label="Limpar busca"
                    className="absolute right-0 top-0 grid h-11 w-11 place-items-center text-muted-foreground"><X className="h-4 w-4" /></button>
                )}
              </div>
            )}
            <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {FILTROS.map((f) => (
                <button key={f.k} type="button" onClick={() => setFiltro(f.k)} aria-pressed={filtro === f.k}
                  className={cn("h-11 shrink-0 whitespace-nowrap rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold",
                    filtro === f.k ? "tom-forte" : "tom-claro")}>
                  {f.r}
                  {f.n > 0 && (
                    <span className={cn("ml-1.5 tabular-nums", f.k === "atrasadas" && filtro !== f.k ? "text-[#D93A12]" : "opacity-70")}>{f.n}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        <TabsContent value="pipeline" className="mt-0">
          {isLoading ? <Esqueleto /> : doFunil.length === 0 ? vazio
            : visiveis.length === 0 ? <NadaNoFiltro onLimpar={limpar} />
            : <Funil rows={visiveis} hoje={hoje} filtrando={filtrando} {...acoes} />}
        </TabsContent>
        <TabsContent value="lista" className="mt-0">
          {isLoading ? <Esqueleto /> : doFunil.length === 0 ? vazio
            : visiveis.length === 0 ? <NadaNoFiltro onLimpar={limpar} />
            : <Lista rows={visiveis} hoje={hoje} filtrando={filtrando} {...acoes} />}
        </TabsContent>
        <TabsContent value="historico" className="mt-0">
          {isLoading ? <Esqueleto /> : <Historico collabs={collabs} hoje={hoje} onOpen={acoes.onOpen} onMais={acoes.onMais} />}
        </TabsContent>
      </Tabs>

      <CollabPainel collab={aberta} onClose={() => setAbertaId(null)} onEditar={openEdit} onArquivar={arquivar} />
      <CollabDialog open={dialogOpen} onOpenChange={setDialogOpen} collabId={editingId} />
      <CollabAcoes collab={comAcoes} onFechar={() => setAcoesId(null)} onMover={mover}
        onAbrir={(c) => setAbertaId(c.id)} onEditar={openEdit} onArquivar={arquivar} onExcluir={setConfirmDel} />
      <CollabRapida aberta={rapida !== null} etapa={rapida ?? "lead"} onFechar={() => setRapida(null)}
        onCriada={setAbertaId} onCompleta={openNew} />

      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && setConfirmDel(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir collab?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDel ? `"${confirmDel.brand}" e seus entregáveis serão removidos. Essa ação não pode ser desfeita.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
            <AlertDialogAction className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (confirmDel) deleteCollab.mutate(confirmDel.id); setConfirmDel(null); }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Kpi({ rotulo, valor, bg, claro, onClick }: { rotulo: string; valor: string; bg?: string; claro?: boolean; onClick?: () => void }) {
  const cls = cn("relative min-w-0 rounded-[22px] border border-border px-3 py-2.5 text-left", !bg && "bg-card", onClick && "active:scale-[0.99] transition-transform");
  const dentro = (
    <>
      <p className={cn("truncate pr-4 text-[0.6875rem] font-body font-bold uppercase tracking-wider", claro ? "text-white/90" : bg ? "text-[#1d1b18]/70" : "text-muted-foreground")}>{rotulo}</p>
      <p className={cn("font-display font-extrabold text-[1.0625rem] sm:text-[1.25rem] leading-tight tabular-nums truncate",
        claro ? "text-white" : bg ? "text-[#1d1b18]" : "text-foreground")}>{valor}</p>
      {onClick && <ChevronRight aria-hidden className={cn("absolute right-2 top-2.5 h-3.5 w-3.5", claro ? "text-white/80" : bg ? "text-[#1d1b18]/60" : "text-muted-foreground")} />}
    </>
  );
  const estilo = bg ? { background: bg } : undefined;
  return onClick
    ? <button type="button" onClick={onClick} className={cls} style={estilo}>{dentro}</button>
    : <div className={cls} style={estilo}>{dentro}</div>;
}

function Esqueleto() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Carregando collabs">
      {[0, 1, 2].map((i) => <div key={i} className="h-[104px] rounded-[22px] bg-muted animate-pulse" />)}
    </div>
  );
}

function NadaNoFiltro({ onLimpar }: { onLimpar: () => void }) {
  return (
    <div className="rounded-[22px] border-2 border-dashed border-border px-6 py-10 text-center">
      <p className="font-display font-extrabold text-[1.0625rem] text-foreground">Nada com esse filtro</p>
      <p className="mt-1 text-[0.8125rem] font-body text-muted-foreground">Nenhuma collab bate com a busca ou o filtro escolhido.</p>
      <button type="button" onClick={onLimpar} className="tom-claro mt-4 h-11 rounded-2xl px-5 text-[0.8125rem] font-body font-extrabold">Ver todas</button>
    </div>
  );
}

/* O FUNIL. No celular cada etapa ocupa a largura inteira (358px em 390) e a
   rolagem para sempre numa etapa (scroll-snap). As pílulas em cima mostram em
   qual etapa a pessoa está e quantas pastas tem em cada uma. No computador
   continuam as cinco colunas lado a lado, com arrastar. */
function Funil({ rows, hoje, filtrando, onOpen, onMais, onAvancar, onNova }: {
  rows: CollabWithDeliverables[]; hoje: string; filtrando: boolean;
} & Acoes) {
  const isMobile = useIsMobile();
  const arrastar = useDragScroll<HTMLDivElement>();
  const quadro = useRef<HTMLDivElement | null>(null);
  const pilulas = useRef<HTMLDivElement | null>(null);
  const [etapa, setEtapa] = useState(0);

  const colunas = useMemo(() => COLLAB_STATUSES.map((s) => {
    const itens = ordenarPorUrgencia(rows.filter((c) => c.status === s), hoje);
    return { s, itens, soma: itens.reduce((t, c) => t + (c.value ?? 0), 0) };
  }), [rows, hoje]);

  // O mesmo elemento serve à rolagem com o mouse (useDragScroll) e à conta da etapa.
  const juntarRefs = useCallback((el: HTMLDivElement | null) => {
    quadro.current = el;
    arrastar(el);
  }, [arrastar]);

  // Qual coluna está na tela: a que tem a borda esquerda mais perto da rolagem.
  const aoRolar = () => {
    const el = quadro.current;
    if (!el) return;
    let perto = 0, menor = Infinity;
    Array.from(el.children).forEach((filho, i) => {
      const d = Math.abs((filho as HTMLElement).offsetLeft - el.offsetLeft - el.scrollLeft);
      if (d < menor) { menor = d; perto = i; }
    });
    setEtapa((a) => (a === perto ? a : perto));
  };
  const irPara = (i: number, suave = true) => {
    const el = quadro.current;
    const filho = el?.children[i] as HTMLElement | undefined;
    if (el && filho) el.scrollTo({ left: filho.offsetLeft - el.offsetLeft, behavior: suave ? "smooth" : "auto" });
  };
  // A pílula da etapa atual acompanha: fica sempre visível na fileira.
  useEffect(() => {
    const fila = pilulas.current;
    const p = fila?.children[etapa] as HTMLElement | undefined;
    if (fila && p) fila.scrollTo({ left: p.offsetLeft - fila.offsetLeft - (fila.clientWidth - p.offsetWidth) / 2, behavior: "smooth" });
  }, [etapa]);
  // Primeira abertura no celular: começa na primeira etapa que tem pasta.
  const jaPosicionou = useRef(false);
  useEffect(() => {
    if (!isMobile || jaPosicionou.current) return;
    jaPosicionou.current = true;
    const i = colunas.findIndex((c) => c.itens.length > 0);
    if (i > 0) requestAnimationFrame(() => irPara(i, false));
  }, [isMobile, colunas]);

  const soltar = (r: DropResult) => {
    if (!r.destination || r.destination.droppableId === r.source.droppableId) return;
    const c = rows.find((x) => x.id === r.draggableId);
    if (c) onAvancar(c, r.destination.droppableId as CollabStatus);
  };

  return (
    <>
      {/* Indicador de etapa (só celular). 44px de altura, rola pro lado se não couber. */}
      <div ref={pilulas} role="tablist" aria-label="Etapas do funil"
        className="md:hidden -mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {colunas.map(({ s, itens }, i) => (
          <button key={s} type="button" role="tab" aria-selected={etapa === i} onClick={() => irPara(i)}
            className={cn("h-11 shrink-0 whitespace-nowrap rounded-2xl border px-3.5 text-[0.8125rem] font-body font-extrabold text-[#1d1b18] transition-opacity",
              etapa === i ? "border-foreground" : "border-transparent opacity-60")}
            style={{ background: STATUS_PILULA[s] }}>
            {COLLAB_STATUS_LABEL[s]} <span className="tabular-nums opacity-70">{itens.length}</span>
          </button>
        ))}
      </div>

      <DragDropContext onDragEnd={soltar}>
        {/* Clicar no vazio e arrastar pro lado rola o funil (só mouse). */}
        <div ref={juntarRefs} onScroll={aoRolar}
          className="flex gap-3 overflow-x-auto pb-3 -mx-4 px-4 scroll-px-4 md:mx-0 md:px-0 snap-x snap-mandatory md:snap-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {colunas.map(({ s, itens, soma }) => (
            <Droppable droppableId={s} key={s}>
              {(prov, snap) => (
                <section ref={prov.innerRef} {...prov.droppableProps} aria-label={COLLAB_STATUS_LABEL[s]}
                  className={cn("w-full md:w-auto md:min-w-[210px] md:flex-1 shrink-0 md:shrink snap-start snap-always rounded-[22px] border border-dashed border-[#D8CFB6] dark:border-border bg-[#FBF8F1] dark:bg-muted/30 p-2.5 transition-colors",
                    snap.isDraggingOver && "bg-[#F3ECDC] dark:bg-muted/60")}>
                  <div className="flex items-center gap-2 pl-0.5">
                    <span className="rounded-md border border-border px-2 py-0.5 text-[0.71875rem] font-body font-bold text-[#1d1b18]" style={{ background: STATUS_PILULA[s] }}>
                      {COLLAB_STATUS_LABEL[s]}
                    </span>
                    <span className="grid h-5 min-w-5 place-items-center rounded-full border border-border bg-card px-1.5 text-[0.6875rem] font-body font-bold tabular-nums">{itens.length}</span>
                    <span className="min-w-0 flex-1 truncate text-right text-[1.0625rem] leading-tight text-muted-foreground" style={MAO}>
                      {soma > 0 ? `${brlReais(soma)} ${MAO_DA_COLUNA[s]}` : ""}
                    </span>
                    {s !== "pago" ? (
                      <button type="button" onClick={() => onNova(s)} aria-label={`Nova collab em ${COLLAB_STATUS_LABEL[s]}`}
                        className="-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground hover:bg-card">
                        <Plus className="h-5 w-5" />
                      </button>
                    ) : <span className="h-11" />}
                  </div>
                  <div className="mt-1 flex flex-col gap-3 min-h-[40px]">
                    {itens.map((c, i) => (
                      <Draggable draggableId={c.id} index={i} key={c.id} isDragDisabled={isMobile}>
                        {(dp, ds) => (
                          <div ref={dp.innerRef} {...dp.draggableProps} {...dp.dragHandleProps}>
                            <Pasta c={c} hoje={hoje} arrastando={ds.isDragging} onOpen={onOpen} onMais={onMais} onAvancar={onAvancar} />
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {prov.placeholder}
                    {itens.length === 0 && (
                      s === "pago"
                        ? <p className="rounded-2xl border border-dashed border-border px-3 py-5 text-center text-[0.8125rem] font-body text-muted-foreground">O que cair neste mês aparece aqui.</p>
                        : (
                          <button type="button" onClick={() => onNova(s)}
                            className="min-h-[72px] rounded-2xl border border-dashed border-border px-3 text-[0.8125rem] font-body font-semibold text-muted-foreground hover:text-foreground">
                            {filtrando ? "Nada nesta etapa com o filtro" : `+ Collab em ${COLLAB_STATUS_LABEL[s]}`}
                          </button>
                        )
                    )}
                  </div>
                </section>
              )}
            </Droppable>
          ))}
        </div>
      </DragDropContext>
      <p className="mt-1 text-right text-[0.9375rem] text-muted-foreground hidden md:block" style={MAO}>arraste a pasta de uma coluna pra outra</p>
      <p className="mt-1 text-center text-[0.9375rem] text-muted-foreground md:hidden" style={MAO}>deslize pro lado pra trocar de etapa</p>
    </>
  );
}

const COR_PRAZO = {
  atraso: "bg-[#FFE0D6] text-[#9A2A0A] border-[#EB4918]",
  perto: "bg-[#FFF3A8] text-[#5A4400] border-[#E0C75A]",
  ok: "bg-card text-foreground border-border",
} as const;

/** Etiqueta de prazo com marcador de atraso ou de perto. */
function Prazo({ c, hoje }: { c: CollabWithDeliverables; hoje: string }) {
  const p = prazoDaCollab(c, hoje);
  if (!p) return null;
  return <span className={cn("rounded-full border px-2 py-px text-[0.6875rem] font-body font-bold tabular-nums whitespace-nowrap", COR_PRAZO[p.tom])}>{p.texto}</span>;
}

function Progresso({ c }: { c: CollabWithDeliverables }) {
  if (c.total === 0) return null;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Quadradinhos c={c} />
      <span className="text-[0.6875rem] font-body font-bold tabular-nums text-muted-foreground">{c.done}/{c.total}</span>
    </span>
  );
}

/* A pasta: aba em cima, clipe no canto. Tocar abre o contrato; embaixo, o botão
   que avança de etapa em um toque e os três pontinhos (os dois com 44px). */
function Pasta({ c, hoje, arrastando, onOpen, onMais, onAvancar }: {
  c: CollabWithDeliverables; hoje: string; arrastando: boolean;
} & Omit<Acoes, "onNova">) {
  const prazo = prazoDaCollab(c, hoje);
  const atrasada = prazo?.tom === "atraso";
  const passo = proximoPasso(c);
  const avancar = passo.avancar;
  return (
    <div className={cn("group relative pt-3", arrastando && "rotate-2")}>
      <span aria-hidden className={cn("absolute left-3 top-0 h-4 w-16 rounded-t-lg border border-b-0 border-border",
        atrasada ? "bg-[#FFE0D6]" : "bg-card")} />
      <div className={cn("relative rounded-xl rounded-tl-none border border-border bg-card transition-transform md:group-hover:-translate-y-0.5",
        atrasada && "border-[#EB4918] ring-2 ring-[#EB4918]/25")}>
        <Clipe className="right-3 -top-3" />
        <button type="button" onClick={() => onOpen(c)} className="block w-full px-3 pb-2 pt-2.5 text-left">
          <span className="block pr-5 text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground truncate">{linhaDaProposta(c)}</span>
          <span className="mt-0.5 block font-display font-extrabold text-[0.96875rem] leading-tight text-foreground break-words">{c.brand}</span>
          <span className="mt-0.5 block text-[0.8125rem] font-body font-bold tabular-nums text-foreground">{c.value != null ? brlReais(c.value) : "cachê a definir"}</span>
          {(c.total > 0 || prazo) && (
            <span className="mt-2 flex flex-wrap items-center gap-2"><Progresso c={c} /><Prazo c={c} hoje={hoje} /></span>
          )}
          {c.status !== "pago" && (
            <span className="mt-2 block text-[0.75rem] font-body text-muted-foreground">
              Próximo: <span className="font-bold text-foreground">{passo.texto}</span>
            </span>
          )}
        </button>
        <div className="flex items-center gap-1 border-t border-dashed border-border py-1 pl-2 pr-1">
          {avancar ? (
            <button type="button" onClick={() => onAvancar(c, avancar.para)}
              className="tom-claro inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-body font-extrabold">
              <ArrowRight className="h-4 w-4 shrink-0" /> <span className="truncate">{avancar.rotulo}</span>
            </button>
          ) : (
            <span className="flex-1 pl-1"><Carimbo cor="#00A652">pago {dataCurta(c.updated_at.slice(0, 10))}</Carimbo></span>
          )}
          <button type="button" onClick={() => onMais(c)} aria-label={`Mais ações de ${c.brand}`}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
            <MoreHorizontal className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* Linha de lista: o mesmo que a pasta mostra, numa linha. */
function Linha({ c, hoje, etapa, onOpen, onMais }: {
  c: CollabWithDeliverables; hoje: string; etapa?: boolean;
  onOpen: (c: CollabWithDeliverables) => void; onMais: (c: CollabWithDeliverables) => void;
}) {
  const passo = proximoPasso(c);
  return (
    <div className="flex items-center gap-1 rounded-[22px] border border-border bg-card py-1.5 pl-3.5 pr-1.5">
      <button type="button" onClick={() => onOpen(c)} className="min-w-0 flex-1 py-1.5 text-left">
        <span className="flex items-center gap-2">
          <span className="min-w-0 truncate font-display text-[0.9375rem] font-extrabold text-foreground">{c.brand}</span>
          {etapa && <span className="shrink-0 rounded-md border border-border px-1.5 text-[0.6875rem] font-body font-bold text-[#1d1b18]" style={{ background: STATUS_PILULA[c.status] }}>{COLLAB_STATUS_LABEL[c.status]}</span>}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[0.8125rem] font-body font-bold tabular-nums text-foreground">{c.value != null ? brlReais(c.value) : "a definir"}</span>
          <Progresso c={c} />
          <Prazo c={c} hoje={hoje} />
        </span>
        <span className="mt-1 block truncate text-[0.75rem] font-body text-muted-foreground">
          {c.status === "pago" ? `pago em ${dataCurta(c.updated_at.slice(0, 10))}` : c.archived ? "arquivada" : `Próximo: ${passo.texto}`}
        </span>
      </button>
      <button type="button" onClick={() => onMais(c)} aria-label={`Mais ações de ${c.brand}`}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
        <MoreHorizontal className="h-5 w-5" />
      </button>
    </div>
  );
}

/* LISTA agrupada por etapa, com "+" em cada uma. Dentro da etapa, o que vence
   antes vem primeiro. */
function Lista({ rows, hoje, filtrando, onOpen, onMais, onNova }: {
  rows: CollabWithDeliverables[]; hoje: string; filtrando: boolean;
} & Acoes) {
  return (
    <div className="space-y-4">
      {COLLAB_STATUSES.map((s) => {
        const itens = ordenarPorUrgencia(rows.filter((c) => c.status === s), hoje);
        // Com filtro ligado, etapa vazia some; sem filtro ela fica, pra ter onde tocar no "+".
        if (itens.length === 0 && (filtrando || s === "pago")) return null;
        const soma = itens.reduce((t, c) => t + (c.value ?? 0), 0);
        return (
          <section key={s} aria-label={COLLAB_STATUS_LABEL[s]}>
            <div className="mb-1 flex items-center gap-2">
              <span className="rounded-md border border-border px-2 py-0.5 text-[0.71875rem] font-body font-bold text-[#1d1b18]" style={{ background: STATUS_PILULA[s] }}>{COLLAB_STATUS_LABEL[s]}</span>
              <span className="text-[0.75rem] font-body font-bold tabular-nums text-muted-foreground">{itens.length}</span>
              <span className="min-w-0 flex-1 truncate text-right text-[0.8125rem] font-body font-bold tabular-nums text-foreground">{soma > 0 ? brlReais(soma) : ""}</span>
              {s !== "pago"
                ? <button type="button" onClick={() => onNova(s)} aria-label={`Nova collab em ${COLLAB_STATUS_LABEL[s]}`}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground hover:bg-muted"><Plus className="h-5 w-5" /></button>
                : <span className="h-11" />}
            </div>
            <div className="space-y-2">
              {itens.map((c) => <Linha key={c.id} c={c} hoje={hoje} onOpen={onOpen} onMais={onMais} />)}
              {itens.length === 0 && <p className="rounded-[22px] border border-dashed border-border px-4 py-3 text-[0.8125rem] font-body text-muted-foreground">Nada em {COLLAB_STATUS_LABEL[s].toLowerCase()}.</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* HISTÓRICO: o que já foi pago, somado por mês (inclusive as arquivadas, porque
   o dinheiro entrou do mesmo jeito), e depois as arquivadas que não fecharam. */
function Historico({ collabs, hoje, onOpen, onMais }: { collabs: CollabWithDeliverables[]; hoje: string } & Pick<Acoes, "onOpen" | "onMais">) {
  const meses = useMemo(() => historicoPorMes(collabs), [collabs]);
  const naoFecharam = useMemo(() => collabs.filter((c) => c.archived && c.status !== "pago"), [collabs]);
  const ano = hoje.slice(0, 4);
  const noAno = meses.filter((m) => m.mes.startsWith(ano));
  const totalAno = noAno.reduce((t, m) => t + m.total, 0);
  const qtdAno = noAno.reduce((t, m) => t + m.itens.length, 0);

  if (meses.length === 0 && naoFecharam.length === 0) {
    return (
      <div className="rounded-[22px] border-2 border-dashed border-border px-6 py-10 text-center">
        <p className="font-display font-extrabold text-[1.0625rem] text-foreground">Seu histórico começa no primeiro Pix</p>
        <p className="mx-auto mt-1 max-w-sm text-[0.8125rem] font-body text-muted-foreground">Quando você marca uma collab como paga, ela vem pra cá somada por mês. As arquivadas também ficam guardadas aqui.</p>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {meses.length > 0 && (
        <div className="tom-claro rounded-[22px] px-4 py-3">
          <p className="text-[0.6875rem] font-body font-bold uppercase tracking-wider opacity-80">Recebido em {ano}</p>
          <p className="font-display text-[1.5rem] font-extrabold leading-tight tabular-nums">{brlReais(totalAno)}</p>
          <p className="text-[0.75rem] font-body opacity-80">{qtdAno} {qtdAno === 1 ? "collab paga" : "collabs pagas"}{qtdAno > 0 ? ` · média de ${brlReais(totalAno / qtdAno)}` : ""}</p>
        </div>
      )}
      {meses.map((m) => (
        <section key={m.mes} aria-label={m.rotulo}>
          <div className="mb-2 flex items-baseline gap-2">
            <h2 className="min-w-0 flex-1 truncate font-display text-[1rem] font-extrabold text-foreground first-letter:uppercase">{m.rotulo}</h2>
            <span className="text-[0.75rem] font-body text-muted-foreground tabular-nums">{m.itens.length} {m.itens.length === 1 ? "collab" : "collabs"}</span>
            <span className="font-display text-[1rem] font-extrabold tabular-nums text-[#017A3D] dark:text-[#3DDC84]">{brlReais(m.total)}</span>
          </div>
          <div className="space-y-2">{m.itens.map((c) => <Linha key={c.id} c={c} hoje={hoje} onOpen={onOpen} onMais={onMais} />)}</div>
        </section>
      ))}
      {naoFecharam.length > 0 && (
        <section aria-label="Arquivadas">
          <h2 className="mb-2 font-display text-[1rem] font-extrabold text-foreground">Arquivadas sem pagamento</h2>
          <div className="space-y-2">{naoFecharam.map((c) => <Linha key={c.id} c={c} hoje={hoje} etapa onOpen={onOpen} onMais={onMais} />)}</div>
        </section>
      )}
    </div>
  );
}

/* Tela vazia que ensina o caminho em três passos, no lugar de só "nenhuma collab". */
function Ensina({ onNova, onKit, temHistorico }: { onNova: () => void; onKit: () => void; temHistorico: boolean }) {
  const passos = [
    ["Anote a marca", "Chamou no direct? Marca, cachê e prazo em 10 segundos."],
    ["Mande o orçamento", "O Cria gera o link; a marca aceita e você acompanha as entregas."],
    ["Marque como pago", "O Pix caiu: a collab vai pro Histórico e soma no mês."],
  ];
  return (
    <div className="rounded-[22px] border-2 border-dashed border-border px-5 py-8">
      <div className="tom-forte mx-auto grid h-12 w-12 place-items-center rounded-2xl"><Handshake className="h-6 w-6" /></div>
      <p className="mt-3 text-center font-display text-[1.125rem] font-extrabold text-foreground">
        {temHistorico ? "Nenhuma collab em aberto" : "Suas publis num lugar só"}
      </p>
      <ol className="mx-auto mt-4 max-w-sm space-y-3">
        {passos.map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="tom-claro grid h-7 w-7 shrink-0 place-items-center rounded-full text-[0.8125rem] font-body font-extrabold">{i + 1}</span>
            <span className="min-w-0">
              <span className="block text-[0.875rem] font-body font-extrabold text-foreground">{t}</span>
              <span className="block text-[0.8125rem] font-body text-muted-foreground">{d}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="mx-auto mt-5 grid max-w-sm gap-2">
        <button type="button" onClick={onNova} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#EB4918] px-5 text-[0.9375rem] font-body font-extrabold text-white">
          <Plus className="h-4 w-4" /> Anotar uma collab
        </button>
        <button type="button" onClick={onKit} className="h-11 rounded-full text-[0.8125rem] font-body font-bold text-muted-foreground hover:text-foreground">
          Ainda sem proposta? Monte seu Mídia Kit
        </button>
      </div>
    </div>
  );
}
