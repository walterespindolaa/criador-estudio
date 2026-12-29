import { useEffect, useMemo, useState } from "react";
import { TituloTela } from "@/components/TituloTela";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Loader2, Check, RefreshCw, Wand2, ChevronDown, X, Minus, Plus } from "lucide-react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { usePillars } from "@/hooks/usePillars";
import { usePosts } from "@/hooks/usePosts";
import { useBrandContext } from "@/hooks/useBrandContext";
import { useResumoDesempenho } from "@/hooks/useResumoDesempenho";
import { useSocialConnection } from "@/hooks/useSocialInsights";
import { useConexoesProprias, estadoConexaoRede } from "@/hooks/usePublicarRedes";
import { callAIContextBuilder, type AutopilotPost, type ConceitoPlano } from "@/lib/ai/claude";
import { bestTimes } from "@/lib/bestTimes";
import { FORMAT_LABELS } from "@/lib/constants";
import { formatColorVars, FORMAT_CHIP_SOFT_CLASS, FORMAT_DOT_CLASS } from "@/lib/format-colors";
// tomVarsFixo (Walter, 29/12/2026): a cor diz qual é o conceito na lista; se todas virassem a cor da pessoa, perdia a leitura.
import { tomVars, tomVarsFixo, type Tom } from "@/lib/visualCriador";
import { erroDaIA } from "@/lib/erroDaIA";
import { REDES_PLANO, NOME_REDE_PLANO, normalizarRedes, redesDoPost, formatoNaRede, notaDeRedes, type RedePlano } from "@/lib/redesDoPlano";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toISODateBR } from "@/lib/date-br";
import { cn } from "@/lib/utils";
import { CrIA } from "@/components/brand/CrIA";
import { LogoRede } from "@/components/shared/LogoRede";
import { EscolherRedes } from "@/components/plano/EscolherRedes";
import { ChipTom, CaixaVazia, CartaoEsqueleto, ROTULO, segmento } from "@/components/plano/pecas";
import { TrendPickerDialog } from "@/components/tendencias/TrendPickerDialog";
import { useTendencias, tendenciasParaIA, registrarUsoTendencias, serveProNicho, type Tendencia } from "@/hooks/useTendencias";
import { proximasDatas, dataCurta } from "@/lib/datasComerciais";

/* ═══════════════════════════════════════════════════════════════════════════
   CRIA PLANO v2 (28/10/2026, mockup aprovado, aba 4)

   1. Conceito: a Cria IA lê as tendências marcadas e a marca e propõe 4
      conceitos (o fio do plano). A pessoa escolhe 1, mistura 2 ou escreve o seu.
   2. Ritmo e redes: onde sai (uma rede ou um mix), período, posts por semana
      e horário.
   3. Resultado com fio: resumo (mix de formatos, pilares, datas) e a lista
      semana a semana, cada post com rede, gancho e porquê. "Trocar ideia" refaz
      um post sem refazer o plano; desmarcar tira; o botão conta quantos vão.

   LAPIDADA (Walter, 29/12/2026: "Cria Plano está defasado, diferente do padrão
   das páginas; deixar mais bonito, fluido, e ter a opção de escolher se é pra
   Instagram, TikTok, LinkedIn ou um mix"). O que mudou: a tela entrou no padrão
   do criador (botões de 44px, escolhido na cor do Mundo CRIA em vez de preto,
   cartões de borda fina, carregando no formato do cartão), ganhou a escolha de
   redes com logo e passou a guardar a rede de cada post dentro do próprio plano
   (campo posts de autopilot_runs, que já é JSON: não precisou de coluna nova).
   ═══════════════════════════════════════════════════════════════════════════ */

const sbFrom = supabase.from.bind(supabase) as unknown as (t: string) => ReturnType<typeof supabase.from>;

/* O tipo AutopilotPost mora em lib/ai/claude.ts, que outras telas usam: as
   redes entram aqui por cima, sem mexer no arquivo de todo mundo. */
type PostPlano = AutopilotPost & { redes?: string[]; adaptar?: string };
type RunRow = { id: string; periodo: string; foco: string | null; qtd: number; posts: PostPlano[]; created_at: string };
type Item = Omit<PostPlano, "redes"> & { redes: RedePlano[]; id: number; selected: boolean; date: string; time: string; semana: number; enviado?: boolean };
type Resumo = { titulo?: string; fio?: string };
type RespostaPlano = { posts?: PostPlano[]; resumo?: Resumo };

/* Cor de cada conceito: as quatro cores da marca (visualCriador), na ordem em
   que os conceitos chegam. Antes eram quatro hex soltos, fora da paleta. */
const TONS_CONCEITO: Tom[] = ["laranja", "azul", "rosa", "verde"];
const PERIODOS: Array<[number, string]> = [[1, "1 semana"], [2, "2 semanas"], [4, "Mês"]];
const DIA_CURTO = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
const CONCEITOS_KEY = "cria_plano_conceitos_v1";
const REDES_KEY = "cria_plano_redes_v1";
/* Horário do LinkedIn: o bestTimes não tem essa rede e cairia no do Instagram
   (noite). No LinkedIn o pico é horário comercial. */
const HORARIOS_LINKEDIN = ["08:00", "12:00", "18:00"];

/** A última escolha de redes fica no aparelho, por conta: quem planeja sempre
 *  pro mesmo mix não remarca toda vez. */
function lerRedesSalvas(conta: string | null): RedePlano[] | null {
  try {
    const l = normalizarRedes(JSON.parse(localStorage.getItem(`${REDES_KEY}:${conta}`) ?? "null"));
    return l.length ? l : null;
  } catch { return null; }
}

