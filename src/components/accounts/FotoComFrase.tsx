/* CRIA MANCHETE, antes Cria Frase e Foto com frase (Walter, 16/12/2026: "onde a pessoa pode colocar a frase
   tambem se quiser e escolher o layout, pode vir automatico só com a foto
   etal... bem versatil").

   Abre do Cria Post (mídia do post). A pessoa escolhe a foto (do post, do
   celular ou nenhuma), escreve a frase ou pega uma em alta, e o layout fica
   no Automático: o Cria escolhe pela frase e pelo que o robô capas-em-alta
   mais viu nas capas que bombaram. Toca em "Outro" pra passar pro próximo.
   O desenho é o de src/lib/texto-na-foto.ts.

   Walter, 29/12/2026: "Cria Manchete ficou legal, mas preciso que voce aprimore
   esse editor, essas informacoes, essa estrutura pra ficar mais util e
   utilizavel". O que mudou nesta volta:
   - os passos viraram Foto, Manchete, Estilo e Pronto, com "Continuar" no fim;
   - formato quadrado 1:1 e a guia da área segura aparecendo ao arrastar;
   - botões Topo, Meio e Base, tamanho da letra e contraste automático;
   - desfazer, rascunho guardado ao sair da tela e foto grande reduzida;
   - o arquivo e a rota continuam com o nome antigo pra não quebrar link salvo. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Download, ImagePlus, Loader2, RefreshCw, RotateCcw, Share2, Sparkles, Type, Undo2, Wand2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { tomVars } from "@/lib/visualCriador";
import { toast } from "sonner";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useBrandItems } from "@/hooks/useBrandItems";
import { carregarFontes } from "@/lib/fontesSobDemanda";
import { dentroDoAppDeLoja, salvarArquivo } from "@/lib/salvarArquivo";
import {
  FAMILIAS, FORMATOS, LAYOUTS, LARGURA, TEXTO_FIXO, TEXTO_SOLTO, alternarDestaque, alturaDe, ancoraDe, avaliarFrase, carregarFoto,
  desenhar, escurecerPraLer, gerarArquivo, limitarPos, luz, luzDoFundo, luzSobTexto, margemSegura, ordemAutomatica, posPreset,
  prepararFontes, separarPalavras,
  type Ancora, type CaixaTexto, type Entrada, type Familia, type LayoutId, type Proporcao,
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

type Passo = "foto" | "frase" | "estilo" | "pronto";
const PASSOS: { id: Passo; nome: string }[] = [
  { id: "foto", nome: "Foto" }, { id: "frase", nome: "Manchete" }, { id: "estilo", nome: "Estilo" }, { id: "pronto", nome: "Pronto" },
];

/** Tudo que a pessoa ajusta, num objeto só: é o que o desfazer e o rascunho guardam. */
type Ajustes = {
  modo: "auto" | LayoutId;
  /** Família de estilo: filtra o Automático e a lista de layouts. null = todas. */
  familia: Familia | null;
  passo: number;
  proporcao: Proporcao;
  /** auto = a Cria escurece a foto só o que precisa pra letra dar leitura. */
  contraste: "auto" | "escuro" | "normal";
  cor: string;
  /** Cor do texto (ou da caixa, nos layouts de caixa). "" = padrão do layout. */
  corTexto: string;
  /** Transparência das caixas e faixas, em % (0 = sólido). */
  transp: number;
  /** Tamanho da letra em % do padrão do layout. */
  escala: number;
  posTexto: { x: number; y: number };
  enquadre: { zoom: number; x: number; y: number };
};
const AJUSTES_INICIAIS: Ajustes = {
  modo: "auto", familia: null, passo: 0, proporcao: "4:5", contraste: "auto", cor: "", corTexto: "", transp: 0, escala: 100,
  posTexto: { x: 0, y: 0 }, enquadre: { zoom: 1, x: 0, y: 0 },
};

/* RASCUNHO (Walter, 29/12/2026: não perder o trabalho se a pessoa sai e volta).
   Só na página solta: dentro do post cada abertura é de um post diferente.
   A memória guarda tudo, com a foto, enquanto o app está aberto (trocar de tela
   e voltar). O texto e os ajustes também vão pro aparelho e voltam depois de
   fechar o app; a foto não, porque é grande demais pra esse espaço. */
type Rascunho = { aj: Ajustes; frase: string; assunto: string };
const CHAVE_RASCUNHO = "cria-manchete-rascunho-v1";
let memoria: (Rascunho & { foto: HTMLImageElement | null; fotoSel: string | null }) | null = null;
function lerRascunho(): Rascunho | null {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO) ?? "null") as Partial<Rascunho> | null;
    if (!r || typeof r.frase !== "string") return null;
    return { aj: { ...AJUSTES_INICIAIS, ...(r.aj ?? {}) }, frase: r.frase, assunto: typeof r.assunto === "string" ? r.assunto : "" };
  } catch { return null; }
}

/** Lado a lado só a partir de 1024px: no tablet em pé a coluna de ajustes ficava espremida. */
function useTelaLarga() {
  const [larga, setLarga] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const ouvir = () => setLarga(m.matches);
    m.addEventListener("change", ouvir); ouvir();
    return () => m.removeEventListener("change", ouvir);
  }, []);
  return larga;
}

