/* FIGURINHAS PRA COLAR NOS STORIES (Walter, 24/12/2026: "a pessoa vai
   postar um story, abre o Cria, vê uma galeria de figurinhas, toca numa e ela
   vai pra área de transferência como imagem PNG transparente").

   Por que é uma galeria própria e não as figurinhas do editor: no código não
   há figurinha decorativa pra reaproveitar. As "figurinhas" dos stories
   (enquete, caixinha, link) são guias do que a social mídia vai pôr no
   Instagram, e os selos de /stickers são da marca Cria, que não vai no story
   do cliente. As daqui são próprias, desenhadas em scripts/figurinhas/gerar.mjs
   e servidas como PNG estático em /figurinhas: sem tabela e sem bucket.

   Copiar: navigator.clipboard.write com ClipboardItem. O Instagram do iPhone
   aceita colar imagem no story. Sem suporte (ou se o aparelho recusar), cai
   no plano B: folha de compartilhar (tem "Copiar" e "Salvar imagem") ou
   download, pelo salvarArquivo, que também cobre o app de loja.

   Filtros (Walter, 24/12/2026): primeiro o estilo (minimalista, doutoras,
   sério, moderno, criativo, chamativo), depois o tema (rotina, sair, setas...).
   A célula tem fundo escuro de foto porque metade do kit é tinta branca. */
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, ImagePlus, Sticker } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { copiarImagem, fundoFigurinha, recolorir, registrarCopia, usePessoal, useRecolorida, type Resultado } from "./figurinhasApoio";
import { BotaoFavorita, Chips, EditorFigurinha, GradeEditaveis, LinhaCores, type FiltroEditaveis } from "./FigurinhaEditavel";
import { FiltrosNicho, GradeNicho, copiarPintada, useGavetaNichos, useNichoDoPerfil } from "./FigurinhasPorNicho";
import type { Ficha } from "@/modules/figurinhas/nichos/catalogo";
import { MontarStory, aquecerCamera } from "./MontarStory";
import { COLECOES, FAMILIAS, type Modelo } from "@/modules/figurinhas/nucleo";
import {
  CATEGORIAS_FIGURINHA, ESTILOS_FIGURINHA, FIGURINHAS, urlFigurinha,
  type CategoriaFigurinha, type EstiloFigurinha, type Figurinha, type GeneroFigurinha,
} from "@/lib/figurinhas";

/** Copia a figurinha pronta como PNG; sem área de transferência de imagem, compartilha ou baixa. */
export async function copiarFigurinha(fig: Pick<Figurinha, "id" | "nome">, cor: string | null = null): Promise<Resultado> {
  const url = urlFigurinha(fig.id);
  const r = await copiarImagem(() => (cor ? recolorir(url, cor) : Promise.resolve(url)).then((u) => fetch(u)).then((resp) => {
    if (!resp.ok) throw new Error(`figurinha ${resp.status}`);
    return resp.blob();
  }).then((bl) => (bl.type === "image/png" ? bl : new Blob([bl], { type: "image/png" }))), `figurinha-${fig.id}.png`, fig.nome);
  if (r !== "cancelada") registrarCopia(fig.id);
  return r;
}

/* Estado e ação da galeria, iguais na janela (stories) e na página solta (menu e início). */
type Pessoal = "recentes" | "favoritas";

