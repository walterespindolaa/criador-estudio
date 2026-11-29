import { useState, type CSSProperties } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Check, X, Pencil, CheckCircle2, CalendarRange, PartyPopper, Link2 } from "lucide-react";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";
import { parseRefLinks, refLinkHref, refLinkLabel, isRefLink } from "@/lib/refLinks";
import { LogosCabecalho } from "@/components/publico/CabecalhoPublico";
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

   A medição roda num callback ref em vez de useEffect porque assim ela acontece
   assim que o nó existe, inclusive quando o item muda de posição na lista. */
function TextoDobravel({ texto, linhas, estilo, rotulo }: { texto: string; linhas: number; estilo: CSSProperties; rotulo: string }) {
  const [aberto, setAberto] = useState(false);
  const [temMais, setTemMais] = useState(false);
  const medir = (el: HTMLDivElement | null) => {
    if (!el || aberto) return;
    setTemMais(el.scrollHeight > el.clientHeight + 2);
  };
  return (
    <div>
      <div
        ref={medir}
        style={{
          ...estilo,
          whiteSpace: "pre-wrap",
          ...(aberto ? {} : {
            display: "-webkit-box",
            WebkitLineClamp: linhas,
            WebkitBoxOrient: "vertical" as const,
            overflow: "hidden",
          }),
        }}
      >
        {linkify(texto)}
      </div>
      {temMais && (
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          style={{ marginTop: 5, background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: "#0061EE" }}
        >
          {aberto ? "Ver menos" : rotulo}
        </button>
      )}
    </div>
  );
}

type Item = { id: string; title: string | null; copy: string | null; description: string | null; date: string | null; type: string | null; approval_status: string; client_comment: string | null; ref_url: string | null; editorial_line?: { name: string; color: string } | null };
type Data = { id: string; label: string; day_label: string | null; selected: boolean };
type Cron = {
  mes_ref?: string | null;
  title: string; client_label: string | null; client_handle: string | null; status: string;
  accent: string | null; logo: string | null; by: string | null; items: Item[]; datas: Data[];
  client_color?: string | null; client_logo?: string | null;
};