function deriveUserSlots(list: { scheduled_time?: string | null }[]): string[] | null {
  const counts: Record<string, number> = {};
  let n = 0;
  for (const p of list) {
    const t = p.scheduled_time;
    if (!t) continue;
    const hh = t.slice(0, 2);
    if (!/^\d{2}$/.test(hh)) continue;
    counts[hh] = (counts[hh] || 0) + 1; n++;
  }
  if (n < 4) return null;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h]) => `${h}:00`);
  return top.length ? [...new Set(top)].sort() : null;
}

/** Conceitos ficam guardados no aparelho por 3 dias: voltar na página não
 *  gasta geração da Cria IA. "Outros conceitos" pede novos. */
function lerConceitosSalvos(conta: string | null): ConceitoPlano[] | null {
  try {
    const raw = localStorage.getItem(`${CONCEITOS_KEY}:${conta}`);
    if (!raw) return null;
    const j = JSON.parse(raw) as { em: number; lista: ConceitoPlano[] };
    // Walter, 29/12/2026: a guarda valia 3 dias e, vencida, a tela gerava de novo
    // sozinha. Como agora só gera no botão, o último resultado fica 30 dias à mão.
    if (Date.now() - j.em > 30 * 86400000) return null;
    return j.lista?.length ? j.lista : null;
  } catch { return null; }
}
function salvarConceitos(conta: string | null, lista: ConceitoPlano[]) {
  try { localStorage.setItem(`${CONCEITOS_KEY}:${conta}`, JSON.stringify({ em: Date.now(), lista })); } catch { /* ok */ }
}

