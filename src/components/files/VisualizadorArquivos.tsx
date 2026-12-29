import { useCallback, useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import * as Janela from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Download, FileText, FolderInput, Link2, Loader2, Trash2, X } from "lucide-react";
import type { Ficha } from "@/hooks/useArquivos";
import { getVideoEmbedUrl, getVideoKind } from "@/lib/driveMedia";
import { NOME_DO_TIPO, tamanhoLegivel } from "@/lib/arquivos";
import { cn } from "@/lib/utils";

/* VER O ARQUIVO EM TELA CHEIA (Walter, 29/12/2026: "principalmente a parte de
   Arquivos"). Substitui a janelinha de antes, que abria um arquivo por vez,
   mostrava "não abre aqui" pra vídeo enviado e tinha um Baixar que não fazia
   nada dentro do app de loja. Agora é como a galeria do celular: desliza pro
   lado pra ir ao próximo, pinça ou toca duas vezes pra aproximar a foto, e as
   ações (baixar, mover, apagar, ir pro post) ficam embaixo, no alcance do dedão. */

type Props = {
  itens: Ficha[];
  /** null = fechado. */
  indice: number | null;
  onIndice: (i: number) => void;
  onFechar: () => void;
  enderecoDe: (f: Ficha) => Promise<string | null>;
  onBaixar: (f: Ficha) => Promise<void> | void;
  onApagar: (f: Ficha) => void;
  onMover: (f: Ficha) => void;
  onAbrirPost: (postId: string) => void;
};