function useGaleria() {
  const [estilo, setEstilo] = useState<EstiloFigurinha | "todos" | Pessoal>("todos");
  const [categoria, setCategoria] = useState<CategoriaFigurinha | "todas">("todas");
  // Walter, 24/12/2026: "versao masculina e feminina... pra nao ficar com tudo pro
  // feminino". Quem é "Ele" não vê "obrigada"; a escolha fica guardada no aparelho.
  const [genero, setGeneroBruto] = useState<GeneroFigurinha | "todos">(() => {
    try { const v = localStorage.getItem("cria:figurinhas:genero"); return v === "f" || v === "m" ? v : "todos"; } catch { return "todos"; }
  });
  const setGenero = (v: GeneroFigurinha | "todos") => {
    setGeneroBruto(v);
    try { localStorage.setItem("cria:figurinhas:genero", v); } catch { /* modo privado: só não lembra */ }
  };
  // Walter, 26/12/2026: além das prontas, figurinhas com o texto da pessoa e o montador de story.
  // "?abrir=montar" (atalho do Início, 27/12/2026) já abre no montador; "?abrir=texto", nas de texto.
  // Walter, 31/12/2026: terceira coleção, "Por nicho" (figurinhas do ofício da pessoa); "?abrir=nicho" já abre nela.
  const [kit, setKit] = useState<"prontas" | "texto" | "nicho" | "montar">(() => {
    const a = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("abrir");
    return a === "montar" || a === "texto" || a === "nicho" ? a : "prontas";
  });
  const nichos = useGavetaNichos(useNichoDoPerfil());
  const [corNicho, setCorNicho] = useState(false);
  const [familia, setFamilia] = useState<FiltroEditaveis>("todas");
  const pessoal = usePessoal();
  const [modelo, setModelo] = useState<Modelo | null>(null);
  const [copiada, setCopiada] = useState<string | null>(null);
  // cor escolhida pras prontas (null = original); vale pra prévia e pra cópia
  const [cor, setCor] = useState<string | null>(null);
  const timer = useRef<number>();

  const grupos = useMemo(() => {
    // Recentes e favoritas (Walter, 27/12/2026): na ordem de uso, sem tema nem estilo.
    if (estilo === "recentes" || estilo === "favoritas") {
      const itens = pessoal[estilo].map((id) => FIGURINHAS.find((f) => f.id === id)).filter((f): f is Figurinha => !!f);
      return itens.length ? [{ id: estilo, nome: "", itens }] : [];
    }
    const porTema = CATEGORIAS_FIGURINHA
      .filter((c) => categoria === "todas" || c.id === categoria)
      .map((c) => ({ id: c.id as string, nome: c.nome, itens: FIGURINHAS.filter((f) => f.categoria === c.id && (estilo === "todos" || f.estilo === estilo) && (genero === "todos" || !f.genero || f.genero === genero)) }))
      .filter((c) => c.itens.length > 0);
    // Com um estilo escolhido o kit é pequeno: grade única (na ordem dos temas), sem título por tema.
    if (estilo !== "todos" && categoria === "todas") return porTema.length ? [{ id: "estilo", nome: "", itens: porTema.flatMap((c) => c.itens) }] : [];
    return porTema;
  }, [categoria, estilo, genero, pessoal]);

  // Walter, 31/12/2026: a figurinha pintada do nicho copia direto, igual às prontas (não abre editor: não tem texto nem cor pra trocar)
  const tocar = async (fig: Pick<Figurinha, "id" | "nome">, pintada?: Ficha) => {
    try {
      // Walter, 31/12/2026: a cópia respeita o interruptor "Borda branca" da gaveta
      const r = pintada ? await copiarPintada(pintada, nichos.api.prefs.borda) : await copiarFigurinha(fig, cor);
      if (pintada && r !== "cancelada") nichos.api.usar(pintada.id);
      if (r === "copiada") {
        toast.success("Copiada, cola no story", { description: "No story, toca em Aa, segura na tela e escolhe Colar." });
      } else if (r === "baixada") {
        toast.success("Figurinha baixada", { description: "Esse aparelho não deixa copiar imagem. Usa o arquivo no story." });
      }
      if (r === "copiada" || r === "compartilhada" || r === "baixada") {
        setCopiada(fig.id);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopiada(null), 1600);
      }
    } catch (e) {
      console.error("[figurinhas]", e);
      toast.error("Não deu pra copiar essa figurinha. Tenta de novo.");
    }
  };

  return { estilo, setEstilo, categoria, setCategoria, genero, setGenero, grupos, tocar, copiada, kit, setKit, familia, setFamilia, modelo, setModelo, cor, setCor, nichos, corNicho, setCorNicho };
}

type Galeria = ReturnType<typeof useGaleria>;

const GENEROS: { id: GeneroFigurinha | "todos"; nome: string }[] = [{ id: "todos", nome: "Todos" }, { id: "f", nome: "Ela" }, { id: "m", nome: "Ele" }];

const PESSOAIS: { id: Pessoal; nome: string }[] = [{ id: "recentes", nome: "Recentes" }, { id: "favoritas", nome: "Favoritas" }];

const KITS: { id: "prontas" | "texto" | "nicho"; nome: string }[] = [{ id: "prontas", nome: "Prontas" }, { id: "texto", nome: "Com seu texto" }, { id: "nicho", nome: "Por nicho" }];

/* Filtros enxutos (Walter, 27/12/2026: os quatro andares de filtro empurravam a grade e
   sumiam atrás do topo no app). Agora: as duas coleções num seletor só, uma linha de
   estilo e uma linha de tema que termina no Ela/Ele. Montar story virou o botão de cima. */
