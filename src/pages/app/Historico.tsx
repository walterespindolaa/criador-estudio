import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Archive, ArrowDown, ArrowUp, Loader2, Minus, Repeat2, RotateCcw, Search, X } from "lucide-react";
import { toast } from "sonner";
import { TituloTela } from "@/components/TituloTela";
import { Capa } from "@/components/historico/Capa";
import { DetalheDoPost } from "@/components/historico/DetalheDoPost";
import { RepurposeSheet } from "@/components/kanban/RepurposeSheet";
import { confirmar } from "@/components/shared/Confirm";
import { PlatformIcon } from "@/components/shared/PlatformIcon";
import { usePillars } from "@/hooks/usePillars";
import { useHistoricoPosts, useJuntarPilares, useJuntarPilaresDisponivel, useLeiturasIg, type PostHistorico } from "@/hooks/useHistorico";
import { type Post } from "@/hooks/usePosts";
import { FORMAT_LABELS } from "@/lib/constants";
import { hojeBR } from "@/lib/date-br";
import { FORMAT_CHIP_SOFT_CLASS, formatColorVars } from "@/lib/format-colors";
import {
  PERIODOS, casaBusca, compacto, dentro, janelas, media, numerosDoPost, pilaresRepetidos, porMes, porque, resumir, segundaVida,
  temNumeros, variacao,
  type Criterio, type Numeros, type Periodo,
} from "@/lib/historico";
import { cn } from "@/lib/utils";
import { tomVars } from "@/lib/visualCriador";

/* ═══════════════════════════════════════════════════════════════════════════
   HISTÓRICO (Walter, 29/12/2026: "faça a página de relatórios e histórico ser
   mais útil também").

   Em 07/11 a tela virou "o que funcionou e por quê", com pódio, barras e
   gráfico mês a mês. Isso ficou igual ao Relatórios. Agora cada tela tem um
   papel: o Relatórios lê o período e diz o que fazer; o Histórico é a MEMÓRIA
   de tudo que foi publicado. Aqui a pessoa acha um post antigo (busca no
   título, no gancho e na legenda), vê os números dele e reaproveita.

   O que mudou: abre em "Tudo", linha do tempo por mês com capa, ordenar por
   data ou por resultado (o pódio virou ordenação), cada item abre o post com
   os números, e no topo aparecem os posts antigos que renderam acima da média
   e merecem uma segunda vida. As contas ficam em src/lib/historico.ts.
   ═══════════════════════════════════════════════════════════════════════════ */

type Linha = { p: PostHistorico; n: Numeros; capa: string | null; link: string | null };
type Ordem = "recentes" | "antigos" | Criterio;

const ORDENS: { key: Ordem; label: string }[] = [
  { key: "recentes", label: "Mais recentes" },
  { key: "antigos", label: "Mais antigos" },
  { key: "alcance", label: "Mais alcance" },
  { key: "salvos", label: "Mais salvos" },
  { key: "compart", label: "Mais compartilhados" },
  { key: "seguidores", label: "Mais seguidores" },
];
const ROTULO: Record<Criterio, string> = { alcance: "alcance", salvos: "salvos", compart: "compart.", seguidores: "seguid." };
const NOME_REDE: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn" };
const PAGINA = 30;

const formatoDe = (f: string | null) => FORMAT_LABELS[f ?? ""] ?? f ?? "Post";
const redeDe = (r: string) => NOME_REDE[r] ?? r.charAt(0).toUpperCase() + r.slice(1);
const dataCurta = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }) : "-");
const mesCurto = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { month: "short", year: "numeric", timeZone: "America/Sao_Paulo" }).replace(".", "") : "");

