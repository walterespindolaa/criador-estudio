import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Check, X, Pencil, CheckCircle2, CalendarRange, ChevronDown, LayoutGrid, List, MessageSquareText, PartyPopper, Link2 } from "lucide-react";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";
import { parseRefLinks, refLinkHref, refLinkLabel, isRefLink } from "@/lib/refLinks";
import { LogosCabecalho } from "@/components/publico/CabecalhoPublico";
import { DeixarIdeia } from "@/components/publico/DeixarIdeia";
import { CalendarioCronograma } from "@/components/cronograma/CalendarioCronograma";
import { corDoFormato } from "@/lib/format-colors";
import { diaDaSemana, formatoPraCor, iconeDoTipo, rotuloDoTipo } from "@/lib/cronogramaTipos";
import { AssinaturaCria } from "@/components/publico/AssinaturaCria";

type AnyRpc = (fn: string, args?: Record<string, unknown>) => ReturnType<typeof supabase.rpc>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

// Transforma URLs em texto num link clicável (sem HTML cru, seguro).
function linkify(text: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) =>
    /^https?:\/\//.test(p)
      ? <a key={i} href={p} target="_blank" rel="noopener noreferrer" style={{ color: "#0061EE", textDecoration: "underline", wordBreak: "break-all" }}>{p}</a>
      : <span key={i}>{p}</span>,
  );
}

/* COPY DOBRADA (Gabriela, 23/09/2026)
   O cliente abria o link pra aprovar 8 posts e recebia oito carrosséis inteiros
   empilhados, com SLIDE 1 a SLIDE 7 cada um. Pra decidir "aprovo ou não", ele
   rolava metros de tela e perdia a noção de quantos posts ainda faltavam. Agora
   a copy nasce dobrada em poucas linhas e abre no clique.

   O botão só aparece quando o texto REALMENTE passa do limite: com 3 linhas de
   copy, um "Ver mais" que não faz nada é ruído. Quem decide isso é a medição do
   próprio elemento (scrollHeight maior que clientHeight), não um chute de
   quantos caracteres cabem por linha, que varia com a largura da tela e com o
   tamanho da fonte do aparelho.

   UM BOTÃO SÓ (Walter, 02/12/2026: "um botãozinho de expandir onde ele clica e
   já abre tanto a copy completa quanto a descrição completa"). Antes cada texto
   tinha o próprio link. Basta um dos dois passar do limite pro botão aparecer.

   Mede a cada desenho (sem lista de dependências) porque trocar de blocos pra
   lista muda a largura; o estado só muda quando a resposta muda. */
function TextosDoPost({ copy, descricao, aberto, onAlternar }: { copy: string | null; descricao: string | null; aberto: boolean; onAlternar: () => void }) {
  const copyRef = useRef<HTMLDivElement>(null);
  const descRef = useRef<HTMLDivElement>(null);
  const [temMais, setTemMais] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (aberto) return;
    const passa = [copyRef.current, descRef.current].some((el) => !!el && el.scrollHeight > el.clientHeight + 2);
    if (passa !== temMais) setTemMais(passa);
  });
  const dobra = (linhas: number): CSSProperties => aberto ? {} : {
    display: "-webkit-box", WebkitLineClamp: linhas, WebkitBoxOrient: "vertical", overflow: "hidden",
  };
  const base: CSSProperties = { whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginTop: 6, lineHeight: 1.5 };
  return (
    <>
      {/* 4 linhas de copy: o suficiente pra reconhecer o post sem transformar a
          página num documento. A descrição é a orientação (o que gravar), então
          dobra mais curto ainda. */}
      {copy && <div ref={copyRef} style={{ ...base, fontSize: 13.5, color: "#2A2440", ...dobra(4) }}>{linkify(copy)}</div>}
      {descricao && <div ref={descRef} style={{ ...base, fontSize: 12.5, color: "#6b647e", ...dobra(3) }}>{linkify(descricao)}</div>}
      {temMais && (
        <button type="button" aria-expanded={aberto} onClick={onAlternar}
          style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 5, marginTop: 8, minHeight: 36, padding: "0 13px", borderRadius: 99, border: "none", background: "#EAF2FF", cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: "#0061EE" }}>
          <ChevronDown style={{ width: 14, height: 14, transform: aberto ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
          {aberto ? "Recolher" : "Expandir"}
        </button>
      )}
    </>
  );
}

