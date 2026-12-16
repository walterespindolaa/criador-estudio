/* FOTO COM FRASE (Walter, 16/12/2026: "onde a pessoa pode colocar a frase
   tambem se quiser e escolher o layout, pode vir automatico só com a foto
   etal... bem versatil").

   Abre do Cria Post (mídia do post). A pessoa escolhe a foto (do post, do
   celular ou nenhuma), escreve a frase ou pega uma em alta, e o layout fica
   no Automático: o Cria escolhe pela frase e pelo que o robô capas-em-alta
   mais viu nas capas que bombaram. Toca em "Outro" pra passar pro próximo.
   O desenho é o de src/lib/texto-na-foto.ts. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, ImagePlus, Loader2, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useBrandItems } from "@/hooks/useBrandItems";
import { carregarFontes } from "@/lib/fontesSobDemanda";
import { salvarArquivo } from "@/lib/salvarArquivo";
import {
  FAMILIAS, LAYOUTS, LARGURA, TEXTO_FIXO, limitarPos, alturaDe, carregarFoto, desenhar, gerarArquivo, ordemAutomatica, prepararFontes,
  type Familia, type LayoutId, type Proporcao,
} from "@/lib/texto-na-foto";

// escritas_alta ainda não está no types.ts travado: mesmo cast dos outros hooks.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbFrom = (t: string) => (supabase as any).from(t);

/* Antes do robô rodar a primeira vez: estruturas que mais apareceram no
   levantamento de 16/12/2026, já em forma de modelo (nada copiado de ninguém). */
const MODELOS_RESERVA = [
  "POV: você [situação que seu público vive]",
  "Ninguém fala sobre [o lado difícil do seu trabalho]",
  "Eu achando que [algo do seu nicho] era fácil",
  "O que ninguém te conta sobre [seu assunto]",
  "3 coisas que eu faria se começasse hoje em [seu assunto]",
  "Se você ainda [erro comum], começa por aqui",
];

const CORES_PADRAO = ["#FFCF03", "#EB4918", "#FF77B9", "#0061EE", "#00A652", "#FFFFFF"];
const HEX = /#?([0-9a-f]{6})\b/i;

export type FotoDoPost = { id: string; url: string; thumb: string };

