import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, Loader2, Lock, MapPin, ScrollText, Search, Star, Users } from "lucide-react";
import { createPortal } from "react-dom";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CidadeInput } from "@/components/criakut/CidadeInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/contexts/AuthContext";
import { useAcessoCriakut, useBaseCriakut, useDestaquesIds, useMeuPerfilCriakut, useMinhasPropostas, usePaginaCriakut, useRenovarCriakut, useSalvarPerfilCriakut } from "@/hooks/useCriakut";
import { Comunidades } from "@/components/criakut/Comunidades";
import { SeloPro } from "@/components/parceiro/SeloPro";
import { useParceiroProIds } from "@/hooks/useParceiroPro";
import { ErroComRetry, RegrasCriakut, SeloDestaque, chipTom } from "@/components/criakut/Pecas";
import { TituloTela } from "@/components/TituloTela";
import { tomDaRota, tomVars } from "@/lib/visualCriador";
import { Mural } from "@/components/criakut/Mural";
import { Propostas } from "@/components/criakut/Propostas";
import { PaginaCriakut } from "@/components/criakut/PaginaCriakut";
import { CapaCriakut } from "@/components/criakut/CapaCriakut";
import { EscolherFuncoes } from "@/components/criakut/EscolherFuncoes";
import { ESTILOS, FUNCOES, NICHOS, iniciais, limparInstagram, nomesFuncoes, precoTexto, slugDe, urlConfiavel, type FuncaoCriakut } from "@/lib/criakut";
import { cn } from "@/lib/utils";

/* CRIAKUT (só convidados até abrir: o menu aparece pra quem tem acesso).
   Mora em dois lugares, a mesma tela: /app/criakut (criadora) e
   /socialmidia/criakut (social mídia e prestador).
   {base}                    → a MINHA página (aba padrão, estilo Orkut)
   {base}?aba=buscar         → Encontrar gente
   {base}?aba=mural          → Mural de trabalhos
   {base}?aba=propostas&p=ID → Propostas e a conversa de cada uma
   {base}?aba=comunidades    → Comunidades (&c=slug dentro, &t=id um tópico)
   {base}/:slug              → a página de outra pessoa */

type AnyRpc = (fn: string, args?: Record<string, unknown>) => ReturnType<typeof supabase.rpc>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

type Achado = {
  user_id: string; slug: string; nome: string; funcao: FuncaoCriakut; cidade: string | null; atende_remoto: boolean;
  foto_url: string | null; status_texto: string | null; estilos: string[]; nichos: string[];
  preco_minimo_centavos: number | null; seguidores: number; nota: number | null; entregas: number; outras_funcoes?: FuncaoCriakut[];
};

/* ABAS DO CRIAKUT. No computador moram na faixa laranja do topo, com o nome
   "Criakut beta" no lugar de "CRIA" (Walter, 14/10/2026: "essas opções ficar
   ali no menu superior"). No celular a faixa não existe, então ficam aqui. */
const PAGINA_BUSCA = 24;
const ITENS_ABAS: [string, string][] = [["minha", "Minha página"], ["buscar", "Encontrar gente"], ["mural", "Mural de trabalhos"], ["comunidades", "Comunidades"], ["propostas", "Propostas"]];