/* BLOCOS OU LISTA (Walter, 02/12/2026): quem escolhe é o cliente, e fica
   guardado no aparelho dele. Dois blocos lado a lado só cabem em tela larga;
   abaixo disso é sempre lista. */
const CHAVE_MODO = "cria:cronograma-modo";
const TELA_LARGA = "(min-width: 1280px)";

type Item = { id: string; title: string | null; copy: string | null; description: string | null; date: string | null; type: string | null; approval_status: string; client_comment: string | null; ref_url: string | null; editorial_line?: { name: string; color: string } | null };
type Data = { id: string; label: string; day_label: string | null; selected: boolean };
type Cron = {
  mes_ref?: string | null;
  title: string; client_label: string | null; client_handle: string | null; status: string;
  accent: string | null; logo: string | null; by: string | null; items: Item[]; datas: Data[];
  recado?: string | null;
  client_color?: string | null; client_logo?: string | null;
};

const FALLBACK_ACCENT = "#EA4918";
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function isDark(hex: string): boolean {
  const h = hex.replace("#", "");
  if (h.length < 6) return true;
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150;
}
function ddmm(date: string): string {
  return date.split("-").reverse().slice(0, 2).join("/");
}
const MESES_LONGOS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/* O QUE VAI EMBAIXO DO TÍTULO, no link que o cliente abre.
   Antes era sempre o intervalo das datas PREENCHIDAS. Com dez posts e dois com
   data, o cliente lia "15/09 a 16/09" e entendia que o mês inteiro tinha dois
   dias de conteúdo. O número estava certo e a informação estava errada: os
   outros oito posts existiam, só não tinham dia marcado ainda.

   Agora: o mês de referência quando existe; senão, o intervalo só quando TODOS
   os posts têm data, que é a única situação em que o intervalo descreve o
   cronograma inteiro. Fora disso, o título fala por si. */
function periodLabel(items: Item[], mesRef?: string | null): string | null {
  if (mesRef) {
    const [ano, mes] = mesRef.split("-").map(Number);
    if (ano && mes) return `${MESES_LONGOS[mes - 1]} de ${ano}`;
  }
  const dates = items.map((i) => i.date).filter(Boolean) as string[];
  if (dates.length === 0 || dates.length !== items.length) return null;
  const sorted = [...dates].sort();
  return sorted[0] === sorted[sorted.length - 1] ? ddmm(sorted[0]) : `${ddmm(sorted[0])} a ${ddmm(sorted[sorted.length - 1])}`;
}

