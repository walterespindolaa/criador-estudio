import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Activity, Apple, Brain, Calculator, Camera, Check, ChevronLeft, Church, Clock, DraftingCompass, Dumbbell, GraduationCap, HardHat, Heart, Home, Laugh, Palmtree, Paperclip, PawPrint, Scale, Scissors, Search, Shirt, SlidersHorizontal, Smile, Sparkles, Stethoscope, Sun, UtensilsCrossed, X, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { acharPaleta, paraPng, renderizar, type Modelo } from "@/modules/figurinhas/nucleo";
import { FAMILIAS, FICHAS_NICHO, SEGMENTOS, acharSegmento, carregarFigurinhas, fichasDoSegmento, type Familia, type Ficha } from "@/modules/figurinhas/nichos/catalogo";
import { SUGESTOES_DE_BUSCA, criarIndice, procurar, type Indice } from "@/modules/figurinhas/nichos/busca";
import { favoritasPrimeiro, filtrar, filtrosAtivos, nichosDaBusca, ordenarSegmentos, segmentoDoNicho, segmentosVisiveis, type FiltroNicho } from "@/modules/figurinhas/nichos/preferencias";
import { usePrefsNicho, type PrefsNichoApi } from "@/hooks/usePrefsNicho";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { urlMiniPintada, urlPintada } from "@/modules/figurinhas/nichos/pintadas";
import { carregarImagem, copiarImagem, fundoFigurinha, lerCorMarca, registrarCopia, type Resultado } from "./figurinhasApoio";
import { useFontesFigurinhas } from "./FigurinhaEditavel";

/* FIGURINHAS POR NICHO (Walter, 31/12/2026: "valide figurinhas por nicho, por exemplo
   gastronomia... a pessoa pode organizar a ordem e/ou favoritar os que ela quer deixar
   primeiro, em segmento, além das figurinhas").
   Walter, 31/12/2026 (terceira leva): a aba abre com TODOS os nichos numa grade (nome e capa), e dentro
   de um nicho as peças vêm em três grupos: Lettering, Ilustradas e Placas e selos. O texto abaixo conta
   a versão anterior, que ainda vale pro popup.
   A gaveta mostra uma linha só: busca, o botão Filtros e até quatro segmentos de atalho
   (Walter, mesma data: "lapide melhor o filtro pra não ficar muito grande, um botão que
   clica, abre um pop up com os filtros mais alinhadinhos... pode ajustar a ordem das
   páginas"). O resto mora no popup: segmento, subgrupo, tipo de peça, favoritas,
   recentes e a aba Organizar (ordem, fixar, esconder).
   Cada segmento baixa os desenhos só quando é aberto (ver catalogo.ts). */

const OrganizarSegmentos = lazy(() => import("./OrganizarSegmentos"));

const ICONES: Record<string, LucideIcon> = {
  geral: Sparkles, arquitetura: DraftingCompass, engenharia: HardHat, gastronomia: UtensilsCrossed,
  fitness: Dumbbell, saude: Stethoscope, direito: Scale, beleza: Scissors, diaadia: Sun, brasil: Palmtree, papelaria: Paperclip,
  // terceira leva (Walter, 31/12/2026)
  nutricao: Apple, psicologia: Brain, odontologia: Smile, fisio: Activity, imoveis: Home, pet: PawPrint, moda: Shirt, eventos: Camera, educacao: GraduationCap, financas: Calculator,
  // quarta leva (Walter, 31/12/2026)
  fe: Church, divertidas: Laugh,
};

/* Busca por palavra (Walter, 31/12/2026: "ela pesquisa bom dia e vem todos que tem bom dia"). O índice é montado
   uma vez, na primeira busca, e fica na memória: sem rede e sem refazer a cada letra. */
let indiceDaBusca: Indice<Ficha> | null = null;
const pegarIndice = () => (indiceDaBusca ??= criarIndice(FICHAS_NICHO, SEGMENTOS));
/** Espera curta depois da última letra: a lista não pisca enquanto a pessoa digita. */
function useTermoCalmo(termo: string, ms = 140): string {
  const [calmo, setCalmo] = useState(termo);
  useEffect(() => {
    if (!termo) { setCalmo(""); return; }
    const t = setTimeout(() => setCalmo(termo), ms);
    return () => clearTimeout(t);
  }, [termo, ms]);
  return termo ? calmo : "";
}