function Abas({ aba, onTroca, naFaixa = false }: { aba: string; onTroca: (a: string) => void; naFaixa?: boolean }) {
  const propostas = useMinhasPropostas();
  const { pathname } = useLocation();
  const [regras, setRegras] = useState(false);
  const vez = (propostas.data ?? []).filter((p) => p.minha_vez || (p.status === "concluida" && !p.ja_avaliei)).length;
  /* Ao trocar de aba, a linha rola de lado até a aba escolhida aparecer inteira.
     Só mexe na rolagem da própria linha (scrollIntoView puxaria a página). */
  const linha = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = linha.current;
    const el = nav?.querySelector<HTMLElement>(`[data-aba="${aba}"]`);
    if (nav && el) nav.scrollTo({ left: el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
  }, [aba]);
  /* Walter, 29/12/2026 (print do iPhone): em 390px a linha cortava "Mural de
     trabalhos" seco na borda, sem nada dizendo que rolava. Agora a borda que
     ainda tem aba escondida ganha um degradê com seta. */
  const [sobra, setSobra] = useState({ esq: false, dir: false });
  useEffect(() => {
    const nav = linha.current;
    if (!nav) return;
    const medir = () => {
      const esq = nav.scrollLeft > 8, dir = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 8;
      setSobra((a) => (a.esq === esq && a.dir === dir ? a : { esq, dir }));
    };
    medir();
    nav.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => { nav.removeEventListener("scroll", medir); window.removeEventListener("resize", medir); };
  }, [naFaixa, vez]);
  /* No /app a vaga do topo fica na barra clara (BarraSuperior), não na faixa
     laranja: lá o botão branco translúcido some (validação de 07/12/2026). */
  const noApp = useBaseCriakut() === "/app/criakut";
  if (naFaixa) {
    return (
      <nav data-tour="kut-abas" className="mr-auto flex flex-wrap gap-1" aria-label="Criakut">
        {ITENS_ABAS.map(([k, n]) => (
          <button key={k} type="button" onClick={() => onTroca(k)}
            className={cn("rounded-full px-3.5 py-1.5 text-[0.8125rem] font-semibold transition-colors",
              aba === k ? (noApp ? "bg-foreground text-background" : "bg-card text-foreground shadow-sm")
                : noApp ? "bg-muted text-muted-foreground hover:text-foreground" : "bg-white/15 text-white backdrop-blur hover:bg-white/25")}>
            {n}{k === "propostas" && vez > 0 && <span className="ml-1.5 rounded-full bg-primary px-1.5 text-[0.6875rem] text-primary-foreground">{vez}</span>}
          </button>
        ))}
        {/* Regras e contato à vista no topo (Walter, 29/12/2026, Apple 1.2). */}
        <button type="button" onClick={() => setRegras(true)}
          className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[0.8125rem] font-semibold underline-offset-2 hover:underline",
            noApp ? "text-muted-foreground" : "text-white/90")}>
          <ScrollText className="h-3.5 w-3.5" /> Regras
        </button>
        <RegrasCriakut open={regras} onOpenChange={setRegras} />
      </nav>
    );
  }
  /* CELULAR (Walter, 29/12/2026): as 5 abas quebravam em 2 ou 3 linhas de 30px
     em 390px. Agora é uma linha só que rola de lado, com encaixe, 44px de
     altura e as cores do tom da tela (selecionada forte, as outras claras).
     O título segue o padrão das outras telas (TituloTela). */
  return (
    <div data-tour="kut-abas-m" className="mb-4 md:hidden">
      <div className="flex items-center gap-2">
        <TituloTela tom={tomDaRota(pathname)} icone={Users} titulo="Criakut" className="flex-1" />
        <button type="button" onClick={() => setRegras(true)}
          className="tom-claro inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] font-semibold">
          <ScrollText className="h-4 w-4" /> Regras
        </button>
      </div>
      <div className="relative -mx-4 mt-3">
        <nav aria-label="Criakut" ref={linha}
          className="flex snap-x snap-proximity gap-2 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ITENS_ABAS.map(([k, n]) => (
            <button key={k} type="button" onClick={() => onTroca(k)} aria-current={aba === k ? "page" : undefined}
              data-aba={k}
              /* A aba escolhida fica presa na borda quando a linha rola (sticky dos
                 dois lados): rolando pra ver as outras, a marcada nunca some da tela. */
              className={cn("inline-flex h-11 shrink-0 snap-start items-center whitespace-nowrap rounded-full px-4 text-[0.875rem] font-semibold transition-colors",
                aba === k ? "tom-forte sticky left-4 right-4 z-10 shadow-[0_0_0_3px_hsl(var(--background))]" : "tom-claro")}>
              {n}{k === "propostas" && vez > 0 && <span className="ml-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[0.6875rem] font-bold text-primary-foreground">{vez}</span>}
            </button>
          ))}
        </nav>
        {sobra.esq && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-20 flex w-9 items-center justify-start bg-gradient-to-r from-background via-background/80 to-transparent pb-1 pl-0.5">
            <ChevronLeft className="h-4 w-4 text-muted-foreground" />
          </span>
        )}
        {sobra.dir && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-20 flex w-9 items-center justify-end bg-gradient-to-l from-background via-background/80 to-transparent pb-1 pr-0.5">
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </span>
        )}
      </div>
      <RegrasCriakut open={regras} onOpenChange={setRegras} />
    </div>
  );
}