const cartao = "rounded-[22px] border border-border bg-card";
// Seletores com 44px de toque e letra de 16px: com menos que isso o iPhone dá zoom na tela ao abrir o seletor.
const sel = "shrink-0 snap-start h-11 rounded-2xl border border-border bg-card pl-3.5 pr-8 text-[1rem] font-body font-semibold text-foreground appearance-none bg-no-repeat bg-[right_0.6rem_center] bg-[length:10px] max-w-[11rem] truncate";
const setinha = { backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%23666' stroke-width='1.6' fill='none'/%3E%3C/svg%3E\")" };

const Historico = () => {
  const { data: posts = [], isLoading } = useHistoricoPosts();
  const ids = useMemo(() => posts.map((p) => p.id), [posts]);
  const { data: leituras } = useLeiturasIg(ids);
  const { pillars } = usePillars();
  const { data: podeJuntar = false } = useJuntarPilaresDisponivel();
  const juntar = useJuntarPilares();
  const [params, setParams] = useSearchParams();

  const [periodo, setPeriodo] = useState<Periodo>("tudo");
  const [formato, setFormato] = useState("");
  const [pilar, setPilar] = useState("");
  const [rede, setRede] = useState("");
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("recentes");
  const [quantos, setQuantos] = useState(PAGINA);
  const [reaproveitar, setReaproveitar] = useState<{ p: PostHistorico; modo: "repurpose" | "recycle" } | null>(null);
  // A lista filtra com um passo de atraso: o campo responde na hora mesmo com centenas de posts.
  const buscaLenta = useDeferredValue(busca);

  const hoje = hojeBR();
  const nomePilar = useMemo(() => Object.fromEntries(pillars.map((p) => [p.id, p.name])) as Record<string, string>, [pillars]);

  const linhas = useMemo<Linha[]>(() => posts.map((p) => {
    const l = leituras?.get(p.id);
    return { p, n: numerosDoPost(p, l?.metrics), capa: p.cover_url || l?.thumbnail_url || null, link: p.ig_permalink || l?.permalink || null };
  }), [posts, leituras]);

  const formatosPresentes = useMemo(() => [...new Set(posts.map((p) => p.format).filter(Boolean) as string[])], [posts]);
  const redesPresentes = useMemo(() => [...new Set(posts.map((p) => p.platform).filter(Boolean) as string[])], [posts]);

  const j = useMemo(() => janelas(periodo, hoje), [periodo, hoje]);

  // Tudo que a tela mostra sai daqui: todos os filtros valem pra todos os blocos.
  const { atuais, anteriores } = useMemo(() => {
    const casa = (l: Linha) =>
      (!formato || l.p.format === formato) && (!pilar || l.p.pillar_id === pilar) && (!rede || l.p.platform === rede)
      && casaBusca(l.p, buscaLenta);
    const filtradas = linhas.filter(casa);
    return {
      atuais: filtradas.filter((l) => dentro(l.p.published_at, j.atual)),
      anteriores: j.antes ? filtradas.filter((l) => dentro(l.p.published_at, j.antes)) : [],
    };
  }, [linhas, formato, pilar, rede, buscaLenta, j]);

  const r = useMemo(() => resumir(atuais), [atuais]);
  const ra = useMemo(() => (j.antes ? resumir(anteriores) : null), [anteriores, j.antes]);

  const porData = ordem === "recentes" || ordem === "antigos";
  const ordenadas = useMemo(() => {
    const quandoMs = (l: Linha) => (l.p.published_at ? Date.parse(l.p.published_at) || 0 : 0);
    if (ordem === "recentes") return [...atuais].sort((a, b) => quandoMs(b) - quandoMs(a));
    if (ordem === "antigos") return [...atuais].sort((a, b) => quandoMs(a) - quandoMs(b));
    // Por resultado: quem não tem o número vai pro fim (null não vira zero).
    return [...atuais].sort((a, b) => (b.n[ordem] ?? -1) - (a.n[ordem] ?? -1) || quandoMs(b) - quandoMs(a));
  }, [atuais, ordem]);
  const meses = useMemo(() => (porData ? porMes(ordenadas) : []), [ordenadas, porData]);

  /* Segunda vida olha a conta inteira (não o filtro): a ideia é lembrar de um
     post antigo bom justamente quando a pessoa não está procurando por ele. */
  const voltar = useMemo(() => segundaVida(linhas, hoje), [linhas, hoje]);

  const repetidos = useMemo(() => {
    const cont: Record<string, number> = {};
    for (const p of posts) if (p.pillar_id) cont[p.pillar_id] = (cont[p.pillar_id] ?? 0) + 1;
    return pilaresRepetidos(pillars.map((p) => ({ id: p.id, name: p.name, position: p.position })), cont);
  }, [pillars, posts]);

  // Filtro novo volta pra primeira página.
  useEffect(() => { setQuantos(PAGINA); }, [periodo, formato, pilar, rede, buscaLenta, ordem]);

  /* Paginação: 30 por vez. Perto do fim da lista carrega mais sozinho; o botão
     fica de reserva (e pra quem navega por teclado). Renderizar centenas de
     capas de uma vez travava a rolagem no celular. */
  const temMais = ordenadas.length > quantos;
  const sentinela = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinela.current;
    if (!el || !temMais || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) setQuantos((q) => q + PAGINA); }, { rootMargin: "500px" });
    io.observe(el);
    return () => io.disconnect();
  }, [temMais, quantos]);

  /* O post aberto mora na URL (?post=ID): o Relatórios manda pra cá com o
     post já aberto e o voltar do celular fecha a ficha em vez de sair da tela.
     Quando a ficha foi aberta daqui, fechar é voltar um passo (senão sobrava
     um "voltar" morto no histórico do navegador). */
  const navigate = useNavigate();
  const location = useLocation();
  const abertoId = params.get("post");
  const aberto = useMemo(() => (abertoId ? linhas.find((l) => l.p.id === abertoId) ?? null : null), [abertoId, linhas]);
  const abrir = (id: string) => { const n = new URLSearchParams(params); n.set("post", id); setParams(n, { state: { daLista: true } }); };
  const fechar = () => {
    if ((location.state as { daLista?: boolean } | null)?.daLista) { navigate(-1); return; }
    const n = new URLSearchParams(params); n.delete("post"); setParams(n, { replace: true });
  };

  const juntarAgora = async () => {
    const lista = repetidos.map((g) => `${g.saem.map((s) => `"${s.name}"`).join(", ")} vira "${g.fica.name}"`).join(". ");
    if (!(await confirmar({ titulo: "Juntar os pilares repetidos?", descricao: `${lista}. Os posts e as ideias passam pro pilar que fica e o repetido some.`, acao: "Juntar" }))) return;
    try {
      const n = await juntar.mutateAsync(repetidos.map((g) => ({ fica: g.fica.id, saem: g.saem.map((s) => s.id) })));
      toast.success(`Pilares juntados. ${n} ${n === 1 ? "item mudou" : "itens mudaram"} de pilar.`);
      if (pilar && repetidos.some((g) => g.saem.some((s) => s.id === pilar))) setPilar("");
    } catch (e) {
      toast.error(e instanceof Error && /permiss/.test(e.message) ? "Você não tem permissão pra mexer nos pilares desta conta." : "Não deu pra juntar agora. Tenta de novo.");
    }
  };

  if (isLoading) return <div className="py-24 text-center"><Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" /></div>;

  if (posts.length === 0) {
    return (
      <div className="max-w-4xl pb-24 md:pb-0" style={tomVars("verde")}>
        <div className="md:hidden mb-5"><TituloTela tom="verde" icone={Archive} titulo="Histórico" /></div>
        <div className="rounded-[22px] border border-dashed border-border p-8 text-center">
          <p className="font-display text-lg font-extrabold text-foreground">Seu histórico começa no primeiro post</p>
          <p className="mx-auto mt-1 max-w-sm text-[0.875rem] font-body text-muted-foreground">Tudo que você marcar como publicado fica guardado aqui, com os números, pra achar e reaproveitar depois.</p>
          <Link to="/app/criando" className="tom-forte mt-4 inline-flex h-11 items-center justify-center rounded-2xl px-5 text-[0.8125rem] font-body font-extrabold">Ir pro quadro de produção</Link>
        </div>
      </div>
    );
  }

  const criterio: Criterio = porData ? "alcance" : ordem;
  const filtrando = !!(formato || pilar || rede || busca.trim() || periodo !== "tudo");
  const limpar = () => { setFormato(""); setPilar(""); setRede(""); setBusca(""); setPeriodo("tudo"); };
  /* Uma linha sobre o resultado, comparando com a média da CONTA (não do
     filtro). O "porquê" do pódio antigo respondia "acima da sua média" até
     pra post abaixo dela; aqui só elogia quem passou da média. */
  const mediaAlcance = media(linhas, "alcance");
  const motivoDe = (l: Linha): { texto: string; bom: boolean } | null => {
    if (l.n.alcance == null || mediaAlcance == null || linhas.filter((x) => x.n.alcance != null).length < 3) return null;
    if (l.n.alcance >= mediaAlcance) return { texto: porque(l, "alcance", linhas), bom: true };
    return { texto: `abaixo da sua média de alcance (${compacto(Math.round(mediaAlcance))})`, bom: false };
  };

  const comp = (agora: number | null, antes: number | null | undefined) => {
    const v = ra ? variacao(agora, antes ?? null) : null;
    if (v == null) return null;
    return (
      <span className={cn("inline-flex items-center gap-0.5", v > 0 ? "text-emerald-700 dark:text-emerald-400" : v < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
        {v > 0 ? <ArrowUp className="h-3.5 w-3.5" /> : v < 0 ? <ArrowDown className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
        {v === 0 ? "igual" : `${v > 0 ? "subiu" : "caiu"} ${Math.abs(v)}%`}
      </span>
    );
  };
  const difPosts = ra ? r.posts - ra.posts : null;

  let restam = quantos;
  const item = (l: Linha, posicao?: number) => (
    <li key={l.p.id} className={cn(cartao, "flex flex-wrap items-center gap-x-3 gap-y-2 p-3")}>
      <button type="button" onClick={() => abrir(l.p.id)} className="flex min-w-0 flex-1 basis-[14rem] items-start gap-3 text-left">
        <span className="relative shrink-0">
          <Capa src={l.capa} formato={l.p.format} className="w-14" />
          {posicao != null && <span className="tom-forte absolute -left-1.5 -top-1.5 grid h-6 min-w-6 place-items-center rounded-full px-1 font-display text-[0.6875rem] font-extrabold">{posicao}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-body text-[0.9375rem] font-extrabold leading-tight text-foreground">{l.p.title || "Sem título"}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.75rem] font-body text-muted-foreground">
            <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-extrabold", FORMAT_CHIP_SOFT_CLASS)} style={formatColorVars(l.p.format)}>{formatoDe(l.p.format)}</span>
            <PlatformIcon platform={l.p.platform ?? "instagram"} size="sm" className="shrink-0" />
            <span>{dataCurta(l.p.published_at)}</span>
          </span>
          {temNumeros(l.n) ? (
            <span className="mt-1 block text-[0.75rem] font-body tabular-nums text-muted-foreground">
              {(["alcance", "salvos", "compart"] as Criterio[]).concat(criterio === "seguidores" ? ["seguidores"] : []).filter((c) => l.n[c] != null).map((c, i) => (
                <span key={c}>{i > 0 && " · "}<b className={cn("text-foreground", !porData && c === criterio && "text-[color:var(--tom-texto)] dark:text-emerald-400")}>{c === "seguidores" ? `+${l.n.seguidores}` : compacto(l.n[c])}</b> {c === "salvos" && l.n.salvos === 1 ? "salvo" : ROTULO[c]}</span>
              ))}
            </span>
          ) : <span className="mt-1 block text-[0.75rem] font-body text-muted-foreground">sem números ainda</span>}
        </span>
      </button>
      <button type="button" onClick={() => setReaproveitar({ p: l.p, modo: "repurpose" })}
        className="ml-[4.25rem] inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-foreground px-4 text-[0.8125rem] font-body font-extrabold text-background sm:ml-0">
        <Repeat2 className="h-4 w-4" /> Reaproveitar
      </button>
    </li>
  );

  return (
    <div className="max-w-4xl pb-24 md:pb-0" style={tomVars("verde")}>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="space-y-5">
        <div className="md:hidden">
          <TituloTela tom="verde" icone={Archive} titulo="Histórico" />
          <p className="mt-1 text-[0.8125rem] font-body text-muted-foreground">Tudo que você publicou, pra achar e reaproveitar.</p>
        </div>

        {/* BUSCA E FILTROS */}
        <div data-tour="historico-filtros" className="space-y-2">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} type="search" enterKeyHint="search" placeholder="Buscar no título, gancho ou legenda"
              className="h-12 w-full rounded-2xl border border-border bg-card pl-10 pr-12 text-[1rem] font-body text-foreground outline-none placeholder:text-muted-foreground focus:border-[color:var(--tom-forte)] [&::-webkit-search-cancel-button]:hidden" />
            {busca && (
              <button type="button" onClick={() => setBusca("")} aria-label="Limpar busca" className="absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center text-muted-foreground">
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
          <div className="flex gap-1.5 overflow-x-auto snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {PERIODOS.map((o) => (
              <button key={o.key} type="button" onClick={() => setPeriodo(o.key)} aria-pressed={periodo === o.key}
                className={cn("shrink-0 snap-start h-11 rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold whitespace-nowrap transition-colors",
                  periodo === o.key ? "tom-forte" : "tom-claro")}>{o.label}</button>
            ))}
          </div>
          {/* Walter, 29/12/2026: a fila rolava de lado sem avisar e o filtro "Rede"
              aparecia cortado na borda no iPhone (o "Pilar" nem aparecia). Agora os
              filtros quebram de linha: todos ficam à vista, sem arrastar. */}
          <div className="flex flex-wrap gap-1.5">
            <select aria-label="Ordenar por" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)} className={sel} style={setinha}>
              {ORDENS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
            {formatosPresentes.length > 1 && (
              <select aria-label="Formato" value={formato} onChange={(e) => setFormato(e.target.value)} className={sel} style={setinha}>
                <option value="">Formato</option>
                {formatosPresentes.map((f) => <option key={f} value={f}>{formatoDe(f)}</option>)}
              </select>
            )}
            {redesPresentes.length > 1 && (
              <select aria-label="Rede" value={rede} onChange={(e) => setRede(e.target.value)} className={sel} style={setinha}>
                <option value="">Rede</option>
                {redesPresentes.map((p) => <option key={p} value={p}>{redeDe(p)}</option>)}
              </select>
            )}
            {pillars.length > 0 && (
              <select aria-label="Pilar" value={pilar} onChange={(e) => setPilar(e.target.value)} className={sel} style={setinha}>
                <option value="">Pilar</option>
                {pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
            {filtrando && (
              <button type="button" onClick={limpar} className="shrink-0 snap-start inline-flex h-11 items-center gap-1 rounded-2xl px-3 text-[0.8125rem] font-body font-extrabold text-muted-foreground">
                <X className="h-4 w-4" /> Limpar
              </button>
            )}
          </div>
        </div>

        {/* MERECEM UMA SEGUNDA VIDA: some durante a busca pra não atrapalhar quem está procurando. */}
        {voltar.length > 0 && !filtrando && (
          <section>
            <div className="mb-2.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="font-display text-lg font-extrabold text-foreground">Merecem uma segunda vida</h2>
              <span className="text-[0.75rem] font-body text-muted-foreground">antigos que renderam acima da sua média</span>
            </div>
            <div className="-mx-1 flex gap-2.5 overflow-x-auto snap-x snap-mandatory px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {voltar.map(({ x: l, vezes, por }) => (
                <article key={l.p.id} className={cn(cartao, "flex w-[17rem] max-w-[82%] shrink-0 snap-start flex-col p-3")}>
                  <button type="button" onClick={() => abrir(l.p.id)} className="flex items-start gap-3 text-left">
                    <Capa src={l.capa} formato={l.p.format} className="w-14" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-body text-[0.9375rem] font-extrabold leading-tight text-foreground">{l.p.title || "Sem título"}</span>
                      <span className="mt-1 block text-[0.8125rem] font-body font-bold leading-snug text-[color:var(--tom-texto)] dark:text-emerald-400">
                        {vezes.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x {por === "alcance" ? "o seu alcance médio" : "os seus salvos médios"}
                      </span>
                      <span className="mt-0.5 block text-[0.75rem] font-body text-muted-foreground">{formatoDe(l.p.format)} · {mesCurto(l.p.published_at)}</span>
                    </span>
                  </button>
                  <button type="button" onClick={() => setReaproveitar({ p: l.p, modo: "recycle" })}
                    className="tom-forte mt-3 inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold">
                    <RotateCcw className="h-4 w-4" /> Repostar com gancho novo
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* TOTAIS DO QUE ESTÁ NA TELA */}
        <section>
          <div className="mb-2.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-display text-lg font-extrabold text-foreground">{filtrando ? "Totais do filtro" : "Tudo que você publicou"}</h2>
            {ra && <span className="text-[0.75rem] font-body text-muted-foreground">comparado com o período anterior</span>}
          </div>
          <div data-tour="historico-stats" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <Total valor={r.posts.toLocaleString("pt-BR")} rotulo={r.posts === 1 ? "post" : "posts"}
              extra={difPosts == null ? null : <span className={cn("inline-flex items-center gap-0.5", difPosts > 0 ? "text-emerald-700 dark:text-emerald-400" : difPosts < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                {difPosts > 0 ? <ArrowUp className="h-3.5 w-3.5" /> : difPosts < 0 ? <ArrowDown className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                {difPosts === 0 ? "igual" : `${Math.abs(difPosts)} ${difPosts > 0 ? "a mais" : "a menos"}`}
              </span>} />
            <Total valor={r.comNumeros ? compacto(r.alcanceSoma) : "-"} rotulo="alcance somado" extra={comp(r.alcanceSoma, ra?.alcanceSoma)} />
            <Total valor={compacto(r.alcanceMedio)} rotulo="alcance médio por post" extra={comp(r.alcanceMedio, ra?.alcanceMedio)} />
            <Total valor={r.comNumeros ? compacto(r.salvos) : "-"} rotulo="salvamentos" extra={comp(r.salvos, ra?.salvos)} />
          </div>
          {r.posts > 0 && r.comNumeros < r.posts && (
            <p className="mt-2 text-[0.75rem] font-body leading-snug text-muted-foreground">
              {r.posts - r.comNumeros} {r.posts - r.comNumeros === 1 ? "post está" : "posts estão"} sem números e não {r.posts - r.comNumeros === 1 ? "entra" : "entram"} nas médias. Ligue ao Instagram em <Link to="/app/insights" className="-my-3.5 inline-block py-3.5 font-extrabold underline">Insights</Link> ou preencha o resultado no post.
            </p>
          )}
        </section>

        {/* LINHA DO TEMPO */}
        {atuais.length === 0 ? (
          <div className="rounded-[22px] border border-dashed border-border p-8 text-center">
            <p className="font-display text-lg font-extrabold text-foreground">Nada com esse filtro</p>
            <p className="mt-1 text-[0.875rem] font-body text-muted-foreground">{busca.trim() ? "Tente outra palavra ou limpe os filtros." : "Troque o período ou limpe os filtros."}</p>
            <button type="button" onClick={limpar} className="tom-claro mt-4 inline-flex h-11 items-center justify-center rounded-2xl px-5 text-[0.8125rem] font-body font-extrabold">Limpar filtros</button>
          </div>
        ) : (
          <section className="space-y-4">
            {porData ? meses.map((m) => {
              if (restam <= 0) return null;
              const mostra = m.itens.slice(0, restam);
              restam -= mostra.length;
              return (
                <div key={m.chave}>
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-[1.0625rem] font-extrabold text-foreground first-letter:uppercase">{m.nome}</h3>
                    <span className="shrink-0 text-[0.75rem] font-body tabular-nums text-muted-foreground">
                      {m.itens.length} {m.itens.length === 1 ? "post" : "posts"}{m.alcance != null ? ` · ${compacto(m.alcance)} de alcance` : ""}
                    </span>
                  </div>
                  <ul className="space-y-2">{mostra.map((l) => item(l))}</ul>
                </div>
              );
            }) : (
              <div>
                <p className="mb-2 text-[0.75rem] font-body text-muted-foreground">Do maior pro menor em {ORDENS.find((o) => o.key === ordem)?.label.replace("Mais ", "").toLowerCase()}. Quem não tem o número fica no fim.</p>
                <ul className="space-y-2">{ordenadas.slice(0, quantos).map((l, i) => item(l, l.n[criterio] != null ? i + 1 : undefined))}</ul>
              </div>
            )}

            {temMais && (
              <>
                <div ref={sentinela} aria-hidden className="h-px" />
                <button type="button" onClick={() => setQuantos((q) => q + PAGINA)} className="h-11 w-full rounded-2xl border border-border bg-card text-[0.8125rem] font-body font-extrabold text-foreground">
                  Ver mais {Math.min(PAGINA, ordenadas.length - quantos)} de {ordenadas.length - quantos}
                </button>
              </>
            )}
          </section>
        )}

        {/* PILARES REPETIDOS */}
        {repetidos.length > 0 && podeJuntar && (
          <div className="rounded-[22px] border border-border bg-[#FFCF03] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="font-display font-extrabold text-[#0A0A0A]">Seus pilares estão repetidos.</p>
              <p className="text-[0.8125rem] font-body text-[#0A0A0A]/85 mt-0.5">
                {repetidos.map((g) => [g.fica, ...g.saem].map((p) => `"${p.name}"`).join(" e ")).join("; ")}. Isso divide os números no meio.
              </p>
            </div>
            <button type="button" onClick={() => void juntarAgora()} disabled={juntar.isPending}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#0A0A0A] text-white px-4 h-11 text-[0.8125rem] font-body font-extrabold disabled:opacity-60">
              {juntar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Juntar os repetidos
            </button>
          </div>
        )}
      </motion.div>

      <DetalheDoPost
        post={aberto?.p ?? null} numeros={aberto?.n ?? null} capa={aberto?.capa ?? null} link={aberto?.link ?? null}
        pilar={aberto?.p.pillar_id ? nomePilar[aberto.p.pillar_id] ?? null : null}
        motivo={aberto ? motivoDe(aberto) : null}
        onFechar={fechar}
        onReaproveitar={(modo) => { if (aberto) { setReaproveitar({ p: aberto.p, modo }); fechar(); } }}
      />

      {reaproveitar && (
        /* A lista só baixa as colunas leves do post. O Reaproveitar lê título,
           legenda, formato, rede e pilar, que estão todas nelas. */
        <RepurposeSheet open onOpenChange={(o) => { if (!o) setReaproveitar(null); }} originalPost={reaproveitar.p as unknown as Post} mode={reaproveitar.modo} />
      )}
    </div>
  );
};

function Total({ valor, rotulo, extra }: { valor: string; rotulo: string; extra?: ReactNode }) {
  return (
    <div className={cn(cartao, "min-w-0 p-3.5")}>
      <p className="font-display text-[1.625rem] font-extrabold leading-none tabular-nums text-foreground">{valor}</p>
      <p className="mt-1.5 text-[0.75rem] font-body font-bold leading-tight text-muted-foreground">{rotulo}</p>
      {extra && <p className="mt-1 text-[0.75rem] font-body font-extrabold leading-tight">{extra}</p>}
    </div>
  );
}

export default Historico;