const TYPE_COLOR: Record<string, string> = {
  "Reels": "#EA4918", "Carrossel": "#01A652", "Feed": "#0061EE",
  "Stories": "#7C90F0", "Carrossel/Stories": "#01A652", "Feed/Stories": "#0061EE",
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

  const chip = (active: boolean): CSSProperties => ({
    background: active ? "#0A0A0A" : "#fff", color: active ? "#fff" : "#5b5470",
    border: active ? "1px solid #0A0A0A" : "1px solid #E7E1D2", fontSize: 12, fontWeight: 500,
    padding: "7px 14px", borderRadius: 999, whiteSpace: "nowrap", cursor: "pointer",
  });

  return (
    <div style={{ minHeight: "100vh", background: "#F5F3E7", padding: "24px 14px", fontFamily: "'Roboto', system-ui, sans-serif", position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", top: -50, right: -40, width: 190, height: 190, background: "#FF77B9", opacity: .16, borderRadius: "50% 50% 42% 58% / 58% 42% 58% 42%" }} />
      <div style={{ position: "absolute", top: 260, left: -60, width: 170, height: 170, background: "#FFCF03", opacity: .2, borderRadius: "52% 48% 40% 60% / 45% 55% 45% 55%" }} />
      <div style={{ position: "absolute", bottom: -50, right: -30, width: 180, height: 180, background: "#7C90F0", opacity: .14, borderRadius: "48% 52% 55% 45% / 52% 48% 52% 48%" }} />

      <div style={{ position: "relative", maxWidth: 480, margin: "0 auto" }}>

        {/* Faixa do Cria fora do card colorido: reforça a marca sem disputar o
            topo com o logo do cliente e da agência. */}
        <AssinaturaCria variante="topo" tom="claro" style={{ padding: "0 0 10px" }} />

        <div style={{ background: accent, borderRadius: 22, padding: "24px 20px 20px", textAlign: "center", color: onAccent, boxShadow: "0 16px 36px -18px rgba(234,73,24,.55)" }}>
          <LogosCabecalho
            agencia={{ src: cron.logo, nome: cron.by }}
            cliente={{ src: cron.client_logo, nome: cron.client_label || handle }}
            style={{ marginBottom: 12 }}
          />
          <p style={{ fontSize: 11.5, letterSpacing: ".14em", color: onAccentSoft, margin: 0, textTransform: "uppercase" }}>Cronograma de conteúdo</p>
          <h1 style={{ fontFamily: "'Grand Hotel', cursive", fontSize: 38, fontWeight: 400, lineHeight: 1.05, margin: "2px 0 0" }}>{handle}</h1>
          <p style={{ fontSize: 13, color: onAccentSoft, marginTop: 4 }}>{period_ ? period_ : cron.title}{cron.by ? ` · por ${cron.by}` : ""}</p>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 7, marginTop: 12, background: "rgba(255,255,255,.2)", padding: "5px 14px", borderRadius: 999, fontSize: 12, fontWeight: 500, color: onAccent }}>
            <CheckCircle2 style={{ width: 14, height: 14 }} /> {approved} de {visible.length} aprovados
          </div>
        </div>

        {months.length > 1 && (
          <div style={{ display: "flex", gap: 7, margin: "14px 2px 2px", overflowX: "auto", paddingBottom: 2 }}>
            <button onClick={() => setPeriod("all")} style={chip(period === "all")}>Tudo</button>
            {months.map((m) => <button key={m.key} onClick={() => setPeriod(m.key)} style={chip(period === m.key)}><CalendarRange style={{ width: 13, height: 13, verticalAlign: "-2px", marginRight: 4 }} />{m.label}</button>)}
          </div>
        )}

        {datas.length > 0 && (
          <div style={{ background: "#fff", border: "1px solid #EFE9DA", borderRadius: 16, padding: "14px 16px", marginTop: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <p style={{ fontSize: 14, fontWeight: 700, color: "#2A2440", margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
                <PartyPopper style={{ width: 15, height: 15, color: accent }} /> Datas comemorativas
              </p>
              <span style={{ fontSize: 11, fontWeight: 500, color: "#993556", background: "#FBEAF0", padding: "3px 10px", borderRadius: 999 }}>{selectedCount} marcadas</span>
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

        <div style={{ fontSize: 12, fontWeight: 700, color: "#A79F8C", margin: "16px 4px 9px", textTransform: "uppercase", letterSpacing: ".1em" }}>
          {period === "all" ? "Posts para aprovar" : `Posts de ${months.find((m) => m.key === period)?.label ?? ""}`}
        </div>

        {visible.map((it, i) => {
          const isApproved = it.approval_status === "aprovado";
          const isReason = reasonFor?.id === it.id;
          return (
            <div key={it.id} style={{ background: "#fff", border: "1px solid #EFE9DA", borderRadius: 16, padding: 15, marginBottom: 11, boxShadow: "0 6px 18px -14px rgba(35,25,70,.4)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 8, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 800, color: "#C7BFA9", fontSize: 13 }}>#{i + 1}</span>
                {it.type && <span style={{ fontSize: 11, fontWeight: 500, color: "#fff", background: TYPE_COLOR[it.type] ?? "#6B7280", padding: "3px 10px", borderRadius: 7 }}>{it.type}</span>}
                {/* Linha editorial: o cliente vê qual linha está sendo trabalhada. */}
                {it.editorial_line && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: it.editorial_line.color, background: `${it.editorial_line.color}1f`, padding: "3px 10px", borderRadius: 7 }}>
                    {it.editorial_line.name}
                  </span>
                )}
                {it.date && <span style={{ fontSize: 12, color: "#A79F8C" }}>· {ddmm(it.date)}</span>}
                {isApproved && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: "#0F6E56", background: "#E1F5EE", padding: "3px 10px", borderRadius: 7 }}>Aprovado ✓</span>}
                {it.approval_status === "recusado" && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: "#A32D2D", background: "#FCEBEB", padding: "3px 10px", borderRadius: 7 }}>Recusado</span>}
                {it.approval_status === "ajuste" && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: "#854F0B", background: "#FAEEDA", padding: "3px 10px", borderRadius: 7 }}>Ajuste pedido</span>}
              </div>
              {/* SEM TÍTULO NÃO VIRA COPY DUPLICADA (Gabriela, 23/09/2026). O
                  fallback antigo era `it.title || it.copy`, então o cliente lia
                  a legenda inteira em negrito no lugar do nome e DE NOVO logo
                  abaixo. Aqui a linha simplesmente some: um "(sem título)" na
                  cara do cliente é pior que nada, e a copy já diz do que se
                  trata. */}
              {it.title && <div style={{ fontWeight: 800, fontSize: 15.5, color: "#2A2440", lineHeight: 1.3 }}>{it.title}</div>}
              {/* 4 linhas de copy: o suficiente pra reconhecer o post sem
                  transformar a página num documento. A descrição é a orientação
                  interna (o que gravar), então dobra mais curto ainda. */}
              {it.copy && <TextoDobravel texto={it.copy} linhas={4} rotulo="Ver a copy completa" estilo={{ fontSize: 13.5, color: "#2A2440", marginTop: 6, lineHeight: 1.5 }} />}
              {it.description && <TextoDobravel texto={it.description} linhas={3} rotulo="Ver a descrição completa" estilo={{ fontSize: 12.5, color: "#6b647e", marginTop: 6, lineHeight: 1.5 }} />}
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
                <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  <button disabled={salvandoItem === it.id} onClick={() => setStatus.mutate({ id: it.id, status: "aprovado" })} style={{ ...btn("#01A652", "#fff"), flex: 1, justifyContent: "center", opacity: salvandoItem === it.id ? 0.6 : 1 }}>
                    <Check style={ic} /> {salvandoItem === it.id ? "Salvando..." : "Aprovar"}
                  </button>
                  <button disabled={salvandoItem === it.id} onClick={() => { setReasonFor({ id: it.id, status: "ajuste" }); setReason(it.client_comment ?? ""); }} style={btn("#fff", "#854F0B", "#FAC775")}><Pencil style={ic} /> Ajuste</button>
                  <button disabled={salvandoItem === it.id} onClick={() => { setReasonFor({ id: it.id, status: "recusado" }); setReason(it.client_comment ?? ""); }} style={btn("#fff", "#A32D2D", "#F09595")}><X style={ic} /> Recusar</button>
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
            </div>
          );
        })}

        {visible.length === 0 && <div style={{ textAlign: "center", color: "#A79F8C", fontSize: 13, padding: "20px 0" }}>Nenhum post neste período.</div>}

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
  return { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, background: bg, color, border: `1px solid ${border ?? "#EFE9DA"}`, borderRadius: 11, padding: "10px 14px", minHeight: 44, cursor: "pointer" };
}
