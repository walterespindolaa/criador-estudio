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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { vibrar } from "@/lib/vibrar";
import { createPortal } from "react-dom";
import { Camera, Copy, CopyPlus, Download, ImagePlus, Pencil, RefreshCw, Sticker, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  CATEGORIAS_FIGURINHA, ESTILOS_FIGURINHA, FIGURINHAS, urlFigurinha,
  type CategoriaFigurinha, type EstiloFigurinha,
} from "@/lib/figurinhas";
import { COLECOES, FAMILIAS, acharModelo, paraPng, type Modelo } from "@/modules/figurinhas/nucleo";
import { BotaoFavorita, Chips, LinhaCores, EditorFigurinha, GradeEditaveis, OpcaoLogo, useMarca, type Ajuste, type FiltroEditaveis } from "./FigurinhaEditavel";
import { FiltrosNicho, GradeNicho, useGavetaNichos, useNichoDoPerfil } from "./FigurinhasPorNicho";
import { carregarFigurinhas, modeloNichoCarregado, type Ficha } from "@/modules/figurinhas/nichos/catalogo";
import { urlPintada } from "@/modules/figurinhas/nichos/pintadas";
import { desenharComBorda, filtroBorda, podeTerBorda } from "@/modules/figurinhas/nichos/borda";
import { recolorir, carregarImagem, copiarImagem, entregarImagem, registrarCopia, fundoFigurinha, marcarRecente, usePessoal } from "./figurinhasApoio";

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
  /** imagem sem cor trocada (a src pode ser a recolorida) e a cor escolhida */
  base?: string;
  cor?: string | null;
  /** figurinha pintada do nicho (Walter, 31/12/2026): imagem pronta, não troca de cor */
  pintada?: boolean;
  /** borda branca de adesivo ligada nesta pintada (Walter, 31/12/2026: "nao pode ter essa borda branca em todas...
      tem q ser opcional"). A imagem é guardada sem borda; a borda é desenhada na tela e no story exportado. */
  borda?: boolean;
}

/** Nome do arquivo da pintada a partir do endereço dela (pra saber se aceita borda: patch e papelaria não aceitam). */
const arqDaPintada = (src: string) => src.match(/\/pintadas\/([a-z0-9-]+)\.webp$/)?.[1] ?? null;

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
    // a mesma espessura relativa da tela (ver borda.ts), pra o exportado sair igual ao que a pessoa montou
    if (it.borda) desenharComBorda(g, img, -w / 2, -h / 2, w, h);
    else g.drawImage(img, -w / 2, -h / 2, w, h);
    g.restore();
  }
  return c;
}

/** Câmera ao vivo do aparelho. Sem permissão ou sem câmera, avisa e oferece o rolo. */
/* CÂMERA SEM ESPERA (Walter, 27/12/2026: "olha o delay na camera"). A gravação mostrava
   ~1 s de tela preta e depois o vídeo pequeno no meio antes de encher a tela. Três ajustes:
   1) a câmera começa a ligar no toque do botão Montar story (aquecerCamera), antes da tela abrir;
   2) o fluxo fica guardado aqui fora, então voltar pra câmera, ou reabrir logo, é na hora;
   3) o vídeo só aparece quando o primeiro quadro chega (o WebKit desenha pequeno antes disso).
   O fluxo é desligado 20 s depois de sair da câmera, pra não deixar a luz verde acesa à toa.
   Não é coisa do PWA: o app (Capacitor) usa o mesmo WebKit e teria o mesmo atraso. */
const cameraGuardada: { frente: boolean; fluxo: Promise<MediaStream> | null; desligar?: number } = { frente: false, fluxo: null };

