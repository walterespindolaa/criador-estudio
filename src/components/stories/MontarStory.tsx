/* MONTAR STORY (Walter, 26/12/2026: "a pessoa pode subir a foto, colocar todas
   figurinhas como quiser e ai em um botao ela copia todas no mesmo lugar").
   Limite do Instagram: a área de transferência guarda uma imagem só e o story
   cola cada figurinha no meio da tela. Então são duas saídas:
   1) "Salvar story pronto": foto + figurinhas numa imagem 1080x1920, igual ao
      que foi montado (no Instagram as figurinhas não se mexem mais);
   2) "Copiar só as figurinhas": todas numa camada transparente do tamanho da
      tela; cola de uma vez e a pessoa estica pra encaixar na foto.
   A foto não sai do aparelho: é desenhada aqui e não vai pra servidor. */
import { useEffect, useRef, useState } from "react";
import { Copy, CopyPlus, Download, ImagePlus, Layers, Pencil, Plus, RotateCw, Sticker, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FIGURINHAS, urlFigurinha } from "@/lib/figurinhas";
import { acharModelo, paraPng, type Modelo } from "@/modules/figurinhas/nucleo";
import { EditorFigurinha, GradeEditaveis, OpcaoLogo, useMarca, type Ajuste } from "./FigurinhaEditavel";
import { carregarImagem, copiarImagem, entregarImagem, registrarCopia } from "./figurinhasApoio";

const STORY_W = 1080, STORY_H = 1920;

interface Item {
  uid: string;
  src: string;
  /** proporção altura/largura da imagem */
  razao: number;
  /** centro, em fração do palco */
  x: number;
  y: number;
  /** largura em fração do palco */
  larg: number;
  /** giro em graus */
  rot: number;
  /** figurinha de texto: modelo e ajuste, pra reabrir no editor */
  texto?: { modeloId: string } & Ajuste;
}

/* Walter, 27/12/2026 (revisão): trocar de aba apagava o story montado. A montagem fica
   guardada aqui enquanto o app estiver aberto (a foto é um blob: local, nunca sobe). */
const memoria: { foto: string | null; itens: Item[] } = { foto: null, itens: [] };

let seq = 0;
const novoUid = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;

function desenharCapa(g: CanvasRenderingContext2D, img: HTMLImageElement) {
  const k = Math.max(STORY_W / img.width, STORY_H / img.height);
  const w = img.width * k, h = img.height * k;
  g.drawImage(img, (STORY_W - w) / 2, (STORY_H - h) / 2, w, h);
}

async function desenharStory(itens: Item[], foto: string | null): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = STORY_W; c.height = STORY_H;
  const g = c.getContext("2d")!;
  if (foto) desenharCapa(g, await carregarImagem(foto));
  for (const it of itens) {
    const img = await carregarImagem(it.src);
    const w = it.larg * STORY_W, h = w * it.razao;
    g.save();
    g.translate(it.x * STORY_W, it.y * STORY_H);
    g.rotate((it.rot * Math.PI) / 180);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.restore();
  }
  return c;
}

