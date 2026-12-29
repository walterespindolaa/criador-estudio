import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, CalendarCheck, Check, ChevronLeft, ChevronRight, Clock, ImageOff, MoveRight, PenLine, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Post } from "@/hooks/usePosts";
import { useMediaInsights, useSocialConnection } from "@/hooks/useSocialInsights";
import { bestTimesFromMedia } from "@/lib/bestTimes";
import { FORMAT_LABELS, STATUS_OPTIONS } from "@/lib/constants";
import { FORMAT_CHIP_SOFT_CLASS, FORMAT_CHIP_SOLID_CLASS, FORMAT_DOT_CLASS, formatColorVars } from "@/lib/format-colors";
import { saiu, somarDias } from "@/lib/oQueTrava";
import { segundaDaSemana } from "@/lib/sequencia";
import {
  casasDoMes, diaDoPost, diasDaSemana, marcaDoPost, opcoesDeFiltro, passaNoFiltro, somarMeses,
  type FiltroCal, type Marca,
} from "@/lib/calendarioMetas";
import { tomVars } from "@/lib/visualCriador";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/* CALENDÁRIO EM CADERNINHO (Walter, 28/12/2026: "o calendário acho que dá pra
   pegar mais do que temos hoje... eu curto a pegada de ser caderninho";
   mockup aprovado). Abre com o mês num caderno de espiral, uma bolinha por
   post na cor do formato e a folha pautada do dia.

   MAIS ÚTIL (Walter, 29/12/2026: "ajuste a página de calendários e metas pra
   ser mais útil"). Antes era só leitura e o "marcar post" jogava a pessoa no
   Criando sem o dia. Agora, sem sair do caderno:
     · Mês ou Semana (a escolha fica guardada no aparelho) e botão Hoje;
     · a folha do dia troca de dia arrastando pro lado, como os stories;
     · cada post mostra o que trava ele (atrasado, aguardando aprovação, falta
       mídia) e abre no editor com um toque;
     · "Mudar o dia" numa folha que sobe, que funciona no dedo;
     · "Novo post neste dia" já abre o Criando com a data;
     · filtro por formato e por rede, só quando existe mais de um;
     · os dias livres da semana ficam tracejados enquanto falta post pra meta.

   CONTA DA GRADE EM 390px: a tela tem 16px de margem de cada lado (px-4 do
   app), sobram 358. O cartão tira 14 + 14 de respiro e 2 de linha: 328. Sete
   casas com seis vãos de 2px: (328 - 12) / 7 = 45,1px de largura por 48px de
   altura. Passa dos 44px do dedo e não estoura pro lado. */

const SEMANA = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const MESES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const DIAS_LONGO = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const REDES: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn" };
const CHAVE_VISAO = "cria_calendario_visao";

type Visao = "mes" | "semana";

/* Data pura lida em UTC: não depende do fuso do aparelho. */
const partes = (dia: string) => { const [a, m, d] = dia.split("-").map(Number); return { a, m, d, dow: new Date(Date.UTC(a, m - 1, d)).getUTCDay() }; };
const diaPorExtenso = (dia: string) => { const p = partes(dia); return `${DIAS_LONGO[p.dow]}, ${p.d} de ${MESES[p.m - 1].toLowerCase()}`; };
const diaCurto = (dia: string) => { const p = partes(dia); return `${SEMANA[(p.dow + 6) % 7].toLowerCase()}, ${p.d} de ${MESES_CURTO[p.m - 1]}`; };

export function Espiral({ argolas = 12 }: { argolas?: number }) {
  return (
    <div aria-hidden className="relative z-[1] -mb-[9px] flex h-[18px] justify-around px-4">
      {Array.from({ length: argolas }, (_, i) => (
        <span key={i} className="h-[18px] w-[9px] rounded-[5px] bg-[#C9C2B2] shadow-[inset_0_-3px_0_rgba(0,0,0,.12)] dark:bg-[#5b564c]" />
      ))}
    </div>
  );
}

