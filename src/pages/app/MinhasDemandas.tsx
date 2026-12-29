import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useCrmClient } from "@/hooks/useCrm";
import { useProfile } from "@/hooks/useProfile";
import { useMeuCodigoParceiro } from "@/hooks/useTeam";
import { motion } from "framer-motion";
import {
  AlarmClock, Briefcase, CalendarClock, Check, CheckCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock, PenLine,
  Copy as CopyIcon, ExternalLink, Folder, ImagePlus, Link2, Loader2, MessageCircle, Palette,
  History, MapPin, PauseCircle, Pencil, Play, Plus, RotateCcw, Send, Sparkles, StickyNote, Trash2, X, AlertCircle,
} from "lucide-react";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatColorVars, FORMAT_CHIP_SOLID_CLASS, FORMAT_CHIP_SOFT_CLASS } from "@/lib/format-colors";
import { hojeBR } from "@/lib/date-br";
import { hrefSeguro } from "@/lib/href-seguro";
import { parseRefLinks, refLinkHref, refLinkLabel } from "@/lib/refLinks";
import { PainelDaAgenciaNoCard } from "@/components/accounts/RevisaoDaEntrega";
import { MateriaisDoParceiro } from "@/components/parceiro/MateriaisDoParceiro";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { FichaDaMarca } from "@/pages/parceiro/Marcas";
import { ErroAoCarregar } from "@/components/shared/ErroAoCarregar";
import { confirmar } from "@/components/shared/Confirm";
import { foiVista } from "@/lib/caixaMensagens";
import { useConversasDoParceiro, useVistoPeloOutro } from "@/hooks/useMensagensParceiro";
import { brlReais } from "@/lib/money";
import { CamadaDeAlfinetes, segundoBonito } from "@/components/shared/CamadaDeAlfinetes";
import { GaleriaDePecas } from "@/components/shared/GaleriaDePecas";
import { BaixarMidiasDoPost } from "@/components/kanban/BaixarMidiasDoPost";
import { ContratoDaDemanda } from "@/components/contratos/ContratoDaDemanda";
import {
  ROTULO_PAPEL, useAcoesDoParceiro, useCardDoParceiro, useConversaDoCard, useCoresDasAgencias, useEntreguesDoParceiro,
  useFilaDoParceiro, useMarcarConversaLida, useAcompanhamento, useMarcarVisto, rotuloVisto, useMeusCaches, useMinhasAgencias, useMinhasMarcas, usePausadoEmTudo, useProporPrazo, useResolverPrazoSugerido, useVersoesDaPeca, useEntregasRemoviveis, useMarcarUrgente, useEditarAjuste,
  type CardAberto, type CardDaFila, type EntregueDoParceiro, type MarcaDoParceiro, type MarcaLiberada, type VersaoDaPeca,
  useApagarMensagem,
} from "@/hooks/useParceiro";
import {
  useEtapasPessoais, useMetasDosCards, useSalvarCardMeta,
  type CardMeta, type EtapaPessoal,
} from "@/hooks/useParceiroPessoal";

/* ═══════════════════════════════════════════════════════════════════════════
   MINHAS DEMANDAS, a tela do parceiro (designer, editor, copy)

   É a fila por prazo do protótipo: tudo que foi delegado pra pessoa, de TODAS
   as agências que a acoplaram, agrupado por dia de entrega e com o card
   abrindo por cima. Quadro, semana e mês vêm na fase 2; esta é a visão que
   responde "o que eu faço hoje?".
   ═══════════════════════════════════════════════════════════════════════════ */

const FORMATO: Record<string, string> = {
  reels: "Reels", carrossel: "Carrossel", foto: "Estático", story: "Story",
  video: "Vídeo", shorts: "Shorts", live: "Live",
};

const dataBR = (iso: string | null) => {
  if (!iso) return null;
  const [a, m, d] = iso.split("-").map(Number);
  if (!a || !m || !d) return null;
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
};

/** Agrupa por dia de entrega, com os sem prazo no fim ("Combinar prazo"). */
function porDia(cards: CardDaFila[]) {
  const mapa = new Map<string, CardDaFila[]>();
  /* URGENTE PRIMEIRO (15/10/2026): o que a social mídia marcou como prioridade
     vira um grupo próprio no topo, mesmo com prazo mais longo. */
  const urgentes = cards.filter((c) => c.urgente);
  for (const c of cards) {
    if (c.urgente) continue;
    const chave = c.prazo_producao ?? "sem-prazo";
    mapa.set(chave, [...(mapa.get(chave) ?? []), c]);
  }
  const dias = [...mapa.entries()].sort(([a], [b]) => {
    if (a === "sem-prazo") return 1;
    if (b === "sem-prazo") return -1;
    return a.localeCompare(b);
  });
  return urgentes.length ? [["urgente", urgentes] as [string, CardDaFila[]], ...dias] : dias;
}