function CriarPagina() {
  const { profile } = useProfile();
  const salvar = useSalvarPerfilCriakut();
  const [nome, setNome] = useState(profile?.name ?? "");
  const [cidadeNova, setCidadeNova] = useState<string | null>(null);
  useEffect(() => { if (profile?.name) setNome((n) => n || profile.name || ""); }, [profile?.name]);
  /* Começa marcado pelo tipo de conta (teste de 14/10: criadora vinha como social mídia). */
  const base = useBaseCriakut();
  /* Prestador já chega com a função do cadastro (designer, editor, filmmaker, copy). */
  const papelCadastro = (profile as { parceiro_role?: string | null } | null)?.parceiro_role;
  const doPapel = FUNCOES.some((f) => f.valor === papelCadastro && f.valor !== "criadora") ? (papelCadastro as FuncaoCriakut) : null;
  const [funcao, setFuncao] = useState<FuncaoCriakut>(base === "/app/criakut" ? "criadora" : profile?.account_type === "manager" ? "social_media" : doPapel ?? "designer");
  const [outras, setOutras] = useState<FuncaoCriakut[]>([]);
  useEffect(() => {
    if (base !== "/app/criakut" && profile?.account_type === "manager") setFuncao((f) => (f === "designer" ? "social_media" : f));
    else if (base !== "/app/criakut" && doPapel) setFuncao((f) => (f === "designer" ? doPapel : f));
  }, [base, profile?.account_type, doPapel]);
  return (
    <div className="mx-auto max-w-xl">
      <CapaCriakut tipo="cria-1" />
      <div className="-mt-8 relative rounded-[22px] border border-border bg-card p-6">
        <h1 className="font-display text-[1.75rem] font-extrabold leading-tight">Crie sua página no Criakut</h1>
        <p className="mt-1.5 text-[0.875rem] text-muted-foreground">É onde quem procura designer, editor, filmmaker ou social mídia vai te achar. Ela nasce escondida. Quando você publicar, fica 30 dias na busca e a gente avisa antes de vencer.</p>
        <label className="mt-4 block text-[0.8125rem] font-semibold">Seu nome</label>
        <Input className="mt-1" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} />
        <label className="mt-4 block text-[0.8125rem] font-semibold">Sua cidade <span className="font-normal text-muted-foreground">(pra te acharem por perto; dá pra esconder depois)</span></label>
        <CidadeInput className="mt-1" value={cidadeNova} onChange={setCidadeNova} placeholder="Digite e escolha (ex.: Itajaí)" />
        <p className="mt-4 text-[0.8125rem] font-semibold">O que você faz</p>
        <div className="mt-1.5"><EscolherFuncoes principal={funcao} outras={outras} onChange={(p, o) => { setFuncao(p); setOutras(o); }} /></div>
        <Button className="mt-5 w-full rounded-xl h-11" disabled={nome.trim().length < 2 || salvar.isPending}
          onClick={() => salvar.mutate({ nome: nome.trim(), funcao, outras_funcoes: funcao === "criadora" ? [] : outras, cidade: cidadeNova, slug: `${slugDe(nome)}-${Math.random().toString(36).slice(2, 5)}`,
            foto_url: urlConfiavel(profile?.avatar_url), instagram: limparInstagram(profile?.instagram_handle) })}>
          {salvar.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Criar minha página
        </Button>
      </div>
    </div>
  );
}

