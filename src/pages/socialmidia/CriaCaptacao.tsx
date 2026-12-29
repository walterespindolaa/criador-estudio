import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { flushSync } from "react-dom";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Cell, LabelList } from "recharts";
import {
  Video, ChevronLeft, ChevronRight, Copy, Check, MapPin, Loader2,
  Plus, X, CheckCircle2, Clock, Pencil, CalendarRange, MapPinned, Camera,
  Play, FileText, Download, Repeat, ListChecks, Square, CheckSquare, ChevronDown,
  Sparkles, Route, Send, Settings, Clapperboard,
  ArrowLeft, UserPlus, Trash2, Film, CalendarPlus, GripVertical, Link2, FileDown, CalendarClock, MoreHorizontal, Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  useCaptures, useUpdateCapture, useSetCaptureShotList, useEnsureRecurringCaptures,
  useAddCapture, useCaptureToPost,
  DEFAULT_SHOT_LIST, newShotId, normalizeShotList,
  type Capture, type ShotItem, type NewRecurringRow,
} from "@/hooks/useAgenda";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useCrmClients } from "@/hooks/useCrm";
import { confirmar } from "@/components/shared/Confirm";
import { useExternalClients, useExternalPosts } from "@/hooks/useCriaPost";
import { useCaptureCities, useDefaultShotList } from "@/hooks/useCaptureCities";
import {
  useCaptureScripts, useAddCaptureScript, useUpdateCaptureScript, useDeleteCaptureScript,
  useCaptureExtraClients, useAddCaptureExtraClient, useDeleteCaptureExtraClient,
  useSetClientCaptureShots, useScriptToPost, useReorderCaptureScripts,
  cenasDe, cenasParaTexto, type CaptureScript, type CaptureScene,
} from "@/hooks/useCaptureScripts";
import { RoteiroEditor, type RoteiroFormValor } from "@/components/captacao/RoteiroEditor";
import { DiaDeGravacao } from "@/components/captacao/DiaDeGravacao";
import { useCenasIA } from "@/hooks/useCenasIA";
import { useLinkPreviews } from "@/hooks/useLinkPreviews";
import { parseRefLinks, isRefLink } from "@/lib/refLinks";
import { ROTULO_APROVACAO } from "@/lib/labels";
import { RoteirosDoDia } from "@/components/captacao/RoteirosDoDia";
import { BotaoEnviarAprovacao, BotaoEnviarEscolhendo, PainelAprovacoes } from "@/components/captacao/AprovacaoRoteiros";
import { SeloProntidao, LinhaProntidao } from "@/components/captacao/SeloProntidao";
import { prontidaoDa, estadoDaPasta } from "@/lib/captacao-prontidao";
import { useScriptApprovals, useScriptApprovalsTodos } from "@/hooks/useScriptApprovals";
import { PainelDeVoo } from "@/components/captacao/PainelDeVoo";
import { ResumoCaptacaoCliente } from "@/components/captacao/ResumoCaptacaoCliente";
import { ListaReferencias } from "@/components/captacao/Referencias";
import { DragDropContext as DndRoteiros, Droppable as DropRoteiros, Draggable as DragRoteiro, type DropResult as DropRoteiroResult, type DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { hojeBR, parseDateOnly } from "@/lib/date-br";
import { nomeExibidoCliente } from "@/lib/cliente-nome";
import { clienteInativo } from "@/lib/cliente-status";
import { PrompterPlayer } from "@/components/prompter/PrompterPlayer";
import { usePdfExport } from "@/hooks/usePdfExport";
import { ModuleGate } from "@/components/accounts/ModuleGate";
import { AgendaCaptacao } from "@/components/captacao/AgendaCaptacao";
import { usePedidosCaptacao, copiarLinkDoCliente, linkDoCliente } from "@/hooks/useAgendaCaptacao";
import { PreviaWhatsApp } from "@/components/shared/PreviaWhatsApp";

// Paleta de cores do app pro gráfico por cidade (as mesmas cores dos chips da
// agenda). Cicla quando há mais cidades que cores.
const CITY_COLORS = ["#0061EE", "#01A652", "#EA4918", "#FF77B9", "#4B3FA8", "#F5A623", "#14B8A6", "#BE185D"];
const SEM_CIDADE = "Sem cidade";
const SEM_LOCAL = "Sem local";

// "YYYY-MM" -> Date local do 1º dia (sem toISOString, pra não pular o mês à noite no BR).
function ymToDate(ym: string): Date {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, 1);
}
function monthLabel(ym: string): string {
  const s = ymToDate(ym).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function addMonth(ym: string, delta: number): string {
  const d = ymToDate(ym);
  const n = new Date(d.getFullYear(), d.getMonth() + delta, 1);
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
}
// "YYYY-MM" + dia do mês -> "YYYY-MM-DD", com clamp no último dia do mês (dia 31 em
// fevereiro cai no 28/29). Sem toISOString: a string é montada à mão pra não pular
// o dia à noite no fuso BR.
function occDate(ym: string, day: number): string {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(y, m, 0).getDate(); // m (1..12) como índice 0-based = mês seguinte; dia 0 = último dia do mês m
  const d = Math.min(Math.max(day, 1), last);
  return `${ym}-${String(d).padStart(2, "0")}`;
}

// "27/08" a partir de "YYYY-MM-DD".
function diaMes(iso: string): string {
  const d = parseDateOnly(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}
const WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];


// Um roteiro dentro da folha do dia (cliente + contexto + texto).
type FolhaItem = { nome: string; cidade: string; horario: string; roteiro: string };

/* Os roteiros de um DIA viram um texto só (folha do dia, "virar post",
   teleprompter). Cada um vira um bloco com título; as cenas viram o corpo.
   Existe porque o dia deixou de ter um roteiro e passou a ter vários
   (circuito 7, 15/09/2026). */
function textoDosRoteiros(lista: CaptureScript[]): string {
  return lista
    .map((s) => {
      const corpo = cenasDe(s).length > 0 ? cenasParaTexto(cenasDe(s)) : (s.content ?? "").trim();
      const titulo = (s.title ?? "").trim();
      return titulo ? `${titulo}\n${corpo}` : corpo;
    })
    .filter((t) => t.trim())
    .join("\n\n");
}

// Junta os roteiros de um dia/local num texto único, legível, pra copiar cru.
// Separador em hifens (nunca travessão).
function montarFolhaTexto(diaLabel: string, wd: string, local: string, items: FolhaItem[]): string {
  const header = `FOLHA DO DIA · ${diaLabel} (${wd})${local ? `\nLocal: ${local}` : ""}`;
  const blocos = items.map((it) => {
    const meta = [it.cidade, it.horario].filter(Boolean).join(" · ");
    return `${it.nome.toUpperCase()}${meta ? ` (${meta})` : ""}\n${it.roteiro}`;
  });
  return `${header}\n\n${blocos.join("\n\n-----\n\n")}`;
}

// Chave de cidade pra comparar/agrupar sem esbarrar em maiúscula/acento de digitação.
const cityKey = (s: string) => (s ?? "").trim().toLowerCase();

// Valor mais frequente de um contador (Map<valor, contagem>). Só devolve se o
// campeão apareceu 2+ vezes: com 1 aparição não é padrão, é acaso, e a regra é
// não inventar. Empate: fica o primeiro na ordem de inserção (datas mais antigas
// entram primeiro, então prevalece o hábito mais consolidado).
function modeOf<K>(counts: Map<K, number>): K | null {
  let best: K | null = null;
  let bestN = 0;
  for (const [k, n] of counts) {
    if (n > bestN) { bestN = n; best = k; }
  }
  return bestN >= 2 ? best : null;
}

// "10:00" -> "10h"; "10:30" -> "10:30". Só pra deixar a dica curta.
function horaCurta(t: string): string {
  return t.endsWith(":00") ? `${t.slice(0, 2)}h` : t;
}

// Frase do hábito do cliente ("costuma gravar dia 10 às 10h"), ou null se não há
// padrão suficiente. day/time já vêm filtrados (2+ ocorrências) de clientHabits.
function habitoLabel(day: number | null, time: string | null): string | null {
  const parts: string[] = [];
  if (day) parts.push(`dia ${day}`);
  if (time) parts.push(`às ${horaCurta(time)}`);
  if (parts.length === 0) return null;
  return `costuma gravar ${parts.join(" ")}`;
}

// Padrão de dia/horário de um cliente, derivado do histórico dele. Sem histórico
// suficiente vem null nos campos (não sugere nada).
type ClientHabit = { day: number | null; time: string | null; count: number };

// Uma sugestão "aproveita a viagem": uma cidade que já tem captação no mês e os
// clientes daquela cidade que ainda não foram captados, pra agrupar na mesma ida.
type TripCandidate = {
  id: string;
  nome: string;
  habitDay: number | null;
  habitTime: string | null;
  // Se o cliente já tem captação PENDENTE no mês em OUTRO dia (dica de transparência).
  pendingDate: string | null;
};
type TripSuggestion = {
  city: string;
  targetDate: string;   // dia da ida pra onde a ação rápida cria a captação
  allDates: string[];   // todos os dias do mês com captação nessa cidade
  location: string | null;
  candidates: TripCandidate[];
};

// Uma PASTA de cliente no Cria Captação: cliente do CRM ou avulso (fora da
// carteira). Os contadores são do mês aberto.
type PastaInfo = {
  key: string; nome: string; cidade: string | null; cor: string | null;
  crmId: string | null; extraId: string | null;
  /** Logo do cliente (crm_clients.logo): o card mostra a marca, não só a inicial. */
  logo?: string | null;
  caps: { total: number; done: number; next: string | null };
  rots: { total: number; feitos: number };
};

// Cria Captação é módulo PAGO: a página inteira fica atrás do ModuleGate
// ('cria_captacao'). Dono sem o módulo vê o convite pra ativar; colaborador
// precisa do módulo liberado (teamCode). Acessar /socialmidia/captacao direto
// pela URL cai no mesmo paywall, não numa tela quebrada. Marcar captação na
// Agenda NÃO passa por aqui: aquilo é grátis (gate 'agenda').
/* Prompter que segue a fala (edge prompter-voz). Na captação vale o plano de
   quem está gravando (a social mídia). Falha = null: segue pelo volume. */
async function tokenVozCaptacao(): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke("prompter-voz", { body: {} });
    return !error && data?.token ? String(data.token) : null;
  } catch { return null; }
}

export default function CriaCaptacao() {
  return (
    <ModuleGate code="cria_captacao" teamCode="cria_captacao">
      <CriaCaptacaoInner />
    </ModuleGate>
  );
}

/* A CAPTAÇÃO DENTRO DA FICHA DO CLIENTE (Walter, 19/10/2026: "precisa
   espelhar aqui na tela do cliente a captação dele, pra aparecer essa mesma
   tela"). Não é uma cópia: é a MESMA tela do módulo, presa na pasta deste
   cliente. Mês, roteiros por dia, marcar, guia em PDF, enviar pro cliente,
   tudo igual, e o que muda num lugar muda no outro. */
export function CaptacaoDoCliente({ crmClientId }: { crmClientId: string }) {
  return (
    <ModuleGate code="cria_captacao" teamCode="cria_captacao">
      <CriaCaptacaoInner fixo={crmClientId} />
    </ModuleGate>
  );
}