/** Atalhos de busca: aparecem com a barra vazia e quando a busca não acha nada. */
function SugestoesDeBusca({ onBuscar, titulo }: { onBuscar: (t: string) => void; titulo: string }) {
  return (
    <div role="group" aria-label={titulo}>
      <p className="mb-1.5 text-[0.75rem] font-bold uppercase tracking-wide text-muted-foreground">{titulo}</p>
      <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4">
        {SUGESTOES_DE_BUSCA.map((t) => (
          <button key={t} type="button" onClick={() => onBuscar(t)} className={cn(CHIP, SOLTO)}>{t}</button>
        ))}
      </div>
    </div>
  );
}
const QUANTOS = new Map(SEGMENTOS.map((s) => [s.id, fichasDoSegmento(s.id).length]));
const quantos = (seg: string) => QUANTOS.get(seg) ?? 0;

/** O que a grade está mostrando: a primeira tela com todos os nichos, um segmento (com filtros) ou uma lista pessoal.
    Walter, 31/12/2026 ("falta mais nichos, cade o de academia, o de direito..."): a aba abre em "inicio",
    com todos os nichos à vista, em vez de abrir direto num segmento com os outros escondidos numa fileira que rola. */
type Vista = { tipo: "inicio" } | { tipo: "seg"; filtro: FiltroNicho } | { tipo: "favoritas" } | { tipo: "recentes" };

const CHIP = "flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 text-[0.8125rem] font-bold transition-colors active:scale-[0.97]";
const LIGADO = "border-foreground bg-foreground text-background";
const SOLTO = "border-border bg-card text-foreground";

/** Paleta em que a figurinha é pintada: a do segmento, ou a cor da marca se a pessoa ligou. */
const paletaDe = (m: Modelo, minhaCor: boolean) => (minhaCor ? acharPaleta("marca", lerCorMarca()) : acharPaleta(m.paleta ?? "branco"));

function Miniatura({ m, minhaCor, prontas }: { m: Modelo; minhaCor: boolean; prontas: boolean }) {
  const src = useMemo(() => {
    if (!prontas) return "";
    try { return renderizar(m, {}, paletaDe(m, minhaCor), { escala: 0.5 }).toDataURL("image/png"); }
    catch (e) { console.warn("[figurinhas] miniatura", m.id, e); return ""; }
  }, [m, minhaCor, prontas]);
  return src ? <img src={src} alt="" className="h-full w-full object-contain select-none pointer-events-none" draggable={false} />
    : <span className="h-8 w-16 rounded bg-white/20 animate-pulse" />;
}

/* Figurinha pintada (Walter, 31/12/2026: "é assim que eu quero as de engenheiro, de cozinha e tal").
   É imagem pronta: a gaveta mostra a miniatura leve (256 px) e só baixa quando a célula aparece. */
function MiniaturaPintada({ arq }: { arq: string }) {
  // Walter, 31/12/2026: "acho que pode tirar todas que tem a borda branca". Pintada é sempre sem borda.
  return <img src={urlMiniPintada(arq)} alt="" loading="lazy" decoding="async" draggable={false}
    className="h-full w-full object-contain select-none pointer-events-none" />;
}

/* Fundo do cartão de lettering (Walter, 31/12/2026): a letra é branca e vai em cima de foto, então a
   prévia precisa de fundo escuro com cara de foto desfocada. A cor sai do id, como nos outros cartões. */
const FUNDOS_LETTERING = [
  "radial-gradient(120% 95% at 18% 12%, #7A6253 0%, #3A2F2A 52%, #171311 100%)",
  "radial-gradient(120% 95% at 82% 14%, #4F6B6A 0%, #26373A 54%, #101718 100%)",
  "radial-gradient(120% 95% at 24% 86%, #6B5470 0%, #33283A 54%, #141018 100%)",
  "radial-gradient(120% 95% at 78% 82%, #7D6A4B 0%, #3B3124 54%, #17130D 100%)",
];
function fundoLettering(chave: string) {
  let h = 0;
  for (let i = 0; i < chave.length; i++) h = (h * 31 + chave.charCodeAt(i)) | 0;
  return { background: FUNDOS_LETTERING[Math.abs(h) % FUNDOS_LETTERING.length] };
}

/** Copia a figurinha pintada como PNG transparente (a área de transferência não aceita WebP). */
export async function copiarPintada(f: Pick<Ficha, "id" | "nome" | "img">): Promise<Resultado> {
  const r = await copiarImagem(async () => {
    const img = await carregarImagem(urlPintada(f.img!));
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext("2d")!.drawImage(img, 0, 0);
    return paraPng(c);
  }, `figurinha-${f.id}.png`, f.nome);
  if (r !== "cancelada") registrarCopia(f.id);
  return r;
}