function rotuloDoDia(chave: string, hoje: string): { titulo: string; tom: "hoje" | "perto" | "folga" | "atrasado" } {
  if (chave === "urgente") return { titulo: "Urgente", tom: "atrasado" };
  if (chave === "sem-prazo") return { titulo: "Sem prazo combinado", tom: "folga" };
  const [a, m, d] = chave.split("-").map(Number);
  const rot = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${a}`;
  if (chave < hoje) return { titulo: `Atrasado · ${rot}`, tom: "atrasado" };
  if (chave === hoje) return { titulo: "Hoje", tom: "hoje" };
  const amanha = new Date(a, m - 1, d - 1).toISOString().slice(0, 10) === hoje;
  return amanha ? { titulo: "Amanhã", tom: "perto" } : { titulo: rot, tom: "folga" };
}

/** Selo vermelho de prioridade (15/10/2026). */
const SeloUrgente = () => (
  <span className="inline-flex items-center gap-1 rounded-full bg-red-600 text-white text-[0.6875rem] font-extrabold pl-1 pr-2 py-0.5">
    <AlertCircle className="h-3 w-3" strokeWidth={3} /> Urgente
  </span>
);

/** Selo âmbar de pausa esperando material ou briefing (Walter e Agatha, 09/11/2026). */
const SeloImpedimento = ({ motivo }: { motivo: string }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[0.6875rem] font-bold px-2 py-0.5 max-w-full">
    <PauseCircle className="h-3 w-3 shrink-0 text-amber-700" strokeWidth={2.5} />
    <span className="truncate">Pausado: {motivo}</span>
  </span>
);

const EstadoPill = ({ s }: { s: CardDaFila["producao_status"] }) => (
  <span className={cn("shrink-0 text-[0.75rem] font-bold px-3 py-1.5 rounded-full",
    // Walter, 29/12/2026: "Novo" saiu do preto pro laranja, sem selecionado preto na tela.
    s === "aguardando" && "bg-[#EA4918] text-white",
    s === "em_producao" && "bg-blue-100 text-blue-700",
    s === "ajuste" && "bg-violet-100 text-violet-700",
    s === "entregue" && "bg-green-100 text-green-700")}>
    {s === "aguardando" ? "Novo" : s === "em_producao" ? "Fazendo" : s === "ajuste" ? "Ajuste" : "Entregue"}
  </span>
);

/* ═══ A FAIXA DO DIA (Walter, 18/10/2026, mockup aprovado) ═══════════════
   Os quatro cartões de antes eram sem vida e ENGANAVAM: com uma peça atrasada
   na fila, os quatro mostravam zero, porque "atrasada" não tinha contador.
   Agora: uma frase que diz o que fazer primeiro, o anel "em dia" (peças no
   prazo sobre peças na fila) e os números em blocos com ícone. O que pede
   atenção pulsa; zero fica apagado, sem gritar. "Voltou pra ajuste" só ocupa
   lugar quando existe ajuste. */
type BlocoDoDia = { v: number; l: string; Icon: typeof AlarmClock; fundo: string; cor: string; alerta?: boolean };

function FaixaDoDia({ nome, total, atrasadas, venceHoje, fazendo, emAjuste, entregues30, prazosPraConfirmar }: {
  nome: string | null; total: number; atrasadas: number; venceHoje: number; fazendo: number;
  emAjuste: number; entregues30: number; prazosPraConfirmar: number;
}) {
  const hora = new Date().getHours();
  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const primeiro = (nome ?? "").trim().split(/\s+/)[0];
  const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);
  const depois = prazosPraConfirmar > 0
    ? ` ${plural(prazosPraConfirmar, "1 prazo espera", `${prazosPraConfirmar} prazos esperam`)} o seu ok.`
    : "";
  let titulo: string;
  let sub: string;
  if (atrasadas > 0) {
    titulo = `Tem ${atrasadas} ${plural(atrasadas, "peça atrasada", "peças atrasadas")}.`;
    sub = `Comece ${plural(atrasadas, "por ela", "por elas")}.${depois ? ` Depois,${depois}` : ""}`;
  } else if (venceHoje > 0) {
    titulo = `${venceHoje} ${plural(venceHoje, "peça vence", "peças vencem")} hoje.`;
    sub = `O resto está no prazo.${depois}`;
  } else if (total > 0) {
    titulo = "Tudo em dia.";
    sub = `${total} ${plural(total, "peça na fila", "peças na fila")}, nenhuma atrasada.${depois}`;
  } else {
    titulo = "Fila livre por agora.";
    sub = "Quando uma agência te mandar peça, ela aparece aqui.";
  }
  const emDia = Math.max(0, total - atrasadas);
  const pct = total > 0 ? emDia / total : 1;
  const R = 34;
  const C = 2 * Math.PI * R;

  const blocos: BlocoDoDia[] = [
    { v: atrasadas, l: plural(atrasadas, "Atrasada", "Atrasadas"), Icon: AlarmClock, fundo: "bg-red-100 dark:bg-red-500/15", cor: "text-red-600", alerta: atrasadas > 0 },
    emAjuste > 0
      ? { v: emAjuste, l: "Voltou pra ajuste", Icon: RotateCcw, fundo: "bg-violet-100 dark:bg-violet-500/15", cor: "text-violet-600", alerta: true }
      : { v: venceHoje, l: "Vence hoje", Icon: CalendarClock, fundo: "bg-amber-100 dark:bg-amber-500/15", cor: "text-amber-600" },
    { v: fazendo, l: "Fazendo agora", Icon: PenLine, fundo: "bg-blue-100 dark:bg-blue-500/15", cor: "text-blue-600" },
    { v: entregues30, l: "Entregues em 30 dias", Icon: CheckCircle2, fundo: "bg-emerald-100 dark:bg-emerald-500/15", cor: "text-emerald-600" },
  ];

  return (
    <div data-tour="pd-resumo" className="relative overflow-hidden rounded-[26px] border border-orange-200/60 dark:border-white/10 bg-gradient-to-br from-orange-50 via-pink-50 to-violet-50 dark:from-orange-500/10 dark:via-pink-500/10 dark:to-violet-500/10 p-4 sm:p-6 mb-5">
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-orange-200/50 blur-[2px] dark:bg-orange-400/10" />
      <span aria-hidden className="pointer-events-none absolute right-36 -bottom-20 h-32 w-32 rounded-full bg-violet-200/50 blur-[2px] dark:bg-violet-400/10" />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[0.6875rem] font-body font-extrabold uppercase tracking-[0.09em] text-orange-800/80 dark:text-orange-300">
            Sua bancada · {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })}
          </p>
          <h2 className="font-display font-extrabold text-[1.3125rem] sm:text-[1.625rem] leading-tight text-foreground mt-1">
            <span className="hidden sm:inline">{saudacao}{primeiro ? `, ${primeiro}` : ""}. </span>{titulo}
          </h2>
          <p className="text-[0.8125rem] sm:text-sm font-body text-muted-foreground mt-1">{sub}</p>
        </div>
        <div className="relative h-[66px] w-[66px] sm:h-[84px] sm:w-[84px] shrink-0" title={`${emDia} de ${total} no prazo`}>
          <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
            <defs>
              <linearGradient id="anel-em-dia" x1="0" x2="1">
                <stop offset="0" stopColor="#EA4918" />
                <stop offset="1" stopColor="#e2407c" />
              </linearGradient>
            </defs>
            <circle cx="42" cy="42" r={R} strokeWidth="9" fill="none" className="stroke-orange-100 dark:stroke-white/10" />
            <circle cx="42" cy="42" r={R} strokeWidth="9" fill="none" stroke="url(#anel-em-dia)" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - pct)} className="transition-[stroke-dashoffset] duration-700" />
          </svg>
          <span className="absolute inset-0 grid place-items-center text-center leading-none">
            <span>
              <span className="block font-display font-extrabold text-base sm:text-xl text-foreground">{emDia}/{total}</span>
              <span className="block text-[0.6875rem] font-body font-bold text-muted-foreground mt-0.5">em dia</span>
            </span>
          </span>
        </div>
      </div>
      <div className="relative grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 mt-4 sm:mt-5">
        {blocos.map((b) => (
          <div key={b.l}
            className={cn("rounded-[18px] p-2.5 sm:p-3 flex items-center gap-2.5 sm:gap-3 transition-all",
              b.alerta && b.v > 0
                ? "bg-card border border-red-300/80 dark:border-red-500/40 shadow-[0_6px_18px_-10px_rgba(234,73,24,0.55)]"
                : "bg-white/75 dark:bg-white/5 border border-white/90 dark:border-white/10 backdrop-blur-sm",
              b.v === 0 && "opacity-60")}>
            <span className={cn("h-9 w-9 sm:h-10 sm:w-10 rounded-[13px] grid place-items-center shrink-0", b.fundo)}>
              <b.Icon className={cn("h-[18px] w-[18px]", b.cor)} strokeWidth={2.2} />
            </span>
            <span className="min-w-0">
              <span className={cn("flex items-center gap-1.5 font-display font-extrabold text-[1.375rem] sm:text-2xl leading-none",
                b.alerta && b.v > 0 ? b.cor : "text-foreground")}>
                {b.v}
                {b.alerta && b.v > 0 && (
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                  </span>
                )}
              </span>
              <span className="block text-[0.71875rem] sm:text-[0.75rem] font-body font-semibold text-muted-foreground mt-1 leading-tight">{b.l}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function MinhasDemandas() {
  const { data: todas = [], isLoading, isError, isFetching, refetch } = useFilaDoParceiro();
  const { data: agencias = [] } = useMinhasAgencias();
  const { data: cachesPorAgencia = [] } = useMeusCaches();
  const pausado = usePausadoEmTudo();
  const [aberto, setAberto] = useState<string | null>(null);
  const [visao, setVisao] = useState<"prazo" | "quadro" | "cliente" | "semana" | "mes">("prazo");
  /* FILTRAR POR AGÊNCIA (Walter, 09/09/2026): "não consigo clicar na social
     mídia e ver os clientes dela". As agências já estavam desenhadas no topo,
     mas eram enfeite. Agora cada uma é um botão que recorta a tela inteira
     naquela agência e joga na visão por cliente, que é o quadro dela. */
  const [soAgencia, setSoAgencia] = useState<string | null>(null);
  const fila = useMemo(
    () => (soAgencia ? todas.filter((c) => c.agencia_id === soAgencia) : todas),
    [todas, soAgencia]);
  /* FILTRO POR SITUAÇÃO E ATALHO DE ENTREGA (Walter, 29/12/2026, revisão da
     visão do prestador: "caminho rápido, situação à vista"). O resumo do topo
     continua contando a fila inteira; o filtro recorta só as visões de baixo.
     `entregarJa` abre o card direto no bloco de entrega. */
  const [soSituacao, setSoSituacao] = useState<"todas" | "atrasadas" | "hoje" | "aguardando" | "em_producao" | "ajuste">("todas");
  const [entregarJa, setEntregarJa] = useState(false);
  const abrirCard = (id: string | null, entregar = false) => { setEntregarJa(entregar); setAberto(id); };
  /* Falas da agência que ele ainda não leu, por peça (a mesma conta da tela
     Mensagens). Sem a migration da caixa, o mapa fica vazio e nada aparece. */
  const { data: caixaDePecas } = useConversasDoParceiro();
  const naoLidasPorPeca = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of caixaDePecas?.linhas ?? []) if (c.nao_lidas > 0) m.set(c.post_id, c.nao_lidas);
    return m;
  }, [caixaDePecas]);
  /* Quem se cadastrou como parceiro por conta própria ainda não tem agência
     nenhuma, e sem papel o quadro nascia sem etapas. O papel do perfil serve
     de base até a primeira agência acoplar (Walter, 09/09/2026). */
  const { profile } = useProfile();
  const papelDoPerfil = (profile as { parceiro_role?: string | null } | null)?.parceiro_role ?? null;
  const hoje = hojeBR();

  /* CHEGOU POR NOTIFICAÇÃO: ABRE O CARD (Walter, 14/09/2026).
     Os avisos apontavam pra cá sem dizer QUAL peça, e ele caía num quadro com
     dezenas de cards pra caçar o título que leu no aviso. Agora o gatilho manda
     `?post=<id>` e a tela abre a peça direto.
     Limpa o parâmetro da URL na mesma hora: se ficasse, fechar o card e dar
     F5 reabriria ele pra sempre, e o botão voltar do celular ficaria preso. */
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const id = params.get("post");
    if (!id) return;
    setAberto(id);
    const limpo = new URLSearchParams(params);
    limpo.delete("post");
    setParams(limpo, { replace: true });
  }, [params, setParams]);

  const filaVisivel = useMemo(() => fila.filter((c) =>
    soSituacao === "todas" ? true
      : soSituacao === "atrasadas" ? !!c.prazo_producao && c.prazo_producao < hoje && c.producao_status !== "entregue"
      : soSituacao === "hoje" ? c.prazo_producao === hoje
      : c.producao_status === soSituacao), [fila, soSituacao, hoje]);
  const grupos = useMemo(() => porDia(filaVisivel), [filaVisivel]);
  const venceHoje = fila.filter((c) => c.prazo_producao === hoje).length;
  const fazendo = fila.filter((c) => c.producao_status === "em_producao").length;
  const emAjuste = fila.filter((c) => c.producao_status === "ajuste").length;
  const abertas = fila.filter((c) => c.producao_status !== "entregue");
  const atrasadas = abertas.filter((c) => !!c.prazo_producao && c.prazo_producao < hoje).length;
  const prazosPraConfirmar = abertas.filter((c) => c.prazo_status === "proposto" || c.prazo_status === "negociando").length;
  const maiorCarga = Math.max(1, ...agencias.map((a) => a.abertos));
  const aReceber = (agenciaId: string) =>
    cachesPorAgencia.find((c) => c.manager_id === agenciaId)?.pendente ?? 0;
  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const entregues30 = agencias
    .filter((a) => !soAgencia || a.agencia_id === soAgencia)
    .reduce((t, a) => t + a.entregues_30d, 0);
  const navigate = useNavigate();
  const totalAReceber = cachesPorAgencia
    .filter((c) => !soAgencia || c.manager_id === soAgencia)
    .reduce((t, c) => t + (Number(c.pendente) || 0), 0);

  return (
    <div className="pb-20 md:pb-0">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        {/* O título mora na faixa do topo do ManagerLayout; aqui começa direto
            no resumo, como os módulos da social mídia fazem. */}
        {/* O RESUMO DO DIA: os quatro números que respondem "como estou?". O
            último (entregues em 30 dias) é a semente da cobrança por entrega. */}
        <FaixaDoDia nome={profile?.name ?? null} total={abertas.length} atrasadas={atrasadas}
          venceHoje={venceHoje} fazendo={fazendo} emAjuste={emAjuste} entregues30={entregues30}
          prazosPraConfirmar={prazosPraConfirmar} />

        {/* QUEM ME ACOPLOU: as agências, com a carga em cada uma. É o "não
            mostra quem tá vinculado a ele" resolvido, e a base da conversa de
            cobrança no fim do mês. */}
        {agencias.length > 0 && (
          <div data-tour="pd-agencias" className="mb-5">
            <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground mb-2 px-0.5">
              Trabalho com {agencias.length === 1 ? "esta agência" : `${agencias.length} agências`}
            </p>
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {agencias.map((a) => {
                const ativa = soAgencia === a.agencia_id;
                const receber = aReceber(a.agencia_id);
                return (
                  <button key={a.agencia_id} type="button"
                    onClick={() => { setSoAgencia(ativa ? null : a.agencia_id); if (!ativa) setVisao("cliente"); }}
                    className={cn("relative overflow-hidden rounded-[20px] border bg-card pl-4 pr-3.5 py-3 flex items-center gap-3 shrink-0 text-left transition-all hover:-translate-y-0.5",
                      ativa ? "border-primary ring-2 ring-primary/25 shadow-sm" : "border-border hover:border-primary/40 hover:shadow-sm")}>
                    {/* Fita de cor à esquerda: dá identidade sem pesar. */}
                    <span aria-hidden className="absolute inset-y-0 left-0 w-[5px] bg-gradient-to-b from-primary to-pink-500" />
                    <span className="w-11 h-11 rounded-full bg-gradient-to-br from-primary via-pink-500 to-violet-500 text-white grid place-items-center font-display font-extrabold text-base shrink-0 shadow-sm">
                      {a.agencia_nome.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[0.875rem] font-body font-bold text-foreground truncate max-w-[170px]">{a.agencia_nome}</span>
                      <span className="block text-[0.75rem] font-body text-muted-foreground">
                        {ROTULO_PAPEL[a.meu_papel] ?? a.meu_papel} · {a.abertos} na mão · {a.entregues_30d} entregues/30d
                      </span>
                      {/* Carga relativa: quanto desta agência está na sua mão,
                          comparado com a agência que mais te ocupa. */}
                      <span className="mt-2 block h-1.5 w-[150px] overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-primary transition-[width] duration-500"
                          style={{ width: `${Math.round((a.abertos / maiorCarga) * 100)}%` }} />
                      </span>
                    </span>
                    <span className="ml-2 shrink-0 text-right whitespace-nowrap">
                      {receber > 0 ? (
                        <>
                          <span className="block font-display font-extrabold text-[1.0625rem] leading-none text-emerald-600">{brl(receber)}</span>
                          <span className="block text-[0.6875rem] font-body text-muted-foreground mt-1">a receber</span>
                        </>
                      ) : null}
                      <span className={cn("block text-[0.6875rem] font-body font-bold", receber > 0 && "mt-0.5",
                        ativa ? "text-primary" : "text-muted-foreground/70")}>
                        {ativa ? "vendo só esta" : "ver clientes"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {soAgencia && (
              <button type="button" onClick={() => setSoAgencia(null)}
                className="mt-2 text-[0.75rem] font-body font-bold text-primary hover:underline px-0.5">
                mostrar todas as agências de novo
              </button>
            )}
          </div>
        )}

        {/* Falhou a atualização mas a lista de antes ainda está aqui: faixa
            discreta em cima, lista intacta embaixo. */}
        {isError && todas.length > 0 && (
          <div className="mb-3">
            <ErroAoCarregar compacto oQue="a versão mais nova da sua fila"
              aoTentarDeNovo={() => void refetch()} tentando={isFetching} />
          </div>
        )}

        {/* MATERIAIS (apresentação, flyer, cartão): faixa própria, só quando
            existe. Não entram nas visões abaixo porque não são posts. */}
        <MateriaisDoParceiro hoje={hoje} soAgencia={soAgencia} />

        {/* O SELETOR DE VISÃO: as quatro do mockup aprovado. Pílulas no accent,
            como as abas do resto do app. */}
        {/* SITUAÇÃO À VISTA (29/12/2026): um toque recorta a fila no que pede
            atenção. Só aparecem as situações que têm peça. */}
        {todas.length > 0 && (
          <div className="-mx-4 mb-3 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden">
            {([
              ["todas", "Todas", abertas.length],
              ["atrasadas", "Atrasadas", atrasadas],
              ["hoje", "Vence hoje", venceHoje],
              ["aguardando", "Novas", fila.filter((c) => c.producao_status === "aguardando").length],
              ["em_producao", "Fazendo", fazendo],
              ["ajuste", "Em ajuste", emAjuste],
            ] as const).filter(([k, , n]) => k === "todas" || n > 0 || soSituacao === k).map(([k, r, n]) => (
              <button key={k} type="button" aria-pressed={soSituacao === k} onClick={() => setSoSituacao(k)}
                className={cn("inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-4 text-[0.8125rem] font-body font-bold transition-colors",
                  soSituacao === k ? "border-foreground bg-foreground text-background"
                    : k === "atrasadas" ? "border-red-300 bg-card text-red-700 dark:border-red-500/40 dark:text-red-300"
                    : "border-border bg-card text-muted-foreground hover:text-foreground")}>
                {r} <span className="tabular-nums opacity-80">{n}</span>
              </button>
            ))}
            {/* O dinheiro do mês a um toque: soma do que as agências ainda devem. */}
            {totalAReceber > 0 && (
              <button type="button" onClick={() => navigate("/socialmidia/caches")}
                className="ml-auto inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border border-emerald-300 bg-card px-4 text-[0.8125rem] font-body font-bold text-emerald-700 dark:border-emerald-500/40 dark:text-emerald-300">
                A receber {brlReais(totalAReceber)}
              </button>
            )}
          </div>
        )}

        <div data-tour="pd-visoes" className="inline-flex gap-1 rounded-full border border-border bg-card p-1 mb-4 flex-wrap">
          {([["prazo", "Por prazo"], ["quadro", "Quadro"], ["cliente", "Por cliente"], ["semana", "Semana"], ["mes", "Mês"]] as const).map(([v, r]) => (
            <button key={v} type="button" onClick={() => setVisao(v)} aria-pressed={visao === v}
              className={cn("min-h-[44px] px-4 py-1.5 rounded-full text-[0.8125rem] font-display font-semibold transition-colors",
                visao === v ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {r}
            </button>
          ))}
        </div>

        <div data-tour="pd-fila">
        {isLoading ? (
          <div className="grid place-items-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : isError && todas.length === 0 ? (
          /* A fila não carregou. Antes isto virava a MESMA tela do "nenhuma
             agência te mandou trabalho", e ele ia embora achando que o dia
             estava livre (Walter, 14/09/2026).
             A tela cheia de erro só aparece quando NÃO há nada em cache: se a
             lista velha ainda está aqui, ela continua na tela e o aviso vai
             numa faixa em cima (logo abaixo). Trabalho em mão vale mais que
             aviso de rede. */
          <ErroAoCarregar oQue="suas demandas" aoTentarDeNovo={() => void refetch()} tentando={isFetching} />
        ) : todas.length === 0 && pausado ? (
          <PausadoEmTudo />
        ) : todas.length === 0 ? (
          <ComeceAqui />
        ) : visao === "semana" ? (
          <SemanaDoParceiro fila={filaVisivel} hoje={hoje} aoAbrir={abrirCard} />
        ) : visao === "quadro" ? (
          <QuadroDoParceiro fila={filaVisivel} hoje={hoje} aoAbrir={abrirCard} papel={agencias[0]?.meu_papel ?? papelDoPerfil} />
        ) : visao === "cliente" ? (
          <PorClienteDoParceiro fila={filaVisivel} hoje={hoje} aoAbrir={abrirCard} />
        ) : visao === "mes" ? (
          <MesDoParceiro fila={filaVisivel} hoje={hoje} aoAbrir={abrirCard} />
        ) : filaVisivel.length === 0 ? (
          <div className="rounded-[22px] border border-dashed border-border bg-card px-5 py-10 text-center">
            <p className="text-[0.875rem] font-body font-semibold">Nenhuma peça nessa situação</p>
            <Button variant="outline" className="mt-3 h-11 rounded-2xl" onClick={() => setSoSituacao("todas")}>Ver todas</Button>
          </div>
        ) : (
          grupos.map(([chave, cards]) => {
            const r = rotuloDoDia(chave, hoje);
            return (
              <section key={chave} className="mb-5">
                <div className="flex items-center gap-2.5 mb-2 px-0.5">
                  <h2 className="font-display font-bold text-[0.9375rem] text-foreground">{r.titulo}</h2>
                  <span className={cn("text-[0.6875rem] font-bold px-2.5 py-0.5 rounded-full",
                    r.tom === "hoje" && "bg-red-100 text-red-700",
                    r.tom === "atrasado" && "bg-red-600 text-white",
                    r.tom === "perto" && "bg-amber-100 text-amber-700",
                    r.tom === "folga" && "bg-green-100 text-green-700")}>
                    {cards.length} entrega{cards.length === 1 ? "" : "s"}
                  </span>
                </div>
                <Card className="rounded-2xl border-border overflow-hidden divide-y divide-border">
                  {cards.map((c) => (
                    <div key={c.post_id} className={cn("flex items-center gap-2 pr-3 transition-colors",
                      c.urgente ? "bg-red-50 hover:bg-red-100/70 dark:bg-red-500/10" : "hover:bg-muted/40")}>
                    <button type="button" onClick={() => abrirCard(c.post_id)}
                      className="min-w-0 flex-1 flex items-center gap-3.5 pl-4 py-3.5 text-left">
                      <span className="w-11 h-11 rounded-xl grid place-items-center text-white font-display font-bold shrink-0 overflow-hidden"
                        style={{ background: c.cliente_cor || "#7C90F0" }}>
                        {c.cliente_logo
                          ? <img src={c.cliente_logo} alt="" className="w-full h-full object-cover" />
                          : (c.cliente_nome || "C").charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display font-bold text-[0.90625rem] text-foreground leading-tight truncate">{c.titulo || "Sem título"}</span>
                        <span className="flex items-center gap-2 mt-1 flex-wrap">
                          {c.urgente && <SeloUrgente />}
                          {c.impedimento && <SeloImpedimento motivo={c.impedimento} />}
                          <span className="text-xs font-body font-semibold text-foreground/85 truncate">{c.cliente_nome}</span>
                          <span className="text-[0.75rem] font-body text-muted-foreground">via {c.agencia_nome}</span>
                          {c.formato && <span className="text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{FORMATO[c.formato] ?? c.formato}</span>}
                          {c.publica_em && <span className="text-[0.75rem] font-body text-muted-foreground">publica {dataBR(c.publica_em)}</span>}
                          {c.cache != null && c.cache > 0 && (
                            <span className="text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-800">
                              {brlReais(c.cache)}
                            </span>
                          )}
                          {naoLidasPorPeca.has(c.post_id) && (
                            <span className="inline-flex items-center gap-1 text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-primary text-primary-foreground"
                              aria-label={`${naoLidasPorPeca.get(c.post_id)} mensagem não lida da agência`}>
                              <MessageCircle className="h-3 w-3" /> {naoLidasPorPeca.get(c.post_id)}
                            </span>
                          )}
                          {c.prazo_status === "proposto" && (
                            <span className="text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">prazo pra confirmar</span>
                          )}
                          {c.prazo_status === "negociando" && (
                            <span className="text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">prazo em negociação</span>
                          )}
                        </span>
                      </span>
                      <span className="sm:hidden"><EstadoPill s={c.producao_status} /></span>
                    </button>
                      <span className="max-sm:hidden"><EstadoPill s={c.producao_status} /></span>
                      {/* ENTREGAR DA LISTA (29/12/2026): quem já está fazendo ou
                          ajustando cai direto no bloco de entrega do card. */}
                      {(c.producao_status === "em_producao" || c.producao_status === "ajuste") && (
                        <Button size="sm" className="h-11 shrink-0 rounded-2xl bg-green-600 px-3.5 text-white hover:bg-green-700"
                          aria-label={`Entregar ${c.titulo || "esta peça"}`} onClick={() => abrirCard(c.post_id, true)}>
                          <Check className="h-4 w-4 sm:mr-1" /> <span className="max-sm:sr-only">Entregar</span>
                        </Button>
                      )}
                    </div>
                  ))}
                </Card>
              </section>
            );
          })
        )}
        </div>

      </motion.div>

      <CardAbertoDialog postId={aberto} aoFechar={() => abrirCard(null)} jaEntregando={entregarJa} />
    </div>
  );
}

/* ── A SEMANA ─────────────────────────────────────────────────────────────
   Mesmo desenho da agenda da social mídia: sete colunas, hoje com anel, cada
   entrega colorida pelo estado. Feita no cliente em cima da mesma fila, sem
   consulta nova. */
function SemanaDoParceiro({ fila, hoje, aoAbrir }: {
  fila: CardDaFila[]; hoje: string; aoAbrir: (id: string) => void;
}) {
  const [h1, h2, h3] = hoje.split("-").map(Number);
  const base = new Date(h1, h2 - 1, h3);
  // Semana começando na segunda, como a agenda.
  const seg = new Date(base); seg.setDate(base.getDate() - ((base.getDay() + 6) % 7));
  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(seg); d.setDate(seg.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { iso, dia: d.getDate(), rotulo: ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"][i] };
  });
  const semPrazo = fila.filter((c) => !c.prazo_producao);

  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-7 gap-2">
        {dias.map((d) => {
          const doDia = fila.filter((c) => c.prazo_producao === d.iso);
          return (
            <div key={d.iso} className={cn("rounded-2xl border bg-card p-2.5 min-h-[150px]",
              d.iso === hoje ? "border-violet-400 ring-1 ring-violet-300" : "border-border")}>
              <p className="flex items-baseline gap-1.5 mb-2 px-0.5">
                <span className="text-[0.6875rem] font-bold uppercase text-muted-foreground">{d.rotulo}</span>
                <span className={cn("font-display font-extrabold text-[0.9375rem]", d.iso === hoje && "text-violet-600")}>{d.dia}</span>
                {doDia.length > 0 && <span className="ml-auto text-[0.6875rem] font-bold text-muted-foreground bg-muted rounded-full px-1.5">{doDia.length}</span>}
              </p>
              {doDia.length === 0 ? (
                <p className="text-[0.6875rem] font-body text-muted-foreground/50 text-center pt-6">livre</p>
              ) : doDia.map((c) => (
                <button key={c.post_id} onClick={() => aoAbrir(c.post_id)}
                  className={cn("w-full text-left rounded-lg px-2 py-1.5 mb-1.5 border-l-[3px] text-[0.75rem] leading-tight transition-transform hover:translate-x-0.5",
                    c.urgente ? "bg-red-50 border-red-600 ring-1 ring-red-300"
                    : c.producao_status === "ajuste" ? "bg-violet-50 border-violet-500"
                    : c.producao_status === "em_producao" ? "bg-blue-50 border-blue-500"
                    : "bg-orange-50 border-orange-500")}>
                  {c.urgente && <span className="block text-[0.6875rem] font-extrabold uppercase tracking-wide text-red-700">Urgente</span>}
                  <span className="block font-bold truncate">{c.titulo || "Sem título"}</span>
                  <span className="block text-[0.6875rem] text-muted-foreground truncate mt-0.5">{c.cliente_nome}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
      {semPrazo.length > 0 && (
        <p className="text-[0.75rem] font-body text-muted-foreground mt-3 px-0.5">
          {semPrazo.length} card{semPrazo.length === 1 ? "" : "s"} sem prazo combinado (aparecem na visão Por prazo).
        </p>
      )}
    </div>
  );
}

/* ── COMECE POR AQUI ──────────────────────────────────────────────────────
   O vazio de antes era um card seco. Pra quem acabou de ser acoplado, esta é
   a primeira tela da vida dele no Cria: precisa dizer o que vai acontecer, em
   que ordem, e o que resolve. Cada passo responde uma dor clássica do
   freelancer de agência: briefing espalhado no WhatsApp, prazo de boca,
   ajuste sem registro e cobrança de fim de mês sem prova. */
/* ═══════════════════════════════════════════════════════════════════════════
   PAUSADO EM TODAS AS AGÊNCIAS (Walter, 14/09/2026)

   Pausar o vínculo é coisa normal: contrato que acabou, mês parado, briga que
   passa. O que não era normal era o silêncio. A fila simplesmente ficava vazia
   e mostrava "nenhuma demanda por enquanto", como se ele fosse recém-chegado.
   Ele ficava esperando trabalho que nunca ia cair.

   Aqui a tela diz o que aconteceu, sem drama e sem culpa (pausa é decisão da
   agência, não defeito dele), e mostra o que CONTINUA sendo dele: o histórico
   de entregas e o dinheiro a receber, que pausa nenhuma apaga.
   ═══════════════════════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════════════════════
   O HISTÓRICO DE VERSÕES (Walter, 14/09/2026)

   "A parte de v1, v2, v3 do post poderia ter só uma opção de um botão de
   histórico pra ver as outras versões." É o oposto do Frame.io, que enfileira
   as versões na tela: quem está produzindo precisa olhar pra UMA arte, não
   escolher entre quatro. As antigas existem, mas fora do caminho.

   Agrupado por rodada, mais nova em cima, com a atual marcada. A rodada é o
   número de vezes que a peça voltou: "Entrega original" na 0, "Revisão 1" na 1.
   ═══════════════════════════════════════════════════════════════════════════ */
function HistoricoDeVersoes({ aberto, aoFechar, versoes, carregando }: {
  aberto: boolean; aoFechar: () => void; versoes: VersaoDaPeca[]; carregando: boolean;
}) {
  const porRodada = useMemo(() => {
    const m = new Map<number, VersaoDaPeca[]>();
    for (const v of versoes) m.set(v.rodada, [...(m.get(v.rodada) ?? []), v]);
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }, [versoes]);

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-lg rounded-2xl max-h-[85vh] overflow-y-auto">
        <DialogTitle className="font-display font-bold text-[1rem]">Versões desta peça</DialogTitle>
        <p className="text-[0.78125rem] font-body text-muted-foreground -mt-1">
          O que você entregou em cada rodada. A agência e o cliente veem só a versão atual.
        </p>
        {carregando ? (
          <div className="grid place-items-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : porRodada.length === 0 ? (
          <p className="text-[0.8125rem] font-body text-muted-foreground py-6 text-center">
            Ainda só existe uma versão desta peça.
          </p>
        ) : (
          <div className="space-y-4">
            {porRodada.map(([rodada, itens]) => (
              <section key={rodada}>
                <p className="flex items-center gap-2 mb-1.5">
                  <span className="font-display font-bold text-[0.84375rem] text-foreground">
                    {rodada === 0 ? "Entrega original" : `Revisão ${rodada}`}
                  </span>
                  {itens[0]?.atual && (
                    <span className="text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">é a que vale</span>
                  )}
                  <span className="text-[0.75rem] font-body text-muted-foreground">
                    {new Date(itens[0].em).toLocaleDateString("pt-BR")}
                  </span>
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {itens.map((v) => {
                    const src = v.thumb || v.url || "";
                    const ehImagem = /^image\//.test(v.tipo ?? "") || EH_IMAGEM.test(src);
                    return (
                      <a key={v.id} href={v.url || src} target="_blank" rel="noopener noreferrer" title={v.nome ?? undefined}
                        className={cn("block aspect-square rounded-lg overflow-hidden border bg-muted transition-colors",
                          v.atual ? "border-green-400" : "border-border opacity-70 hover:opacity-100")}>
                        {ehImagem
                          ? <img src={src} alt={v.nome ?? ""} loading="lazy" className="w-full h-full object-cover" />
                          : <span className="w-full h-full grid place-items-center px-1 text-[0.6875rem] font-body font-bold text-muted-foreground text-center leading-tight">
                              {v.nome?.slice(0, 22) || "arquivo"}
                            </span>}
                      </a>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PausadoEmTudo() {
  const navigate = useNavigate();
  return (
    <Card className="rounded-2xl border-border p-8 text-center">
      <span className="w-12 h-12 rounded-2xl bg-amber-100 grid place-items-center mx-auto mb-3">
        <PauseCircle className="h-5 w-5 text-amber-700" />
      </span>
      <p className="font-display font-extrabold text-[1.0625rem] text-foreground">Suas agências pausaram o vínculo</p>
      <p className="text-[0.8125rem] font-body text-muted-foreground mt-1.5 max-w-md mx-auto leading-relaxed">
        Enquanto estiver assim, nenhuma demanda nova chega aqui. Não é nada com o seu trabalho:
        pausa é o jeito da agência segurar a fila sem desfazer a parceria. Quando reativarem, seus
        cards voltam a cair nesta tela.
      </p>
      <p className="text-[0.8125rem] font-body text-foreground mt-3 max-w-md mx-auto leading-relaxed">
        O que já é seu continua no lugar:
      </p>
      <div className="flex items-center justify-center gap-2 mt-3 flex-wrap">
        <Button variant="outline" className="rounded-xl" onClick={() => navigate("/socialmidia/entregues")}>
          Ver minhas entregas
        </Button>
        <Button className="rounded-xl" onClick={() => navigate("/socialmidia/caches")}>
          Ver o que tenho a receber
        </Button>
      </div>
    </Card>
  );
}

function ComeceAqui() {
  const { data: codigo, isLoading: codigoCarregando } = useMeuCodigoParceiro();
  const mensagem = codigo
    ? `Oi! Já estou no Cria. Me adiciona na sua equipe de produção com o meu código: ${codigo} (é só colar em Equipe > Código do parceiro).`
    : "";
  const copiarCodigo = async () => {
    if (!codigo) return;
    try { await navigator.clipboard.writeText(mensagem); toast.success("Mensagem copiada. Cola no WhatsApp da agência."); }
    catch { toast.error("Não consegui copiar. O código é " + codigo); }
  };
  const PASSOS = [
    {
      Icone: Briefcase, cor: "bg-orange-100 text-orange-600", titulo: "1 · O card chega pronto",
      texto: "A social mídia delega e o post cai aqui com roteiro, legenda aprovada, cores da marca, hashtags e a pasta de material. Nada de caçar briefing em três conversas de WhatsApp.",
    },
    {
      Icone: Clock, cor: "bg-blue-100 text-blue-600", titulo: "2 · Prazo combinado, visível",
      texto: "Cada card mostra a data de entrega combinada, e as visões Por prazo, Quadro, Semana e Mês organizam a sua semana. Marque \"Estou fazendo\" e todo mundo sabe que está na sua mão.",
    },
    {
      Icone: MessageCircle, cor: "bg-violet-100 text-violet-600", titulo: "3 · Conversa dentro do card",
      texto: "Dúvida, versão e ajuste ficam registrados no próprio card, com a voz de cada um etiquetada (você, social mídia, cliente). O ajuste volta marcado, não por áudio perdido.",
    },
    {
      Icone: CheckCircle2, cor: "bg-green-100 text-green-700", titulo: "4 · Entrega vira histórico",
      texto: "Ao marcar entregue, a social mídia revisa e leva pro cliente. A tela Entregues soma tudo por agência: no fim do mês, a sua cobrança sai com número, não com memória.",
    },
  ];
  return (
    <div>
      <Card className="rounded-2xl border-border p-5 mb-4 bg-gradient-to-br from-orange-50/60 to-transparent">
        <p className="font-display font-extrabold text-[1.0625rem]">Nenhuma demanda aberta por enquanto</p>
        <p className="text-[0.8125rem] font-body text-muted-foreground mt-1 max-w-xl leading-relaxed">
          Quando uma social mídia delegar um post pra você, ele aparece aqui e o aviso chega no seu
          celular na hora. Enquanto isso, é assim que o trabalho flui:
        </p>
      </Card>
      {/* CHAME SUA AGÊNCIA (pente fino 23/09/2026). Era o beco sem saída: quem
          se cadastrava sozinho via quatro cartões e nenhum botão. O código
          vai no WhatsApp; a social mídia cola em Equipe e o vínculo nasce. */}
      <Card className="rounded-2xl border-primary/40 bg-primary/5 p-5 mb-4">
        <p className="font-display font-extrabold text-[0.9375rem]">Chame a sua agência</p>
        <p className="text-[0.8125rem] font-body text-muted-foreground mt-1 leading-relaxed">
          Manda o seu código pra social mídia que você atende. Ela cola em <strong className="text-foreground">Equipe</strong> e você entra na equipe de produção dela na hora.
        </p>
        <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2">
          <span className="inline-flex items-center justify-center h-11 px-4 rounded-xl bg-background border border-border font-mono text-lg tracking-[0.3em] font-bold text-foreground min-w-[140px]">
            {codigoCarregando ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : (codigo || "......")}
          </span>
          <Button onClick={() => void copiarCodigo()} disabled={!codigo} className="min-h-[44px]">
            <CopyIcon className="h-4 w-4 mr-2" /> Copiar mensagem pro WhatsApp
          </Button>
        </div>
      </Card>
      <div className="grid sm:grid-cols-2 gap-3">
        {PASSOS.map((p) => (
          <Card key={p.titulo} className="rounded-2xl border-border p-4">
            <span className={cn("w-9 h-9 rounded-xl grid place-items-center mb-2.5", p.cor)}>
              <p.Icone className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </span>
            <p className="font-display font-bold text-[0.875rem]">{p.titulo}</p>
            <p className="text-[0.78125rem] font-body text-muted-foreground mt-1 leading-relaxed">{p.texto}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ── O QUADRO DE DUAS CAMADAS (mockup aprovado) ───────────────────────────
   As 4 colunas de fora são o CONTRATO com as agências (Novo, Fazendo,
   Ajuste, Entregue): não se renomeiam, porque são a língua que a social
   mídia lê. DENTRO do Fazendo ficam as etapas PESSOAIS do parceiro
   (Referências, Rascunho, Arte final... editáveis), e ele arrasta os cards
   entre elas. A agência continua vendo só "Fazendo": o processo é dele. */
function QuadroDoParceiro({ fila, hoje, aoAbrir, papel }: {
  fila: CardDaFila[]; hoje: string; aoAbrir: (id: string) => void; papel: string | null;
}) {
  const { etapas, criar, renomear, excluir } = useEtapasPessoais(papel);
  const { data: metas = {} } = useMetasDosCards();
  const salvarMeta = useSalvarCardMeta();
  const [editandoEtapas, setEditandoEtapas] = useState(false);
  // Mesma chave da tela Entregues: compartilha o cache, sem consulta dobrada.
  const { data: entregues = [] } = useEntreguesDoParceiro();
  // Cliente aprovou a peça que ele fez (29/11/2026).
  const { data: acompEntregues } = useAcompanhamento(entregues.slice(0, 6).map((e) => e.post_id));

  const novos = fila.filter((c) => c.producao_status === "aguardando");
  const fazendo = fila.filter((c) => c.producao_status === "em_producao");
  const ajustes = fila.filter((c) => c.producao_status === "ajuste");

  // Card sem etapa (ou com etapa apagada) mora na PRIMEIRA etapa dele.
  const etapaDoCard = (postId: string): string => {
    const e = metas[postId]?.etapa_id;
    if (e && etapas.some((x) => x.id === e)) return e;
    return etapas[0]?.id ?? "sem-etapa";
  };

  const onDragEnd = (r: DropResult) => {
    if (!r.destination || r.destination.droppableId === r.source.droppableId) return;
    salvarMeta.mutate({ postId: r.draggableId, etapaId: r.destination.droppableId });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[230px_1fr_230px_230px] gap-3 items-start">
      {/* ── NOVO (contrato) ── */}
      <div className="rounded-2xl border border-border p-2.5 bg-orange-50/70">
        <p className="flex items-center gap-2 px-1 pb-2">
          <span className="w-2 h-2 rounded-full bg-orange-500" />
          <span className="font-display font-bold text-[0.8125rem]">Novo</span>
          <span className="ml-auto text-[0.6875rem] font-bold text-muted-foreground bg-card rounded-full px-2 py-0.5 border border-border">{novos.length}</span>
        </p>
        {novos.length === 0
          ? <p className="text-[0.75rem] font-body text-muted-foreground/60 text-center py-6">vazio</p>
          : novos.map((c) => <CartaoQuadro key={c.post_id} c={c} hoje={hoje} meta={metas[c.post_id]} onOpen={() => aoAbrir(c.post_id)} />)}
      </div>

      {/* ── FAZENDO com as etapas PESSOAIS ── */}
      <div className="rounded-2xl border border-border p-2.5 bg-blue-50/70">
        <p className="flex items-center gap-2 px-1 pb-2">
          <span className="w-2 h-2 rounded-full bg-blue-500" />
          <span className="font-display font-bold text-[0.8125rem]">Fazendo</span>
          <span className="text-[0.6875rem] font-bold uppercase tracking-wide bg-blue-600 text-white rounded-full px-2 py-0.5">suas etapas</span>
          <button type="button" onClick={() => setEditandoEtapas(true)}
            className="ml-auto inline-flex items-center gap-1 text-[0.6875rem] font-bold text-blue-800 hover:text-blue-900">
            <Pencil className="h-3 w-3" /> Editar etapas
          </button>
        </p>
        {/* AS ETAPAS NO CELULAR (circuito 10, 15/09/2026).
            Era um grid de `repeat(N, minmax(0,1fr))`: com 4 etapas num aparelho
            de 390px cada coluna ficava com ~85px, e o card virava um retângulo
            com três letras. `minmax(0,1fr)` não deixa nem rolar pro lado: ele
            espreme.
            Agora é trilho horizontal com coluna de largura mínima, que é como
            todo quadro de verdade se comporta no celular (Trello, Notion). No
            desktop (sm pra cima) volta a dividir o espaço igualmente. */}
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex gap-2 overflow-x-auto overflow-y-hidden -mx-1 px-1 pb-1 snap-x sm:grid sm:overflow-visible sm:mx-0 sm:px-0"
            style={{ gridTemplateColumns: `repeat(${Math.max(etapas.length, 1)}, minmax(0, 1fr))` }}>
            {(etapas.length > 0 ? etapas : [{ id: "sem-etapa", nome: "Fazendo", ordem: 0 }]).map((et) => {
              const doLane = fazendo.filter((c) => etapaDoCard(c.post_id) === et.id);
              return (
                <Droppable key={et.id} droppableId={et.id}>
                  {(prov, snap) => (
                    <div ref={prov.innerRef} {...prov.droppableProps}
                      className={cn("rounded-xl border border-dashed border-blue-200 dark:border-blue-900 bg-white/60 dark:bg-white/5 p-1.5 min-h-[120px] transition-colors",
                        // w-[78vw] no celular: a coluna seguinte fica espiando na
                        // borda, que é o que ensina que dá pra arrastar pro lado.
                        "w-[78vw] max-w-[260px] shrink-0 snap-start sm:w-auto sm:max-w-none sm:shrink",
                        snap.isDraggingOver && "border-blue-500 bg-blue-100/50")}>
                      <p className="text-[0.6875rem] font-bold text-blue-900/80 px-1 pb-1.5 truncate">{et.nome} <span className="opacity-60">({doLane.length})</span></p>
                      {doLane.map((c, i) => (
                        <Draggable key={c.post_id} draggableId={c.post_id} index={i} disableInteractiveElementBlocking>
                          {(dp, ds) => (
                            <div ref={dp.innerRef} {...dp.draggableProps} {...dp.dragHandleProps}
                              style={dp.draggableProps.style}
                              className={cn(ds.isDragging && "rotate-1")}>
                              <CartaoQuadro c={c} hoje={hoje} meta={metas[c.post_id]} onOpen={() => aoAbrir(c.post_id)} />
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {prov.placeholder}
                    </div>
                  )}
                </Droppable>
              );
            })}
          </div>
        </DragDropContext>
        <p className="text-[0.6875rem] font-body text-blue-900/60 px-1 pt-1.5">
          Arraste entre as SUAS etapas. A agência vê só "Fazendo": o processo é seu.
        </p>
      </div>

      {/* ── AJUSTE (contrato) ── */}
      <div className="rounded-2xl border border-border p-2.5 bg-violet-50/70">
        <p className="flex items-center gap-2 px-1 pb-2">
          <span className="w-2 h-2 rounded-full bg-violet-500" />
          <span className="font-display font-bold text-[0.8125rem]">Ajuste</span>
          <span className="ml-auto text-[0.6875rem] font-bold text-muted-foreground bg-card rounded-full px-2 py-0.5 border border-border">{ajustes.length}</span>
        </p>
        {ajustes.length === 0
          ? <p className="text-[0.75rem] font-body text-muted-foreground/60 text-center py-6">vazio</p>
          : ajustes.map((c) => <CartaoQuadro key={c.post_id} c={c} hoje={hoje} meta={metas[c.post_id]} onOpen={() => aoAbrir(c.post_id)} />)}
      </div>

      {/* ── ENTREGUE (contrato) ── */}
      <div className="rounded-2xl border border-border bg-green-50/70 p-2.5">
        <p className="flex items-center gap-2 px-1 pb-2">
          <span className="w-2 h-2 rounded-full bg-green-600" />
          <span className="font-display font-bold text-[0.8125rem]">Entregue</span>
          <span className="ml-auto text-[0.6875rem] font-bold text-muted-foreground bg-card rounded-full px-2 py-0.5 border border-border">{entregues.length}</span>
        </p>
        {entregues.length === 0
          ? <p className="text-[0.75rem] font-body text-muted-foreground/60 text-center py-6">vazio</p>
          : entregues.slice(0, 6).map((e) => (
            <button key={e.post_id} onClick={() => aoAbrir(e.post_id)}
              className="w-full text-left rounded-xl border border-border bg-card px-3 py-2.5 mb-2 shadow-sm hover:shadow transition-shadow">
              <span className="block font-display font-bold text-[0.8125rem] leading-tight">{e.titulo || "Sem título"}</span>
              <span className="block text-[0.6875rem] font-body text-muted-foreground mt-1">
                {e.cliente_nome} · ✓ {new Date(e.entregue_em).toLocaleDateString("pt-BR")}
              </span>
              {acompEntregues?.get(e.post_id)?.cliente_decisao === "aprovado" && (
                <span className="inline-block mt-1.5 text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">Cliente aprovou</span>
              )}
            </button>
          ))}
        {entregues.length > 6 && (
          <p className="text-[0.6875rem] font-body text-muted-foreground text-center pt-1">o resto está em Entregues</p>
        )}
      </div>

      <EditorEtapasDialog aberto={editandoEtapas} aoFechar={() => setEditandoEtapas(false)}
        etapas={etapas} criar={criar} renomear={renomear} excluir={excluir} />
    </div>
  );
}

/** O cartão do quadro/por cliente: cliente na cor da ficha, formato, prazo
 *  com semáforo e o progresso do checklist PESSOAL (só o dono vê). */
function CartaoQuadro({ c, hoje, meta, onOpen }: {
  c: CardDaFila; hoje: string; meta?: CardMeta; onOpen: () => void;
}) {
  const atrasado = c.prazo_producao && c.prazo_producao < hoje;
  const total = meta?.checklist.length ?? 0;
  const feitos = meta?.checklist.filter((i) => i.done).length ?? 0;
  const { marcar, impedimento } = useAcoesDoParceiro(c.post_id);
  const [abrindoPausa, setAbrindoPausa] = useState(false);
  const [motivoPausa, setMotivoPausa] = useState(c.impedimento ?? "Aguardando fotos da cliente");
  const ocupado = marcar.isPending || impedimento.isPending;
  /* NÃO É <button> (Walter, 09/09/2026): o @hello-pangea/dnd aborta o início
     do arraste quando o nó do Draggable é um elemento interativo, e o cartão
     inteiro era um botão. Resultado: no quadro do parceiro nada arrastava, nem
     no mouse nem no toque. Mesmo problema, mesma correção da agenda
     (AgendaCriacao.tsx). Vira div com papel de botão e teclado no braço. */
  return (
    <div role="button" tabIndex={0} onClick={onOpen}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      className={cn("w-full text-left rounded-xl bg-card mb-2 shadow-sm hover:shadow transition-shadow cursor-pointer overflow-hidden",
        c.urgente ? "border-2 border-red-600 shadow-[0_8px_20px_-14px_rgba(220,38,38,.9)]" : "border border-border")}>
      {/* A CAPA DA PEÇA (Walter, 09/09/2026): quando o card já tem mídia, ela
          vira a capa do cartão, como no Trello. `draggable={false}` porque
          senão o navegador arrasta a IMAGEM em vez do cartão. */}
      {c.capa && (
        <img src={c.capa} alt="" loading="lazy" draggable={false}
          className="w-full aspect-[4/5] object-cover border-b border-border" />
      )}
      <span className="block px-3 py-2.5">
      <span className="flex items-center gap-2 mb-1.5">
        <span className="w-5 h-5 rounded-md grid place-items-center text-white text-[0.6875rem] font-bold shrink-0 overflow-hidden"
          style={{ background: c.cliente_cor || "#EA4918" }}>
          {c.cliente_logo
            ? <img src={c.cliente_logo} alt="" className="w-full h-full object-cover" />
            : (c.cliente_nome || "C").charAt(0).toUpperCase()}
        </span>
        <span className="text-[0.6875rem] font-body font-semibold text-muted-foreground truncate">{c.cliente_nome}</span>
      </span>
      {c.urgente && <span className="block mb-1.5"><SeloUrgente /></span>}
      <span className="block font-display font-bold text-[0.8125rem] leading-tight">{c.titulo || "Sem título"}</span>
      {c.impedimento && (
        <span className="mt-1.5 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[0.71875rem] font-body flex items-center justify-between gap-2">
          <span className="text-amber-800 font-bold flex items-center gap-1 min-w-0">
            <span className="shrink-0">⏸</span>
            <span className="truncate">{c.impedimento}</span>
          </span>
          <span className="text-[0.6875rem] text-amber-600 font-semibold shrink-0">Agência avisada</span>
        </span>
      )}
      <span className="flex items-center gap-1.5 mt-1.5 flex-wrap">
        {c.formato && <span className="text-[0.6875rem] font-bold px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">{FORMATO[c.formato] ?? c.formato}</span>}
        {c.prazo_producao && (
          <span className={cn("text-[0.6875rem] font-bold px-1.5 py-0.5 rounded-full",
            atrasado ? "bg-red-600 text-white" : c.prazo_producao === hoje ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700")}>
            {atrasado ? "atrasado" : c.prazo_producao === hoje ? "hoje" : dataBR(c.prazo_producao)}
          </span>
        )}
        {c.prazo_status === "proposto" && <span className="text-[0.6875rem] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">prazo pra confirmar</span>}
      </span>
      {total > 0 && (
        <>
          <span className="block text-[0.6875rem] font-body text-muted-foreground mt-1.5">☑ {feitos}/{total} do seu checklist</span>
          <span className="block h-1 rounded-full bg-muted overflow-hidden mt-1">
            <span className="block h-full bg-green-500" style={{ width: `${Math.round((feitos / total) * 100)}%` }} />
          </span>
        </>
      )}
      {/* PAUSAR E VOLTAR PRO NOVO (Walter e Agatha, 09/11/2026, mockup aprovado):
          quando o post está em Fazendo, permite devolver pra Novo se pausou
          pra priorizar outro, ou sinalizar impedimento esperando fotos/briefing. */}
      {c.producao_status === "em_producao" && (
        <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
          className="mt-2 pt-2 border-t border-border/80 space-y-2">
          {abrindoPausa && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2 space-y-1.5">
              <div className="flex flex-wrap gap-1">
                {["Aguardando fotos da cliente", "Aguardando briefing", "Aguardando aprovação de copy"].map((sug) => (
                  <button key={sug} type="button" onClick={() => setMotivoPausa(sug)}
                    className={cn("text-[0.6875rem] font-body font-bold px-2 py-0.5 rounded-full border transition-colors",
                      motivoPausa === sug ? "bg-amber-700 text-white border-amber-700" : "bg-card text-amber-900 border-amber-200")}>
                    {sug}
                  </button>
                ))}
              </div>
              <input type="text" value={motivoPausa} onChange={(e) => setMotivoPausa(e.target.value)}
                placeholder="Ex.: Aguardando fotos da cliente"
                className="w-full rounded-md border border-amber-200 bg-card px-2 py-1 text-[0.71875rem] font-body" />
              <div className="flex items-center gap-1.5">
                <button type="button" disabled={ocupado || !motivoPausa.trim()}
                  onClick={() => { impedimento.mutate(motivoPausa.trim()); setAbrindoPausa(false); }}
                  className="flex-1 py-1 px-2 rounded-md bg-amber-700 text-white text-[0.6875rem] font-bold disabled:opacity-50">
                  Avisar agência
                </button>
                {c.impedimento && (
                  <button type="button" disabled={ocupado}
                    onClick={() => { impedimento.mutate(null); setAbrindoPausa(false); }}
                    className="py-1 px-2 rounded-md border border-amber-300 bg-card text-amber-900 text-[0.6875rem] font-bold">
                    Destravar
                  </button>
                )}
                <button type="button" onClick={() => setAbrindoPausa(false)}
                  className="py-1 px-2 text-[0.6875rem] font-body text-muted-foreground">
                  Fechar
                </button>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-1.5">
            <button type="button" disabled={ocupado}
              onClick={() => {
                if (c.impedimento && !abrindoPausa) impedimento.mutate(null);
                else setAbrindoPausa((v) => !v);
              }}
              className="flex-1 py-1.5 px-2 rounded-lg border border-border bg-background text-[0.6875rem] font-bold text-foreground/85 hover:bg-muted/60 transition-colors text-center">
              {c.impedimento ? "▶ Destravar" : "⏸ Pausar / Esperando"}
            </button>
            <button type="button" disabled={ocupado}
              onClick={() => marcar.mutate({ status: "aguardando" })}
              className="py-1.5 px-2 rounded-lg border border-border bg-background text-[0.6875rem] font-bold text-muted-foreground hover:text-foreground transition-colors text-center">
              ↩ Voltar p/ Novo
            </button>
            <button type="button" onClick={onOpen}
              className="py-1.5 px-2.5 rounded-lg bg-[#EA4918] text-white text-[0.6875rem] font-bold hover:bg-[#d83f10] transition-colors text-center">
              Entregar
            </button>
          </div>
        </div>
      )}
      </span>
    </div>
  );
}

/** Editar as etapas pessoais: renomear inline, criar, apagar. Direcionamento
 *  padrão vem semeado pelo papel, mas o quadro é dele. */
function EditorEtapasDialog({ aberto, aoFechar, etapas, criar, renomear, excluir }: {
  aberto: boolean; aoFechar: () => void; etapas: EtapaPessoal[];
  criar: { mutate: (nome: string) => void; isPending: boolean };
  renomear: { mutate: (v: { id: string; nome: string }) => void };
  excluir: { mutate: (id: string) => void };
}) {
  const [nova, setNova] = useState("");
  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-w-sm rounded-2xl">
        <DialogTitle className="font-display font-extrabold">Minhas etapas do Fazendo</DialogTitle>
        <p className="text-[0.75rem] font-body text-muted-foreground -mt-1">
          O seu jeito de trabalhar, do seu jeito. As agências continuam vendo só "Fazendo".
        </p>
        <div className="space-y-2 mt-1">
          {etapas.map((et) => (
            <div key={et.id} className="flex items-center gap-2">
              <input defaultValue={et.nome}
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== et.nome) renomear.mutate({ id: et.id, nome: v }); }}
                className="flex-1 rounded-xl border border-border bg-muted/30 px-3 py-2 text-[0.8125rem] font-body font-semibold" />
              <button type="button" aria-label={`Excluir ${et.nome}`} onClick={() => excluir.mutate(et.id)}
                className="text-muted-foreground hover:text-destructive p-1.5"><X className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2 mt-1">
          <input value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Nova etapa"
            onKeyDown={(e) => { if (e.key === "Enter" && nova.trim()) { criar.mutate(nova); setNova(""); } }}
            className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-[0.8125rem] font-body" />
          <Button size="sm" className="rounded-xl" disabled={!nova.trim() || criar.isPending}
            onClick={() => { criar.mutate(nova); setNova(""); }}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── POR CLIENTE, NO ESPÍRITO DO QUADRO DA GABRIELA ───────────────────────
   Walter mandou o Trello dela: cada cliente é uma COLUNA, o primeiro cartão é
   o "Infos Clientes" fixo (material da marca, refs, regras) e os cartões
   seguintes mostram a ARTE PRONTA como capa. Bate o olho e ela sabe o que
   existe, de quem é e o que falta, sem abrir nada.

   Aqui é a mesma gramática: coluna por marca, na cor da marca, com a ficha
   fixa no topo, as peças em produção no meio e as entregues no pé, com capa
   quando a peça tem mídia. É o que faltava pro parceiro entender o sistema
   sem ninguém explicar (Walter, 09/09/2026). */
function PorClienteDoParceiro({ fila, hoje, aoAbrir }: {
  fila: CardDaFila[]; hoje: string; aoAbrir: (id: string) => void;
}) {
  const { data: metas = {} } = useMetasDosCards();
  const { data: marcas = [] } = useMinhasMarcas();
  const { data: entregues = [] } = useEntreguesDoParceiro();
  const [ficha, setFicha] = useState<MarcaDoParceiro | null>(null);

  const colunas = useMemo(() => {
    const mapa = new Map<string, { nome: string; cards: CardDaFila[]; prontas: EntregueDoParceiro[] }>();
    for (const c of fila) {
      const chave = c.external_client_id || c.cliente_nome || "sem-cliente";
      const g = mapa.get(chave) ?? { nome: c.cliente_nome || "Cliente", cards: [], prontas: [] };
      g.cards.push(c);
      mapa.set(chave, g);
    }
    /* As entregues só entram em coluna que JÁ existe: a visão é "o que está
       na minha mão agora", e o pronto é o rodapé dela, não o assunto. */
    for (const e of entregues) {
      const chave = e.external_client_id || e.cliente_nome || "sem-cliente";
      const g = mapa.get(chave);
      if (g) g.prontas.push(e);
    }
    return [...mapa.entries()].sort((a, b) => b[1].cards.length - a[1].cards.length);
  }, [fila, entregues]);

  return (
    <>
      {/* Rolagem horizontal, como quadro de verdade. No celular a coluna ocupa
          quase a tela toda e o polegar desliza de cliente em cliente. */}
      <div className="flex gap-3 overflow-x-auto pb-3 -mx-1 px-1 snap-x">
        {colunas.map(([chave, g]) => {
          const primeiro = g.cards[0];
          const cor = primeiro?.cliente_cor || "#4B3FA8";
          /* Cliente com conta no Cria não tem external_client: a marca dele vem
             com a chave da ficha do CRM, então casa pelo nome dentro da mesma agência. */
          const marca = marcas.find((m) => m.external_client_id === chave)
            ?? (primeiro && !primeiro.external_client_id
              ? marcas.find((m) => m.agencia_id === primeiro.agencia_id && m.nome === primeiro.cliente_nome)
              : undefined);
          const atrasados = g.cards.filter((c) => c.prazo_producao && c.prazo_producao < hoje).length;
          const ordenados = [...g.cards].sort((a, b) =>
            Number(!!b.urgente) - Number(!!a.urgente)
            || (a.prazo_producao ?? "9999").localeCompare(b.prazo_producao ?? "9999"));
          return (
            <section key={chave} className="w-[270px] sm:w-[292px] shrink-0 snap-start rounded-2xl border border-border overflow-hidden bg-card">
              {/* CABEÇALHO NA COR DA MARCA: é o que dá identidade à coluna e
                  mata o bege chapado que o Walter reclamou. */}
              <header className="px-3 py-2.5 flex items-center gap-2.5"
                style={{ background: `linear-gradient(135deg, ${cor}22, ${cor}0d)`, borderBottom: `2px solid ${cor}` }}>
                <span className="w-8 h-8 rounded-lg grid place-items-center text-white text-[0.75rem] font-bold overflow-hidden shrink-0 border border-white/60"
                  style={{ background: cor }}>
                  {primeiro?.cliente_logo
                    ? <img src={primeiro.cliente_logo} alt="" className="w-full h-full object-cover" />
                    : g.nome.charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display font-bold text-[0.84375rem] leading-tight truncate">{g.nome}</span>
                  <span className="block text-[0.6875rem] font-body text-muted-foreground truncate">
                    via {primeiro?.agencia_nome} · {g.cards.length} na mão
                  </span>
                </span>
                {atrasados > 0 && (
                  <span className="text-[0.6875rem] font-bold px-1.5 py-0.5 rounded-full bg-red-600 text-white shrink-0">
                    {atrasados} atrasado{atrasados === 1 ? "" : "s"}
                  </span>
                )}
              </header>

              <div className="p-2 space-y-2 bg-muted/25">
                {/* O CARTÃO FIXO DE INFOS DO CLIENTE. É o "Infos Clientes" que
                    ela mantém no topo de cada lista: material, refs, regras.
                    Fica sempre no mesmo lugar, em todas as colunas. */}
                {marca ? (
                  <button type="button" onClick={() => setFicha(marca)}
                    className="w-full text-left rounded-xl border-2 border-dashed px-3 py-2.5 transition-colors hover:bg-card"
                    style={{ borderColor: `${cor}66`, background: `${cor}0a` }}>
                    <span className="flex items-center gap-1.5 font-display font-bold text-[0.78125rem]" style={{ color: cor }}>
                      <Sparkles className="h-3.5 w-3.5" /> Infos do cliente
                    </span>
                    <span className="block text-[0.6875rem] font-body text-muted-foreground mt-0.5 leading-snug">
                      {[marca.links?.length ? `${marca.links.length} link${marca.links.length === 1 ? "" : "s"} de material` : null,
                        marca.referencias?.length ? `${marca.referencias.length} refs` : null,
                        marca.evitar?.trim() ? "regras do que evitar" : null,
                        marca.fontes?.trim() ? "fontes" : null]
                        .filter(Boolean).join(" · ") || "cor, tom de voz e hashtags da marca"}
                    </span>
                  </button>
                ) : (
                  <p className="rounded-xl border border-dashed border-border px-3 py-2.5 text-[0.6875rem] font-body text-muted-foreground leading-snug">
                    A ficha desta marca aparece aqui assim que a agência preencher o brandbook dela.
                  </p>
                )}

                {ordenados.map((c) => (
                  <div key={c.post_id} className="relative">
                    <CartaoQuadro c={c} hoje={hoje} meta={metas[c.post_id]} onOpen={() => aoAbrir(c.post_id)} />
                    <span className="absolute top-2 right-2"><EstadoPill s={c.producao_status} /></span>
                  </div>
                ))}

                {/* O QUE JÁ FICOU PRONTO: é aqui que a capa da arte brilha. */}
                {g.prontas.length > 0 && (
                  <div className="pt-1">
                    <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-green-700 px-1 pb-1.5">
                      Prontas ({g.prontas.length})
                    </p>
                    {g.prontas.slice(0, 4).map((e) => (
                      <button key={e.post_id} type="button" onClick={() => aoAbrir(e.post_id)}
                        className="w-full text-left rounded-xl border border-green-200 bg-green-50/50 overflow-hidden mb-2 hover:shadow-sm transition-shadow">
                        {e.capa && (
                          <img src={e.capa} alt="" loading="lazy"
                            className="w-full aspect-[4/5] object-cover border-b border-green-200" />
                        )}
                        <span className="block px-3 py-2">
                          <span className="block font-display font-bold text-[0.78125rem] leading-tight line-clamp-2">{e.titulo || "Sem título"}</span>
                          <span className="block text-[0.6875rem] font-body text-green-800/80 mt-0.5">
                            entregue em {new Date(e.entregue_em).toLocaleDateString("pt-BR")}
                          </span>
                        </span>
                      </button>
                    ))}
                    {g.prontas.length > 4 && (
                      <p className="text-[0.6875rem] font-body text-muted-foreground text-center pb-1">o resto está em Entregues</p>
                    )}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <p className="text-[0.75rem] font-body text-muted-foreground px-0.5">
        Uma coluna por cliente, como no seu quadro. O cartão pontilhado do topo guarda o material
        e as regras da marca: abre uma vez e serve pra todas as peças dela.
      </p>
      <FichaDaMarca m={ficha} aoFechar={() => setFicha(null)} />
    </>
  );
}

/* ── O MÊS ────────────────────────────────────────────────────────────────
   Mesma gramática do calendário da agenda: grade de sete colunas, navegação
   por mês, hoje com anel, entrega pintada pelo estado. */
function MesDoParceiro({ fila, hoje, aoAbrir }: {
  fila: CardDaFila[]; hoje: string; aoAbrir: (id: string) => void;
}) {
  const [h1, h2] = hoje.split("-").map(Number);
  const [ref, setRef] = useState({ ano: h1, mes: h2 }); // mes 1-12
  const mudar = (delta: number) => {
    const d = new Date(ref.ano, ref.mes - 1 + delta, 1);
    setRef({ ano: d.getFullYear(), mes: d.getMonth() + 1 });
  };
  const primeiro = new Date(ref.ano, ref.mes - 1, 1);
  const diasNoMes = new Date(ref.ano, ref.mes, 0).getDate();
  const desloc = (primeiro.getDay() + 6) % 7; // semana começa na segunda
  const celulas: (string | null)[] = [
    ...Array.from({ length: desloc }, () => null),
    ...Array.from({ length: diasNoMes }, (_, i) =>
      `${ref.ano}-${String(ref.mes).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`),
  ];
  const rotuloMes = primeiro.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const semPrazo = fila.filter((c) => !c.prazo_producao);

  /* O MÊS NO CELULAR É LISTA, NÃO GRADE (circuito 10, 15/09/2026).
     Sete colunas num aparelho de 390px dão célula de ~50px, e o título do
     card em text-[0.6875rem] virava "Reel..." truncado. Ninguém decide nada assim.
     No celular mostramos só os dias que TÊM entrega, um embaixo do outro,
     com o card inteiro legível. Dia vazio não ocupa linha: o que importa é
     "o que eu entrego neste mês", não desenhar o calendário.
     Da largura sm pra cima a grade continua igual. */
  const diasComEntrega = celulas
    .filter((iso): iso is string => !!iso)
    .map((iso) => ({ iso, cards: fila.filter((c) => c.prazo_producao === iso) }))
    .filter((d) => d.cards.length > 0);
  const nomeDoDia = (iso: string) => {
    const [a, m, d] = iso.split("-").map(Number);
    return new Date(a, m - 1, d).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "short" });
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <button type="button" onClick={() => mudar(-1)} className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted transition-colors">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="font-display font-extrabold text-[0.9375rem] capitalize min-w-[160px] text-center">{rotuloMes}</p>
        <button type="button" onClick={() => mudar(1)} className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted transition-colors">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="hidden sm:grid grid-cols-7 gap-1 mb-1">
        {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
          <p key={d} className="text-[0.6875rem] font-bold uppercase text-muted-foreground text-center">{d}</p>
        ))}
      </div>
      {/* A LISTA DO CELULAR */}
      <div className="sm:hidden space-y-2">
        {diasComEntrega.length === 0 && (
          <p className="text-[0.8125rem] font-body text-muted-foreground py-6 text-center">
            Nada com prazo neste mês.
          </p>
        )}
        {diasComEntrega.map(({ iso, cards }) => (
          <div key={iso} className={cn("rounded-xl border bg-card p-2.5",
            iso === hoje ? "border-primary ring-1 ring-primary/40" : "border-border")}>
            <p className={cn("font-display font-bold text-[0.78125rem] capitalize mb-1.5",
              iso === hoje ? "text-primary" : "text-muted-foreground")}>
              {iso === hoje ? "Hoje · " : ""}{nomeDoDia(iso)}
            </p>
            <div className="space-y-1.5">
              {cards.map((c) => (
                /* min-h-[44px]: alvo de dedo, não de mouse. */
                <button key={c.post_id} onClick={() => aoAbrir(c.post_id)}
                  className={cn("w-full text-left rounded-lg px-2.5 py-2 border-l-4 min-h-[44px]",
                    c.producao_status === "ajuste" ? "bg-violet-50 border-violet-500"
                    : c.producao_status === "em_producao" ? "bg-blue-50 border-blue-500"
                    : "bg-orange-50 border-orange-500")}>
                  <p className="font-display font-bold text-[0.84375rem] text-foreground leading-tight">
                    {c.titulo || "Card"}
                  </p>
                  <p className="text-[0.75rem] font-body text-muted-foreground leading-tight mt-0.5 truncate">
                    {c.cliente_nome}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {/* A GRADE, DA LARGURA sm PRA CIMA */}
      <div className="hidden sm:grid grid-cols-7 gap-1">
        {celulas.map((iso, i) => {
          if (!iso) return <div key={`v${i}`} />;
          const doDia = fila.filter((c) => c.prazo_producao === iso);
          return (
            <div key={iso} className={cn("rounded-xl border bg-card p-1 min-h-[74px] md:min-h-[92px]",
              iso === hoje ? "border-primary ring-1 ring-primary/40" : "border-border")}>
              <p className={cn("text-[0.6875rem] font-display font-bold px-0.5", iso === hoje ? "text-primary" : "text-muted-foreground")}>
                {Number(iso.slice(8))}
              </p>
              {doDia.slice(0, 3).map((c) => (
                <button key={c.post_id} onClick={() => aoAbrir(c.post_id)} title={`${c.titulo} · ${c.cliente_nome}`}
                  className={cn("w-full text-left rounded-md px-1 py-0.5 mb-0.5 border-l-2 text-[0.6875rem] leading-tight truncate block",
                    c.producao_status === "ajuste" ? "bg-violet-50 border-violet-500"
                    : c.producao_status === "em_producao" ? "bg-blue-50 border-blue-500"
                    : "bg-orange-50 border-orange-500")}>
                  {c.titulo || c.cliente_nome || "Card"}
                </button>
              ))}
              {doDia.length > 3 && <p className="text-[0.6875rem] font-bold text-muted-foreground px-1">+{doDia.length - 3}</p>}
            </div>
          );
        })}
      </div>
      {semPrazo.length > 0 && (
        <p className="text-[0.75rem] font-body text-muted-foreground mt-3 px-0.5">
          {semPrazo.length} card{semPrazo.length === 1 ? "" : "s"} sem prazo combinado (aparecem na visão Por prazo).
        </p>
      )}
    </div>
  );
}

/* ── O CARD ABERTO ────────────────────────────────────────────────────────── */

/* Specs por formato: a pesquisa é unânime em que a MAIOR fonte de ida e volta
   é peça sem especificação (proporção, medida, duração). Aqui o card já nasce
   com a spec do formato, sem o parceiro precisar perguntar. */
const SPEC_FORMATO: Record<string, string> = {
  reels: "9:16 · 1080x1920 · até 90s",
  carrossel: "4:5 · 1080x1350 por arte",
  foto: "4:5 · 1080x1350",
  story: "9:16 · 1080x1920",
  video: "confirmar proporção no comentário",
  shorts: "9:16 · 1080x1920 · até 60s",
  live: "16:9",
};

/* Onde a peça está DEPOIS que saiu da mão do parceiro. Ele não mexe nesse
   eixo, mas parar de ficar cego era pedido direto da pesquisa. */
const ROTULO_APROVACAO: Record<string, { txt: string; cls: string }> = {
  em_producao: { txt: "Com a social mídia", cls: "bg-slate-100 text-slate-700" },
  pendente: { txt: "Aguardando o cliente aprovar", cls: "bg-amber-100 text-amber-700" },
  ajuste_solicitado: { txt: "Cliente pediu ajuste", cls: "bg-orange-100 text-orange-700" },
  aprovado: { txt: "Aprovado pelo cliente", cls: "bg-green-100 text-green-700" },
  postado: { txt: "Postado", cls: "bg-slate-200 text-slate-600" },
};

/* O EIXO DO PARCEIRO (Walter e Gabriela, 02/10/2026). O "Aguardando o cliente
   aprovar" confundia até a social mídia: "cliente" era o cliente DELA ou ela,
   que é cliente da designer? E o parceiro não precisa acompanhar a aprovação do
   cliente final. Pra ele: a social mídia aprovou (ou não) e, no fim, postou.
   Pedido de ajuste do cliente só chega se a social mídia mandar, e aí o card
   volta pra coluna Ajuste dele com o motivo. A social mídia segue vendo o
   rótulo completo (ROTULO_APROVACAO). */
const ROTULO_APROVACAO_PARCEIRO: Record<string, { txt: string; cls: string }> = {
  em_producao: { txt: "Com a social mídia pra revisar", cls: "bg-slate-100 text-slate-700" },
  pendente: { txt: "Aprovada pela social mídia", cls: "bg-green-100 text-green-700" },
  ajuste_solicitado: { txt: "Aprovada pela social mídia", cls: "bg-green-100 text-green-700" },
  aprovado: { txt: "Aprovada pela social mídia", cls: "bg-green-100 text-green-700" },
  postado: { txt: "Postada", cls: "bg-slate-200 text-slate-600" },
};

/* ── O CHAT DO CARD ───────────────────────────────────────────────────────
   Walter, 09/09/2026: "a conversa deveria ficar do lado direito e ser um chat
   mesmo, hoje começa na metade do popup, sem pé nem cabeça, e deveria ficar em
   branco em vez de bege".

   Três mudanças de fundo, não de enfeite:
   1. Coluna inteira, do topo ao rodapé, com fundo branco. O cabeçalho fica em
      cima, as falas rolam no meio e o campo de escrever fica colado embaixo.
   2. Balões: o que é seu vai pra direita, o que é dos outros pra esquerda. É a
      leitura que qualquer pessoa já tem no dedo, de WhatsApp.
   3. Imagem na conversa. No Trello a designer solta a arte no comentário e
      todo mundo vê ali. Aqui link de imagem vira imagem, e o clipe manda uma
      do computador (que também fica anexada ao card). */

const EH_IMAGEM = /\.(png|jpe?g|gif|webp|avif|svg)(\?.*)?$/i;
const ACHAR_URL = /(https?:\/\/[^\s]+)/g;

/** Quebra o texto em pedaços: URL de imagem vira imagem, URL comum vira link
 *  clicável, o resto é texto. É o "Ref https://pinterest..." do quadro dela
 *  deixando de ser texto morto. */
function FalaFormatada({ texto, meu }: { texto: string; meu: boolean }) {
  const pedacos = texto.split(ACHAR_URL).filter((p) => p !== "");
  return (
    <>
      {pedacos.map((p, i) => {
        if (!/^https?:\/\//.test(p)) {
          return <span key={i} className="whitespace-pre-line">{p}</span>;
        }
        if (EH_IMAGEM.test(p)) {
          return (
            <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="block mt-1.5 first:mt-0">
              <img src={p} alt="" loading="lazy"
                className="rounded-lg border border-border max-h-56 w-auto object-contain bg-card" />
            </a>
          );
        }
        return (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer"
            className={cn("underline break-all", meu ? "text-white/90" : "text-primary")}>
            {p.replace(/^https?:\/\//, "").slice(0, 42)}{p.length > 50 ? "..." : ""}
          </a>
        );
      })}
    </>
  );
}

export function ChatDoCard({ cor, mensagens, texto, setTexto, enviar, enviando, anexando, aoMandarImagem, aoLimparTexto, quem, className, titulo, rodape, colunaUnica, aoApagar, vistoAte }: {
  /** Até quando o outro lado leu (Walter, 29/12/2026: conversa no padrão do
   *  Criakut). Com isto, a minha última fala lida ganha "visto". */
  vistoAte?: string | null;
  /** Apaga uma fala SUA (Gabriela, 30/11/2026). Sem isto, a lixeira não aparece. */
  aoApagar?: (id: string) => void;
  cor: string;
  /** Troca a moldura (a da caixa de entrada da Equipe não é coluna de grid). */
  className?: string;
  /** Cabeçalho da conversa. Padrão: "Conversa deste card". */
  titulo?: ReactNode;
  /** Texto de ajuda embaixo do campo. Padrão: fala do lado do parceiro. */
  rodape?: string;
  /** Card com a coluna do meio recolhida: no tablet não há 2 colunas pra ocupar. */
  colunaUnica?: boolean;
  mensagens: { id: string; texto: string; papel: string; em: string }[];
  /* QUEM É QUEM NO CHAT (Walter, 20/09/2026: "colocar nome do usuário ao invés
     de social mídia"). O papel que está olhando vira "você"; o outro lado
     ganha o nome de verdade e, quando o parceiro escolheu uma cor pra agência,
     a fala dela sai nessa cor. */
  quem?: { meuPapel: "parceiro" | "social_media"; nomeParceiro?: string | null; nomeAgencia?: string | null; corAgencia?: string | null };
  texto: string;
  setTexto: (v: string) => void;
  enviar: () => Promise<void>;
  enviando: boolean;
  anexando: boolean;
  aoMandarImagem: (arquivo: File) => void;
  aoLimparTexto: () => void;
}) {
  const fim = useRef<HTMLDivElement | null>(null);
  const lista = useRef<HTMLDivElement | null>(null);
  const inputImagem = useRef<HTMLInputElement | null>(null);
  const campo = useRef<HTMLTextAreaElement | null>(null);
  /* UM ENVIO POR VEZ (Gabriela, 30/11/2026: a mesma mensagem saiu duas vezes
     no mesmo milésimo). O Enter não olhava se já estava enviando. A trava em
     ref vale já no mesmo clique, antes do React redesenhar. */
  const mandando = useRef(false);
  const mandar = async () => {
    if (mandando.current || enviando) return;
    mandando.current = true;
    try { await enviar(); } finally { mandando.current = false; }
  };
  // Abrir a conversa já no fim: o que importa é a última fala, não a primeira.
  /* Rola SÓ a lista de falas. scrollIntoView rolava também o diálogo: no
     celular (colunas empilhadas) o card abria lá embaixo, na conversa, em vez
     de no briefing (achado no teste visual de 28/09/2026). */
  useEffect(() => { const el = lista.current; if (el) el.scrollTop = el.scrollHeight; }, [mensagens.length]);
  /* O campo cresce com o texto. Sem isso, uma mensagem de três linhas ficava
     escondida dentro de uma caixa de uma linha. */
  useEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 92)}px`;
  }, [texto]);

  return (
    <div className={className ?? cn("bg-card border-t lg:border-t-0 lg:border-l border-border flex flex-col min-h-0 lg:col-span-1 lg:order-3 lg:h-full", !colunaUnica && "md:col-span-2")}>
      {titulo ?? (
        <p className="shrink-0 px-4 py-3 border-b border-border text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <MessageCircle className="h-3.5 w-3.5" style={{ color: cor }} /> Conversa deste card
        </p>
      )}

      {/* NO CELULAR A CONVERSA FLUI NO SCROLL DO CARD (Walter, 20/11/2026: "não
          consigo ver a conversa pelo celular"). O mini-scroll aninhado (flex-1 +
          max-h-[46vh]) colapsava dentro do pai sem altura fixa e escondia as
          falas. No desktop (lg) a coluna da direita segue com rolagem própria.
          A caixa de entrada da Equipe passa className próprio e mantém o scroll. */}
      <div ref={lista} className={cn("px-3 py-3 space-y-2", className ? "flex-1 min-h-0 overflow-y-auto" : "lg:flex-1 lg:min-h-0 lg:overflow-y-auto")}>
        {mensagens.length === 0 ? (
          <p className="text-xs font-body text-muted-foreground text-center py-8 px-4 leading-relaxed">
            Nada combinado por aqui ainda. O que for escrito neste chat fica no card,
            some do WhatsApp nunca mais.
          </p>
        ) : mensagens.map((cm, i) => {
          /* O cliente escreve com vários papéis (client, cliente,
             cliente_externo, cliente_externo_aprovacao). Todos contêm
             "client"; sem isso a fala dele saía rotulada como social mídia
             (auditoria 07/09). */
          const meuPapel = quem?.meuPapel ?? "parceiro";
          const meu = cm.papel === meuPapel;
          const doCliente = /client/.test(cm.papel);
          const daAgencia = cm.papel === "social_media";
          const rotulo = meu ? "você"
            : doCliente ? "cliente"
            : daAgencia ? (quem?.nomeAgencia?.split(" ")[0] || "social mídia")
            : (quem?.nomeParceiro?.split(" ")[0] || "parceiro");
          const corDoOutro = !meu && daAgencia ? quem?.corAgencia : null;
          // "visto" só na minha última fala, como no WhatsApp e no Telegram.
          const minhaUltima = meu && !mensagens.slice(i + 1).some((x) => x.papel === meuPapel);
          return (
            <div key={cm.id} className={cn("flex flex-col", meu ? "items-end" : "items-start")}>
              <span className={cn("text-[0.6875rem] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full mb-1",
                meu ? "bg-muted text-muted-foreground"
                : doCliente ? "bg-green-100 text-green-700"
                : corDoOutro ? "text-white" : "bg-pink-100 text-pink-700")}
                style={corDoOutro ? { backgroundColor: corDoOutro } : undefined}>
                {rotulo}
              </span>
              {/* O BALÃO USA A COR DA MARCA (Walter, 09/09/2026): era roxo
                  fixo e não acompanhava a cor escolhida no sistema, então o
                  card do cliente azul tinha capa azul e conversa roxa. */}
              <div className={cn("max-w-[88%] rounded-2xl px-3 py-2 text-[0.8125rem] font-body leading-relaxed break-words",
                meu ? "text-white rounded-br-sm" : "bg-muted/70 border border-border rounded-bl-sm")}
                style={meu ? { backgroundColor: cor } : corDoOutro ? { borderLeft: `3px solid ${corDoOutro}` } : undefined}>
                <FalaFormatada texto={cm.texto} meu={meu} />
              </div>
              <span className="text-[0.6875rem] font-body text-muted-foreground mt-0.5 px-1 inline-flex items-center gap-1.5">
                {new Date(cm.em).toLocaleDateString("pt-BR")} às {new Date(cm.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                {minhaUltima && foiVista(cm.em, vistoAte) && (
                  <span className="inline-flex items-center gap-0.5 font-semibold" style={{ color: cor }}><CheckCheck className="h-3.5 w-3.5" /> visto</span>
                )}
                {meu && aoApagar && (
                  /* Alvo de toque de 44px (regra do celular) com o ícone pequeno
                     dentro, e a confirmação no popup do Cria em vez do nativo. */
                  <button type="button" aria-label="Apagar esta mensagem" title="Apagar esta mensagem"
                    onClick={async () => { if (await confirmar({ titulo: "Apagar esta mensagem?", descricao: "Ela some pros dois lados.", acao: "Apagar", destrutivo: true })) aoApagar(cm.id); }}
                    className="-my-2.5 grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:text-red-600">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            </div>
          );
        })}
        <div ref={fim} />
      </div>

      {/* O CAMPO DE ESCREVER (Walter, 09/09/2026: "ali onde a pessoa escreve o
          comentário tá zoado"). Eram três caixas soltas de alturas diferentes,
          com o texto do placeholder quebrando pra fora. Virou UMA caixa: o
          clipe e o avião moram dentro dela, e o campo cresce conforme a pessoa
          escreve, até quatro linhas. */}
      <div className="shrink-0 border-t border-border p-2.5">
        <input ref={inputImagem} type="file" accept="image/*" className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) { aoMandarImagem(f); aoLimparTexto(); }
            e.target.value = "";
          }} />
        <div className="flex items-end gap-1 rounded-2xl border border-border bg-background px-1.5 py-1.5 focus-within:border-primary/50 transition-colors">
          <button type="button" onClick={() => inputImagem.current?.click()} disabled={anexando}
            title="Mandar uma imagem (fica anexada ao card também)" aria-label="Mandar uma imagem"
            className="shrink-0 grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50">
            {anexando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-[18px] w-[18px]" />}
          </button>
          <textarea ref={campo} value={texto} onChange={(e) => setTexto(e.target.value)} rows={1}
            onKeyDown={(e) => {
              // Enter manda, Shift+Enter pula linha: gramática de chat.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void mandar(); }
            }}
            placeholder="Escreva uma mensagem"
            className="flex-1 min-w-0 resize-none bg-transparent border-0 outline-none text-base sm:text-[0.84375rem] font-body leading-relaxed py-2.5 max-h-[92px] placeholder:text-muted-foreground/70" />
          <button type="button" onClick={() => void mandar()} disabled={!texto.trim() || enviando}
            aria-label="Enviar" style={{ backgroundColor: cor }}
            className="shrink-0 grid h-11 w-11 place-items-center rounded-full text-white transition-opacity disabled:opacity-30">
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-[15px] w-[15px]" />}
          </button>
        </div>
        <p className="text-[0.6875rem] font-body text-muted-foreground/80 px-2 pt-1.5">
          {rodape ?? "Enter manda. A social mídia recebe na hora."}
        </p>
      </div>
    </div>
  );
}

/* ── O QUE AJUSTAR NESTA RODADA ──────────────────────────────────────────
   "Ajuste:" é o pedido; "Ajuste (atualizado):" é a social mídia corrigindo o
   próprio pedido (26/10/2026). Vale sempre o mais recente. Só ela edita. */
const RE_AJUSTE = /^ajuste(\s*\(atualizado\))?:\s*/i;

function AjusteDaRodada({ postId, texto, em, podeEditar }: { postId: string; texto: string; em: string; podeEditar: boolean }) {
  const editar = useEditarAjuste();
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(texto);
  useEffect(() => { if (!editando) setRascunho(texto); }, [texto, editando]);
  return (
    <div className="mt-4 rounded-xl border-2 border-violet-300 bg-violet-50 px-3.5 py-3">
      <div className="flex items-center gap-2 mb-1">
        <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-violet-900 flex items-center gap-1.5 flex-1">
          <RotateCcw className="h-3.5 w-3.5" /> O que ajustar nesta rodada
        </p>
        {podeEditar && !editando && (
          <button type="button" onClick={() => setEditando(true)}
            className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-white/80 dark:bg-violet-950/40 dark:text-violet-200 px-2.5 py-0.5 text-[0.75rem] font-body font-bold text-violet-800 hover:bg-white">
            <Pencil className="h-3 w-3" /> Editar
          </button>
        )}
      </div>
      {editando ? (
        <div className="space-y-2">
          <Textarea value={rascunho} onChange={(e) => setRascunho(e.target.value)} rows={4} autoFocus
            className="resize-none text-[0.84375rem] bg-card" />
          <div className="flex items-center gap-2 justify-end">
            <Button size="sm" variant="ghost" className="rounded-xl h-8" disabled={editar.isPending}
              onClick={() => { setEditando(false); setRascunho(texto); }}>Cancelar</Button>
            <Button size="sm" className="rounded-xl h-8 bg-violet-600 hover:bg-violet-700 text-white"
              disabled={editar.isPending || !rascunho.trim() || rascunho.trim() === texto.trim()}
              onClick={() => editar.mutate({ postId, texto: rascunho }, { onSuccess: () => setEditando(false) })}>
              {editar.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Salvar e avisar"}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-[0.84375rem] font-body text-violet-950 whitespace-pre-line leading-relaxed"><TextoComLinks texto={texto} /></p>
          <p className="text-[0.6875rem] font-body text-violet-900/70 mt-1.5">
            pedido em {new Date(em).toLocaleDateString("pt-BR")}
          </p>
        </>
      )}
    </div>
  );
}

/* ── PAINEL DE TEXTO DO BRIEFING ──────────────────────────────────────────
   Copy, gancho e legenda são o que a pessoa mais LÊ no card, e estavam num
   cartãozinho com fio colorido e rótulo miúdo em caixa alta. Aqui viram um
   painel com cabeçalho (título + copiar) e corpo de leitura: fonte maior,
   parágrafos separados e "SLIDE 1 / CENA 2" virando divisória, que é como o
   texto chega da social mídia. */
/* "SLIDE 1", "Cena 2:" e também "TELA 2 · BANCO DE IDEIAS" (o jeito que a
   copy do carrossel chega) viram divisória; "---" sozinho vira só respiro. */
const EH_MARCADOR = /^\s*(slide|cena|card|arte|parte|bloco|tela|l[aâ]mina)\s*\d+\s*([:.)·\-–]\s*.{0,50})?\s*$/i;
const EH_SEPARADOR = /^\s*[-–—_*]{3,}\s*$/;

function PainelTexto({ titulo, texto, aoCopiar, cor }: {
  titulo: string; texto: string; aoCopiar: (t: string, msg: string) => void;
  /** Cor da marca: pinta a faixa do título e o botão copiar ("deixar
   *  coloridinho", Walter, 20/09/2026). Sem cor, fica no cinza de antes. */
  cor?: string | null;
}) {
  const linhas = texto.split("\n");
  const c = cor || null;
  return (
    <div className="mt-4 rounded-xl border overflow-hidden" style={c ? { borderColor: `${c}55` } : undefined}>
      <div className={cn("flex items-center gap-2 px-3 py-2 border-b", !c && "bg-muted/50 border-border")}
        style={c ? { backgroundColor: `${c}14`, borderColor: `${c}33` } : undefined}>
        <span className="w-1.5 h-4 rounded-full shrink-0" style={{ backgroundColor: c ?? "#9ca3af" }} />
        <p className="text-[0.75rem] font-display font-bold text-foreground flex-1">{titulo}</p>
        <button type="button" onClick={() => aoCopiar(texto, `${titulo} copiado.`)}
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.75rem] font-body font-bold transition-colors border"
          style={c ? { color: c, borderColor: `${c}66`, backgroundColor: "#ffffffb3" } : undefined}>
          <CopyIcon className="h-3 w-3" /> copiar
        </button>
      </div>
      <div className="px-3.5 py-3 bg-card">
        {linhas.map((linha, i) => {
          if (!linha.trim() || EH_SEPARADOR.test(linha)) return <div key={i} className="h-2" />;
          if (EH_MARCADOR.test(linha)) {
            return (
              <p key={i} className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground mt-3 first:mt-0 pb-1 border-b border-border/70">
                {linha.trim()}
              </p>
            );
          }
          return <p key={i} className="text-[0.875rem] font-body leading-relaxed text-foreground/90 mt-1.5 first:mt-0"><TextoComLinks texto={linha} /></p>;
        })}
      </div>
    </div>
  );
}

