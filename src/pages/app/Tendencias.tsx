import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { TrendingUp, Loader2, Check, ChevronLeft, Copy, ExternalLink } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useIdeas } from "@/hooks/useIdeas";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCriaAI } from "@/contexts/CriaAIContext";
import { useProfile } from "@/hooks/useProfile";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { CrIA } from "@/components/brand/CrIA";
import { Chip } from "@/components/tendencias/TrendPickerDialog";
import {
  useTendencias, useTendenciasMaisUsadas, useTrendResumos, serveProNicho, registrarUsoTendencias,
  COR_TIPO_TENDENCIA, NOME_REDE, NOME_FORCA, COR_FORCA, NOME_ESFORCO, nomeTipo,
  type Tendencia, type TipoTendencia, type AbaRede,
} from "@/hooks/useTendencias";
import { proximasDatas, dataCurta } from "@/lib/datasComerciais";
import { NOME_TIPO, tipoDoFormato, type TipoStory } from "@/lib/storyRoteiro";

/* ═══════════════════════════════════════════════════════════════════════════
   TENDÊNCIAS (28/10/2026, mockup aprovado, aba 3)

   Três destaques em cima (mais usada no Cria, próxima data, gancho em alta),
   faixa de datas que vêm aí, filtros por tipo + "pro seu nicho" + "só
   stories", e marcar várias pra levar de uma vez: ideias com a CrIA, montar
   stories ou levar pro Cria Plano. Os dois bancos (posts e stories) juntos.

   17/11/2026 (Walter, mockup aprovado): os stories saíram do meio dos posts.
   Agora são duas abas, "Pra posts" e "Pra stories". Na de stories o cartão é
   próprio: tipo do story, como fazer, por que agora e dois caminhos diretos,
   "Criar este story" (abre o Novo story com a tendência) e "Marcar pra semana"
   (vai pro Montar a semana com a CrIA). Antes era um chip "Só stories" no fim
   dos filtros e o cartão de story tinha os mesmos botões do de post.

   04/12/2026 (Walter, mockup aprovado): o robô pesquisa por rede. As abas
   viraram Instagram, TikTok, LinkedIn e Stories; em cima, "O que mudou essa
   semana" (trend_resumos). O cartão mostra força (subindo, pico, saindo),
   esforço, por que agora e um gancho pronto, com "Ver tudo" (a tendência
   aberta, com passos no nicho, 3 ganchos e roteiro) e "Virar ideia". No
   LinkedIn gancho vira "Abertura", tema vira "Pauta" e o botão é "Escrever o
   post". Os três destaques escuros saíram: o resumo da semana ocupa o lugar e
   o "mais usada no Cria" virou selo no cartão. Marcar várias continua.
   ═══════════════════════════════════════════════════════════════════════════ */

type Filtro = "todas" | "formato" | "tema" | "gancho" | "data";
const FILTROS: Array<[Filtro, string]> = [["todas", "Todas"], ["formato", "Formatos"], ["tema", "Temas"], ["gancho", "Ganchos"], ["data", "Datas"]];
const FILTROS_LINKEDIN: Array<[Filtro, string]> = [["todas", "Todas"], ["formato", "Formatos"], ["tema", "Pautas"], ["gancho", "Aberturas"], ["data", "Datas"]];

const REDES: AbaRede[] = ["instagram", "tiktok", "linkedin", "stories"];
/** Cor do chip da rede escolhida (mockup aprovado). */
const COR_REDE: Record<AbaRede, string> = {
  instagram: "bg-[#C81E63] border-[#C81E63] text-white",
  tiktok: "bg-[#0A5F5A] border-[#0A5F5A] text-white",
  linkedin: "bg-[#0A66C2] border-[#0A66C2] text-white",
  stories: "bg-[#6D3FD8] border-[#6D3FD8] text-white",
};

/** "20/12" a partir de "2026-12-20". */
const ddmm = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? dataCurta(iso.slice(0, 10)) : null);
/** Próxima leva do robô (segunda e quinta, migration 20261019000019). */
function proximaLeva(hoje = new Date()): string {
  const d = new Date(hoje);
  do { d.setDate(d.getDate() + 1); } while (d.getDay() !== 1 && d.getDay() !== 4);
  return `${d.getDay() === 1 ? "segunda" : "quinta"}, ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`;
}

/** Selo do cartão de story por tipo (as mesmas cores do Cria Stories). */
const COR_TIPO_STORY: Record<TipoStory, string> = {
  falado: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  figurinha: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  midia: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  texto: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
};

