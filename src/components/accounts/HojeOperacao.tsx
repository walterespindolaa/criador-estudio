import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, ChevronRight, Clock, CreditCard, FileText, ListChecks, RotateCcw, Send, TriangleAlert, Video, Briefcase, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { AcoesDeRevisao } from "@/components/accounts/RevisaoDaEntrega";
import { useAssumirRevisao } from "@/hooks/useParceiro";
import type { OpFiltro, OpGroup, OpKind, OpSignal } from "@/hooks/useOperationSignals";
import { CartaoCriador, Etiqueta } from "@/components/visual/Criador";
import type { Tom } from "@/lib/visualCriador";

/* ═══════════════════════════════════════════════════════════════════════════
   HOJE NO TOPO DO INÍCIO DA SOCIAL MÍDIA (Walter, 29/11/2026; plano do Cria
   completo, fase 3, mockup aprovado: https://claude.ai/artifact/BCaCRHdA1ka6mRwiRzTqiP)

   O feed "Sua operação hoje" morava no fim do Início e a social mídia juntava
   o dia dela em vários lugares. Agora é uma lista só, de todos os clientes,
   em grupos por urgência (Urgente, Pra hoje, Nos próximos dias e as demandas
   de quem também é parceira), com filtros no topo. Cada linha abre o item
   exato; a entrega da equipe já traz o Tá ok e o Pedir ajuste na linha.
   Cores só por token do tema, pra nascer pronta pro modo escuro.
   ═══════════════════════════════════════════════════════════════════════════ */

const TOM = {
  laranja: "bg-[hsl(var(--cria-laranja)/0.14)] text-[hsl(var(--cria-laranja))]",
  verde: "bg-[hsl(var(--cria-verde)/0.14)] text-[hsl(var(--cria-verde))]",
  azul: "bg-[hsl(var(--cria-azul)/0.12)] text-[hsl(var(--cria-azul))]",
  lilas: "bg-[hsl(var(--cria-lilas)/0.18)] text-[hsl(var(--cria-lilas))]",
  rosa: "bg-[hsl(var(--cria-rosa)/0.18)] text-[hsl(var(--cria-rosa))]",
  amarelo: "bg-[hsl(var(--cria-amarelo)/0.28)] text-foreground",
};
const KIND: Record<OpKind, { icon: LucideIcon; tom: keyof typeof TOM }> = {
  aprovacao: { icon: Clock, tom: "laranja" },
  ajuste: { icon: RotateCcw, tom: "laranja" },
  entrega: { icon: CheckCircle2, tom: "verde" },
  demanda: { icon: TriangleAlert, tom: "lilas" },
  captacao: { icon: Video, tom: "rosa" },
  tarefa: { icon: ListChecks, tom: "amarelo" },
  post: { icon: Send, tom: "verde" },
  semana: { icon: CalendarClock, tom: "amarelo" },
  mensalidade: { icon: CreditCard, tom: "azul" },
  contrato: { icon: FileText, tom: "azul" },
  parceira: { icon: Briefcase, tom: "lilas" },
};
// Visual criador (01/12/2026): cada grupo ganha etiqueta colorida no lugar da bolinha.
const GRUPOS: { id: OpGroup; label: string; tom: Tom }[] = [
  { id: "agora", label: "Urgente", tom: "laranja" },
  { id: "hoje", label: "Pra hoje", tom: "amarelo" },
  { id: "proximos", label: "Nos próximos dias", tom: "areia" },
  { id: "parceira", label: "Suas demandas como parceira", tom: "lilas" },
];
const FILTROS: { id: OpFiltro | null; label: string }[] = [
  { id: null, label: "Tudo" },
  { id: "aprovar", label: "Aprovar" },
  { id: "equipe", label: "Equipe" },
  { id: "agenda", label: "Agenda" },
  { id: "dinheiro", label: "Dinheiro" },
];
// No celular, cada grupo mostra até 5 e o resto abre num toque (lista longa vira passos).
const POR_GRUPO = 5;

/* Linha em bloco arredondado (visual criador, 01/12/2026). Urgente com fundo
   laranja clarinho; o resto com o fundo areia do cartão. */
const FUNDO_LINHA = "rounded-2xl bg-muted/60";
const FUNDO_URGENTE = "rounded-2xl bg-[#FFF1EC] dark:bg-[hsl(var(--cria-laranja)/0.14)]";