/** Fundo de folha pautada com a margem vermelha, pra repetir em cada folha. */
export const PAUTA = {
  backgroundImage: "linear-gradient(90deg, transparent 30px, #F3B7B0 30px 31.5px, transparent 31.5px), repeating-linear-gradient(transparent 0 27px, rgba(201,182,150,.35) 27px 28px)",
};

/* O que cada marca diz e a cor dela. Cor nunca vai sozinha: tem ícone e texto. */
const MARCAS: Record<Marca, { rotulo: string; cor: string; Icone: typeof Check }> = {
  publicado: { rotulo: "Publicado", cor: "text-[#017A3D] dark:text-emerald-300", Icone: Check },
  atrasado: { rotulo: "Atrasado", cor: "text-[#C8102E] dark:text-red-300", Icone: AlertCircle },
  aprovacao: { rotulo: "Aguardando aprovação", cor: "text-[#6E5300] dark:text-amber-300", Icone: Clock },
  semmidia: { rotulo: "Falta mídia", cor: "text-[#C93A0F] dark:text-orange-300", Icone: ImageOff },
  agendado: { rotulo: "Agendado", cor: "text-[#0047B3] dark:text-blue-300", Icone: CalendarCheck },
  producao: { rotulo: "Em produção", cor: "text-muted-foreground", Icone: PenLine },
};

/* Quais posts já têm arquivo, pra marca "Falta mídia". Só pergunta pelos que
   podem levar essa marca (produzindo, pronto ou agendado, sem capa), então a
   consulta fica pequena. Enquanto não responde, ninguém ganha a marca: melhor
   faltar aviso por um instante do que acusar falta de mídia que existe. */
function useComMidia(posts: Post[]) {
  const ids = useMemo(
    () => posts.filter((p) => !saiu(p) && !p.cover_url && !!p.scheduled_date && ["gravando", "editando", "agendado"].includes(p.status ?? "")).map((p) => p.id).sort(),
    [posts],
  );
  const { data } = useQuery<Set<string>>({
    queryKey: ["calendario-midias", ids.join(",")],
    enabled: ids.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      // Tabela fora do types.ts travado: passa pelo cast, como no Início.
      const sb = supabase.from.bind(supabase) as unknown as (t: string) => ReturnType<typeof supabase.from>;
      const tem = new Set<string>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data: linhas } = await sb("external_media_refs").select("post_id").in("post_id", ids.slice(i, i + 200)).eq("substituida", false);
        for (const r of ((linhas as unknown as { post_id: string }[]) ?? [])) tem.add(r.post_id);
      }
      return tem;
    },
  });
  return { comMidia: data, pronta: ids.length === 0 || !!data };
}

type PostMarcado = { post: Post; dia: string; marca: Marca };

/* Linha de um post na folha. Toque no texto abre o editor; a seta muda o dia. */
const LinhaPost = memo(function LinhaPost({ item, onAbrir, onMover }: { item: PostMarcado; onAbrir: (id: string) => void; onMover: (p: Post) => void }) {
  const { post: p, marca } = item;
  const m = MARCAS[marca];
  const rotuloMarca = marca === "producao" ? (STATUS_OPTIONS.find((s) => s.key === p.status)?.label ?? m.rotulo) : m.rotulo;
  return (
    <li className="flex min-h-[56px] items-center gap-1" style={formatColorVars(p.format)}>
      <button type="button" onClick={() => onAbrir(p.id)} className="flex min-h-[56px] min-w-0 flex-1 items-center gap-2.5 text-left">
        <span aria-hidden className={cn("h-9 w-1.5 shrink-0 rounded-full", FORMAT_DOT_CLASS)} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] font-body font-bold leading-7">{p.title || "Sem título"}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-[0.75rem] font-body font-semibold leading-7">
            <span className={cn("shrink-0 rounded-md px-1.5 leading-5", FORMAT_CHIP_SOFT_CLASS)}>{FORMAT_LABELS[p.format] ?? p.format}</span>
            {p.scheduled_time && marca !== "publicado" && <span className="shrink-0 tabular-nums text-muted-foreground">{p.scheduled_time.slice(0, 5)}</span>}
            <span className={cn("flex min-w-0 items-center gap-1", m.cor)}>
              <m.Icone className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} /> <span className="truncate">{rotuloMarca}</span>
            </span>
          </span>
        </span>
      </button>
      {marca !== "publicado" && (
        <button type="button" onClick={() => onMover(p)} aria-label={`Mudar o dia de ${p.title || "post sem título"}`}
          className="tom-claro grid h-11 w-11 shrink-0 place-items-center rounded-2xl active:scale-95 transition-transform">
          <MoveRight className="h-4 w-4" strokeWidth={2.5} />
        </button>
      )}
    </li>
  );
});