const NOME_FORMATO: Record<string, string> = {
  enquete: "Enquete", caixinha: "Caixinha", quiz: "Quiz", contagem: "Contagem", bastidor: "Bastidor",
  tutorial: "Tutorial", "antes-depois": "Antes e depois", trend: "Áudio em alta", "dica-rapida": "Dica rápida",
};
function nomeFormato(f: string | null): string {
  if (!f) return "";
  const k = f.toLowerCase().trim();
  if (NOME_FORMATO[k]) return NOME_FORMATO[k];
  const t = k.replace(/[-_]+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
/** Quantos stories a tendência rende, quando o exemplo numera ("Story 1", "Story 2"...). */
function quantosStories(exemplo: string | null): number {
  const ns = [...(exemplo ?? "").matchAll(/story\s*(\d)/gi)].map((m) => Number(m[1]));
  return ns.length ? Math.max(...ns) : 1;
}

export default function Tendencias() {
  const { profile } = useProfile();
  const { profile: conta } = useActiveProfile();
  const { openCria } = useCriaAI();
  const navigate = useNavigate();
  const isAdmin = profile?.role === "admin";
  const { data: todas, isLoading } = useTendencias();
  const { data: ranking = [] } = useTendenciasMaisUsadas(7);
  const { data: resumos = {} } = useTrendResumos();
  const { createIdea } = useIdeas({ enabled: false });

  /* ?rede=stories abre direto numa aba (atalho do Cria Stories, 04/12/2026). */
  const [params, setParams] = useSearchParams();
  const [rede, setRede] = useState<AbaRede>(() => {
    const r = params.get("rede") as AbaRede | null;
    return r && (REDES as string[]).includes(r) ? r : "instagram";
  });
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [tipoStory, setTipoStory] = useState<TipoStory | "todos">("todos");
  const [soNicho, setSoNicho] = useState(true);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  /* A tendência aberta fica na URL (?t=), assim o "voltar" do celular fecha ela. */
  const chaveAberta = params.get("t");

  const datas = useMemo(() => proximasDatas(new Date(), 5), []);
  const ultima = useMemo(() => todas.reduce<string | null>((m, t) => (!m || t.criadaEm > m ? t.criadaEm : m), null), [todas]);

  /* Walter, 04/12/2026 ("puxou só 4 de instagram"): o robô gera 2 por nicho
     dos nichos mais comuns + as gerais, e o "Pro seu nicho" escondia o resto.
     Quem não está nesses nichos via só as gerais. Agora o chip conta tudo da
     rede; com o filtro ligado as do seu nicho vêm primeiro e, se forem menos
     de 6, as dos outros nichos aparecem embaixo ("dá pra adaptar"). */
  const meu = (t: Tendencia) => t.fonte === "story" || serveProNicho(t, conta?.niche);
  const contagem = useMemo(() => {
    const c: Record<AbaRede, number> = { instagram: 0, tiktok: 0, linkedin: 0, stories: 0 };
    for (const t of todas) c[t.rede] += 1;
    return c;
  }, [todas]);
  const daRede = useMemo(() => todas.filter((t) => t.rede === rede), [todas, rede]);
  const doFiltro = useMemo(() => daRede.filter((t) => filtro === "todas" || t.tipo === filtro)
    // Dentro do filtro: o que está subindo primeiro, o que está saindo por último.
    .sort((a, b) => ordemForca(a) - ordemForca(b)), [daRede, filtro]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const postsVisiveis = useMemo(() => (soNicho ? doFiltro.filter(meu) : doFiltro), [doFiltro, soNicho, conta?.niche]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const deOutros = useMemo(() => (soNicho && postsVisiveis.length < 6 ? doFiltro.filter((t) => !meu(t)) : []), [doFiltro, soNicho, postsVisiveis.length, conta?.niche]);
  const stories = rede === "stories" ? daRede : [];
  const tiposComStory = useMemo(() => (["figurinha", "falado", "midia", "texto"] as TipoStory[]).filter((tp) => stories.some((t) => tipoDoFormato(t.formatoStory) === tp)), [stories]);
  const storiesVisiveis = useMemo(() => stories.filter((t) => tipoStory === "todos" || tipoDoFormato(t.formatoStory) === tipoStory), [stories, tipoStory]);
  const maisUsadas = useMemo(() => new Set(ranking.slice(0, 3).map((r) => `${r.fonte}:${r.trend_id}`)), [ranking]);

  /* A barra de baixo só conta o que está marcado na aba aberta. */
  const sel = todas.filter((t) => marcadas.includes(t.chave) && (rede === "stories" ? t.fonte === "story" : t.fonte !== "story"));
  const alternar = (c: string) => setMarcadas((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]));
  const limpar = () => setMarcadas((l) => l.filter((c) => !sel.some((t) => t.chave === c)));

  const ideiaCom = (lista: Tendencia[]) => {
    if (!lista.length) return;
    registrarUsoTendencias(lista, "tendencias-ideia");
    const nomes = lista.map((t) => `"${t.titulo}"${t.rede !== "instagram" ? ` (${NOME_REDE[t.rede]})` : ""}${t.descricao ? `: ${t.descricao}` : ""}`).join("; ");
    openCria(`Quero ideias de conteúdo pra minha marca usando ${lista.length > 1 ? "estas tendências" : "esta tendência"}: ${nomes}. Me dá 3 ideias prontas (gancho + formato), no meu tom e nicho, com uma legenda curta em cada.`, "criativa");
  };
  /* LinkedIn: o botão abre a Cria IA no modo LinkedIn e escreve o post. */
  const escreverLinkedIn = (t: Tendencia) => {
    registrarUsoTendencias([t], "tendencias-linkedin");
    openCria(`Escreve um post de LinkedIn pra mim usando a tendência "${t.titulo}"${t.descricao ? ` (${t.descricao})` : ""}.${t.ganchos[0] ? ` Abertura de partida: "${t.ganchos[0]}".` : ""} Estrutura do LinkedIn: abertura nas 2 primeiras linhas (antes do "ver mais"), parágrafos de 1 a 2 frases, uma história real minha, a lição e uma pergunta no fim. Sem link no texto e sem emoji em lista. Deixa entre colchetes o que eu preciso completar.`, "linkedin");
  };
  /* Tendência de leva antiga, sem passos/ganchos/roteiro: a CrIA monta na hora (Walter, 04/12/2026). */
  const montarComCria = (t: Tendencia) => {
    registrarUsoTendencias([t], "tendencias-montar");
    const li = t.rede === "linkedin";
    openCria(`Monta pra mim a tendência "${t.titulo}" (${NOME_REDE[t.rede]})${t.descricao ? `: ${t.descricao}` : ""}. Quero: por que está em alta, como fazer no meu nicho em 3 passos, 3 ${li ? "aberturas prontas (as 2 primeiras linhas antes do \"ver mais\")" : "ganchos prontos"} e ${li ? "a estrutura do post" : "um roteiro curto com os tempos"}. No meu tom.`, li ? "linkedin" : "criativa");
  };
  const salvarIdeia = (t: Tendencia) => {
    registrarUsoTendencias([t], "tendencias-salvar-ideia");
    const notas = [
      t.descricao, t.porque ? `Por que agora: ${t.porque}` : "",
      t.passos.length ? `Como fazer:\n${t.passos.map((p, i) => `${i + 1}. ${p}`).join("\n")}` : "",
      t.ganchos.length ? `Ganchos:\n${t.ganchos.map((g) => `- ${g}`).join("\n")}` : "",
      t.roteiro ? `Roteiro: ${t.roteiro}` : "",
    ].filter(Boolean).join("\n\n");
    createIdea.mutate({ title: t.titulo, notes: notas || null, platform: t.rede === "stories" ? "instagram" : t.rede, origin: "tendencia" }, {
      onSuccess: () => toast.success("Salva nas suas ideias."),
      onError: () => toast.error("Não consegui salvar a ideia agora."),
    });
  };
  const levar = (para: "/app/stories" | "/app/autopilot") => {
    navigate(para, { state: { tendencias: sel.map((t) => t.chave) } });
  };
  const criarStory = (t: Tendencia) => {
    registrarUsoTendencias([t], "tendencias-criar-story");
    navigate("/app/stories", { state: { novoStoryBase: { chave: t.chave, titulo: t.titulo, exemplo: t.exemplo, formato: t.formatoStory } } });
  };
  const abrir = (t: Tendencia) => { const p = new URLSearchParams(params); p.set("t", t.chave); setParams(p); window.scrollTo({ top: 0 }); };
  const fechar = () => { const p = new URLSearchParams(params); p.delete("t"); setParams(p); };
  const trocarRede = (r: AbaRede) => { setRede(r); setFiltro("todas"); };

  const aberta = chaveAberta ? todas.find((t) => t.chave === chaveAberta) ?? null : null;
  if (aberta) {
    return (
      <TendenciaAberta t={aberta} nicho={conta?.niche ?? null} marcada={marcadas.includes(aberta.chave)} onVoltar={fechar}
        onIdeia={() => (aberta.rede === "linkedin" ? escreverLinkedIn(aberta) : aberta.fonte === "story" ? criarStory(aberta) : ideiaCom([aberta]))}
        onSalvar={() => salvarIdeia(aberta)} salvando={createIdea.isPending} onMarcar={() => alternar(aberta.chave)}
        onMontar={() => montarComCria(aberta)} />
    );
  }

  const resumo = resumos[rede] ?? [];
  const filtros = rede === "linkedin" ? FILTROS_LINKEDIN : FILTROS;

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="pb-24 md:pb-0 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        {/* Walter, 04/12/2026: no computador o nome da tela já está na barra de cima; aqui só no celular. */}
        <div className="md:hidden w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-pink-400 flex items-center justify-center shadow-sm shrink-0">
          <TrendingUp className="h-5 w-5 text-white" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <h1 className="md:hidden text-2xl sm:text-3xl font-display font-extrabold text-foreground tracking-tight">Tendências</h1>
          <p className="text-muted-foreground font-body text-[0.8125rem] mt-0.5 md:mt-0">
            {ultima ? `Atualizado em ${new Date(ultima).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}. ` : ""}A próxima sai {proximaLeva()}.
          </p>
        </div>
      </div>

      <div role="tablist" aria-label="Rede" className="flex gap-2 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 pb-0.5">
        {REDES.map((r) => (
          <button key={r} type="button" role="tab" aria-selected={rede === r} onClick={() => trocarRede(r)}
            className={cn("shrink-0 inline-flex items-center gap-1.5 h-11 rounded-full border-[1.5px] px-4 text-[0.875rem] font-body font-bold transition-colors",
              rede === r ? COR_REDE[r] : "border-border bg-card text-foreground hover:border-primary/40")}>
            {NOME_REDE[r]}
            <span className={cn("text-[0.6875rem] rounded-full px-1.5 py-px tabular-nums", rede === r ? "bg-white/25" : "bg-muted")}>{contagem[r]}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-20 text-center"><Loader2 className="h-6 w-6 text-primary mx-auto animate-spin" /></div>
      ) : todas.length === 0 ? (
        <div className="border border-dashed border-border rounded-2xl py-16 px-6 text-center">
          <TrendingUp className="h-7 w-7 text-muted-foreground/40 mx-auto mb-3" strokeWidth={1.5} />
          <p className="text-sm font-body text-foreground font-medium">Banco de tendências ainda não atualizado</p>
          <p className="text-xs font-body text-muted-foreground mt-1">{isAdmin ? "Gere a primeira leva pelo Painel Admin → Banco de Tendências." : "Em breve a curadoria do CRIA traz as novidades aqui."}</p>
        </div>
      ) : (
        <>
          {resumo.length > 0 && (
            <section className="rounded-[20px] bg-primary/[0.07] border border-primary/20 p-4 flex flex-col gap-2">
              <h2 className="text-[0.75rem] font-body font-extrabold uppercase tracking-wider text-primary">O que mudou essa semana</h2>
              {resumo.map((r, i) => <p key={i} className="text-[0.875rem] font-body text-foreground leading-relaxed">{i + 1}. {r}</p>)}
            </section>
          )}

          {rede !== "stories" ? (
            <>
              <div className="flex flex-wrap items-center gap-1.5" data-tour="tend-plano">
                {filtros.map(([k, r]) => <Chip key={k} on={filtro === k} onClick={() => setFiltro(k)}>{r}</Chip>)}
                <span className="w-px h-5 bg-border mx-0.5" aria-hidden />
                <Chip on={soNicho} onClick={() => setSoNicho((v) => !v)}>Pro seu nicho</Chip>
              </div>

              {rede !== "linkedin" && (filtro === "todas" || filtro === "data") && (
                <section>
                  <p className="text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground mb-2">Datas que vêm aí</p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {datas.map((d) => (
                      <div key={d.iso} className="min-w-[150px] rounded-2xl bg-card border border-border p-3 flex flex-col gap-0.5">
                        <b className="font-display font-extrabold text-xl">{dataCurta(d.iso)}</b>
                        <span className="text-xs font-body text-muted-foreground"><b className="text-foreground">{d.nome}</b> · {d.dica}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div data-tour="tend-lista" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {postsVisiveis.map((t) => (
                  <CartaoTendencia key={t.chave} t={t} marcada={marcadas.includes(t.chave)} maisUsada={maisUsadas.has(`${t.fonte}:${t.id}`)}
                    onMarcar={() => alternar(t.chave)} onAbrir={() => abrir(t)}
                    onIdeia={() => (t.rede === "linkedin" ? escreverLinkedIn(t) : ideiaCom([t]))} />
                ))}
                {postsVisiveis.length === 0 && deOutros.length === 0 && (
                  <p className="text-sm font-body text-muted-foreground col-span-full py-6 text-center">
                    {daRede.length === 0 ? `As tendências do ${NOME_REDE[rede]} chegam na próxima leva do robô.` : "Nada nesse filtro agora."}
                  </p>
                )}
              </div>

              {deOutros.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <div>
                    <h2 className="text-[0.75rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">De outros nichos</h2>
                    <p className="text-[0.8125rem] font-body text-muted-foreground">Dá pra adaptar pro seu: a CrIA ajusta quando você clica em {rede === "linkedin" ? "Escrever o post" : "Virar ideia"}.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {deOutros.map((t) => (
                      <CartaoTendencia key={t.chave} t={t} marcada={marcadas.includes(t.chave)} maisUsada={maisUsadas.has(`${t.fonte}:${t.id}`)}
                        onMarcar={() => alternar(t.chave)} onAbrir={() => abrir(t)}
                        onIdeia={() => (t.rede === "linkedin" ? escreverLinkedIn(t) : ideiaCom([t]))} />
                    ))}
                  </div>
                </section>
              )}

              {sel.length > 0 && (
                <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+84px)] md:bottom-3 z-20 rounded-[18px] bg-foreground text-background px-3.5 py-3 flex flex-wrap items-center gap-2 shadow-xl">
                  <span className="flex-1 min-w-[150px] text-[0.8125rem] font-body">{sel.length} tendência{sel.length > 1 ? "s" : ""} marcada{sel.length > 1 ? "s" : ""}</span>
                  <Button size="sm" variant="secondary" className="rounded-full h-8 bg-white/10 text-background hover:bg-white/20" onClick={() => ideiaCom(sel)}><span aria-hidden>✦</span> Ideias de post com a <CrIA /></Button>
                  <Button size="sm" variant="secondary" className="rounded-full h-8 bg-white/10 text-background hover:bg-white/20" onClick={() => levar("/app/stories")}>Montar stories com elas</Button>
                  <Button size="sm" className="rounded-full h-8" onClick={() => levar("/app/autopilot")}>Levar pro Cria Plano</Button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5" data-tour="tend-plano">
                <Chip on={tipoStory === "todos"} onClick={() => setTipoStory("todos")}>Todos</Chip>
                {tiposComStory.map((tp) => <Chip key={tp} on={tipoStory === tp} onClick={() => setTipoStory(tp)}>{NOME_TIPO[tp]}</Chip>)}
              </div>

              <div data-tour="tend-lista" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {storiesVisiveis.map((t) => {
                  const on = marcadas.includes(t.chave);
                  const tp = tipoDoFormato(t.formatoStory);
                  const fmt = nomeFormato(t.formatoStory);
                  const n = quantosStories(t.exemplo);
                  return (
                    <div key={t.chave} className={cn("bg-card rounded-[18px] p-3.5 flex flex-col gap-2 border-[1.5px]", on ? "border-primary" : "border-transparent")}>
                      <div className="flex flex-wrap gap-1.5">
                        <span className={cn("text-[0.6875rem] font-body font-bold rounded-full px-2.5 py-0.5", COR_TIPO_STORY[tp])}>{NOME_TIPO[tp]}{fmt ? ` · ${fmt}` : ""}</span>
                        {t.forca && <span className={cn("text-[0.6875rem] font-body font-bold rounded-full px-2.5 py-0.5", COR_FORCA[t.forca])}>{NOME_FORCA[t.forca]}</span>}
                        {n > 1 && <span className="text-[0.6875rem] font-body rounded-full px-2.5 py-0.5 bg-muted text-muted-foreground">{n} stories</span>}
                        {t.esforco && <span className="text-[0.6875rem] font-body rounded-full px-2.5 py-0.5 bg-muted text-muted-foreground">Esforço {NOME_ESFORCO[t.esforco].toLowerCase()}</span>}
                      </div>
                      <h3 className="font-display font-bold text-[1.03125rem] leading-snug text-foreground">{t.titulo}</h3>
                      {t.descricao && <p className="text-[0.8rem] font-body text-muted-foreground leading-relaxed">{t.descricao}</p>}
                      {t.exemplo && (
                        <div className="text-[0.78125rem] font-body text-foreground bg-primary/[0.06] rounded-xl px-2.5 py-2 leading-relaxed">
                          <b className="block text-[0.65625rem] uppercase tracking-wider text-primary mb-0.5">Como fazer</b>{t.exemplo}
                        </div>
                      )}
                      {t.porque && <p className="text-[0.75rem] font-body text-muted-foreground leading-relaxed"><b className="text-foreground">Por que agora:</b> {t.porque}</p>}
                      <div className="flex flex-wrap gap-1.5 mt-auto pt-2.5 border-t border-border">
                        <Button size="sm" className="rounded-full h-9" onClick={() => criarStory(t)}>Criar este story</Button>
                        <Button size="sm" variant="outline" className={cn("rounded-full h-9", on && "border-primary text-primary")} onClick={() => alternar(t.chave)}>
                          {on ? <><Check className="h-3.5 w-3.5" /> Marcada pra semana</> : "Marcar pra semana"}
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {storiesVisiveis.length === 0 && <p className="text-sm font-body text-muted-foreground col-span-full py-6 text-center">Nenhum formato de story nesse filtro agora.</p>}
              </div>

              {sel.length > 0 && (
                <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+84px)] md:bottom-3 z-20 rounded-[18px] bg-foreground text-background px-3.5 py-3 flex flex-wrap items-center gap-2 shadow-xl">
                  <span className="flex-1 min-w-[150px] text-[0.8125rem] font-body">{sel.length} formato{sel.length > 1 ? "s" : ""} marcado{sel.length > 1 ? "s" : ""} pra semana</span>
                  <Button size="sm" variant="secondary" className="rounded-full h-9 bg-white/10 text-background hover:bg-white/20" onClick={limpar}>Limpar</Button>
                  <Button size="sm" className="rounded-full h-9" onClick={() => { registrarUsoTendencias(sel, "tendencias-montar-semana"); levar("/app/stories"); }}>
                    <span aria-hidden>✦</span> Montar a semana com a <CrIA sobreLaranja />
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </motion.div>
  );
}

/* O robô grava o nicho sem acento e em minúscula ("musica"); na tela volta com acento. */
const ACENTO_NICHO: Record<string, string> = {
  musica: "Música", "saude mental": "Saúde mental", saude: "Saúde", estetica: "Estética", nutricao: "Nutrição",
  gastronomia: "Gastronomia", educacao: "Educação", psicologia: "Psicologia", odontologia: "Odontologia",
};
function nomeNicho(n: string): string {
  const k = n.trim().toLowerCase();
  return ACENTO_NICHO[k] ?? k.charAt(0).toUpperCase() + k.slice(1);
}

function ordemForca(t: Tendencia): number {
  return t.forca === "subindo" ? 0 : t.forca === "pico" ? 1 : t.forca === "saindo" ? 3 : 2;
}

function Selos({ t, maisUsada }: { t: Tendencia; maisUsada?: boolean }) {
  const vale = ddmm(t.valeAte);
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className={cn("text-[0.6875rem] font-body font-bold rounded-full px-2.5 py-0.5", COR_TIPO_TENDENCIA[t.tipo as TipoTendencia])}>{nomeTipo(t.tipo, t.rede)}</span>
      {t.forca && <span className={cn("text-[0.6875rem] font-body font-bold rounded-full px-2.5 py-0.5", COR_FORCA[t.forca])}>{NOME_FORCA[t.forca]}</span>}
      {t.tipo === "data" && vale
        ? <span className="text-[0.6875rem] font-body rounded-full px-2.5 py-0.5 bg-muted text-muted-foreground">Vale até {vale}</span>
        : t.esforco && <span className="text-[0.6875rem] font-body rounded-full px-2.5 py-0.5 bg-muted text-muted-foreground">Esforço {NOME_ESFORCO[t.esforco].toLowerCase()}</span>}
      {t.nicho && t.nicho !== "geral" && <span className="text-[0.6875rem] font-body rounded-full px-2.5 py-0.5 border border-border text-muted-foreground">{nomeNicho(t.nicho)}</span>}
      {maisUsada && <span className="text-[0.6875rem] font-body font-bold rounded-full px-2.5 py-0.5 bg-primary/10 text-primary">Mais usada no Cria</span>}
    </div>
  );
}

export function CartaoTendencia({ t, marcada, maisUsada, onMarcar, onAbrir, onIdeia }: {
  t: Tendencia; marcada: boolean; maisUsada: boolean; onMarcar: () => void; onAbrir: () => void; onIdeia: () => void;
}) {
  const li = t.rede === "linkedin";
  /* Walter, 04/12/2026 ("ta feio"): o cartão mostra o que tem dentro (passos,
     ganchos, roteiro) pra pessoa saber que vale abrir; o texto vai sem rótulo
     "Como usar" e corta em 3 linhas; o título abre a tendência; botões menores. */
  const dentro = [
    t.passos.length ? `${t.passos.length} passos` : "",
    t.ganchos.length ? `${t.ganchos.length} ${li ? "aberturas" : "ganchos"}` : "",
    t.roteiro ? (li ? "estrutura" : "roteiro") : "",
  ].filter(Boolean);
  return (
    <div className={cn("group bg-card rounded-[20px] p-4 flex flex-col gap-2.5 border-[1.5px] transition-shadow hover:shadow-md", marcada ? "border-primary" : "border-border")}>
      <div className="flex items-start justify-between gap-2">
        <Selos t={t} maisUsada={maisUsada} />
        <button type="button" onClick={onMarcar} aria-pressed={marcada} aria-label={marcada ? "Desmarcar" : "Marcar pra levar junto"}
          className={cn("shrink-0 -mt-1 -mr-1 h-9 w-9 rounded-full border-[1.5px] grid place-items-center transition-colors",
            marcada ? "bg-primary border-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-primary/50")}>
          <Check className="h-4 w-4" />
        </button>
      </div>
      <button type="button" onClick={onAbrir} className="text-left">
        <h3 className="font-display font-bold text-[1.125rem] leading-tight text-foreground group-hover:text-primary transition-colors">{t.titulo}</h3>
      </button>
      {t.porque
        ? <p className="text-[0.84375rem] font-body text-foreground/80 leading-relaxed line-clamp-3"><b className="text-foreground">Por que agora:</b> {t.porque}</p>
        : t.descricao && <p className="text-[0.84375rem] font-body text-muted-foreground leading-relaxed line-clamp-3">{t.descricao}</p>}
      {t.ganchos[0] && (
        <div className="rounded-[14px] bg-muted/60 px-3 py-2.5 text-[0.84375rem] font-body leading-snug">
          <span className="block text-[0.65625rem] font-extrabold uppercase tracking-wider text-muted-foreground mb-0.5">{li ? "Abertura pronta" : "Gancho pronto"}</span>
          “{t.ganchos[0]}”
        </div>
      )}
      <div className="mt-auto pt-2.5 border-t border-border flex items-center gap-2">
        <button type="button" onClick={onAbrir} className="flex-1 min-w-0 text-left text-[0.8125rem] font-body font-bold text-primary hover:underline truncate">
          {dentro.length ? `Ver ${dentro.join(", ")}` : "Ver detalhes"}
        </button>
        <Button size="sm" className="shrink-0 rounded-full h-10 md:h-9 px-4 font-bold" onClick={onIdeia}>{li ? "Escrever o post" : "Virar ideia"}</Button>
      </div>
    </div>
  );
}

function Bloco({ rotulo, dica, children }: { rotulo: string; dica?: string; children: React.ReactNode }) {
  return (
    <section className="bg-card border border-border rounded-[20px] p-4 md:p-5 flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[0.75rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">{rotulo}</h2>
        {dica && <span className="text-[0.6875rem] font-body text-muted-foreground">{dica}</span>}
      </div>
      {children}
    </section>
  );
}

/** A tendência aberta: tudo mastigado (mockup "Tendência aberta", 04/12/2026). */
export function TendenciaAberta({ t, nicho, marcada, salvando, onVoltar, onIdeia, onSalvar, onMarcar, onMontar }: {
  t: Tendencia; nicho: string | null; marcada: boolean; salvando: boolean;
  onVoltar: () => void; onIdeia: () => void; onSalvar: () => void; onMarcar: () => void; onMontar?: () => void;
}) {
  const li = t.rede === "linkedin";
  const story = t.fonte === "story";
  const vale = ddmm(t.valeAte);
  const copiar = (txt: string) => { void navigator.clipboard?.writeText(txt).then(() => toast.success("Copiado.")); };
  const nichoTxt = t.nicho && t.nicho !== "geral" ? t.nicho : nicho;
  /* Walter, 04/12/2026: tendência da leva antiga só tinha "O que é" e a tela
     ficava pelada. Agora os quadrinhos só aparecem com dado de verdade (nada de
     "-") e, se faltar passo a passo, gancho e roteiro, entra um aviso com
     "Montar com a CrIA", que monta tudo isso na hora pro nicho da pessoa. */
  const infos = [
    t.esforco ? ["Esforço", NOME_ESFORCO[t.esforco], t.esforcoTempo] : null,
    vale ? ["Vale até", `~ ${vale}`, "depois cansa"] : null,
    t.servePra ? ["Serve pra", t.servePra, null] : null,
  ].filter(Boolean) as Array<[string, string, string | null]>;
  const semMiolo = !story && t.passos.length === 0 && t.ganchos.length === 0 && !t.roteiro;

  const acoes = (
    <div className="flex flex-col gap-2">
      <Button className="rounded-full h-12 font-bold" onClick={onIdeia}>
        {li ? "Escrever o post" : story ? "Criar este story" : <><span aria-hidden>✦</span> Virar ideia com a <CrIA sobreLaranja /></>}
      </Button>
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1 rounded-full h-12 font-bold" onClick={onSalvar} disabled={salvando}>
          {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar nas ideias"}
        </Button>
        <Button variant="outline" className={cn("flex-1 rounded-full h-12 font-bold", marcada && "border-primary text-primary")} onClick={onMarcar}>
          {marcada ? <><Check className="h-4 w-4" /> Marcada</> : "Marcar pra semana"}
        </Button>
      </div>
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="pb-24 md:pb-6 flex flex-col gap-3.5 max-w-5xl">
      <button type="button" onClick={onVoltar} className="self-start inline-flex items-center gap-1.5 h-11 font-body font-bold text-[0.875rem] text-primary">
        <ChevronLeft className="h-[18px] w-[18px]" /> Tendências
      </button>
      <div className="flex flex-wrap gap-1.5">
        <span className={cn("text-[0.6875rem] font-body font-bold rounded-full px-2.5 py-0.5", COR_REDE[t.rede])}>{NOME_REDE[t.rede]}</span>
        {!story && <span className={cn("text-[0.6875rem] font-body font-bold rounded-full px-2.5 py-0.5", COR_TIPO_TENDENCIA[t.tipo as TipoTendencia])}>{nomeTipo(t.tipo, t.rede)}</span>}
        {t.forca && <span className={cn("text-[0.6875rem] font-body font-bold rounded-full px-2.5 py-0.5", COR_FORCA[t.forca])}>{NOME_FORCA[t.forca]}</span>}
      </div>
      <h1 className="font-display font-extrabold text-[1.75rem] md:text-[2rem] leading-[1.1] text-foreground max-w-3xl">{t.titulo}</h1>

      {/* Celular: uma coluna. Computador: conteúdo à esquerda, resumo e botões fixos à direita. */}
      <div className="grid gap-3.5 md:grid-cols-[minmax(0,1fr)_300px] md:items-start">
        <div className="flex flex-col gap-3.5 min-w-0">
          {infos.length > 0 && (
            <div className={cn("grid gap-2 md:hidden", infos.length === 3 ? "grid-cols-3" : infos.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
              {infos.map(([r, v, s]) => <Info key={r} rotulo={r} valor={v} sub={s} />)}
            </div>
          )}

          {t.descricao && <Bloco rotulo={story ? "Como fazer" : "O que é"}><p className="text-[0.9375rem] font-body leading-relaxed">{t.descricao}</p></Bloco>}
          {t.porque && <Bloco rotulo="Por que está em alta"><p className="text-[0.9375rem] font-body leading-relaxed">{t.porque}</p></Bloco>}
          {story && t.exemplo && <Bloco rotulo="Story pronto"><p className="text-[0.9375rem] font-body leading-relaxed whitespace-pre-line">{t.exemplo}</p></Bloco>}
          {t.passos.length > 0 && (
            <Bloco rotulo={`Como fazer${nichoTxt ? ` no seu nicho (${nichoTxt.toLowerCase()})` : ""}`}>
              {t.passos.map((p, i) => (
                <div key={i} className="flex gap-3 items-start">
                  <span className="shrink-0 h-6 w-6 rounded-full bg-primary/10 text-primary font-display font-extrabold text-[0.8125rem] grid place-items-center mt-0.5">{i + 1}</span>
                  <p className="text-[0.9375rem] font-body leading-relaxed">{p}</p>
                </div>
              ))}
            </Bloco>
          )}
          {t.ganchos.length > 0 && (
            <Bloco rotulo={li ? `${t.ganchos.length} aberturas prontas` : `${t.ganchos.length} ganchos prontos`} dica="toque pra copiar">
              {t.ganchos.map((g, i) => (
                <button key={i} type="button" onClick={() => copiar(g)}
                  className="flex items-start gap-2.5 text-left rounded-[14px] bg-muted/60 hover:bg-muted px-3 py-2.5 text-[0.9375rem] font-body leading-snug">
                  <span className="font-display font-extrabold text-primary">{i + 1}</span>
                  <span className="flex-1">“{g}”</span>
                  <Copy className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-label="Copiar" />
                </button>
              ))}
            </Bloco>
          )}
          {t.roteiro && <Bloco rotulo={li ? "Estrutura do post" : "Roteiro"}><p className="text-[0.9375rem] font-body leading-relaxed whitespace-pre-line">{t.roteiro}</p></Bloco>}
          {/* Walter, 07/12/2026: pauta de LinkedIn sai de notícia; a fonte fica à
              mão pra pessoa conferir o número antes de postar e linkar no 1º comentário. */}
          {t.fontes.length > 0 && (
            <Bloco rotulo={li ? "Notícia de onde saiu" : "De onde saiu"}>
              {t.fontes.map((u) => (
                <a key={u} href={u} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[0.875rem] font-body font-semibold text-primary hover:underline break-all">
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />{dominio(u)}
                </a>
              ))}
            </Bloco>
          )}

          {semMiolo && (
            <section className="rounded-[20px] border-[1.5px] border-dashed border-primary/30 bg-primary/[0.04] p-4 flex flex-col gap-2.5">
              <h2 className="font-display font-bold text-[1.0625rem] leading-tight">Falta o passo a passo desta</h2>
              <p className="text-[0.875rem] font-body text-muted-foreground leading-relaxed">
                Ela veio de uma leva antiga, sem {li ? "aberturas e estrutura" : "ganchos e roteiro"}. A próxima leva do robô sai {proximaLeva()} já mastigada.
                {onMontar ? " Se quiser agora, a CrIA monta pro seu nicho." : ""}
              </p>
              {onMontar && (
                <Button variant="outline" className="self-start rounded-full h-11 font-bold border-primary/40 text-primary hover:bg-primary/5" onClick={onMontar}>
                  <span aria-hidden>✦</span> Montar com a <CrIA />
                </Button>
              )}
            </section>
          )}

          <div className="md:hidden pt-1">{acoes}</div>
        </div>

        <aside className="hidden md:flex flex-col gap-3 sticky top-20">
          {infos.length > 0 && (
            <div className="bg-card border border-border rounded-[20px] p-4 flex flex-col gap-3">
              {infos.map(([r, v, s]) => (
                <div key={r} className="flex items-baseline justify-between gap-3">
                  <span className="text-[0.6875rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">{r}</span>
                  <span className="text-right">
                    <b className="font-body font-extrabold text-[0.9375rem]">{v}</b>
                    {s && <span className="block text-[0.75rem] font-body text-muted-foreground">{s}</span>}
                  </span>
                </div>
              ))}
            </div>
          )}
          {acoes}
        </aside>
      </div>
    </motion.div>
  );
}

function dominio(u: string): string {
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; }
}

function Info({ rotulo, valor, sub }: { rotulo: string; valor: string; sub: string | null }) {
  return (
    <div className="bg-card border border-border rounded-[14px] p-2.5 min-w-0">
      <div className="text-[0.625rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">{rotulo}</div>
      <div className="font-body font-extrabold text-[0.9375rem] leading-tight break-words">{valor}</div>
      {sub && <div className="text-[0.75rem] font-body text-muted-foreground">{sub}</div>}
    </div>
  );
}