function CriaCaptacaoInner({ fixo }: { fixo?: string } = {}) {
  const navigate = useNavigate();
  const [month, setMonth] = useState(() => hojeBR().slice(0, 7));
  // Dialog de Configurações da captação (Cidades + Tomadas padrão).
  const [configOpen, setConfigOpen] = useState(false);
  // Teleprompter em tela cheia com o roteiro de uma captação (overlay z-60).
  const [prompter, setPrompter] = useState<{ title: string; text: string } | null>(null);
  // Folha do dia aberta (todos os roteiros daquele dia + local num lugar só).
  const [folha, setFolha] = useState<{ diaLabel: string; wd: string; local: string; items: FolhaItem[] } | null>(null);
  // v2: a tela tem duas visões (pastas por cliente x agenda por dia/local) e uma
  // pasta pode estar aberta (a tela vira o dossiê daquele cliente, mês a mês).
  /* PASTA JÁ ABERTA PELA URL (Gabriela, 23/09/2026). A aba Cria Captação da
     ficha do cliente manda `?cliente=<crmId>`, então quem vem de lá cai direto
     na pasta daquele cliente em vez de ter que procurá-la na grade de novo.
     Só o valor INICIAL: depois disso quem manda é o clique, e trocar de pasta
     não precisa mexer na URL. */
  const [pasta, setPasta] = useState<string | null>(() => {
    if (fixo) return `crm:${fixo}`;
    const crmId = new URLSearchParams(window.location.search).get("cliente");
    return crmId ? `crm:${crmId}` : null;
  });
  /* A AÇÃO QUE VEM DA FICHA (v4, ciclo 4). `?acao=novo-roteiro` abre o editor,
     `?acao=marcar` abre o Marcar captação, já dentro da pasta certa. A ficha
     não duplica o editor: ela manda a pessoa pra cá com a intenção pronta. */
  const [acaoPedida, setAcaoPedida] = useState<"novo-roteiro" | "marcar" | null>(() => {
    if (fixo) return null;
    const a = new URLSearchParams(window.location.search).get("acao");
    return a === "novo-roteiro" || a === "marcar" ? a : null;
  });
  const [novoAvulsoOpen, setNovoAvulsoOpen] = useState(false);
  /* AGENDA DE CAPTAÇÃO (19/10/2026): horários liberados + link de cada
     cliente + pedidos. `?agenda=pedidos` vem da notificação do pedido. */
  const [agenda, setAgenda] = useState<null | "calendario" | "pedidos" | "links">(() => {
    if (fixo) return null;
    const a = new URLSearchParams(window.location.search).get("agenda");
    return a === "pedidos" || a === "links" || a === "calendario" ? a : null;
  });
  const { data: pedidosAgenda = [] } = usePedidosCaptacao();
  const pedidosPendentes = pedidosAgenda.filter((p) => p.status === "pendente").length;

  const { data: captures = [], isLoading } = useCaptures();
  const { data: clients = [] } = useCrmClients();
  // Marca da AGÊNCIA pro guia em PDF (mesma fonte do relatório do cliente:
  // profiles.brand_logo_url do dono do tenant). Leitura defensiva: sem logo, o
  // guia só assina com o nome.
  const { agencyOwnerId } = useActiveAccount();
  const { data: marcaAgencia } = useQuery<{ brand_logo_url: string | null; name: string | null } | null>({
    queryKey: ["captacao-marca-agencia", agencyOwnerId],
    enabled: !!agencyOwnerId,
    staleTime: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles")
        .select("brand_logo_url, name").eq("id", agencyOwnerId!).maybeSingle();
      if (error) return null;
      return (data as { brand_logo_url: string | null; name: string | null } | null) ?? null;
    },
  });
  const { clients: extClients } = useExternalClients();
  const captureToPost = useCaptureToPost();
  const updCapture = useUpdateCapture();
  const setShots = useSetCaptureShotList();
  const ensureRecurring = useEnsureRecurringCaptures();
  const addCapture = useAddCapture();
  const { cities, save: saveCities } = useCaptureCities();
  // Tomadas padrão configuráveis pela social mídia (fallback = DEFAULT_SHOT_LIST).
  const { shots: defaultShots, save: saveDefaultShots } = useDefaultShotList();
  // v2: biblioteca de roteiros + clientes avulsos + tomadas por cliente.
  const { data: scripts = [] } = useCaptureScripts();
  /* EDITOR DE ROTEIROS NA AGENDA (circuito 7, 15/09/2026).
     Até aqui só a pasta do cliente sabia criar/editar roteiro; a Agenda do mês
     caía no campo de texto do modelo velho. Por isso a mesma pessoa via duas
     telas diferentes pro mesmo trabalho, dependendo de onde clicou. Agora as
     duas usam o MESMO editor. */
  const addScriptPg = useAddCaptureScript();
  const updScriptPg = useUpdateCaptureScript();
  const delScriptPg = useDeleteCaptureScript();
  const reorderScriptsPg = useReorderCaptureScripts();
  const [editorAgenda, setEditorAgenda] = useState<{ cap: Capture; script: CaptureScript | null } | null>(null);
  /* O DIA DE GRAVAÇÃO (circuito 8, 15/09/2026): a data aberta na tela do dia.
     O módulo era organizado por cliente, mas ninguém grava por cliente: grava
     por dia, passando em três clientes com a mesma câmera. */
  const [diaAberto, setDiaAberto] = useState<string | null>(null);
  const { data: extraClients = [] } = useCaptureExtraClients();
  const addExtra = useAddCaptureExtraClient();
  const delExtra = useDeleteCaptureExtraClient();
  const setClientShots = useSetClientCaptureShots();

  const currentMonth = hojeBR().slice(0, 7);
  // Mês em que a social mídia dispensou o bloco de sugestões (dispensa por mês:
  // some no mês atual, volta a aparecer ao trocar de mês). Bloco discreto e opcional.
  const [sugDismissed, setSugDismissed] = useState<string | null>(null);

  // Captação por id (pra resolver a RAIZ de uma recorrência a partir de uma filha).
  const capturesById = useMemo(() => new Map(captures.map((c) => [c.id, c])), [captures]);

  // ── MATERIALIZA AS CAPTAÇÕES RECORRENTES (mês vigente + próximo) ──────────────
  // Ao abrir o Cria Captação, cada captação recorrente (raiz recurring=true, com dia
  // do mês válido) ganha ocorrência no mês vigente e no próximo, se ainda não tiver.
  // Anti-duplicata: o GRUPO é a raiz + as filhas (recurrence_source_id = id da raiz);
  // olhamos os meses que o grupo já cobre nas captações carregadas e uma trava de
  // sessão (materializedRef) impede recriar o mesmo (grupo, mês) na janela até o
  // refetch chegar. Nunca cria mês anterior à própria raiz nem mês passado.
  const materializedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (isLoading) return;
    const sources = captures.filter(
      (c) => c.recurring === true && Number(c.recurrence_day) >= 1 && Number(c.recurrence_day) <= 31,
    );
    if (sources.length === 0) return;

    const curYm = hojeBR().slice(0, 7);
    const nextYm = addMonth(curYm, 1);

    // Meses já cobertos por grupo (id da raiz -> Set de "YYYY-MM").
    const monthsByGroup = new Map<string, Set<string>>();
    const addMonthToGroup = (root: string, ym: string) => {
      const set = monthsByGroup.get(root) ?? monthsByGroup.set(root, new Set()).get(root)!;
      set.add(ym);
    };
    for (const c of captures) {
      if (c.recurrence_source_id) addMonthToGroup(c.recurrence_source_id, c.capture_date.slice(0, 7));
      else if (c.recurring) addMonthToGroup(c.id, c.capture_date.slice(0, 7));
    }

    const rows: NewRecurringRow[] = [];
    for (const s of sources) {
      const day = Number(s.recurrence_day);
      const srcYm = s.capture_date.slice(0, 7);
      const have = monthsByGroup.get(s.id) ?? new Set<string>();
      for (const ym of [curYm, nextYm]) {
        if (ym < srcYm) continue;               // não cria antes de a raiz existir
        if (have.has(ym)) continue;             // grupo já cobre esse mês
        const guardKey = `${s.id}|${ym}`;
        if (materializedRef.current.has(guardKey)) continue; // trava de sessão
        materializedRef.current.add(guardKey);
        rows.push({
          manager_id: s.manager_id,
          status: "agendada",
          capture_date: occDate(ym, day),
          capture_time: s.capture_time ?? null,
          location: s.location ?? null,
          crm_client_id: s.crm_client_id ?? null,
          client_name: s.client_name ?? null,
          team: s.team ?? null,
          note: s.note ?? null,
          // A lista de tomadas da raiz vira MODELO da ocorrência (itens novos, nada feito).
          shot_list: normalizeShotList(s.shot_list).map((it) => ({ ...it, id: newShotId(), feito: false })),
          recurrence_source_id: s.id,
          recurrence_day: day,
        });
      }
    }
    if (rows.length > 0) ensureRecurring.mutate(rows);
    // ensureRecurring é estável (useMutation); depender só de captures/isLoading evita loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captures, isLoading]);

  // Cliente do CRM por id: nome exibido (apelido do gestor > name) e cidade.
  const clientById = useMemo(() => {
    const m = new Map<string, { nome: string; city: string | null; color: string | null; logo: string | null; whatsapp: string | null }>();
    for (const c of clients) {
      m.set(c.id, {
        nome: nomeExibidoCliente(c),
        city: ((c as { city?: string | null }).city ?? null),
        color: c.color,
        logo: ((c as { logo?: string | null }).logo ?? null),
        whatsapp: ((c as { whatsapp?: string | null }).whatsapp ?? null),
      });
    }
    return m;
  }, [clients]);

  // Cliente do Cria Post (external_client ATIVO) por crm_client_id. É o que permite
  // "Virar post": só quem tem Cria Post ativo tem uma área de posts pra receber.
  const extByCrmId = useMemo(() => {
    const m = new Map<string, { id: string; name: string }>();
    for (const e of extClients) {
      if (e.crm_client_id && e.active) m.set(e.crm_client_id, { id: e.id, name: e.name });
    }
    return m;
  }, [extClients]);

  // Nome e cidade de uma captação (via crm_client_id; senão o client_name livre).
  const capName = (c: Capture) =>
    (c.crm_client_id ? clientById.get(c.crm_client_id)?.nome : null) || c.client_name || "Cliente";
  const capCity = (c: Capture): string =>
    (c.crm_client_id ? clientById.get(c.crm_client_id)?.city : null)?.trim() || SEM_CIDADE;

  /* A IA de cena escreve na voz do CLIENTE, então precisa saber de QUAL cliente
     é o roteiro. Na agenda isso vem do dia aberto no editor. Fica aqui embaixo
     porque depende de `capName`, declarado logo acima. */
  const cenasIA = useCenasIA(editorAgenda?.cap.crm_client_id ?? null,
    editorAgenda ? capName(editorAgenda.cap) : null);

  // Captações do mês (exclui canceladas, que não entram no painel de gerência).
  const doMes = useMemo(() => {
    return captures
      .filter((c) => c.status !== "cancelada" && c.capture_date.slice(0, 7) === month)
      .sort((a, b) =>
        a.capture_date.localeCompare(b.capture_date)
        || (a.capture_time ?? "99:99").localeCompare(b.capture_time ?? "99:99"));
  }, [captures, month]);

  // ── Direcionamento (dashboard): o que fazer agora ──────────────────────────
  const hojeStr = hojeBR();
  /* PAINEL DE VOO (v4, ciclo 2). Os envios do mês entram no cálculo da
     prontidão de cada gravação; o pedido de marcar vem da lista "falta pra
     ficar pronto" e abre a pasta do cliente já com o dia sugerido. */
  const { data: enviosDoMes = [] } = useScriptApprovalsTodos({ month });
  const [marcarPedido, setMarcarPedido] = useState<{ crmId: string; date: string } | null>(null);
  const capColor = (c: Capture) => (c.crm_client_id ? clientById.get(c.crm_client_id)?.color ?? null : null);
  const roteirosDoMes = useMemo(() => scripts.filter((s) => s.month === month), [scripts, month]);

  // ── Pastas por cliente: carteira ativa do CRM + avulsos, com contadores do mês.
  const pastas = useMemo<PastaInfo[]>(() => {
    const nomeKey = (s: string | null | undefined) => `nome:${(s ?? "").trim().toLowerCase()}`;
    const rotCount = new Map<string, { total: number; feitos: number }>();
    for (const s of roteirosDoMes) {
      const key = s.crm_client_id ? `crm:${s.crm_client_id}` : nomeKey(s.client_name);
      const e = rotCount.get(key) ?? { total: 0, feitos: 0 };
      e.total += 1; if (s.done) e.feitos += 1;
      rotCount.set(key, e);
    }
    const capCount = new Map<string, { total: number; done: number; next: string | null }>();
    for (const c of doMes) {
      const key = c.crm_client_id ? `crm:${c.crm_client_id}` : nomeKey(c.client_name);
      const e = capCount.get(key) ?? { total: 0, done: 0, next: null };
      e.total += 1; if (c.status === "concluida") e.done += 1;
      if (c.status === "agendada" && (!e.next || c.capture_date < e.next)) e.next = c.capture_date;
      capCount.set(key, e);
    }
    const out: PastaInfo[] = [];
    for (const cl of clients) {
      const key = `crm:${cl.id}`;
      /* QUEM SOME DA LISTA (Gabriela, 21/09/2026: "aparecendo usuários inativos").
         O filtro antigo só olhava `status === "inativo"`, então contrato
         encerrado (que vira inativo pela DATA) e cliente pausado continuavam
         pedindo gravação. Agora vale o `clienteInativo` do app inteiro, mais o
         pausado. A exceção existe pra não esconder trabalho: se ele TEM
         captação ou roteiro neste mês, a pasta fica, senão o dado somia da
         tela sem ter pra onde ir. */
      const temMovimento = (capCount.get(key)?.total ?? 0) > 0 || (rotCount.get(key)?.total ?? 0) > 0;
      const foraDaCarteira = clienteInativo(cl) || (cl.status ?? "ativo") === "pausado";
      if (foraDaCarteira && !temMovimento) continue;
      out.push({
        key, nome: nomeExibidoCliente(cl), cidade: ((cl as { city?: string | null }).city ?? null),
        cor: cl.color, crmId: cl.id, extraId: null, logo: (cl as { logo?: string | null }).logo ?? null,
        caps: capCount.get(key) ?? { total: 0, done: 0, next: null },
        rots: rotCount.get(key) ?? { total: 0, feitos: 0 },
      });
    }
    for (const ex of extraClients) {
      const nk = nomeKey(ex.name);
      out.push({
        key: `extra:${ex.id}`, nome: ex.name, cidade: ex.city, cor: null, crmId: null, extraId: ex.id,
        caps: capCount.get(nk) ?? { total: 0, done: 0, next: null },
        rots: rotCount.get(nk) ?? { total: 0, feitos: 0 },
      });
    }
    /* CAPTAÇÃO SEM PASTA (24/09/2026): gravação marcada na Agenda com nome
       digitado à mão, que não bate com cliente da carteira nem com avulso.
       Antes a lista "Falta pra ficar pronto" mostrava; com a grade virando o
       único lugar, ela sumiria. Vira uma pasta pelo nome (a PastaCliente já
       sabe abrir pasta sem crmId, casando pelo nome). */
    const nomesCobertos = new Set(extraClients.map((ex) => nomeKey(ex.name)));
    const nomeOriginal = new Map<string, string>();
    for (const c of doMes) if (!c.crm_client_id && c.client_name?.trim()) nomeOriginal.set(nomeKey(c.client_name), c.client_name.trim());
    for (const s of roteirosDoMes) if (!s.crm_client_id && s.client_name?.trim() && !nomeOriginal.has(nomeKey(s.client_name))) nomeOriginal.set(nomeKey(s.client_name), s.client_name.trim());
    for (const [nk, nome] of nomeOriginal) {
      if (nomesCobertos.has(nk)) continue;
      out.push({
        key: nk, nome, cidade: null, cor: null, crmId: null, extraId: null,
        caps: capCount.get(nk) ?? { total: 0, done: 0, next: null },
        rots: rotCount.get(nk) ?? { total: 0, feitos: 0 },
      });
    }
    // Quem tem movimento no mês vem primeiro; o resto por nome.
    return out.sort((a, b) =>
      (b.caps.total + b.rots.total) - (a.caps.total + a.rots.total)
      || a.nome.localeCompare(b.nome, "pt-BR"));
  }, [clients, extraClients, doMes, roteirosDoMes]);

  const pastaAberta = useMemo(() => pastas.find((p) => p.key === pasta) ?? null, [pastas, pasta]);
  const nomeKeyAberta = pastaAberta && !pastaAberta.crmId ? pastaAberta.nome.trim().toLowerCase() : null;
  const scriptsDaPasta = useMemo(() => {
    if (!pastaAberta) return [] as CaptureScript[];
    return roteirosDoMes.filter((s) => pastaAberta.crmId
      ? s.crm_client_id === pastaAberta.crmId
      : !s.crm_client_id && (s.client_name ?? "").trim().toLowerCase() === nomeKeyAberta);
  }, [roteirosDoMes, pastaAberta, nomeKeyAberta]);
  const capsDaPasta = useMemo(() => {
    if (!pastaAberta) return [] as Capture[];
    return doMes.filter((c) => pastaAberta.crmId
      ? c.crm_client_id === pastaAberta.crmId
      : !c.crm_client_id && (c.client_name ?? "").trim().toLowerCase() === nomeKeyAberta);
  }, [doMes, pastaAberta, nomeKeyAberta]);

  // Tomadas padrão DO CLIENTE (crm_clients.capture_shots): vence a lista geral.
  const clientShotsOf = (crmId: string | null): string[] => {
    if (!crmId) return [];
    const cl = clients.find((x) => x.id === crmId) as { capture_shots?: string[] | null } | undefined;
    return cl?.capture_shots ?? [];
  };

  // Gráfico por cidade: conta as captações do mês por cidade (só cidades COM
  // captação aparecem; cliente sem cidade cai em "Sem cidade").
  const porCidade = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of doMes) {
      const city = capCity(c);
      m.set(city, (m.get(city) ?? 0) + 1);
    }
    return Array.from(m.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doMes, clientById]);

  // ── SUGESTÃO 2 (base): padrão de dia/horário por cliente ─────────────────────
  // A partir do HISTÓRICO de cada cliente (captações já concluídas ou já passadas,
  // nunca canceladas), guarda o dia do mês e o horário MAIS COMUM. "Dados
  // suficientes" = 2+ captações no histórico do cliente; e um campo (dia ou hora)
  // só vira "padrão" se o valor campeão apareceu 2+ vezes (modeOf). Sem isso, fica
  // null e não sugere nada. Memoizado nas captações: não recalcula a cada render.
  const clientHabits = useMemo(() => {
    const hoje = hojeBR();
    const acc = new Map<string, { days: Map<number, number>; times: Map<string, number>; count: number }>();
    for (const c of captures) {
      if (!c.crm_client_id || c.status === "cancelada") continue;
      // Histórico = já aconteceu (concluída) ou a data já passou. Futuro não conta.
      const passou = c.status === "concluida" || c.capture_date < hoje;
      if (!passou) continue;
      const e = acc.get(c.crm_client_id) ?? { days: new Map(), times: new Map(), count: 0 };
      e.count += 1;
      const dia = parseDateOnly(c.capture_date).getDate();
      e.days.set(dia, (e.days.get(dia) ?? 0) + 1);
      if (c.capture_time) {
        const t = c.capture_time.slice(0, 5);
        e.times.set(t, (e.times.get(t) ?? 0) + 1);
      }
      acc.set(c.crm_client_id, e);
    }
    const out = new Map<string, ClientHabit>();
    for (const [id, e] of acc) {
      if (e.count < 2) continue; // dados suficientes: 2+ captações no histórico
      out.set(id, { day: modeOf(e.days), time: modeOf(e.times), count: e.count });
    }
    return out;
  }, [captures]);

  // ── SUGESTÃO 1: "aproveita a viagem" (agrupar por cidade) ────────────────────
  // Pra cada cidade que já tem captação no mês, lista os clientes DAQUELA cidade
  // que ainda não foram captados no mês, pra agrupar tudo numa ida só. Só mês
  // vigente ou futuro (viagem passada não interessa). Tudo derivado do que já
  // existe (captações do mês + cidade do cliente no CRM), memoizado.
  const tripSuggestions = useMemo<TripSuggestion[]>(() => {
    if (month < currentMonth) return [];
    const hoje = hojeBR();

    const cityDates = new Map<string, Set<string>>();     // cidade -> dias do mês com captação
    const dayClient = new Set<string>();                  // "data|clientId" (anti-duplicata do dia)
    const concluidoMes = new Set<string>();               // clientId já captado (concluída) no mês
    const pendenteData = new Map<string, string>();       // clientId -> 1ª data pendente no mês (dica)
    const locByCityDate = new Map<string, Map<string, number>>(); // "cidade|data" -> contagem de location

    for (const c of doMes) {
      const city = capCity(c);
      if (c.crm_client_id) {
        dayClient.add(`${c.capture_date}|${c.crm_client_id}`);
        if (c.status === "concluida") concluidoMes.add(c.crm_client_id);
        else {
          const cur = pendenteData.get(c.crm_client_id);
          if (!cur || c.capture_date < cur) pendenteData.set(c.crm_client_id, c.capture_date);
        }
      }
      if (city === SEM_CIDADE) continue;
      (cityDates.get(city) ?? cityDates.set(city, new Set()).get(city)!).add(c.capture_date);
      const loc = (c.location ?? "").trim();
      if (loc) {
        const ck = `${city}|${c.capture_date}`;
        const lm = locByCityDate.get(ck) ?? locByCityDate.set(ck, new Map()).get(ck)!;
        lm.set(loc, (lm.get(loc) ?? 0) + 1);
      }
    }

    const out: TripSuggestion[] = [];
    for (const [city, dset] of cityDates) {
      const dates = Array.from(dset).sort();
      // Dia da ida: o próximo (>= hoje); se todos já passaram no mês, o último.
      const futuras = dates.filter((d) => d >= hoje);
      const targetDate = futuras.length ? futuras[0] : dates[dates.length - 1];

      // Local mais comum nesse dia/cidade (vira default da captação criada).
      let location: string | null = null;
      const lm = locByCityDate.get(`${city}|${targetDate}`);
      if (lm) {
        let bestN = 0;
        for (const [l, n] of lm) if (n > bestN) { bestN = n; location = l; }
      }

      const ck = cityKey(city);
      const candidates: TripCandidate[] = clients
        .filter((cl) => {
          // Walter, 29/12/2026: mesma regra das pastas. Antes só olhava o status
          // "inativo" e sugeria viagem pra cliente pausado ou com contrato encerrado.
          if (cl.active === false || clienteInativo(cl) || (cl.status ?? "ativo") === "pausado") return false; // só carteira ativa
          if (cityKey(cl.city ?? "") !== ck) return false;                  // mesma cidade
          if (concluidoMes.has(cl.id)) return false;                        // já captado no mês
          if (dayClient.has(`${targetDate}|${cl.id}`)) return false;        // anti-dup: já tem captação nesse dia
          return true;
        })
        .map((cl) => {
          const h = clientHabits.get(cl.id);
          return {
            id: cl.id,
            nome: nomeExibidoCliente(cl),
            habitDay: h?.day ?? null,
            habitTime: h?.time ?? null,
            pendingDate: pendenteData.get(cl.id) ?? null,
          };
        })
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      if (candidates.length === 0) continue;
      out.push({ city, targetDate, allDates: dates, location, candidates });
    }
    // Cidades com mais oportunidades primeiro.
    out.sort((a, b) => b.candidates.length - a.candidates.length || a.city.localeCompare(b.city, "pt-BR"));
    return out;
    // capCity/capName dependem de clientById; incluir clientById nos deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doMes, clients, clientById, clientHabits, month, currentMonth]);

  const goHoje = () => setMonth(currentMonth);
  // Walter, 29/12/2026: marcar concluída falhava calado (o hook não avisa).
  const avisoFalhaStatus = () => toast.error("Não consegui mudar o status da gravação. Confere a internet ou a sua permissão na conta.");

  // Ação rápida da Sugestão 1: cria uma captação (status agendada) pro cliente no
  // dia da ida, já com o horário habitual dele como default (Sugestão 2) e o local
  // daquele dia. O refetch tira o cliente da lista (passa a ter captação nesse dia).
  const marcarNoDia = (input: { clientId: string; date: string; time: string | null; location: string | null }) =>
    addCapture.mutateAsync({
      capture_date: input.date,
      capture_time: input.time,
      location: input.location,
      crm_client_id: input.clientId,
      client_name: null,
    });

  const showSugestoes = month >= currentMonth && sugDismissed !== month && tripSuggestions.length > 0;

  // "Virar post": manda o roteiro/nota da captação pro Cria Post do cliente como
  // rascunho, pelo MESMO caminho do "Novo post" da Produção (useCaptureToPost). Se o
  // cliente não tem Cria Post ativo, explica em vez de quebrar (igual "Virar post" das
  // ideias). Depois de criar, leva pro kanban de posts do cliente.
  const virarPost = async (cap: Capture) => {
    if (!cap.crm_client_id) {
      toast.error("Vincule esta captação a um cliente do cadastro pra poder mandar pro Cria Post.");
      return;
    }
    const ext = extByCrmId.get(cap.crm_client_id);
    if (!ext) {
      toast.error("O Cria Post não está ativo pra este cliente. Ative na ficha dele (aba Cria Post) e volte aqui pra mandar a captação pro post.");
      return;
    }
    if (captureToPost.isPending || virandoLote) return;
    /* UM CARD POR ROTEIRO (Walter, 28/09/2026). Antes o post nascia com todos
       os roteiros do dia empilhados no campo de roteiro, num card só. Cada
       roteiro é um vídeo e precisa andar sozinho no kanban, então quando a
       captação tem roteiros ela usa o mesmo caminho do lote do Dia de Gravação
       (um post por roteiro, roteiro carimbado pra não duplicar). O post único
       abaixo fica só pra captação sem roteiro (só com a nota). */
    const roteirosDaCap = scripts.filter((s) => s.capture_id === cap.id);
    if (roteirosDaCap.length > 0) {
      // Só o que tem check de gravado vira post (Gabriela, 28/09/2026):
      // roteiro não gravado não tem vídeo pra virar post.
      const pendentes = roteirosDaCap.filter((s) => s.done && !s.source_post_id);
      if (pendentes.length === 0) {
        const semCheck = roteirosDaCap.some((s) => !s.done && !s.source_post_id);
        if (semCheck) {
          toast.info("Marque com ✅ os roteiros que foram gravados. Só eles viram post.");
          return;
        }
        toast.info("Todos os roteiros gravados desta captação já viraram post.");
        navigate(`/socialmidia/clientes/${cap.crm_client_id}/posts`);
        return;
      }
      await virarPostsEmLote(pendentes);
      return;
    }
    const nome = capName(cap);
    const dm = diaMes(cap.capture_date);
    /* O post nasce com TODOS os roteiros do dia, um embaixo do outro. Um dia
       rende vários vídeos; antes ia só o texto único do campo antigo, e o que
       estava na lista nova ficava pra trás. */
    const roteiro = textoDosRoteiros(scripts.filter((s) => s.capture_id === cap.id));
    const nota = (cap.note ?? "").trim();
    // Legenda: deixa claro que é um rascunho da captação, pra ela montar com o material
    // gravado; junta a nota livre se houver. O roteiro vai pro campo de roteiro do post.
    const caption = [`Rascunho gerado da captação de ${dm}. Monte o post com o material gravado.`, nota]
      .filter(Boolean).join("\n\n");
    try {
      await captureToPost.mutateAsync({
        captureId: cap.id,
        externalClientId: ext.id,
        title: `${nome} · captação ${dm}`,
        caption,
        script: roteiro || null,
      });
      navigate(`/socialmidia/clientes/${cap.crm_client_id}/posts`);
    } catch { /* o hook já avisa */ }
  };

  /* O TÍTULO DO CARD É O DO ROTEIRO, SÓ ELE (Gabriela, 21/09/2026: "coloquei
     pra virar post mas não caiu no Cria Post do cliente").

     Caiu sim. O que aconteceu é que o card nascia chamado
     "<nome do cliente> · <título do roteiro>", e o card do kanban corta o
     título numa linha: em "Organnah Produtos Naturais · Ativos coreanos...",
     o que sobrava na tela era "Organnah Produtos Naturais ...". Ela procurou o
     roteiro dela, viu o nome do próprio cliente repetido e concluiu que era
     outra coisa. O prefixo nunca teve utilidade: o card já está DENTRO do
     quadro daquele cliente, dizer de quem é ali é gastar a única linha visível
     com a informação que ela menos precisa. */
  const tituloDoPost = (r: CaptureScript) =>
    (r.title ?? "").trim() || "Roteiro de gravação";

  /* VIRAR POST EM LOTE, do Dia de Gravação (Walter, 21/09/2026). Um post POR
     ROTEIRO (não um por dia): cada roteiro é um vídeo, e no kanban do cliente
     cada vídeo tem que ter o próprio card pra andar sozinho. Reusa o mesmo
     caminho do botão que já existia dentro da pasta (useScriptToPost), então o
     post nasce como reels em Produção com o roteiro no campo certo, e o
     roteiro fica carimbado pra não duplicar. */
  const scriptToPost = useScriptToPost();
  const [virandoLote, setVirandoLote] = useState(false);
  const virarPostsEmLote = async (roteiros: CaptureScript[]) => {
    if (virandoLote) return;
    setVirandoLote(true);
    let feitos = 0;
    const semCriaPost = new Set<string>();
    let ultimoCrm: string | null = null;
    try {
      for (const r of roteiros) {
        const cap = r.capture_id ? capturesById.get(r.capture_id) : null;
        const crmId = cap?.crm_client_id ?? r.crm_client_id ?? null;
        const ext = crmId ? extByCrmId.get(crmId) : null;
        if (!crmId || !ext) { semCriaPost.add(cap ? capName(cap) : (r.client_name ?? "Cliente")); continue; }
        const texto = cenasDe(r).length > 0 ? cenasParaTexto(cenasDe(r)) : (r.content ?? "");
        await scriptToPost.mutateAsync({
          scriptId: r.id,
          externalClientId: ext.id,
          // Sem o nome do cliente na frente: ver o comentário em tituloDoPost.
          title: tituloDoPost(r),
          script: texto,
          referenceUrl: r.reference_url ?? null,
        });
        feitos++; ultimoCrm = crmId;
      }
    } finally { setVirandoLote(false); }
    if (feitos > 0) {
      toast.success(feitos === 1 ? "1 post criado em Produção." : `${feitos} posts criados em Produção.`);
      if (semCriaPost.size === 0 && ultimoCrm) navigate(`/socialmidia/clientes/${ultimoCrm}/posts`);
    }
    if (semCriaPost.size > 0) {
      toast.error(`Sem Cria Post ativo: ${[...semCriaPost].join(", ")}. Ative na ficha do cliente e tente de novo.`);
    }
  };

  /* MOVER ROTEIRO PRA OUTRA GRAVAÇÃO (22/10/2026). O dia não rendeu tudo e o
     roteiro precisa ir pro próximo dia do MESMO cliente. Destinos: gravações
     agendadas de hoje em diante, menos a própria. Mover troca o dia do roteiro
     (capture_id, data e mês) e põe no fim da lista de lá; cenas, referência e
     aprovação vão junto, porque é o mesmo roteiro. */
  const destinosDe = (c: Capture) => {
    const hoje = hojeBR();
    const mesmoCliente = (o: Capture) => c.crm_client_id
      ? o.crm_client_id === c.crm_client_id
      : !o.crm_client_id && (o.client_name ?? "").trim().toLowerCase() === (c.client_name ?? "").trim().toLowerCase();
    return captures
      .filter((o) => o.id !== c.id && o.status === "agendada" && o.capture_date >= hoje && mesmoCliente(o))
      .sort((a, b) => `${a.capture_date} ${a.capture_time ?? ""}`.localeCompare(`${b.capture_date} ${b.capture_time ?? ""}`))
      .slice(0, 6)
      .map((o) => ({ id: o.id, rotulo: `${diaMes(o.capture_date)}${o.capture_time ? ` às ${o.capture_time.slice(0, 5)}` : ""}` }));
  };
  const moverRoteiros = async (ids: string[], destinoId: string) => {
    const destino = capturesById.get(destinoId);
    if (!destino || ids.length === 0) return;
    const jaLa = scripts.filter((x) => x.capture_id === destinoId).length;
    try {
      for (const [i, id] of ids.entries()) {
        await updScriptPg.mutateAsync({ id, patch: {
          capture_id: destinoId, record_date: destino.capture_date, month: destino.capture_date.slice(0, 7), position: jaLa + i,
        } });
      }
      toast.success(`${ids.length === 1 ? "Roteiro levado" : `${ids.length} roteiros levados`} pra gravação de ${diaMes(destino.capture_date)}.`);
    } catch { /* o hook já avisa */ }
  };

  /* Outra data sem gravação marcada (28/10/2026): nasce uma gravação do mesmo
     cliente nesse dia (mesmo local) e os roteiros vão pra ela. */
  const moverParaNovaData = async (c: Capture, ids: string[], data: string, hora: string | null) => {
    if (ids.length === 0) return;
    const scriptsMovidos = ids.length;
    let novoId: string | null = null;
    try {
      novoId = await addCapture.mutateAsync({
        capture_date: data, capture_time: hora, location: c.location,
        crm_client_id: c.crm_client_id, client_name: c.crm_client_id ? null : c.client_name,
      });
    } catch { return; }
    if (!novoId) { toast.error("A gravação nova não voltou. Recarregue e mova de novo."); return; }
    try {
      for (const [i, id] of ids.entries()) {
        await updScriptPg.mutateAsync({ id, patch: { capture_id: novoId, record_date: data, month: data.slice(0, 7), position: i } });
      }
      toast.success(`${scriptsMovidos === 1 ? "Roteiro levado" : `${scriptsMovidos} roteiros levados`} pra nova gravação de ${diaMes(data)}.`);
    } catch { /* o hook já avisa */ }
  };

  // Uma linha de captação, usada na Agenda do mês E dentro da pasta do cliente.
  const renderCaptureRow = (c: Capture, doDia?: {
    roteiros: CaptureScript[];
    acoes: {
      adicionar: () => void; editar: (s: CaptureScript) => void; excluir: (s: CaptureScript) => void;
      toggleGravado: (s: CaptureScript) => void; reordenar: (ids: string[]) => void;
      teleprompter: (s: CaptureScript) => void; salvando?: boolean;
    };
  }): ReactNode => {
    // Estado de recorrência do GRUPO: a raiz (a própria captação, ou a origem
    // apontada por recurrence_source_id) manda no recurring/dia.
    const rootId = c.recurrence_source_id ?? c.id;
    const root = capturesById.get(rootId) ?? c;
    /* Sem `doDia` (é o caso da Agenda do mês), a linha usa as ações da própria
       página. Antes ela caía no editor do modelo antigo. */
    const roteirosDaLinha = doDia?.roteiros ?? scripts.filter((s) => s.capture_id === c.id);
    const acoesDaLinha = doDia?.acoes ?? {
      adicionar: () => setEditorAgenda({ cap: c, script: null }),
      editar: (s: CaptureScript) => setEditorAgenda({ cap: c, script: s }),
      excluir: (s: CaptureScript) => delScriptPg.mutate(s.id, { onSuccess: () => toast.success("Roteiro excluído.") }),
      toggleGravado: (s: CaptureScript) => updScriptPg.mutate({ id: s.id, patch: { done: !s.done } }),
      reordenar: (ids: string[]) => reorderScriptsPg.mutate(ids),
      teleprompter: (s: CaptureScript) => setPrompter({
        title: s.title?.trim() || capName(c),
        text: cenasDe(s).length > 0 ? cenasParaTexto(cenasDe(s)) : (s.content ?? ""),
      }),
      salvando: addScriptPg.isPending,
    };
    return (
      <CaptureRow key={c.id} cap={c} nome={capName(c)} cidade={capCity(c)}
        onToggle={() => updCapture.mutate({ id: c.id, patch: { status: c.status === "concluida" ? "agendada" : "concluida" } }, { onError: avisoFalhaStatus })}
        shotList={normalizeShotList(c.shot_list)}
        onSaveShotList={(list) => setShots.mutate({ id: c.id, shot_list: list })}
        defaultShots={defaultShots}
        clientShots={clientShotsOf(c.crm_client_id)}
        recurring={!!root.recurring}
        recurrenceDay={root.recurrence_day ?? null}
        onSetRecurring={(on, day) => updCapture.mutateAsync({ id: rootId, patch: { recurring: on, recurrence_day: day } })}
        /* Com roteiros, "virou post" = TODOS os roteiros carimbados (um card
           por roteiro). O carimbo antigo da captação não vale mais sozinho:
           captação que virou um card único antes pode ser refeita. */
        convertedPostId={roteirosDaLinha.length > 0
          ? (roteirosDaLinha.every((s) => !!s.source_post_id) ? roteirosDaLinha[0].source_post_id ?? null : null)
          : (c.converted_post_id ?? null)}
        onVirarPost={() => void virarPost(c)}
        onVerPost={() => navigate(`/socialmidia/clientes/${c.crm_client_id}/posts`)}
        converting={captureToPost.isPending || virandoLote}
        roteirosDoDia={roteirosDaLinha}
        acoesRoteiro={acoesDaLinha}
        destinosMover={destinosDe(c)}
        onMoverRoteiros={(ids, destinoId) => void moverRoteiros(ids, destinoId)}
        onMoverParaNovaData={(ids, data, hora) => moverParaNovaData(c, ids, data, hora)} />
    );
  };

  // Abre a folha do dia de um grupo (só as captações que já têm roteiro).
  const abrirFolha = (g: { date: string; local: string; caps: Capture[] }) => {
    const items: FolhaItem[] = g.caps
      .filter((c) => scripts.some((s) => s.capture_id === c.id))
      .map((c) => ({
        nome: capName(c),
        cidade: capCity(c) === SEM_CIDADE ? "" : capCity(c),
        horario: c.capture_time ? c.capture_time.slice(0, 5) : "",
        roteiro: textoDosRoteiros(scripts.filter((s) => s.capture_id === c.id)),
      }));
    setFolha({
      diaLabel: diaMes(g.date),
      wd: WD[parseDateOnly(g.date).getDay()],
      local: g.local === SEM_LOCAL ? "" : g.local,
      items,
    });
  };

  if (agenda && !fixo) {
    return <AgendaCaptacao abaInicial={agenda} onVoltar={() => setAgenda(null)}
      onAbrirPasta={(crmId) => { setAgenda(null); setPasta(`crm:${crmId}`); }} />;
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho: navegação de mês + botão Cidades */}
      <div data-tour="cap-topo" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setMonth(addMonth(month, -1))}
            className="grid h-11 w-11 place-items-center rounded-xl border border-border text-muted-foreground hover:text-foreground transition-colors" aria-label="Mês anterior">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-display font-bold text-foreground w-[132px] sm:w-[150px] text-center tabular-nums">{monthLabel(month)}</span>
          <button type="button" onClick={() => setMonth(addMonth(month, 1))}
            className="grid h-11 w-11 place-items-center rounded-xl border border-border text-muted-foreground hover:text-foreground transition-colors" aria-label="Próximo mês">
            <ChevronRight className="h-4 w-4" />
          </button>
          {month !== currentMonth && (
            <Button variant="ghost" size="sm" onClick={goHoje} className="h-9 rounded-xl text-xs">Hoje</Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!fixo && (
            <Button variant="outline" size="sm" onClick={() => setAgenda(pedidosPendentes ? "pedidos" : "calendario")}
              className="rounded-xl relative border-blue-200 text-blue-700 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/10">
              <CalendarClock className="h-4 w-4 mr-1.5" /> Agenda de captação
              {pedidosPendentes > 0 && (
                <span className="ml-1.5 grid min-w-5 h-5 place-items-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-white">{pedidosPendentes}</span>
              )}
            </Button>
          )}
          <Button data-tour="cap-cidades" variant="outline" size="sm" onClick={() => setConfigOpen(true)} className="rounded-xl">
            <Settings className="h-4 w-4 mr-1.5" /> Configurações
          </Button>
        </div>
      </div>

      {/* PASTA ABERTA: a tela vira o dossiê do cliente (roteiros, captações,
          tomadas dele), respeitando o mês do cabeçalho. */}
      {pastaAberta && (
        <PastaCliente
          pasta={pastaAberta}
          month={month}
          logoCliente={pastaAberta.crmId ? (clientById.get(pastaAberta.crmId)?.logo ?? null) : null}
          logoAgencia={marcaAgencia?.brand_logo_url ?? null}
          elaboradoPor={marcaAgencia?.name ?? null}
          corCliente={pastaAberta.crmId ? (clientById.get(pastaAberta.crmId)?.color ?? null) : null}
          scripts={scriptsDaPasta}
          caps={capsDaPasta}
          horaDeCostume={pastaAberta.crmId ? clientHabits.get(pastaAberta.crmId)?.time ?? null : null}
          habit={pastaAberta.crmId
            ? habitoLabel(clientHabits.get(pastaAberta.crmId)?.day ?? null, clientHabits.get(pastaAberta.crmId)?.time ?? null)
            : null}
          clientShots={clientShotsOf(pastaAberta.crmId)}
          savingClientShots={setClientShots.isPending}
          onSaveClientShots={pastaAberta.crmId
            ? (list) => setClientShots.mutateAsync({ crmClientId: pastaAberta.crmId!, shots: list })
            : null}
          ext={pastaAberta.crmId ? extByCrmId.get(pastaAberta.crmId) ?? null : null}
          onBack={() => (fixo ? navigate("/socialmidia/captacao") : setPasta(null))}
          onDeleteExtra={pastaAberta.extraId ? () => { delExtra.mutate(pastaAberta.extraId!); setPasta(null); } : undefined}
          onPrompter={(title, text) => setPrompter({ title, text })}
          renderCapture={renderCaptureRow}
          addCapture={(input) => addCapture.mutateAsync(input)}
          addingCapture={addCapture.isPending}
          marcarInicial={marcarPedido && marcarPedido.crmId === pastaAberta.crmId ? marcarPedido.date : null}
          onMarcarConsumido={() => setMarcarPedido(null)}
          acaoInicial={acaoPedida}
          onAcaoConsumida={() => setAcaoPedida(null)}
          todasCaps={captures.filter((c) => pastaAberta.crmId
            ? c.crm_client_id === pastaAberta.crmId
            : !c.crm_client_id && (c.client_name ?? "").trim().toLowerCase() === nomeKeyAberta)}
          todosScripts={scripts.filter((sc) => pastaAberta.crmId
            ? sc.crm_client_id === pastaAberta.crmId
            : !sc.crm_client_id && (sc.client_name ?? "").trim().toLowerCase() === nomeKeyAberta)}
          aoAbrirDia={(d) => { if (!fixo) setPasta(null); setDiaAberto(d); }}
        />
      )}

      {/* Na ficha, a pasta do cliente sumiu (inativo ou pausado sem movimento no mês). */}
      {fixo && !pastaAberta && (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
          <p className="text-sm font-body font-semibold text-foreground">Nada de captação deste cliente em {monthLabel(month).toLowerCase()}</p>
          <p className="text-xs font-body text-muted-foreground mt-1">Cliente pausado ou inativo só aparece no mês em que tem gravação ou roteiro. Use as setas do mês pra ver os outros.</p>
        </div>
      )}

      {!fixo && !pastaAberta && (<>
      {/* O PAINEL DE VOO (v4, ciclo 2): o que vem, o que falta, quem não foi
          marcado. Substitui o hero de placar + pílulas, que dizia QUANTOS
          faltavam sem dizer QUAIS nem o que fazer. */}
      <PainelDeVoo
        caps={doMes}
        scripts={roteirosDoMes}
        envios={enviosDoMes}
        pastas={pastas}
        habitos={clientHabits}
        hoje={hojeStr}
        mesEhAtualOuFuturo={month >= currentMonth}
        nomeDe={capName}
        corDe={capColor}
        onAbrirDia={(d) => setDiaAberto(d)}
        onAbrirPasta={(k) => { if (pastas.some((p) => p.key === k)) setPasta(k); }}
        onNovoAvulso={() => setNovoAvulsoOpen(true)}
        carregando={isLoading}
        onMarcar={(crmId, dia) => {
          // O hábito sugere o dia; se ele já passou neste mês, sugere hoje.
          // Marcar no passado seria uma armadilha silenciosa.
          let d = dia ? `${month}-${String(dia).padStart(2, "0")}` : `${month}-01`;
          if (d < hojeStr) d = hojeStr;
          setMarcarPedido({ crmId, date: d });
          setPasta(`crm:${crmId}`);
        }}
      />

      {/* Sugestões "aproveita a viagem": valem nas duas visões, ficam acima das abas. */}
      {showSugestoes && (
        <SugestoesViagem trips={tripSuggestions} onAdd={marcarNoDia} onDismiss={() => setSugDismissed(month)} />
      )}

      {(<>
      {/* CALENDÁRIO DO MÊS: a agenda era uma pilha de cards, e ninguém enxerga
          a semana numa pilha. Aqui ela bate o olho e vê os dias cheios, os
          vazios e onde dá pra encaixar mais uma gravação. */}
      {/* Toque no dia abre o Dia de Gravação direto (24/09/2026). Antes abria
          um painel "dia escolhido" no fim da página, que repetia o Dia de
          Gravação pior e ficava perdido lá embaixo. */}
      <div data-tour="cap-calendario">
        <CalendarioCaptacoes month={month} caps={doMes} clientById={clientById} aoAbrirDia={setDiaAberto} />
      </div>

      {/* Gráfico por cidade */}
      {porCidade.length > 0 && (
        <div data-tour="cap-grafico" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-display font-bold text-foreground mb-3">
            <MapPin className="h-4 w-4 text-primary" /> Captações por cidade
          </h2>
          <ResponsiveContainer width="100%" height={Math.max(120, porCidade.length * 44)}>
            <BarChart data={porCidade} layout="vertical" margin={{ top: 4, right: 32, left: 8, bottom: 4 }}>
              <XAxis type="number" hide allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={120} tickLine={false} axisLine={false}
                tick={{ fontSize: 12, fill: "hsl(var(--foreground))" }} />
              <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={22}>
                {porCidade.map((entry, i) => (
                  <Cell key={entry.name} fill={entry.name === SEM_CIDADE ? "hsl(var(--muted-foreground))" : CITY_COLORS[i % CITY_COLORS.length]} />
                ))}
                <LabelList dataKey="value" position="right" style={{ fontSize: 12, fontWeight: 700, fill: "hsl(var(--foreground))" }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      </>)}
      </>)}

      {novoAvulsoOpen && (
        <NovoAvulsoDialog open onOpenChange={(o) => { if (!o) setNovoAvulsoOpen(false); }}
          salvando={addExtra.isPending}
          onSalvar={async (nome, cidade) => {
            await addExtra.mutateAsync({ name: nome, city: cidade || null });
            setNovoAvulsoOpen(false);
          }} />
      )}

      <ConfigCaptacaoDialog open={configOpen} onOpenChange={setConfigOpen}
        cities={cities} onSaveCities={(list) => saveCities.mutateAsync(list)} savingCities={saveCities.isPending}
        shots={defaultShots} onSaveShots={(list) => saveDefaultShots.mutateAsync(list)} savingShots={saveDefaultShots.isPending} />

      {folha && (
        <FolhaDoDiaDialog open onOpenChange={(o) => { if (!o) setFolha(null); }}
          diaLabel={folha.diaLabel} wd={folha.wd} local={folha.local} items={folha.items} />
      )}

      {/* O DIA DE GRAVAÇÃO: tudo do dia num lugar só, na ordem em que acontece. */}
      {diaAberto && (() => {
        /* Walter, 29/12/2026: gravação cancelada aparecia no Dia de Gravação como
           se fosse acontecer (o resto da tela já escondia; aqui faltava o filtro). */
        const capsDoDia = captures
          .filter((c) => c.capture_date === diaAberto && c.status !== "cancelada")
          .sort((a, b) => (a.capture_time ?? "99:99").localeCompare(b.capture_time ?? "99:99"));
        if (capsDoDia.length === 0) return null;
        return (
          <DiaDeGravacao
            aoVirarPosts={virarPostsEmLote}
            virandoPosts={virandoLote || scriptToPost.isPending}
            data={diaAberto}
            caps={capsDoDia}
            scripts={scripts}
            nomeDe={capName}
            cidadeDe={(c) => (capCity(c) === SEM_CIDADE ? "" : capCity(c))}
            whatsappDe={(c) => (c.crm_client_id ? clientById.get(c.crm_client_id)?.whatsapp ?? null : null)}
            aoFechar={() => setDiaAberto(null)}
            aoMarcarTomada={(id, lista) => setShots.mutate({ id, shot_list: lista })}
            aoMarcarGravado={(s) => updScriptPg.mutate({ id: s.id, patch: { done: !s.done } })}
            aoConcluirCaptacao={(c) => updCapture.mutate({
              id: c.id,
              patch: { status: c.status === "concluida" ? "agendada" : "concluida" },
            }, { onError: avisoFalhaStatus })}
            aoTeleprompter={(title, text) => setPrompter({ title, text })}
            aoFolha={() => {
              const locais = [...new Set(capsDoDia.map((c) => (c.location ?? "").trim()).filter(Boolean))];
              abrirFolha({ date: diaAberto, local: locais.join(", ") || "Sem local", caps: capsDoDia });
            }} />
        );
      })()}

      {/* O MESMO editor de roteiro da pasta do cliente, agora também na Agenda
          do mês. O roteiro nasce dentro do dia, herdando data e local: ninguém
          quer redigitar o que já está marcado na agenda. */}
      {editorAgenda && (
        <RoteiroEditor
          open
          onOpenChange={(o) => { if (!o) setEditorAgenda(null); }}
          inicial={editorAgenda.script}
          salvando={addScriptPg.isPending || updScriptPg.isPending}
          sugerirIA={cenasIA.sugerir}
          dentroDoDia
          onSalvar={async (v) => {
            const cap = editorAgenda.cap;
            const campos = {
              title: v.title, content: v.content, about: v.about || null,
              reference_url: v.reference_url || null, record_date: v.record_date || null,
              location: v.location || null, format: v.format || null, scenes: v.scenes,
            };
            if (editorAgenda.script) {
              await updScriptPg.mutateAsync({ id: editorAgenda.script.id, patch: campos });
            } else {
              await addScriptPg.mutateAsync({
                crm_client_id: cap.crm_client_id ?? null,
                client_name: cap.crm_client_id ? null : (cap.client_name ?? null),
                month: cap.capture_date.slice(0, 7),
                ...campos,
                capture_id: cap.id,
                record_date: campos.record_date || cap.capture_date,
                location: campos.location || cap.location || null,
                position: scripts.filter((s) => s.capture_id === cap.id).length,
              });
            }
            setEditorAgenda(null);
          }} />
      )}

      {/* Teleprompter em tela cheia: reusa o player do Cria Prompter (mesmo componente,
          sem passar pela rota gated). A social mídia grava com a câmera pro e entrega o
          celular pro cliente ler o roteiro aqui. */}
      {prompter && (
        <PrompterPlayer title={prompter.title} text={prompter.text} onExit={() => setPrompter(null)} obterTokenVoz={tokenVozCaptacao} />
      )}
    </div>
  );
}

// ── Sugestões "aproveita a viagem" (agrupar captação por cidade) ───────────────
// Bloco opcional: pra cada cidade que já tem captação no mês, mostra os clientes
// daquela cidade ainda não captados e um botão "marcar neste dia" (cria a captação
// no dia da ida, já com o horário habitual do cliente). Nada some da tela principal
// e a social mídia pode dispensar o bloco inteiro.
// ── CALENDÁRIO DO MÊS ─────────────────────────────────────────────────────────
// A agenda mostrava só cards empilhados por dia: pra saber como estava a semana,
// a pessoa tinha que rolar e somar de cabeça. A grade resolve isso em um olhar:
// dia cheio, dia livre, e a cor de cada cliente dentro do dia.
function CalendarioCaptacoes({ month, caps, clientById, aoAbrirDia }: {
  month: string;
  caps: Capture[];
  clientById: Map<string, { nome: string; city?: string; color?: string | null }>;
  /* O calendário era enfeite: mostrava os dias cheios e não abria nada, então
     ela batia o olho e voltava a rolar a lista pra achar o mesmo dia. Agora o
     dia com gravação é botão, e o botão abre o Dia de Gravação (circuito 8). */
  aoAbrirDia: (data: string) => void;
}) {
  const base = ymToDate(month);
  const ano = base.getFullYear();
  const mes = base.getMonth();
  const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const hoje = hojeBR();
  const pad = (n: number) => String(n).padStart(2, "0");

  const porDia = new Map<string, Capture[]>();
  for (const c of caps) {
    const k = c.capture_date;
    if (!porDia.has(k)) porDia.set(k, []);
    porDia.get(k)!.push(c);
  }

  const celulas: (number | null)[] = [
    ...Array.from({ length: primeiroDiaSemana }, () => null),
    ...Array.from({ length: diasNoMes }, (_, i) => i + 1),
  ];
  const semanas = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  return (
    <div className="rounded-2xl border border-border bg-card p-3 sm:p-4">
      <div className="grid grid-cols-7 gap-1 mb-1">
        {semanas.map((d) => (
          <div key={d} className="text-center text-[11px] font-body font-semibold text-muted-foreground py-1">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {celulas.map((dia, i) => {
          if (dia === null) return <div key={`v${i}`} className="min-h-[58px] sm:min-h-[74px]" />;
          const iso = `${ano}-${pad(mes + 1)}-${pad(dia)}`;
          const doDia = porDia.get(iso) ?? [];
          const ehHoje = iso === hoje;
          const temDia = doDia.length > 0;
          const Celula = temDia ? "button" : "div";
          return (
            <Celula key={iso}
              {...(temDia ? { type: "button" as const, onClick: () => aoAbrirDia(iso), title: "Abrir o dia de gravação" } : {})}
              className={cn("min-h-[58px] sm:min-h-[74px] rounded-lg border p-1 flex flex-col gap-0.5 overflow-hidden text-left",
                temDia && "hover:border-primary/60 hover:shadow-sm transition-all cursor-pointer",
                ehHoje ? "border-primary bg-primary/[0.04]" : "border-border bg-background")}>
              <span className={cn("text-[11px] font-body font-bold w-5 h-5 grid place-items-center rounded-full shrink-0",
                ehHoje ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{dia}</span>
              {/* NO CELULAR, PONTO (circuito 10, 15/09/2026): a célula tem ~48px
                  de largura num aparelho de 390px, e o chip com hora + nome do
                  cliente virava três letras cortadas. A célula inteira já abre o
                  dia de gravação, então no celular ela só precisa dizer QUE tem
                  captação e de quem (a cor é a do cliente). O detalhe está a um
                  toque de distância. */}
              {doDia.length > 0 && (
                <span className="sm:hidden flex flex-wrap items-center gap-0.5 mt-0.5">
                  {doDia.slice(0, 4).map((c) => {
                    const cli = c.crm_client_id ? clientById.get(c.crm_client_id) : null;
                    return <span key={c.id} className="h-1.5 w-1.5 rounded-full"
                      style={{ background: cli?.color || "#EA4918", opacity: c.status === "concluida" ? 0.45 : 1 }} />;
                  })}
                  {doDia.length > 1 && (
                    <span className="ml-auto text-[11px] font-body font-bold text-muted-foreground">{doDia.length}</span>
                  )}
                </span>
              )}
              <span className="hidden sm:contents">
              {doDia.slice(0, 3).map((c) => {
                const cli = c.crm_client_id ? clientById.get(c.crm_client_id) : null;
                const nome = cli?.nome ?? c.client_name ?? "Captação";
                const cor = cli?.color || "#EA4918";
                const concluida = c.status === "concluida";
                return (
                  <span key={c.id} title={`${nome}${c.capture_time ? ` · ${c.capture_time.slice(0, 5)}` : ""}`}
                    className={cn("truncate rounded px-1 py-0.5 text-[11px] font-body font-semibold", concluida && "opacity-55 line-through")}
                    style={{ background: `${cor}1f`, color: cor }}>
                    {c.capture_time ? `${c.capture_time.slice(0, 5)} ` : ""}{nome}
                  </span>
                );
              })}
              {doDia.length > 3 && (
                <span className="text-[11px] font-body text-muted-foreground px-1">+{doDia.length - 3}</span>
              )}
              </span>
            </Celula>
          );
        })}
      </div>
    </div>
  );
}

function SugestoesViagem({ trips, onAdd, onDismiss }: {
  trips: TripSuggestion[];
  onAdd: (input: { clientId: string; date: string; time: string | null; location: string | null }) => Promise<unknown>;
  onDismiss: () => void;
}) {
  // "cidade|clientId" da linha em gravação agora (desabilita o botão só dela).
  const [busy, setBusy] = useState<string | null>(null);

  const marcar = async (city: string, cand: TripCandidate, date: string, location: string | null) => {
    const key = `${city}|${cand.id}`;
    setBusy(key);
    try {
      await onAdd({ clientId: cand.id, date, time: cand.habitTime, location });
    } catch {
      /* o toast de erro já vem do hook de add. */
    } finally {
      setBusy(null);
    }
  };

  return (
    <div data-tour="cap-viagem" className="rounded-2xl border border-dashed border-primary/30 bg-primary/[0.03] p-4">
      <div className="flex items-start gap-2">
        <Sparkles className="h-4 w-4 text-primary shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-display font-bold text-foreground">Aproveita a viagem</h2>
          <p className="text-[12px] font-body text-muted-foreground mt-0.5">
            Clientes da mesma cidade que ainda não foram captados este mês. Se quiser, agrupe numa ida só.
          </p>
        </div>
        <button type="button" onClick={onDismiss}
          className="shrink-0 grid h-11 w-11 -m-2.5 place-items-center rounded-full text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Dispensar sugestões">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-3 space-y-3">
        {trips.map((t) => (
          <div key={t.city} className="rounded-xl border border-border bg-card p-3">
            <p className="flex items-center gap-1.5 text-xs font-body font-semibold text-foreground">
              <Route className="h-3.5 w-3.5 text-primary shrink-0" />
              Você vai em {t.city}{" "}
              {t.allDates.length > 1
                ? <>nos dias <span className="tabular-nums">{t.allDates.map(diaMes).join(", ")}</span></>
                : <>dia <span className="tabular-nums">{diaMes(t.allDates[0])}</span></>}
            </p>
            <div className="mt-2 flex flex-col gap-1.5">
              {t.candidates.map((cand) => {
                const key = `${t.city}|${cand.id}`;
                const dica = habitoLabel(cand.habitDay, cand.habitTime);
                return (
                  <div key={cand.id} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-[13px] font-body text-foreground break-words">{cand.nome}</span>
                      {(dica || cand.pendingDate) && (
                        <span className="block text-[11px] font-body text-muted-foreground">
                          {dica}
                          {dica && cand.pendingDate ? " · " : ""}
                          {cand.pendingDate ? `já tem pendente ${diaMes(cand.pendingDate)}` : ""}
                        </span>
                      )}
                    </div>
                    <Button size="sm" variant="outline" onClick={() => marcar(t.city, cand, t.targetDate, t.location)}
                      disabled={busy === key}
                      aria-label={`Marcar captação de ${cand.nome} dia ${diaMes(t.targetDate)}`}
                      className="h-11 min-w-11 sm:h-9 rounded-lg px-2.5 shrink-0 whitespace-nowrap"
                      title={`Marca captação pro ${cand.nome} dia ${diaMes(t.targetDate)}.`}>
                      {busy === key
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <><Plus className="h-3.5 w-3.5 sm:mr-1.5" /><span className="hidden sm:inline">Marcar {diaMes(t.targetDate)}</span></>}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Uma captação (cliente + cidade + status + roteiro + copiar) ────────────────
function CaptureRow({ cap, nome, cidade, onToggle, shotList, onSaveShotList, defaultShots, clientShots, recurring, recurrenceDay, onSetRecurring, convertedPostId, onVirarPost, onVerPost, converting, roteirosDoDia, acoesRoteiro, destinosMover, onMoverRoteiros, onMoverParaNovaData }: {
  cap: Capture; nome: string; cidade: string;
  destinosMover?: { id: string; rotulo: string }[];
  onMoverRoteiros?: (ids: string[], destinoId: string) => void;
  onMoverParaNovaData?: (ids: string[], data: string, hora: string | null) => Promise<void>;
  onToggle: () => void;
  // VÁRIOS roteiros por dia (um por vídeo), a única forma desde o circuito 7.
  roteirosDoDia: CaptureScript[];
  acoesRoteiro: {
    adicionar: () => void;
    editar: (s: CaptureScript) => void;
    excluir: (s: CaptureScript) => void;
    toggleGravado: (s: CaptureScript) => void;
    reordenar: (ids: string[]) => void;
    teleprompter: (s: CaptureScript) => void;
    salvando?: boolean;
  };
  shotList: ShotItem[];
  onSaveShotList: (list: ShotItem[]) => void;
  // Lista padrão que a social mídia configurou (vazio = cai no fallback fixo).
  defaultShots: string[];
  // Tomadas padrão DESTE cliente (crm_clients.capture_shots): vence a geral.
  clientShots?: string[];
  recurring: boolean;
  recurrenceDay: number | null;
  onSetRecurring: (on: boolean, day: number) => Promise<unknown>;
  // "Virar post": null em convertedPostId = ainda não virou (mostra o botão);
  // preenchido = já virou (mostra o atalho pro post).
  convertedPostId: string | null;
  onVirarPost: () => void;
  onVerPost: () => void;
  converting: boolean;
}) {
  const done = cap.status === "concluida";
  const [saving, setSaving] = useState(false);

  // ── Tomadas (checklist da gravação) ──────────────────────────────────────────
  const feitas = shotList.filter((s) => s.feito).length;
  const [shotsOpen, setShotsOpen] = useState(false);
  const [novaTomada, setNovaTomada] = useState("");
  const addShot = () => {
    const t = novaTomada.trim();
    if (!t) return;
    onSaveShotList([...shotList, { id: newShotId(), texto: t, feito: false }]);
    setNovaTomada("");
  };
  const toggleShot = (id: string) => onSaveShotList(shotList.map((s) => (s.id === id ? { ...s, feito: !s.feito } : s)));
  const removeShot = (id: string) => onSaveShotList(shotList.filter((s) => s.id !== id));
  // "Usar tomadas padrão": usa a lista que a social mídia configurou nas
  // Configurações da captação; se ela não configurou nada, cai na lista fixa.
  const usarPadrao = () => {
    const base = clientShots && clientShots.length > 0
      ? clientShots
      : defaultShots.length > 0 ? defaultShots : [...DEFAULT_SHOT_LIST];
    onSaveShotList(base.map((texto) => ({ id: newShotId(), texto, feito: false })));
    setShotsOpen(true);
  };

  // ── Recorrência (repetir todo mês, por dia do mês) ───────────────────────────
  const capDay = parseDateOnly(cap.capture_date).getDate();
  const clampDay = (v: number) => Math.min(31, Math.max(1, Math.round(v) || 1));
  const [dayDraft, setDayDraft] = useState<number>(() => clampDay(recurrenceDay ?? capDay));
  // Se a raiz mudar o dia (ex.: editada em outra ocorrência), reflete no input.
  useEffect(() => { if (recurrenceDay && recurrenceDay >= 1) setDayDraft(clampDay(recurrenceDay)); }, [recurrenceDay]);
  const [recBusy, setRecBusy] = useState(false);
  const toggleRecorrencia = async (on: boolean) => {
    setRecBusy(true);
    try {
      await onSetRecurring(on, clampDay(dayDraft));
      toast.success(on ? "Captação vai repetir todo mês." : "Recorrência cancelada. As já criadas ficam.");
    } catch {
      toast.error("Não consegui salvar a recorrência.");
    } finally {
      setRecBusy(false);
    }
  };
  const changeDay = (v: number) => {
    const d = clampDay(v);
    setDayDraft(d);
    if (recurring) onSetRecurring(true, d).catch(() => toast.error("Não consegui salvar o dia da recorrência."));
  };


  /* O DIA SEM CAIXA DENTRO DE CAIXA (Gabriela, 07/12/2026; mockup aprovado
     pelo Walter no mesmo dia). O cartão do cliente e a caixa "Roteiros desta
     gravação" saíram: nome, cidade e horário viram a linha da barra do dia;
     Pendente/Concluída e Virar post foram pro menu "•••" do dia; Tomadas e
     Repetir todo mês viram pílulas no rodapé, fechadas até alguém precisar. */
  const infoBarra = (
    <>
      {[nome, cidade].filter(Boolean).join(" · ")}
      {recurring && <span className="ml-1.5 text-primary font-semibold" title={`Repete todo mês, dia ${recurrenceDay ?? capDay}.`}>· todo mês</span>}
      {done && <span className="ml-1.5 text-[hsl(var(--cria-verde))] font-bold">· concluída</span>}
    </>
  );
  const itensMenuDia = (
    <>
      <DropdownMenuItem onClick={onToggle}>
        {done
          ? <><Clock className="h-3.5 w-3.5 mr-2" /> Voltar pra pendente</>
          : <><CheckCircle2 className="h-3.5 w-3.5 mr-2" /> Marcar gravação como concluída</>}
      </DropdownMenuItem>
      {convertedPostId ? (
        <DropdownMenuItem onClick={onVerPost}><Check className="h-3.5 w-3.5 mr-2" /> Virou post · ver no Cria Post</DropdownMenuItem>
      ) : (
        <DropdownMenuItem onClick={onVirarPost} disabled={converting}
          title="Cria um rascunho no Cria Post deste cliente com o roteiro e a nota desta captação.">
          {converting ? <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" /> : <Send className="h-3.5 w-3.5 mr-2" />} Virar post
        </DropdownMenuItem>
      )}
    </>
  );

  return (
    <div>
      <RoteirosDoDia
        roteiros={roteirosDoDia ?? []}
        onAdicionar={acoesRoteiro.adicionar}
        onEditar={acoesRoteiro.editar}
        onExcluir={acoesRoteiro.excluir}
        onToggleGravado={acoesRoteiro.toggleGravado}
        onReordenar={acoesRoteiro.reordenar}
        onTeleprompter={acoesRoteiro.teleprompter}
        salvando={acoesRoteiro.salvando}
        destinos={destinosMover}
        onMover={onMoverRoteiros}
        onMoverParaNovaData={onMoverParaNovaData}
        infoBarra={infoBarra}
        itensMenuDia={itensMenuDia}
        tourMenuDia="cap-status"
        /* MANDAR SÓ ESTA GRAVAÇÃO PRO CLIENTE (Gabriela, 23/09/2026). O
           `month` sai da data desta captação, não do mês aberto na tela,
           porque um dia de dezembro aberto pela busca não pode gravar o envio
           em novembro. */
        acaoExtra={(roteirosDoDia?.length ?? 0) > 0 ? (
          <BotaoEnviarAprovacao
            month={cap.capture_date.slice(0, 7)}
            crmClientId={cap.crm_client_id}
            clientName={cap.crm_client_id ? null : (cap.client_name ?? nome)}
            roteiros={roteirosDoDia ?? []}
            titulo={`Roteiros de ${diaMes(cap.capture_date)}`}
            escopo="dia"
            className="h-8"
          />
        ) : undefined}
      />

      {/* Rodapé do dia: tomadas e recorrência. */}
      <div className="flex items-center gap-2 flex-wrap px-3 sm:px-4 py-2.5 border-t border-border">
        <button type="button" data-tour="cap-tomadas" onClick={() => setShotsOpen((o) => !o)} aria-expanded={shotsOpen}
          title="A lista do que tem que sair dessa gravação: reels, fotos, stories. Marque conforme grava, pra não faltar nada."
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[0.75rem] font-body font-bold text-foreground hover:bg-muted/40 transition-colors">
          <ListChecks className="h-3.5 w-3.5 text-primary" /> Tomadas
          {shotList.length > 0 && (
            <span className={cn("tabular-nums", feitas === shotList.length ? "text-[hsl(var(--cria-verde))]" : "text-muted-foreground")}>{feitas}/{shotList.length}</span>
          )}
          <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", shotsOpen && "rotate-180")} />
        </button>
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card pl-3 pr-1.5 py-1 text-[0.75rem] font-body font-bold text-foreground">
          <Repeat className="h-3.5 w-3.5 text-primary" /> Repetir todo mês
          {recurring && (
            <span className="inline-flex items-center gap-1 font-semibold text-muted-foreground whitespace-nowrap">
              · dia
              <input type="number" inputMode="numeric" min={1} max={31} value={dayDraft}
                onChange={(e) => changeDay(Number(e.target.value))}
                aria-label="Dia do mês da recorrência"
                className="w-12 h-7 rounded-lg border border-border bg-card px-1 text-center text-sm font-body text-foreground outline-none focus:border-primary/50" />
            </span>
          )}
          <Switch checked={recurring} disabled={recBusy} onCheckedChange={toggleRecorrencia} aria-label="Repetir captação todo mês" />
        </span>
      </div>

      {shotsOpen && (
        <div className="px-3 sm:px-4 pb-3 space-y-1.5">
          {shotList.length === 0 ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-[12px] font-body text-muted-foreground">Nenhuma tomada ainda. Liste o que precisa sair da gravação: reels, fotos, stories.</p>
              <Button variant="outline" size="sm" onClick={usarPadrao} className="rounded-lg h-8">
                <Plus className="h-3.5 w-3.5 mr-1.5" /> Usar tomadas padrão
              </Button>
            </div>
          ) : (
            shotList.map((s) => (
              <div key={s.id} className="flex items-center gap-2">
                {/* Walter, 29/12/2026: 44px de toque. É o gesto do dia da gravação,
                    com a câmera na outra mão; com 28px marcava a tomada errada. */}
                <button type="button" onClick={() => toggleShot(s.id)}
                  className="shrink-0 grid h-11 w-11 -my-1.5 -ml-2.5 place-items-center text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={s.feito ? `Desmarcar ${s.texto}` : `Marcar ${s.texto} como feito`}>
                  {s.feito
                    ? <CheckSquare className="h-4 w-4 text-[hsl(var(--cria-verde))]" />
                    : <Square className="h-4 w-4" />}
                </button>
                <span className={cn("flex-1 min-w-0 text-[13px] font-body break-words",
                  s.feito ? "line-through text-muted-foreground" : "text-foreground")}>{s.texto}</span>
                <button type="button" onClick={() => removeShot(s.id)}
                  className="shrink-0 grid h-11 w-11 -my-1.5 -mr-2.5 place-items-center rounded-full text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-colors"
                  aria-label={`Remover ${s.texto}`}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
          <div className="flex gap-2 pt-1">
            <Input value={novaTomada} onChange={(e) => setNovaTomada(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addShot(); } }}
              placeholder="Ex.: 1 Reels" className="h-8 rounded-lg text-sm" />
            <Button size="sm" onClick={addShot} disabled={!novaTomada.trim()} className="h-8 rounded-lg shrink-0" aria-label="Adicionar tomada">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Nota livre da captação (se houver), pra contexto */}
      {cap.note && cap.note.trim() && (
        <p className="px-3 sm:px-4 pb-3 text-[12px] font-body text-muted-foreground/80 italic break-words">{cap.note}</p>
      )}
    </div>
  );
}

// ── Folha do dia (todos os roteiros do dia + local num texto só) ───────────────
// Copiar tudo é o principal; o PDF é bônus (reusa usePdfExport). O corpo do PDF
// usa estilo inline com hex porque o html2canvas do usePdfExport não lê CSS vars.
function FolhaDoDiaDialog({ open, onOpenChange, diaLabel, wd, local, items }: {
  open: boolean; onOpenChange: (o: boolean) => void;
  diaLabel: string; wd: string; local: string; items: FolhaItem[];
}) {
  const [copied, setCopied] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const { exportPdf } = usePdfExport();

  const texto = useMemo(() => montarFolhaTexto(diaLabel, wd, local, items), [diaLabel, wd, local, items]);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopied(true);
      toast.success("Folha do dia copiada");
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Não consegui copiar. Copie manualmente.");
    }
  };

  const baixarPdf = async () => {
    setPdfBusy(true);
    try {
      const base = `folha-${diaLabel}-${local || "local"}`
        .toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
      await exportPdf(printRef, base || "folha-do-dia");
    } catch {
      toast.error("Não consegui gerar o PDF. Use o Copiar tudo.");
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg sm:max-h-[85vh] flex flex-col">
        <DialogHeader><DialogTitle className="font-display">Folha do dia · {diaLabel}</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground font-body">
          Todos os roteiros {local ? `de ${local} ` : ""}nesse dia num texto só, pra social mídia levar pra captação sem abrir cliente por cliente.
        </p>

        {items.length === 0 ? (
          <p className="text-sm font-body text-foreground py-8 text-center">Nenhuma captação com roteiro nesse dia ainda.</p>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto rounded-xl border border-border bg-muted/20">
              <div ref={printRef} style={{ background: "#ffffff", color: "#1a1a2e", padding: "20px 22px", fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif" }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#EA4918" }}>Folha do dia</div>
                <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 2 }}>
                  {diaLabel} ({wd}){local ? ` · ${local}` : ""}
                </div>
                <div style={{ height: 1, background: "#e5e7eb", margin: "12px 0" }} />
                {items.map((it, i) => {
                  const meta = [it.cidade, it.horario].filter(Boolean).join(" · ");
                  return (
                    <div key={i} data-pdf-block style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: "#1a1a2e" }}>
                        {it.nome}{meta ? <span style={{ color: "#6b7280", fontWeight: 400 }}> · {meta}</span> : null}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#1a1a2e", whiteSpace: "pre-wrap", marginTop: 4, lineHeight: 1.5 }}>{it.roteiro}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={baixarPdf} disabled={pdfBusy} className="rounded-xl">
                {pdfBusy ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />}
                Baixar PDF
              </Button>
              <Button onClick={copiar} className="rounded-xl">
                {copied ? <><Check className="h-4 w-4 mr-1.5" /> Copiado</> : <><Copy className="h-4 w-4 mr-1.5" /> Copiar tudo</>}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Pasta do cliente: roteiros do mês (vários), captações e tomadas dele ──────
// A pasta é o dossiê de gravação do cliente. O mês vem do cabeçalho da página
// (as setas navegam meses passados e futuros). Aqui nasce roteiro manual,
// roteiro puxado dos reels aprovados no Cronograma, e a captação marcada direto.
function PastaCliente({ pasta, month, scripts, caps, habit, horaDeCostume, clientShots, savingClientShots, onSaveClientShots, ext, onBack, onDeleteExtra, onPrompter, renderCapture, addCapture, addingCapture, logoCliente, logoAgencia, elaboradoPor, corCliente, marcarInicial, onMarcarConsumido, acaoInicial, onAcaoConsumida, todasCaps, todosScripts, aoAbrirDia }: {
  pasta: PastaInfo;
  // Marca do guia em PDF: as MESMAS logos do relatório do cliente, pra o
  // material que chega na mão dele ter sempre a mesma cara.
  logoCliente?: string | null;
  logoAgencia?: string | null;
  elaboradoPor?: string | null;
  /** Cor da marca do cliente: a capa do guia sai na cor dele, não na do Cria. */
  corCliente?: string | null;
  month: string;
  scripts: CaptureScript[];
  caps: Capture[];
  habit: string | null;
  /** Horário em que este cliente costuma gravar (2+ vezes no histórico), "HH:MM". */
  horaDeCostume?: string | null;
  clientShots: string[];
  savingClientShots: boolean;
  onSaveClientShots: ((list: string[]) => Promise<unknown>) | null;
  ext: { id: string; name: string } | null;
  onBack: () => void;
  onDeleteExtra?: () => void;
  onPrompter: (title: string, text: string) => void;
  // A pasta manda pro CaptureRow os roteiros DAQUELE dia + as ações.
  renderCapture: (c: Capture, roteiros?: {
    roteiros: CaptureScript[];
    acoes: {
      adicionar: () => void; editar: (s: CaptureScript) => void; excluir: (s: CaptureScript) => void;
      toggleGravado: (s: CaptureScript) => void; reordenar: (ids: string[]) => void;
      teleprompter: (s: CaptureScript) => void; salvando?: boolean;
    };
  }) => ReactNode;
  // Salva o roteiro que vive DENTRO de uma captação (agenda_captures.roteiro).
  addCapture: (input: { capture_date: string; capture_time: string | null; location: string | null; crm_client_id: string | null; client_name: string | null }) => Promise<unknown>;
  addingCapture: boolean;
  /* Vindo da lista "falta pra ficar pronto" da home: abre o Marcar captação
     já no dia sugerido pelo hábito do cliente. Consumido uma vez. */
  marcarInicial?: string | null;
  onMarcarConsumido?: () => void;
  acaoInicial?: "novo-roteiro" | "marcar" | null;
  onAcaoConsumida?: () => void;
  /** Todas as captações e roteiros do cliente (todos os meses), pro resumo. */
  todasCaps: Capture[];
  todosScripts: CaptureScript[];
  aoAbrirDia: (date: string) => void;
}) {
  const navigate = useNavigate();
  const addScript = useAddCaptureScript();
  const updScript = useUpdateCaptureScript();
  const delScript = useDeleteCaptureScript();
  const reorderScripts = useReorderCaptureScripts();
  const toPost = useScriptToPost();
  // Envios pro cliente deste mês: é o que diz se uma gravação foi revisada.
  const { data: envios = [] } = useScriptApprovals(month, pasta.crmId, pasta.nome);

  const [gerandoGuia, setGerandoGuia] = useState(false);
  // Na pasta o cliente é fixo: é a pasta aberta.
  const cenasIA = useCenasIA(pasta.crmId, pasta.nome);
  // Ordem local (otimista) enquanto o arrasto não persiste.
  const [ordemLocal, setOrdemLocal] = useState<string[] | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editando, setEditando] = useState<CaptureScript | null>(null);
  // Dia de gravação que vai receber o roteiro novo (null = roteiro solto no mês).
  const [capturaAlvo, setCapturaAlvo] = useState<Capture | null>(null);
  // Roteiro aberto no modal (card estilo Drive clicado). Guarda só o id: o
  // conteúdo vem SEMPRE da lista fresca, pra refletir edições na hora.
  const [verId, setVerId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [marcarOpen, setMarcarOpen] = useState(false);
  const [marcarData, setMarcarData] = useState<string | null>(null);
  useEffect(() => {
    if (marcarInicial) { setMarcarData(marcarInicial); setMarcarOpen(true); onMarcarConsumido?.(); }
  }, [marcarInicial, onMarcarConsumido]);
  useEffect(() => {
    if (!acaoInicial) return;
    if (acaoInicial === "novo-roteiro") { setEditando(null); setEditorOpen(true); }
    if (acaoInicial === "marcar") setMarcarOpen(true);
    onAcaoConsumida?.();
  }, [acaoInicial, onAcaoConsumida]);
  // Envios de todos os meses deste cliente: o histórico do resumo precisa deles.
  const { data: enviosTodos = [] } = useScriptApprovalsTodos({ crmClientId: pasta.crmId ?? undefined });
  const [tomadasOpen, setTomadasOpen] = useState(false);
  // Abre a prévia do link de agendamento a partir do menu "Mais".
  const [previaSinal, setPreviaSinal] = useState(0);

  const salvarRoteiro = async (v: RoteiroFormValor) => {
    /* O desvio "roteiro que vive dentro da captação continua sendo texto
       corrido" saiu daqui no circuito 7: esse modelo acabou. Todo roteiro,
       inclusive o de um dia de gravação, é um capture_script com cenas. */
    const campos = {
      title: v.title, content: v.content, about: v.about || null,
      reference_url: v.reference_url || null, record_date: v.record_date || null,
      location: v.location || null, format: v.format || null, scenes: v.scenes,
    };
    /* Walter, 01/10/2026: a data da gravação preenchida no roteiro bate com
       uma captação marcada deste cliente? O roteiro vai sozinho pra dentro
       daquele dia. Antes ficava solto no mês e precisava ser movido na mão. */
    const capDaData = !capturaAlvo && campos.record_date ? capturaNaData(campos.record_date) : null;
    if (editando) {
      let liga: Record<string, unknown> = {};
      if (capDaData && editando.capture_id !== capDaData.id) {
        liga = { capture_id: capDaData.id, month: capDaData.capture_date.slice(0, 7), location: campos.location || capDaData.location || null,
          position: scripts.filter((x) => x.capture_id === capDaData.id).length };
      } else if (!capDaData && !capturaAlvo && editando.capture_id) {
        // Mudou a data pra um dia sem captação: sai do dia antigo e volta pra lista do mês.
        const antiga = todasCaps.find((c) => c.id === editando.capture_id);
        if (antiga && campos.record_date && antiga.capture_date !== campos.record_date) liga = { capture_id: null };
      }
      await updScript.mutateAsync({ id: editando.id, patch: { ...campos, ...liga } as never });
      if (liga.capture_id) toast.success(`Roteiro foi pra gravação de ${diaMes(capDaData!.capture_date)}.`);
    } else if (capDaData) {
      await addScript.mutateAsync({
        crm_client_id: pasta.crmId, client_name: pasta.crmId ? null : pasta.nome,
        month: capDaData.capture_date.slice(0, 7), ...campos,
        capture_id: capDaData.id, location: campos.location || capDaData.location || null,
        position: scripts.filter((x) => x.capture_id === capDaData.id).length,
      });
      toast.success(`Roteiro foi pra gravação de ${diaMes(capDaData.capture_date)}.`);
    } else {
      // Roteiro criado DENTRO de um dia herda a data e o local da captação:
      // ninguém quer redigitar o que já está marcado na agenda.
      const doDia = capturaAlvo
        ? {
            capture_id: capturaAlvo.id,
            record_date: campos.record_date || capturaAlvo.capture_date,
            location: campos.location || capturaAlvo.location || null,
            position: scripts.filter((s) => s.capture_id === capturaAlvo.id).length,
          }
        : { position: scripts.length };
      await addScript.mutateAsync({
        crm_client_id: pasta.crmId, client_name: pasta.crmId ? null : pasta.nome,
        month, ...campos, ...doDia,
      });
    }
    setEditorOpen(false); setEditando(null); setCapturaAlvo(null);
  };

  // Ordem de gravação: arrastar reordena na hora e salva a posição no banco.
  const ordenados: CaptureScript[] = (() => {
    if (!ordemLocal) return scripts;
    const byId = new Map(scripts.map((s) => [s.id, s]));
    const fora = scripts.filter((s) => !ordemLocal.includes(s.id));
    return [...ordemLocal.map((id) => byId.get(id)).filter(Boolean) as CaptureScript[], ...fora];
  })();

  /** Captação deste cliente marcada na data (a primeira do dia, se tiver mais de uma). */
  const capturaNaData = (iso: string) =>
    [...todasCaps].filter((c) => c.capture_date === iso && c.status !== "cancelada")
      .sort((a, b) => (a.capture_time || "").localeCompare(b.capture_time || ""))[0] ?? null;

  /* Walter, 01/10/2026: arrastar um roteiro solto do mês pra um dia de
     gravação. Leva junto a data e o local do dia. */
  const moverProDia = (scriptId: string, capId: string) => {
    const cap = todasCaps.find((c) => c.id === capId) ?? caps.find((c) => c.id === capId);
    const sc = scripts.find((x) => x.id === scriptId);
    if (!cap || !sc) return;
    updScript.mutate({ id: sc.id, patch: {
      capture_id: cap.id, record_date: cap.capture_date, month: cap.capture_date.slice(0, 7),
      location: sc.location || cap.location || null,
      position: scripts.filter((x) => x.capture_id === cap.id).length,
    } as never }, { onSuccess: () => toast.success(`Roteiro foi pra gravação de ${diaMes(cap.capture_date)}.`) });
  };
  const [arrastandoRoteiro, setArrastandoRoteiro] = useState(false);

  const aoArrastarRoteiro = (r: DropRoteiroResult) => {
    setArrastandoRoteiro(false);
    if (!r.destination) return;
    if (r.destination.droppableId.startsWith("cap:")) { moverProDia(r.draggableId, r.destination.droppableId.slice(4)); return; }
    if (r.destination.index === r.source.index) return;
    /* A lista mostra só os SOLTOS: o índice do arraste é dentro deles. Antes
       usava a lista inteira e trocava o roteiro errado quando havia algum
       já dentro de uma captação. */
    const soltosIds = ordenados.filter((x) => !x.capture_id).map((x) => x.id);
    const [m] = soltosIds.splice(r.source.index, 1);
    soltosIds.splice(r.destination.index, 0, m);
    const ids = [...soltosIds, ...ordenados.filter((x) => x.capture_id).map((x) => x.id)];
    setOrdemLocal(ids);
    reorderScripts.mutate(ids, { onSettled: () => setOrdemLocal(null) });
  };

  /* O guia leva TODOS os roteiros do mês, em ordem de gravação.
     Antes esta função juntava duas fontes: a biblioteca e o texto que vivia
     dentro da captação. Desde o circuito 7 (15/09/2026) existe uma fonte só:
     o campo antigo foi migrado pra cá e esvaziado. Menos código, e some a
     classe de bug em que o mesmo roteiro aparecia duas vezes no PDF. */
  const roteirosDoGuia = (() => {
    const capturaDe = new Map(caps.map((c) => [c.id, c.capture_date]));
    const dia = (r: CaptureScript) => r.record_date || (r.capture_id ? capturaDe.get(r.capture_id) : null) || "9999-12-31";
    return [...ordenados].sort((a, b) => dia(a).localeCompare(dia(b)));
  })();

  const capasGuia = useLinkPreviews(
    roteirosDoGuia.flatMap((r) => parseRefLinks(r.reference_url).filter(isRefLink)));

  const baixarGuia = async () => {
    if (roteirosDoGuia.length === 0) { toast.error("Escreva pelo menos um roteiro deste mês pra gerar o guia."); return; }
    setGerandoGuia(true);
    try {
      const slug = pasta.nome.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
      // Capas já resolvidas viram { link -> imagem } pro gerador não ter que
      // adivinhar nada nem depender do DOM.
      const capasMapa: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(capasGuia)) capasMapa[k] = v?.thumb ?? null;
      // jsPDF (~300 KB) só baixa na hora de gerar o guia, não ao abrir a tela.
      const { baixarGuiaGravacao } = await import("@/lib/guiaGravacaoPdf");
      await baixarGuiaGravacao({
        cliente: pasta.nome, mesLabel: monthLabel(month), roteiros: roteirosDoGuia,
        logoCliente, logoAgencia, elaboradoPor, cor: corCliente, capas: capasMapa,
      }, `guia-de-gravacao-${slug || "cliente"}-${month}`);
      toast.success("Guia de gravação baixado!");
    } catch { toast.error("Não consegui gerar o PDF agora."); }
    finally { setGerandoGuia(false); }
  };

  const virarPost = async (s: CaptureScript) => {
    if (!ext) { toast.error("O Cria Post não está ativo pra este cliente."); return; }
    try {
      /* Título do roteiro puro, sem "<cliente> · " na frente: o card já nasce
         dentro do quadro desse cliente, e o prefixo comia a única linha que o
         card mostra (ver o comentário em tituloDoPost). */
      await toPost.mutateAsync({ scriptId: s.id, externalClientId: ext.id, title: s.title.trim() || "Roteiro de gravação", script: s.content, referenceUrl: s.reference_url ?? null });
      if (pasta.crmId) navigate(`/socialmidia/clientes/${pasta.crmId}/posts`);
    } catch { /* o hook já avisa */ }
  };

  const gravados = scripts.filter((s) => s.done).length;

  /* DESTINO DA IMPORTAÇÃO (Gabriela, 07/12/2026). Gravações deste cliente de
     hoje em diante (todos os meses: a próxima pode cair no mês que vem). */
  const gravacoesFuturas = [...todasCaps]
    .filter((c) => c.status !== "cancelada" && c.status !== "concluida" && c.capture_date >= hojeBR())
    .sort((a, b) => `${a.capture_date} ${a.capture_time ?? ""}`.localeCompare(`${b.capture_date} ${b.capture_time ?? ""}`))
    .map((c) => ({ id: c.id, rotulo: `${diaMes(c.capture_date)}${c.capture_time ? ` às ${c.capture_time.slice(0, 5)}` : ""}` }));
  /* Importar vários seguidos: a lista de roteiros só atualiza depois do
     refetch, então a posição e a gravação recém-criada ficam guardadas aqui
     pra não repetir posição nem criar a mesma data duas vezes. */
  const posImport = useRef<Map<string, number>>(new Map());
  const novasImport = useRef<Map<string, Capture>>(new Map());
  const proximaPosicao = (capId: string) => {
    const n = posImport.current.get(capId) ?? scripts.filter((x) => x.capture_id === capId).length;
    posImport.current.set(capId, n + 1);
    return n;
  };
  const capDoDestino = async (d: DestinoImport): Promise<Capture | null> => {
    if (d.tipo === "nenhum") return null;
    if (d.tipo === "cap") return todasCaps.find((c) => c.id === d.id) ?? null;
    const chave = `${d.data}|${d.hora ?? ""}`;
    const guardada = novasImport.current.get(chave);
    if (guardada) return guardada;
    // Já existe gravação deste cliente nesse dia: usa ela em vez de duplicar.
    const existente = capturaNaData(d.data);
    if (existente) { novasImport.current.set(chave, existente); return existente; }
    const id = await addCapture({ capture_date: d.data, capture_time: d.hora, location: null, crm_client_id: pasta.crmId, client_name: pasta.crmId ? null : pasta.nome });
    if (typeof id !== "string") { toast.error("A gravação nova não voltou. Recarregue e importe de novo."); return null; }
    const nova = { id, capture_date: d.data, capture_time: d.hora, location: null } as unknown as Capture;
    novasImport.current.set(chave, nova);
    posImport.current.set(id, 0);
    return nova;
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho da pasta */}
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Voltar pras pastas">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white text-sm font-display font-extrabold"
            style={{ background: pasta.cor || "#EA4918" }}>
            {pasta.nome.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-display font-extrabold text-foreground truncate">{pasta.nome}</h2>
            <p className="text-[12px] font-body text-muted-foreground truncate">
              {[pasta.cidade, habit, pasta.extraId ? "cliente avulso" : null].filter(Boolean).join(" · ") || "Pasta de captação"}
            </p>
          </div>
          {onDeleteExtra && (
            <button type="button"
              onClick={async () => { if (await confirmar({ titulo: `Remover a pasta de ${pasta.nome}?`, acao: "Remover" })) onDeleteExtra(); }}
              className="shrink-0 grid h-11 w-11 -mr-1.5 place-items-center rounded-lg text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-colors"
              aria-label="Remover cliente avulso">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
        {/* TOPO DA PASTA ENXUTO (Gabriela, 07/12/2026; mockup aprovado). À
            vista ficam as ações do dia a dia; Link de agendamento, prévia e o
            guia em PDF foram pro "Mais". No celular o Marcar captação também. */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => { setEditando(null); setEditorOpen(true); }} className="rounded-xl h-9">
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Novo roteiro
          </Button>
          {ext && (
            <Button size="sm" variant="outline" onClick={() => { posImport.current.clear(); novasImport.current.clear(); setImportOpen(true); }} className="rounded-xl h-9"
              title="Importa os roteiros dos reels que o cliente aprovou no Cronograma.">
              <Film className="h-3.5 w-3.5 mr-1.5" />
              <span className="sm:hidden">Puxar reels</span><span className="hidden sm:inline">Puxar reels do cronograma</span>
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setMarcarOpen(true)} className="rounded-xl h-9 hidden sm:inline-flex">
            <CalendarPlus className="h-3.5 w-3.5 mr-1.5" /> Marcar captação
          </Button>
          {/* O cliente revisa ANTES da gravação. Fora do sistema isso vira áudio
              de WhatsApp e a social mídia reescreve tudo na mão. */}
          <BotaoEnviarEscolhendo month={month} mesLabel={monthLabel(month)} crmClientId={pasta.crmId}
            clientName={pasta.nome} roteiros={roteirosDoGuia} caps={caps} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className="rounded-xl h-9" aria-label="Mais ações da pasta">
                <MoreHorizontal className="h-4 w-4 sm:mr-1" /><span className="hidden sm:inline">Mais</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem className="sm:hidden" onClick={() => setMarcarOpen(true)}>
                <CalendarPlus className="h-3.5 w-3.5 mr-2" /> Marcar captação
              </DropdownMenuItem>
              {pasta.crmId && (
                <DropdownMenuItem onClick={() => void copiarLinkDoCliente(pasta.crmId!, pasta.nome)}
                  title="Copia o link em que o cliente escolhe o dia da captação, entre os horários que você liberou.">
                  <CalendarClock className="h-3.5 w-3.5 mr-2" /> Link de agendamento
                </DropdownMenuItem>
              )}
              {pasta.crmId && (
                <DropdownMenuItem onClick={() => setPreviaSinal((n) => n + 1)}>
                  <Eye className="h-3.5 w-3.5 mr-2" /> Ver prévia do link
                </DropdownMenuItem>
              )}
              {/* O GUIA: é o documento que ela leva pro dia da gravação e manda pro
                  cliente. Sem ele, o módulo só guardava texto. */}
              <DropdownMenuSeparator className="sm:hidden" />
              <DropdownMenuItem onClick={() => void baixarGuia()} disabled={gerandoGuia || roteirosDoGuia.length === 0}
                title={roteirosDoGuia.length === 0
                  ? "Escreva pelo menos um roteiro deste mês pra gerar o guia."
                  : `Baixa o guia em PDF com ${roteirosDoGuia.length} ${roteirosDoGuia.length === 1 ? "vídeo" : "vídeos"}: um por página, com cenas e direção.`}>
                {gerandoGuia ? <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" /> : <FileDown className="h-3.5 w-3.5 mr-2" />}
                Guia de gravação (PDF)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {pasta.crmId && <PreviaWhatsApp semBotao abrirSinal={previaSinal} obterUrl={() => linkDoCliente(pasta.crmId!)} />}
        </div>
      </div>

      {/* O MESMO RESUMO DA FICHA (v4, ciclo 4): próxima gravação com escada,
          três números e histórico com prontidão. Clicar num dia do histórico
          abre o modo dia. */}
      <ResumoCaptacaoCliente
        captures={todasCaps}
        scripts={todosScripts}
        envios={pasta.crmId ? enviosTodos : envios}
        clientName={pasta.nome}
        aoAbrirDia={aoAbrirDia}
        maxHistorico={6}
        historicoForaDoMes={month}
      />

      {/* Revisões do cliente: link aberto, o que voltou e o botão de confirmar. */}
      <PainelAprovacoes month={month} crmClientId={pasta.crmId} clientName={pasta.nome} />

      {/* ROTEIROS E GRAVAÇÕES NUMA LISTA SÓ, POR DIA (Walter, 19/10/2026;
          mockup aprovado). Antes eram duas seções: "Roteiros de outubro" só
          com os roteiros sem dia e "Captações de outubro" com os roteiros de
          cada dia escondidos dentro da captação fechada. A tela dizia "Nenhum
          roteiro" em cima de uma gravação com roteiros. Agora cada roteiro
          mora num dia ou em "Sem dia ainda", e cada bloco abre e fecha. */}
      {(() => {
        const soltos = ordenados.filter((s) => !s.capture_id);
        const hojeIso = hojeBR();
        const mostrarSemDia = soltos.length > 0 || caps.length === 0;
        const Selo = ({ topo, base, neutro }: { topo: string; base: string; neutro?: boolean }) => (
          <span className={cn("grid w-11 shrink-0 place-items-center rounded-xl py-1 leading-none",
            neutro ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary")}>
            <span className="text-[17px] font-display font-extrabold">{topo}</span>
            <span className="text-[11px] font-body font-bold uppercase">{base}</span>
          </span>
        );
        const Alternar = ({ n }: { n: number }) => (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11.5px] font-body font-bold text-muted-foreground">
            {n} {n === 1 ? "roteiro" : "roteiros"}
            <span className="group-open/bloco:hidden">· ver</span>
            <span className="hidden group-open/bloco:inline">· fechar</span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open/bloco:rotate-180" />
          </span>
        );
        return (
      <div>
        <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm font-display font-bold text-foreground mb-2">
          <span className="inline-flex items-center gap-1.5"><Video className="h-4 w-4 text-primary" /> {monthLabel(month)}: roteiros e gravações</span>
          {scripts.length > 0 && (
            <span className="text-[12px] font-body font-semibold text-muted-foreground">({gravados}/{scripts.length} gravados)</span>
          )}
        </h3>
        <div className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
          {mostrarSemDia && (
            <details open className="group/bloco">
              <summary className="flex items-center gap-3 px-4 py-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-muted/30 transition-colors">
                <Selo topo="?" base="sem dia" neutro />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-body font-bold text-foreground">Sem dia ainda</span>
                  <span className="block text-[12px] font-body text-muted-foreground">
                    {soltos.length > 0
                      ? (caps.length > 0 ? "Roteiros prontos esperando data. Arraste pra um dia de gravação." : "Roteiros prontos esperando data. Marque a captação pra ligar a um dia.")
                      : `Nenhum roteiro nem gravação em ${monthLabel(month).toLowerCase()}. Escreva um roteiro${ext ? ", puxe os reels do cronograma" : ""} ou marque a captação.`}
                  </span>
                </span>
                <Alternar n={soltos.length} />
              </summary>
              <div className="px-4 pb-3 sm:pl-[72px]">
                {soltos.length > 0 && (
                  <DndRoteiros onBeforeCapture={() => flushSync(() => setArrastandoRoteiro(true))} onDragEnd={aoArrastarRoteiro}>
                    <DropRoteiros droppableId="roteiros">
                      {(drop) => (
                        <div ref={drop.innerRef} {...drop.droppableProps} className="rounded-xl border border-border/70 divide-y divide-border/60 overflow-hidden">
                          {soltos.map((s, i) => (
                            <DragRoteiro key={s.id} draggableId={s.id} index={i}>
                              {(drag, snap) => (
                                <div ref={drag.innerRef} {...drag.draggableProps}
                                  className={cn("bg-card", snap.isDragging && "shadow-lg ring-2 ring-primary/40 rounded-xl")}>
                                  <RoteiroLinha script={s} indice={i} onOpen={() => setVerId(s.id)}
                                    onExcluir={() => delScript.mutate(s.id, { onSuccess: () => toast.success("Roteiro excluído.") })}
                                    handleProps={drag.dragHandleProps ?? undefined} />
                                </div>
                              )}
                            </DragRoteiro>
                          ))}
                          {drop.placeholder}
                        </div>
                      )}
                    </DropRoteiros>
                    {/* Alvos pra soltar: aparecem só enquanto arrasta, um por dia de gravação. */}
                    {caps.length > 0 && (
                      <div className={cn("transition-all mt-2", arrastandoRoteiro ? "opacity-100" : "hidden")}>
                        <p className="text-[11px] font-body font-semibold text-muted-foreground mb-1.5">Solte num dia de gravação:</p>
                        <div className="flex flex-wrap gap-2">
                          {caps.filter((c) => c.status !== "cancelada").map((c) => (
                            <DropRoteiros key={c.id} droppableId={"cap:" + c.id}>
                              {(dz, st) => (
                                <div ref={dz.innerRef} {...dz.droppableProps}
                                  className={cn("min-w-[130px] rounded-xl border-2 border-dashed px-3 py-2.5 text-center text-[13px] font-display font-bold transition-colors",
                                    st.isDraggingOver ? "border-primary bg-primary/10 text-primary" : "border-border bg-muted/30 text-foreground")}>
                                  <Video className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />
                                  {diaMes(c.capture_date)}{c.capture_time ? " · " + c.capture_time.slice(0, 5) : ""}
                                  <div className="hidden">{dz.placeholder}</div>
                                </div>
                              )}
                            </DropRoteiros>
                          ))}
                        </div>
                      </div>
                    )}
                  </DndRoteiros>
                )}
                <button type="button" onClick={() => { setEditando(null); setCapturaAlvo(null); setEditorOpen(true); }}
                  className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-body font-bold text-primary hover:underline">
                  <Plus className="h-3.5 w-3.5" /> roteiro sem dia
                </button>
              </div>
            </details>
          )}

          {caps.map((c) => {
            /* PRONTIDÃO NO LUGAR DE "PENDENTE" (Captação v4, ciclo 1): a linha
               diz o degrau e o que falta, sem precisar abrir. Dia que ainda vai
               acontecer nasce aberto; dia gravado nasce fechado. */
            const p = prontidaoDa(c, scripts, envios);
            const doDia = scripts.filter((s) => s.capture_id === c.id);
            const aberta = c.status !== "concluida" && c.status !== "cancelada" && c.capture_date >= hojeIso;
            const [, mm, dd] = c.capture_date.split("-");
            const mesCurto = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(mm) - 1] ?? "";
            /* STATUS DO DIA NUMA LINHA (Gabriela, 07/12/2026): dia da semana,
               horário e "hoje/amanhã" em cima; o degrau e o que falta embaixo;
               a barra de gravados à direita. Antes o degrau aparecia duas vezes
               e o "Pendente" do cartão de dentro dizia uma terceira coisa. */
            const gravadosDia = doDia.filter((s) => s.done).length;
            const diasAte = Math.round((parseDateOnly(c.capture_date).getTime() - parseDateOnly(hojeIso).getTime()) / 86_400_000);
            const quando = diasAte === 0 ? "hoje" : diasAte === 1 ? "amanhã" : diasAte === -1 ? "ontem" : null;
            const semana = parseDateOnly(c.capture_date).toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
            const tituloDia = [semana.charAt(0).toUpperCase() + semana.slice(1), c.capture_time ? c.capture_time.slice(0, 5) : null, quando, c.location].filter(Boolean).join(" · ");
            return (
              <details key={c.id} open={aberta} className="group/bloco">
                <summary className="flex items-center gap-3 px-3 sm:px-4 py-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-muted/30 transition-colors">
                  <Selo topo={dd} base={mesCurto} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-display font-bold text-foreground truncate">{tituloDia}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 min-w-0">
                      <SeloProntidao p={p} className="shrink-0" />
                      <LinhaProntidao p={p} />
                    </span>
                  </span>
                  {doDia.length > 0 && (
                    <span className="hidden sm:block w-28 shrink-0">
                      <span className="block h-1.5 rounded-full bg-muted overflow-hidden">
                        <span className="block h-full rounded-full bg-[hsl(var(--cria-verde))] transition-all" style={{ width: `${(gravadosDia / doDia.length) * 100}%` }} />
                      </span>
                      <span className="mt-1 block text-[0.6875rem] font-body font-semibold text-muted-foreground">{gravadosDia} de {doDia.length} gravados</span>
                    </span>
                  )}
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open/bloco:rotate-180" aria-label="Abrir ou fechar o dia" />
                </summary>
                <div className="border-t border-border">{renderCapture(c, {
                  roteiros: doDia,
                  acoes: {
                    adicionar: () => { setEditando(null); setCapturaAlvo(c); setEditorOpen(true); },
                    editar: (s) => { setEditando(s); setCapturaAlvo(c); setEditorOpen(true); },
                    excluir: (s) => delScript.mutate(s.id, { onSuccess: () => toast.success("Roteiro excluído.") }),
                    toggleGravado: (s) => updScript.mutate({ id: s.id, patch: { done: !s.done } }),
                    reordenar: (ids) => reorderScripts.mutate(ids),
                    teleprompter: (s) => onPrompter(s.title?.trim() || pasta.nome, cenasDe(s).length > 0 ? cenasParaTexto(cenasDe(s)) : (s.content || "")),
                    salvando: addScript.isPending,
                  },
                })}</div>
              </details>
            );
          })}
        </div>
      </div>
        );
      })()}

      {/* Tomadas padrão DESTE cliente (só cliente do CRM). */}
      {onSaveClientShots && (
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button type="button" onClick={() => setTomadasOpen((o) => !o)}
            className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-muted/30 transition-colors">
            <Clapperboard className="h-4 w-4 text-primary shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="text-sm font-display font-bold text-foreground">Tomadas padrão deste cliente</span>
              <p className="text-[11px] font-body text-muted-foreground">
                O combo que você sempre grava pra ele. Quando existe, o Usar tomadas padrão usa esta lista em vez da geral.
              </p>
            </div>
            {clientShots.length > 0 && (
              <span className="text-[12px] font-body font-bold text-muted-foreground tabular-nums shrink-0">{clientShots.length}</span>
            )}
            <ChevronDown className={cn("h-4 w-4 text-muted-foreground shrink-0 transition-transform", tomadasOpen && "rotate-180")} />
          </button>
          {tomadasOpen && (
            <div className="px-4 pb-4 border-t border-border">
              <ChipEditor items={clientShots} onSave={onSaveClientShots} saving={savingClientShots}
                placeholder="Ex.: 2 Reels"
                emptyText="Sem lista própria: este cliente usa as tomadas padrão gerais."
                removeLabel={(s) => `Remover ${s}`} />
            </div>
          )}
        </div>
      )}

      {editorOpen && (
        <RoteiroEditor
          open
          onOpenChange={(o) => { if (!o) { setEditorOpen(false); setEditando(null); setCapturaAlvo(null); } }}
          inicial={editando}
          salvando={addScript.isPending || updScript.isPending}
          sugerirIA={cenasIA.sugerir}
          dentroDoDia={!!capturaAlvo}
          onSalvar={salvarRoteiro} />
      )}
      {importOpen && ext && (
        <ImportarReelsDialog open onOpenChange={(o) => { if (!o) setImportOpen(false); }}
          externalClientId={ext.id}
          jaImportados={new Set(scripts.map((s) => s.source_post_id).filter(Boolean) as string[])}
          titulosImportados={new Set(scripts.map((s) => (s.title ?? "").trim().toLowerCase()).filter(Boolean))}
          gravacoes={gravacoesFuturas}
          onImportar={async (r, destino) => {
            const cap = await capDoDestino(destino);
            if (destino.tipo !== "nenhum" && !cap) return;
            const pos = cap ? proximaPosicao(cap.id) : scripts.length;
            await addScript.mutateAsync({
              crm_client_id: pasta.crmId, client_name: pasta.crmId ? null : pasta.nome,
              month: cap ? cap.capture_date.slice(0, 7) : month, title: r.title || "Reels", content: r.script,
              source: "reel", source_post_id: r.postId,
              // A referência do item/post vem junto: é a mesma coisa que a
              // social mídia colaria de novo aqui na mão.
              reference_url: r.reference_url,
              format: "reels",
              scenes: r.scenes,
              // Com destino, o roteiro já nasce dentro do dia (data e local da gravação).
              ...(cap ? { capture_id: cap.id, record_date: cap.capture_date, location: cap.location ?? null, position: pos } : { position: pos }),
            });
          }} />
      )}
      {verId && (() => {
        const s = scripts.find((x) => x.id === verId);
        if (!s) return null;
        return (
          <RoteiroVerDialog script={s}
            onOpenChange={(o) => { if (!o) setVerId(null); }}
            onRename={(t) => updScript.mutate({ id: s.id, patch: { title: t } })}
            onToggleDone={() => updScript.mutate({ id: s.id, patch: { done: !s.done } })}
            onEditar={() => { setEditando(s); setEditorOpen(true); }}
            onExcluir={async () => { if (await confirmar({ titulo: "Excluir este roteiro?" })) { delScript.mutate(s.id); setVerId(null); } }}
            onPrompter={() => onPrompter(s.title?.trim() || pasta.nome, cenasDe(s).length > 0 ? cenasParaTexto(cenasDe(s)) : (s.content || ""))}
            onVirarPost={ext && s.done && !s.source_post_id ? () => virarPost(s) : null}
            onVerPost={s.source_post_id && pasta.crmId ? () => navigate(`/socialmidia/clientes/${pasta.crmId}/posts`) : null}
            converting={toPost.isPending} />
        );
      })()}
      {marcarOpen && (
        <MarcarCaptacaoDialog open dataInicial={marcarData} horaInicial={horaDeCostume ?? null} onOpenChange={(o) => { if (!o) { setMarcarOpen(false); setMarcarData(null); } }}
          salvando={addingCapture}
          onSalvar={async (date, time) => {
            await addCapture({ capture_date: date, capture_time: time, location: null, crm_client_id: pasta.crmId, client_name: pasta.crmId ? null : pasta.nome });
            setMarcarOpen(false);
          }} />
      )}
    </div>
  );
}

// ── Card do roteiro estilo Drive: miniatura do texto + título ─────────────────
// Uma linha da ordem de gravação: número, título, e os sinais que dizem se o
// roteiro está PRONTO pra gravar (cenas, referência, data). É o que faltava:
// olhar a lista e saber o que ainda precisa de trabalho.
function RoteiroLinha({ script, indice, onOpen, onExcluir, handleProps, icone = "file" }: {
  script: CaptureScript; indice: number; onOpen: () => void;
  /** Excluir na PRÓPRIA linha: antes só existia dentro do modal e ninguém achava. */
  onExcluir?: () => void;
  handleProps?: DraggableProvidedDragHandleProps;
  icone?: "file" | "video";
}) {
  const Icone = icone === "video" ? Video : FileText;
  const cenas = cenasDe(script);
  const nCenas = cenas.length;
  const previa = (cenas[0]?.fala || script.content || "").replace(/\s+/g, " ").trim();
  return (
    <div className="flex items-start gap-2.5 p-3">
      {handleProps && (
        <span {...handleProps} className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground/50 hover:text-foreground cursor-grab active:cursor-grabbing" aria-label="Mudar a ordem de gravação">
          <GripVertical className="h-4 w-4" />
        </span>
      )}
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-1.5 flex-wrap">
          {indice >= 0 && (
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-display font-extrabold text-primary">{indice + 1}</span>
          )}
          <Icone className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="text-[13px] font-display font-bold text-foreground truncate">
            {script.title?.trim() || `Roteiro ${indice + 1}`}
          </span>
          {script.done
            ? <span className="shrink-0 text-[11px] font-body font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700">GRAVADO</span>
            : <span className="shrink-0 text-[11px] font-body font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700">A GRAVAR</span>}
        </div>
        {previa && <p className="mt-1 text-[12px] font-body text-muted-foreground line-clamp-2 leading-relaxed">{previa}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {nCenas > 0 && (
            <span className="text-[11px] font-body font-semibold px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground">
              {nCenas} {nCenas === 1 ? "cena" : "cenas"}
            </span>
          )}
          {script.format && (
            <span className="text-[11px] font-body font-semibold px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground capitalize">{script.format}</span>
          )}
          {script.record_date && (
            <span className="text-[11px] font-body font-semibold px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground">
              {diaMes(script.record_date)}
            </span>
          )}
          <ListaReferencias valor={script.reference_url} compacto />
        </div>
      </button>
      {onExcluir && (
        <button type="button" aria-label="Excluir roteiro" title="Excluir roteiro"
          onClick={async (e) => {
            e.stopPropagation();
            const ok = await confirmar({
              titulo: "Excluir este roteiro?",
              descricao: `"${script.title?.trim() || "Roteiro"}" some da pasta deste mês. Não dá pra desfazer.`,
              acao: "Excluir",
            });
            if (ok) onExcluir();
          }}
          className="grid h-11 w-11 -mr-1.5 -mt-1 shrink-0 place-items-center rounded-lg text-muted-foreground/50 hover:text-destructive hover:bg-destructive/5 transition-colors">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function RoteiroMiniCard({ script, indice, onOpen, icone = "file" }: {
  script: Pick<CaptureScript, "title" | "content" | "done">; indice: number; onOpen: () => void;
  icone?: "file" | "video";
}) {
  const Icone = icone === "video" ? Video : FileText;
  return (
    <button type="button" onClick={onOpen}
      className="group rounded-xl border border-border bg-card overflow-hidden text-left hover:border-primary/40 hover:shadow-warm-sm transition-all">
      {/* A "miniatura": as primeiras linhas do texto em letra mínima, como no Drive. */}
      <div className="h-24 bg-background px-3 py-2.5 overflow-hidden border-b border-border/60">
        <p className="text-[11px] leading-snug text-muted-foreground/80 whitespace-pre-wrap break-words">{script.content.slice(0, 300)}</p>
      </div>
      <div className="flex items-center gap-1.5 px-2.5 py-2">
        <Icone className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="min-w-0 flex-1 truncate text-[12px] font-body font-semibold text-foreground">
          {script.title.trim() || `Roteiro ${indice + 1}`}
        </span>
        {script.done
          ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--cria-verde))]" />
          : <Clock className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />}
      </div>
    </button>
  );
}

// ── Modal do roteiro: título renomeável + texto inteiro + todas as ações ──────
function RoteiroVerDialog({ script, onOpenChange, onRename, onToggleDone, onEditar, onExcluir, onPrompter, onVirarPost, onVerPost, converting }: {
  script: CaptureScript;
  onOpenChange: (o: boolean) => void;
  // Sem onRename/onToggleDone/onExcluir (roteiro de captação): o título vira
  // texto fixo, o status é só leitura e o excluir some.
  onRename?: (titulo: string) => void;
  onToggleDone?: () => void;
  onEditar: () => void;
  onExcluir?: () => void;
  onPrompter: () => void;
  onVirarPost: (() => void) | null;
  onVerPost: (() => void) | null;
  converting: boolean;
}) {
  const [titulo, setTitulo] = useState(script.title);
  const [copied, setCopied] = useState(false);
  const texto = script.content.trim();
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopied(true);
      toast.success("Roteiro copiado");
      setTimeout(() => setCopied(false), 1600);
    } catch { toast.error("Não consegui copiar. Copie manualmente."); }
  };
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg sm:max-h-[85vh] flex flex-col">
        {/* Título renomeável direto aqui (salva ao sair do campo). */}
        <div className="flex items-center gap-2 pr-8">
          <FileText className="h-4 w-4 text-primary shrink-0" />
          {onRename ? (
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)}
              onBlur={() => { const t = titulo.trim(); if (t !== script.title.trim()) onRename(t); }}
              placeholder="Nome do roteiro" className="rounded-xl h-9 font-display font-bold" />
          ) : (
            <span className="min-w-0 flex-1 truncate text-sm font-display font-bold text-foreground">{script.title}</span>
          )}
          <button type="button" onClick={onToggleDone} disabled={!onToggleDone}
            className={cn("shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-body font-bold transition-colors",
              script.done
                ? "bg-[hsl(var(--cria-verde)/0.12)] text-[hsl(var(--cria-verde))]"
                : "bg-muted text-muted-foreground",
              onToggleDone && !script.done && "hover:text-foreground")}>
            {script.done ? <><CheckCircle2 className="h-3 w-3" /> Gravado</> : <><Clock className="h-3 w-3" /> A gravar</>}
          </button>
        </div>
        {script.source === "reel" && (
          <p className="-mt-1 inline-flex items-center gap-1 text-[11px] font-body font-bold text-primary"><Film className="h-3 w-3" /> importado do Cria Post</p>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-border bg-muted/20 p-3.5">
          <p className="text-[13.5px] font-body text-foreground whitespace-pre-wrap break-words leading-relaxed">{texto}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" onClick={onPrompter} className="rounded-xl h-9"
            title="Abre este roteiro em tela cheia pro cliente ler enquanto você grava.">
            <Play className="h-3.5 w-3.5 mr-1.5" /> Teleprompter
          </Button>
          <Button size="sm" variant="outline" onClick={copiar} className="rounded-xl h-9">
            {copied ? <><Check className="h-3.5 w-3.5 mr-1.5" /> Copiado</> : <><Copy className="h-3.5 w-3.5 mr-1.5" /> Copiar</>}
          </Button>
          <Button size="sm" variant="ghost" onClick={onEditar} className="rounded-xl h-9">
            <Pencil className="h-3.5 w-3.5 mr-1.5" /> Editar
          </Button>
          {onVerPost ? (
            <button type="button" onClick={onVerPost} className="inline-flex items-center gap-1 text-[12px] font-body font-semibold text-primary">
              <Check className="h-3.5 w-3.5" /> Tem post
            </button>
          ) : onVirarPost ? (
            <Button size="sm" variant="outline" onClick={onVirarPost} disabled={converting} className="rounded-xl h-9">
              {converting ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Send className="h-3.5 w-3.5 mr-1.5" />} Virar post
            </Button>
          ) : !script.done ? (
            // Sem check de gravado não vira post: diz o caminho em vez de sumir.
            <span className="text-[12px] font-body text-muted-foreground">Marque ✅ gravado pra virar post</span>
          ) : null}
          {onExcluir && (
            <button type="button" onClick={onExcluir}
              className="ml-auto grid h-11 w-11 place-items-center rounded-lg text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-colors"
              aria-label="Excluir roteiro">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Novo/editar roteiro ────────────────────────────────────────────────────────
function RoteiroDialog({ open, onOpenChange, editando, semTitulo, inicialTitulo, inicialTexto, salvando, onSalvar }: {
  open: boolean; onOpenChange: (o: boolean) => void;
  editando: boolean;
  // Roteiro de captação não tem título (o card mostra a data da captação).
  semTitulo?: boolean;
  inicialTitulo: string; inicialTexto: string;
  salvando: boolean; onSalvar: (titulo: string, texto: string) => Promise<unknown>;
}) {
  const [titulo, setTitulo] = useState(inicialTitulo);
  const [texto, setTexto] = useState(inicialTexto);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle className="font-display">{editando ? "Editar roteiro" : "Novo roteiro"}</DialogTitle></DialogHeader>
        {!semTitulo && (
          <Input value={titulo} onChange={(e) => setTitulo(e.target.value)}
            placeholder="Título (ex.: Reels dos bastidores)" className="rounded-xl" />
        )}
        <Textarea rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus={!editando}
          placeholder="O que vai ser falado ou gravado…" className="rounded-xl text-sm" />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => onSalvar(titulo.trim(), texto.trim())} disabled={salvando || !texto.trim()}>
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar roteiro"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Importar roteiros dos reels pra gravar ───────────────────────────────────
// Walter, 01/10/2026: o fluxo é Cronograma (cliente aprova a ideia) > vira post
// "Em produção" no Cria Post > é AÍ que se grava. O "Aprovado" do kanban só vem
// depois do vídeo gravado, então filtrar por ele deixava a lista vazia justo na
// hora de gravar. A fonte agora é o item de Reels APROVADO no cronograma do
// cliente; o post do Cria Post (quando existe) só diz em que pé está.
// No cronograma o roteiro falado fica na COPY e a DESCRIÇÃO é a orientação de
// gravação: a orientação entra como [direção] (aparece no prompter, não é lida).
type ItemCronoReels = {
  id: string; title: string | null; copy: string | null; description: string | null;
  type: string | null; ref_url: string | null; converted_post_id: string | null;
  cronogramas: { title: string | null; status: string | null } | null;
};
export type ReelParaImportar = { postId: string | null; title: string; script: string; reference_url: string | null; scenes: CaptureScene[] };
/* PRA ONDE VAI O ROTEIRO IMPORTADO (Gabriela, 07/12/2026: importava tudo sem
   data e depois tinha que abrir roteiro por roteiro pra escolher o dia). Uma
   gravação que já existe, uma data nova (nasce a gravação) ou sem data. */
export type DestinoImport = { tipo: "cap"; id: string } | { tipo: "nova"; data: string; hora: string | null } | { tipo: "nenhum" };

/* Copy do cronograma vira CENAS do roteiro estruturado: quebra em "Cena N",
   rótulos soltos ("Gancho", "CTA") saem, e a descrição vira a direção da
   primeira cena. Assim o editor e o prompter mostram tudo no lugar certo. */
function copyParaCenas(fala: string | null, direcao: string | null): CaptureScene[] {
  const cenas: CaptureScene[] = [];
  let atual: string[] = [];
  const fecha = () => { const t = atual.join("\n").trim(); if (t) cenas.push({ fala: t, direcao: "" }); atual = []; };
  for (const l of (fala ?? "").split("\n")) {
    if (/^\s*cena\s*\d+\s*:?\s*$/i.test(l)) { fecha(); continue; }
    if (/^\s*(gancho|hook|cta|chamada|desenvolvimento|fechamento)\s*:?\s*$/i.test(l)) continue;
    atual.push(l);
  }
  fecha();
  const dir = (direcao ?? "").split("\n").map((l) => l.trim()).filter(Boolean).join(" · ");
  if (dir) { if (cenas.length) cenas[0] = { ...cenas[0], direcao: dir }; else cenas.push({ fala: "", direcao: dir }); }
  return cenas;
}

/* "Gancho", "CTA" sozinhos na linha viram cabeçalho no prompter (não são lidos). */
function roteiroFalado(fala: string | null, direcao: string | null): string {
  const corpo = (fala ?? "").split("\n")
    .map((l) => (/^\s*(gancho|hook|cta|chamada|desenvolvimento|fechamento)\s*:?\s*$/i.test(l) ? "# " + l.trim().replace(/:$/, "") : l))
    .join("\n").trim();
  const dir = (direcao ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => "[" + l.replace(/[[\]]/g, "") + "]").join("\n");
  return [dir, corpo].filter(Boolean).join("\n\n");
}

function ImportarReelsDialog({ open, onOpenChange, externalClientId, jaImportados, titulosImportados, onImportar, gravacoes }: {
  open: boolean; onOpenChange: (o: boolean) => void;
  externalClientId: string;
  jaImportados: Set<string>;
  /** Item do cronograma que ainda não virou post não tem id de post: confere pelo título. */
  titulosImportados: Set<string>;
  onImportar: (r: ReelParaImportar, destino: DestinoImport) => Promise<unknown>;
  /** Gravações marcadas deste cliente, de hoje em diante, da mais perto pra mais longe. */
  gravacoes: { id: string; rotulo: string }[];
}) {
  const { posts } = useExternalPosts(externalClientId);
  const [busy, setBusy] = useState<string | null>(null);
  // Já importados nesta abertura: o botão vira "Importado" na hora, sem esperar o refetch.
  const [feitosAgora, setFeitosAgora] = useState<Set<string>>(new Set());
  /* Destino padrão = a próxima gravação marcada, que é onde quase sempre os
     reels aprovados vão parar. Sem gravação marcada, começa em "data nova". */
  const [destTipo, setDestTipo] = useState<string>(() => (gravacoes[0] ? "cap:" + gravacoes[0].id : "nova"));
  const [novaData, setNovaData] = useState("");
  const [novaHora, setNovaHora] = useState("");
  const destino: DestinoImport | null = destTipo === "nenhum" ? { tipo: "nenhum" }
    : destTipo === "nova" ? (novaData ? { tipo: "nova", data: novaData, hora: novaHora || null } : null)
    : { tipo: "cap", id: destTipo.slice(4) };
  const rotuloDestino = destTipo === "nenhum" ? "sem data"
    : destTipo === "nova" ? (novaData ? `a gravação de ${diaMes(novaData)}` : "")
    : `a gravação de ${gravacoes.find((g) => "cap:" + g.id === destTipo)?.rotulo ?? ""}`;
  const { data: itens = [], isLoading } = useQuery<ItemCronoReels[]>({
    queryKey: ["captacao-reels-cronograma", externalClientId],
    enabled: open && !!externalClientId,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await (supabase.from as unknown as (t: string) => ReturnType<typeof supabase.from>)("cronograma_items")
        .select("id, title, copy, description, type, ref_url, converted_post_id, sort_order, cronogramas!inner(title, status, external_client_id, created_at)")
        .eq("cronogramas.external_client_id", externalClientId)
        .eq("approval_status", "aprovado")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as ItemCronoReels[];
    },
  });
  const postPorId = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts]);

  type Linha = { key: string; titulo: string; texto: string; postId: string | null; ref: string | null; selo: string; origem: string; cenas: CaptureScene[] };
  const { prontos, semRoteiro } = useMemo(() => {
    const linhas: Linha[] = [];
    const ligados = new Set<string>();
    for (const it of itens) {
      if (!(it.type ?? "").toLowerCase().includes("reels")) continue;
      if (it.cronogramas?.status === "arquivado") continue;
      const post = it.converted_post_id ? postPorId.get(it.converted_post_id) : undefined;
      if (it.converted_post_id) ligados.add(it.converted_post_id);
      if (post?.approval_status === "postado") continue; // já foi ao ar, não tem o que gravar
      // Se o post existe, a copy dele (caption) é a versão mais nova do roteiro.
      const falaCopy = post?.caption?.trim() ? post.caption : it.copy;
      const texto = roteiroFalado(falaCopy, it.description);
      const cenas = (falaCopy ?? "").trim() ? copyParaCenas(falaCopy, it.description) : [];
      linhas.push({
        key: "i" + it.id, titulo: it.title || post?.title || "Reels", texto,
        postId: post?.id ?? it.converted_post_id ?? null,
        ref: parseRefLinks(it.ref_url)[0] ?? post?.reference_url ?? null,
        selo: post ? (ROTULO_APROVACAO[post.approval_status ?? "pendente"] ?? "") : "ainda não virou post",
        origem: it.cronogramas?.title || "Cronograma", cenas,
      });
    }
    // Reels criado direto no Cria Post (sem cronograma) e em produção também é gravável.
    for (const p of posts) {
      if (p.format !== "reels" || p.approval_status !== "em_producao" || ligados.has(p.id)) continue;
      const fala = [p.hook?.trim() ? "**" + p.hook.trim() + "**" : "", (p.script ?? "").trim()].filter(Boolean).join("\n\n");
      linhas.push({ key: "p" + p.id, titulo: p.title || "Reels", texto: fala, postId: p.id, ref: p.reference_url ?? null, selo: ROTULO_APROVACAO.em_producao, origem: "Direto no Cria Post", cenas: fala ? [{ fala: fala.replace(/\*\*/g, ""), direcao: "" }] : [] });
    }
    return { prontos: linhas.filter((l) => l.texto.trim()), semRoteiro: linhas.filter((l) => !l.texto.trim()) };
  }, [itens, posts, postPorId]);

  const jaFeito = (l: Linha) => feitosAgora.has(l.key) || (!!l.postId && jaImportados.has(l.postId)) || titulosImportados.has(l.titulo.trim().toLowerCase());
  const importarUm = async (l: Linha) => {
    if (!destino) { toast.error("Escolha o dia da data nova."); return false; }
    await onImportar({ postId: l.postId, title: l.titulo, script: l.cenas.length ? cenasParaTexto(l.cenas) : l.texto, reference_url: l.ref, scenes: l.cenas }, destino);
    setFeitosAgora((f) => new Set(f).add(l.key));
    return true;
  };
  const importar = async (l: Linha) => {
    setBusy(l.key);
    try {
      if (await importarUm(l)) toast.success(destino?.tipo === "nenhum" ? "Roteiro importado pra pasta, sem data." : `Roteiro importado pra ${rotuloDestino}.`);
    } finally { setBusy(null); }
  };
  const faltam = prontos.filter((l) => !jaFeito(l));
  // Todos de uma vez, em ordem, pro mesmo destino (um por vez: a data nova nasce uma vez só).
  const importarTodos = async () => {
    if (!destino) { toast.error("Escolha o dia da data nova."); return; }
    setBusy("todos");
    let n = 0;
    try {
      for (const l of faltam) { if (await importarUm(l)) n++; }
    } finally { setBusy(null); }
    if (n > 0) toast.success(`${n} ${n === 1 ? "roteiro importado" : "roteiros importados"} pra ${rotuloDestino}.`);
  };
  const grupos = useMemo(() => {
    const m = new Map<string, Linha[]>();
    for (const l of prontos) m.set(l.origem, [...(m.get(l.origem) ?? []), l]);
    return [...m.entries()];
  }, [prontos]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg sm:max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display">Puxar reels do cronograma</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground font-body -mt-1">
          Os reels que o cliente aprovou no Cronograma. Importar traz o roteiro pronto pro teleprompter, já no dia da gravação; a descrição entra como orientação de gravação, que aparece mas não é lida.
        </p>
        {isLoading ? (
          <div className="py-6 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : prontos.length + semRoteiro.length === 0 ? (
          <p className="text-sm font-body text-foreground py-6 text-center">Nenhum reels aprovado no cronograma deste cliente ainda.</p>
        ) : (
          <div className="space-y-4">
            {/* PRA QUAL GRAVAÇÃO (Gabriela, 07/12/2026). Vale pro "Importar
                todos" e pro "Importar" de cada linha: trocar o destino entre um
                e outro é como se escolhe roteiro por roteiro. */}
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-2">
              <label className="block text-[12px] font-body font-bold text-foreground" htmlFor="destino-import">Mandar pra</label>
              <select id="destino-import" value={destTipo} onChange={(e) => setDestTipo(e.target.value)}
                className="w-full h-10 rounded-xl border border-border bg-card px-3 text-sm font-body text-foreground outline-none focus:border-primary/50">
                {gravacoes.map((g, i) => (
                  <option key={g.id} value={"cap:" + g.id}>Gravação de {g.rotulo}{i === 0 ? " (a próxima)" : ""}</option>
                ))}
                <option value="nova">Uma data nova...</option>
                <option value="nenhum">Sem data (escolho depois)</option>
              </select>
              {destTipo === "nova" && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11.5px] font-body text-muted-foreground">Dia
                    <Input type="date" min={hojeBR()} value={novaData} onChange={(e) => setNovaData(e.target.value)} className="mt-1 h-10 rounded-xl" />
                  </label>
                  <label className="text-[11.5px] font-body text-muted-foreground">Horário (opcional)
                    <Input type="time" value={novaHora} onChange={(e) => setNovaHora(e.target.value)} className="mt-1 h-10 rounded-xl" />
                  </label>
                  <p className="col-span-2 text-[11.5px] font-body text-muted-foreground">Nasce uma gravação deste cliente nesse dia, uma vez só, e os roteiros entram nela.</p>
                </div>
              )}
              {faltam.length > 1 && (
                <Button size="sm" onClick={() => void importarTodos()} disabled={!destino || !!busy} className="w-full rounded-xl h-9">
                  {busy === "todos" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><Download className="h-3.5 w-3.5 mr-1.5" /> Importar os {faltam.length}</>}
                </Button>
              )}
            </div>
            {grupos.map(([origem, linhas]) => (
              <div key={origem} className="space-y-2">
                <p className="text-[11px] font-body font-bold uppercase tracking-wide text-muted-foreground">{origem}</p>
                {linhas.map((l) => {
                  const feito = jaFeito(l);
                  return (
                    <div key={l.key} className="rounded-xl border border-border p-3">
                      <div className="flex items-center gap-2">
                        <p className="min-w-0 flex-1 text-[13px] font-body font-semibold text-foreground truncate">{l.titulo}</p>
                        <Button size="sm" variant={feito ? "ghost" : "outline"} disabled={!!feito || !!busy || !destino}
                          onClick={() => importar(l)} className="rounded-lg h-8 shrink-0">
                          {feito ? <><Check className="h-3.5 w-3.5 mr-1" /> Importado</>
                            : busy === l.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : <><Download className="h-3.5 w-3.5 mr-1" /> Importar</>}
                        </Button>
                      </div>
                      {l.selo && <p className="mt-0.5 text-[11px] font-body text-muted-foreground">{l.selo}</p>}
                      <p className="mt-1 text-[12px] font-body text-muted-foreground line-clamp-2 whitespace-pre-wrap">{l.texto.replace(/\*\*/g, "").replace(/^# /gm, "")}</p>
                    </div>
                  );
                })}
              </div>
            ))}
            {semRoteiro.map((l) => (
              <div key={l.key} className="rounded-xl border border-dashed border-border p-3 opacity-60">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 text-[13px] font-body font-semibold text-foreground truncate">{l.titulo}</p>
                  <span className="text-[11px] font-body text-muted-foreground shrink-0">sem roteiro</span>
                </div>
                <p className="mt-1 text-[12px] font-body text-muted-foreground">Escreva a copy no cronograma (ou o roteiro no post) e ele aparece aqui pra importar.</p>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Marcar captação direto da pasta (cai na Agenda também) ────────────────────
function MarcarCaptacaoDialog({ open, onOpenChange, salvando, onSalvar, dataInicial, horaInicial }: {
  open: boolean; onOpenChange: (o: boolean) => void;
  salvando: boolean; onSalvar: (date: string, time: string | null) => Promise<unknown>;
  /** Dia sugerido (do hábito do cliente) quando o pedido vem da home. */
  dataInicial?: string | null;
  /** Walter, 29/12/2026: o horário de costume do cliente já vem preenchido. A
      tela sabia o hábito ("costuma gravar às 10h") e fazia digitar de novo. */
  horaInicial?: string | null;
}) {
  const [data, setData] = useState(dataInicial || hojeBR());
  const [hora, setHora] = useState(horaInicial || "");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle className="font-display">Marcar captação</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground font-body -mt-1">A captação entra aqui e na Agenda.</p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[12px] font-body font-semibold text-muted-foreground">Dia</label>
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} className="rounded-xl mt-1" />
          </div>
          <div>
            <label className="text-[12px] font-body font-semibold text-muted-foreground">Hora (opcional)</label>
            <Input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="rounded-xl mt-1" />
          </div>
        </div>
        {horaInicial && hora === horaInicial && (
          <p className="text-[12px] font-body text-muted-foreground -mt-1">Horário de costume deste cliente. Mude se for outro.</p>
        )}
        {data && data < hojeBR() && (
          <p className="text-[12px] font-body text-amber-700 dark:text-amber-400 -mt-1">Esse dia já passou. Pode marcar assim mesmo, se for pra registrar.</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => onSalvar(data, hora || null)} disabled={!data || salvando}>
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Marcar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Cliente avulso (pasta fora da carteira do CRM) ────────────────────────────
function NovoAvulsoDialog({ open, onOpenChange, salvando, onSalvar }: {
  open: boolean; onOpenChange: (o: boolean) => void;
  salvando: boolean; onSalvar: (nome: string, cidade: string) => Promise<unknown>;
}) {
  const [nome, setNome] = useState("");
  const [cidade, setCidade] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle className="font-display">Cliente avulso</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground font-body -mt-1">
          Uma pasta de captação pra quem está fora da sua carteira (job pontual). Não entra no CRM.
        </p>
        <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do cliente" autoFocus className="rounded-xl" />
        <Input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Cidade (opcional)" className="rounded-xl" />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => onSalvar(nome.trim(), cidade.trim())} disabled={salvando || !nome.trim()}>
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Adicionar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Configurações da captação (Cidades atendidas + Tomadas padrão) ─────────────
// Um lugar só pras duas configs da social mídia: as cidades onde ela faz captação
// (viram sugestão no cadastro do cliente + alimentam o gráfico) e a lista de
// tomadas padrão (o que o botão "Usar tomadas padrão" injeta numa captação).
function ConfigCaptacaoDialog({ open, onOpenChange, cities, onSaveCities, savingCities, shots, onSaveShots, savingShots }: {
  open: boolean; onOpenChange: (o: boolean) => void;
  cities: string[]; onSaveCities: (list: string[]) => Promise<unknown>; savingCities: boolean;
  shots: string[]; onSaveShots: (list: string[]) => Promise<unknown>; savingShots: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md sm:max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display">Configurações da captação</DialogTitle></DialogHeader>

        {/* SEÇÃO 1 · Cidades atendidas */}
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-display font-bold text-foreground">
            <MapPinned className="h-4 w-4 text-primary" /> Cidades que você atende
          </h3>
          <p className="text-xs text-muted-foreground font-body mt-1">
            As cidades onde você faz captação. Elas viram sugestão no cadastro do cliente e alimentam o gráfico por cidade.
          </p>
          <ChipEditor items={cities} onSave={onSaveCities} saving={savingCities}
            placeholder="Ex.: Balneário Camboriú"
            emptyText="Nenhuma cidade ainda. Adicione a primeira acima."
            removeLabel={(c) => `Remover ${c}`} dedupe />
        </div>

        <div className="h-px bg-border my-1" />

        {/* SEÇÃO 2 · Tomadas padrão */}
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-display font-bold text-foreground">
            <Clapperboard className="h-4 w-4 text-primary" /> Tomadas padrão
          </h3>
          <p className="text-xs text-muted-foreground font-body mt-1">
            A lista que o botão "Usar tomadas padrão" injeta numa captação. Monte o combo que você quase sempre grava (ex.: 1 Reels, 5 Fotos, 3 Stories). Sem nada aqui, o botão usa uma lista básica.
          </p>
          <ChipEditor items={shots} onSave={onSaveShots} saving={savingShots}
            placeholder="Ex.: 5 Fotos"
            emptyText="Nenhuma tomada padrão ainda. O botão usa a lista básica até você montar a sua."
            removeLabel={(s) => `Remover ${s}`} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Editor de chips reutilizável (add por Enter/botão, remove no X). Usado pelas
// Cidades e pelas Tomadas padrão. `dedupe` ignora repetido (case-insensitive).
function ChipEditor({ items, onSave, saving, placeholder, emptyText, removeLabel, dedupe }: {
  items: string[]; onSave: (list: string[]) => Promise<unknown>; saving: boolean;
  placeholder: string; emptyText: string; removeLabel: (v: string) => string; dedupe?: boolean;
}) {
  const [novo, setNovo] = useState("");
  const add = async () => {
    const v = novo.trim();
    // Walter, 29/12/2026: Enter duas vezes mandava dois salvamentos (o botão
    // trava no `saving`, o Enter não travava), e erro virava promessa solta.
    if (!v || saving) return;
    if (dedupe && items.some((x) => x.toLowerCase() === v.toLowerCase())) { setNovo(""); return; }
    try { await onSave([...items, v]); setNovo(""); }
    catch { /* o hook já avisa; o texto fica no campo pra tentar de novo */ }
  };
  const remove = (v: string) => { void onSave(items.filter((x) => x !== v)).catch(() => { /* o hook já avisa */ }); };

  return (
    <>
      <div className="flex gap-2 mt-3">
        <Input value={novo} onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={placeholder} className="rounded-xl" />
        <Button onClick={add} disabled={saving || !novo.trim()} className="shrink-0 rounded-xl">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2 mt-3 min-h-[40px]">
        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground font-body italic">{emptyText}</p>
        ) : items.map((v) => (
          <span key={v} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary border border-primary/15 pl-3 pr-1.5 py-1 text-xs font-body font-semibold">
            {v}
            {/* 32px: é a única forma de remover a cidade/tomada, e no celular
                o alvo de 20px fazia errar o toque. */}
            <button type="button" onClick={() => remove(v)} disabled={saving}
              className="grid h-8 w-8 -mr-1 place-items-center rounded-full hover:bg-primary/15 transition-colors" aria-label={removeLabel(v)}>
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
    </>
  );
}