export default function Autopilot() {
  const { user } = useAuth();
  const { activeAccountId } = useActiveAccount();
  const { profile } = useActiveProfile();
  const { pillars } = usePillars();
  const { posts, createPost } = usePosts();
  const { brandContext, hasBrandContext } = useBrandContext();
  const { data: todasTendencias, isLoading: carregandoTend } = useTendencias();
  /* Desde 09/11/2026 o banco tem tendência por nicho: o plano só enxerga as do
     nicho da conta e as gerais (antes pegava as 3 primeiras de qualquer nicho). */
  const tendencias = useMemo(() => todasTendencias.filter((t) => serveProNicho(t, profile?.niche)), [todasTendencias, profile?.niche]);
  const desempenho = useResumoDesempenho();
  const qc = useQueryClient();
  const location = useLocation();
  const vindas = useMemo(() => (location.state as { tendencias?: string[] } | null)?.tendencias ?? [], [location.state]);

  /* 1. base de tendências: as que vieram da página Tendências, ou as 3 mais novas de posts.
     Walter, 29/12/2026 (lapidada): a base só nascia quando havia tendência. Conta
     de nicho sem nenhuma ficava com a base vazia pra sempre, os conceitos nunca
     eram pedidos e a tela abria só com o "Do meu jeito". Agora espera a busca
     terminar e segue mesmo sem tendência. */
  const [base, setBase] = useState<string[] | null>(null);
  useEffect(() => {
    if (base !== null || carregandoTend) return;
    const ini = vindas.length ? vindas : tendencias.filter((t) => t.fonte === "conteudo").slice(0, 3).map((t) => t.chave);
    setBase(ini);
  }, [tendencias, base, vindas, carregandoTend]);
  const baseLista = useMemo(() => tendencias.filter((t) => (base ?? []).includes(t.chave)), [tendencias, base]);
  const chipsTend = useMemo(() => {
    const vis = tendencias.filter((t) => t.fonte === "conteudo").slice(0, 4).map((t) => t.chave);
    return [...new Set([...(base ?? []), ...vis])].map((c) => tendencias.find((t) => t.chave === c)).filter(Boolean) as Tendencia[];
  }, [tendencias, base]);
  const [picker, setPicker] = useState(false);

  const [conceitos, setConceitos] = useState<ConceitoPlano[] | null>(() => lerConceitosSalvos(activeAccountId));
  const [gerandoConceitos, setGerandoConceitos] = useState(false);
  const [selC, setSelC] = useState<string[]>([]);
  const [livre, setLivre] = useState("");

  const datas = useMemo(() => proximasDatas(new Date(), 4), []);
  const recentes = useMemo(() => posts.slice(0, 15).map((p) => p.title).filter(Boolean).join("; "), [posts]);

  const pedirConceitos = async (evitar?: string) => {
    if (gerandoConceitos) return;
    setPediuConceitos(true);
    setGerandoConceitos(true);
    try {
      const res = (await callAIContextBuilder({
        operation: "autopilot-conceitos",
        data: {
          nicho: profile?.niche ?? undefined,
          pilares: pillars.map((p) => p.name).join(", ") || undefined,
          escolhidas: baseLista.length ? tendenciasParaIA(baseLista) : undefined,
          tendencias: tendenciasParaIA(tendencias.filter((t) => t.fonte === "conteudo")),
          datas: datas.map((d) => `${d.nome} ${dataCurta(d.iso)} (faltam ${d.diasAte} dias)`).join("; "),
          performou: desempenho.texto || undefined,
          recentes: recentes || undefined,
          evitar,
          brandContext: hasBrandContext ? brandContext : undefined,
        },
      })) as { conceitos?: ConceitoPlano[] };
      const lista = (res?.conceitos ?? []).filter((c) => c?.nome).slice(0, 4);
      if (!lista.length) throw new Error("vazio");
      setConceitos(lista);
      setSelC([lista[0].nome]);
      salvarConceitos(activeAccountId, lista);
      if (baseLista.length) registrarUsoTendencias(baseLista, "cria-plano-conceitos");
    } catch (e) {
      toast.error(erroDaIA(e, "Não consegui trazer os conceitos agora. Tente de novo.", "O Cria Plano é do plano Studio."));
    } finally {
      setGerandoConceitos(false);
    }
  };
  /* Walter, 29/12/2026: abrir a tela não chama mais a IA sozinha. Antes, sem
     conceito guardado (primeira visita ou guarda vencida), a geração disparava
     em toda visita: custava dinheiro e tempo sem a pessoa pedir. Agora a tela
     mostra o último resultado guardado e só gera no botão. */
  const [pediuConceitos, setPediuConceitos] = useState(false);
  useEffect(() => {
    if (conceitos && selC.length === 0) setSelC([conceitos[0].nome]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, conceitos]);

  /* 2. ritmo e redes.
     Walter, 29/12/2026: as redes já vêm marcadas com o que a conta tem conectado
     (Instagram pelo Insights; TikTok, YouTube e LinkedIn pelo Publicar nas
     redes). Sem nada conectado, Instagram. Se a pessoa já escolheu antes, vale a
     escolha dela. Os dois ganchos são só de leitura. */
  const { data: conexaoIg, isFetched: igLida } = useSocialConnection();
  const { data: conexoes, isFetched: redesLidas } = useConexoesProprias(user?.id);
  const conectadas = useMemo<RedePlano[]>(() => REDES_PLANO.filter((r) =>
    r === "instagram" ? !!conexaoIg : (conexoes ?? []).some((c) => c.provider === r && !estadoConexaoRede(c).vencida)), [conexaoIg, conexoes]);
  const [semanas, setSemanas] = useState(4);
  const [porSemana, setPorSemana] = useState(3);
  const [onde, setOndeBruto] = useState<RedePlano[]>(() => lerRedesSalvas(activeAccountId) ?? ["instagram"]);
  const [escolheuRedes, setEscolheuRedes] = useState(() => !!lerRedesSalvas(activeAccountId));
  useEffect(() => {
    if (escolheuRedes || !igLida || !redesLidas || !conectadas.length) return;
    setOndeBruto(conectadas);
  }, [escolheuRedes, igLida, redesLidas, conectadas]);
  const setOnde = (v: RedePlano[]) => {
    setEscolheuRedes(true);
    setOndeBruto(v);
    try { localStorage.setItem(`${REDES_KEY}:${activeAccountId}`, JSON.stringify(v)); } catch { /* modo privado */ }
  };
  const [usarPico, setUsarPico] = useState(true);
  const habito = useMemo(() => deriveUserSlots(posts), [posts]);
  const userSlots = desempenho.horarios?.slots ?? habito;
  /* Horário por rede: com mix, cada post usa o pico da rede principal dele. Os
     horários de pico da pessoa (medidos no Instagram) valem pra todas. */
  const slotsDe = (rede: RedePlano): string[] =>
    usarPico && userSlots ? userSlots : rede === "linkedin" ? HORARIOS_LINKEDIN : bestTimes(rede, profile?.niche).slots;
  const slots = slotsDe(onde[0] ?? "instagram");

  /* 3. resultado */
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [resumo, setResumo] = useState<Resumo>({});
  const [semanaVis, setSemanaVis] = useState(1);
  const [editando, setEditando] = useState<number | null>(null);
  const [trocando, setTrocando] = useState<number | null>(null);

  const escolhidos = useMemo(() => {
    const l = (conceitos ?? []).filter((c) => selC.includes(c.nome));
    return livre.trim() ? [...l, { nome: livre.trim(), lead: "", agora: "", usa: [], mix: "", exemplos: [] }] : l;
  }, [conceitos, selC, livre]);
  /* Conceito que não está na lista de agora (o "Do meu jeito" ou o de um plano
     reaberto) fica no tom neutro. */
  const tomDo = (nome?: string): Tom => {
    const i = (conceitos ?? []).findIndex((c) => c.nome === nome);
    return i >= 0 ? TONS_CONCEITO[i % TONS_CONCEITO.length] : "areia";
  };

  const { data: runs = [] } = useQuery<RunRow[]>({
    queryKey: ["autopilot-runs", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await sbFrom("autopilot_runs").select("*").eq("user_id", user!.id).order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return (data as RunRow[]) ?? [];
    },
  });

  /* Rede e formato de cada post, conferidos aqui e não só pedidos à IA: ela às
     vezes devolve rede que não foi escolhida ou formato de outra rede ("reels"
     no LinkedIn). `permitidas` vem vazio no plano antigo reaberto, que não
     tinha redes: ele segue como Instagram, como era. */
  const arrumar = (p: PostPlano, permitidas?: RedePlano[]) => {
    const redes = redesDoPost(p, permitidas);
    return { ...p, redes, plataforma: redes[0], formato: formatoNaRede(redes[0], p.formato), adaptar: redes.length > 1 ? (p.adaptar ?? "").trim() : "" };
  };

  /* Datas: semana w começa amanhã + 7*(w-1); os posts da semana se espalham nos dias. */
  const montarItens = (raw: PostPlano[], nSemanas: number, nPorSemana: number, permitidas?: RedePlano[]): Item[] => {
    const porSem: Record<number, PostPlano[]> = {};
    raw.forEach((p, i) => {
      const w = Math.max(1, Math.min(nSemanas, Number(p.semana) || Math.floor(i / Math.max(1, nPorSemana)) + 1));
      (porSem[w] ??= []).push(p);
    });
    const out: Item[] = [];
    let id = 0;
    for (let w = 1; w <= nSemanas; w++) {
      const lista = porSem[w] ?? [];
      lista.forEach((p, j) => {
        const d = new Date();
        d.setDate(d.getDate() + 1 + (w - 1) * 7 + Math.floor((j * 7) / Math.max(1, lista.length)));
        const limpo = arrumar(p, permitidas);
        const hs = slotsDe(limpo.redes[0]);
        out.push({ ...limpo, id: id++, selected: true, semana: w, date: toISODateBR(d), time: hs[j % Math.max(1, hs.length)] ?? "18:00" });
      });
    }
    return out;
  };

  const montarPlano = async () => {
    if (loading) return;
    if (!escolhidos.length) { toast.error("Escolha um conceito ou escreva o seu."); return; }
    setLoading(true);
    /* Walter, 29/12/2026 (lapidada): "Gerar de novo" apagava o plano da tela
       antes de pedir o novo. Se a IA falhava (ou a cota do mês tinha acabado), a
       pessoa ficava sem o plano que já tinha ajustado. Agora o plano de antes
       fica na tela, apagadinho, até o novo chegar. */
    setEditando(null);
    try {
      const qtd = semanas * porSemana;
      const redes = onde;
      const res = (await callAIContextBuilder({
        userId: user?.id,
        operation: "autopilot-cronograma",
        data: {
          nicho: profile?.niche ?? undefined,
          redes,
          plataformas: redes.join(", "), // nome antigo do campo: a função publicada antes de 29/12 só lê este
          pilares: pillars.map((p) => p.name).join(", ") || undefined,
          qtd,
          periodo: semanas === 4 ? "mes" : `${semanas} semana${semanas > 1 ? "s" : ""}`,
          semanas,
          conceitos: escolhidos.map((c) => `${c.nome}${c.lead ? `: ${c.lead}` : ""}`).join(" | "),
          recentes: recentes || undefined,
          performou: desempenho.texto || undefined,
          tendencias: baseLista.length ? tendenciasParaIA(baseLista) : undefined,
          contexto: datas.filter((d) => d.diasAte <= semanas * 7).map((d) => `${d.nome} em ${dataCurta(d.iso)}`).join("; ") || undefined,
          brandContext: hasBrandContext ? brandContext : undefined,
        },
      })) as RespostaPlano;
      if (!res?.posts?.length) throw new Error("vazio");
      setItems(montarItens(res.posts, semanas, porSemana, redes));
      setResumo(res.resumo ?? {});
      setSemanaVis(1);
      setTimeout(() => document.getElementById("plano-resultado")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    } catch (e) {
      toast.error(erroDaIA(e, "Não consegui montar agora. Tente de novo em instantes.", "O Cria Plano é do plano Studio."));
    } finally {
      setLoading(false);
    }
  };

  const trocarIdeia = async (it: Item) => {
    if (trocando !== null) return;
    setTrocando(it.id);
    try {
      const res = (await callAIContextBuilder({
        userId: user?.id,
        operation: "autopilot-cronograma",
        data: {
          nicho: profile?.niche ?? undefined, redes: it.redes, plataformas: it.redes.join(", "), qtd: 1,
          conceitos: escolhidos.map((c) => c.nome).join(" | "),
          pilares: pillars.map((p) => p.name).join(", ") || undefined,
          // A troca mantém a rede e o formato do post: muda a ideia, não o lugar dele no plano.
          trocar: { rede: it.redes[0], formato: it.formato, conceito: it.conceito, titulo: it.titulo, outros: items.map((x) => x.titulo).join("; ") },
          brandContext: hasBrandContext ? brandContext : undefined,
        },
      })) as RespostaPlano;
      const novo = res?.posts?.[0];
      if (!novo) throw new Error("vazio");
      const limpo = arrumar({ ...novo, plataforma: it.redes[0] }, it.redes);
      setItems((l) => l.map((x) => (x.id === it.id ? { ...x, ...limpo, semana: x.semana, conceito: novo.conceito || x.conceito } : x)));
    } catch (e) {
      toast.error(erroDaIA(e, "Não consegui trocar agora.", "O Cria Plano é do plano Studio."));
    } finally {
      setTrocando(null);
    }
  };

  const patch = (id: number, p: Partial<Item>) => setItems((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const selecionados = items.filter((i) => i.selected && !i.enviado);

  const enviar = async () => {
    if (!selecionados.length) { toast.error("Marque ao menos um post."); return; }
    setSending(true);
    let feitos = 0;
    try {
      for (const it of selecionados) {
        const pillar = pillars.find((p) => p.name.toLowerCase() === (it.pilar || "").toLowerCase());
        await createPost.mutateAsync({
          title: it.titulo,
          hook: it.gancho || null,
          caption: it.legenda || null,
          /* O post do Criando guarda UMA rede. Com mix, vai a principal na
             coluna e as outras, com o jeito de adaptar, nas anotações do post. */
          platform: it.redes[0],
          format: formatoNaRede(it.redes[0], it.formato),
          notes: notaDeRedes(it.redes, it.adaptar),
          pillar_id: pillar?.id ?? null,
          // Vai pra Planejamento (roteiro): é pauta pronta esperando produção.
          status: "roteiro",
          scheduled_date: it.date || null,
          scheduled_time: it.time || null,
        });
        feitos++;
        /* Marca um por um: se a internet cair no meio, o que já foi fica como
           "No Criando" e o próximo toque manda só o que faltou (antes mandava
           tudo de novo e duplicava os primeiros). */
        setItems((l) => l.map((x) => (x.id === it.id ? { ...x, enviado: true } : x)));
      }
      /* Guarda só o plano (com a rede de cada post), sem os campos de tela. */
      const guardar = items.map(({ titulo, gancho, formato, plataforma, redes, adaptar, pilar, conceito, semana, legenda, porque }) =>
        ({ titulo, gancho, formato, plataforma, redes, adaptar, pilar, conceito, semana, legenda, porque }));
      const { error: erroRun } = await sbFrom("autopilot_runs").insert({ user_id: user!.id, periodo: semanas === 4 ? "mes" : "semana", foco: escolhidos.map((c) => c.nome).join(" + ") || null, qtd: items.length, posts: guardar } as never);
      if (erroRun) console.warn("cria plano: não guardou em planos anteriores", erroRun.message);
      qc.invalidateQueries({ queryKey: ["autopilot-runs", user?.id] });
      qc.invalidateQueries({ queryKey: ["posts"] });
      toast.success(`${feitos} post${feitos > 1 ? "s" : ""} no Criando, em Planejamento.`);
      setItems([]);
    } catch (e) {
      console.error("cria plano send failed", e);
      qc.invalidateQueries({ queryKey: ["posts"] });
      toast.error(feitos > 0
        ? `${feitos} foram pro Criando e ${selecionados.length - feitos} não. Toque de novo pra mandar o resto.`
        : "Não consegui mandar os posts. Confira a internet e tente de novo.");
    } finally {
      setSending(false);
    }
  };

  const reabrir = (r: RunRow) => {
    const lista = Array.isArray(r.posts) ? r.posts : [];
    if (!lista.length) { toast.error("Esse plano está vazio."); return; }
    const n = Math.max(1, ...lista.map((p) => Number(p.semana) || 1));
    setItems(montarItens(lista, n, Math.ceil((lista.length || 1) / n)));
    setResumo({ titulo: `${r.qtd} posts · ${r.foco ?? "plano anterior"}` });
    setSemanaVis(1);
    setEditando(null);
    toast.message("Plano reaberto. Ajuste e mande de novo quando quiser.");
    setTimeout(() => document.getElementById("plano-resultado")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };

  /* mix de formatos do resultado */
  const mix = useMemo(() => {
    const m: Record<string, number> = {};
    for (const it of items) { const f = (it.formato || "reels").toLowerCase(); m[f] = (m[f] ?? 0) + 1; }
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [items]);
  /* quantos posts em cada rede (um post de mix conta em todas as redes dele) */
  const porRede = useMemo(() => REDES_PLANO.map((r) => [r, items.filter((it) => it.redes.includes(r)).length] as const).filter(([, n]) => n > 0), [items]);
  const pilaresUsados = [...new Set(items.map((i) => i.pilar).filter(Boolean))];
  const nSemanas = Math.max(1, ...items.map((i) => i.semana));
  const doPeriodo = items.length ? datas.filter((d) => d.iso <= items[items.length - 1].date) : [];
  const horariosDoPlano = [...new Set(items.map((i) => i.time))].sort();
  const conceitosDoPlano = [...new Set(items.map((i) => i.conceito).filter(Boolean))] as string[];
  const total = semanas * porSemana;

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
      className="pb-24 md:pb-0 flex flex-col gap-4 max-w-[920px]" style={tomVars("rosa")}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {/* No computador o nome da tela já está na barra de cima; aqui só no celular. */}
          <TituloTela tom="rosa" icone={Wand2} titulo="Cria Plano" className="md:hidden" />
          <p className="text-muted-foreground font-body text-[0.8125rem] mt-1 md:mt-0">Escolha um conceito e as redes. A <CrIA /> monta o período e você ajusta post por post.</p>
        </div>
        {runs.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="rounded-full h-11 px-4 text-[0.8125rem] font-bold">Planos anteriores <ChevronDown className="h-4 w-4 ml-1" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-w-[min(92vw,360px)]">
              {runs.slice(0, 8).map((r) => (
                <DropdownMenuItem key={r.id} onClick={() => reabrir(r)} className="min-h-11">
                  <span className="truncate">{new Date(r.created_at).toLocaleDateString("pt-BR")} · {r.qtd} posts{r.foco ? ` · ${r.foco}` : ""}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* 1. Conceito */}
      <section data-tour="plano-config" className="rounded-[22px] bg-card border border-border p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <p className={ROTULO}>1. Conceito do plano</p>
            <p className="text-[0.8125rem] font-body text-muted-foreground mt-0.5">A Cria IA leu as tendências e a sua marca. Escolha um ou misture dois.</p>
          </div>
          <Button variant="outline" className="rounded-full h-11 px-4 text-[0.8125rem] font-bold" disabled={gerandoConceitos}
            onClick={() => pedirConceitos((conceitos ?? []).map((c) => c.nome).join("; "))}>
            <RefreshCw className={cn("h-4 w-4 mr-1.5", gerandoConceitos && "animate-spin")} /> Outros conceitos
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          <p className={ROTULO}>Tendências na base</p>
          <div className="flex flex-wrap items-center gap-2">
            {chipsTend.map((t) => (
              <ChipTom key={t.chave} on={(base ?? []).includes(t.chave)}
                onClick={() => setBase((b) => ((b ?? []).includes(t.chave) ? (b ?? []).filter((x) => x !== t.chave) : [...(b ?? []), t.chave]))}>{t.titulo}</ChipTom>
            ))}
            <Button variant="outline" className="rounded-full h-11 px-4 text-[0.8125rem] font-bold" onClick={() => setPicker(true)}>
              <Plus className="h-4 w-4 mr-1" /> Ver todas
            </Button>
          </div>
        </div>

        {!conceitos && gerandoConceitos ? (
          <div className="grid gap-3 sm:grid-cols-2" role="status" aria-label="A Cria IA está pensando nos conceitos">
            <CartaoEsqueleto linhas={4} />
            <CartaoEsqueleto linhas={4} />
            <CartaoEsqueleto linhas={4} className="hidden sm:flex" />
            <CartaoEsqueleto linhas={4} className="hidden sm:flex" />
          </div>
        ) : (
          <div className={cn("grid gap-3 sm:grid-cols-2 transition-opacity", gerandoConceitos && "opacity-50 pointer-events-none")}>
            {(conceitos ?? []).map((c, i) => {
              const on = selC.includes(c.nome);
              return (
                <button key={c.nome} type="button" aria-pressed={on} style={tomVarsFixo(TONS_CONCEITO[i % TONS_CONCEITO.length])}
                  onClick={() => setSelC((l) => (l.includes(c.nome) ? l.filter((x) => x !== c.nome) : l.length >= 2 ? [l[1], c.nome] : [...l, c.nome]))}
                  className={cn("relative overflow-hidden text-left rounded-[22px] border bg-card px-4 pt-5 pb-4 flex flex-col gap-2.5 transition-shadow",
                    on ? "border-transparent ring-2 ring-[color:var(--tom-forte)] shadow-md" : "border-border")}>
                  <span className="tom-forte absolute inset-x-0 top-0 h-1.5" />
                  <span className={cn("absolute top-3.5 right-3.5 h-6 w-6 rounded-full grid place-items-center", on ? "tom-forte" : "border border-border")}>{on && <Check className="h-3.5 w-3.5" />}</span>
                  <h3 className="font-display font-extrabold text-lg leading-tight pr-8">{c.nome}</h3>
                  <p className="text-[0.8125rem] font-body text-muted-foreground">{c.lead}</p>
                  {c.agora && <p className="tom-claro text-xs font-body font-bold rounded-xl px-2.5 py-2">✦ {c.agora}</p>}
                  {c.usa?.length > 0 && (
                    <div className="flex flex-wrap gap-1">{c.usa.map((u) => <span key={u} className="text-[0.6875rem] font-body font-bold rounded-lg px-2 py-1 leading-snug bg-muted text-muted-foreground">{u}</span>)}</div>
                  )}
                  {c.exemplos?.length > 0 && (
                    <div className="flex flex-col gap-1 border-t border-dashed border-border pt-2.5">
                      {c.exemplos.map((e) => <span key={e} className="text-[0.8125rem] font-body text-foreground"><span className="text-muted-foreground">→ </span>{e}</span>)}
                    </div>
                  )}
                  {c.mix && <span className="text-[0.75rem] font-body font-bold text-muted-foreground">{c.mix}</span>}
                </button>
              );
            })}
            {!conceitos && (
              <CaixaVazia icone={Wand2} titulo={pediuConceitos ? "Os conceitos não vieram" : "Quer conceitos da Cria IA?"}
                texto={pediuConceitos ? "Peça de novo, ou escreva o seu conceito ao lado." : "Ela lê as tendências marcadas e a sua marca e traz 4 caminhos. Só roda quando você pedir. Ou escreva o seu ao lado."}>
                <Button className="rounded-full h-11" disabled={base === null} onClick={() => pedirConceitos()}>{pediuConceitos ? "Pedir conceitos" : "Trazer conceitos"}</Button>
              </CaixaVazia>
            )}
            <div className="rounded-[22px] border border-dashed border-border px-4 py-4 flex flex-col gap-2">
              <h3 className="font-display font-extrabold text-lg">Do meu jeito</h3>
              <p className="text-[0.8125rem] font-body text-muted-foreground">Escreva o conceito e a Cria IA monta em cima, usando as tendências marcadas.</p>
              <Input value={livre} onChange={(e) => setLivre(e.target.value)} placeholder="Ex.: mês das perguntas dos seguidores" className="rounded-2xl h-11" />
            </div>
          </div>
        )}
      </section>

      {/* 2. Ritmo e redes */}
      <section className="rounded-[22px] bg-card border border-border p-4 sm:p-5 flex flex-col gap-4">
        <p className={ROTULO}>2. Ritmo e redes</p>
        <Grupo rotulo="Onde vai sair">
          <EscolherRedes valor={onde} onChange={setOnde} conectadas={conectadas} />
        </Grupo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Grupo rotulo="Período">
            <div className="grid grid-cols-3 gap-2">
              {PERIODOS.map(([n, r]) => (
                <button key={n} type="button" aria-pressed={semanas === n} onClick={() => setSemanas(n)} className={segmento(semanas === n)}>{r}</button>
              ))}
            </div>
          </Grupo>
          <Grupo rotulo={`Posts por semana · ${total} no total`}>
            <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2">
              <button type="button" aria-label="Menos posts por semana" disabled={porSemana <= 1} className="tom-claro h-11 w-11 rounded-2xl grid place-items-center disabled:opacity-40" onClick={() => setPorSemana((q) => Math.max(1, q - 1))}><Minus className="h-4 w-4" /></button>
              <b className="h-11 rounded-2xl bg-muted grid place-items-center font-display font-extrabold text-lg tabular-nums" aria-live="polite">{porSemana}</b>
              <button type="button" aria-label="Mais posts por semana" disabled={porSemana >= 7} className="tom-claro h-11 w-11 rounded-2xl grid place-items-center disabled:opacity-40" onClick={() => setPorSemana((q) => Math.min(7, q + 1))}><Plus className="h-4 w-4" /></button>
            </div>
          </Grupo>
        </div>
        <Grupo rotulo="Horário">
          <div className="flex flex-wrap items-center gap-2">
            {userSlots && <ChipTom on={usarPico} onClick={() => setUsarPico(true)}>Meus horários de pico</ChipTom>}
            <ChipTom on={!usarPico || !userSlots} onClick={() => setUsarPico(false)}>{onde.length > 1 ? "Recomendado de cada rede" : "Recomendado do nicho"}</ChipTom>
          </div>
        </Grupo>
        <p className="text-[0.8125rem] font-body text-muted-foreground">
          A Cria IA também usa: <b className="text-foreground">{hasBrandContext ? "✓" : "○"}</b> brandbook · <b className="text-foreground">{pillars.length ? "✓" : "○"}</b> pilares · <b className="text-foreground">{desempenho.texto ? "✓" : "○"}</b> o que já performou · <b className="text-foreground">✓</b> o que já está no Criando (pra não repetir)
          {!hasBrandContext && <> · <a href="/app/brandbook" className="text-primary font-semibold">preencher brandbook</a></>}
        </p>
        <Button data-tour="plano-gerar" className="rounded-full h-11 w-full sm:w-auto sm:self-start" onClick={montarPlano} disabled={loading || !escolhidos.length}>
          {loading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <span aria-hidden className="mr-1.5">✦</span>}
          {loading ? "Montando…" : <>Montar o plano com a <CrIA sobreLaranja /></>}
        </Button>
      </section>

      {/* 3. Resultado */}
      <section id="plano-resultado" data-tour="plano-resultado" className="flex flex-col gap-3 scroll-mt-20">
        {loading && items.length === 0 && (
          <div className="flex flex-col gap-2" role="status">
            <p className="text-[0.8125rem] font-body font-bold text-muted-foreground">
              A Cria IA está montando {total} posts pra {onde.map((r) => NOME_REDE_PLANO[r]).join(", ")}. Leva até um minuto.
            </p>
            <CartaoEsqueleto linhas={2} />
            <CartaoEsqueleto linhas={2} />
            <CartaoEsqueleto linhas={2} />
          </div>
        )}
        {items.length > 0 && (
          <>
            <div className="rounded-[22px] bg-card border border-border p-4 sm:p-5 grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                <p className={ROTULO}>3. Seu plano · {dataCurta(items[0].date)} a {dataCurta(items[items.length - 1].date)}</p>
                {conceitosDoPlano.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {conceitosDoPlano.map((nome) => <span key={nome} style={tomVarsFixo(tomDo(nome))} className="tom-forte text-[0.6875rem] font-body font-bold rounded-full px-2.5 py-0.5">{nome}</span>)}
                  </div>
                )}
                <h2 className="font-display font-extrabold text-[1.375rem] leading-tight mt-1.5">{resumo.titulo || `${items.length} posts em ${nSemanas} semana${nSemanas > 1 ? "s" : ""}`}</h2>
                {resumo.fio && <p className="text-[0.8125rem] font-body text-muted-foreground mt-0.5">{resumo.fio}</p>}
                <div className="flex h-3 rounded-full overflow-hidden my-2.5">
                  {mix.map(([f, n]) => <i key={f} style={{ flex: n, ...formatColorVars(f) }} className={FORMAT_DOT_CLASS} />)}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-body text-muted-foreground">
                  {mix.map(([f, n]) => (
                    <span key={f} className="inline-flex items-center gap-1.5">
                      <i style={formatColorVars(f)} className={cn("inline-block h-2.5 w-2.5 rounded-[3px]", FORMAT_DOT_CLASS)} />{n} {FORMAT_LABELS[f] ?? f}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-2.5 text-xs font-body font-bold text-foreground">
                  {porRede.map(([r, n]) => (
                    <span key={r} className="inline-flex items-center gap-1.5"><LogoRede marca={r} tamanho={20} /> {n} no {NOME_REDE_PLANO[r]}</span>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Kv k="Pilares" v={pilaresUsados.join(" · ") || "Do seu brandbook"} />
                <Kv k="Datas" v={doPeriodo.map((d) => `${d.nome} ${dataCurta(d.iso)}`).join(" · ") || "Nenhuma no período"} />
                <Kv k="Horários" v={horariosDoPlano.join(" · ")} />
              </div>
            </div>

            {nSemanas > 1 && (
              <div role="tablist" aria-label="Semanas do plano" className="grid gap-2" style={{ gridTemplateColumns: `repeat(${nSemanas}, minmax(0, 1fr))` }}>
                {Array.from({ length: nSemanas }, (_, i) => i + 1).map((w) => (
                  <button key={w} type="button" role="tab" aria-selected={semanaVis === w} onClick={() => setSemanaVis(w)} className={segmento(semanaVis === w)}>Semana {w}</button>
                ))}
              </div>
            )}

            <div className={cn("flex flex-col gap-2 transition-opacity", loading && "opacity-50 pointer-events-none")} aria-busy={loading}>
              {items.filter((it) => it.semana === semanaVis).map((it) => {
                const d = new Date(it.date + "T00:00:00");
                const fora = !it.selected || !!it.enviado;
                return (
                  <div key={it.id} className={cn("grid grid-cols-[52px_minmax(0,1fr)] sm:grid-cols-[64px_minmax(0,1fr)_auto] gap-x-3.5 gap-y-2 items-center rounded-[22px] bg-card border border-border px-3.5 py-3 transition-opacity", fora && "opacity-50")}>
                    <div className="rounded-2xl bg-muted text-center py-2 leading-tight self-start">
                      <small className="block text-[0.6875rem] font-body font-bold text-muted-foreground">{DIA_CURTO[d.getDay()]}</small>
                      <b className="block font-display font-extrabold text-lg">{d.getDate()}</b>
                      <small className="block text-[0.6875rem] font-body font-bold text-muted-foreground">{it.time}</small>
                    </div>
                    <div className="min-w-0 flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1" aria-label={`Sai em ${it.redes.map((r) => NOME_REDE_PLANO[r]).join(", ")}`}>
                          {it.redes.map((r, i) => <LogoRede key={r} marca={r} tamanho={22} className={cn(i > 0 && "opacity-70")} />)}
                        </span>
                        <span style={formatColorVars(it.formato)} className={cn("text-[0.6875rem] font-body font-bold rounded-full px-2 py-0.5", FORMAT_CHIP_SOFT_CLASS)}>{FORMAT_LABELS[(it.formato || "").toLowerCase()] ?? it.formato}</span>
                        {it.conceito && <span style={tomVarsFixo(tomDo(it.conceito))} className="tom-claro text-[0.6875rem] font-body font-bold rounded-full px-2 py-0.5 max-w-full truncate">{it.conceito}</span>}
                        {it.enviado && <span className="text-[0.6875rem] font-body font-bold rounded-full px-2 py-0.5 bg-muted text-muted-foreground">No Criando</span>}
                      </div>
                      {editando === it.id ? (
                        <div className="flex flex-col gap-2">
                          <Input value={it.titulo} onChange={(e) => patch(it.id, { titulo: e.target.value })} className="h-11 rounded-2xl" aria-label="Título" />
                          <Input value={it.gancho ?? ""} onChange={(e) => patch(it.id, { gancho: e.target.value })} className="h-11 rounded-2xl" aria-label="Gancho" placeholder="Gancho" />
                          <Textarea value={it.legenda} onChange={(e) => patch(it.id, { legenda: e.target.value })} rows={3} className="rounded-2xl text-[0.8125rem]" aria-label="Legenda" />
                          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-2">
                            <Input type="date" value={it.date} onChange={(e) => e.target.value && patch(it.id, { date: e.target.value })} className="h-11 rounded-2xl min-w-0" aria-label="Data" />
                            <Input type="time" value={it.time} onChange={(e) => e.target.value && patch(it.id, { time: e.target.value })} className="h-11 rounded-2xl min-w-0" aria-label="Horário" />
                          </div>
                        </div>
                      ) : (
                        <>
                          <h4 className="font-display font-bold text-[0.9375rem] leading-snug">{trocando === it.id ? "Trocando…" : it.titulo}</h4>
                          {it.gancho && <span className="text-[0.8125rem] font-body text-muted-foreground">Gancho: <q className="text-foreground">{it.gancho}</q></span>}
                          {it.redes.length > 1 && it.adaptar && <span className="text-[0.8125rem] font-body text-muted-foreground"><b className="text-foreground">Nas outras redes:</b> {it.adaptar}</span>}
                          {it.porque && <span className="text-[0.75rem] font-body font-bold text-muted-foreground">✦ {it.porque}</span>}
                        </>
                      )}
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex items-center justify-end gap-2">
                      <Button variant="outline" className="rounded-full h-11 px-4 text-[0.8125rem] font-bold" disabled={trocando !== null || !!it.enviado} onClick={() => trocarIdeia(it)}>
                        <RefreshCw className={cn("h-4 w-4 mr-1.5", trocando === it.id && "animate-spin")} /> Trocar ideia
                      </Button>
                      <Button variant="outline" className="rounded-full h-11 px-4 text-[0.8125rem] font-bold" disabled={!!it.enviado} onClick={() => setEditando((e) => (e === it.id ? null : it.id))}>{editando === it.id ? "Pronto" : "Editar"}</Button>
                      <button type="button" disabled={!!it.enviado} aria-pressed={it.selected} aria-label={it.selected ? "Tirar do plano" : "Voltar pro plano"} onClick={() => patch(it.id, { selected: !it.selected })}
                        className="h-11 w-11 shrink-0 grid place-items-center rounded-2xl disabled:opacity-40">
                        <span className={cn("h-7 w-7 rounded-[10px] grid place-items-center", it.selected ? "tom-forte" : "border border-border")}>
                          {it.selected ? <Check className="h-4 w-4" /> : <X className="h-3.5 w-3.5 text-muted-foreground" />}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="sticky bottom-[calc(env(safe-area-inset-bottom,0px)+92px)] md:bottom-3 z-20 rounded-[22px] bg-card border border-border p-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shadow-lg">
              <span className="px-1.5 text-[0.8125rem] font-body font-bold text-foreground">{selecionados.length} de {items.length} no plano</span>
              <div className="flex gap-2">
                <Button variant="outline" className="rounded-full h-11 px-4 text-[0.8125rem] font-bold" onClick={montarPlano} disabled={loading || sending}>
                  <RefreshCw className={cn("h-4 w-4 mr-1.5", loading && "animate-spin")} /> Gerar de novo
                </Button>
                <Button className="rounded-full h-11 px-4 text-[0.8125rem] flex-1 sm:flex-none" onClick={enviar} disabled={sending || loading || !selecionados.length}>
                  {sending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />} Mandar {selecionados.length} pro Criando
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      <TrendPickerDialog open={picker} onOpenChange={setPicker} titulo="Tendências na base do plano" max={5} preferir="conteudo"
        subtitulo="Marque até 5. Os conceitos e o plano saem delas." botao="Usar no plano" iniciais={base ?? []}
        onConfirmar={(l) => setBase(l.map((t) => t.chave))} />
    </motion.div>
  );
}

function Grupo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className={ROTULO}>{rotulo}</span>
      {children}
    </div>
  );
}
function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-2xl bg-muted px-3 py-2.5 text-[0.8125rem] font-body flex justify-between gap-2.5">
      <span className="text-muted-foreground">{k}</span><b className="font-display text-right">{v}</b>
    </div>
  );
}