/** Baixa os desenhos da lista pedida (um ou mais segmentos) e diz em que pé está. */
function useModelos(ids: string[]) {
  const chave = ids.join(",");
  const [estado, setEstado] = useState<{ chave: string; modelos: Modelo[]; erro: boolean } | null>(null);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let vivo = true;
    carregarFigurinhas(chave ? chave.split(",") : [])
      .then((modelos) => { if (vivo) setEstado({ chave, modelos, erro: false }); })
      .catch((e) => { console.warn("[figurinhas] segmento", e); if (vivo) setEstado({ chave, modelos: [], erro: true }); });
    return () => { vivo = false; };
  }, [chave, tentativa]);
  const pronto = estado?.chave === chave;
  return { modelos: pronto ? estado!.modelos : [], carregando: !pronto, erro: pronto && estado!.erro, tentar: () => { setEstado(null); setTentativa((n) => n + 1); } };
}

/* ── O popup de filtros ───────────────────────────────────────────────────── */

function PopupFiltros({ aberto, onFechar, vista, onAplicar, ordem, visiveis, padrao, api }: {
  aberto: boolean; onFechar: () => void; vista: Vista; onAplicar: (v: Vista) => void;
  /** todos, na ordem da pessoa (pra aba Organizar) */
  ordem: typeof SEGMENTOS;
  /** só os que não estão escondidos (pra escolher) */
  visiveis: typeof SEGMENTOS;
  padrao: string; api: PrefsNichoApi;
}) {
  const [aba, setAba] = useState<"filtrar" | "organizar">("filtrar");
  const [rascunho, setRascunho] = useState<Vista>(vista);
  // cada abertura começa do que está valendo: fechar sem Aplicar descarta o rascunho
  // aberto da primeira tela (sem nicho escolhido), o rascunho começa no nicho padrão da pessoa
  useEffect(() => { if (aberto) { setRascunho(vista.tipo === "inicio" ? { tipo: "seg", filtro: { seg: padrao, grupo: null, fams: [] } } : vista); setAba("filtrar"); } }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps -- só na abertura

  const f = rascunho.tipo === "seg" ? rascunho.filtro : null;
  const seg = f ? acharSegmento(f.seg) : undefined;
  const escolherSeg = (id: string) => setRascunho({ tipo: "seg", filtro: { seg: id, grupo: null, fams: [] } });
  const alternarFam = (id: Familia) => f && setRascunho({ tipo: "seg", filtro: { ...f, fams: f.fams.includes(id) ? f.fams.filter((x) => x !== id) : [...f.fams, id] } });
  const resultado = f ? filtrar(FICHAS_NICHO, f).length : rascunho.tipo === "favoritas" ? api.prefs.favoritas.length : api.prefs.recentes.length;

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar(); }}>
      {/* popup central (Walter pediu popup, não painel lateral): no celular o padrão dos modais do Cria gruda no topo;
          este fica no meio da tela, estreito e com a altura presa, porque não tem campo de texto pra o teclado cobrir */}
      <DialogContent className="top-[50%] flex max-h-[86dvh] w-[calc(100vw-1.5rem)] max-w-md translate-y-[-50%] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="space-y-2 border-b px-4 pb-3 pt-4 text-left">
          <DialogTitle className="font-display text-lg">Filtros das figurinhas</DialogTitle>
          <DialogDescription className="sr-only">Escolha o segmento, o tipo de peça e a ordem em que os segmentos aparecem.</DialogDescription>
          <div role="tablist" aria-label="O que ajustar" className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
            {([["filtrar", "Filtrar"], ["organizar", "Organizar"]] as const).map(([id, nome]) => (
              <button key={id} type="button" role="tab" id={`aba-fig-${id}`} aria-selected={aba === id} aria-controls={`painel-fig-${id}`} onClick={() => setAba(id)}
                className={cn("h-11 rounded-xl text-[0.875rem] font-bold transition-colors", aba === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>
                {nome}
              </button>
            ))}
          </div>
        </DialogHeader>

        <div role="tabpanel" id={`painel-fig-${aba}`} aria-labelledby={`aba-fig-${aba}`} className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-3">
          {aba === "organizar" ? (
            <Suspense fallback={<p className="py-8 text-center text-sm text-muted-foreground">Carregando…</p>}>
              <OrganizarSegmentos ordem={ordem} api={api} quantos={quantos} />
            </Suspense>
          ) : (
            <div className="space-y-4">
              <section aria-labelledby="fig-f-meus">
                <h3 id="fig-f-meus" className="mb-1.5 text-[0.75rem] font-bold uppercase tracking-wide text-muted-foreground">Minhas</h3>
                <div className="grid grid-cols-2 gap-2">
                  {([["favoritas", "Favoritas", Heart, api.prefs.favoritas.length], ["recentes", "Recentes", Clock, api.prefs.recentes.length]] as const).map(([id, nome, Icone, n]) => (
                    <button key={id} type="button" aria-pressed={rascunho.tipo === id} onClick={() => setRascunho({ tipo: id })}
                      className={cn(CHIP, "w-full justify-start", rascunho.tipo === id ? LIGADO : SOLTO)}>
                      <Icone className="h-4 w-4 shrink-0" strokeWidth={2} /> <span className="min-w-0 flex-1 truncate text-left">{nome}</span>
                      <span className="text-[0.75rem] font-bold opacity-70">{n}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section aria-labelledby="fig-f-seg">
                <h3 id="fig-f-seg" className="mb-1.5 text-[0.75rem] font-bold uppercase tracking-wide text-muted-foreground">Segmento</h3>
                <div className="grid grid-cols-2 gap-2">
                  {visiveis.map((s) => {
                    const Icone = ICONES[s.id] ?? Sparkles, ligado = f?.seg === s.id;
                    return (
                      <button key={s.id} type="button" aria-pressed={ligado} onClick={() => escolherSeg(s.id)}
                        className={cn("flex min-h-[52px] items-center gap-2.5 rounded-2xl border px-3 text-left transition-colors active:scale-[0.98]", ligado ? LIGADO : SOLTO)}>
                        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", ligado ? "bg-background/15" : "bg-muted")}>
                          <Icone className="h-[18px] w-[18px]" strokeWidth={1.9} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.8125rem] font-bold leading-tight">{s.curto}</span>
                          <span className="block text-[0.6875rem] opacity-70">{quantos(s.id)} figurinhas</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {seg?.grupos && f && (
                <section aria-labelledby="fig-f-grupo">
                  <h3 id="fig-f-grupo" className="mb-1.5 text-[0.75rem] font-bold uppercase tracking-wide text-muted-foreground">Dentro de {seg.curto}</h3>
                  <div className="flex flex-wrap gap-2">
                    {[{ id: null as string | null, nome: "Tudo" }, ...seg.grupos].map((g) => (
                      <button key={g.id ?? "tudo"} type="button" aria-pressed={f.grupo === g.id} onClick={() => setRascunho({ tipo: "seg", filtro: { ...f, grupo: g.id } })}
                        className={cn(CHIP, f.grupo === g.id ? LIGADO : SOLTO)}>{g.nome}</button>
                    ))}
                  </div>
                </section>
              )}

              {f && (
                <section aria-labelledby="fig-f-tipo">
                  <h3 id="fig-f-tipo" className="mb-1.5 text-[0.75rem] font-bold uppercase tracking-wide text-muted-foreground">Tipo de peça</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {FAMILIAS.map((t) => {
                      const ligado = f.fams.includes(t.id);
                      return (
                        <button key={t.id} type="button" aria-pressed={ligado} onClick={() => alternarFam(t.id)} className={cn(CHIP, "w-full justify-start", ligado ? LIGADO : SOLTO)}>
                          <span className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded border", ligado ? "border-background" : "border-muted-foreground/50")}>
                            {ligado && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                          <span className="truncate">{t.nome}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-2xl border border-border bg-card px-3">
                <input type="checkbox" checked={api.prefs.minhaCor} onChange={(e) => api.setMinhaCor(e.target.checked)} className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
                <span className="min-w-0 flex-1 text-[0.8125rem] font-bold">Pintar com a cor da minha marca
                  {/* Walter, 31/12/2026: a pintada é imagem pronta, então a cor da marca só vale pras de texto */}
                  <span className="block text-[0.6875rem] font-normal text-muted-foreground">Vale só pras figurinhas de texto. As pintadas não mudam de cor.</span>
                </span>
                <span aria-hidden className="h-6 w-6 shrink-0 rounded-full border border-border" style={{ background: lerCorMarca() }} />
              </label>
            </div>
          )}
        </div>

        {aba === "filtrar" ? (
          <div className="flex gap-2 border-t px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <button type="button" onClick={() => setRascunho({ tipo: "seg", filtro: { seg: padrao, grupo: null, fams: [] } })}
              className="h-11 flex-1 rounded-2xl border border-border bg-card text-[0.875rem] font-bold active:scale-[0.98]">Limpar</button>
            <button type="button" onClick={() => { onAplicar(rascunho); onFechar(); }}
              className="h-11 flex-[2] rounded-2xl bg-primary text-[0.875rem] font-bold text-primary-foreground active:scale-[0.98]">
              Aplicar ({resultado})
            </button>
          </div>
        ) : (
          <div className="border-t px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <button type="button" onClick={onFechar} className="h-11 w-full rounded-2xl bg-primary text-[0.875rem] font-bold text-primary-foreground active:scale-[0.98]">Pronto</button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ── A gaveta ─────────────────────────────────────────────────────────────── */

/** Estado da gaveta, separado pra a linha de filtros e a grade morarem em lugares diferentes da tela. */
export function useGavetaNichos(nicho: string | null | undefined) {
  const api = usePrefsNicho();
  const doPerfil = useMemo(() => segmentoDoNicho(nicho, SEGMENTOS), [nicho]);
  const ordem = useMemo(() => ordenarSegmentos(SEGMENTOS, api.prefs, doPerfil), [api.prefs, doPerfil]);
  const visiveis = useMemo(() => segmentosVisiveis(SEGMENTOS, api.prefs, doPerfil), [api.prefs, doPerfil]);
  const padrao = visiveis[0]!.id;
  const [escolha, setVista] = useState<Vista | null>(null);
  const [busca, setBusca] = useState("");
  const [popup, setPopup] = useState(false);
  // sem escolha, vale o primeiro da ordem da pessoa; se ela esconder o segmento aberto, volta pro primeiro
  // e sem escolha nenhuma, a aba abre na primeira tela, com todos os nichos à vista
  const vista: Vista = escolha && (escolha.tipo !== "seg" || visiveis.some((s) => s.id === escolha.filtro.seg)) ? escolha : { tipo: "inicio" };
  const abrirNicho = (seg: string) => { setBusca(""); setVista({ tipo: "seg", filtro: { seg, grupo: null, fams: [] } }); };
  const voltarAosNichos = () => { setBusca(""); setVista({ tipo: "inicio" }); };
  return { api, ordem, visiveis, padrao, doPerfil, vista, setVista, abrirNicho, voltarAosNichos, busca, setBusca, popup, setPopup };
}
export type GavetaNichos = ReturnType<typeof useGavetaNichos>;

/** O nicho escrito no perfil da conta ativa (põe o segmento dele em primeiro). */
export function useNichoDoPerfil(): string | null {
  return useActiveProfile().profile?.niche ?? null;
}


/** A linha enxuta: busca e botão Filtros. Dentro de um nicho, o botão "Todos os nichos" bem à vista
    e os subgrupos dele (Walter, 31/12/2026: os nichos têm que ser fáceis de achar, sem fileira que rola de lado). */
export function FiltrosNicho({ g }: { g: GavetaNichos }) {
  const { vista, visiveis, api } = g;
  const f = vista.tipo === "seg" ? vista.filtro : null;
  const seg = f ? acharSegmento(f.seg) : undefined;
  const ativos = f ? filtrosAtivos(f) : 0;
  const rotulo = vista.tipo === "favoritas" ? "Favoritas" : vista.tipo === "recentes" ? "Recentes" : "Filtros";
  return (
    <div className="pt-2">
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Buscar figurinha ou nicho</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          {/* Walter, 31/12/2026, "mobile first": letra de 16px, senão o iPhone dá zoom ao focar no campo */}
          <input type="search" value={g.busca} onChange={(e) => g.setBusca(e.target.value)} placeholder="Buscar: bom dia, café, advogado" enterKeyHint="search" autoComplete="off" autoCorrect="off"
            className="h-11 w-full rounded-2xl border border-border bg-card pl-9 pr-11 text-base outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-search-cancel-button]:hidden" />
          {g.busca && (
            <button type="button" onClick={() => g.setBusca("")} aria-label="Limpar a busca" className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted-foreground">
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
        <button type="button" onClick={() => g.setPopup(true)} aria-haspopup="dialog"
          aria-label={`Filtros${vista.tipo === "favoritas" || vista.tipo === "recentes" ? `. Mostrando ${rotulo}` : ""}${ativos ? `, ${ativos} ${ativos === 1 ? "filtro ligado" : "filtros ligados"}` : ""}`}
          className={cn(CHIP, "max-w-[46%]", ativos || vista.tipo === "favoritas" || vista.tipo === "recentes" ? LIGADO : SOLTO)}>
          <SlidersHorizontal className="h-4 w-4 shrink-0" strokeWidth={2} />
          <span className="truncate">{rotulo}</span>
          {ativos > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] font-bold text-primary-foreground">{ativos}</span>}
        </button>
      </div>
      {!g.busca && vista.tipo !== "inicio" && (
        /* Walter, 31/12/2026, "mobile first": os subgrupos ficam numa fileira só, que rola de lado com o dedo, em vez de
           quebrar em várias linhas e empurrar a grade pra baixo */
        <div className="scrollbar-none -mx-4 mt-2 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Onde você está">
          <button type="button" onClick={g.voltarAosNichos} className={cn(CHIP, SOLTO, "pl-2.5")}>
            <ChevronLeft className="h-4 w-4 shrink-0" strokeWidth={2.4} /> Todos os nichos
          </button>
          {seg?.grupos && f && [{ id: null as string | null, nome: "Tudo" }, ...seg.grupos].map((gr) => (
            <button key={gr.id ?? "tudo"} type="button" aria-pressed={f.grupo === gr.id} onClick={() => g.setVista({ tipo: "seg", filtro: { ...f, grupo: gr.id } })}
              className={cn(CHIP, f.grupo === gr.id ? LIGADO : SOLTO)}>{gr.nome}</button>
          ))}
        </div>
      )}
      <PopupFiltros aberto={g.popup} onFechar={() => g.setPopup(false)} vista={vista} onAplicar={g.setVista}
        ordem={g.ordem} visiveis={visiveis} padrao={g.padrao} api={api} />
    </div>
  );
}

/* PRIMEIRA TELA: todos os nichos numa grade, cada um com o nome e uma figurinha de capa
   (Walter, 31/12/2026: "falta mais nichos, cade o de academia, o de direito, nutrição, psicologa").
   Três por linha no celular: os 21 cabem em sete linhas, sem rolar de lado. O nicho do perfil vem primeiro. */
function GradeDeNichos({ nichos, doPerfil, onAbrir, titulo }: { nichos: typeof SEGMENTOS; doPerfil: string | null; onAbrir: (id: string) => void; titulo?: string }) {
  return (
    <section aria-label={titulo ?? "Nichos"}>
      {titulo && <h3 className="mb-2 font-display text-[0.9375rem] font-bold">{titulo}</h3>}
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {nichos.map((s) => {
          const Icone = ICONES[s.id] ?? Sparkles;
          return (
            <li key={s.id}>
              <button type="button" onClick={() => onAbrir(s.id)} aria-label={`Abrir o nicho ${s.nome}, ${quantos(s.id)} figurinhas`}
                className="relative flex h-full min-h-[128px] w-full flex-col items-center gap-1.5 rounded-[22px] border border-border bg-card px-1.5 pb-2.5 pt-3 text-center transition-transform active:scale-95">
                <span className="flex h-16 w-16 items-center justify-center">
                  {s.capa ? <img src={urlMiniPintada(s.capa)} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-contain select-none pointer-events-none" />
                    : <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted"><Icone className="h-6 w-6" strokeWidth={1.8} /></span>}
                </span>
                <span className="block text-[0.75rem] font-bold leading-tight">{s.curto}</span>
                {s.id === doPerfil
                  ? <span className="rounded-full bg-primary px-2 py-0.5 text-[0.6875rem] font-bold leading-none text-primary-foreground">Seu nicho</span>
                  : <span className="text-[0.6875rem] leading-none text-muted-foreground">{quantos(s.id)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Os três grupos de dentro de um nicho, na ordem da tela (Walter, 31/12/2026: lettering primeiro). */
const GRUPOS_DE_PECA: { id: string; nome: string; dica: string; tem: (f: Ficha) => boolean }[] = [
  { id: "lettering", nome: "Lettering", dica: "Texto solto por cima da foto", tem: (f) => f.fam === "lettering" },
  // Walter, 31/12/2026: o mascote (objeto com carinha, braços e pernas) é um grupo à parte, ao lado de Lettering e Ilustradas
  { id: "mascotes", nome: "Mascotes", dica: "Objeto com carinha, braços e pernas", tem: (f) => f.estilo === "mascote" },
  { id: "ilustradas", nome: "Ilustradas", dica: "Entram como são", tem: (f) => !!f.img && f.estilo !== "mascote" },
  { id: "placas", nome: "Placas e selos", dica: "Você troca o texto e a cor", tem: (f) => !f.img && f.fam !== "lettering" },
];

/** Resultado da busca agrupado por tipo (Walter, 31/12/2026). */
const GRUPOS_DA_BUSCA: { id: string; nome: string; dica: string; tem: (f: Ficha) => boolean }[] = [
  { id: "escritas", nome: "Escritas", dica: "Você troca o texto e a cor", tem: (f) => !f.img },
  { id: "ilustradas", nome: "Ilustradas", dica: "Entram como são", tem: (f) => !!f.img && f.estilo !== "mascote" },
  { id: "mascotes", nome: "Mascotes", dica: "Objeto com carinha, braços e pernas", tem: (f) => f.estilo === "mascote" },
];

/** A grade: tocar numa figurinha de texto abre o editor (texto e cor); tocar numa pintada usa ela
    direto (`onPintada`: copia na galeria, entra no story no montador). O coração favorita. */
export function GradeNicho({ g, onEscolher, onPintada }: { g: GavetaNichos; onEscolher: (m: Modelo, minhaCor: boolean) => void; onPintada: (f: Ficha) => void }) {
  const { vista, api } = g;
  const prontas = useFontesFigurinhas();
  const termo = useTermoCalmo(g.busca.trim());
  const inicio = !termo && vista.tipo === "inicio";
  const fichas: Ficha[] = useMemo(() => {
    // nicho do perfil, fixados e o nicho aberto sobem no empate
    if (termo) return procurar(pegarIndice(), termo, { preferidos: [g.doPerfil ?? "", ...api.prefs.fixos, vista.tipo === "seg" ? vista.filtro.seg : ""].filter(Boolean) })
      .filter((x) => !api.prefs.ocultos.includes(x.seg));
    const porIds = (ids: string[]) => ids.map((id) => FICHAS_NICHO.find((x) => x.id === id)).filter((x): x is Ficha => !!x);
    if (vista.tipo === "inicio") return [];
    if (vista.tipo === "favoritas") return porIds(api.prefs.favoritas);
    if (vista.tipo === "recentes") return porIds(api.prefs.recentes);
    return favoritasPrimeiro(filtrar(FICHAS_NICHO, vista.filtro), api.prefs.favoritas);
  }, [termo, vista, api.prefs.favoritas, api.prefs.recentes, api.prefs.ocultos, api.prefs.fixos, g.doPerfil]);
  const nichosAchados = useMemo(() => (termo ? nichosDaBusca(g.visiveis, termo) : []), [termo, g.visiveis]);
  // só as de texto têm desenho em código pra baixar; a pintada é imagem e aparece na hora
  const { modelos, carregando, erro, tentar } = useModelos(fichas.filter((x) => !x.img).map((x) => x.id));
  const porId = useMemo(() => new Map(modelos.map((m) => [m.id, m])), [modelos]);
  const seg = vista.tipo === "seg" ? acharSegmento(vista.filtro.seg) : undefined;
  const titulo = termo ? `Busca: ${termo}` : vista.tipo === "favoritas" ? "Favoritas" : vista.tipo === "recentes" ? "Usadas recentemente" : seg?.nome ?? "";
  // dentro de um nicho a grade vem em três grupos; busca, favoritas e recentes são uma lista só
  const emGrupos = !!termo || vista.tipo === "seg";
  const grupos = emGrupos ? (termo ? GRUPOS_DA_BUSCA : GRUPOS_DE_PECA).map((gr) => ({ ...gr, itens: fichas.filter(gr.tem) })).filter((gr) => gr.itens.length) : [{ id: "tudo", nome: "", dica: "", itens: fichas }];

  if (inicio) return (
    <div className="pt-3">
      <div className="mb-4"><SugestoesDeBusca onBuscar={g.setBusca} titulo="Busque por palavra" /></div>
      <GradeDeNichos nichos={g.visiveis} doPerfil={g.doPerfil} onAbrir={g.abrirNicho} titulo="Escolha o nicho" />
      <p className="pt-5 text-center text-[0.75rem] text-muted-foreground">Não achou o seu? Busca pelo nome da profissão, ou abre o Geral.</p>
    </div>
  );

  const cartao = (f: Ficha) => {
    const m = f.img ? undefined : porId.get(f.id);
    if (!f.img && !m) return null;
    const fav = api.prefs.favoritas.includes(f.id);
    return (
      <li key={f.id} className="relative">
        {/* Walter, 31/12/2026: todos os cartões do mesmo tamanho (quadrado) e a figurinha inteira dentro, sem cortar (peça alta ou larga encolhe pra caber) */}
        <button type="button" onClick={() => (m ? onEscolher(m, api.prefs.minhaCor) : onPintada(f))} aria-label={`Usar figurinha ${f.nome}`} title={f.descricao} style={f.fam === "lettering" ? fundoLettering(f.id) : fundoFigurinha(f.id)}
          className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[20px] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,.2)] transition-transform active:scale-95">
          <span className="flex h-full w-full min-h-0 min-w-0 items-center justify-center">
            {m ? <Miniatura m={m} minhaCor={api.prefs.minhaCor} prontas={prontas} /> : <MiniaturaPintada arq={f.img!} />}
          </span>
        </button>
        {/* alvo de 44px com a bolinha de 28px dentro: o dedo acerta sem o coração tampar a figurinha */}
        <button type="button" aria-pressed={fav} onClick={() => api.alternarFavorita(f.id)}
          aria-label={fav ? `Tirar ${f.nome} das favoritas` : `Favoritar ${f.nome}`}
          className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center active:scale-90">
          <span className={cn("flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-sm", fav ? "bg-white text-rose-500" : "bg-black/25 text-white")}>
            <Heart className={cn("h-4 w-4", fav && "fill-current")} strokeWidth={2.2} />
          </span>
        </button>
        {/* na busca vem peça de todo nicho: o nome dele fica embaixo, em letra pequena */}
        {termo && <p className="truncate px-1 pt-1 text-center text-[0.6875rem] text-muted-foreground">{acharSegmento(f.seg)?.curto}</p>}
      </li>
    );
  };

  return (
    /* rolou a lista com o dedo: o teclado da busca fecha e o resultado ocupa a tela toda (Walter, 31/12/2026, "mobile first") */
    <section aria-label={titulo} className="pt-3" onTouchMove={() => { const a = document.activeElement; if (a instanceof HTMLInputElement && a.type === "search") a.blur(); }}>
      {nichosAchados.length > 0 && (
        <div className="mb-4"><GradeDeNichos nichos={nichosAchados} doPerfil={g.doPerfil} onAbrir={g.abrirNicho} titulo={nichosAchados.length === 1 ? "Nicho encontrado" : "Nichos encontrados"} /></div>
      )}
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="font-display text-[0.9375rem] font-bold">{titulo}</h3>
        <p role="status" aria-live="polite" className="text-[0.75rem] text-muted-foreground">
          {carregando ? "Carregando…" : `${fichas.length} ${fichas.length === 1 ? "figurinha" : "figurinhas"}`}
        </p>
      </div>
      {erro ? (
        <div className="rounded-[22px] border border-border bg-card px-4 py-6 text-center">
          <p className="text-sm text-muted-foreground">Não deu pra baixar essas figurinhas. Confere a internet.</p>
          <button type="button" onClick={tentar} className="mt-3 h-11 rounded-2xl bg-primary px-5 text-[0.875rem] font-bold text-primary-foreground">Tentar de novo</button>
        </div>
      ) : carregando ? (
        <div aria-hidden className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-[20px] bg-muted" />)}
        </div>
      ) : fichas.length === 0 ? (
        termo ? (
          <div className="rounded-[22px] border border-border bg-card px-4 py-5">
            <p className="mb-3 text-sm text-muted-foreground">{nichosAchados.length ? "Toca no nicho aí em cima pra ver as figurinhas dele." : `Nada com "${termo}". Tenta outra palavra.`}</p>
            <SugestoesDeBusca onBuscar={g.setBusca} titulo="Tenta uma destas" />
          </div>
        ) :
        <p className="px-6 pt-8 text-center text-sm text-muted-foreground">
          {vista.tipo === "favoritas" ? "Toca no coração de uma figurinha pra ela morar aqui."
            : vista.tipo === "recentes" ? "As figurinhas que você usar aparecem aqui."
            : "Nenhuma figurinha com esses filtros. Abre os Filtros e toca em Limpar."}
        </p>
      ) : <>
        {/* Walter, 31/12/2026, "Monte o seu": uma linha só dizendo pra que servem as partes */}
        {!termo && vista.tipo === "seg" && vista.filtro.grupo === "monte" && (
          <p className="mb-3 rounded-2xl border border-border bg-card px-3 py-2.5 text-[0.8125rem]">Ponha carinha, braços e pernas em qualquer figurinha. No story, o botão Espelhar vira o braço pro outro lado.</p>
        )}
        {grupos.map((gr) => (
        <div key={gr.id} className={emGrupos ? "mb-5" : undefined}>
          {emGrupos && (
            <div className="mb-1.5 flex min-h-[44px] items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-[0.8125rem] font-bold leading-tight">{gr.nome} <span className="font-normal text-muted-foreground">{gr.itens.length}</span></h4>
                <p className="truncate text-[0.6875rem] text-muted-foreground">{gr.dica}</p>
              </div>
            </div>
          )}
          {/* Walter, 31/12/2026, "mobile first": ilustrada e mascote cabem em três por linha no celular (mais peças por tela);
              a escrita fica em duas, senão a frase não dá pra ler */}
          <ul className={cn("grid gap-2", gr.id === "ilustradas" || gr.id === "mascotes" ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-3")}>{gr.itens.map(cartao)}</ul>
        </div>
        ))}
      </>}
      {/* Walter, 31/12/2026: dizer de forma clara e curta que a pintada não recolore */}
      <p className="pt-3 text-center text-[0.75rem] text-muted-foreground">Feitas pelo Cria. As ilustradas entram como são, sem troca de cor. No lettering e nas placas, você troca o texto e a cor.</p>
    </section>
  );
}