export function FotoComFrase({ open, onOpenChange, fotos, assunto, nome, arroba, onUsar, inline }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Imagens que já estão no post (bucket público). */
  fotos: FotoDoPost[];
  /** Título ou legenda do post (na página solta, o nicho do perfil): a IA usa pra adaptar a frase em alta. */
  assunto?: string;
  nome?: string;
  arroba?: string;
  /** Recebe o JPEG pronto (ex.: sobe como mídia do post). */
  /** Sem onUsar (página solta do Mundo CRIA) a arte só é baixada. */
  onUsar?: (arquivo: File) => Promise<void> | void;
  /** Na página do Mundo CRIA o editor fica na própria tela, sem janela por cima. */
  inline?: boolean;
}) {
  // Rascunho só é lido uma vez, na montagem.
  const [inicial] = useState(() => (inline ? memoria ?? lerRascunho() : null));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // A prévia nasce depois da tela inicial (e muda de lugar no celular): guardar o
  // elemento em estado faz o desenho rodar de novo quando ele aparece.
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const prenderCanvas = (el: HTMLCanvasElement | null) => { canvasRef.current = el; setCanvasEl(el); };
  const celRef = useRef<HTMLInputElement>(null);
  const abaRef = useRef<Passo>("foto");
  const [foto, setFoto] = useState<HTMLImageElement | null>(() => (inline ? memoria?.foto ?? null : null));
  const [fotoSel, setFotoSel] = useState<string | null>(() => (inline ? memoria?.fotoSel ?? null : null));
  const [abrindoFoto, setAbrindoFoto] = useState(false);
  const [erroFoto, setErroFoto] = useState("");
  const [frase, setFrase] = useState(inicial?.frase ?? "");
  const [assuntoDigitado, setAssuntoDigitado] = useState(inicial?.assunto ?? "");
  const [aj, setAj] = useState<Ajustes>(inicial?.aj ?? AJUSTES_INICIAIS);
  const { modo, familia, passo, proporcao, contraste, corTexto, transp, escala, posTexto, enquadre } = aj;
  const [adaptando, setAdaptando] = useState(false);
  // Última estrutura usada: "Outra versão" pede de novo com a mesma.
  const [ultimoModelo, setUltimoModelo] = useState("");
  const [verTodas, setVerTodas] = useState(false);
  const [salvando, setSalvando] = useState<"" | "baixar" | "usar">("");
  const [fontesOk, setFontesOk] = useState(false);
  const [arrastando, setArrastando] = useState(false);

  /* DESFAZER (Walter, 29/12/2026). Cada mudança que não é digitação guarda a
     foto de como estava antes (até 30). A digitação fica com o desfazer do
     próprio teclado. A foto entra por referência, não custa memória a mais. */
  type Instante = { aj: Ajustes; frase: string; foto: HTMLImageElement | null; fotoSel: string | null };
  const historico = useRef<Instante[]>([]);
  const agora = useRef<Instante>({ aj, frase, foto, fotoSel });
  agora.current = { aj, frase, foto, fotoSel };
  const [temDesfazer, setTemDesfazer] = useState(false);
  const marcar = useCallback(() => {
    historico.current = [...historico.current.slice(-29), agora.current];
    setTemDesfazer(true);
  }, []);
  const desfazer = () => {
    const antes = historico.current.pop();
    if (!antes) return;
    pular.current = true;
    setAj(antes.aj); setFrase(antes.frase); setFoto(antes.foto); setFotoSel(antes.fotoSel);
    setTemDesfazer(historico.current.length > 0);
  };
  /** Muda ajustes guardando o estado anterior pro desfazer. */
  const mudar = (parte: Partial<Ajustes>) => { marcar(); setAj((a) => ({ ...a, ...parte })); };
  /** Muda sem guardar (arraste e controle deslizante marcam uma vez só, no começo). */
  const mexer = (parte: Partial<Ajustes>) => setAj((a) => ({ ...a, ...parte }));

  const { brandItems } = useBrandItems();
  const coresMarca = useMemo(() => {
    const achadas = (brandItems ?? []).filter((i) => i.type === "cor")
      .map((i) => (i.name.match(HEX) ?? String(i.value ?? "").match(HEX))?.[1])
      .filter((h): h is string => !!h).map((h) => `#${h.toUpperCase()}`);
    return Array.from(new Set([...achadas, ...CORES_PADRAO])).slice(0, 8);
  }, [brandItems]);
  const corFinal = aj.cor || coresMarca[0] || "#FFCF03";
  // Walter, 16/12/2026: "ajustar onde é para aparecer o texto e pela propria foto".
  // Arrastar na prévia move o texto ou a foto, conforme o alvo escolhido.
  const [alvo, setAlvo] = useState<"texto" | "foto">("texto");
  const arraste = useRef<{ px: number; py: number; pos: { x: number; y: number }; enq: { zoom: number; x: number; y: number } } | null>(null);

  /* O que está em alta (Walter, 16/12/2026: a Gabriela viu frases dela aqui).
     Layouts: os mais vistos nas capas de hashtag das últimas 8 semanas (a RLS só
     libera origem 'hashtag'). Frases: só da curadoria (frases_em_alta), que guarda
     a estrutura usada por 3 contas ou mais, nunca a frase de alguém. */
  const { data: alta, isLoading: carregandoAlta } = useQuery({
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
  // reservas pra lista não ficar curta (Walter, 16/12/2026). Se a busca falhar,
  // as reservas sozinhas seguram a lista: a pessoa nunca fica sem saída.
  const modelos = useMemo(() => {
    const curadas = alta?.modelos ?? [];
    return curadas.length >= 8 ? curadas : Array.from(new Set([...curadas, ...MODELOS_RESERVA])).slice(0, 12);
  }, [alta?.modelos]);

  const ordem = useMemo(() => ordemAutomatica(frase, !!foto, alta?.ranking ?? [], familia), [frase, foto, alta?.ranking, familia]);
  const layout: LayoutId = modo === "auto" ? ordem[passo % ordem.length] : modo;
  const infoLayout = LAYOUTS.find((l) => l.id === layout);

  useEffect(() => {
    if (!open) return;
    carregarFontes(["Anton", "Playfair Display"]);
    let vivo = true;
    // Espera as fontes da folha nova chegarem; sem isso a prévia sai em Arial.
    const t = setTimeout(() => { void prepararFontes().then(() => { if (vivo) setFontesOk(true); }); }, 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [open]);

  // Abre já com a primeira foto do post, se tiver.
  useEffect(() => {
    if (open && !fotoSel && fotos[0]) void escolherFoto(fotos[0].url, fotos[0].id, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /* CONTRASTE AUTOMÁTICO: mede a claridade da foto em faixas (canvas minúsculo,
     com um respiro pra não rodar a cada pixel de arraste) e escurece só o que
     falta pra letra dar leitura, e só nos layouts de letra solta na foto. */
  const [faixas, setFaixas] = useState<number[]>([]);
  useEffect(() => {
    if (!foto) { setFaixas([]); return; }
    const t = setTimeout(() => setFaixas(luzDoFundo({ foto, proporcao, enquadre })), 120);
    return () => clearTimeout(t);
  }, [foto, proporcao, enquadre]);
  const [caixa, setCaixa] = useState<CaixaTexto | null>(null);
  const escurecerAuto = foto && TEXTO_SOLTO.has(layout) ? escurecerPraLer(luzSobTexto(faixas, caixa, proporcao), luz(corTexto || "#FFFFFF")) : 0;
  // "Escurecer" apaga a foto inteira (escolha da pessoa); o automático põe só uma sombra atrás do texto.
  const escurecer = foto && contraste === "escuro" ? 0.35 : 0;
  const topoCaixa = caixa?.topo, baseCaixa = caixa?.base;
  const leitura = useMemo(() => (contraste === "auto" && escurecerAuto > 0 && topoCaixa !== undefined && baseCaixa !== undefined
    ? { topo: topoCaixa, base: baseCaixa, forca: escurecerAuto } : undefined), [contraste, escurecerAuto, topoCaixa, baseCaixa]);

  const entrada: Entrada = useMemo(() => ({
    layout, proporcao, frase, foto, cor: corFinal, corTexto: corTexto || undefined, transparencia: transp / 100,
    nome, arroba, escurecer, posTexto, enquadre, escala: escala / 100, leitura,
  }), [layout, proporcao, frase, foto, corFinal, corTexto, transp, nome, arroba, escurecer, posTexto, enquadre, escala, leitura]);

  // Desenha no próximo quadro: vários ajustes no mesmo instante (arraste) viram um desenho só.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const quadro = requestAnimationFrame(() => {
      const H = alturaDe(entrada.proporcao);
      if (c.width !== LARGURA) c.width = LARGURA;
      if (c.height !== H) c.height = H;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const cx = desenhar(ctx, entrada);
      setCaixa((antes) => (antes && cx && Math.abs(antes.topo - cx.topo) < 1 && Math.abs(antes.base - cx.base) < 1 ? antes : cx));
    });
    return () => cancelAnimationFrame(quadro);
  }, [entrada, fontesOk, open, canvasEl]);

  // Guarda o rascunho (página solta). No aparelho vai com um respiro, pra não gravar a cada letra.
  useEffect(() => {
    if (!inline) return;
    memoria = { aj, frase, assunto: assuntoDigitado, foto, fotoSel };
    const t = setTimeout(() => {
      try { localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ aj, frase, assunto: assuntoDigitado })); } catch { /* aparelho sem espaço: segue só na memória */ }
    }, 400);
    return () => clearTimeout(t);
  }, [inline, aj, frase, assuntoDigitado, foto, fotoSel]);

  async function escolherFoto(origem: File | string, id: string, desfazivel = true) {
    setAbrindoFoto(true); setErroFoto("");
    try {
      const nova = await carregarFoto(origem);
      if (desfazivel) marcar();
      setFoto(nova); setFotoSel(id);
      // Na aba da foto, o arraste já passa a enquadrar a foto que acabou de entrar.
      if (abaRef.current === "foto") setAlvo("foto");
    } catch (e) { setErroFoto((e as Error).message); }
    finally { setAbrindoFoto(false); }
  }

  const assuntoFinal = (assuntoDigitado.trim() || assunto || "").slice(0, 500);
  async function adaptar(modelo: string) {
    setAdaptando(true); setUltimoModelo(modelo);
    try {
      const { data, error } = await supabase.functions.invoke("capas-em-alta", { body: { acao: "adaptar", modelo, assunto: assuntoFinal } });
      if (error || !data?.frase) throw new Error();
      marcar(); setFrase(String(data.frase)); mexer({ passo: 0 });
    } catch {
      // Sem IA agora: deixa o modelo pra pessoa completar os [colchetes].
      marcar(); setFrase(modelo); mexer({ passo: 0 });
      toast("A Cria IA não respondeu agora. Complete o que está entre colchetes com o seu assunto.");
    } finally { setAdaptando(false); }
  }

  const sugerir = () => void adaptar(modelos[Math.floor(Math.random() * modelos.length)]);

  async function arquivo() {
    if (!frase.trim()) { toast.error("Escreva a manchete antes de salvar."); setAba("frase"); return null; }
    return gerarArquivo(entrada);
  }

  const noApp = dentroDoAppDeLoja();
  async function baixar() {
    setSalvando("baixar");
    try {
      const f = await arquivo();
      if (!f) return;
      await salvarArquivo(f, f.name, "Cria Manchete");
      if (!noApp) toast.success("Imagem baixada.");
    }
    catch (e) { toast.error((e as Error).message || "Não deu pra salvar a imagem. Tente de novo."); }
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
    } catch (e) { toast.error((e as Error).message || "Não deu pra mandar pro post. Tente de novo."); }
    finally { setSalvando(""); }
  }

  // Pílula de 44px e linha fina, igual às pílulas de rede das Tendências (Walter, 29/12/2026).
  const chip = (ativo: boolean) =>
    `shrink-0 inline-flex items-center h-11 rounded-full border px-4 text-[0.8125rem] font-body font-bold transition-colors disabled:opacity-40 ${ativo ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground hover:border-primary/40"}`;
  // Rótulo de seção no padrão das telas do Mundo CRIA (Walter, 16/12/2026: "precisa ter a cara do Cria").
  const rotulo = "text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground";
  const ajuda = "text-[0.75rem] font-body text-muted-foreground leading-snug";
  const quadrado = "grid place-items-center h-11 w-11 rounded-2xl border border-border bg-card text-muted-foreground hover:text-foreground shrink-0 disabled:opacity-40";

  // Layout ou formato novo começa com o texto no lugar padrão dele; foto nova, centralizada.
  // Compara com o anterior (e não na montagem) pra não apagar a posição do rascunho.
  const pular = useRef(false);
  const anterior = useRef({ layout, proporcao, foto });
  useEffect(() => {
    const a = anterior.current;
    anterior.current = { layout, proporcao, foto };
    // Desfazer devolve o estado inteiro: não pode ser zerado logo em seguida.
    if (pular.current) { pular.current = false; return; }
    if (a.layout !== layout || a.proporcao !== proporcao) mexer({ posTexto: { x: 0, y: 0 } });
    if (a.foto !== foto) mexer({ enquadre: { zoom: 1, x: 0, y: 0 } });
    // Sem lista de dependências de propósito: roda a cada desenho pra baixar a
    // bandeira do desfazer mesmo quando ele não mudou layout, formato nem foto.
  });

  const textoFixo = TEXTO_FIXO.has(layout);
  const podeArrastar = alvo === "foto" ? !!foto : !textoFixo;
  const aoApertar = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!podeArrastar) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    marcar();
    setArrastando(true);
    arraste.current = { px: ev.clientX, py: ev.clientY, pos: posTexto, enq: enquadre };
  };
  const aoMover = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const a = arraste.current; if (!a) return;
    const r = ev.currentTarget.getBoundingClientRect();
    const fx = (ev.clientX - a.px) / r.width, fy = (ev.clientY - a.py) / r.height;
    if (alvo === "texto") mexer({ posTexto: limitarPos({ x: a.pos.x + fx, y: a.pos.y + fy }) });
    else {
      // A foto acompanha o dedo: converte o arraste em fração da sobra da foto
      // (o que passa da moldura). Sem sobra naquele eixo, não mexe.
      if (!foto) return;
      const W = ev.currentTarget.width, H = ev.currentTarget.height;
      const esc = Math.max(W / foto.naturalWidth, H / foto.naturalHeight) * a.enq.zoom;
      const sobraX = foto.naturalWidth * esc - W, sobraY = foto.naturalHeight * esc - H;
      const lim = (v: number) => Math.max(-1, Math.min(1, v));
      mexer({ enquadre: {
        ...a.enq,
        x: sobraX > 1 ? lim(a.enq.x - (2 * fx * W) / sobraX) : 0,
        y: sobraY > 1 ? lim(a.enq.y - (2 * fy * H) / sobraY) : 0,
      } });
    }
  };
  const aoSoltar = () => { arraste.current = null; setArrastando(false); };

  // Tudo que a arte precisa, menos o layout: serve pras miniaturas (sempre no lugar padrão).
  // Sem a faixa de leitura: ela é medida pro layout da prévia grande, não pro de cada miniatura.
  const base: Omit<Entrada, "layout"> = { ...entrada, posTexto: { x: 0, y: 0 }, leitura: undefined };

  /* PRIMEIRA TELA (Walter, 16/12/2026: "a entrega inicial ta bem fora do padrao do cria").
     Na página solta, antes de escolher a foto ou a frase, mostra o começo no padrão
     do Cria Stories em vez do editor vazio. Dentro do post não precisa: já tem contexto. */
  const [comecou, setComecou] = useState(false);
  const [aba, setAbaBruta] = useState<Passo>("foto");
  abaRef.current = aba;
  // Na aba da foto o arraste enquadra a foto; nas outras, move o texto.
  const setAba = (p: Passo) => { setAbaBruta(p); setAlvo(p === "foto" && foto ? "foto" : "texto"); };
  const emInicio = inline && !comecou && !foto && !frase.trim();

  const recomecar = () => {
    marcar();
    setAj(AJUSTES_INICIAIS); setFrase(""); setFoto(null); setFotoSel(null); setErroFoto(""); setUltimoModelo("");
    setAbaBruta("foto"); setAlvo("texto"); setComecou(true);
    toast("Começou do zero.", { action: { label: "Desfazer", onClick: desfazer } });
  };

  /* ABAS E CHAVES NO PADRÃO NOVO (Walter, 29/12/2026: "Cria Frase está diferente
     das demais, todas precisam estar num padrão"). Eram segmentos colados com o
     escolhido em preto, o visual antigo. Agora são os botões grandes das outras
     telas (Ideias, Insights, Criando): 44px, cor cheia no escolhido e cor clara
     nos outros, no rosa do Mundo CRIA. Quem usa põe TOM_FRASE no contêiner. */
  const segmento = (ativo: boolean) => cn("min-w-0 h-11 rounded-2xl px-3 text-[0.8125rem] font-body font-extrabold leading-tight transition-colors disabled:opacity-40",
    ativo ? "tom-forte" : "tom-claro");
  const segMenor = (ativo: boolean) => cn(segmento(ativo), "px-1 text-[0.75rem]");

  const inputFoto = (
    <input ref={celRef} type="file" accept="image/*,.heic,.heif" hidden
      onChange={(e) => { const f = e.target.files?.[0]; if (f) { setComecou(true); void escolherFoto(f, "celular"); } e.target.value = ""; }} />
  );

  /* CELULAR (Walter, 16/12/2026: "esta otimizado para o mobile?"): a prévia fica
     pequena e grudada no topo, com os ajustes rolando embaixo. Assim a pessoa troca
     cor ou layout e vê na hora, sem rolar de volta. A partir de 1024px ela fica do lado. */
  const larga = useTelaLarga();
  const compacta = !inline || !larga;
  const margem = margemSegura(proporcao);
  const larguraCompacta = proporcao === "9:16" ? 104 : proporcao === "1:1" ? 148 : 140;
  const canvas = (
    <div className={cn("relative", compacta ? "shrink-0" : "mx-auto w-full")}
      style={compacta ? { width: larguraCompacta } : { maxWidth: proporcao === "9:16" ? 240 : 320 }}>
      <canvas ref={prenderCanvas} aria-label={alvo === "foto" ? "Prévia da imagem. Arraste para enquadrar a foto" : "Prévia da imagem. Arraste para mover o texto"}
        className={cn("block w-full h-auto rounded-2xl border border-border shadow-sm bg-muted touch-none select-none", podeArrastar && "cursor-move")}
        onPointerDown={aoApertar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar} />
      {/* Guia da área segura: aparece só enquanto arrasta o texto, pra não poluir a prévia. */}
      {arrastando && alvo === "texto" && (
        <div aria-hidden className="pointer-events-none absolute rounded-md border border-dashed border-white/90 mix-blend-difference"
          style={{ top: `${margem.topo * 100}%`, bottom: `${margem.base * 100}%`, left: `${margem.lado * 100}%`, right: `${margem.lado * 100}%` }} />
      )}
      {abrindoFoto && (
        <div className="absolute inset-0 grid place-items-center rounded-2xl bg-background/70" role="status" aria-label="Abrindo a foto">
          <Loader2 className="h-5 w-5 animate-spin text-foreground" />
        </div>
      )}
    </div>
  );

  const ancora = caixa && !textoFixo ? ancoraDe(caixa, proporcao) : null;
  const irPara = (a: Ancora) => { if (caixa) mudar({ posTexto: posPreset(caixa, proporcao, a, posTexto) }); };
  const voltarPadrao = () => mudar({ posTexto: { x: 0, y: 0 }, enquadre: { zoom: 1, x: 0, y: 0 }, escala: 100 });
  const zoom = (
    <label className="flex min-h-11 items-center gap-2 text-[0.8125rem] font-body font-semibold">
      Zoom
      <input type="range" min={100} max={300} step={5} value={Math.round(enquadre.zoom * 100)} onPointerDown={marcar}
        onChange={(e) => mexer({ enquadre: { ...enquadre, zoom: Number(e.target.value) / 100 } })}
        className="min-w-0 flex-1 accent-primary" aria-label="Zoom da foto" />
    </label>
  );
  const posicoes = (
    <div className="grid grid-cols-3 gap-1.5" style={TOM_FRASE} role="group" aria-label="Posição do texto">
      {(["topo", "meio", "base"] as Ancora[]).map((a) => (
        <button key={a} type="button" disabled={textoFixo || !caixa} aria-pressed={ancora === a} className={segMenor(ancora === a)} onClick={() => irPara(a)}>
          {a === "topo" ? "Topo" : a === "meio" ? "Meio" : "Base"}
        </button>
      ))}
    </div>
  );
  // Controles que andam junto da prévia: o que o arraste move, posição, desfazer e trocar de estilo.
  const controles = (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="grid grid-cols-2 gap-1.5" style={TOM_FRASE} role="group" aria-label="O que o arraste move">
        <button type="button" className={segMenor(alvo === "texto")} aria-pressed={alvo === "texto"} onClick={() => setAlvo("texto")}>Mover texto</button>
        <button type="button" className={segMenor(alvo === "foto")} aria-pressed={alvo === "foto"} disabled={!foto} onClick={() => setAlvo("foto")}>Mover foto</button>
      </div>
      {alvo === "foto" && foto ? zoom : posicoes}
      <div className="flex items-center gap-1.5">
        <button type="button" className={quadrado} disabled={!temDesfazer} onClick={desfazer} title="Desfazer" aria-label="Desfazer a última mudança"><Undo2 className="h-4 w-4" /></button>
        <button type="button" className={quadrado} onClick={voltarPadrao} title="Posição e tamanho padrão" aria-label="Voltar posição, zoom e tamanho ao padrão"><RefreshCw className="h-4 w-4" /></button>
        {modo === "auto" && ordem.length > 1 && (
          <button type="button" className="min-w-0 flex-1 h-11 rounded-2xl border border-border bg-card px-2 text-[0.75rem] font-body font-bold text-foreground truncate"
            onClick={() => mudar({ passo: passo + 1 })} title="Passa pro próximo estilo que combina com a manchete" aria-label="Outro estilo">{compacta ? "Outro" : "Outro estilo"}</button>
        )}
      </div>
      <p className={cn(ajuda, "truncate")} aria-live="polite">
        {alvo === "texto" && textoFixo ? "Texto preso neste estilo. Dá pra mover a foto." : `${infoLayout?.nome ?? ""}${modo === "auto" ? " · automático" : ""}`}
      </p>
    </div>
  );

  const previaCompacta = <div className="flex gap-3 items-start">{canvas}{controles}</div>;

  const abas = (
    <div className="grid grid-cols-4 gap-1.5" style={TOM_FRASE} role="tablist" aria-label="Passos">
      {PASSOS.map((p) => (
        <button key={p.id} type="button" role="tab" aria-selected={aba === p.id} className={segMenor(aba === p.id)} onClick={() => setAba(p.id)}>{p.nome}</button>
      ))}
    </div>
  );

  const rotuloSalvar = noApp ? "Salvar ou enviar" : "Baixar";
  const IconeSalvar = noApp ? Share2 : Download;
  const semFrase = !frase.trim();
  const botoes = (
    <div className="flex flex-col gap-2 sm:flex-row">
      {onUsar && (
        <Button type="button" size="lg" className="flex-1 rounded-full" disabled={!!salvando || semFrase} onClick={usar}>
          {salvando === "usar" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Usar neste post
        </Button>
      )}
      <Button type="button" size="lg" variant={onUsar ? "outline" : "default"} className="flex-1 rounded-full" disabled={!!salvando || semFrase} onClick={baixar}>
        {salvando === "baixar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <IconeSalvar className="h-4 w-4" />} {rotuloSalvar}
      </Button>
    </div>
  );

  const continuar = (para: Passo, texto: string) => (
    <Button type="button" variant="outline" className="h-11 rounded-full self-stretch sm:self-end" onClick={() => setAba(para)}>
      {texto} <ArrowRight className="h-4 w-4" />
    </Button>
  );

  const miniFoto = "shrink-0 h-[72px] w-16 rounded-xl border bg-card flex flex-col items-center justify-center gap-1 text-[0.6875rem] font-body font-semibold";
  const secFoto = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <p className={rotulo}>Foto</p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button type="button" disabled={abrindoFoto} onClick={() => celRef.current?.click()}
            className={cn(miniFoto, fotoSel === "celular" ? "border-primary text-primary" : "border-border")}>
            {abrindoFoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{fotoSel === "celular" ? "Trocar" : "Galeria"}
          </button>
          {fotos.map((f) => (
            <button key={f.id} type="button" aria-label="Usar esta foto do post" aria-pressed={fotoSel === f.id} onClick={() => void escolherFoto(f.url, f.id)}
              className={cn("shrink-0 h-[72px] w-16 rounded-xl overflow-hidden border", fotoSel === f.id ? "border-primary ring-2 ring-primary/30" : "border-border")}>
              <img src={f.thumb} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
          <button type="button" aria-pressed={fotoSel === "nenhuma"} onClick={() => { marcar(); setFoto(null); setFotoSel("nenhuma"); setErroFoto(""); setAlvo("texto"); }}
            className={cn(miniFoto, fotoSel === "nenhuma" ? "border-primary text-primary" : "border-border")}>
            <Type className="h-4 w-4" />Só texto
          </button>
        </div>
        {erroFoto && (
          <div role="alert" className="flex flex-col gap-2 rounded-2xl border border-destructive/40 bg-destructive/5 p-3 text-[0.8125rem] font-body text-foreground">
            {erroFoto}
            <Button type="button" size="sm" variant="outline" className="h-11 rounded-full self-start" onClick={() => celRef.current?.click()}>Escolher outra foto</Button>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <p className={rotulo}>Formato</p>
        <div className="grid grid-cols-3 gap-1.5" style={TOM_FRASE} role="group" aria-label="Formato">
          {FORMATOS.map((f) => (
            <button key={f.id} type="button" aria-pressed={proporcao === f.id} onClick={() => mudar({ proporcao: f.id })}
              className={cn(segmento(proporcao === f.id), "h-auto min-h-[52px] px-1 py-1.5 flex flex-col items-center justify-center gap-0.5")}>
              <span className="text-[0.78125rem]">{f.nome}</span>
              <span className="text-[0.6875rem] font-semibold opacity-80">{f.id}</span>
            </button>
          ))}
        </div>
      </div>
      {foto && (
        <div className="flex flex-col gap-1">
          <p className={rotulo}>Enquadrar</p>
          {zoom}
          <p className={ajuda}>Arraste a foto na prévia pra escolher o que aparece.</p>
        </div>
      )}
      {continuar("frase", "Continuar: manchete")}
    </div>
  );

  const nota = avaliarFrase(frase, infoLayout?.maxPalavras ?? 99);
  const palavras = useMemo(() => separarPalavras(frase), [frase]);
  const secFrase = (
    <div className="flex flex-col gap-3">
      {inline && (
        <label className="flex flex-col gap-1.5">
          <span className={rotulo}>Assunto do post</span>
          <Input value={assuntoDigitado} onChange={(e) => setAssuntoDigitado(e.target.value.slice(0, 200))} className="h-11 rounded-2xl bg-background text-[0.9375rem]"
            placeholder={assunto ? `Ex.: ${assunto}` : "Ex.: rotina de treino em casa"} />
          <span className={ajuda}>A Cria IA usa o assunto pra adaptar a manchete.</span>
        </label>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="manchete-texto" className={rotulo}>Manchete</label>
        <Textarea id="manchete-texto" value={frase} onChange={(e) => { setFrase(e.target.value); if (passo) mexer({ passo: 0 }); }} rows={3} className="rounded-2xl bg-background text-[0.9375rem]"
          placeholder="Escreva a manchete. Enter quebra a linha onde você quiser." />
        <p className={cn(ajuda, nota.nivel === "demais" && "text-destructive font-semibold")} aria-live="polite">
          {nota.nivel === "vazia" ? "Até 10 palavras é o que mais para o dedo."
            : nota.nivel === "boa" ? `${nota.palavras} ${nota.palavras === 1 ? "palavra" : "palavras"}. Curta, do jeito que funciona.`
            : nota.nivel === "longa" ? `${nota.palavras} palavras. Se der, corte pra até 10.`
            : `${nota.palavras} palavras: passou do que cabe em ${infoLayout?.nome ?? "este estilo"} (até ${infoLayout?.maxPalavras}). Corte ou troque o estilo.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="h-11 rounded-full" disabled={adaptando} onClick={sugerir}>
            {adaptando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} Sugerir com a Cria IA
          </Button>
          {ultimoModelo && (
            <Button type="button" variant="outline" className="h-11 rounded-full" disabled={adaptando} onClick={() => void adaptar(ultimoModelo)}>
              <RotateCcw className="h-4 w-4" /> Outra versão
            </Button>
          )}
        </div>
      </div>
      {palavras.length > 1 && palavras.length <= 16 && (
        <div className="flex flex-col gap-1.5">
          <p className={rotulo}>Destacar uma palavra</p>
          <div className="flex flex-wrap gap-1.5">
            {palavras.map((w) => (
              <button key={w.indice} type="button" aria-pressed={w.destaque} className={cn(chip(w.destaque), "px-3")}
                onClick={() => { marcar(); setFrase(alternarDestaque(frase, w.indice)); }}>{w.texto.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "") || w.texto}</button>
            ))}
          </div>
          <p className={ajuda}>A palavra escolhida sai na sua cor de destaque, nos estilos que têm destaque.</p>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <p className={cn(rotulo, "flex items-center gap-1")}><Sparkles className="h-3 w-3 text-primary" /> Em alta essa semana</p>
        {carregandoAlta ? (
          <div className="flex flex-col gap-1.5" role="status" aria-label="Carregando as manchetes em alta">
            {[0, 1, 2].map((i) => <div key={i} className="h-11 rounded-xl bg-muted animate-pulse motion-reduce:animate-none" />)}
          </div>
        ) : (
          <>
            {modelos.slice(0, verTodas ? 12 : 4).map((m) => (
              <button key={m} type="button" disabled={adaptando} onClick={() => void adaptar(m)}
                className="min-h-11 text-left rounded-xl border border-border bg-background px-3 py-2.5 text-[0.8125rem] font-body text-foreground hover:border-primary/40 disabled:opacity-50">
                <Modelo texto={m} />
              </button>
            ))}
            {modelos.length > 4 && (
              <button type="button" className="min-h-11 self-start text-[0.8125rem] font-body font-bold text-primary" onClick={() => setVerTodas((v) => !v)}>
                {verTodas ? "Ver menos" : `Ver mais ${modelos.length - 4}`}
              </button>
            )}
          </>
        )}
        <p className={ajuda}>Toque numa e a Cria IA adapta pro seu assunto. O que está em rosa é o que muda.</p>
      </div>
      {continuar("estilo", "Continuar: estilo")}
    </div>
  );

  const bolinha = (c: string, ativo: boolean, onClick: () => void) => (
    <button key={c} type="button" role="radio" aria-checked={ativo} aria-label={c} onClick={onClick}
      className={cn("h-11 w-11 rounded-full border border-border", ativo && "ring-2 ring-offset-2 ring-offset-card ring-primary")} style={{ background: c }} />
  );
  const arcoIris = (valor: string, aoMudar: (v: string) => void, rot: string) => (
    <label className="relative h-11 w-11 rounded-full border border-border overflow-hidden cursor-pointer" title="Escolher outra cor"
      style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}>
      <input type="color" value={valor} onPointerDown={marcar} onChange={(e) => aoMudar(e.target.value.toUpperCase())} className="absolute inset-0 opacity-0 cursor-pointer" aria-label={rot} />
    </label>
  );

  const secEstilo = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <p className={rotulo}>Estilo</p>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button type="button" className={chip(familia === null)} aria-pressed={familia === null} onClick={() => mudar({ familia: null, modo: "auto", passo: 0 })}>Todos</button>
          {FAMILIAS.map((f) => (
            <button key={f.id} type="button" className={chip(familia === f.id)} aria-pressed={familia === f.id} onClick={() => mudar({ familia: f.id, modo: "auto", passo: 0 })}>{f.nome}</button>
          ))}
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-6 gap-2">
          <button type="button" aria-pressed={modo === "auto"} onClick={() => mudar({ modo: "auto", passo: 0 })}
            className="flex flex-col gap-1 text-left min-w-0">
            <span className={cn("grid place-items-center rounded-xl border bg-primary/10 text-primary", FORMATOS.find((f) => f.id === proporcao)?.classe,
              modo === "auto" ? "border-primary ring-2 ring-primary/30" : "border-border")}>
              <Wand2 className="h-5 w-5" />
            </span>
            <span className="text-[0.6875rem] font-body font-semibold leading-tight">Automático</span>
          </button>
          {LAYOUTS.filter((l) => (!familia || l.familia === familia) && (foto || !PRECISA_FOTO.has(l.id))).map((l) => (
            <button key={l.id} type="button" title={l.dica} aria-pressed={modo === l.id} onClick={() => mudar({ modo: l.id })}
              className="flex flex-col gap-1 text-left min-w-0">
              <Miniatura layout={l.id} base={base} ativo={modo === l.id} prontas={fontesOk} />
              <span className="text-[0.6875rem] font-body font-semibold leading-tight truncate">{l.nome}</span>
            </button>
          ))}
        </div>
        {infoLayout && <p className={ajuda}><b className="text-foreground">{infoLayout.nome}:</b> {infoLayout.dica.replace(/\. Marque com \*asteriscos\*/, "")}.</p>}
      </div>
      <div className="flex flex-col gap-2">
        <p className={rotulo}>Texto</p>
        <label className="flex min-h-11 items-center gap-3 text-[0.8125rem] font-body font-semibold">
          Tamanho
          <input type="range" min={70} max={140} step={5} value={escala} onPointerDown={marcar} onChange={(e) => mexer({ escala: Number(e.target.value) })}
            className="min-w-0 flex-1 max-w-[240px] accent-primary" aria-label="Tamanho da letra" />
          <span className="tabular-nums w-10 text-muted-foreground font-normal">{escala}%</span>
        </label>
      </div>
      <div className="flex flex-col gap-2">
        <p className={rotulo}>Cor de destaque</p>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Cor de destaque">
          {coresMarca.map((c) => bolinha(c, corFinal === c, () => mudar({ cor: c })))}
          {arcoIris(corFinal, (v) => mexer({ cor: v }), "Outra cor de destaque")}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className={rotulo}>Cor do texto</p>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Cor do texto">
          <button type="button" className={chip(corTexto === "")} aria-pressed={corTexto === ""} onClick={() => mudar({ corTexto: "" })}>Padrão</button>
          {Array.from(new Set(["#FFFFFF", "#0A0A0A", "#F5F3E7", ...coresMarca])).slice(0, 7).map((c) => bolinha(c, corTexto === c, () => mudar({ corTexto: c })))}
          {arcoIris(corTexto || "#FFFFFF", (v) => mexer({ corTexto: v }), "Outra cor de texto")}
        </div>
        <p className={ajuda}>Nos estilos de caixa, muda a cor da caixa.</p>
      </div>
      {foto && (
        <div className="flex flex-col gap-2">
          <p className={rotulo}>Leitura em cima da foto</p>
          <div className="grid grid-cols-3 gap-1.5" style={TOM_FRASE} role="group" aria-label="Leitura em cima da foto">
            {([["auto", "Automática"], ["escuro", "Escurecer tudo"], ["normal", "Sem ajuste"]] as const).map(([k, t]) => (
              <button key={k} type="button" aria-pressed={contraste === k} className={segMenor(contraste === k)} onClick={() => mudar({ contraste: k })}>{t}</button>
            ))}
          </div>
          {contraste === "auto" && (
            <p className={ajuda}>{escurecerAuto > 0 ? "A foto é clara atrás do texto: entrou uma sombra suave só ali." : "O texto já dá leitura nesta foto."}</p>
          )}
        </div>
      )}
      {LAYOUTS_COM_FORMA.has(layout) && (
        <label className="flex min-h-11 items-center gap-3 text-[0.8125rem] font-body font-semibold">
          Transparência
          <input type="range" min={0} max={80} step={5} value={transp} onPointerDown={marcar} onChange={(e) => mexer({ transp: Number(e.target.value) })}
            className="min-w-0 flex-1 max-w-[240px] accent-primary" aria-label="Transparência das caixas e faixas" />
          <span className="tabular-nums w-10 text-muted-foreground font-normal">{transp}%</span>
        </label>
      )}
      {continuar("pronto", "Continuar: pronto")}
    </div>
  );

  const formato = FORMATOS.find((f) => f.id === proporcao);
  const secPronto = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <p className={rotulo}>Pronto pra postar</p>
        <p className="text-[0.875rem] font-body text-foreground">
          {formato?.nome} {proporcao}, {formato?.uso} px, em JPG.
        </p>
      </div>
      {semFrase && (
        <div className="flex flex-col gap-2 rounded-2xl bg-muted/60 p-3 text-[0.8125rem] font-body text-foreground">
          Falta a manchete.
          <Button type="button" size="sm" variant="outline" className="h-11 rounded-full self-start" onClick={() => setAba("frase")}>Escrever a manchete</Button>
        </div>
      )}
      {nota.nivel === "demais" && (
        <p className={cn(ajuda, "text-destructive font-semibold")}>A manchete passou do que cabe neste estilo. Confira a prévia antes de salvar.</p>
      )}
      {botoes}
      {noApp && <p className={ajuda}>Abre a folha do celular: salve nas fotos ou mande direto pra onde quiser.</p>}
      <button type="button" className="min-h-11 self-start inline-flex items-center gap-1.5 text-[0.8125rem] font-body font-bold text-muted-foreground hover:text-foreground" onClick={recomecar}>
        <RotateCcw className="h-4 w-4" /> Começar de novo
      </button>
    </div>
  );

  const conteudoAba = aba === "foto" ? secFoto : aba === "frase" ? secFrase : aba === "estilo" ? secEstilo : secPronto;

  if (inline) {
    if (emInicio) {
      return (
        <div className="rounded-[22px] bg-card border border-border px-4 py-8 md:py-10 text-center">
          {inputFoto}
          <h2 className="font-display font-extrabold text-[1.1875rem] md:text-[1.375rem] text-foreground">Comece pela foto ou pela manchete</h2>
          <p className="text-sm font-body text-muted-foreground max-w-[460px] mx-auto mt-1.5 mb-5">
            Escolha a foto, escreva a manchete ou peça uma pra <b className="text-foreground">Cria IA</b>, e salve pronta pra postar.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Button size="lg" className="rounded-full" disabled={abrindoFoto} onClick={() => celRef.current?.click()}>
              {abrindoFoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} Escolher foto
            </Button>
            <Button size="lg" variant="outline" className="rounded-full" onClick={() => { setComecou(true); setFotoSel("nenhuma"); setAbaBruta("frase"); }}>
              <Type className="h-4 w-4" /> Só com texto
            </Button>
          </div>
          {erroFoto && <p role="alert" className="mx-auto mt-3 max-w-[460px] text-[0.8125rem] font-body text-destructive">{erroFoto}</p>}
          <div className="max-w-[520px] mx-auto mt-7 text-left">
            <p className={cn(rotulo, "flex items-center gap-1 mb-2")}><Sparkles className="h-3 w-3 text-primary" /> Manchetes em alta essa semana</p>
            <div className="flex flex-col gap-1.5">
              {modelos.slice(0, 4).map((m) => (
                <button key={m} type="button" disabled={adaptando} onClick={() => { setComecou(true); setFotoSel("nenhuma"); setAbaBruta("frase"); void adaptar(m); }}
                  className="min-h-11 text-left rounded-xl border border-border bg-background px-3 py-2.5 text-[0.84375rem] font-body text-foreground hover:border-primary/40 disabled:opacity-50">
                  <Modelo texto={m} />
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }
    if (!larga) {
      return (
        <div className="flex flex-col gap-3">
          {inputFoto}
          {/* Gruda logo abaixo do topo do app (56px + a área segura do celular). */}
          <section className="sticky top-[calc(var(--topo-app)+57px)] md:top-20 z-30 rounded-[22px] bg-card border border-border p-3 shadow-sm">{previaCompacta}</section>
          <section className="rounded-[22px] bg-card border border-border p-4 flex flex-col gap-4 min-w-0">{abas}{conteudoAba}</section>
        </div>
      );
    }
    return (
      <div className="grid grid-cols-[minmax(0,380px)_minmax(0,1fr)] items-start gap-4">
        {inputFoto}
        <section className="rounded-[22px] bg-card border border-border p-4 flex flex-col gap-3.5 min-w-0 sticky top-20">
          {canvas}
          {controles}
          {botoes}
        </section>
        <section className="rounded-[22px] bg-card border border-border p-5 flex flex-col gap-4 min-w-0">{abas}{conteudoAba}</section>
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
            <DialogHeader><DialogTitle className="font-display font-extrabold text-left">Cria Manchete</DialogTitle></DialogHeader>
            <DialogClose className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Fechar"><X className="h-4 w-4" /></DialogClose>
          </div>
          {previaCompacta}
        </div>
        <div className="p-4 flex flex-col gap-4">{abas}{conteudoAba}</div>
      </DialogContent>
    </Dialog>
  );
}

// Transparência só aparece nos estilos que têm caixa, faixa, bloco ou painel pra ficar transparente.
const LAYOUTS_COM_FORMA = new Set<LayoutId>(["caixa", "lista", "post", "marca", "faixa", "adesivo", "bloco", "vidro", "respiro"]);

// Cor do Cria Manchete: o rosa do grupo Mundo CRIA no menu (também na janela dentro do post).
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
  const { proporcao, frase, foto, cor, corTexto, transparencia, nome, arroba, escurecer, enquadre, escala } = base;
  useEffect(() => {
    const t = setTimeout(() => {
      const c = ref.current; if (!c) return;
      const esc = 0.15;
      c.width = Math.round(LARGURA * esc); c.height = Math.round(alturaDe(proporcao) * esc);
      const ctx = c.getContext("2d"); if (!ctx) return;
      ctx.setTransform(esc, 0, 0, esc, 0, 0);
      desenhar(ctx, { layout, proporcao, frase, foto, cor, corTexto, transparencia, nome, arroba, escurecer, enquadre, escala, posTexto: { x: 0, y: 0 } });
    }, 250);
    return () => clearTimeout(t);
  }, [layout, proporcao, frase, foto, cor, corTexto, transparencia, nome, arroba, escurecer, enquadre, escala, prontas]);
  return (
    <canvas ref={ref} aria-hidden
      className={cn("w-full h-auto rounded-xl border bg-muted", ativo ? "border-primary ring-2 ring-primary/30" : "border-border")} />
  );
}
