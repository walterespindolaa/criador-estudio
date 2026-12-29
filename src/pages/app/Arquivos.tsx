import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowDownUp, Camera, Check, CheckCircle2, Crown, Download, FolderInput, FolderOpen, Images,
  LayoutGrid, Link2, List, Plus, Search, Trash2, Upload, X,
} from "lucide-react";
import { toast } from "sonner";
import { TituloTela } from "@/components/TituloTela";
import { tomVars } from "@/lib/visualCriador";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTier } from "@/hooks/useTier";
import { useArquivos, type EnvioNaFila, type Ficha } from "@/hooks/useArquivos";
import { DrivePickerButton } from "@/components/drive/DrivePickerButton";
import { MiniaturaArquivo } from "@/components/files/MiniaturaArquivo";
import { VisualizadorArquivos } from "@/components/files/VisualizadorArquivos";
import { LinksEDrive } from "@/components/files/LinksEDrive";
import { confirmar } from "@/components/shared/Confirm";
import { cn } from "@/lib/utils";
import { storageBytesForPlan, formatStorage, STORAGE_BYTES, TIER_LABEL, tierRank, type PlanId } from "@/lib/plans";
import {
  COR_DO_TIPO, NOME_DO_TIPO, bateNaBusca, naAba, naOrigem, ordenarArquivos, tamanhoLegivel, usoDoEspaco,
  type AbaArquivos, type OrdemArquivos,
} from "@/lib/arquivos";

/* ARQUIVOS (Walter, 06/11/2026, mockup "gaveta"; refeito em 29/12/2026:
   "ajuste principalmente a parte de Arquivos"). A referência agora é o app
   Arquivos do iPhone e o Google Drive:
   - grade de miniaturas quadradas (3 por linha no celular) ou lista, e a
     escolha fica guardada no aparelho;
   - tocar abre em tela cheia, deslizando de um arquivo pro outro;
   - segurar o dedo (ou "Selecionar") marca vários pra baixar, mover ou apagar;
   - apagar tem Desfazer; enviar aceita vários de uma vez, com progresso;
   - a barra de espaço diz quanto do plano está em uso.
   AS ABAS DE GAVETA: a cor continua dizendo o tipo (azul imagem, rosa vídeo,
   amarelo PDF, laranja vencendo), mas como bolinha dentro do filtro padrão de
   44px. A aba colada no painel tinha 32px de altura e brigava com o padrão das
   outras telas; a mesma cor segue na etiqueta de cada ficha.
   As contas moram em src/lib/arquivos.ts e os dados em src/hooks/useArquivos.ts. */

const CATEGORIAS = ["geral", "referência", "marca", "inspiração", "roteiro"];
const DIAS_PADRAO = 30;
/* 36 por vez: fecha linha inteira com 3, 4 e 6 colunas. */
const PASSO = 36;
const ACEITA = "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,application/pdf";
const CHAVE_VISTA = "cria_arquivos_vista_v1";
const CHAVE_ORDEM = "cria_arquivos_ordem_v1";

type Vista = "grade" | "lista";
const lerDoAparelho = <T extends string>(chave: string, validos: readonly T[], padrao: T): T => {
  try {
    const v = localStorage.getItem(chave) as T | null;
    return v && validos.includes(v) ? v : padrao;
  } catch { return padrao; }
};
const guardarNoAparelho = (chave: string, v: string) => { try { localStorage.setItem(chave, v); } catch { /* modo privado */ } };

const ABAS: { k: AbaArquivos; rotulo: string; cor: string | null }[] = [
  { k: "tudo", rotulo: "Tudo", cor: null },
  { k: "imagem", rotulo: "Imagens", cor: COR_DO_TIPO.imagem },
  { k: "video", rotulo: "Vídeos", cor: COR_DO_TIPO.video },
  { k: "pdf", rotulo: "PDF", cor: COR_DO_TIPO.pdf },
  { k: "vencendo", rotulo: "Vencendo", cor: "#FFD6C7" },
];
const ORDENS: { k: OrdemArquivos; rotulo: string }[] = [
  { k: "recentes", rotulo: "Mais recentes" },
  { k: "nome", rotulo: "Nome (A a Z)" },
  { k: "tamanho", rotulo: "Maiores primeiro" },
];