export function MontarStory() {
  const marca = useMarca();
  const [foto, setFotoBruta] = useState<string | null>(memoria.foto);
  const [itens, setItens] = useState<Item[]>(memoria.itens);
  const [sel, setSel] = useState<string | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const [aba, setAba] = useState<"prontas" | "texto">("texto");
  const [modelo, setModelo] = useState<Modelo | null>(null);
  // figurinha de texto reaberta pra editar (uid do item no palco)
  const [editando, setEditando] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const palco = useRef<HTMLDivElement>(null);
  const inputFoto = useRef<HTMLInputElement>(null);
  // dedos na tela, por figurinha: um dedo arrasta, dois dedos aumentam e giram
  const toques = useRef(new Map<number, { x: number; y: number }>());
  const inicio = useRef<{ item: Item; dist: number; ang: number; cx: number; cy: number } | null>(null);

  useEffect(() => { memoria.itens = itens; }, [itens]);
  // a foto antiga só é liberada quando troca (não ao sair da aba: a montagem fica guardada)
  const setFoto = (nova: string) => {
    if (memoria.foto?.startsWith("blob:")) URL.revokeObjectURL(memoria.foto);
    memoria.foto = nova; setFotoBruta(nova);
  };

  const atual = itens.find((i) => i.uid === sel) ?? null;
  const mudar = (uid: string, p: Partial<Item>) => setItens((v) => v.map((i) => (i.uid === uid ? { ...i, ...p } : i)));

  const adicionar = (src: string, razao: number, larg = 0.42, texto?: Item["texto"]) => {
    const it: Item = { uid: novoUid(), src, razao, x: 0.5, y: 0.42 + (itens.length % 4) * 0.06, larg, rot: 0, texto };
    setItens((v) => [...v, it]);
    setSel(it.uid);
  };

  const duplicar = (it: Item) => {
    const copia = { ...it, uid: novoUid(), x: Math.min(0.92, it.x + 0.06), y: Math.min(0.92, it.y + 0.05) };
    setItens((v) => [...v, copia]); setSel(copia.uid);
  };

  const adicionarPronta = async (id: string) => {
    const img = await carregarImagem(urlFigurinha(id));
    adicionar(urlFigurinha(id), img.height / img.width, img.width / img.height > 2.1 ? 0.6 : 0.36);
    setEscolhendo(false);
  };

  const adicionarLogo = () => {
    if (!marca.logo || !marca.logoSrc) return;
    adicionar(marca.logoSrc, marca.logo.height / marca.logo.width, 0.28);
  };

  /* ── gestos ─────────────────────────────────────────────── */
  const pontoNoPalco = (e: React.PointerEvent) => {
    const r = palco.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, r };
  };

  const baixar = (e: React.PointerEvent, it: Item) => {
    e.stopPropagation();
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    // a tocada vai pra frente das outras
    setSel(it.uid);
    setItens((v) => [...v.filter((i) => i.uid !== it.uid), it]);
    const p = pontoNoPalco(e);
    toques.current.set(e.pointerId, { x: p.x, y: p.y });
    recomecar(it, p.r);
  };

  const recomecar = (it: Item, r: DOMRect) => {
    const pts = [...toques.current.values()];
    if (pts.length >= 2) {
      const [a, b] = pts as [{ x: number; y: number }, { x: number; y: number }];
      const dx = (b.x - a.x) * r.width, dy = (b.y - a.y) * r.height;
      inicio.current = { item: it, dist: Math.hypot(dx, dy), ang: Math.atan2(dy, dx), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    } else if (pts.length === 1) {
      const a = pts[0]!;
      inicio.current = { item: it, dist: 0, ang: 0, cx: a.x, cy: a.y };
    }
  };

  const mover = (e: React.PointerEvent, uid: string) => {
    if (!toques.current.has(e.pointerId) || !inicio.current) return;
    const p = pontoNoPalco(e);
    toques.current.set(e.pointerId, { x: p.x, y: p.y });
    const ini = inicio.current, pts = [...toques.current.values()];
    if (pts.length >= 2 && ini.dist > 0) {
      const [a, b] = pts as [{ x: number; y: number }, { x: number; y: number }];
      const dx = (b.x - a.x) * p.r.width, dy = (b.y - a.y) * p.r.height;
      const k = Math.hypot(dx, dy) / ini.dist, giro = ((Math.atan2(dy, dx) - ini.ang) * 180) / Math.PI;
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      mudar(uid, { larg: Math.min(1.6, Math.max(0.06, ini.item.larg * k)), rot: ini.item.rot + giro, x: ini.item.x + (cx - ini.cx), y: ini.item.y + (cy - ini.cy) });
    } else if (pts.length === 1) {
      mudar(uid, { x: ini.item.x + (p.x - ini.cx), y: ini.item.y + (p.y - ini.cy) });
    }
  };

  const soltar = (e: React.PointerEvent, uid: string) => {
    toques.current.delete(e.pointerId);
    const it = itens.find((i) => i.uid === uid);
    if (it && palco.current) recomecar(it, palco.current.getBoundingClientRect());
    if (!toques.current.size) inicio.current = null;
  };

  /* ── saídas ─────────────────────────────────────────────── */
  const salvarPronto = async () => {
    if (!foto) { toast.message("Escolhe a foto do story primeiro."); return; }
    setOcupado(true);
    try {
      const blob = await paraPng(await desenharStory(itens, foto));
      const r = await entregarImagem(blob, "story-cria.png", "Story montado no Cria");
      if (r !== "cancelada") { registrarCopia("story-pronto", true); toast.success("Story salvo", { description: "No Instagram, escolhe essa imagem da galeria." }); }
    } catch (e) { console.error("[montar story]", e); toast.error("Não deu pra salvar. Tenta de novo."); }
    finally { setOcupado(false); }
  };

  const copiarCamada = async () => {
    if (!itens.length || ocupado) return;
    setOcupado(true);
    try {
      const r = await copiarImagem(async () => paraPng(await desenharStory(itens, null)), "figurinhas-cria.png", "Figurinhas do story");
      if (r === "cancelada") return;
      registrarCopia("story-camada", true);
      if (r === "copiada") toast.success("Todas copiadas juntas", { description: "No story, toca em Aa, segura e escolhe Colar. Depois estica com dois dedos até cobrir a tela." });
      else if (r === "baixada") toast.success("Figurinhas baixadas juntas", { description: "Esse aparelho não deixa copiar imagem. Usa o arquivo no story." });
    } catch (e) { console.error("[montar story]", e); toast.error("Não deu pra copiar. Tenta de novo."); }
    finally { setOcupado(false); }
  };

  return (
    <div className="pt-4 pb-2 space-y-3">
      <input ref={inputFoto} type="file" accept="image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) setFoto(URL.createObjectURL(f)); e.target.value = ""; }} />

      <div className="mx-auto w-full max-w-[340px]">
        <div ref={palco}
          onPointerDown={(e) => {
            // segundo dedo fora da figurinha selecionada ainda vale pra aumentar e girar
            if (atual && toques.current.size === 1) {
              try { palco.current?.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
              const p = pontoNoPalco(e);
              toques.current.set(e.pointerId, { x: p.x, y: p.y });
              recomecar(atual, p.r);
              return;
            }
            setSel(null);
          }}
          onPointerMove={(e) => { if (atual) mover(e, atual.uid); }}
          onPointerUp={(e) => { if (atual && toques.current.has(e.pointerId)) soltar(e, atual.uid); }}
          onPointerCancel={(e) => { if (atual && toques.current.has(e.pointerId)) soltar(e, atual.uid); }}
          className="relative w-full aspect-[9/16] overflow-hidden rounded-3xl bg-gradient-to-br from-stone-500 to-stone-800 touch-none select-none shadow-md">
          {foto ? <img src={foto} alt="" className="absolute inset-0 h-full w-full object-cover pointer-events-none" draggable={false} />
            : (
              <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => inputFoto.current?.click()}
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/90">
                <ImagePlus className="h-9 w-9" />
                <span className="font-bold">Escolher a foto do story</span>
                <span className="text-[0.75rem] text-white/70">ela fica só no seu aparelho</span>
              </button>
            )}
          {itens.map((it) => (
            <img key={it.uid} src={it.src} alt="" draggable={false}
              onPointerDown={(e) => baixar(e, it)} onPointerMove={(e) => { e.stopPropagation(); mover(e, it.uid); }}
              onPointerUp={(e) => { e.stopPropagation(); soltar(e, it.uid); }} onPointerCancel={(e) => { e.stopPropagation(); soltar(e, it.uid); }}
              className={cn("absolute touch-none cursor-grab", sel === it.uid && "outline outline-2 outline-dashed outline-white/90 outline-offset-4")}
              style={{ left: `${it.x * 100}%`, top: `${it.y * 100}%`, width: `${it.larg * 100}%`, transform: `translate(-50%, -50%) rotate(${it.rot}deg)` }} />
          ))}
        </div>
      </div>

      {atual ? (
        <div className="mx-auto max-w-[340px] rounded-2xl border bg-card p-3 space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-[0.75rem] font-bold w-14 text-muted-foreground">Tamanho</span>
            <Slider value={[atual.larg * 100]} min={6} max={160} step={1} onValueChange={([v]) => mudar(atual.uid, { larg: (v ?? 40) / 100 })} />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[0.75rem] font-bold w-14 text-muted-foreground">Girar</span>
            <Slider value={[atual.rot]} min={-180} max={180} step={1} onValueChange={([v]) => mudar(atual.uid, { rot: v ?? 0 })} />
            <button type="button" aria-label="Endireitar" onClick={() => mudar(atual.uid, { rot: 0 })} className="h-8 w-8 shrink-0 rounded-full border flex items-center justify-center"><RotateCw className="h-4 w-4" /></button>
          </div>
          <div className={cn("grid gap-2", atual.texto ? "grid-cols-3" : "grid-cols-2")}>
            {atual.texto && (
              <Button type="button" variant="outline" size="sm" className="rounded-full"
                onClick={() => { const m = acharModelo(atual.texto!.modeloId); if (m) { setEditando(atual.uid); setModelo(m); } }}>
                <Pencil className="h-4 w-4 mr-1" /> Texto
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => duplicar(atual)}>
              <CopyPlus className="h-4 w-4 mr-1" /> Duplicar
            </Button>
            <Button type="button" variant="outline" size="sm" className="rounded-full text-destructive" onClick={() => { setItens((v) => v.filter((i) => i.uid !== atual.uid)); setSel(null); }}>
              <Trash2 className="h-4 w-4 mr-1" /> Tirar
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-center text-[0.75rem] text-muted-foreground">Arrasta com um dedo. Com dois, aumenta e gira.</p>
      )}

      <div className="mx-auto max-w-[340px] grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="rounded-full" onClick={() => setEscolhendo(true)}><Sticker className="h-4 w-4 mr-1.5" /> Figurinha</Button>
        <Button type="button" variant="outline" className="rounded-full" onClick={() => inputFoto.current?.click()}><ImagePlus className="h-4 w-4 mr-1.5" /> {foto ? "Trocar foto" : "Foto"}</Button>
      </div>
      <div className="mx-auto max-w-[340px]">
        {marca.logoSrc
          ? <Button type="button" variant="outline" className="w-full rounded-full" onClick={adicionarLogo}><Plus className="h-4 w-4 mr-1.5" /> Pôr minha logo no story</Button>
          : <OpcaoLogo marca={marca} compacta />}
      </div>

      <div className="mx-auto max-w-[340px] space-y-2 pt-1">
        <Button type="button" className="w-full h-12 rounded-full text-base font-bold" disabled={!foto || ocupado} onClick={salvarPronto}>
          <Download className="h-5 w-5 mr-1.5" /> Salvar story pronto
        </Button>
        <Button type="button" variant="secondary" className="w-full rounded-full" disabled={!itens.length || ocupado} onClick={copiarCamada}>
          <Copy className="h-4 w-4 mr-1.5" /> Copiar só as figurinhas, juntas
        </Button>
        <p className="text-[0.75rem] text-muted-foreground text-center leading-snug">
          <Layers className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />
          O Instagram cola uma imagem por vez. "Salvar story pronto" mantém tudo no lugar; "copiar juntas" cola de uma vez, aí você estica pra encaixar.
        </p>
      </div>

      <Dialog open={escolhendo} onOpenChange={setEscolhendo}>
        <DialogContent className="flex flex-col gap-0 p-0 max-w-lg h-[100dvh] sm:h-[85vh] w-full max-sm:rounded-none max-sm:border-0">
          <DialogHeader className="px-4 pt-4 pb-2 text-left space-y-1 border-b">
            <DialogTitle className="font-display text-lg">Pôr figurinha no story</DialogTitle>
            <DialogDescription className="text-[0.8125rem]">Escolhe uma pronta ou uma com o seu texto.</DialogDescription>
            <div className="flex gap-1.5 pt-1">
              {([["texto", "Com seu texto"], ["prontas", "Prontas"]] as const).map(([id, nome]) => (
                <button key={id} type="button" onClick={() => setAba(id)}
                  className={cn("h-8 rounded-full border px-3 text-[0.8125rem] font-bold", aba === id ? "bg-primary text-primary-foreground border-primary" : "bg-card")}>{nome}</button>
              ))}
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {aba === "texto" ? <GradeEditaveis familia="todas" onEscolher={(m) => { setModelo(m); }} /> : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-4">
                {FIGURINHAS.map((f) => (
                  <button key={f.id} type="button" onClick={() => void adicionarPronta(f.id)} aria-label={`Pôr ${f.nome}`}
                    className="rounded-2xl p-2 aspect-square flex items-center justify-center bg-gradient-to-br from-stone-500 to-stone-700 active:scale-95">
                    <img src={urlFigurinha(f.id)} alt={f.nome} loading="lazy" className="max-h-full max-w-full object-contain pointer-events-none" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <EditorFigurinha modelo={modelo} onFechar={() => { setModelo(null); setEditando(null); }}
        inicial={editando ? itens.find((i) => i.uid === editando)?.texto : null}
        rotuloAdicionar={editando ? "Trocar no story" : "Pôr no story"}
        onAdicionar={(c, id, ajuste) => {
          const src = c.toDataURL("image/png"), razao = c.height / c.width, texto = { modeloId: id, ...ajuste };
          if (editando) {
            // mantém lugar e giro; a largura acompanha o texto novo na mesma escala
            setItens((v) => v.map((i) => (i.uid === editando ? { ...i, src, razao, texto } : i)));
            setEditando(null);
          } else { adicionar(src, razao, 0.42, texto); setEscolhendo(false); }
        }} />
    </div>
  );
}