export function VisualizadorArquivos({ itens, indice, onIndice, onFechar, enderecoDe, onBaixar, onApagar, onMover, onAbrirPost }: Props) {
  const aberto = indice !== null;
  const f = indice !== null ? itens[indice] ?? null : null;
  const [carga, setCarga] = useState<{ chave: string; url: string | null } | null>(null);
  const [baixando, setBaixando] = useState(false);

  // Apagou o último da lista: volta um; apagou o único: fecha.
  useEffect(() => {
    if (indice === null || indice < itens.length) return;
    if (itens.length === 0) onFechar(); else onIndice(itens.length - 1);
  }, [indice, itens.length, onFechar, onIndice]);

  const chave = f?.chave ?? null;
  useEffect(() => {
    if (!f) return;
    let vivo = true;
    void enderecoDe(f).then((url) => { if (vivo) setCarga({ chave: f.chave, url }); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, enderecoDe]);

  const passar = useCallback((d: 1 | -1) => {
    if (indice === null) return;
    const n = indice + d;
    if (n >= 0 && n < itens.length) onIndice(n);
  }, [indice, itens.length, onIndice]);

  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") passar(1);
      if (e.key === "ArrowLeft") passar(-1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberto, passar]);

  const url = f && carga?.chave === f.chave ? carga.url : undefined; // undefined = ainda buscando
  const baixar = async () => {
    if (!f || baixando) return;
    setBaixando(true);
    try { await onBaixar(f); } finally { setBaixando(false); }
  };

  const detalhe = f ? [
    NOME_DO_TIPO[f.tipo], tamanhoLegivel(f.tamanho),
    f.criado ? new Date(f.criado).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "",
    f.origem === "upload" ? (f.categoria ?? "geral") : "",
    f.dias !== null ? (f.dias <= 0 ? "some hoje" : `some em ${f.dias} ${f.dias === 1 ? "dia" : "dias"}`) : "",
  ].filter(Boolean).join(" · ") : "";

  return (
    <Janela.Root open={aberto} onOpenChange={(o) => { if (!o) onFechar(); }}>
      <Janela.Portal>
        <Janela.Overlay className="fixed inset-0 z-50 bg-black" />
        <Janela.Content aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}
          className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none">
          <Janela.Title className="sr-only">{f?.nome ?? "Arquivo"}</Janela.Title>

          <div className="flex shrink-0 items-center gap-1 pl-1 pr-3 pt-[max(6px,env(safe-area-inset-top))] pb-1.5">
            <Janela.Close className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/10" aria-label="Fechar">
              <X className="h-5 w-5" />
            </Janela.Close>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.875rem] font-body font-bold">{f?.nome}</p>
              <p className="truncate text-[0.6875rem] font-body text-white/70">{detalhe}</p>
            </div>
            {itens.length > 1 && indice !== null && (
              <span className="shrink-0 text-[0.75rem] font-body font-bold tabular-nums text-white/70">{indice + 1} de {itens.length}</span>
            )}
          </div>

          <div className="relative min-h-0 flex-1">
            {f && <Palco key={f.chave} f={f} url={url} onPassar={passar} onBaixar={() => void baixar()} />}
            {/* Setas só no computador; no celular é o dedo que passa. */}
            {indice !== null && indice > 0 && (
              <button type="button" onClick={() => passar(-1)} aria-label="Arquivo anterior"
                className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 hover:bg-white/25 md:grid"><ChevronLeft className="h-5 w-5" /></button>
            )}
            {indice !== null && indice < itens.length - 1 && (
              <button type="button" onClick={() => passar(1)} aria-label="Próximo arquivo"
                className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 hover:bg-white/25 md:grid"><ChevronRight className="h-5 w-5" /></button>
            )}
          </div>

          {f && (
            <div className="shrink-0 px-2 pt-1.5 pb-[max(8px,env(safe-area-inset-bottom))]">
              {f.postId && (
                <button type="button" onClick={() => onAbrirPost(f.postId!)}
                  className="mb-1.5 flex min-h-11 w-full items-center gap-2 rounded-2xl bg-white/10 px-3 text-left text-[0.8125rem] font-body hover:bg-white/15">
                  <Link2 className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">Usado no post <span className="font-bold">{f.postTitulo ?? "sem título"}</span></span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-white/70" />
                </button>
              )}
              {/* 390px: 5 botões em 374 de área útil = 74 cada, todos com 52 de altura. */}
              <div className="grid grid-cols-5 gap-0.5">
                <Acao rotulo="Anterior" onClick={() => passar(-1)} desligado={indice === 0}><ChevronLeft className="h-5 w-5" /></Acao>
                <Acao rotulo="Baixar" onClick={() => void baixar()} desligado={baixando}>
                  {baixando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
                </Acao>
                <Acao rotulo="Mover" onClick={() => onMover(f)} desligado={!f.upload}><FolderInput className="h-5 w-5" /></Acao>
                <Acao rotulo="Apagar" onClick={() => onApagar(f)}><Trash2 className="h-5 w-5" /></Acao>
                <Acao rotulo="Próximo" onClick={() => passar(1)} desligado={indice === itens.length - 1}><ChevronRight className="h-5 w-5" /></Acao>
              </div>
            </div>
          )}
        </Janela.Content>
      </Janela.Portal>
    </Janela.Root>
  );
}

function Acao({ rotulo, onClick, desligado, children }: { rotulo: string; onClick: () => void; desligado?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={desligado}
      className="flex h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl text-white hover:bg-white/10 disabled:opacity-30">
      {children}
      <span className="max-w-full truncate text-[0.6875rem] font-body font-bold">{rotulo}</span>
    </button>
  );
}

const LIMIAR_PASSAR = 60;