function Linha({ s }: { s: OpSignal }) {
  const navigate = useNavigate();
  const assumir = useAssumirRevisao();
  const k = KIND[s.kind];
  const Icon = k.icon;
  const conteudo = (
    <>
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", TOM[k.tom])}><Icon className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.90625rem] font-body font-extrabold leading-tight text-foreground">{s.title}</span>
        <span className="mt-0.5 block text-[0.78125rem] font-body leading-snug text-muted-foreground">
          {s.clientName && <b className="font-bold text-foreground">{s.clientName}</b>}
          {s.clientName && s.sub ? " · " : ""}{s.sub}
        </span>
        {s.quote && !s.revisao && <span className="mt-1 block text-[0.78125rem] font-body italic text-muted-foreground line-clamp-2">"{s.quote}"</span>}
      </span>
      {s.hora && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] font-bold tabular-nums text-foreground">{s.hora}</span>}
    </>
  );
  if (s.revisao) {
    const rev = s.revisao;
    return (
      <div className={cn("px-3.5 py-3", s.group === "agora" ? FUNDO_URGENTE : FUNDO_LINHA)}>
        <button type="button" onClick={() => navigate(s.to)} className="flex w-full items-center gap-3 text-left">
          {conteudo}
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
        <div className="mt-2.5 sm:pl-[52px]">
          <AcoesDeRevisao postId={rev.postId} nomeParceiro={rev.parceiroNome} compacto grande pedidoCliente={rev.pedido}
            onAbrirPost={() => navigate(s.to)}
            onEuResolvo={() => assumir.mutate(rev.postId, {
              onSuccess: () => toast.success("Ficou com você. A peça saiu da revisão.", { action: { label: "Abrir o post", onClick: () => navigate(s.to) } }),
            })} />
        </div>
      </div>
    );
  }
  return (
    <button type="button" onClick={() => navigate(s.to)}
      className={cn("flex min-h-[64px] w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:brightness-[0.98]", s.group === "agora" ? FUNDO_URGENTE : FUNDO_LINHA)}>
      {conteudo}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

export function HojeOperacao({ signals }: { signals: OpSignal[] }) {
  const [filtro, setFiltro] = useState<OpFiltro | null>(null);
  const [abertos, setAbertos] = useState<Set<OpGroup>>(new Set());
  if (signals.length === 0) return null;
  const visiveis = filtro ? signals.filter((s) => s.filtro === filtro) : signals;
  const contar = (f: OpFiltro | null) => (f ? signals.filter((s) => s.filtro === f).length : signals.length);

  return (
    // Cartão com faixa laranja (visual criador, Walter, 01/12/2026, mockup aprovado).
    <div data-tour="gh-hoje">
    <CartaoCriador tom="laranja" titulo="Hoje" sub="de todos os clientes"
      direita={<span className="rounded-full bg-white px-3 py-1 text-[0.8125rem] font-body font-extrabold text-[#EA4918]">{signals.length} {signals.length === 1 ? "item" : "itens"}</span>}>
      {/* Filtros no topo: rolam de lado no celular, quebram linha do sm pra cima. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
        {FILTROS.map((f) => {
          const n = contar(f.id);
          if (f.id && n === 0) return null;
          const on = filtro === f.id;
          return (
            <button key={f.label} type="button" onClick={() => setFiltro(f.id)} aria-pressed={on}
              className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[0.8125rem] font-body font-bold transition-colors",
                on ? "border-foreground bg-foreground text-background" : "border-[var(--borda-criador)] bg-background text-muted-foreground hover:text-foreground")}>
              {f.label} <span className={on ? "text-background" : "text-foreground"}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* UMA LISTA SÓ (Gabriela, 30/11/2026: "nao gosto muito dessa visao, fica
          meio baguncado pra pessoa se quiser bater foto"; Walter escolheu "Uma
          lista só"). Antes eram três colunas no computador. Agora os grupos
          ficam um embaixo do outro em qualquer tela. */}
      <div className="mt-1">
        {GRUPOS.map((g) => {
          const itens = visiveis.filter((s) => s.group === g.id);
          if (itens.length === 0) return null;
          const aberto = abertos.has(g.id);
          const mostra = aberto ? itens : itens.slice(0, POR_GRUPO);
          return (
            <div key={g.id}>
              <p className="mb-2 mt-4 flex items-center gap-2 px-0.5">
                <Etiqueta fixo tom={g.tom} className="rounded-lg uppercase tracking-wider">{g.label} · {itens.length}</Etiqueta>
              </p>
              <div className="flex flex-col gap-2">
                {mostra.map((s) => <Linha key={s.id} s={s} />)}
              </div>
              {itens.length > POR_GRUPO && (
                <button type="button" onClick={() => setAbertos((a) => { const n = new Set(a); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; })}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl text-[0.8125rem] font-body font-bold text-primary hover:underline">
                  {aberto ? "Mostrar menos" : `Mostrar mais ${itens.length - POR_GRUPO}`}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {visiveis.length === 0 && (
        <p className="mt-3 rounded-2xl border border-dashed border-border px-4 py-6 text-center text-[0.8125rem] font-body text-muted-foreground">Nada deste tipo pra hoje.</p>
      )}
    </CartaoCriador>
    </div>
  );
}