function Filtros({ g }: { g: Galeria }) {
  if (g.kit === "montar") return (
    <button type="button" onClick={() => g.setKit("prontas")}
      className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-3.5 text-[0.8125rem] font-bold active:scale-95">
      <ArrowLeft className="h-4 w-4" /> Voltar pras figurinhas
    </button>
  );
  return (
    <>
      {/* 44px de altura: com três coleções o alvo de 32px ficava apertado pro dedo (Walter, 31/12/2026) */}
      <div role="tablist" aria-label="Coleção" className="mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1">
        {KITS.map((k) => (
          <button key={k.id} type="button" role="tab" aria-selected={g.kit === k.id} onClick={() => g.setKit(k.id)}
            className={cn("h-11 rounded-xl px-1 text-[0.8125rem] font-bold leading-tight transition-colors", g.kit === k.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>
            {k.nome}
          </button>
        ))}
      </div>
      {g.kit === "nicho" ? <FiltrosNicho g={g.nichos} /> : g.kit === "texto" ? (
        <Chips<FiltroEditaveis> rotulo="Tipo" valor={g.familia} onChange={g.setFamilia}
          opcoes={[{ id: "todas" as const, nome: "Todos" }, ...PESSOAIS, ...COLECOES, ...FAMILIAS]} />
      ) : (
        <>
          <Chips<EstiloFigurinha | "todos" | Pessoal> rotulo="Estilo" valor={g.estilo} onChange={g.setEstilo} opcoes={[{ id: "todos" as const, nome: "Todos os estilos" }, ...PESSOAIS, ...ESTILOS_FIGURINHA]} />
          <Chips<CategoriaFigurinha | "todas"> rotulo="Tema" valor={g.categoria} onChange={g.setCategoria} opcoes={[{ id: "todas" as const, nome: "Todos os temas" }, ...CATEGORIAS_FIGURINHA]}
            depois={<>
              <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />
              {GENEROS.map((o) => (
                <button key={o.id} type="button" aria-pressed={g.genero === o.id} onClick={() => g.setGenero(o.id)}
                  className={cn("h-7 shrink-0 rounded-full border px-3 text-[0.8125rem] font-bold", g.genero === o.id ? "bg-foreground text-background border-foreground" : "bg-card")}>
                  {o.nome}
                </button>
              ))}
            </>} />
          <LinhaCores valor={g.cor} onChange={g.setCor} />
        </>
      )}
    </>
  );
}

function ImgFigurinha({ id, nome, w, h, cor }: { id: string; nome: string; w: number; h: number; cor: string | null }) {
  const src = useRecolorida(urlFigurinha(id), cor);
  return <img src={src} alt={nome} width={w} height={h} loading="lazy" draggable={false}
    className="absolute inset-0 m-auto h-[80%] w-[80%] object-contain select-none pointer-events-none" />;
}

/** Montar story bem à vista (Walter, 27/12/2026: "ta mal visado... poderia ficar mais visivel em cima"). */
export function BotaoMontar({ g, className }: { g: Galeria; className?: string }) {
  if (g.kit === "montar") return null;
  return (
    <button type="button" onPointerDown={aquecerCamera} onClick={() => { aquecerCamera(); g.setKit("montar"); }}
      className={cn("flex w-full items-center gap-3 rounded-[22px] bg-gradient-to-r from-primary to-pink-400 px-3.5 py-3 text-left text-white shadow-sm active:scale-[.98] transition-transform", className)}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20"><ImagePlus className="h-5 w-5" strokeWidth={2} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[0.9375rem] font-extrabold leading-tight">Montar story com a sua foto</span>
        <span className="block text-[0.75rem] text-white/85">foto, figurinhas e salva pronto</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0" />
    </button>
  );
}

function Grade({ g }: { g: Galeria }) {
  if (g.kit === "montar") return <MontarStory onFechar={() => g.setKit("prontas")} />;
  if (g.kit === "nicho") return (
    <>
      <GradeNicho g={g.nichos} onEscolher={(m, minhaCor) => { g.setCorNicho(minhaCor); g.setModelo(m); }} onPintada={(f) => void g.tocar(f, f)} />
      <EditorFigurinha modelo={g.modelo} onFechar={() => g.setModelo(null)} onUsada={g.nichos.api.usar}
        inicial={g.corNicho ? { valores: {}, paletaId: "marca" } : null} />
    </>
  );
  if (g.kit === "texto") return (
    <>
      <GradeEditaveis filtro={g.familia} onEscolher={g.setModelo} />
      <EditorFigurinha modelo={g.modelo} onFechar={() => g.setModelo(null)} />
    </>
  );
  return (
    <>
      {g.grupos.length === 0 && (
        <p className="pt-10 px-6 text-center text-sm text-muted-foreground">
          {g.estilo === "favoritas" ? "Toca no coração de uma figurinha pra ela morar aqui."
            : g.estilo === "recentes" ? "As figurinhas que você copiar aparecem aqui."
            : "Nenhuma figurinha desse estilo nesse tema. Troca o tema."}
        </p>
      )}
      {g.grupos.map((grupo) => (
        <section key={grupo.id} className="pt-4">
          {grupo.nome && g.categoria === "todas" && <h3 className="font-display font-bold text-[0.9375rem] mb-2">{grupo.nome}</h3>}
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2 grid-flow-row-dense">
            {grupo.itens.map((f) => (
              <div key={f.id} className={cn("relative", f.w / f.h > 2.1 && "col-span-2")}>
              <button type="button" onClick={() => g.tocar(f)} aria-label={`Copiar figurinha ${f.nome}`} style={fundoFigurinha(f.id)}
                className={cn("group relative w-full overflow-hidden rounded-[20px] active:scale-95 transition-transform shadow-[inset_0_0_0_1px_rgba(255,255,255,.2)]",
                  // as bem compridas (etiqueta, frase de uma linha) ocupam duas colunas pra não sumirem
                  f.w / f.h > 2.1 ? "aspect-[2/1]" : "aspect-square")}>
                {/* Imagem solta no quadro (Walter, 27/12/2026: "olha como ta zoado"): a seta em pé
                    tinha altura própria e esticava a célula, abrindo buracos na grade. */}
                <ImgFigurinha id={f.id} nome={f.nome} w={f.w} h={f.h} cor={g.cor} />
                {g.copiada === f.id && (
                  <span className="absolute inset-0 rounded-2xl bg-emerald-600/85 text-white flex flex-col items-center justify-center gap-0.5 text-[0.75rem] font-bold">
                    <Check className="h-6 w-6" strokeWidth={3} /> Copiada
                  </span>
                )}
              </button>
              <BotaoFavorita id={f.id} nome={f.nome} />
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="pt-5 text-[0.75rem] text-muted-foreground text-center">Figurinhas desenhadas pelo Cria, livres pra usar nos seus stories e nos dos clientes.</p>
    </>
  );
}

export function FigurinhasParaColar({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const g = useGaleria();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* No celular a janela ocupa a tela toda: a galeria é a tarefa inteira nesse momento. */}
      <DialogContent className="flex flex-col gap-0 p-0 max-w-lg h-[100dvh] sm:h-[85vh] w-full max-sm:rounded-none max-sm:border-0">
        <DialogHeader className="px-4 pt-4 pb-3 text-left space-y-1 border-b">
          <DialogTitle className="font-display text-xl">Figurinhas pra colar</DialogTitle>
          <DialogDescription className="text-[0.8125rem]">Toca numa e ela vai copiada. No story, toca em Aa, segura e escolhe Colar.</DialogDescription>
          <Filtros g={g} />
        </DialogHeader>
        <div className="flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <BotaoMontar g={g} className="mt-3" />
          <Grade g={g} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A galeria na própria tela (página /app/figurinhas), com os filtros presos no topo ao rolar. */
export function GaleriaFigurinhas() {
  const g = useGaleria();
  return (
    <div>
      <BotaoMontar g={g} className="mb-1" />
      {/* No celular o topo do app (logo e avatar, 56px) fica grudado em cima: os filtros param
          logo abaixo dele, senão somem por trás. No computador não tem esse topo. */}
      <div className="sticky top-[calc(var(--topo-app)+57px)] md:top-0 z-10 -mx-4 px-4 pb-2.5 bg-background/95 backdrop-blur border-b md:mx-0 md:px-0">
        <Filtros g={g} />
      </div>
      <Grade g={g} />
    </div>
  );
}

/** Botão pronto pras telas de stories: abre a galeria. */
export function BotaoFigurinhas({ className, rotulo = "Figurinhas" }: { className?: string; rotulo?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      {/* Walter, 24/12/2026: "ficou meio apagado". Agora cheio, no degradê das ferramentas do Mundo CRIA. */}
      <Button type="button" size="sm" onClick={() => setAberto(true)}
        className={cn("rounded-full border-0 text-white shadow-sm bg-gradient-to-r from-primary to-pink-400 hover:opacity-90", className)}>
        <Sticker className="h-4 w-4 mr-1.5" strokeWidth={2.25} /> {rotulo}
      </Button>
      <FigurinhasParaColar open={aberto} onOpenChange={setAberto} />
    </>
  );
}