/** O miolo: foto com pinça, vídeo, PDF ou o aviso de "baixe pra ver". */
function Palco({ f, url, onPassar, onBaixar }: { f: Ficha; url: string | null | undefined; onPassar: (d: 1 | -1) => void; onBaixar: () => void }) {
  if (url === undefined) return <div className="grid h-full place-items-center"><Loader2 className="h-6 w-6 animate-spin text-white/60" /></div>;
  if (f.tipo === "imagem" && url) return <FotoComPinca src={url} alt={f.nome} onPassar={onPassar} />;

  let dentro: ReactNode;
  const embed = f.ref && f.tipo === "video" && getVideoKind(f.ref) !== "file" ? getVideoEmbedUrl(f.ref) : null;
  if (embed) {
    dentro = <iframe src={embed} title={f.nome} className="h-full w-full" style={{ border: 0 }}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />;
  } else if (f.tipo === "video" && url) {
    // Vídeo enviado pela pessoa: antes caía em "não abre aqui dentro".
    dentro = <video src={url} controls playsInline preload="metadata" className="max-h-full max-w-full" />;
  } else if (f.tipo === "pdf" && url && f.upload) {
    /* <object> e não <iframe>: quando o aparelho não desenha PDF aqui dentro
       (iPhone e o app de loja), ele mostra o conteúdo de dentro, com o Baixar. */
    dentro = (
      <object data={url} type="application/pdf" className="h-full w-full bg-white" aria-label={f.nome}>
        <SemPrevia texto="Este aparelho não abre PDF aqui dentro." onBaixar={onBaixar} />
      </object>
    );
  } else if (f.ref && url && f.tipo !== "outro") {
    dentro = <iframe src={url} title={f.nome} className="h-full w-full bg-white" style={{ border: 0 }} />;
  } else {
    dentro = <SemPrevia texto={url ? "Este tipo de arquivo não abre aqui dentro." : "Não deu pra abrir este arquivo agora."} onBaixar={url ? onBaixar : undefined} />;
  }
  return <ComPassar onPassar={onPassar}>{dentro}</ComPassar>;
}

function SemPrevia({ texto, onBaixar }: { texto: string; onBaixar?: () => void }) {
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div>
        <FileText className="mx-auto mb-3 h-10 w-10 text-white/50" />
        <p className="text-[0.875rem] font-body text-white/80">{texto}</p>
        {onBaixar && (
          <button type="button" onClick={onBaixar} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[0.875rem] font-body font-extrabold text-black">
            <Download className="h-4 w-4" /> Baixar
          </button>
        )}
      </div>
    </div>
  );
}

