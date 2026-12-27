/* MONTAR STORY (Walter, 26/12/2026: "a pessoa pode subir a foto, colocar todas
   figurinhas como quiser e ai em um botao ela copia todas no mesmo lugar").
   Limite do Instagram: a área de transferência guarda uma imagem só e o story
   cola cada figurinha no meio da tela. Então são duas saídas:
   1) "Salvar story pronto": foto + figurinhas numa imagem 1080x1920, igual ao
      que foi montado (no Instagram as figurinhas não se mexem mais);
   2) "Copiar só as figurinhas": todas numa camada transparente do tamanho da
      tela; cola de uma vez e a pessoa estica pra encaixar na foto.
   A foto não sai do aparelho: é desenhada aqui e não vai pra servidor.

   Tela cheia igual ao story do Instagram (Walter, 27/12/2026: "na hora de clicar em
   montar story ser igual o do instagram... abrir a tela para pessoa bater a foto ou
   selecionar a foto"): primeiro a câmera (ou o rolo), depois a foto ocupa a tela com as
   ferramentas na lateral direita. Segurar a figurinha não abre mais o menu de imagem do
   iPhone (Compartilhar, Copiar...): o dedo só arrasta. Pra tirar, arrasta até a lixeira. */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Copy, CopyPlus, Download, ImagePlus, Pencil, RefreshCw, Sticker, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FIGURINHAS, urlFigurinha } from "@/lib/figurinhas";
import { acharModelo, paraPng, type Modelo } from "@/modules/figurinhas/nucleo";
import { EditorFigurinha, GradeEditaveis, OpcaoLogo, useMarca, type Ajuste } from "./FigurinhaEditavel";
import { carregarImagem, copiarImagem, entregarImagem, registrarCopia, fundoFigurinha } from "./figurinhasApoio";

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

/** Câmera ao vivo do aparelho. Sem permissão ou sem câmera, avisa e oferece o rolo. */
function useCamera(ligada: boolean, frente: boolean) {
  const video = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<"ligando" | "pronta" | "sem">("ligando");
  useEffect(() => {
    if (!ligada) return;
    let fluxo: MediaStream | null = null, vivo = true;
    setEstado("ligando");
    if (!navigator.mediaDevices?.getUserMedia) { setEstado("sem"); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: frente ? "user" : "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((f) => {
        if (!vivo) { f.getTracks().forEach((t) => t.stop()); return; }
        fluxo = f;
        if (video.current) { video.current.srcObject = f; void video.current.play().catch(() => {}); }
        setEstado("pronta");
      })
      .catch((e) => { console.warn("[montar story] câmera", e); if (vivo) setEstado("sem"); });
    return () => { vivo = false; fluxo?.getTracks().forEach((t) => t.stop()); };
  }, [ligada, frente]);
  return { video, estado };
}