function pedirCamera(frente: boolean): Promise<MediaStream> {
  window.clearTimeout(cameraGuardada.desligar);
  if (cameraGuardada.fluxo && cameraGuardada.frente === frente) {
    const guardado = cameraGuardada.fluxo;
    return guardado.then((f) => {
      const faixas = f.getVideoTracks();
      if (faixas.length && faixas.every((t) => t.readyState === "live")) {
        faixas.forEach((t) => { t.enabled = true; });
        return f;
      }
      // a faixa terminou (o iPhone desligou a câmera): pede de novo
      if (cameraGuardada.fluxo === guardado) cameraGuardada.fluxo = null;
      return pedirCamera(frente);
    });
  }
  soltarCamera();
  cameraGuardada.frente = frente;
  const p = navigator.mediaDevices.getUserMedia({ video: { facingMode: frente ? "user" : "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
  cameraGuardada.fluxo = p;
  p.then(() => { cameraLiberada = true; }, () => { if (cameraGuardada.fluxo === p) cameraGuardada.fluxo = null; });
  return p;
}

/* Walter, 27/12/2026: no iPhone, aquecer a câmera no toque fazia o pedido de permissão aparecer
   no meio do toque. O toque se perdia, a tela não abria e a câmera ficava ligada no Início.
   Agora só aquece se a permissão já foi dada (pela API de permissões ou porque a câmera já abriu
   nesta sessão). Na primeira vez, quem pede é o próprio montador, já aberto. */
let cameraLiberada = false;
try {
  void navigator.permissions?.query({ name: "camera" as PermissionName }).then((st) => {
    cameraLiberada = cameraLiberada || st.state === "granted";
    st.onchange = () => { cameraLiberada = st.state === "granted"; };
  }).catch(() => {});
} catch { /* navegador sem a API: segue sem aquecer até a câmera abrir uma vez */ }

/* Walter, 28/12/2026: "ainda ta pedindo no PWA toda vez q clico em montar story o acesso a camera".
   No PWA do iPhone, o Safari só lembra a permissão enquanto a câmera não foi desligada: parar as
   faixas e chamar getUserMedia de novo faz o pedido voltar. Então no PWA a câmera não é desligada
   ao sair, só pausada (faixa com enabled = false, o Safari apaga a câmera e a luz). Ao voltar, a
   mesma faixa é religada, sem novo pedido. Desliga de verdade quando a página sai (pagehide).
   No app da loja (Capacitor) o WebView já libera a câmera sozinho, então lá segue desligando. */
const ehApp = () => (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;

function pausarCamera() {
  window.clearTimeout(cameraGuardada.desligar);
  if (ehApp()) { soltarCamera(); return; }
  void cameraGuardada.fluxo?.then((f) => f.getVideoTracks().forEach((t) => { t.enabled = false; })).catch(() => {});
}
if (typeof window !== "undefined") window.addEventListener("pagehide", () => soltarCamera());

function soltarCamera() {
  window.clearTimeout(cameraGuardada.desligar);
  const p = cameraGuardada.fluxo;
  cameraGuardada.fluxo = null;
  void p?.then((f) => f.getTracks().forEach((t) => t.stop())).catch(() => {});
}

/** Chamado no toque do botão que abre o montador: ganha o tempo de ligar a câmera. */
export function aquecerCamera() {
  if (memoria.foto || !cameraLiberada || !navigator.mediaDevices?.getUserMedia) return; // edição direta ou sem permissão ainda
  void pedirCamera(false).catch(() => {});
  // se o montador não abrir (toque cancelado), não deixa a câmera acesa
  window.clearTimeout(cameraGuardada.desligar);
  cameraGuardada.desligar = window.setTimeout(pausarCamera, 8000);
}

function useCamera(ligada: boolean, frente: boolean) {
  const video = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<"ligando" | "pronta" | "sem">("ligando");
  const [quadro, setQuadro] = useState(false);
  useEffect(() => {
    if (!ligada) return;
    let vivo = true;
    setEstado("ligando"); setQuadro(false);
    if (!navigator.mediaDevices?.getUserMedia) { setEstado("sem"); return; }
    pedirCamera(frente)
      .then((f) => {
        if (!vivo) return;
        const v = video.current;
        if (v && v.srcObject !== f) v.srcObject = f;
        void v?.play().catch(() => {});
        setEstado("pronta");
      })
      .catch((e) => { console.warn("[montar story] câmera", e); if (vivo) setEstado("sem"); });
    return () => {
      vivo = false;
      window.clearTimeout(cameraGuardada.desligar);
      cameraGuardada.desligar = window.setTimeout(pausarCamera, 20000);
    };
  }, [ligada, frente]);
  // fechou o montador: pausa já (no app da loja, desliga)
  useEffect(() => () => pausarCamera(), []);
  /* Walter, 28/12/2026: "ela ta abrindo em miniatura e 1 segundo depois vira camera cheia".
     Mostrar no primeiro quadro não bastou: o iPhone começa a câmera numa resolução baixa e troca
     logo depois, e o WebKit desenha o vídeo pequeno até refazer o layout. Agora a imagem só
     aparece quando o tamanho do vídeo fica parado por 250 ms, e a cada troca de tamanho o
     layout é refeito na marra. */
  const pronto = useRef<number | undefined>(undefined);
  const aoQuadro = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    window.clearTimeout(pronto.current);
    pronto.current = window.setTimeout(() => setQuadro(true), 250);
  };
  const aoMudarTamanho = () => {
    const v = video.current;
    if (!v) return;
    v.style.width = "99.9%";
    requestAnimationFrame(() => { v.style.width = ""; });
    aoQuadro();
  };
  useEffect(() => () => window.clearTimeout(pronto.current), []);
  return { video, estado, quadro, aoQuadro, aoMudarTamanho };
}

export function MontarStory({ onFechar }: { onFechar: () => void }) {
  const marca = useMarca();
  const [foto, setFotoBruta] = useState<string | null>(memoria.foto);
  const [etapa, setEtapa] = useState<"camera" | "editar">(memoria.foto ? "editar" : "camera");
  const [frente, setFrente] = useState(false);
  const [itens, setItens] = useState<Item[]>(memoria.itens);
  const [sel, setSel] = useState<string | null>(null);
  const [escolhendo, setEscolhendo] = useState<null | "prontas" | "texto" | "nicho">(null);
  // Walter, 31/12/2026: figurinhas por nicho também dentro do montador, com a mesma gaveta da galeria.
  const nichos = useGavetaNichos(useNichoDoPerfil());
  const [corNicho, setCorNicho] = useState(false);
  // Walter, 27/12/2026: "cade os filtros na hora de colocar as figurinhas montando o stories?".
  // Os mesmos da galeria: recentes, favoritas, estilo e tema (prontas); coleção e tipo (com texto).
  const [filtroPronta, setFiltroPronta] = useState<EstiloFigurinha | "todos" | "recentes" | "favoritas">("todos");
  const [temaPronta, setTemaPronta] = useState<CategoriaFigurinha | "todas">("todas");
  const [filtroTexto, setFiltroTexto] = useState<FiltroEditaveis>("todas");
  const pessoal = usePessoal();
  const prontasVisiveis = useMemo(() => {
    let genero = "todos";
    try { genero = localStorage.getItem("cria:figurinhas:genero") ?? "todos"; } catch { /* sem armazenamento */ }
    if (filtroPronta === "recentes" || filtroPronta === "favoritas")
      return pessoal[filtroPronta].map((id) => FIGURINHAS.find((f) => f.id === id)).filter((f): f is (typeof FIGURINHAS)[number] => !!f);
    return FIGURINHAS.filter((f) => (filtroPronta === "todos" || f.estilo === filtroPronta)
      && (temaPronta === "todas" || f.categoria === temaPronta)
      && (genero === "todos" || !f.genero || f.genero === genero));
  }, [filtroPronta, temaPronta, pessoal]);
  const [modelo, setModelo] = useState<Modelo | null>(null);
  // figurinha de texto reaberta pra editar (uid do item no palco)
  const [editando, setEditando] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // arrastando uma figurinha: aparece a lixeira; em cima dela, solta e some
  const [arrastando, setArrastando] = useState(false);
  const [naLixeira, setNaLixeira] = useState(false);
  // Guias como no Instagram (Walter, 27/12/2026: "a pessoa tem q saber igual no instagram se ela
  // esta alinhada"). Perto do meio a figurinha gruda no centro e aparece a linha; perto de 0°,
  // 90°, 180° o giro fica reto e aparece a linha do giro. Um toquinho de vibração ao grudar.
  const [guias, setGuias] = useState({ v: false, h: false, giro: false, y: 0.5 });
  const guiasAntes = useRef({ v: false, h: false, giro: false });
  const palco = useRef<HTMLDivElement>(null);
  // largura do palco na tela: a borda branca da pintada é uma fração do tamanho dela, então precisa do tamanho em px
  const [larguraPalco, setLarguraPalco] = useState(0);
  const lixeira = useRef<HTMLDivElement>(null);
  const inputFoto = useRef<HTMLInputElement>(null);
  // dedos na tela, por figurinha: um dedo arrasta, dois dedos aumentam e giram
  const toques = useRef(new Map<number, { x: number; y: number }>());
  const inicio = useRef<{ item: Item; dist: number; ang: number; cx: number; cy: number } | null>(null);
  const cam = useCamera(etapa === "camera", frente);

  useEffect(() => { memoria.itens = itens; }, [itens]);
  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    const medir = () => setLarguraPalco(el.clientWidth);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [etapa]);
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
  // figurinha de nicho: desenho de várias cores, guardado com o modelo dela (o id não existe nos modelos "Com seu texto")
  const ehNicho = !!atual?.texto && !acharModelo(atual.texto.modeloId);
  const mudar = (uid: string, p: Partial<Item>) => setItens((v) => v.map((i) => (i.uid === uid ? { ...i, ...p } : i)));

  const adicionar = (src: string, razao: number, larg = 0.42, texto?: Item["texto"], pintada?: boolean, borda?: boolean) => {
    const it: Item = { uid: novoUid(), src, razao, x: 0.5, y: 0.42 + (itens.length % 4) * 0.06, larg, rot: 0, texto, ...(pintada ? { pintada } : {}), ...(borda ? { borda } : {}) };
    setItens((v) => [...v, it]);
    setSel(it.uid);
  };

  const duplicar = (it: Item) => {
    const copia = { ...it, uid: novoUid(), x: Math.min(0.92, it.x + 0.06), y: Math.min(0.92, it.y + 0.05) };
    setItens((v) => [...v, copia]); setSel(copia.uid);
  };
  const tirar = (uid: string) => { setItens((v) => v.filter((i) => i.uid !== uid)); setSel(null); };

  /* Walter, 27/12/2026: "ta dando dupla inserção quando eu clico e escolho a figurinha". O toque
     esperava a imagem carregar com o seletor ainda aberto, e o segundo toque entrava também.
     Agora o seletor fecha no primeiro toque e uma trava segura até a figurinha entrar. */
  const pondo = useRef(false);
  const adicionarPronta = async (id: string) => {
    if (pondo.current) return;
    pondo.current = true;
    setEscolhendo(null);
    try {
      marcarRecente(id);
      const img = await carregarImagem(urlFigurinha(id));
      adicionar(urlFigurinha(id), img.height / img.width, img.width / img.height > 2.1 ? 0.6 : 0.36);
    } finally { window.setTimeout(() => { pondo.current = false; }, 350); }
  };

  /* Figurinha pintada do nicho (Walter, 31/12/2026): entra direto no story, como as prontas, sem passar
     pelo editor (não tem texto nem cor pra trocar). Mesma trava do toque duplo. */
  const adicionarPintada = async (f: Ficha) => {
    if (pondo.current || !f.img) return;
    pondo.current = true;
    setEscolhendo(null);
    try {
      const src = urlPintada(f.img), img = await carregarImagem(src);
      // entra com a borda do jeito que está o interruptor da gaveta; no story dá pra trocar figurinha por figurinha
      adicionar(src, img.height / img.width, 0.4, undefined, true, nichos.api.prefs.borda && podeTerBorda(f.img));
      nichos.api.usar(f.id);
    } catch { toast.error("Não deu pra abrir essa figurinha. Tenta de novo."); }
    finally { window.setTimeout(() => { pondo.current = false; }, 350); }
  };

  /* Cor da figurinha selecionada (Walter, 27/12/2026: "quando selecionar e segurar a figurinha
     mostrar tanto a parte de excluir ali na lixeira embaixo quanto tambem de alterar a cor"). */
  const pintar = async (it: Item, cor: string | null) => {
    const base = it.base ?? it.src;
    if (!cor) { mudar(it.uid, { src: base, base, cor: null }); return; }
    try { mudar(it.uid, { src: await recolorir(base, cor), base, cor }); }
    catch { toast.error("Não deu pra trocar a cor dessa figurinha."); }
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

  /** Gruda no centro e no giro reto; acende as guias e vibra só na hora que gruda. */
  const alinhar = (x: number, y: number, rot: number | null, r: DOMRect) => {
    const perto = 7; // px na tela
    const v = Math.abs(x - 0.5) * r.width < perto, h = Math.abs(y - 0.5) * r.height < perto;
    let giro = false, rotFinal = rot;
    if (rot !== null) {
      const reto = Math.round(rot / 90) * 90;
      if (Math.abs(rot - reto) < 4) { rotFinal = reto; giro = true; }
    }
    const antes = guiasAntes.current;
    if (((v && !antes.v) || (h && !antes.h) || (giro && !antes.giro))) vibrar("selecao");
    guiasAntes.current = { v, h, giro };
    const yFinal = h ? 0.5 : y;
    setGuias({ v, h, giro, y: yFinal });
    return { x: v ? 0.5 : x, y: yFinal, rot: rotFinal };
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
      const a2 = alinhar(ini.item.x + (cx - ini.cx), ini.item.y + (cy - ini.cy), ini.item.rot + giro, p.r);
      mudar(uid, { larg: Math.min(1.6, Math.max(0.06, ini.item.larg * k)), rot: a2.rot ?? ini.item.rot, x: a2.x, y: a2.y });
      setNaLixeira(false);
    } else if (pts.length === 1) {
      const dx = p.x - ini.cx, dy = p.y - ini.cy;
      if (!arrastando && Math.hypot(dx * p.r.width, dy * p.r.height) > 6) setArrastando(true);
      const a1 = alinhar(ini.item.x + dx, ini.item.y + dy, null, p.r);
      mudar(uid, { x: a1.x, y: a1.y });
      setNaLixeira(emCimaDaLixeira(e));
    }
  };

  const soltar = (e: React.PointerEvent, uid: string) => {
    const jogarFora = toques.current.size === 1 && emCimaDaLixeira(e) && arrastando;
    toques.current.delete(e.pointerId);
    const it = itens.find((i) => i.uid === uid);
    if (it && palco.current) recomecar(it, palco.current.getBoundingClientRect());
    if (!toques.current.size) {
      inicio.current = null; setArrastando(false); setNaLixeira(false);
      setGuias({ v: false, h: false, giro: false, y: 0.5 }); guiasAntes.current = { v: false, h: false, giro: false };
    }
    if (jogarFora) { tirar(uid); vibrar("medio"); }
  };

  /* ── saídas ─────────────────────────────────────────────── */
  const salvarPronto = async (): Promise<boolean> => {
    if (!foto || ocupado) return false;
    setOcupado(true);
    try {
      const blob = await paraPng(await desenharStory(itens, foto));
      const r = await entregarImagem(blob, "story-cria.png", "Story montado no Cria");
      if (r !== "cancelada") { registrarCopia("story-pronto", true); toast.success("Story salvo", { description: "No Instagram, escolhe essa imagem da galeria." }); return true; }
    } catch (e) { console.error("[montar story]", e); toast.error("Não deu pra salvar. Tenta de novo."); }
    finally { setOcupado(false); }
    return false;
  };

  /* Sair com story aberto (Walter, 27/12/2026: "clico no X pra sair, ele sai mas nao pergunta se é
     pra salvar ou descartar... e ai quando eu clico de novo ele reabre"). Agora o X pergunta, como
     no Instagram. Descartar limpa a memória: o próximo Montar story abre na câmera. */
  const [perguntaSair, setPerguntaSair] = useState(false);
  const descartar = () => {
    if (memoria.foto?.startsWith("blob:")) URL.revokeObjectURL(memoria.foto);
    memoria.foto = null; memoria.itens = [];
    setPerguntaSair(false);
    onFechar();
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
          // Walter, 31/12/2026 (validação das figurinhas): com h-full + max-w-full o palco esticava em tela alta
          // (390x844 dava 390x764, proporção 1,96 em vez de 1,78) e o story salvo em 1080x1920 saía diferente do
          // que a pessoa via. A altura agora é a menor entre o espaço livre e a que cabe na largura da tela.
          style={{ height: "min(100%, calc(100vw * 16 / 9))" }}
          className="relative max-w-full aspect-[9/16] overflow-hidden rounded-[22px] bg-neutral-900 touch-none">
          {etapa === "camera" ? (
            <>
              <video ref={cam.video} playsInline muted autoPlay onPlaying={cam.aoQuadro} onLoadedData={cam.aoQuadro} onResize={cam.aoMudarTamanho}
                className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-150", cam.quadro ? "opacity-100" : "opacity-0", frente && "-scale-x-100")} />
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
                  className={cn("absolute touch-none cursor-grab transition-opacity", sel === it.uid && !arrastando && !it.borda && "outline outline-2 outline-dashed outline-white/90 outline-offset-4", sel === it.uid && naLixeira && "opacity-40")}
                  style={{ left: `${it.x * 100}%`, top: `${it.y * 100}%`, width: `${it.larg * 100}%`, transform: `translate(-50%, -50%) rotate(${it.rot}deg) scale(${sel === it.uid && naLixeira ? 0.6 : 1})`, WebkitTouchCallout: "none", WebkitUserSelect: "none",
                    ...(it.borda && larguraPalco ? { filter: filtroBorda(it.larg * larguraPalco * Math.max(1, it.razao)) } : {}) }} />
              ))}
              {/* figurinha com borda branca: o filtro da borda pegaria também o tracejado da seleção (virava um quadro branco),
                  então o tracejado dela é desenhado à parte, por cima, sem pegar toque (Walter, 31/12/2026) */}
              {atual?.borda && !arrastando && (
                <div aria-hidden className="pointer-events-none absolute outline outline-2 outline-dashed outline-white/90 outline-offset-[10px]"
                  style={{ left: `${atual.x * 100}%`, top: `${atual.y * 100}%`, width: `${atual.larg * 100}%`, aspectRatio: `1 / ${atual.razao}`, transform: `translate(-50%, -50%) rotate(${atual.rot}deg)` }} />
              )}
            </>
          )}

          {/* guias de alinhamento (só enquanto mexe numa figurinha) */}
          {etapa === "editar" && (
            <div aria-hidden className="pointer-events-none absolute inset-0">
              {guias.v && <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-sky-300 shadow-[0_0_3px_rgba(0,0,0,.35)]" />}
              {guias.h && <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-sky-300 shadow-[0_0_3px_rgba(0,0,0,.35)]" />}
              {guias.giro && sel && (() => {
                const it = itens.find((i) => i.uid === sel);
                return it ? <div className="absolute inset-x-0 h-px bg-amber-300/90 shadow-[0_0_3px_rgba(0,0,0,.35)]" style={{ top: `${it.y * 100}%`, transform: `rotate(${it.rot}deg)` }} /> : null;
              })()}
            </div>
          )}

          {/* topo: fechar à esquerda */}
          {!arrastando && (
            <button type="button" aria-label={etapa === "editar" ? "Sair do story" : "Fechar"} onPointerDown={(e) => e.stopPropagation()}
              onClick={() => (etapa === "editar" && foto ? setPerguntaSair(true) : onFechar())}
              className={cn(vidro, "absolute left-3 top-3 h-11 w-11")}>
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
                <button type="button" onClick={() => {
                  // a figurinha de nicho mora num pedaço baixado sob demanda: se o story foi remontado depois de recarregar, baixa antes de abrir
                  const id = atual.texto!.modeloId, uid = atual.uid, m = acharModelo(id) ?? modeloNichoCarregado(id);
                  if (m) { setEditando(uid); setModelo(m); }
                  else void carregarFigurinhas([id]).then(([n]) => { if (n) { setEditando(uid); setModelo(n); } }).catch(() => toast.error("Não deu pra abrir essa figurinha. Confere a internet."));
                }}
                  className="flex h-11 items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-[0.8125rem] font-bold active:bg-white/15"><Pencil className="h-4 w-4" /> {ehNicho ? "Texto e cor" : "Texto"}</button>
              )}
              <button type="button" onClick={() => duplicar(atual)} className="flex h-11 items-center gap-1 rounded-full px-3 text-[0.8125rem] font-bold active:bg-white/15"><CopyPlus className="h-4 w-4" /> Duplicar</button>
            </div>
          )}

          {/* figurinha selecionada: cores e lixeira embaixo */}
          {etapa === "editar" && atual && !arrastando && (
            <div className="absolute inset-x-3 bottom-4 flex items-center gap-2 rounded-full bg-black/45 py-1.5 pl-4 pr-1.5 backdrop-blur-md" onPointerDown={(e) => e.stopPropagation()}>
              {/* figurinha de nicho tem várias cores: pintar de uma cor só achatava o desenho numa silhueta. A cor dela troca no editor. */}
              {/* a pintada é imagem pronta: pintar de uma cor só achatava a ilustração (Walter, 31/12/2026: não mostrar cor pra ela) */}
              <div className="min-w-0 flex-1">{atual.pintada
                ? (podeTerBorda(arqDaPintada(atual.src))
                  /* Walter, 31/12/2026: a borda branca é opcional, e aqui troca só nesta figurinha */
                  ? <button type="button" role="switch" aria-checked={!!atual.borda} onClick={() => mudar(atual.uid, { borda: !atual.borda })}
                      className="flex h-11 items-center gap-2.5 rounded-full pr-3 text-[0.8125rem] font-bold text-white active:bg-white/15">
                      <span aria-hidden className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", atual.borda ? "bg-white" : "bg-white/30")}>
                        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full shadow transition-all", atual.borda ? "left-[18px] bg-black" : "left-0.5 bg-white")} />
                      </span>
                      Borda branca
                    </button>
                  : <p className="text-[0.8125rem] font-semibold text-white/90">Figurinha pintada: não troca de cor.</p>)
                : ehNicho
                ? <p className="text-[0.8125rem] font-semibold text-white/90">Pra trocar a cor, toca em Texto e cor.</p>
                : <LinhaCores escuro valor={atual.cor ?? null} onChange={(c) => void pintar(atual, c)} />}</div>
              <button type="button" aria-label="Tirar a figurinha" onClick={() => tirar(atual.uid)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-white bg-white/10 active:bg-white/25"><Trash2 className="h-5 w-5" /></button>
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

      <Dialog open={perguntaSair} onOpenChange={setPerguntaSair}>
        <DialogContent className="max-w-xs rounded-[24px] p-5 text-center top-1/2 -translate-y-1/2">
          <DialogHeader className="space-y-1 text-center sm:text-center">
            <DialogTitle className="font-display text-lg">Sair do story?</DialogTitle>
            <DialogDescription className="text-[0.8125rem]">Se descartar, a foto e as figurinhas somem.</DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex flex-col gap-2">
            <button type="button" disabled={ocupado} onClick={async () => { if (await salvarPronto()) descartar(); }}
              className="h-11 rounded-full bg-foreground text-[0.875rem] font-bold text-background active:scale-[.98] disabled:opacity-50">
              {ocupado ? "Gerando…" : "Salvar e sair"}
            </button>
            <button type="button" onClick={descartar}
              className="h-11 rounded-full border text-[0.875rem] font-bold text-red-600 active:scale-[.98]">
              Descartar
            </button>
            <button type="button" onClick={() => setPerguntaSair(false)}
              className="h-10 rounded-full text-[0.8125rem] font-bold text-muted-foreground">
              Continuar editando
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!escolhendo} onOpenChange={(v) => { if (!v) setEscolhendo(null); }}>
        <DialogContent className="flex flex-col gap-0 p-0 max-w-lg h-[80dvh] w-full">
          <DialogHeader className="px-4 pt-4 pb-2 text-left space-y-1 border-b">
            <DialogTitle className="font-display text-lg">{escolhendo === "nicho" ? "Figurinha do seu nicho" : escolhendo === "texto" ? "Figurinha com o seu texto" : "Figurinha pronta"}</DialogTitle>
            <DialogDescription className="text-[0.8125rem]">{escolhendo === "prontas" ? "Toca numa e ela entra no story." : escolhendo === "nicho" ? "A pintada entra direto. Na de texto, você escreve antes." : "Escolhe o modelo e escreve. Depois arrasta no story."}</DialogDescription>
            {!marca.logoSrc && <OpcaoLogo marca={marca} compacta />}
            <div role="tablist" aria-label="Coleção" className="mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1">
              {(["prontas", "texto", "nicho"] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={escolhendo === k} onClick={() => setEscolhendo(k)}
                  className={cn("h-11 rounded-xl px-1 text-[0.8125rem] font-bold leading-tight transition-colors", escolhendo === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>
                  {k === "prontas" ? "Prontas" : k === "texto" ? "Com seu texto" : "Por nicho"}
                </button>
              ))}
            </div>
            {escolhendo === "nicho" ? <FiltrosNicho g={nichos} /> : escolhendo === "texto" ? (
              <Chips<FiltroEditaveis> rotulo="Tipo" valor={filtroTexto} onChange={setFiltroTexto}
                opcoes={[{ id: "todas" as const, nome: "Todos" }, { id: "recentes" as const, nome: "Recentes" }, { id: "favoritas" as const, nome: "Favoritas" }, ...COLECOES, ...FAMILIAS]} />
            ) : (
              <>
                <Chips<EstiloFigurinha | "todos" | "recentes" | "favoritas"> rotulo="Estilo" valor={filtroPronta} onChange={setFiltroPronta}
                  opcoes={[{ id: "todos" as const, nome: "Todos os estilos" }, { id: "recentes" as const, nome: "Recentes" }, { id: "favoritas" as const, nome: "Favoritas" }, ...ESTILOS_FIGURINHA]} />
                {filtroPronta !== "recentes" && filtroPronta !== "favoritas" && (
                  <Chips<CategoriaFigurinha | "todas"> rotulo="Tema" valor={temaPronta} onChange={setTemaPronta}
                    opcoes={[{ id: "todas" as const, nome: "Todos os temas" }, ...CATEGORIAS_FIGURINHA]} />
                )}
              </>
            )}
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {escolhendo === "nicho" ? <GradeNicho g={nichos} onEscolher={(m, minhaCor) => { setCorNicho(minhaCor); setModelo(m); }} onPintada={(f) => void adicionarPintada(f)} />
              : escolhendo === "texto" ? <GradeEditaveis filtro={filtroTexto} onEscolher={(m) => { setCorNicho(false); setModelo(m); }} /> : (
              <>
                {prontasVisiveis.length === 0 && (
                  <p className="pt-10 px-6 text-center text-sm text-muted-foreground">
                    {filtroPronta === "favoritas" ? "Toca no coração de uma figurinha pra ela morar aqui."
                      : filtroPronta === "recentes" ? "As figurinhas que você usar aparecem aqui."
                      : "Nenhuma figurinha desse estilo nesse tema."}
                  </p>
                )}
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-4">
                  {prontasVisiveis.map((f) => (
                    <div key={f.id} className="relative">
                      <button type="button" onClick={() => void adicionarPronta(f.id)} aria-label={`Pôr ${f.nome}`}
                        style={fundoFigurinha(f.id)}
                        className="relative w-full overflow-hidden rounded-[18px] aspect-square active:scale-95">
                        <img src={urlFigurinha(f.id)} alt={f.nome} loading="lazy" className="absolute inset-0 m-auto h-[80%] w-[80%] object-contain pointer-events-none" />
                      </button>
                      <BotaoFavorita id={f.id} nome={f.nome} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <EditorFigurinha modelo={modelo} onFechar={() => { setModelo(null); setEditando(null); }}
        inicial={editando ? itens.find((i) => i.uid === editando)?.texto : corNicho && escolhendo === "nicho" ? { valores: {}, paletaId: "marca" } : null}
        onUsada={(id) => { if (modeloNichoCarregado(id)) nichos.api.usar(id); }}
        rotuloAdicionar={editando ? "Trocar no story" : "Pôr no story"}
        onAdicionar={(c, id, ajuste) => {
          const src = c.toDataURL("image/png"), razao = c.height / c.width, texto = { modeloId: id, ...ajuste };
          if (editando) {
            // mantém lugar e giro; a largura acompanha o texto novo na mesma escala
            setItens((v) => v.map((i) => (i.uid === editando ? { ...i, src, razao, texto, base: undefined, cor: null } : i)));
            setEditando(null);
          } else if (!pondo.current) { pondo.current = true; adicionar(src, razao, 0.42, texto); setEscolhendo(null); window.setTimeout(() => { pondo.current = false; }, 350); }
        }} />
    </div>
  );

  return createPortal(tela, document.body);
}
