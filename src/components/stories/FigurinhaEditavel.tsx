/* FIGURINHAS COM O SEU TEXTO (Walter, 26/12/2026). A pessoa escolhe um modelo,
   troca as palavras, a cor (inclusive a da marca dela) e decide se a logo vai
   junto; o PNG sai na hora, transparente, pronto pra colar no story.
   O desenho vem do núcleo portátil (o mesmo que vai pro Vetor); aqui é só tela. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Heart, ImagePlus, Moon, Pipette, Plus, Sun } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  COLECOES, FAMILIAS, MODELOS, PALETAS, acharPaleta, carregarFontes, paraPng, renderizar,
  type Familia, type Modelo, type Valores,
} from "@/modules/figurinhas/nucleo";
import {
  apagarLogo, carregarImagem, copiarImagem, gravarCorMarca, gravarUsarLogo, guardarLogo,
  lerCorMarca, lerLogo, lerUsarLogo, registrarCopia, fundoFigurinha, FUNDO_PREVIA, alternarFavorita, usePessoal, CORES_FIGURINHA } from "./figurinhasApoio";

/** Fontes do núcleo moram em /fonts (as mesmas da prévia da bio). */
export function useFontesFigurinhas() {
  const [prontas, setProntas] = useState(false);
  useEffect(() => { let vivo = true; carregarFontes("/fonts/").then(() => { if (vivo) setProntas(true); }); return () => { vivo = false; }; }, []);
  return prontas;
}

/** Logo e cor da marca, lidas do aparelho e mantidas em dia nesta tela. */
export function useMarca() {
  const [logoSrc, setLogoSrc] = useState<string | null>(() => lerLogo());
  const [usarLogo, setUsarLogoBruto] = useState(() => lerUsarLogo() && !!lerLogo());
  const [cor, setCorBruta] = useState(() => lerCorMarca());
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!logoSrc) { setLogo(null); return; }
    let vivo = true;
    carregarImagem(logoSrc).then((i) => { if (vivo) setLogo(i); }).catch(() => setLogo(null));
    return () => { vivo = false; };
  }, [logoSrc]);
  return {
    logo, logoSrc, usarLogo, cor,
    setUsarLogo: (v: boolean) => { setUsarLogoBruto(v); gravarUsarLogo(v); },
    setCor: (v: string) => { setCorBruta(v); gravarCorMarca(v); },
    subirLogo: async (f: File) => {
      if (!/^image\/(png|webp|svg\+xml)$/.test(f.type)) toast.message("Dica: PNG com fundo transparente fica melhor no story.");
      const dado = await guardarLogo(f); setLogoSrc(dado); setUsarLogoBruto(true);
    },
    tirarLogo: () => { apagarLogo(); setLogoSrc(null); setUsarLogoBruto(false); },
  };
}

type Marca = ReturnType<typeof useMarca>;

/** Miniatura desenhada na hora (paleta branca, sobre fundo de foto). */
function Miniatura({ m, prontas }: { m: Modelo; prontas: boolean }) {
  const src = useMemo(() => {
    if (!prontas) return "";
    try { return renderizar(m, {}, acharPaleta(m.paleta ?? "branco"), { escala: 0.5 }).toDataURL("image/png"); }
    catch (e) { console.warn("[figurinhas] miniatura", m.id, e); return ""; }
  }, [m, prontas]);
  return src ? <img src={src} alt={m.nome} className="max-h-full max-w-full object-contain select-none pointer-events-none" draggable={false} />
    : <span className="h-8 w-16 rounded bg-white/20 animate-pulse" />;
}

/** Linha de filtro que rola de lado no celular. */
export function Chips<T extends string>({ rotulo, valor, onChange, opcoes, forte, depois }: {
  rotulo: string; valor: T; onChange: (v: T) => void; opcoes: { id: T; nome: string }[]; forte?: boolean; depois?: ReactNode;
}) {
  return (
    <div className="-mx-4 px-4 pt-2 flex items-center gap-1.5 overflow-x-auto scrollbar-none" role="tablist" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={valor === o.id} onClick={() => onChange(o.id)}
          className={cn("shrink-0 rounded-full border px-3 text-[0.8125rem] font-bold transition-colors", forte ? "h-8" : "h-7",
            valor === o.id ? (forte ? "bg-primary text-primary-foreground border-primary" : "bg-foreground text-background border-foreground") : "bg-card text-foreground hover:bg-muted")}>
          {o.nome}
        </button>
      ))}
      {depois}
    </div>
  );
}