export function MontarStory({ onFechar }: { onFechar: () => void }) {
  const marca = useMarca();
  const [foto, setFotoBruta] = useState<string | null>(memoria.foto);
  const [etapa, setEtapa] = useState<"camera" | "editar">(memoria.foto ? "editar" : "camera");
  const [frente, setFrente] = useState(false);
  const [itens, setItens] = useState<Item[]>(memoria.itens);
  const [sel, setSel] = useState<string | null>(null);
  const [escolhendo, setEscolhendo] = useState<null | "prontas" | "texto">(null);
  const [modelo, setModelo] = useState<Modelo | null>(null);
  // figurinha de texto reaberta pra editar (uid do item no palco)
  const [editando, setEditando] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // arrastando uma figurinha: aparece a lixeira; em cima dela, solta e some
  const [arrastando, setArrastando] = useState(false);
  const [naLixeira, setNaLixeira] = useState(false);
  const palco = useRef<HTMLDivElement>(null);
  const lixeira = useRef<HTMLDivElement>(null);
  const inputFoto = useRef<HTMLInputElement>(null);
  // dedos na tela, por figurinha: um dedo arrasta, dois dedos aumentam e giram
  const toques = useRef(new Map<number, { x: number; y: number }>());
  const inicio = useRef<{ item: Item; dist: number; ang: number; cx: number; cy: number } | null>(null);
  const cam = useCamera(etapa === "camera", frente);

  useEffect(() => { memoria.itens = itens; }, [itens]);
  // tela cheia: a página de trás não rola enquanto monta
  useEffect(() => { const antes = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = antes; }; }, []);

  // a foto antiga só é liberada quando troca (não ao fechar: a montagem fica guardada)
  const setFoto = (nova: string) => {
    if (memoria.foto?.startsWith("blob:")) URL.revokeObjectURL(memoria.foto);
    memoria.foto = nova; setFotoBruta(nova); setEtapa("editar");
  };

  const baterFoto = useCallback(() => {
    const v = cam.video.current;
    if (!v || !v.videoWidth) return;
    // recorta 9:16 do meio do quadro, como o story
    const alvo = 9 / 16, ar = v.videoWidth / v.videoHeight;
    const sw = ar > alvo ? v.videoHeight * alvo : v.videoWidth, sh = ar > alvo ? v.videoHeight : v.videoWidth / alvo;
    const c = document.createElement("canvas");
    c.width = Math.round(sw); c.height = Math.round(sh);
    const g = c.getContext("2d")!;
    if (frente) { g.translate(c.width, 0); g.scale(-1, 1); } // selfie sai como no espelho, igual ao Instagram
    g.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    c.toBlob((b) => { if (b) setFoto(URL.createObjectURL(b)); }, "image/jpeg", 0.92);
  }, [cam.video, frente]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const tirar = (uid: string) => { setItens((v) => v.filter((i) => i.uid !== uid)); setSel(null); };

  const adicionarPronta = async (id: string) => {
    const img = await carregarImagem(urlFigurinha(id));
    adicionar(urlFigurinha(id), img.height / img.width, img.width / img.height > 2.1 ? 0.6 : 0.36);
    setEscolhendo(null);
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
  const emCimaDaLixeira = (e: React.PointerEvent) => {
    const r = lixeira.current?.getBoundingClientRect();
    return !!r && e.clientX > r.left - 16 && e.clientX < r.right + 16 && e.clientY > r.top - 16 && e.clientY < r.bottom + 16;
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
      setNaLixeira(false);
    } else if (pts.length === 1) {
      const dx = p.x - ini.cx, dy = p.y - ini.cy;
      if (!arrastando && Math.hypot(dx * p.r.width, dy * p.r.height) > 6) setArrastando(true);
      mudar(uid, { x: ini.item.x + dx, y: ini.item.y + dy });
      setNaLixeira(emCimaDaLixeira(e));
    }
  };

  const soltar = (e: React.PointerEvent, uid: string) => {
    const jogarFora = toques.current.size === 1 && emCimaDaLixeira(e) && arrastando;
    toques.current.delete(e.pointerId);
    const it = itens.find((i) => i.uid === uid);
    if (it && palco.current) recomecar(it, palco.current.getBoundingClientRect());
    if (!toques.current.size) { inicio.current = null; setArrastando(false); setNaLixeira(false); }
    if (jogarFora) { tirar(uid); if (navigator.vibrate) navigator.vibrate(12); }
  };

  /* ── saídas ─────────────────────────────────────────────── */
  const salvarPronto = async () => {
    if (!foto || ocupado) return;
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

  // Botão redondo de vidro, igual aos do story do Instagram.
  const vidro = "flex items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md active:scale-90 transition-transform";

  const tela = (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white select-none"
      style={{ WebkitTouchCallout: "none", paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
      onContextMenu={(e) => e.preventDefault()}>
      <input ref={inputFoto} type="file" accept="image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) setFoto(URL.createObjectURL(f)); e.target.value = ""; }} />

      {/* Palco 9:16 que cabe na tela; no celular comum ocupa a largura toda */}
      <div className="relative flex-1 min-h-0 flex items-start justify-center pt-2">
        <div ref={palco}
          onPointerDown={(e) => {
            if (etapa !== "editar") return;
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
          className="relative h-full max-w-full aspect-[9/16] overflow-hidden rounded-[22px] bg-neutral-900 touch-none">
          {etapa === "camera" ? (
            <>
              <video ref={cam.video} playsInline muted autoPlay className={cn("absolute inset-0 h-full w-full object-cover", frente && "-scale-x-100")} />
              {cam.estado === "sem" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center">
                  <Camera className="h-9 w-9 text-white/80" />
                  <p className="font-bold">A câmera não abriu</p>
                  <p className="text-[0.8125rem] text-white/70">Libera a câmera pro Cria nos Ajustes do aparelho, ou escolhe uma foto do rolo.</p>
                  <button type="button" onClick={() => inputFoto.current?.click()} className="mt-1 h-11 rounded-full bg-white px-5 font-bold text-black active:scale-95">Escolher do rolo</button>
                </div>
              )}
            </>
          ) : (
            <>
              {foto && <img src={foto} alt="" className="absolute inset-0 h-full w-full object-cover pointer-events-none" draggable={false} />}
              {itens.map((it) => (
                <img key={it.uid} src={it.src} alt="" draggable={false}
                  onPointerDown={(e) => baixar(e, it)} onPointerMove={(e) => { e.stopPropagation(); mover(e, it.uid); }}
                  onPointerUp={(e) => { e.stopPropagation(); soltar(e, it.uid); }} onPointerCancel={(e) => { e.stopPropagation(); soltar(e, it.uid); }}
                  className={cn("absolute touch-none cursor-grab transition-opacity", sel === it.uid && !arrastando && "outline outline-2 outline-dashed outline-white/90 outline-offset-4", sel === it.uid && naLixeira && "opacity-40")}
                  style={{ left: `${it.x * 100}%`, top: `${it.y * 100}%`, width: `${it.larg * 100}%`, transform: `translate(-50%, -50%) rotate(${it.rot}deg) scale(${sel === it.uid && naLixeira ? 0.6 : 1})`, WebkitTouchCallout: "none", WebkitUserSelect: "none" }} />
              ))}
            </>
          )}

          {/* topo: fechar à esquerda */}
          {!arrastando && (
            <button type="button" aria-label={etapa === "editar" ? "Voltar pra câmera" : "Fechar"} onPointerDown={(e) => e.stopPropagation()}
              onClick={() => (etapa === "editar" && !itens.length ? setEtapa("camera") : onFechar())}
              className={cn(vidro, "absolute left-3 top-3 h-10 w-10")}>
              <X className="h-6 w-6" strokeWidth={2} />
            </button>
          )}

          {/* ferramentas na lateral direita, como no Instagram */}
          {etapa === "editar" && !arrastando && (
            <div className="absolute right-3 top-3 flex flex-col items-center gap-3" onPointerDown={(e) => e.stopPropagation()}>
              <button type="button" aria-label="Figurinha com texto" onClick={() => setEscolhendo("texto")} className={cn(vidro, "h-11 w-11 font-display text-[1.05rem] font-bold")}>Aa</button>
              <button type="button" aria-label="Figurinha pronta" onClick={() => setEscolhendo("prontas")} className={cn(vidro, "h-11 w-11")}><Sticker className="h-6 w-6" strokeWidth={2} /></button>
              {marca.logoSrc
                ? <button type="button" aria-label="Pôr minha logo" onClick={adicionarLogo} className={cn(vidro, "h-11 w-11 overflow-hidden p-2")}><img src={marca.logoSrc} alt="" className="h-full w-full object-contain" /></button>
                : null}
              <button type="button" aria-label="Trocar a foto" onClick={() => setEtapa("camera")} className={cn(vidro, "h-11 w-11")}><Camera className="h-6 w-6" strokeWidth={2} /></button>
            </div>
          )}

          {/* figurinha selecionada: ações rápidas em cima */}
          {etapa === "editar" && atual && !arrastando && (
            <div className="absolute left-1/2 top-3 -translate-x-1/2 flex gap-1.5 rounded-full bg-black/45 p-1 backdrop-blur-md" onPointerDown={(e) => e.stopPropagation()}>
              {atual.texto && (
                <button type="button" onClick={() => { const m = acharModelo(atual.texto!.modeloId); if (m) { setEditando(atual.uid); setModelo(m); } }}
                  className="flex h-8 items-center gap-1 rounded-full px-3 text-[0.8125rem] font-bold active:bg-white/15"><Pencil className="h-4 w-4" /> Texto</button>
              )}
              <button type="button" onClick={() => duplicar(atual)} className="flex h-8 items-center gap-1 rounded-full px-3 text-[0.8125rem] font-bold active:bg-white/15"><CopyPlus className="h-4 w-4" /> Duplicar</button>
              <button type="button" aria-label="Tirar a figurinha" onClick={() => tirar(atual.uid)} className="flex h-8 w-8 items-center justify-center rounded-full active:bg-white/15"><Trash2 className="h-4 w-4" /></button>
            </div>
          )}

          {/* lixeira ao arrastar */}
          {arrastando && (
            <div ref={lixeira} className={cn("absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center justify-center rounded-full border-2 border-white transition-all",
              naLixeira ? "h-16 w-16 bg-white text-black" : "h-12 w-12 bg-black/30 text-white backdrop-blur-md")}>
              <Trash2 className={naLixeira ? "h-7 w-7" : "h-5 w-5"} />
            </div>
          )}

          {etapa === "editar" && !itens.length && !arrastando && (
            <p className="pointer-events-none absolute inset-x-0 bottom-5 text-center text-[0.8125rem] font-semibold text-white drop-shadow">Toca em Aa ou na figurinha do lado pra começar</p>
          )}
        </div>
      </div>

      {/* rodapé */}
      {etapa === "camera" ? (
        <div className="flex items-center justify-between px-8 py-5">
          <button type="button" aria-label="Escolher do rolo" onClick={() => inputFoto.current?.click()} className="h-11 w-11 rounded-xl border-2 border-white/90 bg-white/10 flex items-center justify-center active:scale-90">
            <ImagePlus className="h-5 w-5" />
          </button>
          <button type="button" aria-label="Tirar a foto" disabled={cam.estado !== "pronta"} onClick={baterFoto}
            className="h-[76px] w-[76px] rounded-full border-[5px] border-white p-1 disabled:opacity-40 active:scale-95 transition-transform">
            <span className="block h-full w-full rounded-full bg-white/90" />
          </button>
          <button type="button" aria-label="Virar a câmera" onClick={() => setFrente((f) => !f)} className="h-11 w-11 rounded-full bg-white/15 flex items-center justify-center active:scale-90">
            <RefreshCw className="h-5 w-5" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 px-3 py-3">
          <button type="button" disabled={!itens.length || ocupado} onClick={copiarCamada}
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-white/15 text-[0.875rem] font-bold disabled:opacity-40 active:scale-[.97]">
            <Copy className="h-4 w-4" /> Copiar figurinhas
          </button>
          <button type="button" disabled={!foto || ocupado} onClick={salvarPronto}
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-[0.875rem] font-bold text-black disabled:opacity-40 active:scale-[.97]">
            <Download className="h-4 w-4" /> {ocupado ? "Gerando…" : "Salvar story"}
          </button>
        </div>
      )}

      <Dialog open={!!escolhendo} onOpenChange={(v) => { if (!v) setEscolhendo(null); }}>
        <DialogContent className="flex flex-col gap-0 p-0 max-w-lg h-[80dvh] w-full">
          <DialogHeader className="px-4 pt-4 pb-2 text-left space-y-1 border-b">
            <DialogTitle className="font-display text-lg">{escolhendo === "texto" ? "Figurinha com o seu texto" : "Figurinha pronta"}</DialogTitle>
            <DialogDescription className="text-[0.8125rem]">{escolhendo === "texto" ? "Escolhe o modelo e escreve. Depois arrasta no story." : "Toca numa e ela entra no story."}</DialogDescription>
            {!marca.logoSrc && <OpcaoLogo marca={marca} compacta />}
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {escolhendo === "texto" ? <GradeEditaveis familia="todas" onEscolher={(m) => { setModelo(m); }} /> : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-4">
                {FIGURINHAS.map((f) => (
                  <button key={f.id} type="button" onClick={() => void adicionarPronta(f.id)} aria-label={`Pôr ${f.nome}`}
                    style={fundoFigurinha(f.id)}
                    className="relative overflow-hidden rounded-[18px] aspect-square active:scale-95">
                    <img src={urlFigurinha(f.id)} alt={f.nome} loading="lazy" className="absolute inset-0 m-auto h-[80%] w-[80%] object-contain pointer-events-none" />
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
          } else { adicionar(src, razao, 0.42, texto); setEscolhendo(null); }
        }} />
    </div>
  );

  return createPortal(tela, document.body);
}