function Buscar() {
  const navigate = useNavigate();
  const base = useBaseCriakut();
  const [funcao, setFuncao] = useState<FuncaoCriakut | null>(null);
  const [estilos, setEstilos] = useState<string[]>([]);
  const [nichos, setNichos] = useState<string[]>([]);
  const [texto, setTexto] = useState("");
  /* Walter, 29/12/2026: cada letra digitada disparava 2 consultas (busca e
     destaques). Agora a consulta espera 350 ms sem digitar. */
  const [textoBusca, setTextoBusca] = useState("");
  useEffect(() => { const t = setTimeout(() => setTextoBusca(texto.trim()), 350); return () => clearTimeout(t); }, [texto]);
  const [cidade, setCidade] = useState<string | null>(null);
  const minhaPagina = useMeuPerfilCriakut();
  const minhaCidade = minhaPagina.data?.cidade?.trim() || null;
  const { user } = useAuth();
  const args = useMemo(() => ({ _funcao: funcao, _estilos: estilos, _nichos: nichos, _texto: textoBusca || null, _cidade: cidade }), [funcao, estilos, nichos, textoBusca, cidade]);
  /* Walter, 29/12/2026: a busca parava em 30 pessoas, sem "ver mais". Agora
     vem de 24 em 24 e o botão no fim da lista traz a página seguinte. */
  const q = useInfiniteQuery({
    queryKey: ["criakut-busca", args],
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<Achado[]> => {
      const { data, error } = await sbRpc("criakut_procurar", { ...args, _limite: PAGINA_BUSCA, _pular: pageParam });
      if (error) throw error;
      return (data ?? []) as Achado[];
    },
    getNextPageParam: (ultima, todas) => (ultima.length < PAGINA_BUSCA ? undefined : todas.length * PAGINA_BUSCA),
  });
  const achados = useMemo(() => {
    // Entre uma página e outra alguém pode atualizar o perfil e mudar de posição: tira repetido.
    const vistos = new Set<string>();
    return (q.data?.pages ?? []).flat().filter((p) => (vistos.has(p.user_id) ? false : (vistos.add(p.user_id), true)));
  }, [q.data]);
  /* DESTAQUE (Fase 3): até 3 no topo, só de quem combina com o filtro, em
     ordem sorteada a cada busca. O resto da lista não muda de ordem. */
  const destaquesQ = useQuery({
    queryKey: ["criakut-busca-destaques", args],
    queryFn: async (): Promise<Achado[]> => {
      const { data, error } = await sbRpc("criakut_destaques_busca", { _funcao: args._funcao, _estilos: args._estilos, _nichos: args._nichos, _cidade: args._cidade, _texto: args._texto });
      if (error) throw error;
      return (data ?? []) as Achado[];
    },
  });
  const destaques = destaquesQ.data ?? [];
  const idsDestaque = useDestaquesIds();
  // Selo Pro (Walter, 31/12/2026): quem assina o Parceiro Pro leva o selo no nome, na busca.
  const idsPro = useParceiroProIds();
  const resto = achados.filter((p) => !destaques.some((d) => d.user_id === p.user_id));
  const chip = chipTom;

  return (
    <div>
      <h1 className="font-display text-[clamp(22px,3vw,34px)] font-extrabold leading-[1.05]">Encontre quem <span className="text-primary">faz junto</span> com você.</h1>

      {/* BUSCA REDESENHADA (Walter, 14/10/2026: "esses filtros estão estranhos").
          Uma barra limpa (palavra + cidade da lista oficial), especialidade em
          uma linha só, e estilo e nicho em menus, com contador. */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-border bg-card px-3.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground/60 sm:text-sm" placeholder="Nome ou palavra (ex.: carrossel)" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <CidadeInput value={cidade} onChange={setCidade} placeholder="Cidade" className="sm:w-60" />
        {minhaCidade && cidade !== minhaCidade && (
          <button type="button" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-dashed border-border px-3.5 text-[0.8125rem] font-semibold text-muted-foreground hover:border-primary hover:text-primary"
            onClick={() => setCidade(minhaCidade)}>
            <MapPin className="h-3.5 w-3.5" /> Perto de mim
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-muted-foreground">Quem</span>
        {FUNCOES.map((f) => <button key={f.valor} type="button" className={chip(funcao === f.valor)} onClick={() => setFuncao(funcao === f.valor ? null : f.valor)}>{f.nome}</button>)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <FiltroMenu nome="Estilo" opcoes={ESTILOS} valor={estilos} onChange={setEstilos} />
        <FiltroMenu nome="Nicho" opcoes={NICHOS} valor={nichos} onChange={setNichos} />
        {(funcao || estilos.length || nichos.length || cidade || texto) && (
          <button type="button" className="ml-1 inline-flex h-10 items-center text-[0.8125rem] font-semibold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => { setFuncao(null); setEstilos([]); setNichos([]); setCidade(null); setTexto(""); }}>
            Limpar filtros
          </button>
        )}
      </div>
      <div className="mt-4 border-b border-dashed border-border" />

      {/* Walter, 29/12/2026: erro de rede aparecia como "Ninguém com esse filtro".
          Agora erro é erro, com botão pra tentar de novo. */}
      {q.isLoading ? <div className="py-16 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>
        : q.isError && achados.length === 0
          ? <ErroComRetry texto="Não consegui buscar agora. Confira a internet e tente de novo." onRetry={() => void q.refetch()} tentando={q.isFetching} />
        : achados.length === 0 && destaques.length === 0
          ? <p className="py-14 text-center text-[0.875rem] text-muted-foreground">Ninguém com esse filtro ainda. Tente tirar algum filtro.</p>
          : <div className="mt-5 grid gap-3">
              {destaques.length > 0 && <Separador texto="Em destaque" />}
              {[...destaques.map((p) => ({ ...p, _dest: true })), ...resto.map((p) => ({ ...p, _dest: false }))].map((p, i) => (
                <div key={p.user_id + (p._dest ? "-d" : "")} className="contents">
                {destaques.length > 0 && i === destaques.length && <Separador texto="Todos" />}
                <button type="button" onClick={() => navigate(`${base}/${p.slug}`)}
                  className={cn("relative grid grid-cols-[auto_1fr_auto] items-center gap-4 rounded-[22px] border bg-card p-3.5 text-left hover:border-foreground/40 max-sm:grid-cols-[auto_1fr]",
                    p._dest ? "border-2 border-primary shadow-[0_8px_24px_rgba(234,73,24,0.12)]" : "border-border")}>
                  {p._dest && <SeloDestaque className="absolute -top-2.5 left-4" />}
                  {p.foto_url ? <img src={p.foto_url} alt="" loading="lazy" className="h-14 w-14 rounded-full object-cover" />
                    : <span className="grid h-14 w-14 place-items-center rounded-full bg-primary font-display text-lg font-extrabold text-primary-foreground">{iniciais(p.nome)}</span>}
                  <span className="min-w-0">
                    <b className="block font-display text-[1.0625rem]">{p.nome}{idsPro.has(p.user_id) && <SeloPro className="ml-1.5" />}{!p._dest && idsDestaque.has(p.user_id) && <SeloDestaque curto className="ml-1.5" />}
                      {p.user_id === user?.id && <span className="ml-1.5 rounded-md bg-muted px-1.5 py-0.5 align-middle font-body text-[0.6875rem] font-bold text-muted-foreground">você</span>}</b>
                    <span className="block text-[0.78125rem] text-muted-foreground">{[nomesFuncoes(p.funcao, p.outras_funcoes), p.cidade, p.atende_remoto ? "remoto" : null].filter(Boolean).join(" · ")}</span>
                    <span className="mt-1.5 flex flex-wrap gap-1">{[...p.estilos, ...p.nichos].slice(0, 5).map((t) => <span key={t} className="rounded-md bg-muted px-2 py-0.5 text-[0.6875rem]">{t}</span>)}</span>
                  </span>
                  <span className="text-right max-sm:col-span-2 max-sm:text-left">
                    <span className="block text-[0.75rem] text-muted-foreground">
                      {p.nota != null && <span className="mr-1.5 inline-flex items-center gap-0.5 font-bold text-foreground"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />{String(p.nota).replace(".", ",")}</span>}
                      {p.entregas > 0 ? `${p.entregas} entregas no Cria · ` : ""}{p.seguidores} seguidores
                    </span>
                    {p.preco_minimo_centavos != null && <span className="block font-display text-[1rem] font-extrabold">a partir de {precoTexto(p.preco_minimo_centavos, "peca").replace("/peça", "")}</span>}
                  </span>
                </button>
                </div>
              ))}
              {q.hasNextPage && (
                <Button variant="outline" className="mx-auto mt-1 h-11 rounded-xl px-6" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
                  {q.isFetchingNextPage && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Ver mais
                </Button>
              )}
              {q.isError && <p className="text-center text-[0.8125rem] text-muted-foreground">Não consegui trazer mais gente. Toque em Ver mais de novo.</p>}
            </div>}
    </div>
  );
}

/** Estilo e nicho num menu (antes eram ~30 chips soltos na tela). */
function FiltroMenu({ nome, opcoes, valor, onChange }: { nome: string; opcoes: string[]; valor: string[]; onChange: (v: string[]) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={chipTom(valor.length > 0)}>
          {nome}{valor.length > 0 && ` (${valor.length})`} <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3">
        <div className="flex flex-wrap gap-1.5">
          {opcoes.map((o) => {
            const on = valor.includes(o);
            return (
              <button key={o} type="button" onClick={() => onChange(on ? valor.filter((x) => x !== o) : [...valor, o])}
                className={cn("inline-flex h-10 items-center rounded-full border px-3 text-[0.8125rem] font-semibold", on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
                {o}
              </button>
            );
          })}
        </div>
        {valor.length > 0 && <button type="button" className="mt-1.5 inline-flex h-10 items-center text-[0.8125rem] font-semibold text-muted-foreground hover:text-foreground" onClick={() => onChange([])}>Limpar {nome.toLowerCase()}</button>}
      </PopoverContent>
    </Popover>
  );
}

function Separador({ texto }: { texto: string }) {
  return (
    <div className="mt-2 flex items-center gap-2.5 text-[0.71875rem] font-bold uppercase tracking-[0.06em] text-muted-foreground">
      {texto}<span className="h-px flex-1 bg-border" />
    </div>
  );
}

export default function Criakut() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const base = useBaseCriakut();
  const { temAcesso, carregando } = useAcessoCriakut();
  const pedida = params.get("aba");
  const aba = slug ? "outro" : pedida === "buscar" || pedida === "mural" || pedida === "propostas" || pedida === "comunidades" ? pedida : "minha";
  const meu = useMeuPerfilCriakut();
  const pagina = usePaginaCriakut(slug ?? (aba === "minha" ? meu.data?.slug : null));

  const trocar = (a: string) => navigate(a === "minha" ? base : `${base}?aba=${a}`);
  const { pathname } = useLocation();
  /* Walter, 29/12/2026: "voltar" era navigate(-1). Quem abria a página por
     link (compartilhado, aviso, e-mail) não tinha histórico dentro do app e o
     botão jogava pra fora do Criakut (ou não fazia nada no app de loja). O
     react-router guarda a posição em history.state.idx: zero é a primeira tela. */
  const voltar = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1); else navigate(`${base}?aba=buscar`, { replace: true });
  };
  /* Vaga na faixa laranja do topo (HeroBand), onde as abas moram no computador. */
  const [vagaFaixa, setVagaFaixa] = useState<HTMLElement | null>(null);
  useEffect(() => { setVagaFaixa(document.getElementById("cria-hero-slot")); }, []);

  /* Volta do Stripe (Destaque): avisa e confere de novo em alguns segundos,
     porque quem liga o Destaque é o webhook, que pode chegar depois. */
  const qc = useQueryClient();
  const voltaStripe = params.get("destaque");
  useEffect(() => {
    if (!voltaStripe) return;
    if (voltaStripe === "ok") toast.success("Pagamento recebido! Seu Destaque liga em instantes.");
    if (voltaStripe === "pix") toast.success("Assim que o Pix cair, seu Destaque liga sozinho. Costuma ser em segundos.");
    if (voltaStripe === "cancelado") toast("Pagamento não concluído. Nada foi cobrado.");
    navigate(base, { replace: true });
    /* Sem limpar o timer: o navigate acima tira o parâmetro e reexecuta o
       efeito, e limpar aqui cancelaria a conferida. */
    setTimeout(() => { void qc.invalidateQueries({ queryKey: ["criakut-meu-destaque"] }); void qc.invalidateQueries({ queryKey: ["criakut-pagina"] }); }, 4000);
  }, [voltaStripe, base, navigate, qc]);

  /* RENOVAR COM 1 CLIQUE (Walter, 07/12/2026): o botão do e-mail de
     vencimento abre {base}?renovar=1. Logado e com página, renova na hora. */
  const renovar = useRenovarCriakut();
  const querRenovar = params.get("renovar") === "1";
  useEffect(() => {
    if (!querRenovar || !temAcesso || meu.isLoading || renovar.isPending) return;
    navigate(base, { replace: true });
    if (meu.data) renovar.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [querRenovar, temAcesso, meu.isLoading, meu.data, base]);

  if (carregando) return <div className="py-24 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (!temAcesso) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <Lock className="mx-auto h-8 w-8 text-muted-foreground" />
        <h1 className="mt-3 font-display text-[1.625rem] font-extrabold">O Criakut está fechado agora</h1>
        <p className="mt-2 text-[0.875rem] text-muted-foreground">É a comunidade do Cria pra achar social mídia, designer, editor e filmmaker. Volta logo.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-5 md:px-6" style={tomVars(tomDaRota(pathname))}>
      {/* Walter, 29/12/2026 (print do iPhone): na página de outra pessoa nenhuma aba ficava
          marcada. Ela conta como "Encontrar gente", que é pra onde o voltar leva. */}
      <Abas aba={aba === "outro" ? "buscar" : aba} onTroca={trocar} />
      {vagaFaixa && createPortal(<Abas aba={aba === "outro" ? "buscar" : aba} onTroca={trocar} naFaixa />, vagaFaixa)}
      {aba === "buscar" && <Buscar />}
      {aba === "mural" && <Mural />}
      {aba === "propostas" && <Propostas />}
      {aba === "comunidades" && <Comunidades />}
      {aba === "outro" && (
        <>
          <button type="button" onClick={voltar} className="-ml-1 mb-1 inline-flex h-11 items-center gap-1 px-1 text-[0.875rem] font-bold"><ArrowLeft className="h-4 w-4" /> voltar</button>
          {pagina.isLoading ? <div className="py-20 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></div>
            : pagina.isError ? <ErroComRetry texto="Não consegui abrir essa página agora." onRetry={() => void pagina.refetch()} tentando={pagina.isFetching} />
            : pagina.data ? <PaginaCriakut dados={pagina.data} />
            : <div className="py-16 text-center">
                <p className="text-[0.875rem] text-muted-foreground">Essa página não existe ou está escondida.</p>
                <Button variant="outline" className="mt-3 h-11 rounded-xl px-5" onClick={() => navigate(`${base}?aba=buscar`, { replace: true })}>Encontrar gente</Button>
              </div>}
        </>
      )}
      {aba === "minha" && (
        meu.isLoading || (meu.data && pagina.isLoading)
          ? <div className="py-20 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></div>
          : !meu.data ? <CriarPagina />
          : pagina.data ? <PaginaCriakut dados={pagina.data} />
          : <ErroComRetry texto="Não consegui abrir sua página agora." onRetry={() => void pagina.refetch()} tentando={pagina.isFetching} />
      )}
    </div>
  );
}