/* LINK NO TEXTO VIRA LINK (Walter, 28/09/2026: "o link do material da marca
   não está vindo clicável, vem em formato de texto"). O brandbook, o recado e
   o briefing são texto livre, e a social mídia cola link no meio deles
   ("Material da Marca: https://drive..."). Aqui o link vira clicável, curto na
   tela e inteiro no hover. Só http(s) vira link (lib/href-seguro). */
function TextoComLinks({ texto }: { texto: string }) {
  const partes = texto.split(/(https?:\/\/[^\s<>"')\]]+)/g);
  return (
    <>
      {partes.map((p, i) => {
        const h = /^https?:\/\//i.test(p) ? hrefSeguro(p.replace(/[.,;:!?]+$/, "")) : undefined;
        if (!h) return <span key={i}>{p}</span>;
        const sobra = p.slice(h.length);
        const curto = h.replace(/^https?:\/\/(www\.)?/, "");
        return (
          <span key={i}>
            <a href={h} target="_blank" rel="noopener noreferrer" title={h}
              className="font-semibold text-primary underline underline-offset-2 break-all">
              {curto.length > 42 ? `${curto.slice(0, 40)}…` : curto}
            </a>{sobra}
          </span>
        );
      })}
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   A MARCA DENTRO DO CARD (Walter, 28/09/2026: "sempre que for um post daquele
   cliente já liberar essas informações pro designer, e no card ele ter isso
   de fácil acesso")

   O que a social mídia liberou no Canal da marca aparece aqui, sem abrir a
   ficha: o que evitar em destaque (é o que mais gera retrabalho), as cores
   como amostras que copiam o código com um toque, e o resto em linhas curtas.
   Recolhível, e o card lembra a escolha.
   ═══════════════════════════════════════════════════════════════════════════ */
function MarcaNoCard({ m, cor, agencia, aoEditar, aoCopiar }: {
  m: MarcaLiberada | null | undefined; cor: string | null;
  agencia: boolean; aoEditar?: () => void;
  aoCopiar: (t: string, msg: string) => void;
}) {
  const [aberta, setAberta] = useState<boolean>(() => {
    try { return localStorage.getItem("cria.card.marca") !== "fechada"; } catch { return true; }
  });
  const alternar = () => setAberta((v) => { try { localStorage.setItem("cria.card.marca", v ? "fechada" : "aberta"); } catch { /* sem storage */ } return !v; });
  const d = m ?? {};
  const linhas: [string, string | undefined][] = [
    ["Fontes", d.fontes], ["Expressão visual", d.expressao_visual],
    ["Tom de voz", d.tom_de_voz], ["Personalidade", d.personalidade], ["Estilo", d.estilo_comunicacao], ["Arquétipo", d.arquetipo],
    ["Público", d.publico], ["Segmento", d.segmento],
    ["Ideia central", d.ideia_central], ["Promessa", d.promessa], ["Oferta", d.oferta], ["Temas", d.temas],
  ];
  const cheias = linhas.filter(([, v]) => !!v?.trim());
  const hex = Array.from(new Set((d.paleta ?? "").match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi) ?? []));
  const tags = (d.hashtags ?? []).filter(Boolean);
  const refs = (d.referencias ?? []).filter((r) => !!hrefSeguro(r.url));
  const vazio = !d.evitar && !d.paleta && cheias.length === 0 && tags.length === 0 && refs.length === 0;

  if (vazio && !agencia) return null;
  const c = cor || "#4B3FA8";
  return (
    <div className="mt-4 rounded-xl border overflow-hidden" style={{ borderColor: `${c}40` }}>
      <button type="button" onClick={alternar} aria-expanded={aberta}
        className="w-full flex items-center gap-2 px-3 py-2 text-left" style={{ backgroundColor: `${c}10` }}>
        <Palette className="h-3.5 w-3.5 shrink-0" style={{ color: c }} />
        <span className="text-[0.75rem] font-display font-bold text-foreground flex-1">Marca deste cliente</span>
        {agencia && aoEditar && (
          <span role="link" tabIndex={0} onClick={(e) => { e.stopPropagation(); aoEditar(); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); aoEditar(); } }}
            className="text-[0.71875rem] font-body font-bold text-primary hover:underline">escolher o que vai</span>
        )}
        <ChevronRight className={cn("h-4 w-4 text-muted-foreground transition-transform", aberta && "rotate-90")} />
      </button>
      {aberta && (
        <div className="px-3.5 py-3 bg-card space-y-3">
          {vazio ? (
            <p className="text-[0.75rem] font-body text-muted-foreground leading-snug">
              Nada da marca liberado pra este cliente ainda. Escolha o que o parceiro vê em Equipe &gt; Canal da marca.
            </p>
          ) : (
            <>
              {d.evitar && (
                <div className="rounded-lg border border-red-200 bg-red-50/70 px-3 py-2">
                  <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-red-800 mb-0.5">Evite</p>
                  <p className="text-[0.8125rem] font-body text-foreground whitespace-pre-line leading-relaxed"><TextoComLinks texto={d.evitar} /></p>
                </div>
              )}
              {d.paleta && (
                <div>
                  <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground mb-1">Cores</p>
                  {hex.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-1.5">
                      {hex.map((h) => (
                        <button key={h} type="button" onClick={() => aoCopiar(h, `${h} copiado.`)} title="Copiar o código"
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background pl-1 pr-2.5 py-1 hover:border-primary/40 transition-colors">
                          <span className="w-5 h-5 rounded-full border border-border" style={{ background: h }} />
                          <span className="text-[0.71875rem] font-mono text-muted-foreground">{h}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="text-[0.78125rem] font-body text-foreground/85 whitespace-pre-line leading-relaxed line-clamp-4"><TextoComLinks texto={d.paleta} /></p>
                </div>
              )}
              {cheias.length > 0 && (
                <dl className="grid sm:grid-cols-2 gap-x-4 gap-y-2">
                  {cheias.map(([r, v]) => (
                    <div key={r} className="min-w-0">
                      <dt className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground">{r}</dt>
                      <dd className="text-[0.78125rem] font-body text-foreground/90 whitespace-pre-line leading-relaxed line-clamp-4"><TextoComLinks texto={v ?? ""} /></dd>
                    </div>
                  ))}
                </dl>
              )}
              {tags.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground flex-1">Hashtags</p>
                    <button type="button" onClick={() => aoCopiar(tags.map((t) => (t.startsWith("#") ? t : `#${t}`)).join(" "), "Hashtags copiadas.")}
                      className="text-[0.71875rem] font-body font-bold text-primary hover:underline">copiar todas</button>
                  </div>
                  <p className="text-[0.78125rem] font-body text-foreground/85">{tags.map((t) => (t.startsWith("#") ? t : `#${t}`)).join(" ")}</p>
                </div>
              )}
              {refs.length > 0 && (
                <div>
                  <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground mb-1">Referências visuais</p>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {refs.map((r, i) => (
                      <a key={`${r.url}-${i}`} href={hrefSeguro(r.url)} target="_blank" rel="noopener noreferrer" title={r.nota ?? undefined}
                        className="shrink-0 w-16 h-16 rounded-lg overflow-hidden border border-border bg-muted">
                        <img src={r.url ?? ""} alt={r.nota ?? ""} loading="lazy" className="w-full h-full object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   O MESMO CARD, VISTO PELA SOCIAL MIDIA (Walter, 20/09/2026)

   "Quando clica no post no Com parceiros precisa abrir aquela janela em
   sincronia com a do designer, e nao la dentro do cliente." Este dialogo e a
   janela do designer. Com `agencia` preenchido ele abre em modo leitura pra
   social midia: mesmo briefing, mesma conversa (ela escreve como
   social_media), mesmos anexos e versoes. Some o que e so do parceiro (Sua
   entrega, checklist pessoal, topar prazo) e entra o botao "Ir ate o post",
   que leva pro editor no cliente.
   ═══════════════════════════════════════════════════════════════════════════ */
export function CardAbertoDialog({ postId, aoFechar, agencia, jaEntregando }: {
  postId: string | null;
  aoFechar: () => void;
  /** Abre já no bloco de entrega (atalho "Entregar" da lista, 29/12/2026). */
  jaEntregando?: boolean;
  /** Presente = a social midia esta olhando, nao o parceiro. */
  agencia?: { irAoPost: () => void; nomeDoParceiro?: string | null; crmClientId?: string | null;
    /** "Eu resolvo": tira da revisão sem sair da tela (27/10/2026). Sem ele, cai no irAoPost. */
    euResolvo?: () => void };
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: card, isLoading } = useCardDoParceiro(postId);
  /* VISTO E DECISÃO DO CLIENTE (Walter, 29/11/2026): o prestador abrir a peça
     carimba "visto" pra social mídia; os dois lados leem o acompanhamento. */
  const marcarVisto = useMarcarVisto();
  const { data: acompanhamentos } = useAcompanhamento(postId ? [postId] : []);
  const acomp = postId ? acompanhamentos?.get(postId) : undefined;
  useEffect(() => {
    if (!agencia && postId) marcarVisto.mutate(postId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agencia ? null : postId]);
  const { marcar, impedimento, comentar, responderPrazo, anexar, remover } = useAcoesDoParceiro(postId);
  const marcarUrgente = useMarcarUrgente();
  /* O que o parceiro ainda pode tirar do card (a entrega DELE nesta rodada,
     antes de marcar entregue). No modo agência não se aplica. */
  const { data: removiveis = [] } = useEntregasRemoviveis(postId, !agencia);
  // No modo agencia a mensagem sai como social_media, pela mesma tabela que o
  // editor do cliente usa, e o card recarrega pra ela aparecer na hora.
  const conversaAgencia = useConversaDoCard(agencia ? postId : null);
  const apagarMensagem = useApagarMensagem();
  /* Abriu o card pelo lado da agência = leu a conversa. Sem este carimbo, a
     caixa de entrada da Equipe continuava dizendo "2 novas" de uma conversa
     que ela acabou de ler aqui. Refaz quando chega fala nova com o card aberto. */
  const marcarLida = useMarcarConversaLida();
  const qtdFalas = card?.comentarios?.length ?? 0;
  /* O PRESTADOR TAMBÉM CARIMBA (Walter, 29/12/2026): a caixa de Mensagens dele
     conta o que não leu pelo mesmo carimbo. Antes só a agência marcava. */
  useEffect(() => {
    if (postId && card) marcarLida.mutate(postId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, !!card, qtdFalas]);
  const { data: vistoAte = null } = useVistoPeloOutro(postId, qtdFalas);
  const proporPrazo = useProporPrazo();
  const resolverPrazo = useResolverPrazoSugerido();
  // A cor que EU (parceiro) dei a esta agência. No modo agência não se aplica.
  const { data: coresAgencias = {} } = useCoresDasAgencias();
  // Links úteis do cliente, lado da agência: a ficha do CRM é dela.
  const { data: crmDoCard } = useCrmClient(agencia?.crmClientId ?? undefined);
  const [texto, setTexto] = useState("");
  // Propor outra data (os dois lados): abre data + motivo.
  const [propondo, setPropondo] = useState(false);
  const [dataProposta, setDataProposta] = useState("");
  const [motivoProposta, setMotivoProposta] = useState("");
  // Entregar em dois tempos: o clique abre o campo do link da versão final.
  const [entregando, setEntregando] = useState(false);
  const [linkEntrega, setLinkEntrega] = useState("");
  // Link de arquivo grande (acima do limite de upload), mandado na conversa.
  const [linkPrevia, setLinkPrevia] = useState("");
  /* A ficha da marca DESTE cliente, pra mostrar os links dele no próprio card
     e abrir a ficha por cima, sem mandar a pessoa pra outra tela. */
  const { data: minhasMarcas = [] } = useMinhasMarcas();
  // Cliente com conta no Cria: a marca vem com a chave da ficha do CRM (crm_client_id).
  const chaveDaMarca = card?.external_client_id ?? card?.crm_client_id ?? null;
  const marcaDoCard = chaveDaMarca
    ? minhasMarcas.find((m) => m.external_client_id === chaveDaMarca) ?? null
    : null;
  const [fichaAberta, setFichaAberta] = useState<MarcaDoParceiro | null>(null);
  /* O PRAZO NA FAIXA DE CIMA (28/09/2026). O bloco inteiro (topar, sugerir,
     propor com motivo) abre num popover a partir da pílula; o "Topo" rápido
     fica visível direto na faixa quando a bola está com quem está olhando. */
  const [prazoAberto, setPrazoAberto] = useState(false);
  const renderPrazo = (card: CardAberto) => {
                  const st = card.prazo_status;
                  const euSouAgencia = !!agencia;
                  const bolaComigo = euSouAgencia ? st === "negociando" : st === "proposto";
                  const outro = euSouAgencia ? (agencia?.nomeDoParceiro?.split(" ")[0] ?? "o parceiro") : (card.agencia.split(" ")[0] || "a social mídia");
                  const dataEmJogo = st === "negociando" ? card.prazo_sugerido : card.prazo_producao;
                  const atrasado = st !== "negociando" && !!card.prazo_producao && card.prazo_producao <= hojeBR() && card.producao_status !== "entregue";
                  const tom = bolaComigo ? "border-amber-300 bg-amber-50/70" : st === "negociando" || st === "proposto" ? "border-blue-200 bg-blue-50/70" : atrasado ? "border-red-200 bg-red-50" : "border-border bg-background";
                  const titulo = st === "negociando" ? "Prazo em negociação" : st === "proposto" ? "Prazo proposto" : "Entrega combinada";

                  const aceitar = () => {
                    if (euSouAgencia && card.prazo_sugerido) resolverPrazo.mutate({ postId: card.id, dataAceita: card.prazo_sugerido });
                    else responderPrazo.mutate({ aceita: true });
                  };
                  const propor = () => {
                    if (!dataProposta) return;
                    if (euSouAgencia) proporPrazo.mutate({ postId: card.id, data: dataProposta, motivo: motivoProposta });
                    else responderPrazo.mutate({ aceita: false, sugestao: dataProposta, motivo: motivoProposta });
                    setPropondo(false); setDataProposta(""); setMotivoProposta("");
                  };
                  const ocupado = proporPrazo.isPending || responderPrazo.isPending || resolverPrazo.isPending;

                  return (
                    <div className={cn("rounded-xl border px-3.5 py-3 space-y-2", tom)}>
                      <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Clock className="h-3 w-3" /> {titulo}
                      </p>
                      <p className={cn("font-display font-extrabold text-lg", atrasado ? "text-red-600" : "text-foreground")}>
                        {dataEmJogo ? dataBR(dataEmJogo) : "A combinar"}
                      </p>
                      {st === "negociando" && !euSouAgencia && (
                        <p className="text-[0.75rem] font-body text-blue-800/80">Você sugeriu. Aguardando {outro}.</p>
                      )}
                      {st === "negociando" && euSouAgencia && (
                        <p className="text-[0.75rem] font-body text-amber-900/80">{outro} sugeriu essa data (o combinado era {dataBR(card.prazo_producao)}).</p>
                      )}
                      {st === "proposto" && euSouAgencia && (
                        <p className="text-[0.75rem] font-body text-blue-800/80">Aguardando {outro} topar.</p>
                      )}

                      {!propondo ? (
                        <div className="space-y-1.5 pt-0.5">
                          {bolaComigo && (
                            <Button size="sm" className="w-full rounded-xl" disabled={ocupado} onClick={aceitar}>
                              {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Check className="h-4 w-4 mr-1.5" /> Topo {dataEmJogo ? dataBR(dataEmJogo) : "esse prazo"}</>}
                            </Button>
                          )}
                          <button type="button" onClick={() => { setPropondo(true); setDataProposta(card.prazo_producao ?? ""); }}
                            className={cn("w-full text-[0.75rem] font-body font-bold", bolaComigo ? "text-amber-800" : "text-primary")}>
                            {bolaComigo ? "Sugerir outra data" : card.prazo_producao ? "Propor outra data" : "Propor uma data"}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <input type="date" value={dataProposta} min={hojeBR()} onChange={(e) => setDataProposta(e.target.value)}
                            className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-[0.78125rem] font-body" />
                          <input type="text" value={motivoProposta} onChange={(e) => setMotivoProposta(e.target.value)}
                            placeholder="Motivo (opcional, ex.: semana cheia)"
                            className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-[0.78125rem] font-body" />
                          <div className="flex gap-1.5">
                            <Button size="sm" className="flex-1 rounded-xl" disabled={!dataProposta || ocupado} onClick={propor}>
                              {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar"}
                            </Button>
                            <Button size="sm" variant="ghost" className="rounded-xl" onClick={() => setPropondo(false)}>Cancelar</Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
  };

  // Histórico de versões: só busca quando ele abre (a query espera o postId).
  const [vendoHistorico, setVendoHistorico] = useState(false);
  // Peça aberta na galeria (null = fechada). Ver GaleriaDePecas.
  const [pecaNaGaleria, setPecaNaGaleria] = useState<number | null>(null);
  const { data: versoes = [], isLoading: carregandoVersoes } = useVersoesDaPeca(vendoHistorico ? postId : null);
  // Entrega com ARQUIVO (fase 3): sobe direto pro card, sem passar por link.
  const inputArquivo = useRef<HTMLInputElement | null>(null);
  // Checklist pessoal (camada privada do card).
  const { data: metasCards = {} } = useMetasDosCards();
  const salvarMeta = useSalvarCardMeta();
  const minhaMeta = postId ? metasCards[postId] : undefined;
  const [novoItem, setNovoItem] = useState("");
  const [pausandoCard, setPausandoCard] = useState(false);
  const [motivoPausaCard, setMotivoPausaCard] = useState("");

  /* RASCUNHO É DO CARD, NÃO DA JANELA (Agatha, 02/10/2026: "quando coloco um
     link num card, todos os outros que eu abro já estão com esse link").
     O popup é o mesmo componente pra todos os cards: troca só o postId, e os
     campos digitados (link da entrega, link de arquivo grande, mensagem,
     proposta de prazo, item do checklist) ficavam com o valor do card
     anterior. Ela entregava a peça B com o link da peça A. Trocou de card,
     zera tudo. */
  useEffect(() => {
    setTexto(""); setPropondo(false); setDataProposta(""); setMotivoProposta("");
    setEntregando(!!jaEntregando && !!postId); setLinkEntrega(""); setLinkPrevia("");
    setFichaAberta(null); setPrazoAberto(false); setVendoHistorico(false); setNovoItem("");
    setPausandoCard(false); setMotivoPausaCard("");
  }, [postId]);

  const enviar = async () => {
    const t = texto.trim();
    if (!t) return;
    if (agencia) {
      await conversaAgencia.enviar.mutateAsync(t);
      void qc.invalidateQueries({ queryKey: ["parceiro-card", postId] });
    } else {
      await comentar.mutateAsync(t);
    }
    setTexto("");
  };

  // Clipboard falha em iframe/HTTP/permissão negada: sem o try o erro
  // estourava mudo e o botão parecia quebrado.
  const copiar = async (txt: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      toast.success(msg);
    } catch {
      toast.error("Não consegui copiar. Selecione o texto e copie manualmente.");
    }
  };

  return (
    <Dialog open={!!postId} onOpenChange={(v) => !v && aoFechar()}>
      {/* ALTURA FIXA, NÃO MÁXIMA (Walter, 09/09/2026): com `max-h` o diálogo
          encolhia até o tamanho do briefing e a conversa nascia no meio da
          tela, "sem pé nem cabeça". Agora ele ocupa uma altura definida e cada
          coluna rola por dentro: o chat começa no topo e termina no rodapé,
          como chat de verdade. */}
      {/* `p-0 sm:p-0` (Walter, 09/09/2026: "ainda não está cobrindo a parte
          superior"). O DialogContent do Cria tem `p-6 sm:p-7`, e o `p-0`
          sozinho só anulava o p-6: no desktop sobravam 28px de branco em volta,
          que é exatamente a moldura que aparecia em cima da faixa. */}
      <DialogContent className="max-w-[1240px] w-[calc(100vw-2rem)] p-0 sm:p-0 gap-0 rounded-2xl border-0 overflow-hidden h-[92vh] flex flex-col bg-card [&>button:last-child]:hidden">
        {isLoading || !card ? (
          <div className="grid place-items-center py-20"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <>
            {/* URGENTE (15/10/2026, mockup aprovado): faixa vermelha acima da
                capa, nos dois lados. A social mídia tira daqui mesmo. */}
            {card.urgente && (
              <div className="shrink-0 bg-red-600 text-white px-5 py-2 flex items-center gap-2 text-[0.8125rem] font-body font-bold">
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                <span className="flex-1 min-w-0">
                  {agencia ? "Urgente: você marcou como prioridade" : "Urgente: a social mídia marcou como prioridade"}
                </span>
                {agencia && (
                  <button type="button" disabled={marcarUrgente.isPending}
                    onClick={() => marcarUrgente.mutate({ postId: card.id, urgente: false })}
                    className="shrink-0 rounded-full bg-white/20 hover:bg-white/30 px-3 py-1 text-[0.75rem] font-bold transition-colors disabled:opacity-60">
                    Tirar urgência
                  </button>
                )}
              </div>
            )}
            {/* IMPEDIMENTO / PAUSA (Walter e Agatha, 09/11/2026): faixa âmbar
                visível para o parceiro e para a social mídia quando a produção
                está aguardando fotos, briefing ou insumo. */}
            {card.impedimento && (
              <div className="shrink-0 bg-amber-500 text-amber-950 px-5 py-2 flex items-center gap-2 text-[0.8125rem] font-body font-bold">
                <PauseCircle className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                <span className="flex-1 min-w-0 truncate">
                  Pausado / Impedimento: {card.impedimento}
                </span>
                <button type="button" disabled={impedimento.isPending}
                  onClick={() => impedimento.mutate(null)}
                  className="shrink-0 rounded-full bg-black/15 hover:bg-black/25 text-amber-950 px-3 py-1 text-[0.75rem] font-bold transition-colors disabled:opacity-60">
                  {agencia ? "Resolver impedimento" : "Retomar produção"}
                </button>
              </div>
            )}
            {/* A CAPA DA MARCA. Era uma faixa chapada na cor do cliente, e
                ficava apagada (Walter, 09/09/2026). Agora ela usa o LOGO do
                cliente de duas formas: borrado e ampliado no fundo, dando
                textura e profundidade na cor da própria marca, e nítido na
                frente junto do nome. Sem logo, continua o degradê da cor, mas
                com o nome escrito: faixa vazia não diz de quem é a peça. */}
            {/* A capa encolheu (Walter, 09/09/2026): 112px de degradê com dois
                círculos translúcidos ocupavam a primeira dobra e não diziam
                nada. Vira uma faixa fina de identificação, como o cabeçalho de
                card do Trello.
                OVERFLOW-CLIP, NÃO HIDDEN (29/09/2026): o logo borrado em
                scale(1.8) deixa a faixa com 1.7x de largura "rolável". Com
                hidden, o navegador rolava a faixa pro lado quando o foco voltava
                do popover do prazo, e o título e a foto sumiam pela esquerda.
                Clip corta igual, mas não deixa rolar. */}
            <div className="relative shrink-0 overflow-clip"
              style={{ background: `linear-gradient(135deg, ${card.marca.cor || "#4B3FA8"}, ${card.marca.cor || "#4B3FA8"}cc)` }}>
              {card.marca.logo && (
                <img src={card.marca.logo} alt="" aria-hidden draggable={false}
                  className="absolute inset-0 w-full h-full object-cover opacity-25"
                  style={{ transform: "scale(1.8)", filter: "blur(26px) saturate(1.4)" }} />
              )}
              {/* O X PADRÃO DO DIALOG some (é cinza-claro e sumia em cima da
                  capa colorida). Este é redondo, com fundo próprio, e continua
                  legível em qualquer cor de marca (Walter, 09/09/2026). */}
              <button type="button" onClick={aoFechar} aria-label="Fechar"
                className="absolute right-3 top-3 z-20 grid h-8 w-8 place-items-center rounded-full bg-black/25 text-white backdrop-blur-sm transition-colors hover:bg-black/45">
                <X className="h-4 w-4" strokeWidth={2.5} />
              </button>
              {/* A CAPA DE VERDADE (Walter, 09/09/2026: "a borda superior podia
                  cobrir todo o topo do pop-up"). Tendo arte no card, ela vira
                  a faixa inteira, de ponta a ponta, com o degradê da marca por
                  cima pra o nome continuar legível. É o cover do Trello. */}
              {(() => {
                const capa = (card.midias ?? []).find((m) => {
                  const src = m.thumb || m.url || "";
                  return /^image\//.test(m.tipo ?? "") || EH_IMAGEM.test(src);
                });
                if (!capa) return null;
                return (
                  <>
                    <img src={capa.thumb || capa.url || ""} alt="" aria-hidden draggable={false}
                      className="absolute inset-0 w-full h-full object-cover" />
                    <span aria-hidden className="absolute inset-0"
                      style={{ background: `linear-gradient(to top, ${card.marca.cor || "#4B3FA8"}f2 35%, ${card.marca.cor || "#4B3FA8"}66)` }} />
                  </>
                );
              })()}
              <div className="relative flex flex-wrap items-start gap-x-3 gap-y-2.5 px-5 pt-4 pb-4">
                {card.marca.logo && (
                  <span className="w-11 h-11 rounded-full bg-white/95 border-2 border-white/70 overflow-hidden grid place-items-center shrink-0 shadow-lg">
                    <img src={card.marca.logo} alt="" className="w-full h-full object-contain" loading="lazy" />
                  </span>
                )}
                <span className="min-w-0 flex-1 pr-10 md:pr-0 basis-[60%]">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-[0.75rem] font-body font-bold text-white/85 truncate">
                      {card.marca.nome || "Cliente"}
                      {card.marca.handle && <span className="font-normal text-white/65"> @{card.marca.handle.replace(/^@/, "")}</span>}
                    </span>
                  </span>
                  {/* O TÍTULO SUBIU PRA FAIXA (Walter, 09/09/2026): "a borda
                      superior podia cobrir todo o topo do pop-up, ficar
                      integrada". Com o nome da peça aqui, a faixa deixa de ser
                      enfeite e vira o cabeçalho do card, como no Trello. */}
                  <DialogTitle className="block font-display font-extrabold text-white text-[1.1875rem] leading-tight mt-0.5 drop-shadow">
                    {card.titulo || "Sem título"}
                  </DialogTitle>
                  <span className="block text-[0.75rem] font-body text-white/75 mt-1 truncate">
                    {agencia ? <>com {agencia.nomeDoParceiro ?? "o parceiro"}</> : (
                      <>delegado por{" "}
                        <span className="inline-flex items-center gap-1 font-semibold">
                          {card.agencia_id && coresAgencias[card.agencia_id] && (
                            <span className="inline-block w-2.5 h-2.5 rounded-full ring-1 ring-white/70" style={{ backgroundColor: coresAgencias[card.agencia_id] }} />
                          )}
                          {card.agencia}
                        </span>
                      </>
                    )}
                    {card.publica_em && <> · publica em {dataBR(card.publica_em)}</>}
                  </span>
                </span>
                {/* ═══ PRAZO E AÇÕES NA FAIXA (Walter, 28/09/2026) ═══
                    Moravam numa coluna do meio que, sem material e marca,
                    tinha sobrado só com a data. Agora ficam aqui em cima: a
                    pílula do prazo (abre o combinado completo), o "Topo" rápido
                    quando a resposta é de quem olha, e o atalho do lado. No
                    celular a fileira desce pra baixo do título. */}
                {(() => {
                  const st = card.prazo_status;
                  const bolaComigo = agencia ? st === "negociando" : st === "proposto";
                  const dataEmJogo = st === "negociando" ? card.prazo_sugerido : card.prazo_producao;
                  const atrasado = st !== "negociando" && !!card.prazo_producao && card.prazo_producao <= hojeBR() && card.producao_status !== "entregue";
                  const rotulo = st === "negociando" ? "Prazo em negociação" : st === "proposto" ? "Prazo proposto" : "Entrega";
                  const ocupado = responderPrazo.isPending || resolverPrazo.isPending;
                  return (
                    <div className="w-full md:w-auto md:mr-11 flex flex-wrap items-center gap-2 md:justify-end shrink-0">
                      <Popover open={prazoAberto} onOpenChange={setPrazoAberto}>
                        <PopoverTrigger asChild>
                          <button type="button"
                            className={cn("inline-flex items-center gap-1.5 rounded-full px-3 h-9 text-[0.78125rem] font-body font-bold shadow-sm transition-colors",
                              bolaComigo ? "bg-amber-300 text-amber-950 hover:bg-amber-200"
                                : atrasado ? "bg-red-600 text-white hover:bg-red-500"
                                : "bg-white/95 text-foreground hover:bg-white")}>
                            <Clock className="h-3.5 w-3.5" />
                            {/* No celular o rótulo encurta pra pílula e o Topo caberem numa linha. */}
                            <span className="hidden sm:inline">{rotulo}</span><span className="sm:hidden">Prazo</span>
                            {" "}{dataEmJogo ? dataBR(dataEmJogo) : "a combinar"}
                            <ChevronRight className="h-3.5 w-3.5 rotate-90 opacity-70" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-[290px] p-2 rounded-2xl">
                          {renderPrazo(card)}
                        </PopoverContent>
                      </Popover>
                      {bolaComigo && dataEmJogo && (
                        <Button size="sm" className="rounded-full h-9 bg-card text-foreground hover:bg-white/90 shadow-sm" disabled={ocupado}
                          onClick={() => {
                            if (agencia && card.prazo_sugerido) resolverPrazo.mutate({ postId: card.id, dataAceita: card.prazo_sugerido });
                            else responderPrazo.mutate({ aceita: true });
                          }}>
                          {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Check className="h-4 w-4 mr-1" /> Topo {dataBR(dataEmJogo)}</>}
                        </Button>
                      )}
                      {agencia && (
                        <Button size="sm" className="rounded-full h-9 bg-card text-foreground hover:bg-white/90 shadow-sm" onClick={agencia.irAoPost}
                          title="Pra editar a peça, trocar o prazo ou o cachê">
                          <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Ir até o post
                        </Button>
                      )}
                      {!agencia && card.producao_status === "entregue" && (
                        <Button size="sm" className="rounded-full h-9 bg-card text-foreground hover:bg-white/90 shadow-sm" disabled={marcar.isPending}
                          onClick={() => marcar.mutate({ status: "em_producao" })}>
                          <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Reabrir
                        </Button>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
            {/* TRÊS COLUNAS NO DESKTOP (Walter, 09/09/2026): briefing | conversa |
                ações, no espírito do Trello. A conversa estava embaixo do
                briefing, então quem estava lendo o roteiro não via o que tinha
                sido combinado sem rolar. Na ordem do HTML a barra de ações vem
                antes da conversa, porque no tablet (2 colunas) a conversa vira
                uma faixa cheia embaixo; no desktop o `order` recoloca ela no
                meio. */}
            {/* grid-cols-[minmax(0,1fr)] no celular: sem isso a coluna única
                crescia até o conteúdo mais largo do bloco de entrega e o card do
                parceiro vazava pra direita (teste visual de 28/09/2026). */}
            <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_370px] overflow-y-auto lg:overflow-hidden">
              <div className="p-5 lg:order-1 lg:overflow-y-auto">
                {/* ESPECIFICAÇÕES: a maior fonte de ida e volta na pesquisa é
                    peça sem spec (proporção, medida, nº de artes). Aqui elas já
                    vêm no card, sem o parceiro precisar perguntar. */}
                {/* NA COR DO FORMATO (Walter, 16/09/2026): eram três pílulas
                    cinzas e uma preta, e a mais importante delas (o que a peça
                    É) não se distinguia das outras. O app inteiro já fala por
                    cor de formato (kanban, calendário, filtros): carrossel é
                    verde, reels é azul, foto é laranja. O card do parceiro era
                    o único lugar que ignorava essa língua.
                    Cheio no formato, lavado no que acompanha ele (a spec e o
                    número de artes, que são consequência do formato). A
                    plataforma fica neutra de propósito: cor aqui significa
                    FORMATO, e duas cores concorrendo não significam nada. */}
                <div className="flex items-center gap-1.5 flex-wrap" style={formatColorVars(card.formato)}>
                  {card.formato && (
                    <span className={cn("text-[0.6875rem] font-bold px-2 py-1 rounded-full", FORMAT_CHIP_SOLID_CLASS)}>
                      {FORMATO[card.formato] ?? card.formato}
                    </span>
                  )}
                  {card.formato && SPEC_FORMATO[card.formato] && (
                    <span className={cn("text-[0.6875rem] font-bold px-2 py-1 rounded-full", FORMAT_CHIP_SOFT_CLASS)}>
                      {SPEC_FORMATO[card.formato]}
                    </span>
                  )}
                  {card.formato === "carrossel" && Array.isArray(card.blocos) && (card.blocos as unknown[]).length > 0 && (
                    <span className={cn("text-[0.6875rem] font-bold px-2 py-1 rounded-full", FORMAT_CHIP_SOFT_CLASS)}>
                      {(card.blocos as unknown[]).length} arte{(card.blocos as unknown[]).length === 1 ? "" : "s"}
                    </span>
                  )}
                  {card.plataforma && (
                    <span className="text-[0.6875rem] font-bold px-2 py-1 rounded-full border border-border text-muted-foreground capitalize">
                      {card.plataforma}
                    </span>
                  )}
                  {/* ETIQUETAS e LINHA EDITORIAL: o RPC já mandava, a tela
                      jogava fora. É o que diz ao designer em que gaveta da
                      estratégia a peça entra (Walter, 09/09/2026). */}
                  {(card.etiquetas ?? []).map((et) => (
                    <span key={et} className="text-[0.6875rem] font-bold px-2 py-1 rounded-full border border-border text-muted-foreground">
                      {et}
                    </span>
                  ))}
                  {/* Depois que saiu da mão dele, onde a peça está. Fim da
                      cegueira pós-entrega. */}
                  {(() => {
                    const mapa = agencia ? ROTULO_APROVACAO : ROTULO_APROVACAO_PARCEIRO;
                    const r = card.producao_status === "entregue" && card.aprovacao ? mapa[card.aprovacao] : null;
                    return r ? <span className={cn("text-[0.6875rem] font-bold px-2 py-1 rounded-full", r.cls)}>{r.txt}</span> : null;
                  })()}
                  {!agencia && acomp?.cliente_decisao === "aprovado" && (
                    <span className="text-[0.6875rem] font-bold px-2 py-1 rounded-full bg-green-100 text-green-700">Cliente aprovou</span>
                  )}
                  {agencia && rotuloVisto(acomp?.visto_em) && (
                    <span className="text-[0.6875rem] font-bold px-2 py-1 rounded-full border border-border text-muted-foreground">
                      {rotuloVisto(acomp?.visto_em)} pelo prestador
                    </span>
                  )}
                </div>

                {/* OBSERVAÇÕES DA SOCIAL MÍDIA LOGO ABAIXO DO FORMATO (Walter,
                    14/10/2026: "colocar mais pra cima, logo após o tamanho, e
                    deixar mais destacado, tá meio apagado"). Em 28/09 já tinham
                    saído do fim do card; agora são a primeira coisa depois do
                    formato, com caixa forte, ícone e texto maior. */}
                {card.notas?.trim() && (
                  <div className="mt-3.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-3.5 py-3 shadow-[0_1px_0_rgba(180,83,9,0.08)]">
                    <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-amber-900 mb-1 flex items-center gap-1.5">
                      <StickyNote className="h-3.5 w-3.5" /> Observações da social mídia
                    </p>
                    <p className="text-[0.9375rem] font-body font-medium text-foreground whitespace-pre-line leading-relaxed"><TextoComLinks texto={card.notas} /></p>
                  </div>
                )}

                {/* CONTRATO DA PEÇA (Walter, 29/12/2026): única porta de entrada do
                    contrato com aceite, pros dois lados do card. O resto mora em
                    src/components/contratos. Mostra também o "ajuste extra". */}
                <ContratoDaDemanda className="mt-4" postId={card.id} lado={agencia ? "agencia" : "prestador"}
                  titulo={card.titulo} formato={card.formato} cache={card.cache} prazo={card.prazo_producao}
                  agenciaId={card.agencia_id} agenciaNome={card.agencia} clienteFinal={card.marca?.nome}
                  nomeDoParceiro={agencia?.nomeDoParceiro} />

                {/* Só a social mídia vê: revisar a entrega (Tá ok / Pedir
                    ajuste) e o cachê, sem sair do card (29/09/2026). */}
                {agencia && (
                  <PainelDaAgenciaNoCard postId={card.id} producaoStatus={card.producao_status}
                    aprovacao={card.aprovacao} cache={card.cache} nomeParceiro={agencia.nomeDoParceiro} onEuResolvo={agencia.euResolvo ?? agencia.irAoPost} onAbrirPost={agencia.irAoPost} />
                )}

                {/* ═══ O RECADO FIXO DA SOCIAL MÍDIA (Canal da marca, 28/09/2026) ═══
                    A regra que vale pra toda peça deste cliente. Primeira coisa
                    que o parceiro lê, antes do briefing. */}
                {/* O QUE AJUSTAR NESTA RODADA (Agatha, 02/10/2026: "não soube achar
                    o ajustar o texto, era pra aparecer dentro do card?"). O motivo
                    ia só pra conversa, misturado com o resto. Com a peça em
                    Ajuste, ele fica em destaque antes de tudo. */}
                {card.producao_status === "ajuste" && (() => {
                  const ultimo = [...(card.comentarios ?? [])].reverse()
                    .find((c) => c.papel === "social_media" && RE_AJUSTE.test(c.texto ?? ""));
                  if (!ultimo) return null;
                  return <AjusteDaRodada postId={card.id} texto={ultimo.texto.replace(RE_AJUSTE, "")} em={ultimo.em} podeEditar={!!agencia} />;
                })()}

                {card.canal_recado && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3">
                    <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-amber-900 mb-1">
                      Recado fixo {agencia ? "(o parceiro vê isto em todo card)" : "da social mídia pra este cliente"}
                    </p>
                    <p className="text-[0.84375rem] font-body text-foreground whitespace-pre-line leading-relaxed"><TextoComLinks texto={card.canal_recado} /></p>
                  </div>
                )}

                {/* ═══ MATERIAL NO TOPO (Walter, 28/09/2026: "não ter sempre a
                    material referência no meio, conseguir minimizar essa parte do
                    meio ou colocar pra cima") ═══
                    Era um bloco na coluna do meio, abaixo do prazo. Virou uma
                    faixa de botões aqui em cima: pasta da peça, referência, pasta
                    geral do cliente, os links úteis e a ficha. Quem monta arte
                    abre pasta antes de ler parágrafo. */}
                {(() => {
                  const linksCliente = (card.canal_links
                    ?? (agencia ? (crmDoCard?.useful_links ?? []) : (marcaDoCard?.links ?? []))) as { label?: string | null; url: string }[];
                  const itens: { chave: string; rotulo: string; url: string; icone: "pasta" | "ref" | "link" }[] = [];
                  // Só http(s) vira link (ver lib/href-seguro).
                  const add = (chave: string, rotulo: string, url: string | null | undefined, icone: "pasta" | "ref" | "link") => {
                    const h = hrefSeguro(url);
                    if (h) itens.push({ chave, rotulo, url: h, icone });
                  };
                  add("pasta-peca", "Pasta desta peça", card.pasta_drive, "pasta");
                  // A REFERÊNCIA DESTA PEÇA SAIU DAQUI (Gabriela, 29/09/2026). O
                  // campo guarda VÁRIOS links, um por linha; aqui virava um botão
                  // só com os dois links colados, e o clique abria endereço
                  // quebrado. Agora cada link aparece por extenso logo abaixo das
                  // Observações, que é onde fica o briefing desta peça.
                  add("pasta-geral", "Pasta geral do cliente", card.canal_pasta, "pasta");
                  linksCliente.filter((l) => l?.url?.trim() && l.url !== card.canal_pasta).forEach((l, i) =>
                    add(`l${i}`, l.label?.trim() || "Link", l.url, /drive\.google|dropbox|onedrive/i.test(l.url) ? "pasta" : "link"));
                  const Icone = ({ t }: { t: "pasta" | "ref" | "link" }) => t === "pasta"
                    ? <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: card.marca.cor || undefined }} />
                    : t === "ref" ? <Play className="h-3.5 w-3.5 shrink-0" style={{ color: card.marca.cor || undefined }} />
                    : <Link2 className="h-3.5 w-3.5 shrink-0" style={{ color: card.marca.cor || undefined }} />;
                  return (
                    <div className="mt-4">
                      <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1.5">
                        <Folder className="h-3 w-3" /> Material e referências
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {itens.map((it) => (
                          <a key={it.chave} href={it.url} target="_blank" rel="noopener noreferrer" title={it.url}
                            className="inline-flex items-center gap-1.5 max-w-full rounded-full border border-border bg-background px-3 py-1.5 text-[0.78125rem] font-body font-bold text-foreground hover:border-primary/40 transition-colors">
                            <Icone t={it.icone} />
                            <span className="truncate max-w-[220px]">{it.rotulo}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
                          </a>
                        ))}
                        {/* A ficha da marca: pro parceiro abre por cima do card;
                            pra social mídia leva ao brandbook do cliente. */}
                        {agencia ? (
                          <button type="button"
                            onClick={() => (agencia.crmClientId ?? card.crm_client_id)
                              ? navigate(`/socialmidia/equipe/canal?cliente=${agencia.crmClientId ?? card.crm_client_id}`)
                              : agencia.irAoPost()}
                            className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-primary/40 bg-card px-3 py-1.5 text-[0.78125rem] font-body font-bold text-primary hover:border-primary transition-colors">
                            <Sparkles className="h-3.5 w-3.5" /> Editar canal da marca
                          </button>
                        ) : (
                          <button type="button"
                            onClick={() => marcaDoCard ? setFichaAberta(marcaDoCard) : navigate("/socialmidia/marcas")}
                            className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-primary/40 bg-card px-3 py-1.5 text-[0.78125rem] font-body font-bold text-primary hover:border-primary transition-colors">
                            <Sparkles className="h-3.5 w-3.5" /> Ficha da marca
                          </button>
                        )}
                      </div>
                      {itens.length === 0 && (
                        <p className="text-[0.71875rem] font-body text-muted-foreground mt-1.5 leading-snug">
                          {agencia
                            ? "Nenhum material ainda. Deixe a pasta geral e os links do cliente no Canal da marca (vale pra toda peça) e, no post, a pasta e a referência desta peça."
                            : "Nenhum link ainda, nem nesta peça nem no cliente. Peça na conversa: a social mídia cadastra uma vez e aparece aqui em todas as peças do cliente."}
                        </p>
                      )}
                    </div>
                  );
                })()}

                <MarcaNoCard m={card.marca_liberada} cor={card.marca.cor} agencia={!!agencia} aoCopiar={copiar}
                  aoEditar={(agencia?.crmClientId ?? card.crm_client_id)
                    ? () => navigate(`/socialmidia/equipe/canal?cliente=${agencia?.crmClientId ?? card.crm_client_id}`)
                    : undefined} />

                {/* REFERÊNCIAS DESTA PEÇA (Gabriela, 29/09/2026): o campo "Ideia /
                    Referência (links)" do post. Um link por linha no banco; aqui
                    cada um vira uma linha clicável própria, com o endereço à
                    mostra, pra quem produz saber o que vai abrir. */}
                {(() => {
                  const refs = parseRefLinks(card.referencia)
                    .map((l) => ({ bruto: l, href: hrefSeguro(refLinkHref(l)) }))
                    .filter((r): r is { bruto: string; href: string } => !!r.href);
                  if (refs.length === 0) return null;
                  return (
                    <div className="mt-4">
                      <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1.5">
                        <Play className="h-3 w-3" /> {refs.length > 1 ? "Referências desta peça" : "Referência desta peça"}
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {refs.map((r, i) => (
                          <a key={`${r.href}-${i}`} href={r.href} target="_blank" rel="noopener noreferrer" title={r.href}
                            className="flex items-center gap-2 min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-[0.8125rem] font-body font-semibold text-primary hover:border-primary/40 hover:underline transition-colors">
                            <Link2 className="h-3.5 w-3.5 shrink-0" style={{ color: card.marca.cor || undefined }} />
                            <span className="truncate">{refs.length > 1 ? `${i + 1}. ` : ""}{refLinkLabel(r.bruto, 80)}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 ml-auto text-muted-foreground" />
                          </a>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* ═══════════════════════════════════════════════════════════
                    O QUE APONTARAM NA ARTE (circuito 6, 15/09/2026)

                    Isto entra ANTES dos arquivos e antes do copy, e é de
                    propósito: quando existe alfinete, ele é a instrução mais
                    precisa que o card tem. "O logo ficou estranho" mandava o
                    designer adivinhar; o ponto na arte acaba com a adivinhação.

                    A arte aparece grande, com as bolinhas numeradas, e a lista
                    ao lado usa os MESMOS números. Ver e ler batem.
                    ═══════════════════════════════════════════════════════════ */}
                {(() => {
                  const apontados = (card.comentarios ?? []).filter(
                    (c) => c.ancora_x != null && c.ancora_y != null);
                  if (apontados.length === 0) return null;
                  const midias = (card.midias ?? []).filter((m) => m.url || m.thumb);
                  // Agrupa por slide: um carrossel pode ter ponto em vários.
                  const porSlide = new Map<number, typeof apontados>();
                  for (const c of apontados) {
                    const i = c.midia_indice ?? 0;
                    porSlide.set(i, [...(porSlide.get(i) ?? []), c]);
                  }
                  let n = 0;
                  return (
                    <div className="mt-4 rounded-2xl border border-[#EA4918]/30 bg-[#EA4918]/[0.04] p-3.5">
                      <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-[#EA4918] mb-2 inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" /> Apontaram na arte ({apontados.length})
                      </p>
                      <div className="space-y-4">
                        {[...porSlide.entries()].sort((a, b) => a[0] - b[0]).map(([slide, itens]) => {
                          const m = midias[slide];
                          const src = m?.thumb || m?.url || "";
                          const ehImagem = !!src && (/^image\//.test(m?.tipo ?? "") || EH_IMAGEM.test(src));
                          const base = n;
                          n += itens.length;
                          return (
                            <div key={slide}>
                              {midias.length > 1 && (
                                <p className="text-[0.75rem] font-body font-bold text-muted-foreground mb-1.5">
                                  Peça {slide + 1} de {midias.length}
                                </p>
                              )}
                              {ehImagem ? (
                                <CamadaDeAlfinetes
                                  className="rounded-xl overflow-hidden border border-border bg-muted max-w-sm"
                                  alfinetes={itens.map((c, i) => ({
                                    id: c.id, x: Number(c.ancora_x), y: Number(c.ancora_y),
                                    texto: c.texto,
                                    deQuem: /cliente/.test(c.papel) ? "cliente" as const : "equipe" as const,
                                    segundo: c.ancora_seg ?? null,
                                  }))}
                                >
                                  <img src={src} alt="" className="w-full h-auto block" loading="lazy" />
                                </CamadaDeAlfinetes>
                              ) : (
                                <p className="text-[0.75rem] font-body text-muted-foreground">
                                  O ponto foi marcado num arquivo que não é imagem. O texto está abaixo.
                                </p>
                              )}
                              <ol className="mt-2 space-y-1.5">
                                {itens.map((c, i) => (
                                  <li key={c.id} className="flex items-start gap-2">
                                    <span className={cn("mt-0.5 h-5 w-5 shrink-0 rounded-full grid place-items-center text-[0.6875rem] font-display font-extrabold text-white",
                                      /cliente/.test(c.papel) ? "bg-[#EA4918]" : "bg-[#7C90F0]")}>
                                      {base + i + 1}
                                    </span>
                                    <span className="min-w-0 flex-1 text-[0.8125rem] font-body text-foreground leading-snug">
                                      {c.texto}
                                      {c.ancora_seg != null && (
                                        <span className="ml-1.5 text-[0.75rem] font-body font-bold text-muted-foreground">
                                          no {segundoBonito(c.ancora_seg)}
                                        </span>
                                      )}
                                    </span>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* O QUE JÁ ESTÁ ANEXADO NA PEÇA (Walter, 09/09/2026). No
                    Trello a arte fica no card e vira capa dele. Aqui o arquivo
                    ia pro banco e sumia da vista: o parceiro subia e não tinha
                    como conferir se mandou a versão certa. */}
                {(() => {
                  const midias = (card.midias ?? []).filter((m) => m.url || m.thumb);
                  if (midias.length === 0) return null;
                  return (
                    <div className="mt-4">
                      <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                        <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground">
                          Arquivos desta peça ({midias.length})
                          {(card.revisoes ?? 0) > 0 && (
                            <span className="ml-1.5 normal-case tracking-normal text-[0.6875rem] font-body text-violet-700">
                              versão {(card.revisoes ?? 0) + 1}
                            </span>
                          )}
                        </p>
                        {/* UM BOTÃO, NÃO V1/V2/V3 NA TELA (Walter, 14/09/2026).
                            As versões antigas existem, mas quem está trabalhando
                            precisa olhar pra UMA arte. O histórico fica a um
                            clique, e só aparece quando há o que mostrar. */}
                        <div className="flex items-center gap-3 flex-wrap">
                        {/* BAIXAR TODAS (Gabriela, 16/10/2026): .zip só com a versão
                            atual (no celular abre o "Salvar no celular"). Serve pra
                            social mídia e pra designer (a edge aceita os dois). */}
                        {postId && (
                          <BaixarMidiasDoPost link rotulo="Baixar todas" postId={postId} titulo={card.titulo ?? undefined}
                            midias={midias.map((m, i) => ({
                              /* id REAL da mídia (27/10/2026): o "Salvar no celular" baixa pelo
                                 id na criapost-download-file; o id inventado dava 404 em todas. */
                              id: m.id ?? `${i}-${m.url ?? m.thumb}`, file_name: m.nome ?? `arquivo-${i + 1}`, file_type: m.tipo,
                              provider: "storage", view_url: m.url ?? m.thumb, download_url: m.url ?? m.thumb, thumbnail_url: m.thumb ?? m.url,
                            }))} />
                        )}
                        {(card.versoes_antigas ?? 0) > 0 && (
                          <button type="button" onClick={() => setVendoHistorico(true)}
                            className="inline-flex items-center gap-1 text-[0.75rem] font-body font-bold text-violet-700 hover:underline">
                            <History className="h-3.5 w-3.5" /> Ver versões anteriores ({card.versoes_antigas})
                          </button>
                        )}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                        {midias.map((m, i) => {
                          const src = m.thumb || m.url || "";
                          const ehImagem = /^image\//.test(m.tipo ?? "") || EH_IMAGEM.test(src);
                          /* APAGAR O ANEXO ERRADO (Walter, 30/09/2026): a designer
                             subiu a arte no post errado e não tinha como tirar.
                             O X só aparece no que é dela nesta rodada. */
                          const podeTirar = !agencia && card.producao_status !== "entregue" && !!m.url && removiveis.includes(m.url);
                          return (
                            <div key={`${src}-${i}`} className="relative">
                              {/* Clique abre a galeria aqui mesmo (setas / teclado).
                                  Ctrl/Cmd+clique ou botão do meio ainda abre em aba nova. */}
                              <a href={m.url || src} target="_blank" rel="noopener noreferrer"
                                title={m.nome ?? undefined}
                                onClick={(e) => {
                                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                  e.preventDefault();
                                  setPecaNaGaleria(i);
                                }}
                                className="block aspect-square rounded-lg overflow-hidden border border-border bg-muted hover:border-primary/50 transition-colors">
                                {ehImagem
                                  ? <img src={src} alt={m.nome ?? ""} loading="lazy" className="w-full h-full object-cover" />
                                  : <span className="w-full h-full grid place-items-center px-1 text-[0.6875rem] font-body font-bold text-muted-foreground text-center leading-tight">
                                      {m.nome?.slice(0, 22) || "arquivo"}
                                    </span>}
                              </a>
                              {podeTirar && (
                                <button type="button" aria-label={`Remover ${m.nome ?? "arquivo"}`} title="Remover este arquivo"
                                  disabled={remover.isPending}
                                  onClick={async () => {
                                    // Popup do Cria no lugar do confirm nativo (29/12/2026).
                                    if (await confirmar({ titulo: `Remover "${m.nome ?? "este arquivo"}" da peça?`, descricao: "Some pra social mídia também.", acao: "Remover", destrutivo: true })) remover.mutate(m.url as string);
                                  }}
                                  className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white shadow hover:bg-red-600 transition-colors disabled:opacity-50">
                                  {remover.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3.5 w-3.5" strokeWidth={2.5} />}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* TEXTO PRA LER, NÃO CARTÃO PRA OLHAR (Walter, 09/09/2026:
                    "essa parte do copy e legenda tá meio zoada ainda"). Eram
                    caixas com fio colorido na esquerda, rótulo em caixa alta e
                    texto apertado: enfeite em cima do que a pessoa precisa
                    LER. Agora é painel com cabeçalho próprio, o botão de copiar
                    na mesma linha do título, e o texto solto num corpo maior,
                    com espaço entre parágrafos e o SLIDE 1 destacado. */}
                {/* 26/10/2026 (Walter: "só tá pegando o quadro do gancho"): no
                    carrossel o post guarda a capa no gancho e os slides 2 em
                    diante + o CTA final na coluna cta ("Conteúdo dos slides" no
                    Criando). O card não lia a cta, então o designer via só a capa. */}
                {card.gancho?.trim() && (
                  <PainelTexto titulo={card.formato === "carrossel" ? "Capa (slide 1)" : "Gancho"} texto={card.gancho} aoCopiar={copiar} cor={card.marca.cor} />
                )}
                {card.formato === "carrossel" && card.cta?.trim() && (
                  <PainelTexto titulo="Conteúdo dos slides" texto={card.cta} aoCopiar={copiar} cor={card.marca.cor} />
                )}
                {card.roteiro?.trim() && (
                  <PainelTexto titulo="Copy" texto={card.roteiro} aoCopiar={copiar} cor={card.marca.cor} />
                )}
                {card.formato !== "carrossel" && card.cta?.trim() && (
                  <PainelTexto titulo="CTA" texto={card.cta} aoCopiar={copiar} cor={card.marca.cor} />
                )}

                {/* AS ARTES DO CARROSSEL, uma a uma. Antes o card só dizia
                    "3 artes" e o texto de cada slide ficava do lado da social
                    mídia: o designer montava no escuro ou pedia por WhatsApp. */}
                {(() => {
                  const blocos = (Array.isArray(card.blocos) ? card.blocos : []) as { titulo?: string; texto?: string; conteudo?: string }[];
                  if (blocos.length === 0) return null;
                  return (
                    <div className="mt-4">
                      <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                        As artes, na ordem ({blocos.length})
                      </p>
                      <ol className="space-y-1.5">
                        {blocos.map((b, i) => (
                          <li key={i} className="text-sm font-body bg-muted/50 border border-border rounded-xl px-3 py-2 leading-relaxed">
                            <span className="font-display font-bold text-primary mr-1.5">{i + 1}.</span>
                            {b.titulo?.trim() && <b className="font-display">{b.titulo} </b>}
                            <span className="whitespace-pre-line">{(b.texto ?? b.conteudo ?? "").trim()}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  );
                })()}

                {card.legenda?.trim() && (
                  <PainelTexto titulo="Legenda aprovada" texto={card.legenda} aoCopiar={copiar} cor={card.marca.cor} />
                )}

                {/* ── SUA ENTREGA ──────────────────────────────────────────
                    Walter, 09/09/2026: "coloca a entrega abaixo da legenda, na
                    coluna do meio ficou espremido". Estava certo: upload, campo
                    de link e três botões empilhados em 260px viravam uma torre.
                    Aqui a largura permite duas colunas lado a lado, subir e
                    mandar link, com o botão verde fechando embaixo. */}
                {!agencia && card.producao_status !== "entregue" && (
                  <div id="bloco-sua-entrega" className="mt-5 rounded-2xl border-2 border-green-200 bg-green-50/40 p-4">
                    <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-green-800 flex items-center gap-1.5 mb-0.5">
                      <Check className="h-3.5 w-3.5" /> Sua entrega
                    </p>
                    <p className="text-[0.75rem] font-body text-green-900/70 mb-3 leading-snug">
                      {(card.revisoes ?? 0) > 0
                        ? "Na revisão, suba só o que mudou: arquivo com o mesmo nome substitui o anterior e o resto continua na peça."
                        : "Suba a arte a qualquer momento pra social mídia ver. Marcar como entregue é o passo final."}
                    </p>
                    {/* TRÊS PASSOS GUIADOS (pente fino 24/09/2026). O parceiro novo
                        não sabia se "subir" já entregava. Agora ele vê onde está:
                        1 fazendo, 2 arte subida, 3 entregue. */}
                    {(() => {
                      const fazendo = card.producao_status === "em_producao" || card.producao_status === "ajuste";
                      const subiu = (card.midias ?? []).length > 0;
                      const passos = [
                        { n: 1, t: "Estou fazendo", ok: fazendo || subiu },
                        { n: 2, t: "Subir a arte", ok: subiu },
                        { n: 3, t: "Marcar entregue", ok: false },
                      ];
                      return (
                        <ol className="flex flex-wrap items-center gap-1.5 mb-3" aria-label="Passos da entrega">
                          {passos.map((p, i) => (
                            <li key={p.n} className="flex items-center gap-1.5 min-w-0">
                              <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[0.6875rem] font-body font-bold",
                                p.ok ? "bg-green-600 border-green-600 text-white" : "bg-card border-border text-muted-foreground")}>
                                {p.ok ? <Check className="h-3 w-3" /> : <span className="w-3 text-center">{p.n}</span>}
                                <span className="truncate">{p.t}</span>
                              </span>
                              {i < passos.length - 1 && <span className="h-px w-3 bg-border shrink-0" />}
                            </li>
                          ))}
                        </ol>
                      );
                    })()}
                    <input ref={inputArquivo} type="file" accept="image/*,video/*,.pdf" className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) { anexar.mutate({ arquivo: f, marcarEntregue: entregando }); setEntregando(false); }
                        e.target.value = "";
                      }} />
                    <div className="grid sm:grid-cols-2 gap-3">
                      {/* Subir sem entregar: serve pra mandar prévia e pedir
                          opinião no meio do caminho, que é como o trabalho
                          acontece de verdade. */}
                      <div className="rounded-xl border border-border bg-card p-3">
                        <p className="text-[0.75rem] font-body font-bold text-foreground mb-2">Arquivo até 80 MB</p>
                        <Button variant="outline" className="w-full rounded-xl" disabled={anexar.isPending}
                          onClick={() => { setEntregando(false); inputArquivo.current?.click(); }}>
                          {anexar.isPending
                            ? <><Loader2 className="h-4 w-4 animate-spin mr-1.5" /> Subindo...</>
                            : <><ImagePlus className="h-4 w-4 mr-1.5" /> Subir arte ou vídeo</>}
                        </Button>
                        <p className="text-[0.6875rem] font-body text-muted-foreground mt-2 leading-snug">
                          Imagem, vídeo ou PDF. Fica no card e a social mídia vê na hora.
                          Carrossel: uma arte de cada vez.
                        </p>
                      </div>

                      {/* ARQUIVO GRANDE (Walter, 09/09/2026: "e se for um vídeo
                          acima de 80 MB?"). O limite do upload é real, e o link
                          só existia DENTRO do fluxo de entregar: quem só queria
                          mandar o vídeo pra revisão não tinha caminho. */}
                      <div className="rounded-xl border border-border bg-card p-3">
                        <p className="text-[0.75rem] font-body font-bold text-foreground mb-2">Passou de 80 MB? Mande o link</p>
                        <div className="flex gap-1.5">
                          <input type="url" value={linkPrevia} onChange={(e) => setLinkPrevia(e.target.value)}
                            placeholder="https://drive.google.com/..." inputMode="url"
                            className="flex-1 min-w-0 rounded-xl border border-border bg-background px-2.5 py-2 text-[0.78125rem] font-body" />
                          <Button variant="outline" className="rounded-xl shrink-0"
                            disabled={!linkPrevia.trim() || comentar.isPending}
                            onClick={async () => {
                              await comentar.mutateAsync(`Arquivo pra ver: ${linkPrevia.trim()}`);
                              setLinkPrevia("");
                            }}>
                            {comentar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                          </Button>
                        </div>
                        <p className="text-[0.6875rem] font-body text-muted-foreground mt-2 leading-snug">
                          Drive, Dropbox, WeTransfer. O link entra na conversa. Confira se está liberado pra quem recebe.
                        </p>
                      </div>
                    </div>

                    {!entregando ? (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {/* ENTREGA EM UM CLIQUE (Walter, 30/09/2026). A designer
                            subia tudo, clicava em "Marcar como entregue" e parava:
                            o clique só abria o "Qual é a versão final?" e a peça
                            ficava com ela. Se ela já subiu arquivo nesta rodada,
                            entrega direto. O segundo passo fica só pra quem
                            ainda não anexou nada (sobe ali ou cola o link). */}
                        <Button className="flex-1 min-w-[180px] rounded-xl bg-green-600 hover:bg-green-700" disabled={marcar.isPending}
                          onClick={() => {
                            if (removiveis.length > 0) marcar.mutate({ status: "entregue" });
                            else setEntregando(true);
                          }}>
                          {marcar.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Check className="h-4 w-4 mr-1.5" />}
                          {removiveis.length > 0 ? `Entregar (${removiveis.length} ${removiveis.length === 1 ? "arquivo" : "arquivos"})` : "Marcar como entregue"}
                        </Button>
                        {card.producao_status !== "em_producao" && (
                          <Button variant="outline" className="flex-1 min-w-[140px] rounded-xl bg-card" disabled={marcar.isPending}
                            onClick={() => marcar.mutate({ status: "em_producao" })}>
                            Estou fazendo
                          </Button>
                        )}
                        {card.producao_status === "em_producao" && (
                          <>
                            <Button variant="outline" className="rounded-xl bg-card border-amber-300 text-amber-900 hover:bg-amber-50"
                              disabled={impedimento.isPending}
                              onClick={() => {
                                if (card.impedimento) impedimento.mutate(null);
                                else setPausandoCard((v) => !v);
                              }}>
                              <PauseCircle className="h-4 w-4 mr-1.5" />
                              {card.impedimento ? "Retomar produção" : "Pausar / Esperando"}
                            </Button>
                            <Button variant="outline" className="rounded-xl bg-card text-muted-foreground hover:text-foreground"
                              disabled={marcar.isPending}
                              onClick={() => marcar.mutate({ status: "aguardando" })}>
                              <RotateCcw className="h-4 w-4 mr-1.5" />
                              Voltar para Novo
                            </Button>
                          </>
                        )}
                        {pausandoCard && !card.impedimento && (
                          <div className="w-full rounded-xl border border-amber-300 bg-amber-50/90 p-3 space-y-2 mt-1">
                            <p className="text-[0.6875rem] font-body font-extrabold uppercase tracking-wider text-amber-900">
                              O que está faltando? (avisa a social mídia na hora)
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {["Aguardando fotos da cliente", "Aguardando briefing", "Aguardando aprovação de copy"].map((sug) => (
                                <button key={sug} type="button" disabled={impedimento.isPending}
                                  onClick={() => { impedimento.mutate(sug); setPausandoCard(false); setMotivoPausaCard(""); }}
                                  className="rounded-full border border-amber-300 bg-card px-2.5 py-1 text-[0.6875rem] font-body font-bold text-amber-950 hover:bg-amber-100 transition-colors">
                                  {sug}
                                </button>
                              ))}
                            </div>
                            <div className="flex gap-1.5">
                              <input type="text" value={motivoPausaCard}
                                onChange={(e) => setMotivoPausaCard(e.target.value)}
                                placeholder="Ou digite o motivo..."
                                className="flex-1 min-w-0 rounded-lg border border-amber-300 bg-card px-2.5 py-1.5 text-[0.75rem] font-body" />
                              <Button size="sm" className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white shrink-0"
                                disabled={!motivoPausaCard.trim() || impedimento.isPending}
                                onClick={() => { impedimento.mutate(motivoPausaCard.trim()); setPausandoCard(false); setMotivoPausaCard(""); }}>
                                Avisar
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* ENTREGA COM LINK: o antídoto do "qual arquivo é o
                         final?". O link da versão final entra carimbado na
                         conversa do card. */
                      <div className="mt-3 rounded-xl border border-green-300 bg-card p-3 space-y-2">
                        <p className="text-[0.75rem] font-body font-bold text-green-900">Qual é a versão final?</p>
                        <div className="grid sm:grid-cols-2 gap-2">
                          <Button className="rounded-xl bg-green-600 hover:bg-green-700" disabled={anexar.isPending}
                            onClick={() => inputArquivo.current?.click()}>
                            {anexar.isPending ? <><Loader2 className="h-4 w-4 animate-spin mr-1.5" /> Subindo...</> : <><Check className="h-4 w-4 mr-1.5" /> Subir o arquivo e entregar</>}
                          </Button>
                          <div className="flex gap-1.5">
                            <input type="url" value={linkEntrega} onChange={(e) => setLinkEntrega(e.target.value)}
                              placeholder="ou cole o link final" inputMode="url"
                              className="flex-1 min-w-0 rounded-xl border border-border bg-background px-2.5 py-2 text-[0.78125rem] font-body" />
                            <Button variant="outline" className="rounded-xl border-green-400 text-green-800 hover:bg-green-100 shrink-0"
                              disabled={marcar.isPending || !linkEntrega.trim()}
                              onClick={() => { marcar.mutate({ status: "entregue", link: linkEntrega }); setEntregando(false); setLinkEntrega(""); }}>
                              {marcar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                            </Button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-4 pt-0.5">
                          <button type="button" className="text-[0.75rem] font-body font-bold text-green-800 hover:underline"
                            onClick={() => { marcar.mutate({ status: "entregue" }); setEntregando(false); }}>
                            Já subi o arquivo, pode entregar
                          </button>
                          <button type="button" className="text-[0.75rem] font-body font-semibold text-muted-foreground hover:underline"
                            onClick={() => setEntregando(false)}>
                            cancelar
                          </button>
                        </div>
                      </div>
                    )}
                    <p className="text-[0.6875rem] font-body text-green-900/70 leading-relaxed mt-2.5">
                      Ao marcar entregue, a social mídia revisa e manda pro cliente aprovar. Se voltar,
                      volta com o motivo escrito no card, nunca por áudio perdido.
                    </p>
                  </div>
                )}
                {!agencia && card.producao_status === "entregue" && (
                  <div className="mt-5 rounded-2xl border border-border bg-muted/30 p-3 flex flex-wrap items-center gap-3">
                    <input ref={inputArquivo} type="file" accept="image/*,video/*,.pdf" className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) anexar.mutate({ arquivo: f });
                        e.target.value = "";
                      }} />
                    <p className="text-[0.75rem] font-body text-muted-foreground flex-1 min-w-[200px] leading-snug">
                      Peça entregue. Precisando mexer de novo, suba a nova versão ou reabra o card.
                    </p>
                    <Button variant="outline" size="sm" className="rounded-xl" disabled={anexar.isPending}
                      onClick={() => inputArquivo.current?.click()}>
                      <ImagePlus className="h-4 w-4 mr-1.5" /> Nova versão
                    </Button>
                  </div>
                )}

                {/* DIREÇÃO DE ARTE E NOTAS: o RPC já mandava art e notes, mas a
                    tela jogava fora. Quem mais precisa deles é justamente o
                    designer (auditoria 07/09). */}
                {(() => {
                  const arte = card.arte as { resultado?: { estilo?: { descricao?: string }; paginas?: { n: number; titulo: string; pt: string }[] } } | null;
                  const estilo = arte?.resultado?.estilo?.descricao?.trim();
                  const paginas = arte?.resultado?.paginas ?? [];
                  if (!estilo && paginas.length === 0) return null;
                  return (
                    <div className="mt-4">
                      <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">Direção de arte</p>
                      <div className="text-sm font-body bg-muted/50 border border-border rounded-xl px-3 py-2.5 leading-relaxed space-y-2">
                        {estilo && <p>{estilo}</p>}
                        {paginas.length > 0 && (
                          <details>
                            <summary className="text-[0.75rem] font-bold text-primary cursor-pointer">
                              {paginas.length} {paginas.length === 1 ? "cena descrita" : "cenas descritas"}
                            </summary>
                            <ol className="mt-1.5 space-y-1.5">
                              {paginas.map((pg) => (
                                <li key={pg.n} className="text-[0.78125rem]">
                                  <b>{pg.n}. {pg.titulo}</b>{pg.pt ? <> · {pg.pt}</> : null}
                                </li>
                              ))}
                            </ol>
                          </details>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* MEU CHECKLIST (privado): a paridade com o checklist do
                    Trello, que é o recurso que eles mais usam. Só o parceiro
                    vê; o progresso aparece no cartão do quadro. */}
                {!agencia && <div className="mt-4 rounded-xl border border-dashed border-violet-200 bg-violet-50/40 px-3.5 py-3">
                  <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-violet-700 flex items-center gap-1.5 mb-2">
                    Meu checklist <span className="ml-auto normal-case tracking-normal font-semibold text-violet-500/80">só você vê isto</span>
                  </p>
                  {(minhaMeta?.checklist ?? []).map((item, i) => (
                    <label key={i} className="flex items-center gap-2 py-1 text-[0.8125rem] font-body cursor-pointer group">
                      <input type="checkbox" checked={item.done} className="accent-violet-600 w-4 h-4"
                        onChange={() => {
                          const lista = [...(minhaMeta?.checklist ?? [])];
                          lista[i] = { ...lista[i], done: !lista[i].done };
                          salvarMeta.mutate({ postId: card.id, checklist: lista });
                        }} />
                      <span className={cn(item.done && "line-through text-muted-foreground")}>{item.t}</span>
                      <button type="button" aria-label="Remover item"
                        onClick={(e) => {
                          e.preventDefault();
                          const lista = (minhaMeta?.checklist ?? []).filter((_, j) => j !== i);
                          salvarMeta.mutate({ postId: card.id, checklist: lista });
                        }}
                        className="ml-auto opacity-0 group-hover:opacity-60 hover:opacity-100 text-muted-foreground">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </label>
                  ))}
                  <div className="flex items-center gap-2 mt-1.5">
                    <input value={novoItem} onChange={(e) => setNovoItem(e.target.value)} placeholder="+ item (ex.: cortar takes)"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && novoItem.trim()) {
                          salvarMeta.mutate({ postId: card.id, checklist: [...(minhaMeta?.checklist ?? []), { t: novoItem.trim(), done: false }] });
                          setNovoItem("");
                        }
                      }}
                      className="flex-1 rounded-lg border border-violet-200 bg-card px-2.5 py-1.5 text-[0.78125rem] font-body" />
                  </div>
                </div>}
              </div>

              {/* A COLUNA DO MEIO SAIU (Walter, 28/09/2026: "essa parte centralizada
                  que agora só resta a data poderia ir pro card superior"). Prazo e
                  ações moram na faixa de cima; o corpo fica só conteúdo + conversa. */}
              {/* CONVERSA: coluna da DIREITA e chat de verdade. */}
              <ChatDoCard cor={card.marca.cor || "#4B3FA8"} mensagens={card.comentarios}
                vistoAte={vistoAte}
                aoApagar={(id) => apagarMensagem.mutate(id)}
                texto={texto} setTexto={setTexto} enviar={enviar}
                enviando={agencia ? conversaAgencia.enviar.isPending : comentar.isPending}
                anexando={agencia ? conversaAgencia.mandarImagem.isPending : anexar.isPending}
                aoMandarImagem={agencia
                  ? (arquivo) => conversaAgencia.mandarImagem.mutate({ arquivo, legenda: texto.trim() || undefined }, {
                      onSuccess: () => { setTexto(""); void qc.invalidateQueries({ queryKey: ["parceiro-card", postId] }); },
                    })
                  : (arquivo) => anexar.mutate({ arquivo, naConversa: true, legenda: texto.trim() || undefined })}
                aoLimparTexto={() => setTexto("")}
                rodape={agencia ? "Enter manda. O parceiro recebe o aviso na hora." : undefined}
                colunaUnica
                quem={{
                  meuPapel: agencia ? "social_media" : "parceiro",
                  nomeParceiro: agencia?.nomeDoParceiro ?? null,
                  nomeAgencia: card.agencia,
                  corAgencia: !agencia && card.agencia_id ? (coresAgencias[card.agencia_id] ?? null) : null,
                }} />
            </div>
            {/* A ficha completa abre POR CIMA do card: quem está montando a
                peça não deveria perder o briefing pra consultar a marca. */}
            <FichaDaMarca m={fichaAberta} aoFechar={() => setFichaAberta(null)} />
            <HistoricoDeVersoes aberto={vendoHistorico} aoFechar={() => setVendoHistorico(false)}
              versoes={versoes} carregando={carregandoVersoes} />
            <GaleriaDePecas
              pecas={(card.midias ?? []).filter((m) => m.url || m.thumb)}
              indice={pecaNaGaleria}
              aoMudar={setPecaNaGaleria}
              aoFechar={() => setPecaNaGaleria(null)} />
          </>
        )}
        {/* RODAPÉ FIXO NO CELULAR (pente fino 23/09/2026): "Marcar como entregue"
            ficava no fim de uma rolagem longa. Aqui ele mora perto do polegar e
            leva pro bloco de entrega (que pede o arquivo ou o link). */}
        {card && !agencia && card.producao_status !== "entregue" && !entregando && (
          <div className="sm:hidden shrink-0 px-3 py-2.5 border-t border-border bg-background/95 backdrop-blur"
            style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}>
            <Button className="w-full min-h-[44px] rounded-xl bg-green-600 hover:bg-green-700" disabled={marcar.isPending}
              onClick={() => {
                setEntregando(true);
                window.setTimeout(() => document.getElementById("bloco-sua-entrega")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
              }}>
              <Check className="h-4 w-4 mr-1.5" /> Marcar como entregue
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
