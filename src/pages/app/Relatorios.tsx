import { useMemo, useState, type CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUp, BarChart3, ExternalLink, Flame, Instagram, Lightbulb, Loader2, Minus, RefreshCw, Share2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { TituloTela } from "@/components/TituloTela";
import { Capa } from "@/components/historico/Capa";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { usePillars } from "@/hooks/usePillars";
import { useHistoricoPosts, usePostsEmCriacao, type PostHistorico } from "@/hooks/useHistorico";
import { useSequenciaSemanal } from "@/hooks/useSequencia";
import {
  estadoConexaoIg, useDailyMetrics, useMediaInsights, useSocialAccountOwner, useSocialConnection, useSyncInstagram,
  type MediaInsight,
} from "@/hooks/useSocialInsights";
import { callAIContextBuilder } from "@/lib/ai/claude";
import { FORMAT_LABELS, normalizarFormato } from "@/lib/constants";
import { hojeBR } from "@/lib/date-br";
import { FORMAT_CHIP_SOFT_CLASS, FORMAT_DOT_CLASS, formatColorVars } from "@/lib/format-colors";
import { compacto } from "@/lib/historico";
import {
  PERIODOS_REL, comparar, diaBR, fraseContagem, fraseMedida, intervaloCurto, janelaDoPeriodo, manchete, mediaDe,
  melhoresMomentos, motivoDoPost, noDia, noIntervalo, porChave, proximosPassos, seguidoresNoPeriodo, semanasDoPeriodo,
  somaDe, topPorAlcance,
  type Comparacao, type Fatia, type ItemRel, type Momento, type PeriodoRel,
} from "@/lib/relatorio";
import { gerarRecap } from "@/lib/relatorioRecap";
import { salvarArquivo } from "@/lib/salvarArquivo";
import { somarDiasISO } from "@/lib/sequencia";
import { cn } from "@/lib/utils";
import { tomVars } from "@/lib/visualCriador";

/* ═══════════════════════════════════════════════════════════════════════════
   RELATÓRIOS (Walter, 29/12/2026: "faça a página de relatórios e histórico ser
   mais útil também").

   Antes: 4 cartões (dois deles nem obedeciam ao período), três cartões de
   "campeão", duas listas de frases e seis gráficos. No celular ninguém achava
   a resposta em 5 segundos.

   Agora a tela responde três perguntas, nessa ordem: o que aconteceu (uma
   frase com o número do período e a comparação com o anterior), o que
   funcionou (os posts que mais alcançaram gente, com o motivo) e o que fazer
   agora (2 ou 3 passos tirados dos números por regra, sem IA). O resto vira
   barra simples que cabe em 390px. As contas ficam em src/lib/relatorio.ts.
   ═══════════════════════════════════════════════════════════════════════════ */

const cartao = "rounded-[22px] border border-border bg-card";
const NOME_REDE: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn" };
const nomeFormato = (f: string) => FORMAT_LABELS[f] ?? (f ? f.charAt(0).toUpperCase() + f.slice(1) : "Post");
const nomeRede = (r: string) => NOME_REDE[r] ?? r.charAt(0).toUpperCase() + r.slice(1);

const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/* Todo vídeo do Instagram é Reels desde 2023 (mesma regra da tela de Insights). */
function formatoDaMidia(mi: MediaInsight): string {
  const doPost = normalizarFormato(mi.posts?.format);
  if (doPost) return doPost;
  const t = (mi.media_type ?? "").toLowerCase();
  if (t === "reels" || t === "video") return "reels";
  if (t === "carousel_album") return "carrossel";
  if (t === "image") return "foto";
  if (t === "story") return "story";
  return "";
}

const primeiraLinha = (t: string | null) => {
  const l = (t ?? "").split("\n").map((x) => x.trim()).find(Boolean) ?? "";
  return l.length > 70 ? `${l.slice(0, 68).trimEnd()}...` : l;
};

const Relatorios = () => {
  const { user } = useAuth();
  const { isLoading: perfilCarregando } = useProfile();
  // Nicho e meta semanal são da CONTA ATIVA (o relatório é sobre ela).
  const { profile: ativo } = useActiveProfile();
  // Mesma lista do Histórico (todos os publicados, só as colunas leves): as
  // duas telas dividem o cache e a troca entre elas é instantânea.
  const { data: posts = [], isLoading: postsCarregando } = useHistoricoPosts();
  const { data: emCriacao = 0 } = usePostsEmCriacao();
  const { pillars } = usePillars();
  const { data: conn, isLoading: connCarregando } = useSocialConnection();
  const { data: media = [] } = useMediaInsights();
  const { isOwnAccount } = useSocialAccountOwner();
  const sync = useSyncInstagram();
  const navigate = useNavigate();

  const [periodo, setPeriodo] = useState<PeriodoRel>("30");
  const [insight, setInsight] = useState("");
  const [insightCarregando, setInsightCarregando] = useState(false);
  const [gerando, setGerando] = useState(false);

  const cfg = PERIODOS_REL.find((p) => p.key === periodo) ?? PERIODOS_REL[1];
  const hoje = hojeBR();
  const j = useMemo(() => janelaDoPeriodo(periodo, hoje), [periodo, hoje]);
  const meta = ativo?.weekly_goal ?? 3;

  const { data: diario } = useDailyMetrics(periodo === "7" || periodo === "30" ? 30 : j.dias + 2);

  const nomePilar = useMemo(() => Object.fromEntries(pillars.map((p) => [p.id, p.name])) as Record<string, string>, [pillars]);
  const corPilar = useMemo(() => Object.fromEntries(pillars.map((p) => [p.id, p.color ?? ""])) as Record<string, string>, [pillars]);

  /* Um item por post COM número: cada mídia do Instagram (ligada ou não a um
     post do Cria) e cada post do Cria com resultado preenchido à mão que não
     esteja ligado a uma mídia (senão contaria duas vezes). */
  const { todosItens, midiaDoPost } = useMemo(() => {
    const porId = new Map<string, PostHistorico>(posts.map((p) => [p.id, p]));
    const ligada = new Map<string, MediaInsight>();
    const out: ItemRel[] = [];
    for (const mi of media) {
      if (mi.post_id && !ligada.has(mi.post_id)) ligada.set(mi.post_id, mi);
      const post = mi.post_id ? porId.get(mi.post_id) : undefined;
      const m = mi.metrics ?? {};
      const formato = formatoDaMidia(mi);
      out.push({
        id: `ig-${mi.id}`,
        titulo: mi.posts?.title || post?.title || primeiraLinha(mi.caption) || nomeFormato(formato),
        formato, rede: "instagram", quando: mi.posted_at,
        alcance: num(m.reach), salvos: num(m.saved) ?? num(m.saves), compart: num(m.shares),
        capa: post?.cover_url || mi.thumbnail_url, link: mi.permalink,
        postId: post ? post.id : null, pilarId: mi.posts?.pillar_id ?? post?.pillar_id ?? null,
      });
    }
    for (const p of posts) {
      if (ligada.has(p.id) || p.result_reach == null) continue;
      out.push({
        id: p.id, titulo: p.title || "Sem título", formato: normalizarFormato(p.format), rede: p.platform, quando: p.published_at,
        alcance: num(p.result_reach), salvos: num(p.result_saves), compart: num(p.result_shares),
        capa: p.cover_url, link: p.ig_permalink, postId: p.id, pilarId: p.pillar_id,
      });
    }
    return { todosItens: out, midiaDoPost: ligada };
  }, [media, posts]);

  const d = useMemo(() => {
    const itens = todosItens.filter((i) => noIntervalo(i.quando, j.ini, j.fim));
    const itensAntes = todosItens.filter((i) => noIntervalo(i.quando, j.iniAntes, j.fimAntes));
    const doPeriodo = posts.filter((p) => noIntervalo(p.published_at, j.ini, j.fim));
    const deAntes = posts.filter((p) => noIntervalo(p.published_at, j.iniAntes, j.fimAntes));

    /* A contagem é a do Cria (é ela que vale pra meta e pra sequência). Só
       quando ninguém marcou post como publicado no Cria, mas o Instagram
       mostra posts no período, a frase conta os do Instagram e diz isso. */
    const igAgora = itens.filter((i) => i.id.startsWith("ig-")).length;
    const noInstagram = doPeriodo.length === 0 && igAgora > 0;
    const qtd = noInstagram ? igAgora : doPeriodo.length;
    const qtdAntes = noInstagram ? itensAntes.filter((i) => i.id.startsWith("ig-")).length : deAntes.length;

    /* Post com menos de 3 dias ainda está rodando no Instagram: se entrasse na
       média puxava o alcance pra baixo e o relatório dizia "caiu" sem ter caído. */
    const corteNovo = somarDiasISO(hoje, -3);
    const maduros = itens.filter((i) => (diaBR(i.quando) ?? "") <= corteNovo);
    const base = maduros.some((i) => i.alcance != null) ? maduros : itens;
    const novosFora = itens.filter((i) => i.alcance != null).length - base.filter((i) => i.alcance != null).length;

    const alcMedio = mediaDe(base.map((i) => i.alcance));
    const salvos = somaDe(itens.map((i) => i.salvos));
    const cPosts = comparar(qtd, qtdAntes);
    const cAlc = comparar(alcMedio, mediaDe(itensAntes.map((i) => i.alcance)));
    const cSalvos = comparar(salvos, somaDe(itensAntes.map((i) => i.salvos)));

    const alcanceDoPost = (p: PostHistorico) => num(midiaDoPost.get(p.id)?.metrics?.reach) ?? num(p.result_reach);
    const quebra = noInstagram
      ? itens.map((i) => ({ formato: i.formato, rede: i.rede, pilar: i.pilarId, alcance: i.alcance }))
      : doPeriodo.map((p) => ({ formato: normalizarFormato(p.format), rede: p.platform, pilar: p.pillar_id, alcance: alcanceDoPost(p) }));
    const formatos = porChave(quebra, (x) => x.formato, nomeFormato, (x) => x.alcance);
    const redes = porChave(quebra, (x) => x.rede, nomeRede, (x) => x.alcance);
    const pilares = porChave(quebra, (x) => x.pilar, (k) => nomePilar[k] ?? "Pilar removido", (x) => x.alcance);

    const top = topPorAlcance(itens, 3);
    const momentos = melhoresMomentos(itens);
    /* Mesma fonte da frase do topo: se ela contou os posts do Instagram, as
       semanas também contam (senão a tela dizia "publicou 2" e mostrava zero). */
    const diasPublicados = (noInstagram ? todosItens.filter((i) => i.id.startsWith("ig-")).map((i) => diaBR(i.quando)) : posts.map((p) => diaBR(p.published_at)))
      .filter((x): x is string => !!x);
    const constancia = semanasDoPeriodo(diasPublicados, j, meta, hoje);
    const semNumeros = doPeriodo.filter((p) => p.platform === "instagram" && alcanceDoPost(p) == null).length;
    const comAlcance = base.filter((i) => i.alcance != null).length;
    const abertaTotal = constancia.semanas.find((x) => x.aberta)?.total ?? 0;

    return { itens, qtd, qtdAntes, noInstagram, alcMedio, salvos, cPosts, cAlc, cSalvos, novosFora, formatos, redes, pilares, top, momentos, constancia, semNumeros, comAlcance, abertaTotal };
  }, [todosItens, midiaDoPost, posts, j, hoje, meta, nomePilar]);

  // Mesma conta de sequência do Início (src/lib/sequencia).
  const seq = useSequenciaSemanal(posts, meta, hoje);
  const seg = useMemo(() => {
    const s = seguidoresNoPeriodo(diario, j.ini);
    return { atual: s.atual ?? conn?.followers_count ?? null, delta: s.delta };
  }, [diario, j.ini, conn?.followers_count]);

  const conectado = !!conn;
  const { reconectar } = estadoConexaoIg(conn);
  const irConectar = () => navigate("/app/configuracoes?aba=conexoes");

  // No modo Instagram a semana aberta também vem dele (a sequência do Início segue contando só o Cria).
  const faltamSemana = d.noInstagram ? Math.max(0, seq.meta - d.abertaTotal) : seq.faltamSemana;
  const feitosSemana = d.noInstagram ? d.abertaTotal : seq.feitosSemana;

  const passos = useMemo(() => proximosPassos({
    posts: d.qtd, emCriacao, conectado, podeConectar: isOwnAccount, faltamSemana, meta: seq.meta,
    constancia: d.constancia, formatos: d.formatos, top: d.top[0] ?? null, alcanceMedio: d.alcMedio, comAlcance: d.comAlcance,
    alcance: d.cAlc, momentos: d.momentos, semNumeros: d.semNumeros, soNoInstagram: d.noInstagram ? d.qtd : 0,
  }), [d, emCriacao, conectado, isOwnAccount, faltamSemana, seq.meta]);

  const frase = manchete({ posts: d.qtd, antes: d.qtdAntes, periodo, noInstagram: d.noInstagram });
  const apoio = d.alcMedio == null
    ? (conectado ? null : "Conecte o Instagram pra saber quanta gente cada post alcançou.")
    : d.cAlc.pct != null && Math.abs(d.cAlc.pct) >= 5
      ? `Seu alcance médio ${d.cAlc.sentido} ${Math.abs(d.cAlc.pct)}%: cada post chegou em ${compacto(d.alcMedio)} pessoas.`
      : `Cada post chegou em ${compacto(d.alcMedio)} pessoas, em média.`;

  const motivo = (i: ItemRel) => motivoDoPost(i, d.itens, nomeFormato);

  const compartilhar = async () => {
    if (gerando) return;
    setGerando(true);
    try {
      const cP = fraseContagem(d.cPosts);
      const blob = await gerarRecap({
        periodo: periodo === "ano" ? "Este ano" : `Últimos ${cfg.label}`,
        intervalo: intervaloCurto(j.ini, j.fim),
        nome: ativo?.name?.split(" ")[0] ?? null,
        posts: d.qtd,
        comparacao: cP && d.qtdAntes > 0 ? (cP === "igual" ? `o mesmo que ${cfg.antes}` : `${cP} que ${cfg.antes}`) : null,
        numeros: [
          ...(d.alcMedio != null ? [{ rotulo: "alcance médio por post", valor: compacto(d.alcMedio), nota: fraseMedida(d.cAlc) }] : []),
          ...(d.salvos != null ? [{ rotulo: "salvamentos", valor: compacto(d.salvos), nota: fraseMedida(d.cSalvos) }] : []),
          ...(seg.atual != null ? [{ rotulo: "seguidores", valor: compacto(seg.atual), nota: seg.delta != null && seg.delta !== 0 ? `${seg.delta > 0 ? "+" : ""}${seg.delta.toLocaleString("pt-BR")} no período` : null }] : []),
        ],
        destaque: d.top[0] ? { titulo: d.top[0].titulo, motivo: motivo(d.top[0]) } : null,
        sequencia: seq.atual,
      });
      await salvarArquivo(blob, `resumo-cria-${j.ini}-a-${j.fim}.png`, "Meu resumo no Cria");
    } catch (e) {
      console.error("[relatorios] resumo falhou", e);
      toast.error("Não deu pra gerar o resumo agora.");
    } finally {
      setGerando(false);
    }
  };

  const gerarInsight = async () => {
    if (insightCarregando) return;
    setInsightCarregando(true);
    setInsight("");
    try {
      const resumo = {
        periodo: cfg.agora,
        posts_publicados: d.qtd,
        posts_periodo_anterior: d.qtdAntes,
        posts_em_criacao: emCriacao,
        meta_semanal: meta,
        semanas_na_meta: `${d.constancia.batidas} de ${d.constancia.contam}`,
        sequencia_semanas: seq.atual,
        sequencia_recorde: seq.maior,
        nicho: ativo?.niche,
        por_formato: d.formatos.map((f) => ({ formato: f.nome, posts: f.posts, alcance_medio: f.alcanceMedio })),
        por_pilar: d.pilares.map((f) => ({ pilar: f.nome, posts: f.posts, alcance_medio: f.alcanceMedio })),
        por_rede: d.redes.map((f) => ({ rede: f.nome, posts: f.posts })),
        desempenho: d.alcMedio != null
          ? {
              posts_com_numero: d.itens.filter((i) => i.alcance != null).length,
              alcance_medio: Math.round(d.alcMedio),
              alcance_medio_variacao_pct: d.cAlc.pct,
              salvamentos: d.salvos,
              salvamentos_variacao_pct: d.cSalvos.pct,
              seguidores: seg.atual,
              seguidores_ganhos_no_periodo: seg.delta,
              melhores_posts: d.top.map((i) => ({ titulo: i.titulo, alcance: i.alcance, salvos: i.salvos, motivo: motivo(i) })),
              melhor_dia: d.momentos.dias[0]?.nome ?? null,
              melhor_horario: d.momentos.faixas[0]?.nome ?? null,
            }
          : null,
        proximos_passos_ja_sugeridos: passos.map((p) => p.titulo),
      };
      const raw = await callAIContextBuilder({
        userId: user?.id,
        operation: "cria-chat",
        data: {
          mensagem:
            "Você é a Cria, analista de conteúdo. Olhe os dados abaixo e me dê 2 ou 3 leituras curtas e acionáveis, em linguagem simples, pra quem não é analista. Diga o que aconteceu, por que importa e o que testar essa semana. Cite números concretos. Não repita os proximos_passos_ja_sugeridos, traga algo além deles. Se um campo vier null, não fale dele. Se 'desempenho' vier null, foque na constância e sugira conectar o Instagram. Português brasileiro, sem markdown e sem travessão.",
          nicho: ativo?.niche,
          analise: resumo,
        },
      });
      const texto = typeof raw === "string" ? raw.replace(/```\w*\n?|\n?```/g, "").trim() : String(raw ?? "");
      setInsight(texto || "Não consegui ler seus números agora. Tenta de novo daqui a pouco.");
    } catch (e) {
      console.error("[relatorios] leitura da Cria falhou", e);
      toast.error("Não consegui gerar a leitura agora.");
    } finally {
      setInsightCarregando(false);
    }
  };

  if (perfilCarregando || postsCarregando) {
    return <div className="pb-24 md:pb-0"><PageSkeleton /></div>;
  }

  const temAlgo = d.qtd > 0 || d.itens.length > 0;
  const atualizadoEm = conn?.updated_at
    ? new Date(conn.updated_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })
    : null;

  return (
    <div className="max-w-5xl pb-24 md:pb-0" style={tomVars("verde")}>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="space-y-5">
        <div className="flex items-center justify-between gap-3 md:hidden">
          <TituloTela tom="verde" icone={BarChart3} titulo="Relatórios" />
        </div>

        {/* PERÍODO: vale pra tela inteira. */}
        <div className="flex items-center gap-2">
          <div data-tour="rel-periodo" className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {PERIODOS_REL.map((o) => (
              <button key={o.key} type="button" onClick={() => setPeriodo(o.key)} aria-pressed={periodo === o.key}
                className={cn("shrink-0 snap-start h-11 rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold whitespace-nowrap transition-colors",
                  periodo === o.key ? "tom-forte" : "tom-claro")}>{o.label}</button>
            ))}
          </div>
          <button type="button" onClick={() => void compartilhar()} disabled={gerando} aria-label="Compartilhar resumo"
            className="shrink-0 inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-border bg-card px-3.5 text-[0.8125rem] font-body font-extrabold text-foreground disabled:opacity-60">
            {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
            <span className="hidden sm:inline">Compartilhar resumo</span>
          </button>
        </div>

        {/* 1. O QUE ACONTECEU */}
        <section className="tom-forte rounded-[28px] p-5 sm:p-7">
          <p className="text-[0.75rem] font-body font-extrabold uppercase tracking-[0.08em] opacity-85">
            {periodo === "ano" ? "Este ano" : `Últimos ${cfg.label}`} · {intervaloCurto(j.ini, j.fim)}
          </p>
          <h2 className="mt-2 font-display text-[1.625rem] sm:text-[2rem] font-extrabold leading-[1.12] tracking-tight">{frase}</h2>
          {apoio && <p className="mt-2 text-[0.9375rem] font-body font-semibold leading-snug opacity-95">{apoio}</p>}
        </section>

        <div>
          <div data-tour="rel-metricas" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Numero rotulo="Posts publicados" valor={d.qtd.toLocaleString("pt-BR")} comp={d.cPosts} texto={fraseContagem(d.cPosts)} />
            <Numero rotulo="Alcance médio por post" valor={compacto(d.alcMedio)} comp={d.cAlc} texto={fraseMedida(d.cAlc)}
              vazio={d.alcMedio == null ? (conectado ? "sem posts com alcance" : "conecte o Instagram") : null} />
            <Numero rotulo="Salvamentos" valor={compacto(d.salvos)} comp={d.cSalvos} texto={fraseMedida(d.cSalvos)}
              vazio={d.salvos == null ? (conectado ? "sem número ainda" : "conecte o Instagram") : null} />
            {seg.atual != null ? (
              <Numero rotulo="Seguidores" valor={compacto(seg.atual)}
                comp={seg.delta == null ? { dif: 0, pct: null, sentido: "sem-base" } : { dif: seg.delta, pct: null, sentido: seg.delta > 0 ? "subiu" : seg.delta < 0 ? "caiu" : "igual" }}
                texto={seg.delta == null ? null : seg.delta === 0 ? "igual" : `${seg.delta > 0 ? "+" : ""}${seg.delta.toLocaleString("pt-BR")} no período`}
                vazio={seg.delta == null ? "sem histórico do período" : null} />
            ) : (
              <Numero rotulo="Semanas na meta" valor={`${d.constancia.batidas} de ${d.constancia.contam}`} comp={null} texto={null} vazio={`meta: ${meta} por semana`} />
            )}
          </div>
          <p className="mt-2 text-[0.75rem] font-body text-muted-foreground leading-snug">
            Comparado com {cfg.antes.replace(/^n(o|os) /, (_m, a: string) => `${a} `)} ({intervaloCurto(j.iniAntes, j.fimAntes)}).
            {d.novosFora > 0 && ` ${d.novosFora === 1 ? "1 post com menos de 3 dias ficou" : `${d.novosFora} posts com menos de 3 dias ficaram`} fora da média de alcance, porque ainda ${d.novosFora === 1 ? "está" : "estão"} rodando.`}
          </p>
        </div>

        {/* 2. O QUE FAZER AGORA */}
        {passos.length > 0 && (
          <section>
            <Cabeca titulo="O que fazer agora" sub="tirado dos seus números" />
            <ol className="grid gap-2.5 md:grid-cols-3">
              {passos.map((p, i) => (
                <li key={p.id} className={cn(cartao, "flex flex-col p-4")}>
                  <div className="flex items-start gap-3">
                    <span className="tom-forte grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-sm font-extrabold">{i + 1}</span>
                    <div className="min-w-0">
                      <p className="font-display text-[1.0625rem] font-extrabold leading-tight text-foreground">{p.titulo}</p>
                      <p className="mt-1 text-[0.8125rem] font-body leading-snug text-muted-foreground">{p.porque}</p>
                    </div>
                  </div>
                  {p.acao && (
                    <Link to={p.acao.rota} className="tom-claro mt-3 inline-flex h-11 items-center justify-center gap-1.5 self-start rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold md:mt-auto md:pt-0">
                      {p.acao.rotulo} <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* 3. O QUE MAIS FUNCIONOU */}
        <section data-tour="rel-desempenho">
          <Cabeca titulo="O que mais funcionou" sub="os posts que alcançaram mais gente" />
          {connCarregando ? (
            <div className={cn(cartao, "p-8 text-center")}><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : (
            <div className="space-y-2.5">
              {d.top.length > 0 && (
                <ol className="grid gap-2.5 lg:grid-cols-3">
                  {d.top.map((i, k) => <Destaque key={i.id} item={i} posicao={k + 1} motivo={motivo(i)} />)}
                </ol>
              )}

              {reconectar ? (
                <Aviso titulo="A conexão com o Instagram expirou" texto="Os números pararam de atualizar. Reconecte pra voltar a ver alcance e salvos."
                  acao={isOwnAccount ? { rotulo: "Reconectar Instagram", onClick: irConectar } : null} />
              ) : !conectado ? (
                <Aviso titulo="Instagram não conectado"
                  texto={isOwnAccount
                    ? "Hoje o relatório só conta os posts. Conectado, ele mostra alcance, salvos e o que mais funcionou, sem preencher nada à mão."
                    : "Só o dono da conta pode conectar. Peça pra ele conectar o Instagram nas configurações."}
                  acao={isOwnAccount ? { rotulo: "Conectar Instagram", onClick: irConectar } : null} />
              ) : d.top.length === 0 ? (
                <Aviso titulo="Nenhum post com alcance neste período" texto="Troque o período ou puxe os números mais recentes do Instagram."
                  acao={{ rotulo: sync.isPending ? "Atualizando..." : "Atualizar agora", onClick: () => sync.mutate(), carregando: sync.isPending }} />
              ) : null}

              {conectado && !reconectar && d.top.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="flex min-w-0 items-center gap-1.5 text-[0.75rem] font-body text-muted-foreground">
                    <Instagram className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{conn?.username ? `@${conn.username}` : "Instagram"}{atualizadoEm ? ` · atualizado em ${atualizadoEm}` : ""}</span>
                  </p>
                  <button type="button" onClick={() => sync.mutate()} disabled={sync.isPending}
                    className="inline-flex h-11 items-center gap-1.5 rounded-2xl px-3 text-[0.8125rem] font-body font-extrabold text-foreground disabled:opacity-60">
                    <RefreshCw className={cn("h-4 w-4", sync.isPending && "animate-spin")} /> Atualizar
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 4. ONDE VOCÊ PUBLICOU */}
        {temAlgo && (d.formatos.length > 0 || d.redes.length > 0) && (
          <section>
            <Cabeca titulo="O que você publicou" sub="quantos posts e quanto cada tipo alcançou" />
            <div className="grid gap-2.5 md:grid-cols-3">
              <Barras titulo="Por formato" fatias={d.formatos} pintar={(f) => ({ className: FORMAT_DOT_CLASS, style: formatColorVars(f.chave) })} />
              <Barras titulo="Por rede" fatias={d.redes} pintar={() => ({ style: { background: "var(--tom-forte)" } })} />
              <Barras titulo="Por pilar" fatias={d.pilares} vazio="Seus posts do período estão sem pilar."
                pintar={(f) => ({ style: { background: corPilar[f.chave] || "var(--tom-forte)" } })} />
            </div>
          </section>
        )}

        {/* 5. MELHOR DIA E HORÁRIO: só fala quando tem base. */}
        {temAlgo && (
          <section>
            <Cabeca titulo="Melhor dia e horário" sub="quando seus posts alcançam mais gente" />
            {d.momentos.suficiente ? (
              <div className="grid gap-2.5 md:grid-cols-2">
                <Momentos titulo={d.momentos.dias[0] ? `Vai melhor ${noDia(d.momentos.dias[0].nome)}` : "Por dia"} itens={d.momentos.dias.slice(0, 3)} />
                <Momentos titulo={d.momentos.faixas[0] ? `Vai melhor ${d.momentos.faixas[0].nome}` : "Por horário"} itens={d.momentos.faixas.slice(0, 3)} />
              </div>
            ) : (
              <Aviso titulo="Ainda não dá pra dizer"
                texto={`Pra apontar um dia sem chutar, precisa de 8 posts com alcance no período e pelo menos 3 no mesmo dia. Você tem ${d.momentos.comDado}.`}
                acao={periodo === "7" || periodo === "30" ? { rotulo: "Ver 90 dias", onClick: () => setPeriodo("90") } : null} />
            )}
          </section>
        )}

        {/* 6. CONSTÂNCIA */}
        <section>
          <Cabeca titulo="Constância" sub={`meta: ${meta} ${meta === 1 ? "post" : "posts"} por semana`} />
          <div className={cn(cartao, "p-4 sm:p-5")}>
            <p className="font-display text-[1.25rem] font-extrabold leading-tight text-foreground">
              {d.constancia.contam === 0
                ? "A semana ainda está aberta."
                : `Você bateu a meta em ${d.constancia.batidas} de ${d.constancia.contam} ${d.constancia.contam === 1 ? "semana" : "semanas"}.`}
            </p>
            <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1.5">
              {d.constancia.semanas.map((s) => (
                <span key={s.inicio}
                  title={`Semana de ${s.inicio.slice(8, 10)}/${s.inicio.slice(5, 7)}: ${s.total} ${s.total === 1 ? "post" : "posts"}`}
                  className={cn("grid aspect-square place-items-center rounded-xl font-display text-sm font-extrabold tabular-nums",
                    s.bateu ? "tom-forte" : s.aberta ? "border border-dashed border-border text-muted-foreground" : "bg-muted text-muted-foreground")}>
                  {s.total}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[0.75rem] font-body text-muted-foreground leading-snug">
              Cada quadrado é uma semana, da mais antiga pra atual, com quantos posts saíram. Verde bateu a meta. A semana de hoje, tracejada, só conta quando bater.
              {d.noInstagram && " Contando os posts do Instagram, porque nenhum post do período está marcado como publicado no Cria. A sequência conta só os do Cria."}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-[0.8125rem] font-body text-foreground">
              <span className="inline-flex items-center gap-1.5 font-extrabold"><Flame className="h-4 w-4 text-primary" />
                {seq.atual > 0 ? `${seq.atual} ${seq.atual === 1 ? "semana seguida" : "semanas seguidas"} na meta` : "Sem sequência agora"}
              </span>
              {seq.maior > 0 && <span className="text-muted-foreground">recorde: {seq.maior} {seq.maior === 1 ? "semana" : "semanas"}</span>}
              {faltamSemana > 0 && <span className="text-muted-foreground">esta semana: {feitosSemana} de {seq.meta}</span>}
            </div>
          </div>
        </section>

        {/* 7. LEITURA DA CRIA (IA, só quando a pessoa pede) */}
        <section className={cn(cartao, "p-4 sm:p-5")}>
          <div className="flex items-center gap-2.5">
            <span className="tom-claro grid h-10 w-10 shrink-0 place-items-center rounded-[13px]"><Sparkles className="h-5 w-5" /></span>
            <div className="min-w-0">
              <h2 className="font-display text-[1.0625rem] font-extrabold leading-tight text-foreground">Leitura da Cria</h2>
              <p className="text-[0.75rem] font-body text-muted-foreground">Uma segunda opinião sobre os números deste período.</p>
            </div>
          </div>
          {insight && <p className="mt-3 whitespace-pre-line text-[0.875rem] font-body leading-relaxed text-foreground/90">{insight}</p>}
          <button type="button" onClick={() => void gerarInsight()} disabled={insightCarregando}
            className="tom-claro mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold disabled:opacity-60 sm:w-auto">
            {insightCarregando ? <><Loader2 className="h-4 w-4 animate-spin" /> Lendo seus números...</> : <><Lightbulb className="h-4 w-4" /> {insight ? "Pedir outra leitura" : "Pedir a leitura"}</>}
          </button>
        </section>

        <Link to="/app/historico" className={cn(cartao, "flex min-h-[3.5rem] items-center justify-between gap-3 px-4 py-3")}>
          <span className="min-w-0">
            <span className="block font-display text-[1rem] font-extrabold leading-tight text-foreground">Ver todos os posts no Histórico</span>
            <span className="block text-[0.75rem] font-body text-muted-foreground">Busque, filtre e reaproveite o que já deu certo.</span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </Link>
      </motion.div>
    </div>
  );
};

function Cabeca({ titulo, sub }: { titulo: string; sub?: string }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
      <h2 className="font-display text-lg font-extrabold text-foreground">{titulo}</h2>
      {sub && <span className="text-[0.75rem] font-body text-muted-foreground">{sub}</span>}
    </div>
  );
}

/* Um número com a comparação escrita ("3 a mais", "subiu 18%"), seta e cor.
   Sem base de comparação, diz isso em vez de mostrar uma porcentagem inventada. */
function Numero({ rotulo, valor, comp, texto, vazio }: { rotulo: string; valor: string; comp: Comparacao | null; texto: string | null; vazio?: string | null }) {
  const s = comp?.sentido;
  return (
    <div className={cn(cartao, "min-w-0 p-3.5 sm:p-4")}>
      <p className="text-[0.75rem] font-body font-bold leading-tight text-muted-foreground">{rotulo}</p>
      <p className="mt-1.5 font-display text-[1.75rem] font-extrabold leading-none tabular-nums text-foreground">{valor}</p>
      <p className={cn("mt-1.5 flex items-center gap-1 text-[0.75rem] font-body font-extrabold leading-tight",
        vazio || !texto ? "font-semibold text-muted-foreground"
          : s === "subiu" ? "text-emerald-700 dark:text-emerald-400" : s === "caiu" ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
        {vazio ? vazio : !texto ? "sem base pra comparar" : (
          <>
            {s === "subiu" ? <ArrowUp className="h-3.5 w-3.5 shrink-0" /> : s === "caiu" ? <ArrowDown className="h-3.5 w-3.5 shrink-0" /> : <Minus className="h-3.5 w-3.5 shrink-0" />}
            <span className="min-w-0">{texto}</span>
          </>
        )}
      </p>
    </div>
  );
}

/* Post de destaque: capa, título, o motivo em uma linha e os números. Abre o
   post no Histórico (onde dá pra reaproveitar) ou, sem post no Cria, no Instagram. */
function Destaque({ item, posicao, motivo }: { item: ItemRel; posicao: number; motivo: string }) {
  const dentro = (
    <>
      <span className="relative shrink-0">
        <Capa src={item.capa} formato={item.formato} className="w-16" />
        <span className="tom-forte absolute -left-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full font-display text-[0.75rem] font-extrabold">{posicao}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-display text-[1rem] font-extrabold leading-tight text-foreground">{item.titulo}</span>
        <span className="mt-1 block text-[0.8125rem] font-body font-bold leading-snug text-[color:var(--tom-texto)] dark:text-emerald-400">{motivo}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.75rem] font-body tabular-nums text-muted-foreground">
          <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-extrabold", FORMAT_CHIP_SOFT_CLASS)} style={formatColorVars(item.formato)}>{nomeFormato(item.formato)}</span>
          <span><b className="text-foreground">{compacto(item.alcance)}</b> alcance</span>
          {item.salvos != null && <span><b className="text-foreground">{compacto(item.salvos)}</b> {item.salvos === 1 ? "salvo" : "salvos"}</span>}
        </span>
      </span>
      {item.postId ? <ArrowRight className="h-4 w-4 shrink-0 self-center text-muted-foreground" /> : item.link ? <ExternalLink className="h-4 w-4 shrink-0 self-center text-muted-foreground" /> : null}
    </>
  );
  const classe = cn(cartao, "flex min-h-[5.5rem] items-start gap-3 p-3");
  return (
    <li>
      {item.postId ? <Link to={`/app/historico?post=${item.postId}`} className={classe}>{dentro}</Link>
        : item.link ? <a href={item.link} target="_blank" rel="noreferrer" className={classe}>{dentro}</a>
        : <div className={classe}>{dentro}</div>}
    </li>
  );
}

/* Barras simples em vez de gráfico: cabem em 390px, não têm eixo pra ler e o
   número fica escrito ao lado. A barra mede quantos posts; o alcance vem em texto. */
function Barras({ titulo, fatias, pintar, vazio }: { titulo: string; fatias: Fatia[]; pintar: (f: Fatia) => { className?: string; style?: CSSProperties }; vazio?: string }) {
  const max = Math.max(1, ...fatias.map((f) => f.posts));
  return (
    <div className={cn(cartao, "p-4")}>
      <p className="mb-3 font-display text-[0.9375rem] font-extrabold text-foreground">{titulo}</p>
      {fatias.length === 0 ? <p className="text-[0.8125rem] font-body text-muted-foreground">{vazio ?? "Sem posts no período."}</p> : (
        <div className="space-y-3">
          {fatias.slice(0, 6).map((f) => {
            const cor = pintar(f);
            return (
              <div key={f.chave}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate text-[0.8125rem] font-body font-extrabold text-foreground">{f.nome}</span>
                  <span className="shrink-0 text-[0.8125rem] font-body tabular-nums text-foreground">{f.posts} {f.posts === 1 ? "post" : "posts"}</span>
                </div>
                <div className="mt-1 h-3 overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", cor.className)} style={{ ...cor.style, width: `${Math.max(4, (f.posts / max) * 100)}%` }} />
                </div>
                <p className="mt-1 text-[0.75rem] font-body tabular-nums text-muted-foreground">
                  {f.alcanceMedio != null ? `${compacto(f.alcanceMedio)} de alcance médio${f.comAlcance < f.posts ? ` (em ${f.comAlcance} com número)` : ""}` : "sem número de alcance"}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Momentos({ titulo, itens }: { titulo: string; itens: Momento[] }) {
  const max = Math.max(1, ...itens.map((i) => i.alcanceMedio));
  return (
    <div className={cn(cartao, "p-4")}>
      <p className="mb-3 font-display text-[1.0625rem] font-extrabold leading-tight text-foreground">{titulo}</p>
      <div className="space-y-2.5">
        {itens.map((i) => (
          <div key={i.nome} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-2">
            <span className="truncate text-[0.8125rem] font-body font-bold text-foreground">{i.nome}</span>
            <span className="h-3 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-[color:var(--tom-forte)]" style={{ width: `${Math.max(4, (i.alcanceMedio / max) * 100)}%` }} /></span>
            <span className="text-[0.8125rem] font-display font-extrabold tabular-nums text-foreground">{compacto(i.alcanceMedio)}</span>
          </div>
        ))}
      </div>
      <p className="mt-2.5 text-[0.75rem] font-body text-muted-foreground">Alcance médio por post. Só entra dia ou horário com 3 posts ou mais.</p>
    </div>
  );
}

function Aviso({ titulo, texto, acao }: { titulo: string; texto: string; acao?: { rotulo: string; onClick: () => void; carregando?: boolean } | null }) {
  return (
    <div className="flex flex-col gap-3 rounded-[22px] border border-dashed border-border p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-display text-[1rem] font-extrabold leading-tight text-foreground">{titulo}</p>
        <p className="mt-1 text-[0.8125rem] font-body leading-snug text-muted-foreground">{texto}</p>
      </div>
      {acao && (
        <button type="button" onClick={acao.onClick} disabled={acao.carregando}
          className="tom-forte inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold disabled:opacity-60">
          {acao.carregando && <Loader2 className="h-4 w-4 animate-spin" />} {acao.rotulo}
        </button>
      )}
    </div>
  );
}

export default Relatorios;