/** Coração no canto da figurinha: marca e desmarca favorita. Fica por cima do botão da célula. */
export function BotaoFavorita({ id, nome }: { id: string; nome: string }) {
  const { favoritas } = usePessoal();
  const on = favoritas.includes(id);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? `Tirar ${nome} das favoritas` : `Pôr ${nome} nas favoritas`}
      onClick={(e) => { e.stopPropagation(); alternarFavorita(id); }}
      className="absolute right-1.5 top-1.5 z-[1] flex h-8 w-8 items-center justify-center rounded-full bg-black/15 backdrop-blur-sm active:scale-90 transition-transform">
      <Heart className={cn("h-4 w-4", on ? "fill-white text-white" : "text-white/90")} strokeWidth={2.25} />
    </button>
  );
}

export type FiltroEditaveis = Familia | NonNullable<Modelo["colecao"]> | "todas" | "recentes" | "favoritas";

/** Grade dos modelos editáveis: por coleção, por família, recentes ou favoritas. Tocar abre o editor. */
export function GradeEditaveis({ filtro, onEscolher }: { filtro: FiltroEditaveis; onEscolher: (m: Modelo) => void }) {
  const prontas = useFontesFigurinhas();
  const pessoal = usePessoal();
  const porIds = (ids: string[]) => ids.map((id) => MODELOS.find((m) => m.id === id)).filter((m): m is Modelo => !!m);
  const ehColecao = COLECOES.some((c) => c.id === filtro);
  const grupos: { id: string; nome: string; itens: Modelo[] }[] =
    filtro === "recentes" ? [{ id: "rec", nome: "", itens: porIds(pessoal.recentes) }]
    : filtro === "favoritas" ? [{ id: "fav", nome: "", itens: porIds(pessoal.favoritas) }]
    : ehColecao ? [{ id: filtro, nome: "", itens: MODELOS.filter((m) => m.colecao === filtro) }]
    : filtro !== "todas" ? [{ id: filtro, nome: "", itens: MODELOS.filter((m) => m.familia === filtro) }]
    : [
      ...COLECOES.map((c) => ({ id: c.id, nome: c.nome, itens: MODELOS.filter((m) => m.colecao === c.id) })),
      ...FAMILIAS.map((f) => ({ id: f.id, nome: f.nome, itens: MODELOS.filter((m) => m.familia === f.id && !m.colecao) })),
    ];
  const vazio = grupos.every((g) => !g.itens.length);
  return (
    <>
      {vazio && (
        <p className="pt-10 px-6 text-center text-sm text-muted-foreground">
          {filtro === "favoritas" ? "Toca no coração de uma figurinha pra ela morar aqui." : "As figurinhas que você usar aparecem aqui."}
        </p>
      )}
      {grupos.filter((g) => g.itens.length).map((g) => (
        <section key={g.id} className="pt-4">
          {g.nome && <h3 className="font-display font-bold text-[0.9375rem] mb-2">{g.nome}</h3>}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {g.itens.map((m) => (
              <div key={m.id} className="relative">
                <button type="button" onClick={() => onEscolher(m)} aria-label={`Editar figurinha ${m.nome}`}
                  style={fundoFigurinha(m.id)}
                  className="relative w-full rounded-[20px] p-3 aspect-[4/3] flex items-center justify-center active:scale-95 transition-transform shadow-[inset_0_0_0_1px_rgba(255,255,255,.2)]">
                  <Miniatura m={m} prontas={prontas} />
                </button>
                <BotaoFavorita id={m.id} nome={m.nome} />
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="pt-5 text-[0.75rem] text-muted-foreground text-center">Toca num modelo, troca o texto e a cor, e copia.</p>
    </>
  );
}

/** Logo: subir, trocar, tirar e ligar/desligar. Usada no editor e no montador. */
export function OpcaoLogo({ marca, compacta }: { marca: Marca; compacta?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={cn("flex items-center gap-2.5 rounded-xl border bg-card px-3", compacta ? "py-2" : "py-2.5")}>
      <input ref={input} type="file" accept="image/png,image/webp,image/svg+xml,image/jpeg" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void marca.subirLogo(f).catch(() => toast.error("Não deu pra ler essa imagem.")); e.target.value = ""; }} />
      {marca.logoSrc ? (
        <>
          <span className="h-10 w-10 shrink-0 rounded-lg bg-[conic-gradient(#ddd_25%,#fff_0_50%,#ddd_0_75%,#fff_0)] bg-[length:10px_10px] flex items-center justify-center overflow-hidden">
            <img src={marca.logoSrc} alt="Sua logo" className="max-h-9 max-w-9 object-contain" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[0.8125rem] font-bold leading-tight">Incluir minha logo</p>
            <button type="button" className="text-[0.75rem] text-muted-foreground underline" onClick={() => input.current?.click()}>trocar</button>
            <span className="text-[0.75rem] text-muted-foreground"> · </span>
            <button type="button" className="text-[0.75rem] text-muted-foreground underline" onClick={marca.tirarLogo}>tirar</button>
          </div>
          <Switch checked={marca.usarLogo} onCheckedChange={marca.setUsarLogo} aria-label="Incluir minha logo" />
        </>
      ) : (
        <button type="button" onClick={() => input.current?.click()} className="flex flex-1 items-center gap-2.5 text-left">
          <span className="h-10 w-10 shrink-0 rounded-lg border-2 border-dashed flex items-center justify-center"><ImagePlus className="h-5 w-5 text-muted-foreground" /></span>
          <span className="min-w-0">
            <span className="block text-[0.8125rem] font-bold leading-tight">Pôr minha logo</span>
            <span className="block text-[0.75rem] text-muted-foreground">PNG com fundo transparente. Fica guardada neste aparelho.</span>
          </span>
        </button>
      )}
    </div>
  );
}

/** Bolinhas de cor: paletas fixas + a cor da marca (com seletor). */
/* Cores do editor (Walter, 27/12/2026: "melhore o editor de texto das figurinhas, a parte das
   cores q mostra"). Antes eram bolinhas cortadas na diagonal, difíceis de ler. Agora cada cor é uma
   amostra de verdade: "Aa" na cor do texto, a bolinha do destaque e o nome embaixo. */
function Cores({ paletaId, onPaleta, marca }: { paletaId: string; onPaleta: (id: string) => void; marca: Marca }) {
  // quase toda paleta tem texto branco: o fundo da amostra é a cor de destaque dela, senão ficam iguais
  const amostra = (p: { id: string; tinta: string; destaque: string }) => {
    if (p.id === "branco") return FUNDO_PREVIA;
    if (p.tinta !== "#FFFFFF" && p.tinta !== "#FBF3EC") return { background: "linear-gradient(150deg,#FBF8F4,#EEE7DE)" };
    return { background: `linear-gradient(150deg, ${p.destaque}, color-mix(in srgb, ${p.destaque} 78%, black))` };
  };
  const atual = paletaId === "marca" ? "Minha cor" : PALETAS.find((p) => p.id === paletaId)?.nome ?? "";
  return (
    <div>
      <p className="mb-1.5 text-[0.75rem] font-bold text-muted-foreground">Cor <span className="font-normal">· {atual}</span></p>
      <div className="-mx-4 flex gap-2.5 overflow-x-auto scrollbar-none px-4 pb-1" role="radiogroup" aria-label="Cor">
        {PALETAS.map((p) => {
          const on = paletaId === p.id;
          return (
            <button key={p.id} type="button" role="radio" aria-checked={on} aria-label={p.nome} onClick={() => onPaleta(p.id)}
              className="flex w-14 shrink-0 flex-col items-center gap-1">
              <span style={amostra(p)}
                className={cn("relative flex h-14 w-14 items-center justify-center rounded-2xl transition-all", on ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : "ring-1 ring-black/5")}>
                <span className="font-display text-[1.375rem] font-extrabold leading-none" style={{ color: p.tinta }}>Aa</span>
                <span className="absolute bottom-1.5 right-1.5 h-2.5 w-2.5 rounded-full ring-1 ring-white/70" style={{ background: p.id === "branco" || p.id === "preto" ? p.destaque : p.fundo }} />
              </span>
              <span className={cn("text-[0.6875rem] leading-none", on ? "font-bold text-foreground" : "text-muted-foreground")}>{p.nome}</span>
            </button>
          );
        })}
        <label className="flex w-14 shrink-0 cursor-pointer flex-col items-center gap-1">
          <span className={cn("relative flex h-14 w-14 items-center justify-center rounded-2xl transition-all", paletaId === "marca" ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : "ring-1 ring-black/5")}
            style={{ background: marca.cor }}>
            <Pipette className="h-5 w-5 text-white drop-shadow" />
            <input type="color" value={marca.cor} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Escolher a cor da minha marca"
              onChange={(e) => { marca.setCor(e.target.value); onPaleta("marca"); }} onClick={() => onPaleta("marca")} />
          </span>
          <span className={cn("text-[0.6875rem] leading-none", paletaId === "marca" ? "font-bold text-foreground" : "text-muted-foreground")}>Minha cor</span>
        </label>
      </div>
    </div>
  );
}

/** Janela de edição. `onAdicionar` troca o botão de copiar por "Pôr no story" (montador). */
/** O que o montador guarda de cada figurinha de texto, pra reabrir e editar depois. */
export interface Ajuste { valores: Valores; paletaId: string }

export function EditorFigurinha({ modelo, onFechar, onAdicionar, inicial, rotuloAdicionar = "Pôr no story", onUsada }: {
  modelo: Modelo | null; onFechar: () => void;
  onAdicionar?: (img: HTMLCanvasElement, id: string, ajuste: Ajuste) => void;
  /** reabrir uma figurinha já posta no story, com o texto e a cor dela */
  inicial?: Ajuste | null;
  rotuloAdicionar?: string;
  /** Walter, 31/12/2026: as figurinhas por nicho guardam as "usadas recentemente" por usuário; avisa quando copiou ou pôs no story */
  onUsada?: (id: string) => void;
}) {
  const prontas = useFontesFigurinhas();
  const marca = useMarca();
  const [valores, setValores] = useState<Valores>({});
  const [paletaId, setPaletaId] = useState("branco");
  const [ok, setOk] = useState(false);
  // Walter, 31/12/2026 (validação): a caixa da prévia entra na tela um instante depois do editor abrir (a janela é um
  // portal). Com ref comum, reabrir uma figurinha já posta no story com o mesmo texto deixava a prévia vazia até a pessoa
  // digitar, porque nada mais mudava pra redesenhar. Guardando a caixa em estado, a prévia desenha quando ela aparece.
  const [previa, setPrevia] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (modelo) { setValores(inicial?.valores ?? {}); setPaletaId(inicial?.paletaId ?? modelo.paleta ?? "branco"); setOk(false); setFundo("auto"); }
  }, [modelo]); // eslint-disable-line react-hooks/exhaustive-deps -- `inicial` só vale na abertura

  const paleta = acharPaleta(paletaId, marca.cor);
  // No montador a logo é uma peça separada do story: não vai embaixo de cada figurinha (senão repete).
  const logo = marca.usarLogo && !onAdicionar ? marca.logo : null;
  const claro = paleta.tinta !== "#FFFFFF" && paleta.tinta !== "#FBF3EC";
  // fundo da prévia: segue a cor do texto, mas a pessoa pode trocar pra ver como fica em foto clara ou escura
  const [fundo, setFundo] = useState<"auto" | "claro" | "escuro">("auto");
  const fundoEscuro = fundo === "auto" ? !claro : fundo === "escuro";

  // prévia redesenhada a cada mudança (desenho leve: escala 0.8)
  useEffect(() => {
    if (!modelo || !prontas || !previa) return;
    const id = requestAnimationFrame(() => {
      try {
        const c = renderizar(modelo, valores, paleta, { escala: 0.8, logo });
        c.className = "max-h-full max-w-full object-contain";
        c.style.maxHeight = "100%"; c.style.maxWidth = "100%";
        previa.replaceChildren(c);
      } catch (e) { console.warn("[figurinhas] prévia", e); }
    });
    return () => cancelAnimationFrame(id);
  }, [modelo, valores, paleta, logo, prontas, previa]);

  if (!modelo) return null;
  const editada = Object.keys(valores).length > 0 || paletaId !== (modelo.paleta ?? "branco") || !!logo;

  const copiar = async () => {
    try {
      const r = await copiarImagem(() => paraPng(renderizar(modelo, valores, paleta, { escala: 2.5, logo })), `figurinha-${modelo.id}.png`, modelo.nome);
      if (r === "cancelada") return;
      registrarCopia(modelo.id, editada);
      onUsada?.(modelo.id);
      setOk(true); window.setTimeout(() => setOk(false), 1600);
      if (r === "copiada") toast.success("Copiada, cola no story", { description: "No story, toca em Aa, segura na tela e escolhe Colar." });
      else if (r === "baixada") toast.success("Figurinha baixada", { description: "Esse aparelho não deixa copiar imagem. Usa o arquivo no story." });
    } catch (e) {
      console.error("[figurinhas]", e);
      toast.error("Não deu pra copiar. Tenta de novo.");
    }
  };

  return (
    <Dialog open={!!modelo} onOpenChange={(v) => { if (!v) onFechar(); }}>
      <DialogContent className="flex flex-col gap-0 p-0 max-w-lg h-[100dvh] sm:h-[90vh] w-full max-sm:rounded-none max-sm:border-0">
        <DialogHeader className="px-4 pt-4 pb-2 text-left space-y-0.5">
          <DialogTitle className="font-display text-lg">{modelo.nome}</DialogTitle>
          <DialogDescription className="text-[0.8125rem]">Troca o texto e a cor. O que você escreve aparece aqui na hora.</DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto px-4 pb-3 space-y-3">
          {/* prévia presa no topo: com o teclado aberto, a pessoa vê a figurinha mudando enquanto digita */}
          <div className="sticky top-0 z-[1] -mx-4 bg-background px-4 pb-1 pt-1">
            <div className="relative">
              <div ref={setPrevia} style={fundoEscuro ? FUNDO_PREVIA : undefined} className={cn("h-48 rounded-[22px] p-4 flex items-center justify-center",
                !fundoEscuro && "bg-gradient-to-br from-[#FBF8F4] to-[#EEE7DE]")}>
                {!prontas && <span className="text-sm text-muted-foreground">Carregando as letras…</span>}
              </div>
              <button type="button" onClick={() => setFundo(fundoEscuro ? "claro" : "escuro")}
                aria-label={fundoEscuro ? "Ver num fundo claro" : "Ver num fundo escuro"}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/20 text-white backdrop-blur-sm active:scale-90">
                {fundoEscuro ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <Cores paletaId={paletaId} onPaleta={setPaletaId} marca={marca} />
          {modelo.campos.map((c) => (
            <label key={c.id} className="block">
              <span className="flex items-baseline justify-between text-[0.75rem] font-bold text-muted-foreground">
                <span>{c.rotulo}{c.opcional ? " (pode ficar vazio)" : ""}</span>
                <span className="font-normal tabular-nums">{(valores[c.id] ?? c.padrao).length}/{c.max}</span>
              </span>
              <Input value={valores[c.id] ?? c.padrao} placeholder={c.opcional ? "" : c.padrao} maxLength={c.max} className="mt-1 h-11 text-base"
                onChange={(e) => setValores((v) => ({ ...v, [c.id]: e.target.value }))} />
            </label>
          ))}
          {!onAdicionar && <OpcaoLogo marca={marca} />}
        </div>
        <div className="border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {onAdicionar ? (
            <Button type="button" className="w-full h-12 rounded-full text-base font-bold" disabled={!prontas}
              onClick={() => { onAdicionar(renderizar(modelo, valores, paleta, { escala: 2.5 }), modelo.id, { valores, paletaId }); onUsada?.(modelo.id); onFechar(); }}>
              <Plus className="h-5 w-5 mr-1.5" /> {rotuloAdicionar}
            </Button>
          ) : (
            <Button type="button" className="w-full h-12 rounded-full text-base font-bold" disabled={!prontas} onClick={copiar}>
              {ok ? <><Check className="h-5 w-5 mr-1.5" strokeWidth={3} /> Copiada</> : "Copiar figurinha"}
            </Button>
          )}
          {!onAdicionar && marca.logoSrc && !marca.usarLogo && (
            <button type="button" className="mt-2 w-full text-center text-[0.75rem] text-muted-foreground" onClick={() => marca.setUsarLogo(true)}>
              Sua logo está desligada. Toca pra incluir.
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Bolinhas de cor das prontas, usadas na galeria e no montador. */
export function LinhaCores({ valor, onChange, escuro }: { valor: string | null; onChange: (c: string | null) => void; escuro?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2 overflow-x-auto py-1 [scrollbar-width:none]", escuro ? "px-1" : "-mx-4 px-4")} role="radiogroup" aria-label="Cor da figurinha">
      {!escuro && <span className="shrink-0 text-[0.75rem] font-bold text-muted-foreground">Cor</span>}
      {CORES_FIGURINHA.map((c) => {
        const ativo = valor === c.cor;
        return (
          <button key={c.id} type="button" role="radio" aria-checked={ativo} aria-label={c.nome} onClick={() => onChange(c.cor)}
            className={cn("relative h-8 w-8 shrink-0 rounded-full border-2 transition-transform active:scale-90",
              escuro ? "border-white" : "border-foreground/15", ativo && (escuro ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-black/40" : "ring-2 ring-foreground ring-offset-2 ring-offset-background"))}
            style={c.cor ? { background: c.cor } : { background: "conic-gradient(#FF5FA2, #F2C230, #2F8F5B, #2F6FE0, #9B6BE8, #FF5FA2)" }}>
            {!c.cor && <span className="absolute inset-[5px] rounded-full bg-white text-[0.5625rem] font-black leading-[14px] text-black">A</span>}
          </button>
        );
      })}
    </div>
  );
}