const Arquivos = () => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  // Barra de cota reflete a CONTA ATIVA (o dono dos arquivos).
  // NÃO usar pra gate de billing, só exibição.
  const { profile: activeProfile } = useActiveProfile();
  const { tier } = useTier();
  const { itens, carregando, fila, conferir, enviar, dispensarEnvio, enviando, apagar, mover, baixar, enderecoDe, recarregarRefs } = useArquivos();

  const [busca, setBusca] = useState("");
  const [aba, setAba] = useState<AbaArquivos>("tudo");
  const [origem, setOrigem] = useState("todas");
  const [vista, setVista] = useState<Vista>(() => lerDoAparelho(CHAVE_VISTA, ["grade", "lista"] as const, "grade"));
  const [ordem, setOrdem] = useState<OrdemArquivos>(() => lerDoAparelho(CHAVE_ORDEM, ["recentes", "nome", "tamanho"] as const, "recentes"));
  const [quantos, setQuantos] = useState(PASSO);
  const [selecao, setSelecao] = useState<Set<string>>(() => new Set());
  const [selecionando, setSelecionando] = useState(false);
  const [ver, setVer] = useState<{ lista: "todos" | "recentes"; i: number } | null>(null);
  const [aEnviar, setAEnviar] = useState<File[] | null>(null);
  const [categoria, setCategoria] = useState("geral");
  const [permanente, setPermanente] = useState(false);
  const [aMover, setAMover] = useState<Ficha[] | null>(null);
  const [menuEnviar, setMenuEnviar] = useState(false);
  const [soltando, setSoltando] = useState(false);
  const inputArquivos = useRef<HTMLInputElement>(null);
  const inputCamera = useRef<HTMLInputElement>(null);
  const contaArrasto = useRef(0);

  /* ── Espaço do plano ── */
  const usado = activeProfile?.storage_used_bytes ?? 0;
  const cota = activeProfile?.storage_quota_bytes ?? storageBytesForPlan(null, false);
  const diasDeGuarda = activeProfile?.storage_retention_days ?? DIAS_PADRAO;
  const uso = usoDoEspaco(usado, cota);
  const cheio = usado >= cota;
  // Qual é o PRÓXIMO plano que dá mais espaço. Quem já está no topo não vê convite.
  const proximoPlano = useMemo(() => {
    const escada: PlanId[] = ["essencial", "pro", "studio"];
    const p = escada.find((x) => tierRank(x) > tierRank(tier) && STORAGE_BYTES[x] > cota);
    return p ? { plano: p, nome: TIER_LABEL[p], espaco: formatStorage(STORAGE_BYTES[p]) } : null;
  }, [tier, cota]);

  /* ── Filtros, busca e ordem ── */
  const buscados = useMemo(() => itens.filter((f) => bateNaBusca(f, busca)), [itens, busca]);
  const daOrigem = useMemo(() => buscados.filter((f) => naOrigem(f, origem)), [buscados, origem]);
  const visiveis = useMemo(() => ordenarArquivos(daOrigem.filter((f) => naAba(f, aba)), ordem), [daOrigem, aba, ordem]);
  const contagem = useMemo(() => {
    const c: Record<string, number> = {};
    for (const a of ABAS) c[a.k] = daOrigem.filter((f) => naAba(f, a.k)).length;
    return c;
  }, [daOrigem]);
  const mostradas = visiveis.slice(0, quantos);
  useEffect(() => { setQuantos(PASSO); }, [busca, aba, origem, ordem]);

  const origens = useMemo(() => [
    { k: "todas", r: "Todas as origens" },
    { k: "posts", r: "Dos posts" },
    { k: "uploads", r: "Meus uploads" },
    ...CATEGORIAS.filter((c) => c !== "geral" && itens.some((f) => f.categoria === c)).map((c) => ({ k: c, r: `Categoria: ${c}` })),
  ], [itens]);

  /* RECENTES NO TOPO: os 10 últimos, a um toque. Só aparece quando a grade de
     baixo NÃO está mostrando "tudo, mais recentes primeiro" (aí seria a mesma
     fileira duas vezes): com filtro de tipo ou origem, ou ordenando por nome
     ou tamanho. */
  const filtrando = aba !== "tudo" || origem !== "todas" || ordem !== "recentes";
  const recentes = useMemo(
    () => (filtrando && !busca.trim() && itens.length > 6 ? ordenarArquivos(itens, "recentes").slice(0, 10) : []),
    [filtrando, busca, itens],
  );

  /* ── Mais arquivos ao rolar (como o feed), 36 por vez ── */
  const fim = useRef<HTMLDivElement | null>(null);
  const temMais = visiveis.length > mostradas.length;
  useEffect(() => {
    const el = fim.current;
    if (!el || !temMais || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setQuantos((q) => q + PASSO); }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [temMais, mostradas.length]);

  /* ── Seleção ── */
  const marcados = useMemo(() => visiveis.filter((f) => selecao.has(f.chave)), [visiveis, selecao]);
  const alternar = useCallback((f: Ficha) => {
    setSelecao((s) => { const n = new Set(s); if (n.has(f.chave)) n.delete(f.chave); else n.add(f.chave); return n; });
  }, []);
  const sairDaSelecao = useCallback(() => { setSelecionando(false); setSelecao(new Set()); }, []);
  const comecarSelecao = useCallback((f: Ficha) => { setSelecionando(true); setSelecao(new Set([f.chave])); }, []);
  const tocar = (f: Ficha, lista: "todos" | "recentes", i: number) => {
    if (selecionando) alternar(f); else setVer({ lista, i });
  };

  /* ── Apagar: sempre pergunta (não tem lixeira) e ainda dá 6s de Desfazer ── */
  const pedirApagar = async (fichas: Ficha[]) => {
    if (fichas.length === 0) return false;
    const emPost = fichas.filter((f) => f.origem === "posts").length;
    const ok = await confirmar({
      titulo: fichas.length === 1 ? "Apagar este arquivo?" : `Apagar ${fichas.length} arquivos?`,
      descricao: `${emPost > 0 ? (emPost === 1 ? "Um deles é mídia de post e sai do post também. " : `${emPost} são mídias de post e saem dos posts também. `) : ""}Você tem alguns segundos pra desfazer; depois não dá pra recuperar.`,
      acao: "Apagar", destrutivo: true,
    });
    if (ok) apagar(fichas);
    return ok;
  };

  /* ── Enviar ── */
  const receber = async (lista: FileList | File[] | null | undefined) => {
    const brutos = Array.from(lista ?? []);
    if (brutos.length === 0) return;
    if (cheio) { toast.error("Seu espaço acabou. Apague arquivos pra enviar outros."); return; }
    const { aceitos, recusados } = await conferir(brutos, Math.max(0, cota - usado));
    recusados.slice(0, 3).forEach((r) => toast.error(`${r.nome}: ${r.motivo}.`));
    if (recusados.length > 3) toast.error(`Mais ${recusados.length - 3} arquivos não puderam ser enviados.`);
    if (aceitos.length === 0) return;
    setCategoria("geral");
    setPermanente(false);
    setAEnviar(aceitos);
  };
  const abrirEnvio = () => { if (isMobile) setMenuEnviar(true); else inputArquivos.current?.click(); };

  const listaDoVisualizador = ver?.lista === "recentes" ? recentes : visiveis;

  return (
    /* ARRASTAR NA TELA INTEIRA: soltar arquivos em qualquer lugar abre o mesmo
       envio. O contador evita o pisca-pisca do aviso quando o mouse passa por
       cima dos filhos (cada filho dispara um "saiu" e um "entrou"). */
    <div className="relative pb-24 md:pb-0" style={tomVars("azul")}
      onDragEnter={(e) => { if (e.dataTransfer?.types?.includes("Files")) { contaArrasto.current++; setSoltando(true); } }}
      onDragOver={(e) => { if (e.dataTransfer?.types?.includes("Files")) e.preventDefault(); }}
      onDragLeave={() => { contaArrasto.current = Math.max(0, contaArrasto.current - 1); if (contaArrasto.current === 0) setSoltando(false); }}
      onDrop={(e) => { e.preventDefault(); contaArrasto.current = 0; setSoltando(false); void receber(e.dataTransfer.files); }}>
      {soltando && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-foreground/20 backdrop-blur-[2px] pointer-events-none">
          <div className="rounded-[22px] border border-border bg-card px-6 py-5 text-center">
            <Upload className="h-6 w-6 mx-auto mb-1.5" />
            <p className="font-display font-extrabold text-lg">Solte pra enviar</p>
            <p className="text-xs font-body text-muted-foreground">Imagem, vídeo ou PDF, até 50 MB cada</p>
          </div>
        </div>
      )}

      {/* Topo: título e Enviar. */}
      <div data-tour="arquivos-topo" className="mb-3 flex items-center gap-2">
        <TituloTela tom="azul" icone={FolderOpen} titulo="Arquivos" className="min-w-0 flex-1 md:hidden" />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <span className="hidden sm:inline-flex"><DrivePickerButton onPicked={() => void recarregarRefs()} variant="outline" size="sm" /></span>
          <button type="button" onClick={abrirEnvio} disabled={cheio}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[#EB4918] px-4 text-[0.875rem] font-body font-extrabold text-white disabled:opacity-50">
            <Plus className="h-4 w-4" /> Enviar
          </button>
        </div>
        <input ref={inputArquivos} type="file" multiple accept={ACEITA} className="hidden"
          onChange={(e) => { void receber(e.target.files); e.target.value = ""; }} />
        <input ref={inputCamera} type="file" accept="image/*,video/*" capture="environment" className="hidden"
          onChange={(e) => { void receber(e.target.files); e.target.value = ""; }} />
      </div>

      {/* Espaço do plano: número, porcentagem e barra da largura inteira. */}
      <div data-tour="arquivos-cota" className="mb-3 rounded-[22px] border border-border bg-card px-4 py-3">
        <div className="flex items-baseline gap-2">
          <p className="min-w-0 flex-1 truncate text-[0.875rem] font-body font-extrabold text-foreground tabular-nums">
            {formatStorage(usado)} <span className="font-semibold text-muted-foreground">de {formatStorage(cota)}</span>
          </p>
          <p className={cn("shrink-0 text-[0.75rem] font-body font-bold tabular-nums", uso.tom === "cheio" ? "text-[#D93A12]" : "text-muted-foreground")}>
            {Math.round(uso.pct)}% usado
          </p>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(uso.pct)} aria-label="Espaço usado">
          <div className={cn("h-full rounded-full transition-[width] duration-300", uso.tom === "cheio" ? "bg-[#EB4918]" : uso.tom === "atencao" ? "bg-[#FFCF03]" : "bg-[#00A652]")}
            style={{ width: `${Math.max(2, uso.pct)}%` }} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="min-w-0 flex-1 text-[0.75rem] font-body text-muted-foreground">
            {cheio ? "Sem espaço. Apague arquivos pra enviar outros." : `Livre: ${formatStorage(uso.livre)}. Temporários somem em ${diasDeGuarda} dias.`}
          </p>
          {proximoPlano && uso.tom !== "ok" && (
            <button type="button" onClick={() => navigate(`/app/assinar?plano=${proximoPlano.plano}`)}
              className="tom-claro inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold">
              <Crown className="h-4 w-4" /> {proximoPlano.espaco} no {proximoPlano.nome}
            </button>
          )}
        </div>
      </div>

      {fila.length > 0 && <FilaDeEnvio fila={fila} onDispensar={dispensarEnvio} />}

      {/* Busca + grade ou lista. 390px: 358 de área útil = busca 262 + vão 8 + alternador 88. */}
      <div className="mb-2 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          {/* text-base no celular: abaixo de 16px o iPhone dá zoom ao focar. */}
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, etiqueta ou post" aria-label="Buscar arquivo" enterKeyHint="search"
            className="h-11 w-full rounded-2xl border border-border bg-card pl-10 pr-11 text-base sm:text-[0.875rem] font-body outline-none focus:border-foreground/40" />
          {busca && (
            <button type="button" onClick={() => setBusca("")} aria-label="Limpar busca"
              className="absolute right-0 top-0 grid h-11 w-11 place-items-center text-muted-foreground"><X className="h-4 w-4" /></button>
          )}
        </div>
        <div role="group" aria-label="Como ver os arquivos" className="tom-claro flex h-11 shrink-0 rounded-2xl p-1">
          {([["grade", LayoutGrid, "Grade"], ["lista", List, "Lista"]] as const).map(([k, Icone, r]) => (
            <button key={k} type="button" aria-label={r} aria-pressed={vista === k}
              onClick={() => { setVista(k); guardarNoAparelho(CHAVE_VISTA, k); }}
              className={cn("grid h-9 w-10 place-items-center rounded-xl", vista === k && "tom-forte")}>
              <Icone className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>

      {/* Tipo: o filtro padrão de 44px, com a bolinha da cor do tipo. */}
      <div data-tour="arquivos-abas" className="-mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {ABAS.map((a) => (
          <button key={a.k} type="button" onClick={() => setAba(a.k)} aria-pressed={aba === a.k}
            className={cn("inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold",
              aba === a.k ? "tom-forte" : "tom-claro")}>
            {a.cor && <span aria-hidden className="h-2.5 w-2.5 rounded-full border border-black/15" style={{ background: a.cor }} />}
            {a.rotulo} <span className="tabular-nums opacity-70">{contagem[a.k] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* Origem, ordem e seleção. */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger className="tom-claro inline-flex h-11 max-w-[46%] items-center gap-1.5 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold outline-none">
            <FolderOpen className="h-4 w-4 shrink-0" /> <span className="truncate">{origens.find((o) => o.k === origem)?.r ?? "Todas as origens"}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="rounded-2xl">
            <DropdownMenuRadioGroup value={origem} onValueChange={setOrigem}>
              {origens.map((o) => <DropdownMenuRadioItem key={o.k} value={o.k} className="min-h-11 rounded-xl text-[0.875rem]">{o.r}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger className="tom-claro inline-flex h-11 min-w-0 items-center gap-1.5 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold outline-none" aria-label="Ordenar">
            <ArrowDownUp className="h-4 w-4 shrink-0" /> <span className="truncate">{ORDENS.find((o) => o.k === ordem)?.rotulo}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="rounded-2xl">
            <DropdownMenuRadioGroup value={ordem} onValueChange={(v) => { setOrdem(v as OrdemArquivos); guardarNoAparelho(CHAVE_ORDEM, v); }}>
              {ORDENS.map((o) => <DropdownMenuRadioItem key={o.k} value={o.k} className="min-h-11 rounded-xl text-[0.875rem]">{o.rotulo}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {visiveis.length > 0 && (
          <button type="button" onClick={() => (selecionando ? sairDaSelecao() : setSelecionando(true))} aria-pressed={selecionando}
            className={cn("ml-auto h-11 shrink-0 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold", selecionando ? "tom-forte" : "text-foreground hover:bg-muted")}>
            {selecionando ? "Cancelar" : "Selecionar"}
          </button>
        )}
      </div>

      {recentes.length > 0 && !selecionando && (
        <section aria-label="Recentes" className="mb-4">
          <h2 className="mb-1.5 text-[0.75rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">Recentes</h2>
          {/* 72px cada: cabem 4 e meia em 390, e a meia avisa que rola pro lado. */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {recentes.map((f, i) => (
              <button key={f.chave} type="button" onClick={() => tocar(f, "recentes", i)} className="w-[72px] shrink-0 text-left" aria-label={`Abrir ${f.nome}`}>
                <MiniaturaArquivo f={f} className="aspect-square w-full rounded-2xl border border-border" />
                <span className="mt-1 block truncate text-[0.6875rem] font-body text-muted-foreground">{f.nome}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {carregando ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 md:grid-cols-5 xl:grid-cols-6" aria-busy="true" aria-label="Carregando arquivos">
          {Array.from({ length: 9 }).map((_, i) => <div key={i} className="aspect-square rounded-2xl bg-muted animate-pulse" />)}
        </div>
      ) : visiveis.length === 0 ? (
        <div className="rounded-[22px] border-2 border-dashed border-border px-6 py-12 text-center">
          <FolderOpen className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
          <p className="font-display text-[1.0625rem] font-extrabold text-foreground">
            {itens.length === 0 ? "Guarde aqui o que você usa pra criar" : "Nada com esse filtro"}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[0.8125rem] font-body text-muted-foreground">
            {itens.length === 0
              ? "Fotos, vídeos e PDFs: referência, logo, roteiro. As mídias dos seus posts aparecem aqui sozinhas."
              : aba === "vencendo" ? "Nenhum arquivo temporário some nos próximos 7 dias." : "Troque o tipo, a origem ou limpe a busca."}
          </p>
          {itens.length === 0 ? (
            <button type="button" onClick={abrirEnvio} disabled={cheio} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-[#EB4918] px-5 text-[0.875rem] font-body font-extrabold text-white disabled:opacity-50">
              <Plus className="h-4 w-4" /> Enviar o primeiro
            </button>
          ) : (
            <button type="button" onClick={() => { setBusca(""); setAba("tudo"); setOrigem("todas"); }} className="tom-claro mt-4 h-11 rounded-2xl px-5 text-[0.8125rem] font-body font-extrabold">Ver tudo</button>
          )}
        </div>
      ) : (
        <>
          {vista === "grade" ? (
            /* 390px: 358 de área útil, 3 colunas com 8 de vão = 114 cada (3 x 114 + 2 x 8 = 358).
               640px: 4 colunas; 768px: 5; 1280px: 6. Miniatura sempre quadrada, nada pula. */
            <div data-tour="arquivos-grade" className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4 sm:gap-x-3 md:grid-cols-5 xl:grid-cols-6">
              {mostradas.map((f, i) => (
                <FichaGrade key={f.chave} f={f} selecionando={selecionando} marcada={selecao.has(f.chave)}
                  onToque={() => tocar(f, "todos", i)} onSegurar={() => comecarSelecao(f)} />
              ))}
            </div>
          ) : (
            <div data-tour="arquivos-grade" className="space-y-2">
              {mostradas.map((f, i) => (
                <FichaLinha key={f.chave} f={f} selecionando={selecionando} marcada={selecao.has(f.chave)}
                  onToque={() => tocar(f, "todos", i)} onSegurar={() => comecarSelecao(f)} />
              ))}
            </div>
          )}
          {temMais && (
            <div ref={fim} className="flex justify-center pt-4">
              <button type="button" onClick={() => setQuantos((q) => q + PASSO)} className="tom-claro h-11 rounded-2xl px-5 text-[0.8125rem] font-body font-extrabold">
                Ver mais {Math.min(PASSO, visiveis.length - mostradas.length)} de {visiveis.length - mostradas.length}
              </button>
            </div>
          )}
        </>
      )}

      <LinksEDrive />

      <p className="mt-5 hidden text-center text-[0.75rem] font-body text-muted-foreground md:block">
        Arraste arquivos pra qualquer lugar desta tela pra enviar.
      </p>

      {/* Barra da seleção: fica acima da barra de baixo do app (96px) no celular. */}
      {selecionando && (
        <div className="fixed inset-x-3 bottom-[calc(96px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl items-center gap-1 rounded-[22px] border border-border bg-card p-1.5 shadow-lg md:bottom-6">
          <button type="button" onClick={sairDaSelecao} aria-label="Sair da seleção" className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-muted"><X className="h-5 w-5" /></button>
          <button type="button" className="min-w-0 flex-1 text-left"
            onClick={() => setSelecao(marcados.length === visiveis.length ? new Set() : new Set(visiveis.map((f) => f.chave)))}>
            <span className="block truncate text-[0.875rem] font-body font-extrabold text-foreground tabular-nums">
              {marcados.length === 0 ? "Toque nos arquivos" : `${marcados.length} ${marcados.length === 1 ? "selecionado" : "selecionados"}`}
            </span>
            <span className="block truncate text-[0.6875rem] font-body font-bold text-muted-foreground">
              {marcados.length === visiveis.length ? "Desmarcar todos" : `Marcar os ${visiveis.length}`}
            </span>
          </button>
          <BotaoBarra rotulo="Baixar" desligado={marcados.length === 0} onClick={() => { void baixar(marcados); sairDaSelecao(); }}><Download className="h-5 w-5" /></BotaoBarra>
          <BotaoBarra rotulo="Mover" desligado={!marcados.some((f) => f.upload)} onClick={() => setAMover(marcados)}><FolderInput className="h-5 w-5" /></BotaoBarra>
          <BotaoBarra rotulo="Apagar" perigo desligado={marcados.length === 0}
            onClick={() => { void pedirApagar(marcados).then((ok) => { if (ok) sairDaSelecao(); }); }}><Trash2 className="h-5 w-5" /></BotaoBarra>
        </div>
      )}

      {/* Celular: de onde vem o arquivo. */}
      <Sheet open={menuEnviar} onOpenChange={setMenuEnviar}>
        <SheetContent side="bottom" className="rounded-t-[26px] bg-card p-0">
          <SheetTitle className="sr-only">Enviar arquivo</SheetTitle>
          <div className="grid gap-1.5 px-4 pt-5 pb-[max(16px,env(safe-area-inset-bottom))]">
            <p className="pr-10 font-display text-[1.125rem] font-extrabold text-foreground">Enviar arquivo</p>
            <p className="mb-1 text-[0.8125rem] font-body text-muted-foreground">Imagem, vídeo ou PDF, até 50 MB cada. Dá pra escolher vários.</p>
            <LinhaDeFolha onClick={() => { setMenuEnviar(false); inputCamera.current?.click(); }} icone={<Camera className="h-5 w-5" />}>Tirar foto ou gravar</LinhaDeFolha>
            <LinhaDeFolha onClick={() => { setMenuEnviar(false); inputArquivos.current?.click(); }} icone={<Images className="h-5 w-5" />}>Galeria e arquivos</LinhaDeFolha>
          </div>
        </SheetContent>
      </Sheet>

      {/* Mover: só uploads têm categoria; mídia de post fica onde está. */}
      <Dialog open={!!aMover} onOpenChange={(o) => { if (!o) setAMover(null); }}>
        <DialogContent className="max-w-sm rounded-[22px]">
          <DialogHeader><DialogTitle className="font-display">Mover pra qual categoria?</DialogTitle></DialogHeader>
          {aMover && aMover.some((f) => !f.upload) && (
            <p className="text-[0.8125rem] font-body text-muted-foreground">Mídia de post não tem categoria: só os seus uploads são movidos.</p>
          )}
          <div className="grid gap-1.5">
            {CATEGORIAS.map((c) => (
              <button key={c} type="button"
                onClick={() => { const alvo = aMover ?? []; setAMover(null); sairDaSelecao(); void mover(alvo, c); }}
                className="tom-claro flex min-h-12 items-center gap-2 rounded-2xl px-4 text-left text-[0.875rem] font-body font-extrabold capitalize">
                <FolderOpen className="h-4 w-4" /> {c}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Antes de enviar: categoria e por quanto tempo guardar, uma vez pra leva toda. */}
      <Dialog open={!!aEnviar} onOpenChange={(o) => { if (!o) setAEnviar(null); }}>
        <DialogContent className="max-w-sm rounded-[22px]">
          <DialogHeader>
            <DialogTitle className="font-display">{aEnviar && aEnviar.length > 1 ? `Enviar ${aEnviar.length} arquivos` : "Enviar arquivo"}</DialogTitle>
          </DialogHeader>
          {aEnviar && (
            <div className="space-y-4">
              <p className="text-[0.8125rem] font-body text-muted-foreground break-words">
                {aEnviar.slice(0, 2).map((f) => f.name).join(", ")}{aEnviar.length > 2 ? ` e mais ${aEnviar.length - 2}` : ""}
                {" · "}{tamanhoLegivel(aEnviar.reduce((t, f) => t + f.size, 0))}
              </p>
              <div>
                <p className="mb-1.5 text-[0.8125rem] font-body font-bold text-foreground">Categoria</p>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIAS.map((c) => (
                    <button key={c} type="button" onClick={() => setCategoria(c)} aria-pressed={categoria === c}
                      className={cn("h-11 rounded-2xl px-3.5 text-[0.8125rem] font-body font-extrabold capitalize", categoria === c ? "tom-forte" : "tom-claro")}>{c}</button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[0.8125rem] font-body font-bold text-foreground">Guardar por quanto tempo</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" onClick={() => setPermanente(false)} aria-pressed={!permanente}
                    className={cn("h-11 rounded-2xl px-2 text-[0.8125rem] font-body font-extrabold", !permanente ? "tom-forte" : "tom-claro")}>{diasDeGuarda} dias</button>
                  <button type="button" onClick={() => setPermanente(true)} aria-pressed={permanente}
                    className={cn("h-11 rounded-2xl px-2 text-[0.8125rem] font-body font-extrabold", permanente ? "tom-forte" : "tom-claro")}>Pra sempre</button>
                </div>
                <p className="mt-1.5 text-[0.75rem] font-body text-muted-foreground">
                  {permanente ? "Fica até você apagar e ocupa seu espaço." : `Some sozinho em ${diasDeGuarda} dias e libera o espaço.`}
                </p>
              </div>
              <button type="button" className="h-12 w-full rounded-full bg-[#EB4918] text-[0.9375rem] font-body font-extrabold text-white"
                onClick={() => { const leva = aEnviar; setAEnviar(null); enviar(leva, categoria, permanente, diasDeGuarda); }}>
                Enviar
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <VisualizadorArquivos
        itens={listaDoVisualizador}
        indice={ver ? ver.i : null}
        onIndice={(i) => setVer((v) => (v ? { ...v, i } : v))}
        onFechar={() => setVer(null)}
        enderecoDe={enderecoDe}
        onBaixar={(f) => baixar([f])}
        onApagar={(f) => void pedirApagar([f])}
        onMover={(f) => setAMover([f])}
        onAbrirPost={(id) => navigate(`/app/criando?post=${id}`)}
      />
      {enviando && <span className="sr-only" role="status">Enviando arquivos</span>}
    </div>
  );
};

/* Segurar o dedo (ou o mouse) por meio segundo começa a seleção, como na
   galeria do celular. Se o dedo andar, é rolagem e o relógio para. */
function useSegurar(onSegurar: () => void) {
  const relogio = useRef<number | null>(null);
  const segurou = useRef(false);
  const inicio = useRef({ x: 0, y: 0 });
  const parar = () => { if (relogio.current !== null) { window.clearTimeout(relogio.current); relogio.current = null; } };
  useEffect(() => parar, []);
  return {
    eventos: {
      onPointerDown: (e: { clientX: number; clientY: number }) => {
        segurou.current = false;
        inicio.current = { x: e.clientX, y: e.clientY };
        parar();
        relogio.current = window.setTimeout(() => { segurou.current = true; onSegurar(); }, 500);
      },
      // Dedo parado treme uns pixels: só conta como rolagem depois de 10px.
      onPointerMove: (e: { clientX: number; clientY: number }) => {
        if (Math.hypot(e.clientX - inicio.current.x, e.clientY - inicio.current.y) > 10) parar();
      },
      onPointerUp: parar, onPointerLeave: parar, onPointerCancel: parar,
      // O menu de "salvar imagem" do navegador abriria por cima da seleção.
      onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    },
    /** O clique que vem logo depois de segurar não conta como toque. */
    foiSegurar: () => { const s = segurou.current; segurou.current = false; return s; },
  };
}

function Marca({ marcada, className }: { marcada: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("grid h-6 w-6 place-items-center rounded-full border-2", marcada ? "tom-forte border-transparent" : "border-white bg-black/25", className)}>
      {marcada && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
    </span>
  );
}

const somePill = (dias: number) => (dias <= 0 ? "some hoje" : `some em ${dias}d`);

function FichaGrade({ f, selecionando, marcada, onToque, onSegurar }: {
  f: Ficha; selecionando: boolean; marcada: boolean; onToque: () => void; onSegurar: () => void;
}) {
  const { eventos, foiSegurar } = useSegurar(onSegurar);
  return (
    <button type="button" {...eventos} onClick={() => { if (!foiSegurar()) onToque(); }} aria-pressed={selecionando ? marcada : undefined}
      className="group min-w-0 select-none text-left [-webkit-touch-callout:none]">
      <span className={cn("relative block overflow-hidden rounded-2xl border border-border transition-transform", marcada && "scale-[0.94] ring-2 ring-[var(--tom-forte)]")}>
        <MiniaturaArquivo f={f} className="aspect-square w-full" />
        {f.tipo !== "imagem" && (
          <span className="absolute left-1.5 top-1.5 rounded-full border border-black/10 px-1.5 text-[0.6875rem] font-body font-extrabold text-[#1d1b18]" style={{ background: COR_DO_TIPO[f.tipo] }}>
            {NOME_DO_TIPO[f.tipo]}
          </span>
        )}
        {f.dias !== null && f.dias <= 7 && (
          <span className="absolute bottom-1.5 left-1.5 rounded-full bg-[#EB4918] px-1.5 text-[0.6875rem] font-body font-extrabold text-white">{somePill(f.dias)}</span>
        )}
        {f.postId && !selecionando && (
          <span className="absolute bottom-1.5 right-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/55 text-white" title="Usado em um post"><Link2 className="h-3 w-3" /></span>
        )}
        {selecionando && <Marca marcada={marcada} className="absolute right-1.5 top-1.5" />}
      </span>
      <span className="mt-1 block truncate text-[0.75rem] font-body font-bold text-foreground">{f.nome}</span>
      <span className="block truncate text-[0.6875rem] font-body text-muted-foreground">
        {[tamanhoLegivel(f.tamanho), f.origem === "posts" ? "de post" : f.categoria ?? "geral"].filter(Boolean).join(" · ")}
      </span>
    </button>
  );
}

function FichaLinha({ f, selecionando, marcada, onToque, onSegurar }: {
  f: Ficha; selecionando: boolean; marcada: boolean; onToque: () => void; onSegurar: () => void;
}) {
  const { eventos, foiSegurar } = useSegurar(onSegurar);
  const data = f.criado ? new Date(f.criado).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "";
  return (
    <button type="button" {...eventos} onClick={() => { if (!foiSegurar()) onToque(); }} aria-pressed={selecionando ? marcada : undefined}
      className={cn("flex min-h-16 w-full select-none items-center gap-3 rounded-[22px] border border-border bg-card p-2 text-left [-webkit-touch-callout:none]",
        marcada && "ring-2 ring-[var(--tom-forte)]")}>
      <MiniaturaArquivo f={f} className="h-12 w-12 shrink-0 rounded-xl" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.875rem] font-body font-bold text-foreground">{f.nome}</span>
        <span className="block truncate text-[0.75rem] font-body text-muted-foreground">
          {[NOME_DO_TIPO[f.tipo], tamanhoLegivel(f.tamanho), data, f.postTitulo ? `no post ${f.postTitulo}` : f.origem === "posts" ? "mídia de post" : f.categoria ?? "geral"].filter(Boolean).join(" · ")}
        </span>
      </span>
      {f.dias !== null && f.dias <= 7 && (
        <span className="shrink-0 rounded-full bg-[#EB4918] px-2 py-px text-[0.6875rem] font-body font-extrabold text-white">{somePill(f.dias)}</span>
      )}
      {selecionando && <Marca marcada={marcada} className={cn("mr-1 shrink-0", !marcada && "border-border bg-transparent")} />}
    </button>
  );
}

function BotaoBarra({ rotulo, onClick, desligado, perigo, children }: { rotulo: string; onClick: () => void; desligado?: boolean; perigo?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={desligado} aria-label={rotulo} title={rotulo}
      className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-muted disabled:opacity-30", perigo ? "text-[#D93A12]" : "text-foreground")}>
      {children}
    </button>
  );
}

function LinhaDeFolha({ onClick, icone, children }: { onClick: () => void; icone: ReactNode; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="tom-claro flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-[0.9375rem] font-body font-extrabold">
      {icone} {children}
    </button>
  );
}

/* Fila de envio: cada arquivo com a própria barra. Os prontos somem sozinhos;
   o que deu erro fica, com o motivo, até a pessoa dispensar. */
function FilaDeEnvio({ fila, onDispensar }: { fila: EnvioNaFila[]; onDispensar: (id: string) => void }) {
  return (
    <div className="mb-3 space-y-2 rounded-[22px] border border-border bg-card p-3" role="status" aria-label="Envios">
      {fila.map((e) => (
        <div key={e.id} className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <p className="min-w-0 flex-1 truncate text-[0.8125rem] font-body font-bold text-foreground">{e.nome}</p>
              <p className={cn("shrink-0 text-[0.75rem] font-body font-bold tabular-nums", e.estado === "erro" ? "text-[#D93A12]" : "text-muted-foreground")}>
                {e.estado === "erro" ? "não enviou" : e.estado === "pronto" ? "pronto" : e.estado === "fila" ? "na fila" : `${e.pct}%`}
              </p>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full transition-[width] duration-200", e.estado === "erro" ? "bg-[#EB4918]" : e.estado === "pronto" ? "bg-[#00A652]" : "bg-[var(--tom-forte)]")}
                style={{ width: `${e.estado === "erro" ? 100 : e.pct}%` }} />
            </div>
            {e.estado === "erro" && e.erro && <p className="mt-1 text-[0.75rem] font-body text-[#D93A12]">{e.erro}</p>}
          </div>
          {e.estado === "erro" ? (
            <button type="button" onClick={() => onDispensar(e.id)} aria-label="Dispensar" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
          ) : e.estado === "pronto" ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#00A652]" />
          ) : null}
        </div>
      ))}
    </div>
  );
}

export default Arquivos;