export function FotoComFrase({ open, onOpenChange, fotos, assunto, nome, arroba, onUsar, inline }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Imagens que já estão no post (bucket público). */
  fotos: FotoDoPost[];
  /** Título ou legenda do post: a IA usa pra adaptar a frase em alta. */
  assunto?: string;
  nome?: string;
  arroba?: string;
  /** Recebe o JPEG pronto (ex.: sobe como mídia do post). */
  /** Sem onUsar (página solta do Mundo CRIA) a arte só é baixada. */
  onUsar?: (arquivo: File) => Promise<void> | void;
  /** Na página do Mundo CRIA o editor fica na própria tela, sem janela por cima. */
  inline?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const celRef = useRef<HTMLInputElement>(null);
  const [foto, setFoto] = useState<HTMLImageElement | null>(null);
  const [fotoSel, setFotoSel] = useState<string | null>(null);
  const [abrindoFoto, setAbrindoFoto] = useState(false);
  const [frase, setFrase] = useState("");
  const [modo, setModo] = useState<"auto" | LayoutId>("auto");
  // Família de estilo: filtra o Automático e a lista de layouts. null = todas.
  const [familia, setFamilia] = useState<Familia | null>(null);
  const [passo, setPasso] = useState(0);
  const [proporcao, setProporcao] = useState<Proporcao>("4:5");
  const [escurecer, setEscurecer] = useState(false);
  const [adaptando, setAdaptando] = useState(false);
  const [salvando, setSalvando] = useState<"" | "baixar" | "usar">("");
  const [fontesOk, setFontesOk] = useState(false);

  const { brandItems } = useBrandItems();
  const coresMarca = useMemo(() => {
    const achadas = (brandItems ?? []).filter((i) => i.type === "cor")
      .map((i) => (i.name.match(HEX) ?? String(i.value ?? "").match(HEX))?.[1])
      .filter((h): h is string => !!h).map((h) => `#${h.toUpperCase()}`);
    return Array.from(new Set([...achadas, ...CORES_PADRAO])).slice(0, 8);
  }, [brandItems]);
  const [cor, setCor] = useState<string>("");
  const corFinal = cor || coresMarca[0] || "#FFCF03";
  // Cor do texto (ou da caixa, nos layouts de caixa). "" = padrão do layout.
  const [corTexto, setCorTexto] = useState("");
  // Transparência das caixas e faixas, em % (0 = sólido).
  const [transp, setTransp] = useState(0);
  // Walter, 16/12/2026: "ajustar onde é para aparecer o texto e pela propria foto".
  // Arrastar na prévia move o texto ou a foto, conforme o alvo escolhido.
  const [alvo, setAlvo] = useState<"texto" | "foto">("texto");
  const [posTexto, setPosTexto] = useState({ x: 0, y: 0 });
  const [enquadre, setEnquadre] = useState({ zoom: 1, x: 0, y: 0 });
  const arraste = useRef<{ px: number; py: number; pos: { x: number; y: number }; enq: { zoom: number; x: number; y: number } } | null>(null);

  // O que está em alta: layouts mais vistos e frases-modelo das últimas 8 semanas.
  const { data: alta } = useQuery({
    queryKey: ["escritas-alta"],
    enabled: open,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const desde = new Date(Date.now() - 56 * 864e5).toISOString();
      const { data, error } = await sbFrom("escritas_alta").select("layout, modelo, multiplo")
        .gte("analisado_em", desde).eq("tem_texto", true).limit(500);
      if (error) return { ranking: [] as string[], modelos: [] as string[] };
      const conta: Record<string, number> = {};
      (data ?? []).forEach((r: { layout: string | null }) => { if (r.layout) conta[r.layout] = (conta[r.layout] ?? 0) + 1; });
      const ranking = Object.entries(conta).sort((a, b) => b[1] - a[1]).map(([k]) => k);
      const modelos = Array.from(new Set(((data ?? []) as { modelo: string | null; multiplo: number | null }[])
        // Serve de modelo: curta e com pouco [colchete]. Manchete de notícia e
        // catálogo de produto viram um monte de colchetes e ficam de fora.
        .filter((r) => r.modelo && r.modelo.length <= 110 && (r.modelo.match(/\[/g) ?? []).length <= 3)
        .sort((a, b) => (b.multiplo ?? 0) - (a.multiplo ?? 0))
        .map((r) => (r.modelo as string).replace(/\s*\u2014\s*/g, ", ")))).slice(0, 12);
      return { ranking, modelos };
    },
  });
  const modelos = alta?.modelos?.length ? alta.modelos : MODELOS_RESERVA;

  const ordem = useMemo(() => ordemAutomatica(frase, !!foto, alta?.ranking ?? [], familia), [frase, foto, alta?.ranking, familia]);
  const layout: LayoutId = modo === "auto" ? ordem[passo % ordem.length] : modo;

  useEffect(() => {
    if (!open) return;
    carregarFontes(["Anton", "Playfair Display"]);
    let vivo = true;
    // Espera as fontes da folha nova chegarem; sem isso a prévia sai em Arial.
    setTimeout(() => { void prepararFontes().then(() => { if (vivo) setFontesOk(true); }); }, 300);
    return () => { vivo = false; };
  }, [open]);

  // Abre já com a primeira foto do post, se tiver.
  useEffect(() => {
    if (open && !fotoSel && fotos[0]) void escolherFoto(fotos[0].url, fotos[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    c.width = LARGURA; c.height = alturaDe(proporcao);
    const ctx = c.getContext("2d");
    if (ctx) desenhar(ctx, { layout, proporcao, frase, foto, cor: corFinal, corTexto: corTexto || undefined, transparencia: transp / 100, nome, arroba, escurecer: escurecer ? 0.3 : 0, posTexto, enquadre });
  }, [layout, proporcao, frase, foto, corFinal, corTexto, transp, posTexto, enquadre, nome, arroba, escurecer, fontesOk, open]);

  async function escolherFoto(origem: File | string, id: string) {
    setAbrindoFoto(true);
    try { setFoto(await carregarFoto(origem)); setFotoSel(id); }
    catch (e) { toast.error((e as Error).message); }
    finally { setAbrindoFoto(false); }
  }

  async function adaptar(modelo: string) {
    setAdaptando(true);
    try {
      const { data, error } = await supabase.functions.invoke("capas-em-alta", { body: { acao: "adaptar", modelo, assunto: assunto ?? "" } });
      if (error || !data?.frase) throw new Error();
      setFrase(String(data.frase)); setPasso(0);
    } catch {
      // Sem IA agora: deixa o modelo pra pessoa completar os [colchetes].
      setFrase(modelo); setPasso(0);
      toast("Completa o que está entre colchetes com o seu assunto.");
    } finally { setAdaptando(false); }
  }

  const sugerir = () => void adaptar(modelos[Math.floor(Math.random() * modelos.length)]);

  async function arquivo() {
    if (!frase.trim()) { toast.error("Escreve a frase ou toca em Sugerir frase."); return null; }
    return gerarArquivo({ layout, proporcao, frase, foto, cor: corFinal, corTexto: corTexto || undefined, transparencia: transp / 100, nome, arroba, escurecer: escurecer ? 0.3 : 0, posTexto, enquadre });
  }

  async function baixar() {
    setSalvando("baixar");
    try { const f = await arquivo(); if (f) await salvarArquivo(f, f.name); }
    catch (e) { toast.error((e as Error).message || "Não deu pra baixar."); }
    finally { setSalvando(""); }
  }

  async function usar() {
    setSalvando("usar");
    try {
      const f = await arquivo();
      if (!f || !onUsar) return;
      await onUsar(f);
      toast.success("Imagem no post.");
      onOpenChange(false);
    } catch (e) { toast.error((e as Error).message || "Não deu pra mandar pro post."); }
    finally { setSalvando(""); }
  }

  const chip = (ativo: boolean) =>
    `shrink-0 rounded-full border-[1.5px] px-3 py-1.5 text-[0.78125rem] font-body font-semibold transition-colors disabled:opacity-40 ${ativo ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground hover:border-primary/40"}`;
  // Rótulo de seção no padrão das telas do Mundo CRIA (Walter, 16/12/2026: "precisa ter a cara do Cria").
  const rotulo = "text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground";

  // Layout novo começa com o texto no lugar padrão dele; foto nova, centralizada.
  useEffect(() => { setPosTexto({ x: 0, y: 0 }); }, [layout, proporcao]);
  useEffect(() => { setEnquadre({ zoom: 1, x: 0, y: 0 }); }, [foto]);

  const textoFixo = TEXTO_FIXO.has(layout);
  const podeArrastar = alvo === "foto" ? !!foto : !textoFixo;
  const aoApertar = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!podeArrastar) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    arraste.current = { px: ev.clientX, py: ev.clientY, pos: posTexto, enq: enquadre };
  };
  const aoMover = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const a = arraste.current; if (!a) return;
    const r = ev.currentTarget.getBoundingClientRect();
    const fx = (ev.clientX - a.px) / r.width, fy = (ev.clientY - a.py) / r.height;
    if (alvo === "texto") setPosTexto(limitarPos({ x: a.pos.x + fx, y: a.pos.y + fy }));
    else {
      // A foto acompanha o dedo: converte o arraste em fração da sobra da foto
      // (o que passa da moldura). Sem sobra naquele eixo, não mexe.
      if (!foto) return;
      const W = ev.currentTarget.width, H = ev.currentTarget.height;
      const esc = Math.max(W / foto.naturalWidth, H / foto.naturalHeight) * a.enq.zoom;
      const sobraX = foto.naturalWidth * esc - W, sobraY = foto.naturalHeight * esc - H;
      const lim = (v: number) => Math.max(-1, Math.min(1, v));
      setEnquadre({
        ...a.enq,
        x: sobraX > 1 ? lim(a.enq.x - (2 * fx * W) / sobraX) : 0,
        y: sobraY > 1 ? lim(a.enq.y - (2 * fy * H) / sobraY) : 0,
      });
    }
  };
  const aoSoltar = () => { arraste.current = null; };

  const previa = (
    <>
        <div className="mx-auto w-full" style={{ maxWidth: proporcao === "9:16" ? 210 : 280 }}>
          <canvas ref={canvasRef} aria-label="Prévia da imagem. Arraste para mudar a posição"
            className={`w-full h-auto rounded-2xl border border-border shadow-sm bg-muted touch-none select-none ${podeArrastar ? "cursor-move" : ""}`}
            onPointerDown={aoApertar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar} />
        </div>

        {/* Posição: o que o arraste move */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-center gap-1.5">
            <span className="text-xs text-muted-foreground mr-1">Arrastar move</span>
            <button type="button" className={chip(alvo === "texto")} onClick={() => setAlvo("texto")}>Texto</button>
            <button type="button" className={chip(alvo === "foto")} disabled={!foto} onClick={() => setAlvo("foto")}>Foto</button>
            <button type="button" className="text-xs underline text-muted-foreground ml-1"
              onClick={() => { setPosTexto({ x: 0, y: 0 }); setEnquadre({ zoom: 1, x: 0, y: 0 }); }}>Voltar ao padrão</button>
          </div>
          {alvo === "texto" && textoFixo && (
            <p className="text-[11px] text-center text-muted-foreground">Neste layout o texto fica preso na faixa. Dá pra ajustar a foto.</p>
          )}
          {alvo === "foto" && foto && (
            <label className="flex items-center justify-center gap-2 text-xs">
              Zoom
              <input type="range" min={100} max={300} step={5} value={Math.round(enquadre.zoom * 100)}
                onChange={(e) => setEnquadre((q) => ({ ...q, zoom: Number(e.target.value) / 100 }))}
                className="w-36 accent-primary" aria-label="Zoom da foto" />
            </label>
          )}
        </div>

        <div className="flex items-center justify-center gap-2">
          <span className="text-xs text-muted-foreground">{LAYOUTS.find((l) => l.id === layout)?.nome}{modo === "auto" ? " (automático)" : ""}</span>
          {modo === "auto" && ordem.length > 1 && (
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={() => setPasso((p) => p + 1)}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" /> Outro
            </Button>
          )}
        </div>

    </>
  );
  const controles = (
    <>
        {/* Foto */}
        <div className="space-y-1.5">
          <p className={rotulo}>Foto</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <input ref={celRef} type="file" accept="image/*,.heic,.heif" hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void escolherFoto(f, "celular"); e.target.value = ""; }} />
            <button type="button" onClick={() => celRef.current?.click()}
              className={`shrink-0 h-16 w-14 rounded-xl border-[1.5px] bg-card flex flex-col items-center justify-center text-[10px] gap-1 ${fotoSel === "celular" ? "ring-2 ring-primary" : ""}`}>
              {abrindoFoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}Celular
            </button>
            {fotos.map((f) => (
              <button key={f.id} type="button" onClick={() => void escolherFoto(f.url, f.id)}
                className={`shrink-0 h-16 w-14 rounded-xl overflow-hidden border-[1.5px] ${fotoSel === f.id ? "ring-2 ring-primary" : ""}`}>
                <img src={f.thumb} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
            <button type="button" onClick={() => { setFoto(null); setFotoSel("nenhuma"); }}
              className={`shrink-0 h-16 w-14 rounded-xl border-[1.5px] bg-card text-[10px] ${fotoSel === "nenhuma" ? "ring-2 ring-primary" : ""}`}>Sem foto</button>
          </div>
        </div>

        {/* Frase */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <p className={rotulo}>Frase</p>
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2" disabled={adaptando} onClick={sugerir}>
              {adaptando ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Wand2 className="h-3.5 w-3.5 mr-1" />} Sugerir frase
            </Button>
          </div>
          <Textarea value={frase} onChange={(e) => { setFrase(e.target.value); setPasso(0); }} rows={3}
            placeholder="Escreve aqui, ou toca em Sugerir frase. *Asterisco* destaca uma palavra." />
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <span className="shrink-0 inline-flex items-center gap-1 text-[11px] text-muted-foreground"><Sparkles className="h-3 w-3" /> Em alta:</span>
            {modelos.slice(0, 8).map((m) => (
              <button key={m} type="button" disabled={adaptando} onClick={() => void adaptar(m)} className={`${chip(false)} max-w-[220px] truncate`}>{m}</button>
            ))}
          </div>
        </div>

        {/* Layout */}
        <div className="space-y-1.5">
          <p className={rotulo}>Estilo</p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button type="button" className={chip(familia === null)} onClick={() => { setFamilia(null); setModo("auto"); setPasso(0); }}>Todos</button>
            {FAMILIAS.map((f) => (
              <button key={f.id} type="button" className={chip(familia === f.id)} onClick={() => { setFamilia(f.id); setModo("auto"); setPasso(0); }}>{f.nome}</button>
            ))}
          </div>
          <p className={`${rotulo} pt-1`}>Layout</p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button type="button" className={chip(modo === "auto")} onClick={() => { setModo("auto"); setPasso(0); }}>Automático</button>
            {LAYOUTS.filter((l) => !familia || l.familia === familia).map((l) => (
              <button key={l.id} type="button" title={l.dica} className={chip(modo === l.id)} onClick={() => setModo(l.id)}>{l.nome}</button>
            ))}
          </div>
        </div>

        {/* Formato, cor, escurecer */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex gap-1.5">
            {(["4:5", "9:16"] as Proporcao[]).map((p) => (
              <button key={p} type="button" className={chip(proporcao === p)} onClick={() => setProporcao(p)}>{p === "4:5" ? "Feed 4:5" : "Story e reels 9:16"}</button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <p className={rotulo}>Cor de destaque</p>
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Cor de destaque">
            {coresMarca.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={corFinal === c} aria-label={c} onClick={() => setCor(c)}
                className={`h-7 w-7 rounded-full border ${corFinal === c ? "ring-2 ring-offset-1 ring-primary" : ""}`} style={{ background: c }} />
            ))}
            <label className="relative h-7 w-7 rounded-full border overflow-hidden cursor-pointer" title="Escolher outra cor"
              style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}>
              <input type="color" value={corFinal} onChange={(e) => setCor(e.target.value.toUpperCase())} className="absolute inset-0 opacity-0 cursor-pointer" aria-label="Outra cor de destaque" />
            </label>
          </div>
          <p className={`${rotulo} pt-1`}>Cor do texto <span className="font-normal text-muted-foreground">(nos layouts de caixa, a cor da caixa)</span></p>
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Cor do texto">
            <button type="button" className={chip(corTexto === "")} onClick={() => setCorTexto("")}>Padrão</button>
            {Array.from(new Set(["#FFFFFF", "#0A0A0A", "#F5F3E7", ...coresMarca])).slice(0, 7).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={corTexto === c} aria-label={c} onClick={() => setCorTexto(c)}
                className={`h-7 w-7 rounded-full border ${corTexto === c ? "ring-2 ring-offset-1 ring-primary" : ""}`} style={{ background: c }} />
            ))}
            <label className="relative h-7 w-7 rounded-full border overflow-hidden cursor-pointer" title="Escolher outra cor"
              style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}>
              <input type="color" value={corTexto || "#FFFFFF"} onChange={(e) => setCorTexto(e.target.value.toUpperCase())} className="absolute inset-0 opacity-0 cursor-pointer" aria-label="Outra cor de texto" />
            </label>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex items-center gap-2 text-xs">
            Transparência
            <input type="range" min={0} max={80} step={5} value={transp} onChange={(e) => setTransp(Number(e.target.value))}
              className="w-28 accent-primary" aria-label="Transparência das caixas e faixas" />
            <span className="tabular-nums w-8 text-muted-foreground">{transp}%</span>
          </label>
          {foto && (
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={escurecer} onChange={(e) => setEscurecer(e.target.checked)} /> Escurecer a foto
            </label>
          )}
        </div>

        <div className="flex gap-2 pt-1">
          <Button type="button" variant="outline" className="flex-1" disabled={!!salvando} onClick={baixar}>
            {salvando === "baixar" ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />} Baixar
          </Button>
          {onUsar && (
            <Button type="button" className="flex-1" disabled={!!salvando} onClick={usar}>
              {salvando === "usar" ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : null} Usar no post
            </Button>
          )}
        </div>
    </>
  );

  if (inline) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] md:items-start">
        <section className="rounded-[20px] bg-card border border-border p-4 flex flex-col gap-3 min-w-0 md:sticky md:top-20">{previa}</section>
        <section className="rounded-[20px] bg-card border border-border p-4 flex flex-col gap-3 min-w-0">{controles}</section>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-4 gap-3 max-h-[92dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Foto com frase</DialogTitle></DialogHeader>
        {previa}
        {controles}
      </DialogContent>
    </Dialog>
  );
}