export default function CronogramaPublica() {
  const { token } = useParams<{ token: string }>();
  useForceLightTheme();
  const qc = useQueryClient();
  const [reasonFor, setReasonFor] = useState<{ id: string; status: "recusado" | "ajuste" } | null>(null);
  const [reason, setReason] = useState("");
  const [calendario, setCalendario] = useState(false);
  const [modo, setModo] = useState<"blocos" | "lista">(() => {
    try { return localStorage.getItem(CHAVE_MODO) === "lista" ? "lista" : "blocos"; } catch { return "blocos"; }
  });
  const [telaLarga, setTelaLarga] = useState(() => window.matchMedia(TELA_LARGA).matches);
  useEffect(() => {
    const mq = window.matchMedia(TELA_LARGA);
    const ouvir = () => setTelaLarga(mq.matches);
    mq.addEventListener("change", ouvir);
    return () => mq.removeEventListener("change", ouvir);
  }, []);
  const emBlocos = modo === "blocos" && telaLarga;
  const visao = calendario ? "calendario" : emBlocos ? "blocos" : "lista";
  const trocarVisao = (v: "blocos" | "lista" | "calendario") => {
    setCalendario(v === "calendario");
    if (v === "calendario") return;
    setModo(v);
    try { localStorage.setItem(CHAVE_MODO, v); } catch { /* sem storage: vale só nesta visita */ }
  };
  /* Caixas do mesmo tamanho: com tudo fechado, a grade iguala as linhas. Quando
     uma abre (texto ou motivo), igualar faria TODAS esticarem junto; então a
     altura de antes fica como mínimo e só a aberta cresce. */
  const gradeRef = useRef<HTMLDivElement>(null);
  const [abertos, setAbertos] = useState<string[]>([]);
  const [alturaCaixa, setAlturaCaixa] = useState(0);
  const algoAberto = abertos.length > 0 || !!reasonFor;
  const guardarAltura = () => {
    if (!algoAberto) setAlturaCaixa(gradeRef.current?.querySelector("article")?.offsetHeight ?? 0);
  };
  const alternarPost = (id: string) => {
    guardarAltura();
    setAbertos((v) => v.includes(id) ? v.filter((x) => x !== id) : [...v, id]);
  };
  const [period, setPeriod] = useState<string>("all"); // "all" | "YYYY-MM"

  const q = useQuery({
    queryKey: ["cronograma-pub", token],
    enabled: !!token,
    queryFn: async () => {
      const { data, error } = await sbRpc("get_cronograma_by_token", { _token: token });
      if (error) throw error;
      return data as unknown as Cron | null;
    },
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status, comment }: { id: string; status: string; comment?: string }) => {
      const { error } = await sbRpc("set_cronograma_item_by_token", { _token: token, _item_id: id, _status: status, _comment: comment ?? null });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cronograma-pub", token] }); setReasonFor(null); setReason(""); },
    // Sem isto o cliente clicava, nada acontecia e ele achava que não foi.
    // alert() nativo some no app de loja (Walter, 29/11/2026): vira aviso do Cria.
    onError: () => { toast.error("Não consegui salvar agora. Confere a internet e tenta de novo."); },
  });
  // Trava por item: enquanto salva, os botões daquele item ficam desligados
  // (dois toques rápidos mandavam aprovado + recusado pro mesmo post).
  const salvandoItem = setStatus.isPending ? setStatus.variables?.id : null;

  const toggleData = useMutation({
    mutationFn: async ({ id, selected }: { id: string; selected: boolean }) => {
      const { error } = await sbRpc("set_cronograma_data_by_token", { _token: token, _data_id: id, _selected: selected });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cronograma-pub", token] }),
  });

  if (q.isLoading) return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#857F9C", fontFamily: "system-ui" }}>Carregando…</div>;

  const cron = q.data;
  if (!cron) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "system-ui", textAlign: "center", color: "#3f3f46" }}>
        <div>
          <CalendarRange style={{ width: 40, height: 40, margin: "0 auto 12px", color: "#a1a1aa" }} />
          <p>Cronograma não encontrado ou link inválido.</p>
        </div>
      </div>
    );
  }

  // Cor por CLIENTE tem prioridade (ex.: cliente homem não recebe rosa da agência).
  const accent = cron.client_color || cron.accent || FALLBACK_ACCENT;
  const onAccent = isDark(accent) ? "#ffffff" : "#1A1626";
  const onAccentSoft = isDark(accent) ? "rgba(255,255,255,.82)" : "rgba(26,22,38,.7)";
  const datas = cron.datas ?? [];
  const selectedCount = datas.filter((d) => d.selected).length;
  const handle = cron.client_handle ? `@${cron.client_handle.replace(/^@/, "")}` : (cron.client_label || cron.title);

  // Meses disponíveis (a partir das datas dos posts) para o filtro de período.
  const monthKeys = Array.from(new Set(cron.items.map((i) => i.date?.slice(0, 7)).filter(Boolean) as string[])).sort();
  const months = monthKeys.map((k) => ({ key: k, label: MESES[Number(k.slice(5, 7)) - 1] }));
  const visible = period === "all" ? cron.items : cron.items.filter((i) => (i.date ?? "").slice(0, 7) === period);
  const approved = visible.filter((i) => i.approval_status === "aprovado").length;
  const period_ = periodLabel(cron.items, cron.mes_ref);
  const pendentes = visible.filter((i) => i.approval_status === "pendente").length;
  const pct = visible.length ? Math.round((approved / visible.length) * 100) : 0;
  // Do calendário pro post: volta pra lista e rola até ele.
  const irAoPost = (id: string) => {
    setPeriod("all"); setCalendario(false);
    setTimeout(() => document.getElementById(`post-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  const chip = (active: boolean): CSSProperties => ({
    background: active ? accent : "#fff", color: active ? onAccent : "#5b5470",
    border: active ? `1px solid ${accent}` : "1px solid #E7E1D2", fontSize: 12, fontWeight: 500,
    padding: "0 14px", minHeight: 40, display: "inline-flex", alignItems: "center", gap: 5, borderRadius: 999, whiteSpace: "nowrap", cursor: "pointer",
  });

  return (
    <div style={{ minHeight: "100vh", background: "#F5F3E7", padding: "20px 14px", fontFamily: "'Roboto', system-ui, sans-serif", position: "relative" }}>
      {/* As bolhas têm a própria moldura: cortar a página inteira quebraria o painel parado do computador. */}
      <div aria-hidden style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: -50, right: -40, width: 190, height: 190, background: "#FF77B9", opacity: .16, borderRadius: "50% 50% 42% 58% / 58% 42% 58% 42%" }} />
      <div style={{ position: "absolute", top: 260, left: -60, width: 170, height: 170, background: "#FFCF03", opacity: .2, borderRadius: "52% 48% 40% 60% / 45% 55% 45% 55%" }} />
      <div style={{ position: "absolute", bottom: -50, right: -30, width: 180, height: 180, background: "#7C90F0", opacity: .14, borderRadius: "48% 52% 55% 45% / 52% 48% 52% 48%" }} />
      </div>

      <div className="relative mx-auto max-w-[560px] lg:max-w-[1180px]">

        {/* Faixa do Cria fora do card colorido: reforça a marca sem disputar o
            topo com o logo do cliente e da agência. */}
        <AssinaturaCria variante="topo" tom="claro" style={{ padding: "0 0 10px" }} />

        {/* Página renovada (Gabriela, 02/12/2026: "mais moderno, e não só umas
            caixas de texto no meio"). No computador, o painel da marca fica
            parado à esquerda e os posts correm à direita; no celular, uma coluna. */}
        <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        <aside className="min-w-0 lg:sticky lg:top-5 lg:max-h-[calc(100vh-40px)] lg:overflow-y-auto">
        <div style={{ background: accent, borderRadius: 28, padding: "26px 20px 22px", textAlign: "center", color: onAccent, boxShadow: `0 18px 36px -24px ${accent}` }}>
          <LogosCabecalho
            agencia={{ src: cron.logo, nome: cron.by }}
            cliente={{ src: cron.client_logo, nome: cron.client_label || handle }}
            style={{ marginBottom: 12 }}
          />
          <p style={{ fontSize: 11.5, letterSpacing: ".14em", color: onAccentSoft, margin: 0, textTransform: "uppercase" }}>Cronograma de conteúdo</p>
          <h1 style={{ fontFamily: "'Grand Hotel', cursive", fontSize: 38, fontWeight: 400, lineHeight: 1.05, margin: "2px 0 0" }}>{handle}</h1>
          <p style={{ fontSize: 13, color: onAccentSoft, marginTop: 4 }}>{period_ ? period_ : cron.title}{cron.by ? ` · por ${cron.by}` : ""}</p>
          <div style={{ marginTop: 18, textAlign: "left" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13, fontWeight: 700 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><CheckCircle2 style={{ width: 15, height: 15 }} /> {approved} de {visible.length} aprovados</span>
              <span>{pct}%</span>
            </div>
            <div style={{ height: 8, borderRadius: 99, background: isDark(accent) ? "rgba(255,255,255,.28)" : "rgba(26,22,38,.14)", marginTop: 8, overflow: "hidden" }}>
              <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: onAccent, transition: "width .4s ease" }} />
            </div>
            <p style={{ fontSize: 12.5, color: onAccentSoft, margin: "8px 0 0" }}>
              {visible.length === 0 ? "Nenhum post por aqui ainda." : pendentes > 0 ? `${pendentes === 1 ? "Falta 1 post" : `Faltam ${pendentes} posts`} pra você responder.` : "Você já respondeu todos. Obrigado!"}
            </p>
          </div>
        </div>

        {cron.recado?.trim() && (
          <div style={{ background: "#FFF3B0", color: "#2B2200", borderRadius: 20, padding: "15px 17px", marginTop: 12 }}>
            <p style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 700, margin: "0 0 5px" }}>
              <MessageSquareText style={{ width: 15, height: 15 }} /> {cron.by ? `Recado de ${cron.by}` : "Recado do mês"}
            </p>
            <div style={{ fontSize: 14, lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{linkify(cron.recado.trim())}</div>
          </div>
        )}

        {datas.length > 0 && (
          <div style={{ background: "#fff", border: "1px solid #EFE9DA", borderRadius: 20, padding: "15px 16px", marginTop: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <p style={{ fontSize: 14, fontWeight: 700, color: "#2A2440", margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
                <PartyPopper style={{ width: 15, height: 15, color: accent }} /> Datas comemorativas
              </p>
              <span style={{ fontSize: 11, fontWeight: 500, color: "#993556", background: "#FBEAF0", padding: "3px 10px", borderRadius: 999 }}>{selectedCount} {selectedCount === 1 ? "marcada" : "marcadas"}</span>
            </div>
            <p style={{ fontSize: 12, color: "#857F9C", margin: "0 0 11px" }}>Marque as que você quer trabalhar, eu monto o conteúdo em cima delas.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {datas.map((d) => (
                <button key={d.id} onClick={() => toggleData.mutate({ id: d.id, selected: !d.selected })}
                  style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", cursor: "pointer", background: "#fff", border: `1.5px solid ${d.selected ? accent : "#EFE9DA"}`, borderRadius: 11, padding: "9px 12px", width: "100%" }}>
                  <span style={{ width: 18, height: 18, borderRadius: 6, flexShrink: 0, background: d.selected ? accent : "transparent", border: d.selected ? "none" : "1.5px solid #D8D2C2", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {d.selected && <Check style={{ width: 12, height: 12, color: onAccent }} strokeWidth={3} />}
                  </span>
                  <span style={{ fontSize: 13, color: d.selected ? "#2A2440" : "#5b5470", fontWeight: d.selected ? 700 : 500 }}>{d.label}</span>
                  {d.day_label && <span style={{ marginLeft: "auto", fontSize: 12, color: "#A79F8C" }}>{d.day_label}</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        </aside>

        <main className="min-w-0">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", margin: "2px 2px 14px" }}>
          <h2 style={{ fontFamily: "'Baloo 2', system-ui, sans-serif", fontSize: 22, fontWeight: 800, color: "#2A2440", margin: 0, lineHeight: 1.2 }}>
            {visao === "calendario" ? "Calendário dos posts" : period === "all" ? "Posts para aprovar" : `Posts de ${months.find((m) => m.key === period)?.label ?? ""}`}
          </h2>
          <div style={{ display: "inline-flex", background: "#fff", border: "1px solid #E7E1D2", borderRadius: 999, padding: 4 }}>
            {([["blocos", "Blocos", LayoutGrid], ["lista", "Lista", List], ["calendario", "Calendário", CalendarRange]] as const).filter(([k]) => k !== "blocos" || telaLarga).map(([k, rotulo, Icone]) => (
              <button key={k} type="button" aria-pressed={visao === k} onClick={() => trocarVisao(k)}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 38, padding: "0 14px", borderRadius: 999, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 700, background: visao === k ? accent : "transparent", color: visao === k ? onAccent : "#5b5470" }}>
                <Icone style={{ width: 14, height: 14 }} /> {rotulo}
              </button>
            ))}
          </div>
        </div>

        {visao === "calendario" ? (
          <>
            <CalendarioCronograma itens={cron.items} mesRef={cron.mes_ref} datas={datas} onAbrir={irAoPost} />
            <p style={{ fontSize: 12.5, color: "#857F9C", margin: "10px 4px" }}>Toque num post pra ler e aprovar.</p>
          </>
        ) : (
        <>
        {months.length > 1 && (
          <div style={{ display: "flex", gap: 7, margin: "0 0 14px", overflowX: "auto", paddingBottom: 2 }}>
            <button onClick={() => setPeriod("all")} style={chip(period === "all")}>Tudo</button>
            {months.map((m) => <button key={m.key} onClick={() => setPeriod(m.key)} style={chip(period === m.key)}><CalendarRange style={{ width: 13, height: 13, flexShrink: 0 }} />{m.label}</button>)}
          </div>
        )}

        <div ref={gradeRef} className={`grid gap-3 ${emBlocos ? "grid-cols-2" : "grid-cols-1"}`}
          style={emBlocos && !algoAberto ? { gridAutoRows: "1fr" } : { alignItems: "start" }}>
        {visible.map((it, i) => {
          const isApproved = it.approval_status === "aprovado";
          const isReason = reasonFor?.id === it.id;
          const cor = corDoFormato(formatoPraCor(it.type)).base;
          const Icone = iconeDoTipo(it.type);
          return (
            <article key={it.id} id={`post-${it.id}`} style={{ background: "#fff", border: "1px solid #EFE9DA", borderRadius: 22, padding: 16, boxShadow: "0 10px 24px -20px rgba(35,25,70,.45)", minWidth: 0, display: "flex", flexDirection: "column", minHeight: emBlocos && algoAberto ? alturaCaixa : undefined }}>
              <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 10 }}>
              {/* Bloco do dia: é o que o cliente procura primeiro. Sem data, o ícone do formato. */}
              <div style={{ width: 54, minHeight: 58, flexShrink: 0, borderRadius: 16, background: `${cor}1a`, color: cor, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1.1 }}>
                {it.date ? (
                  <>
                    <span style={{ fontSize: 11, fontWeight: 700 }}>{diaDaSemana(it.date)}</span>
                    <span style={{ fontFamily: "'Baloo 2', system-ui, sans-serif", fontSize: 23, fontWeight: 800 }}>{it.date.slice(8, 10)}</span>
                    <span style={{ fontSize: 11 }}>{MESES[Number(it.date.slice(5, 7)) - 1]?.slice(0, 3).toLowerCase()}</span>
                  </>
                ) : <Icone style={{ width: 22, height: 22 }} />}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 5, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 800, color: "#A79F8C", fontSize: 13 }}>#{i + 1}</span>
                {it.type && <span style={{ fontSize: 11, fontWeight: 700, color: "#fff", background: cor, padding: "3px 10px", borderRadius: 99, display: "inline-flex", alignItems: "center", gap: 4 }}><Icone style={{ width: 11, height: 11 }} />{rotuloDoTipo(it.type)}</span>}
                {/* Linha editorial: o cliente vê qual linha está sendo trabalhada. */}
                {it.editorial_line && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: it.editorial_line.color, background: `${it.editorial_line.color}1f`, padding: "3px 10px", borderRadius: 99 }}>
                    {it.editorial_line.name}
                  </span>
                )}
                {isApproved && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: "#0F6E56", background: "#E1F5EE", padding: "3px 10px", borderRadius: 99 }}>Aprovado ✓</span>}
                {it.approval_status === "recusado" && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: "#A32D2D", background: "#FCEBEB", padding: "3px 10px", borderRadius: 99 }}>Recusado</span>}
                {it.approval_status === "ajuste" && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: "#854F0B", background: "#FAEEDA", padding: "3px 10px", borderRadius: 99 }}>Ajuste pedido</span>}
              </div>
              {/* SEM TÍTULO NÃO VIRA COPY DUPLICADA (Gabriela, 23/09/2026). O
                  fallback antigo era `it.title || it.copy`, então o cliente lia
                  a legenda inteira em negrito no lugar do nome e DE NOVO logo
                  abaixo. Aqui a linha simplesmente some: um "(sem título)" na
                  cara do cliente é pior que nada, e a copy já diz do que se
                  trata. */}
              {it.title && <div style={{ fontFamily: "'Baloo 2', system-ui, sans-serif", fontWeight: 800, fontSize: 17.5, color: "#2A2440", lineHeight: 1.25, overflowWrap: "anywhere" }}>{it.title}</div>}
              </div>
              </div>
              <TextosDoPost copy={it.copy} descricao={it.description} aberto={abertos.includes(it.id)} onAlternar={() => alternarPost(it.id)} />
              {/* Referências do post: o campo aceita vários links (um por linha).
                  Valor antigo com 1 link só continua caindo aqui do mesmo jeito. */}
              {parseRefLinks(it.ref_url).length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, marginTop: 9 }}>
                  {parseRefLinks(it.ref_url).map((url, n) => (
                    isRefLink(url) ? (
                      <a key={n} href={refLinkHref(url)} target="_blank" rel="noopener noreferrer" title={url}
                        style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "#0061EE", textDecoration: "none", fontWeight: 500, maxWidth: "100%", wordBreak: "break-all" }}>
                        <Link2 style={{ width: 13, height: 13, flexShrink: 0 }} /> {n === 0 ? "Ver referência" : refLinkLabel(url)}
                      </a>
                    ) : (
                      // Não parece link: mostra como texto pra não virar um <a> quebrado.
                      <span key={n} style={{ fontSize: 12, color: "#6b647e", wordBreak: "break-all" }}>{url}</span>
                    )
                  ))}
                </div>
              )}
              {it.client_comment && <div style={{ fontSize: 12, color: "#854F0B", background: "#FFFBEB", border: "1px solid #FAC775", borderRadius: 9, padding: "8px 10px", marginTop: 9 }}>"{it.client_comment}"</div>}

              {!isApproved && !isReason && (
                <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 12, flexWrap: "wrap" }}>
                  <button disabled={salvandoItem === it.id} onClick={() => setStatus.mutate({ id: it.id, status: "aprovado" })} style={{ ...btn("#01A652", "#fff"), flex: 1, justifyContent: "center", opacity: salvandoItem === it.id ? 0.6 : 1 }}>
                    <Check style={ic} /> {salvandoItem === it.id ? "Salvando..." : "Aprovar"}
                  </button>
                  <button disabled={salvandoItem === it.id} onClick={() => { guardarAltura(); setReasonFor({ id: it.id, status: "ajuste" }); setReason(it.client_comment ?? ""); }} style={btn("#fff", "#854F0B", "#FAC775")}><Pencil style={ic} /> Ajuste</button>
                  <button disabled={salvandoItem === it.id} onClick={() => { guardarAltura(); setReasonFor({ id: it.id, status: "recusado" }); setReason(it.client_comment ?? ""); }} style={btn("#fff", "#A32D2D", "#F09595")}><X style={ic} /> Recusar</button>
                </div>
              )}

              {isReason && (
                <div style={{ marginTop: 10, background: "#FFFBEB", border: "1px dashed #FAC775", borderRadius: 11, padding: 10 }}>
                  <p style={{ fontSize: 11, fontWeight: 700, color: "#854F0B", marginBottom: 6 }}>
                    {reasonFor.status === "recusado" ? "POR QUE A RECUSA?" : "POR QUE O AJUSTE?"}
                  </p>
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explique pro social media o que mudar (obrigatório)"
                    style={{ width: "100%", border: "1px solid #EFE9DA", borderRadius: 9, padding: 8, fontSize: 14, fontFamily: "inherit", resize: "none", height: 64, boxSizing: "border-box" }} />
                  {/* Motivo obrigatório: "ajuste" sem texto chegava na social mídia
                      como um pedido vazio, e ela tinha que ligar pra perguntar. */}
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button disabled={reason.trim().length < 3 || salvandoItem === it.id} onClick={() => setStatus.mutate({ id: it.id, status: reasonFor.status, comment: reason.trim() })}
                      style={{ fontSize: 13, fontWeight: 700, background: "#854F0B", color: "#fff", border: "none", borderRadius: 9, padding: "11px 16px", minHeight: 44, cursor: "pointer", opacity: reason.trim().length < 3 || salvandoItem === it.id ? 0.5 : 1 }}>
                      {salvandoItem === it.id ? "Enviando..." : "Enviar"}
                    </button>
                    <button onClick={() => { setReasonFor(null); setReason(""); }} style={{ fontSize: 13, fontWeight: 700, background: "#fff", color: "#857F9C", border: "1px solid #EFE9DA", borderRadius: 9, padding: "11px 16px", minHeight: 44, cursor: "pointer" }}>Cancelar</button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
        </div>

        {visible.length === 0 && <div style={{ textAlign: "center", color: "#A79F8C", fontSize: 13, padding: "20px 0" }}>Nenhum post neste período.</div>}
        </>
        )}
        {token && <DeixarIdeia token={token} cor={accent} corTexto={onAccent} />}
        </main>
        </div>

        {/* Crédito do rodapé: mesma assinatura das outras páginas públicas,
            agora com o logo de verdade e clicável. */}
        <AssinaturaCria variante="rodape" tom="claro" style={{ marginTop: 20, marginBottom: 6 }} />
      </div>
    </div>
  );
}

const ic = { width: 14, height: 14 } as const;
function btn(bg: string, color: string, border?: string): CSSProperties {
  // minHeight 44: alvo de toque no celular, que é onde o cliente aprova.
  return { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, background: bg, color, border: `1px solid ${border ?? "#EFE9DA"}`, borderRadius: 99, padding: "10px 14px", minHeight: 44, cursor: "pointer" };
}
