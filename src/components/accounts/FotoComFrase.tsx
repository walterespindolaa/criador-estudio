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
import { Download, ImagePlus, Loader2, RefreshCw, Sparkles, Type, Wand2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { tomVars } from "@/lib/visualCriador";
import { useIsMobile } from "@/hooks/use-mobile";
import { toast } from "sonner";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useBrandItems } from "@/hooks/useBrandItems";
import { carregarFontes } from "@/lib/fontesSobDemanda";
import { salvarArquivo } from "@/lib/salvarArquivo";
import {
  FAMILIAS, LAYOUTS, LARGURA, TEXTO_FIXO, limitarPos, alturaDe, carregarFoto, desenhar, gerarArquivo, ordemAutomatica, prepararFontes,
  type Entrada, type Familia, type LayoutId, type Proporcao,
} from "@/lib/texto-na-foto";

// escritas_alta e frases_em_alta ainda não estão no types.ts travado: mesmo cast dos outros hooks.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbFrom = (t: string) => (supabase as any).from(t);

/* Reserva: estruturas comuns de gancho, escritas do zero (nada copiado de ninguém).
   Completam a lista enquanto a curadoria semanal tem poucas fórmulas. */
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
  // A prévia nasce depois da tela inicial (e muda de lugar no celular): guardar o
  // elemento em estado faz o desenho rodar de novo quando ele aparece.
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const prenderCanvas = (el: HTMLCanvasElement | null) => { canvasRef.current = el; setCanvasEl(el); };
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

  /* O que está em alta (Walter, 16/12/2026: a Gabriela viu frases dela aqui).
     Layouts: os mais vistos nas capas de hashtag das últimas 8 semanas (a RLS só
     libera origem 'hashtag'). Frases: só da curadoria (frases_em_alta), que guarda
     a estrutura usada por 3 contas ou mais, nunca a frase de alguém. */
  const { data: alta } = useQuery({
    queryKey: ["escritas-alta"],
    enabled: open,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const desde = new Date(Date.now() - 56 * 864e5).toISOString();
      const [capas, curadas] = await Promise.all([
        sbFrom("escritas_alta").select("layout").gte("analisado_em", desde).eq("tem_texto", true).limit(500),
        sbFrom("frases_em_alta").select("formula").order("contas", { ascending: false })
          .order("curtidas", { ascending: false }).limit(12),
      ]);
      const conta: Record<string, number> = {};
      ((capas.data ?? []) as { layout: string | null }[]).forEach((r) => { if (r.layout) conta[r.layout] = (conta[r.layout] ?? 0) + 1; });
      const ranking = Object.entries(conta).sort((a, b) => b[1] - a[1]).map(([k]) => k);
      const modelos = ((curadas.data ?? []) as { formula: string }[]).map((r) => r.formula.replace(/\s*\u2014\s*/g, ", "));
      return { ranking, modelos };
    },
  });
  // Nas primeiras semanas a curadoria publica poucas estruturas: completa com as
  // reservas pra lista não ficar curta (Walter, 16/12/2026).
  const modelos = useMemo(() => {
    const curadas = alta?.modelos ?? [];
    return curadas.length >= 8 ? curadas : Array.from(new Set([...curadas, ...MODELOS_RESERVA])).slice(0, 12);
  }, [alta?.modelos]);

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
  }, [layout, proporcao, frase, foto, corFinal, corTexto, transp, posTexto, enquadre, nome, arroba, escurecer, fontesOk, open, canvasEl]);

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

  // Pílula de 44px e linha fina, igual às pílulas de rede das Tendências (Walter, 29/12/2026).
  const chip = (ativo: boolean) =>
    `shrink-0 inline-flex items-center h-11 rounded-full border px-4 text-[0.8125rem] font-body font-bold transition-colors disabled:opacity-40 ${ativo ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground hover:border-primary/40"}`;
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

  // Tudo que a arte precisa, menos o layout: serve pra prévia grande e pras miniaturas.
  const base: Omit<Entrada, "layout"> = {
    proporcao, frase, foto, cor: corFinal, corTexto: corTexto || undefined, transparencia: transp / 100,
    nome, arroba, escurecer: escurecer ? 0.3 : 0, posTexto: { x: 0, y: 0 }, enquadre,
  };

  /* PRIMEIRA TELA (Walter, 16/12/2026: "a entrega inicial ta bem fora do padrao do cria").
     Na página solta, antes de escolher a foto ou a frase, mostra o começo no padrão
     do Cria Stories em vez do editor vazio. Dentro do post não precisa: já tem contexto. */
  const [comecou, setComecou] = useState(false);
  const [aba, setAba] = useState<"frase" | "estilo" | "cores">("frase");
  const emInicio = inline && !comecou && !foto && !frase.trim();

  /* ABAS E CHAVES NO PADRÃO NOVO (Walter, 29/12/2026: "Cria Frase está diferente
     das demais, todas precisam estar num padrão"). Eram segmentos colados com o
     escolhido em preto, o visual antigo. Agora são os botões grandes das outras
     telas (Ideias, Insights, Criando): 44px, cor cheia no escolhido e cor clara
     nos outros, no rosa do Mundo CRIA. Quem usa põe TOM_FRASE no contêiner. */
  const segmento = (ativo: boolean) => cn("min-w-0 h-11 rounded-2xl px-3 text-[0.8125rem] font-body font-extrabold leading-tight transition-colors disabled:opacity-40",
    ativo ? "tom-forte" : "tom-claro");

  const inputFoto = (
    <input ref={celRef} type="file" accept="image/*,.heic,.heif" hidden
      onChange={(e) => { const f = e.target.files?.[0]; if (f) { setComecou(true); void escolherFoto(f, "celular"); } e.target.value = ""; }} />
  );

  /* CELULAR (Walter, 16/12/2026: "esta otimizado para o mobile?"): a prévia fica
     pequena e grudada no topo, com os ajustes rolando embaixo. Assim a pessoa troca
     cor ou layout e vê na hora, sem rolar de volta. No computador ela fica do lado. */
  const celular = useIsMobile();
  const compacta = !inline || celular;
  const canvas = (
    <div className={compacta ? "shrink-0" : "mx-auto w-full"}
      style={compacta ? { width: proporcao === "9:16" ? 104 : 140 } : { maxWidth: proporcao === "9:16" ? 230 : 300 }}>
      <canvas ref={prenderCanvas} aria-label="Prévia da imagem. Arraste para mudar a posição"
        className={cn("w-full h-auto rounded-2xl border border-border shadow-sm bg-muted touch-none select-none", podeArrastar && "cursor-move")}
        onPointerDown={aoApertar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar} />
    </div>
  );

  const posicao = (
    <div className="flex flex-col items-center gap-2">
      <div className="flex items-center gap-2 w-full max-w-[300px]">
        <div className="grid flex-1 grid-cols-2 gap-2" style={TOM_FRASE} role="group" aria-label="O que o arraste move">
          <button type="button" className={segmento(alvo === "texto")} aria-pressed={alvo === "texto"} onClick={() => setAlvo("texto")}>Mover texto</button>
          <button type="button" className={segmento(alvo === "foto")} aria-pressed={alvo === "foto"} disabled={!foto} onClick={() => setAlvo("foto")}>Mover foto</button>
        </div>
        <button type="button" title="Voltar ao padrão" aria-label="Voltar ao padrão"
          className="grid place-items-center h-11 w-11 rounded-2xl border border-border bg-card text-muted-foreground hover:text-foreground shrink-0"
          onClick={() => { setPosTexto({ x: 0, y: 0 }); setEnquadre({ zoom: 1, x: 0, y: 0 }); }}><RefreshCw className="h-4 w-4" /></button>
      </div>
      {alvo === "texto" && textoFixo && (
        <p className="text-[0.75rem] font-body text-center text-muted-foreground">Neste layout o texto fica preso na faixa. Dá pra mover a foto.</p>
      )}
      {alvo === "foto" && foto && (
        <label className="flex items-center gap-2 text-[0.8125rem] font-body font-semibold">
          Zoom
          <input type="range" min={100} max={300} step={5} value={Math.round(enquadre.zoom * 100)}
            onChange={(e) => setEnquadre((q) => ({ ...q, zoom: Number(e.target.value) / 100 }))}
            className="w-40 accent-primary" aria-label="Zoom da foto" />
        </label>
      )}
      <p className="text-[0.75rem] font-body text-muted-foreground">
        {LAYOUTS.find((l) => l.id === layout)?.nome}{modo === "auto" ? " · escolhido pela Cria" : ""}
        {modo === "auto" && ordem.length > 1 && (
          <button type="button" className="ml-2 font-bold text-primary hover:underline" onClick={() => setPasso((p) => p + 1)}>Ver outro</button>
        )}
      </p>
    </div>
  );

  const previaCompacta = (
    <div className="flex gap-3 items-start">
      {canvas}
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="flex gap-1.5">
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5" style={TOM_FRASE} role="group" aria-label="O que o arraste move">
            <button type="button" className={cn(segmento(alvo === "texto"), "px-1 text-[0.75rem]")} aria-pressed={alvo === "texto"} onClick={() => setAlvo("texto")}>Texto</button>
            <button type="button" className={cn(segmento(alvo === "foto"), "px-1 text-[0.75rem]")} aria-pressed={alvo === "foto"} disabled={!foto} onClick={() => setAlvo("foto")}>Foto</button>
          </div>
          <button type="button" title="Voltar ao padrão" aria-label="Voltar ao padrão"
            className="grid place-items-center h-11 w-11 rounded-2xl border border-border bg-card text-muted-foreground shrink-0"
            onClick={() => { setPosTexto({ x: 0, y: 0 }); setEnquadre({ zoom: 1, x: 0, y: 0 }); }}><RefreshCw className="h-4 w-4" /></button>
        </div>
        {alvo === "foto" && foto ? (
          <input type="range" min={100} max={300} step={5} value={Math.round(enquadre.zoom * 100)}
            onChange={(e) => setEnquadre((q) => ({ ...q, zoom: Number(e.target.value) / 100 }))}
            className="w-full accent-primary" aria-label="Zoom da foto" />
        ) : (
          <p className="text-[0.71875rem] font-body text-muted-foreground leading-snug">
            {alvo === "texto" && textoFixo ? "Texto preso neste layout. Dá pra mover a foto." : "Arraste na prévia pra mudar de lugar."}
          </p>
        )}
        <p className="text-[0.71875rem] font-body text-muted-foreground truncate">
          {LAYOUTS.find((l) => l.id === layout)?.nome}
          {modo === "auto" && ordem.length > 1 && (
            <button type="button" className="ml-1.5 font-bold text-primary" onClick={() => setPasso((p) => p + 1)}>Ver outro</button>
          )}
        </p>
        <div className="flex flex-col gap-1.5">
          {onUsar && (
            <Button type="button" size="sm" className="rounded-full h-11 text-[0.8125rem]" disabled={!!salvando} onClick={usar}>
              {salvando === "usar" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Usar no post
            </Button>
          )}
          <Button type="button" size="sm" variant={onUsar ? "outline" : "default"} className="rounded-full h-11 text-[0.8125rem]" disabled={!!salvando} onClick={baixar}>
            {salvando === "baixar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar
          </Button>
        </div>
      </div>
    </div>
  );

  const abas = (
    <div className="grid grid-cols-3 gap-2" style={TOM_FRASE} role="tablist" aria-label="Ajustes">
      {([["frase", "Foto e frase"], ["estilo", "Estilo"], ["cores", "Cores"]] as const).map(([k, t]) => (
        <button key={k} type="button" role="tab" aria-selected={aba === k} className={segmento(aba === k)} onClick={() => setAba(k)}>{t}</button>
      ))}
    </div>
  );

  const botoes = (
    <div className="flex gap-2">
      <Button type="button" size="lg" variant={onUsar ? "outline" : "default"} className="flex-1 rounded-full" disabled={!!salvando} onClick={baixar}>
        {salvando === "baixar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar
      </Button>
      {onUsar && (
        <Button type="button" size="lg" className="flex-1 rounded-full" disabled={!!salvando} onClick={usar}>
          {salvando === "usar" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Usar no post
        </Button>
      )}
    </div>
  );

  const secFoto = (
    <div className="flex flex-col gap-2">
      <p className={rotulo}>Foto</p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button type="button" onClick={() => celRef.current?.click()}
          className={cn("shrink-0 h-[72px] w-16 rounded-xl border bg-card flex flex-col items-center justify-center gap-1 text-[0.6875rem] font-body font-semibold",
            fotoSel === "celular" ? "border-primary text-primary" : "border-border")}>
          {abrindoFoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{fotoSel === "celular" ? "Trocar" : "Galeria"}
        </button>
        {fotos.map((f) => (
          <button key={f.id} type="button" onClick={() => void escolherFoto(f.url, f.id)}
            className={cn("shrink-0 h-[72px] w-16 rounded-xl overflow-hidden border", fotoSel === f.id ? "border-primary ring-2 ring-primary/30" : "border-border")}>
            <img src={f.thumb} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
        <button type="button" onClick={() => { setFoto(null); setFotoSel("nenhuma"); }}
          className={cn("shrink-0 h-[72px] w-16 rounded-xl border bg-card flex flex-col items-center justify-center gap-1 text-[0.6875rem] font-body font-semibold",
            fotoSel === "nenhuma" ? "border-primary text-primary" : "border-border")}>
          <Type className="h-4 w-4" />Só texto
        </button>
      </div>
    </div>
  );

  const secFrase = (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className={rotulo}>Frase</p>
        <button type="button" disabled={adaptando} onClick={sugerir}
          className="-my-2 inline-flex min-h-11 items-center gap-1 text-[0.78125rem] font-body font-bold text-primary disabled:opacity-50">
          {adaptando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />} Sugerir com a Cria IA
        </button>
      </div>
      <Textarea value={frase} onChange={(e) => { setFrase(e.target.value); setPasso(0); }} rows={3} className="rounded-2xl bg-background text-[0.9375rem]"
        placeholder="Escreva a sua frase. Coloque *asterisco* em volta da palavra que quer destacar." />
      <p className={cn(rotulo, "pt-1 flex items-center gap-1")}><Sparkles className="h-3 w-3 text-primary" /> Em alta essa semana</p>
      <div className="flex flex-col gap-1.5">
        {modelos.slice(0, 5).map((m) => (
          <button key={m} type="button" disabled={adaptando} onClick={() => void adaptar(m)}
            className="min-h-11 text-left rounded-xl border border-border bg-background px-3 py-2.5 text-[0.8125rem] font-body text-foreground hover:border-primary/40 disabled:opacity-50">
            <Modelo texto={m} />
          </button>
        ))}
      </div>
      <p className="text-[0.71875rem] font-body text-muted-foreground">Toque numa frase e a Cria IA adapta pro assunto. O que está em rosa é o que muda.</p>
    </div>
  );

  const secEstilo = (
    <div className="flex flex-col gap-2.5">
      <p className={rotulo}>Estilo</p>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <button type="button" className={chip(familia === null)} onClick={() => { setFamilia(null); setModo("auto"); setPasso(0); }}>Todos</button>
        {FAMILIAS.map((f) => (
          <button key={f.id} type="button" className={chip(familia === f.id)} onClick={() => { setFamilia(f.id); setModo("auto"); setPasso(0); }}>{f.nome}</button>
        ))}
      </div>
      <p className={cn(rotulo, "pt-1")}>Layout</p>
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
        <button type="button" onClick={() => { setModo("auto"); setPasso(0); }}
          className="flex flex-col gap-1 text-left min-w-0">
          <span className={cn("grid place-items-center rounded-xl border bg-primary/10 text-primary", proporcao === "9:16" ? "aspect-[9/16]" : "aspect-[4/5]",
            modo === "auto" ? "border-primary ring-2 ring-primary/30" : "border-border")}>
            <Wand2 className="h-5 w-5" />
          </span>
          <span className="text-[0.6875rem] font-body font-semibold leading-tight">Automático</span>
        </button>
        {LAYOUTS.filter((l) => (!familia || l.familia === familia) && (foto || !PRECISA_FOTO.has(l.id))).map((l) => (
          <button key={l.id} type="button" title={l.dica} onClick={() => setModo(l.id)}
            className="flex flex-col gap-1 text-left min-w-0">
            <Miniatura layout={l.id} base={base} ativo={modo === l.id} prontas={fontesOk} />
            <span className="text-[0.6875rem] font-body font-semibold leading-tight truncate">{l.nome}</span>
          </button>
        ))}
      </div>
      <p className={cn(rotulo, "pt-1")}>Formato</p>
      <div className="grid grid-cols-2 gap-2 max-w-[360px]" style={TOM_FRASE} role="group" aria-label="Formato">
        {(["4:5", "9:16"] as Proporcao[]).map((p) => (
          <button key={p} type="button" aria-pressed={proporcao === p} className={cn(segmento(proporcao === p), "px-2 text-[0.78125rem]")} onClick={() => setProporcao(p)}>{p === "4:5" ? "Feed 4:5" : "Story e reels 9:16"}</button>
        ))}
      </div>
    </div>
  );

  const bolinha = (c: string, ativo: boolean, onClick: () => void) => (
    <button key={c} type="button" role="radio" aria-checked={ativo} aria-label={c} onClick={onClick}
      className={cn("h-11 w-11 rounded-full border border-border", ativo && "ring-2 ring-offset-2 ring-offset-card ring-primary")} style={{ background: c }} />
  );
  const arcoIris = (valor: string, aoMudar: (v: string) => void, rot: string) => (
    <label className="relative h-11 w-11 rounded-full border border-border overflow-hidden cursor-pointer" title="Escolher outra cor"
      style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}>
      <input type="color" value={valor} onChange={(e) => aoMudar(e.target.value.toUpperCase())} className="absolute inset-0 opacity-0 cursor-pointer" aria-label={rot} />
    </label>
  );

  const secCores = (
    <div className="flex flex-col gap-2.5">
      <p className={rotulo}>Cor de destaque</p>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Cor de destaque">
        {coresMarca.map((c) => bolinha(c, corFinal === c, () => setCor(c)))}
        {arcoIris(corFinal, setCor, "Outra cor de destaque")}
      </div>
      <p className={cn(rotulo, "pt-1")}>Cor do texto</p>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Cor do texto">
        <button type="button" className={chip(corTexto === "")} onClick={() => setCorTexto("")}>Padrão</button>
        {Array.from(new Set(["#FFFFFF", "#0A0A0A", "#F5F3E7", ...coresMarca])).slice(0, 7).map((c) => bolinha(c, corTexto === c, () => setCorTexto(c)))}
        {arcoIris(corTexto || "#FFFFFF", setCorTexto, "Outra cor de texto")}
      </div>
      <p className="text-[0.71875rem] font-body text-muted-foreground -mt-1">Nos layouts de caixa, muda a cor da caixa.</p>
      <p className={cn(rotulo, "pt-1")}>Efeitos</p>
      <label className="flex items-center gap-3 text-[0.8125rem] font-body font-semibold">
        Transparência
        <input type="range" min={0} max={80} step={5} value={transp} onChange={(e) => setTransp(Number(e.target.value))}
          className="flex-1 max-w-[200px] accent-primary" aria-label="Transparência das caixas e faixas" />
        <span className="tabular-nums w-9 text-muted-foreground font-normal">{transp}%</span>
      </label>
      {foto && (
        <label className="flex min-h-11 items-center gap-2 text-[0.8125rem] font-body font-semibold">
          <input type="checkbox" checked={escurecer} onChange={(e) => setEscurecer(e.target.checked)} className="accent-primary h-4 w-4" /> Escurecer a foto
        </label>
      )}
    </div>
  );

  const conteudoAba = aba === "frase" ? <>{secFoto}{secFrase}</> : aba === "estilo" ? secEstilo : secCores;

  if (inline) {
    if (emInicio) {
      return (
        <div className="rounded-[22px] bg-card border border-border px-4 py-8 md:py-10 text-center">
          {inputFoto}
          <h2 className="font-display font-extrabold text-[1.1875rem] md:text-[1.375rem] text-foreground">Sua foto com a frase que está em alta</h2>
          <p className="text-sm font-body text-muted-foreground max-w-[460px] mx-auto mt-1.5 mb-5">
            Escolha uma foto e a <b className="text-foreground">Cria IA</b> sugere a frase. Você escolhe o estilo e baixa pronta pra postar.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Button size="lg" className="rounded-full" onClick={() => celRef.current?.click()}>
              {abrindoFoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} Escolher foto
            </Button>
            <Button size="lg" variant="outline" className="rounded-full" onClick={() => { setComecou(true); setFotoSel("nenhuma"); }}>
              <Type className="h-4 w-4" /> Só com texto
            </Button>
          </div>
          <div className="hidden md:flex flex-wrap justify-center gap-2.5 mt-6">
            {[["1. A foto", "do celular ou do computador, ou sem foto"], ["2. A frase", "sua ou uma das que estão em alta, adaptada pela Cria IA"], ["3. O estilo", "layout, cores e posição do texto do seu jeito"]].map(([t, d]) => (
              <div key={t} className="w-[200px] rounded-2xl bg-muted/60 px-3 py-2.5 text-left text-[0.78125rem] font-body text-muted-foreground">
                <b className="block text-[0.8125rem] text-foreground">{t}</b>{d}
              </div>
            ))}
          </div>
          <div className="max-w-[520px] mx-auto mt-7 text-left">
            <p className={cn(rotulo, "flex items-center gap-1 mb-2")}><Sparkles className="h-3 w-3 text-primary" /> Frases em alta essa semana</p>
            <div className="flex flex-col gap-1.5">
              {modelos.slice(0, 4).map((m) => (
                <button key={m} type="button" disabled={adaptando} onClick={() => { setComecou(true); setFotoSel("nenhuma"); void adaptar(m); }}
                  className="min-h-11 text-left rounded-xl border border-border bg-background px-3 py-2.5 text-[0.84375rem] font-body text-foreground hover:border-primary/40 disabled:opacity-50">
                  <Modelo texto={m} />
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }
    if (celular) {
      return (
        <div className="flex flex-col gap-3">
          {inputFoto}
          {/* Gruda logo abaixo do topo do app (56px + a área segura do celular). */}
          <section className="sticky top-[calc(var(--topo-app)+57px)] z-30 rounded-[22px] bg-card border border-border p-3 shadow-sm">{previaCompacta}</section>
          <section className="rounded-[22px] bg-card border border-border p-4 flex flex-col gap-4 min-w-0">{abas}{conteudoAba}</section>
        </div>
      );
    }
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] md:items-start">
        {inputFoto}
        <section className="rounded-[22px] bg-card border border-border p-4 flex flex-col gap-3.5 min-w-0 md:sticky md:top-20">
          {canvas}
          {posicao}
          {botoes}
        </section>
        <section className="rounded-[22px] bg-card border border-border p-4 md:p-5 flex flex-col gap-4 min-w-0">{abas}{conteudoAba}</section>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 gap-0 max-h-[92dvh] overflow-y-auto rounded-[22px]">
        {inputFoto}
        {/* Dentro do post: mesma ideia do celular, prévia grudada em cima e abas embaixo. */}
        <div className="sticky top-0 z-10 bg-background border-b border-border p-4 pb-3 flex flex-col gap-3">
          {/* O X padrão da janela fica embaixo do cabeçalho grudado: este acompanha a rolagem. */}
          <div className="flex items-center justify-between gap-2">
            <DialogHeader><DialogTitle className="font-display font-extrabold text-left">Cria Frase</DialogTitle></DialogHeader>
            <DialogClose className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Fechar"><X className="h-4 w-4" /></DialogClose>
          </div>
          {previaCompacta}
        </div>
        <div className="p-4 flex flex-col gap-4">{abas}{conteudoAba}</div>
      </DialogContent>
    </Dialog>
  );
}

// Cor do Cria Frase: o rosa do grupo Mundo CRIA no menu (também na janela dentro do post).
const TOM_FRASE = tomVars("rosa");

// Layouts que só fazem sentido com foto (os mesmos que o Automático pula sem foto).
const PRECISA_FOTO = new Set<LayoutId>(["polaroid", "respiro", "manuscrita", "canto", "vidro"]);

/** Frase-modelo com o [que muda] em rosa, sem os colchetes. */
function Modelo({ texto }: { texto: string }) {
  const partes = texto.split(/\[([^\]]+)\]/);
  return <>{partes.map((p, i) => (i % 2 ? <span key={i} className="text-primary font-semibold">{p}</span> : <span key={i}>{p}</span>))}</>;
}

/** Miniatura do layout com a foto e a frase de agora. Redesenha com um respiro
    pra não travar enquanto a pessoa digita. */
function Miniatura({ layout, base, ativo, prontas }: { layout: LayoutId; base: Omit<Entrada, "layout">; ativo: boolean; prontas: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { proporcao, frase, foto, cor, corTexto, transparencia, nome, arroba, escurecer, enquadre } = base;
  useEffect(() => {
    const t = setTimeout(() => {
      const c = ref.current; if (!c) return;
      const esc = 0.15;
      c.width = Math.round(LARGURA * esc); c.height = Math.round(alturaDe(proporcao) * esc);
      const ctx = c.getContext("2d"); if (!ctx) return;
      ctx.setTransform(esc, 0, 0, esc, 0, 0);
      desenhar(ctx, { layout, proporcao, frase, foto, cor, corTexto, transparencia, nome, arroba, escurecer, enquadre, posTexto: { x: 0, y: 0 } });
    }, 250);
    return () => clearTimeout(t);
  }, [layout, proporcao, frase, foto, cor, corTexto, transparencia, nome, arroba, escurecer, enquadre, prontas]);
  return (
    <canvas ref={ref} aria-hidden
      className={cn("w-full h-auto rounded-xl border bg-muted", ativo ? "border-primary ring-2 ring-primary/30" : "border-border")} />
  );
}