/** Deslizar pro lado troca de arquivo (onde o conteúdo deixa o toque passar). */
function ComPassar({ onPassar, children }: { onPassar: (d: 1 | -1) => void; children: ReactNode }) {
  const ini = useRef<{ x: number; y: number } | null>(null);
  return (
    <div className="grid h-full w-full place-items-center"
      onTouchStart={(e) => { ini.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
      onTouchEnd={(e) => {
        const a = ini.current; ini.current = null;
        if (!a) return;
        const dx = e.changedTouches[0].clientX - a.x, dy = e.changedTouches[0].clientY - a.y;
        if (Math.abs(dx) > LIMIAR_PASSAR && Math.abs(dx) > Math.abs(dy) * 1.5) onPassar(dx < 0 ? 1 : -1);
      }}>
      {children}
    </div>
  );
}

type Quadro = { e: number; x: number; y: number };
const dist = (t: TouchEvent["touches"]) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/* Foto: pinça de 1x a 4x, dois toques alternam 1x e 2,5x, um dedo arrasta a
   foto aproximada e, em 1x, desliza pro arquivo vizinho. touch-action none
   porque senão o navegador rola ou dá zoom na página junto. */
function FotoComPinca({ src, alt, onPassar }: { src: string; alt: string; onPassar: (d: 1 | -1) => void }) {
  const caixa = useRef<HTMLDivElement | null>(null);
  const [q, setQ] = useState<Quadro>({ e: 1, x: 0, y: 0 });
  const [puxo, setPuxo] = useState(0);
  const [solto, setSolto] = useState(true);
  const [carregou, setCarregou] = useState(false);
  const atual = useRef(q);
  atual.current = q;
  const g = useRef<{ modo: "nada" | "pinca" | "mover" | "passar"; d0: number; q0: Quadro; px: number; py: number; mexeu: boolean }>(
    { modo: "nada", d0: 1, q0: q, px: 0, py: 0, mexeu: false });
  const ultimoToque = useRef(0);
  // Alguns celulares também disparam o duplo clique do mouse depois de dois toques:
  // sem isto a foto aproximava e voltava no mesmo gesto.
  const tocou = useRef(0);

  const prender = (n: Quadro): Quadro => {
    const el = caixa.current;
    if (!el || n.e <= 1) return { e: 1, x: 0, y: 0 };
    const mx = (el.clientWidth * (n.e - 1)) / 2, my = (el.clientHeight * (n.e - 1)) / 2;
    return { e: n.e, x: Math.max(-mx, Math.min(mx, n.x)), y: Math.max(-my, Math.min(my, n.y)) };
  };

  const comeca = (e: TouchEvent) => {
    tocou.current = Date.now();
    setSolto(false);
    if (e.touches.length === 2) {
      g.current = { modo: "pinca", d0: dist(e.touches), q0: atual.current, px: 0, py: 0, mexeu: true };
    } else if (e.touches.length === 1) {
      g.current = { modo: atual.current.e > 1 ? "mover" : "passar", d0: 1, q0: atual.current, px: e.touches[0].clientX, py: e.touches[0].clientY, mexeu: false };
    }
  };
  const anda = (e: TouchEvent) => {
    const s = g.current;
    if (s.modo === "pinca" && e.touches.length === 2) {
      const esc = Math.max(1, Math.min(4, s.q0.e * (dist(e.touches) / s.d0)));
      setQ(prender({ e: esc, x: s.q0.x, y: s.q0.y }));
      return;
    }
    if (e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - s.px, dy = e.touches[0].clientY - s.py;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) s.mexeu = true;
    if (s.modo === "mover") setQ(prender({ e: s.q0.e, x: s.q0.x + dx, y: s.q0.y + dy }));
    else if (s.modo === "passar" && Math.abs(dx) > Math.abs(dy)) setPuxo(dx);
  };
  const termina = (e: TouchEvent) => {
    const s = g.current;
    if (e.touches.length > 0) {
      // Saiu um dedo da pinça: o que ficou passa a arrastar.
      g.current = { modo: atual.current.e > 1 ? "mover" : "nada", d0: 1, q0: atual.current, px: e.touches[0].clientX, py: e.touches[0].clientY, mexeu: true };
      return;
    }
    setSolto(true);
    g.current = { ...s, modo: "nada" };
    if (s.modo === "pinca") { if (atual.current.e < 1.05) setQ({ e: 1, x: 0, y: 0 }); return; }
    if (s.modo === "passar" && Math.abs(puxo) > LIMIAR_PASSAR) { setPuxo(0); onPassar(puxo < 0 ? 1 : -1); return; }
    setPuxo(0);
    if (!s.mexeu) {
      const agora = Date.now();
      if (agora - ultimoToque.current < 300) { alternar(); ultimoToque.current = 0; } else ultimoToque.current = agora;
    }
  };
  const alternar = () => setQ((a) => (a.e > 1 ? { e: 1, x: 0, y: 0 } : { e: 2.5, x: 0, y: 0 }));

  return (
    <div ref={caixa} className="relative h-full w-full overflow-hidden select-none" style={{ touchAction: "none" }}
      onTouchStart={comeca} onTouchMove={anda} onTouchEnd={termina} onTouchCancel={termina}
      onDoubleClick={() => { if (Date.now() - tocou.current > 1000) alternar(); }}>
      {!carregou && <div className="absolute inset-0 grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-white/60" /></div>}
      <img src={src} alt={alt} draggable={false} decoding="async" onLoad={() => setCarregou(true)}
        className={cn("h-full w-full object-contain", solto && "transition-transform duration-200", q.e > 1 ? "cursor-zoom-out" : "cursor-zoom-in")}
        style={{ transform: `translate3d(${q.x + puxo}px, ${q.y}px, 0) scale(${q.e})` }} />
    </div>
  );
}