export function CalendarioCaderno({ posts, carregando, hoje, dia, onDia, buracos, onRemarcar }: {
  posts: Post[];
  carregando: boolean;
  hoje: string;
  /** Dia aberto na folha. Fica na página porque o cartão da semana também escolhe o dia. */
  dia: string;
  onDia: (d: string) => void;
  /** Dias livres desta semana enquanto falta post pra meta. */
  buracos: Set<string>;
  onRemarcar: (id: string, dia: string) => Promise<void>;
}) {
  const navigate = useNavigate();
  const [visao, setVisao] = useState<Visao>(() => {
    try { return localStorage.getItem(CHAVE_VISAO) === "semana" ? "semana" : "mes"; } catch { return "mes"; }
  });
  const trocarVisao = (v: Visao) => {
    setVisao(v);
    try { localStorage.setItem(CHAVE_VISAO, v); } catch { /* sem storage, vale só nesta visita */ }
  };
  const [mes, setMes] = useState(() => dia.slice(0, 7));
  // O dia escolhido puxa o mês junto (arrastar a folha do dia 31 pro dia 1).
  useEffect(() => { setMes(dia.slice(0, 7)); }, [dia]);
  const [filtro, setFiltro] = useState<FiltroCal>({ formato: null, rede: null });
  const [movendo, setMovendo] = useState<Post | null>(null);

  const { comMidia, pronta } = useComMidia(posts);
  const opcoes = useMemo(() => opcoesDeFiltro(posts), [posts]);
  const temFiltro = opcoes.formatos.length > 1 || opcoes.redes.length > 1;

  const porDia = useMemo(() => {
    const m = new Map<string, PostMarcado[]>();
    for (const p of posts) {
      const d = diaDoPost(p);
      if (!d || !passaNoFiltro(p, filtro)) continue;
      const marca = marcaDoPost(p, !pronta || !!comMidia?.has(p.id), hoje);
      const lista = m.get(d);
      if (lista) lista.push({ post: p, dia: d, marca }); else m.set(d, [{ post: p, dia: d, marca }]);
    }
    for (const lista of m.values()) lista.sort((a, b) => (a.post.scheduled_time ?? "99").localeCompare(b.post.scheduled_time ?? "99"));
    return m;
  }, [posts, filtro, comMidia, pronta, hoje]);

  const casas = useMemo(() => casasDoMes(mes), [mes]);
  const semana = useMemo(() => diasDaSemana(dia), [dia]);
  const doDia = porDia.get(dia) ?? [];

  /* MELHOR HORÁRIO só com dado de verdade (Walter, 29/12/2026): aparece se o
     Instagram está conectado e há posts suficientes pra conta fazer sentido
     (bestTimesFromMedia devolve null abaixo disso). Sem dado, não chuta. */
  const { data: conexao } = useSocialConnection();
  const { data: midiasIG } = useMediaInsights();
  const melhorHora = useMemo(() => (conexao ? bestTimesFromMedia(midiasIG) : null), [conexao, midiasIG]);

  const abrir = (id: string) => navigate(`/app/criando?post=${id}`);
  // O Criando lê este estado e abre "Começar um post" já com a data.
  const novoNoDia = (d: string) => navigate("/app/criando", { state: { novoNoDia: d } });

  const andar = (n: number) => {
    if (visao === "semana") onDia(somarDias(dia, 7 * n));
    else setMes(somarMeses(mes, n));
  };
  const rotuloTopo = (() => {
    if (visao === "mes") { const [a, m] = mes.split("-").map(Number); return `${MESES[m - 1]} de ${a}`; }
    const a = partes(semana[0]), b = partes(semana[6]);
    return a.m === b.m ? `${a.d} a ${b.d} de ${MESES_CURTO[b.m - 1]}` : `${a.d} de ${MESES_CURTO[a.m - 1]} a ${b.d} de ${MESES_CURTO[b.m - 1]}`;
  })();
  const foraDeHoje = dia !== hoje || (visao === "mes" && mes !== hoje.slice(0, 7));

  /* ARRASTAR A FOLHA PRO LADO troca o dia, como passar stories. Só vale gesto
     claramente horizontal, pra não brigar com a rolagem da página. */
  const toque = useRef<{ x: number; y: number } | null>(null);
  const aoTocar = (e: React.TouchEvent) => { toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const aoSoltar = (e: React.TouchEvent) => {
    const ini = toque.current; toque.current = null;
    if (!ini) return;
    const dx = e.changedTouches[0].clientX - ini.x, dy = e.changedTouches[0].clientY - ini.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    onDia(somarDias(dia, dx < 0 ? 1 : -1));
  };

  const mover = async (p: Post, destino: string) => {
    const antes = p.scheduled_date?.slice(0, 10) ?? null;
    setMovendo(null);
    if (!destino || destino === antes) return;
    try {
      await onRemarcar(p.id, destino);
      toast.success(`Movido pra ${diaCurto(destino)}.`, antes ? { action: { label: "Desfazer", onClick: () => { void onRemarcar(p.id, antes).catch(() => toast.error("Não deu pra desfazer.")); } } } : undefined);
    } catch {
      toast.error("Não deu pra mudar o dia. Tente de novo.");
    }
  };

  if (carregando) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Carregando o calendário">
        <div>
          <Espiral />
          <section className="rounded-[22px] border border-border bg-card px-3.5 pb-3.5 pt-6">
            <Skeleton className="mb-3 h-11 rounded-2xl" />
            <Skeleton className="mb-3 h-11 rounded-2xl" />
            <div className="grid grid-cols-7 gap-0.5">
              {Array.from({ length: 35 }, (_, i) => <Skeleton key={i} className="h-12 rounded-xl" />)}
            </div>
          </section>
        </div>
        <Skeleton className="h-36 rounded-[22px]" />
      </div>
    );
  }

  const chip = (ativo: boolean) => cn("flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold", ativo ? "tom-forte" : "tom-claro");

  return (
    <div className="space-y-4" style={tomVars("azul")} data-tour="metas-calendario">
      <div>
        <Espiral />
        <section className="rounded-[22px] border border-border bg-card px-3.5 pb-3.5 pt-6">
          <div className="mb-2.5 grid grid-cols-[1fr_1fr_auto] gap-2">
            {(["mes", "semana"] as const).map((v) => (
              <button key={v} type="button" onClick={() => trocarVisao(v)} aria-pressed={visao === v}
                className={cn("h-11 rounded-2xl text-[0.875rem] font-body font-extrabold", visao === v ? "tom-forte" : "tom-claro")}>
                {v === "mes" ? "Mês" : "Semana"}
              </button>
            ))}
            <button type="button" onClick={() => { onDia(hoje); setMes(hoje.slice(0, 7)); }} disabled={!foraDeHoje}
              className="h-11 rounded-2xl border border-border px-4 text-[0.875rem] font-body font-extrabold disabled:opacity-40">Hoje</button>
          </div>

          <div className="mb-2.5 flex items-center gap-2">
            <button type="button" onClick={() => andar(-1)} aria-label={visao === "mes" ? "Mês anterior" : "Semana anterior"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border"><ChevronLeft className="h-4 w-4" /></button>
            <p className="min-w-0 flex-1 truncate text-center font-display text-[1.1875rem] font-extrabold" aria-live="polite">{rotuloTopo}</p>
            <button type="button" onClick={() => andar(1)} aria-label={visao === "mes" ? "Próximo mês" : "Próxima semana"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border"><ChevronRight className="h-4 w-4" /></button>
          </div>

          {temFiltro && (
            /* A fila de filtros rola de lado DENTRO do cartão (como as abas do
               Instagram); a página não ganha rolagem lateral. */
            <div className="scrollbar-none -mx-3.5 mb-2.5 flex gap-1.5 overflow-x-auto px-3.5" role="group" aria-label="Filtrar o calendário">
              <button type="button" onClick={() => setFiltro({ formato: null, rede: null })} aria-pressed={!filtro.formato && !filtro.rede} className={chip(!filtro.formato && !filtro.rede)}>Tudo</button>
              {opcoes.formatos.length > 1 && opcoes.formatos.map((f) => {
                const on = filtro.formato === f;
                return (
                  <button key={f} type="button" aria-pressed={on} style={formatColorVars(f)}
                    onClick={() => setFiltro((x) => ({ ...x, formato: on ? null : f }))}
                    className={cn("flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold", on ? FORMAT_CHIP_SOLID_CLASS : FORMAT_CHIP_SOFT_CLASS)}>
                    <span aria-hidden className={cn("h-2 w-2 rounded-full", on ? "bg-current" : FORMAT_DOT_CLASS)} /> {FORMAT_LABELS[f] ?? f}
                  </button>
                );
              })}
              {opcoes.redes.length > 1 && opcoes.redes.map((r) => {
                const on = filtro.rede === r;
                return <button key={r} type="button" aria-pressed={on} onClick={() => setFiltro((x) => ({ ...x, rede: on ? null : r }))} className={chip(on)}>{REDES[r] ?? r}</button>;
              })}
            </div>
          )}

          {visao === "mes" ? (
            <>
              <div className="mb-1 grid grid-cols-7 text-center text-[0.6875rem] font-body font-extrabold text-muted-foreground">
                {SEMANA.map((s) => <span key={s}>{s}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {casas.map((k, i) => {
                  if (!k) return <span key={`v${i}`} className="h-12" />;
                  const lista = porDia.get(k) ?? [];
                  const ehHoje = k === hoje;
                  const escolhido = k === dia;
                  const alerta = lista.some((x) => x.marca === "atrasado") ? "bg-[#C8102E]" : lista.some((x) => x.marca === "aprovacao" || x.marca === "semmidia") ? "bg-[#F59E0B]" : null;
                  const numero = Number(k.slice(8));
                  return (
                    <button key={k} type="button" onClick={() => onDia(k)} aria-pressed={escolhido}
                      aria-label={`${numero}, ${lista.length} ${lista.length === 1 ? "post" : "posts"}${alerta ? ", com pendência" : ""}${buracos.has(k) ? ", dia livre" : ""}`}
                      className={cn("relative flex h-12 flex-col items-center justify-center gap-[3px] rounded-xl border text-[0.8125rem] font-body font-extrabold",
                        ehHoje ? "tom-forte border-transparent" : escolhido ? "tom-claro border-transparent" : "border-transparent text-foreground",
                        escolhido && ehHoje && "ring-2 ring-[#0061EE] ring-offset-2 ring-offset-card",
                        buracos.has(k) && !ehHoje && !escolhido && "border-dashed border-[#0061EE]/60")}>
                      {numero}
                      <span className="flex h-[7px] items-center gap-[2px]">
                        {lista.slice(0, 3).map(({ post: p, marca }) => (
                          /* Cheia = já saiu. Aro = ainda vai sair. */
                          <span key={p.id} style={formatColorVars(p.format)} className={cn("h-[6px] w-[6px] rounded-full",
                            marca === "publicado"
                              ? (ehHoje ? "bg-white" : FORMAT_DOT_CLASS)
                              : cn("border-[1.5px]", ehHoje ? "border-white" : "border-[color:var(--fmt)] dark:border-[color:var(--fmt-dark)]"))} />
                        ))}
                        {lista.length > 3 && <span className={cn("h-[4px] w-[4px] rounded-full", ehHoje ? "bg-white/70" : "bg-muted-foreground/60")} />}
                      </span>
                      {alerta && <span aria-hidden className={cn("absolute right-1 top-1 h-[7px] w-[7px] rounded-full ring-2 ring-card", alerta)} />}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] font-body font-semibold text-muted-foreground">
                <span className="flex items-center gap-1"><i className="h-[7px] w-[7px] rounded-full bg-muted-foreground" /> saiu</span>
                <span className="flex items-center gap-1"><i className="h-[7px] w-[7px] rounded-full border-[1.5px] border-muted-foreground" /> vai sair</span>
                <span className="flex items-center gap-1"><i className="h-[7px] w-[7px] rounded-full bg-[#C8102E]" /> atrasado</span>
                <span className="flex items-center gap-1"><i className="h-[7px] w-[7px] rounded-full bg-[#F59E0B]" /> pendência</span>
                {buracos.size > 0 && <span className="flex items-center gap-1"><i className="h-[9px] w-[9px] rounded-[3px] border border-dashed border-[#0061EE]" /> dia livre</span>}
              </p>
            </>
          ) : (
            /* SEMANA EM AGENDA: os sete dias em pé, um embaixo do outro. São no
               máximo sete blocos, então não precisa de lista virtual. */
            <ol className="divide-y divide-border">
              {semana.map((k, i) => {
                const lista = porDia.get(k) ?? [];
                const ehHoje = k === hoje;
                return (
                  <li key={k} className="flex gap-2.5 py-1.5">
                    <button type="button" onClick={() => onDia(k)} aria-pressed={k === dia} aria-label={diaPorExtenso(k)}
                      className={cn("flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl text-[0.6875rem] font-body font-extrabold leading-none",
                        ehHoje ? "tom-forte" : k === dia ? "tom-claro" : "text-muted-foreground")}>
                      {SEMANA[i]}
                      <span className={cn("mt-0.5 text-[1.0625rem]", !ehHoje && k !== dia && "text-foreground")}>{Number(k.slice(8))}</span>
                    </button>
                    <div className="min-w-0 flex-1">
                      {lista.length > 0 && (
                        <ul>{lista.map((item) => <LinhaPost key={item.post.id} item={item} onAbrir={abrir} onMover={setMovendo} />)}</ul>
                      )}
                      {k >= hoje ? (
                        <button type="button" onClick={() => novoNoDia(k)}
                          className={cn("flex h-11 w-full items-center gap-1.5 rounded-2xl px-3 text-[0.8125rem] font-body font-extrabold",
                            buracos.has(k) ? "border border-dashed border-[#0061EE]/60 text-[#0047B3] dark:text-blue-300" : "text-muted-foreground")}>
                          <Plus className="h-4 w-4" /> {buracos.has(k) ? "Dia livre: marcar post" : lista.length ? "Mais um post" : "Marcar post"}
                        </button>
                      ) : lista.length === 0 && (
                        <p className="flex h-12 items-center text-[0.8125rem] font-body text-muted-foreground">Nada saiu.</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      {visao === "mes" && (
        <section id="folha-do-dia" className="scroll-mt-24 rounded-[22px] border border-border bg-card py-3.5 pl-11 pr-3" style={PAUTA}
          onTouchStart={aoTocar} onTouchEnd={aoSoltar}>
          <div className="flex items-center gap-1">
            <p className="min-w-0 flex-1 font-display text-[1.0625rem] font-extrabold leading-7 first-letter:uppercase" aria-live="polite">
              {diaPorExtenso(dia)} {dia === hoje && <span className="text-[0.75rem] text-[#0047B3] dark:text-blue-300">hoje</span>}
            </p>
            <button type="button" onClick={() => onDia(somarDias(dia, -1))} aria-label="Dia anterior" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-muted-foreground"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" onClick={() => onDia(somarDias(dia, 1))} aria-label="Próximo dia" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-muted-foreground"><ChevronRight className="h-4 w-4" /></button>
          </div>
          {doDia.length === 0 ? (
            <p className="text-[0.875rem] font-body leading-7 text-muted-foreground">
              {dia < hoje ? "Nada saiu neste dia." : buracos.has(dia) ? "Dia livre, e ainda falta post pra meta da semana." : "Nada marcado."}
            </p>
          ) : (
            <ul>{doDia.map((item) => <LinhaPost key={item.post.id} item={item} onAbrir={abrir} onMover={setMovendo} />)}</ul>
          )}
          {dia >= hoje && melhorHora && (
            <p className="text-[0.75rem] font-body font-semibold leading-7 text-muted-foreground">
              Seus melhores horários: <span className="text-foreground">{melhorHora.slots.join(", ")}</span>, pelo seu Instagram.
            </p>
          )}
          {dia >= hoje && (
            <button type="button" onClick={() => novoNoDia(dia)}
              className="tom-forte mt-1.5 flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl text-[0.875rem] font-body font-extrabold active:scale-[0.98] transition-transform">
              <Plus className="h-4 w-4" strokeWidth={2.5} /> Novo post neste dia
            </button>
          )}
        </section>
      )}

      <FolhaMover post={movendo} hoje={hoje} onFechar={() => setMovendo(null)} onMover={mover} />
    </div>
  );
}

/* MUDAR O DIA NO DEDO (Walter, 29/12/2026). Arrastar dentro de uma grade de
   45px no celular erra o dia e briga com a rolagem; uma folha que sobe com os
   atalhos mais usados e o seletor de data do próprio aparelho resolve em dois
   toques. Só muda a data marcada, igual ao arrastar do calendário do Criando. */
function FolhaMover({ post, hoje, onFechar, onMover }: { post: Post | null; hoje: string; onFechar: () => void; onMover: (p: Post, dia: string) => void }) {
  const atual = post?.scheduled_date?.slice(0, 10) ?? "";
  const [data, setData] = useState(atual);
  useEffect(() => { setData(atual); }, [atual, post?.id]);
  // Atrasado parte de hoje; o resto parte do dia em que já está.
  const base = atual && atual > hoje ? atual : hoje;
  const atalhos = [
    { rotulo: "Hoje", dia: hoje },
    { rotulo: "Amanhã", dia: somarDias(hoje, 1) },
    { rotulo: "Um dia depois", dia: somarDias(base, 1) },
    { rotulo: "Segunda que vem", dia: somarDias(segundaDaSemana(hoje), 7) },
    { rotulo: "Uma semana depois", dia: somarDias(base, 7) },
  ].filter((a, i, todos) => a.dia !== atual && todos.findIndex((b) => b.dia === a.dia) === i);
  return (
    <Sheet open={!!post} onOpenChange={(aberto) => { if (!aberto) onFechar(); }}>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]" style={tomVars("azul")}>
        <SheetHeader className="text-left">
          <SheetTitle className="font-display text-[1.25rem] font-extrabold">Mudar o dia</SheetTitle>
          <SheetDescription className="truncate text-[0.875rem] font-body">
            {post?.title || "Sem título"}{atual ? `, marcado pra ${diaCurto(atual)}` : ""}
          </SheetDescription>
        </SheetHeader>
        {post && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {atalhos.map((a) => (
                <button key={a.rotulo} type="button" onClick={() => onMover(post, a.dia)}
                  className="tom-claro flex h-14 flex-col items-center justify-center rounded-2xl text-[0.875rem] font-body font-extrabold leading-tight active:scale-[0.98] transition-transform">
                  {a.rotulo}
                  <span className="text-[0.75rem] font-semibold opacity-80">{diaCurto(a.dia)}</span>
                </button>
              ))}
            </div>
            <label className="block text-[0.8125rem] font-body font-bold">
              Outro dia
              <span className="mt-1 flex gap-2">
                <input type="date" value={data} onChange={(e) => setData(e.target.value)}
                  className="h-12 min-w-0 flex-1 rounded-2xl border border-border bg-card px-3 text-[1rem] font-body" />
                <button type="button" disabled={!data || data === atual} onClick={() => onMover(post, data)}
                  className="tom-forte h-12 shrink-0 rounded-2xl px-5 text-[0.875rem] font-body font-extrabold disabled:opacity-40">Mover</button>
              </span>
            </label>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
