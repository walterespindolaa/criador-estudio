import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  DragDropContext, Droppable, Draggable,
  type DropResult, type DraggableProvidedDragHandleProps,
} from "@hello-pangea/dnd";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CopyButton } from "@/components/shared/CopyButton";
import {
  Sparkles, MessageSquareText, FileCode2, Anchor, PenLine, MessageSquare,
  ClipboardList, BarChart3, Eye, Bookmark, Target, Clock, Cloud, Image as ImageIcon, X, Trash2,
  Layers, Type, Radio, MousePointerClick, Link as LinkIcon, Download, BookOpen, CircleHelp,
  Loader2, Hash, Copy, Repeat2, Recycle, FileText, ListChecks, Calendar, ChevronDown,
  RefreshCw, Minus, Plus, SmilePlus, Briefcase, StickyNote,
  GripVertical,
  Play, Video, ExternalLink,
  Send,
} from "lucide-react";
import { FotoComFrase } from "@/components/accounts/FotoComFrase";
import { useTour } from "@/components/tour/TourProvider";
import { cn } from "@/lib/utils";
import { validateUpload } from "@/lib/upload-validation";
import { getFormatStructure } from "@/lib/format-structures";
import { PostTasks } from "./PostTasks";
import { useActiveAccount } from "@/contexts/AccountContext";
import { EnviarParaParceiro } from "@/components/accounts/EnviarParaParceiro";
import { CampoReferencias } from "@/components/captacao/Referencias";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { downloadMediaFile, mediaDownloadName } from "@/lib/driveMedia";
import { fireConfetti, primeiraPublicacaoDaSemana } from "@/lib/confetti";
import { StickerCelebration } from "@/components/shared/StickerCelebration";
import { FORMAT_LABELS, PLATFORMS, FORMATS, STATUS_OPTIONS, BUNNY_CRIAPOST_CDN_HOSTNAME, PLATAFORMAS_EXTRAS, FORMATS_BY_PLATFORM, LINKEDIN_FORMAT_LABELS, LINKEDIN_FORMAT_DICA, LINKEDIN_TEXTO_MAX } from "@/lib/constants";
import { ChecagemLinkedIn, CorteVerMais } from "./LinkedInLegenda";
import { ChecagemYouTube, ExtrasYouTube, TituloYouTube } from "./YouTubeCampos";
import { YT_CORTE_MAIS, YT_DESCRICAO_MAX, capitulosDoRoteiro, categoriaDoNicho, descricaoComCapitulos, lerYoutube, type YoutubeDoPost } from "@/lib/youtube";
import * as tus from "tus-js-client";

const VIDEO_EXTS = ["mov", "mp4", "m4v", "webm", "avi", "mkv", "hevc", "3gp"];
const HEIC_EXTS = ["heic", "heif"];
const VIDEO_MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB, teto de sanidade pro Bunny

/**
 * Decode HEIC nativamente via <img> + canvas. Funciona em iPhone/Safari/WebKit
 * (sistema decoda HEIC). Em Chrome/Windows lança erro → cai no heic2any.
 */
async function heicToJpegNative(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("native HEIC decode failed"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no ctx");
    ctx.drawImage(img, 0, 0);
    const blob: Blob = await new Promise((resolve, reject) =>
      canvas.toBlob(b => b ? resolve(b) : reject(new Error("toBlob null")), "image/jpeg", 0.9),
    );
    return new File(
      [blob],
      file.name.replace(/\.(heic|heif)$/i, ".jpg"),
      { type: "image/jpeg" },
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
import { getStatusClasses } from "@/lib/statusColors";
import { PlatformIcon } from "@/components/shared/PlatformIcon";
import {
  filterReferences, generateArchiveSummary, callAIContextBuilder,
  type CaptionScore,
} from "@/lib/ai/claude";
import { ScriptEditor, emptySection, type Section } from "./drawer/ScriptEditor";
import { EditorDeCapa, temCapa, useCapaDoPost } from "@/components/accounts/CapaDoReels";
import { ArtStudio } from "./ArtStudio";
import { CarouselWriter } from "./CarouselWriter";
import { EmojiPicker } from "@/components/shared/EmojiPicker";
import { RepurposeSheet } from "./RepurposeSheet";
import { BestTimesHint } from "@/components/shared/BestTimesHint";
import { PostPreviewModal, PostPreviewContent } from "./PostPreviewModal";
import { PublicarNoInstagram } from "@/components/shared/PublicarNoInstagram";
import { RedesSoMaster } from "@/components/shared/RedesSoMaster";
import { ResultadoLinkedIn } from "@/components/shared/ResultadoLinkedIn";
import { PublishButton } from "./PublishButton";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useProfile } from "@/hooks/useProfile";
import { NOME_REDE, redeLiberada, type RedeNova } from "@/hooks/usePublicarRedes";
import { usePostPreviewIdentity } from "@/hooks/usePostPreviewIdentity";
import { useGoogleDrive } from "@/hooks/useGoogleDrive";
import { useUploadProgress } from "@/contexts/UploadProgressContext";
import { capFullImage } from "@/lib/image-compress";
import { resolveShareableUrl, cacheShareFile } from "@/lib/social-share";
import { VideoMediaSlot, MediaPreparingPlaceholder } from "./VideoMediaSlot";
import { rememberLocalVideo } from "@/lib/media-cache";
import { usePosts, type Post as DbPost } from "@/hooks/usePosts";
import { useVizinhosDaGrade } from "@/hooks/useVizinhosDaGrade";
import { useReferenceLibrary, useUserLibrary } from "@/hooks/useLibrary";
import { useBrandContext } from "@/hooks/useBrandContext";
import { RoteiroPdfTemplate } from "@/components/pdf/RoteiroPdfTemplate";
import { usePdfExport } from "@/hooks/usePdfExport";
import { BaixarMidiasDoPost } from "./BaixarMidiasDoPost";
import { sanitizeText } from "@/lib/sanitize";
import { confirmar } from "@/components/shared/Confirm";
import { SeletorDeGanchos } from "@/components/shared/SeletorDeGanchos";
import { comSegundoPlano, esperasDoEnvio } from "@/lib/segundoPlano";
import { ehAppNativo } from "@/lib/nativo";


interface Post {
  id: string;
  title: string;
  platform: string;
  format: string;
  pillar_id: string | null;
  status: string;
  hook: string | null;
  script: string | null;
  caption: string | null;
  cta: string | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  published_at: string | null;
  notes: string | null;
  week_number: number | null;
  google_event_id: string | null;
  result_views: number | null;
  result_saves: number | null;
  result_comments: number | null;
  result_reach: number | null;
  result_shares: number | null;
  archive_summary: string | null;
  content_blocks: unknown | null;
  user_id: string;
  // Post de cliente do Cria Post: a PRÉVIA mostra o perfil do cliente, não o do gestor.
  external_client_id?: string | null;
}

interface Pillar {
  id: string;
  name: string;
  color: string;
  /** O combinado do pilar (circuito 13). Opcional: antes da migration ele não
   *  vem, e o seletor simplesmente não mostra linha nenhuma embaixo do nome. */
  descricao?: string | null;
}

interface PostEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: Post | null;
  pillars: Pillar[];
  userId: string;
  onSaved: () => void;
  initialFormat?: string;
  /** Post novo já nasce nesta rede (passo 1 do "Começar um post", 25/11/2026). */
  initialPlatform?: string;
  /** Post novo já nasce neste status (o + no cabeçalho da coluna do board). */
  initialStatus?: string;
  /** Post novo já nasce com esta data (o + no dia do calendário). */
  initialDate?: string;
}

interface DriveRef {
  id: string;
  external_file_id?: string | null;
  file_name: string;
  file_type: string | null;
  thumbnail_url: string | null;
  view_url: string | null;
  provider?: string | null;
  // Pro "Baixar mídias": decide o que vai junto pro celular (vídeo do Bunny sem origem no Drive fica de fora).
  download_url?: string | null;
  bunny_video_id?: string | null;
  // Só nos refs temporários (post novo): vai pro insert quando o post é criado.
  file_size?: number | null;
}

const sanitizeStoragePath = (name: string): string => {
  const lastDot = name.lastIndexOf(".");
  const base = lastDot > 0 ? name.slice(0, lastDot) : name;
  const ext = lastDot > 0 ? name.slice(lastDot) : "";
  const clean = base
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 80) || "file";
  return `${clean}${ext.toLowerCase()}`;
};

const TONE_OPTIONS = [
  { key: "descontraido", label: "Descontraído" },
  { key: "profissional", label: "Profissional" },
  { key: "inspirador", label: "Inspirador" },
  { key: "educativo", label: "Educativo" },
  { key: "provocativo", label: "Provocativo" },
];

const LENGTH_OPTIONS = [
  { key: "curto", label: "Curto" },
  { key: "medio", label: "Médio" },
  { key: "longo", label: "Longo" },
];

const FALLBACK_HOOKS = [
  { text: "Você sabia que [dado surpreendente]?", category: "curiosidade" },
  { text: "O erro que [público] comete sem perceber...", category: "dor" },
  { text: "3 coisas que eu faria diferente se começasse hoje", category: "identificação" },
  { text: "A verdade que ninguém fala sobre [tema]", category: "polêmica" },
  { text: "Pare de [ação comum] se quiser [resultado]", category: "contraste" },
  { text: "Eu gastei [tempo] pra aprender isso, te conto em 60s", category: "curiosidade" },
  { text: "Se você [dor do público], esse vídeo é pra você", category: "identificação" },
  { text: "O segredo que [referência] não te conta", category: "promessa" },
];

const FALLBACK_PROMPTS = [
  { title: "Gerar ideias", text: "Me dê 10 ideias de conteúdo para [NICHO] focando em [PILAR].", category: "ideia" },
  { title: "Escrever legenda", text: "Escreva uma legenda para Instagram sobre [TEMA]. Tom: [TOM]. Inclua CTA e hashtags.", category: "legenda" },
  { title: "Roteiro de Reels", text: "Crie um roteiro de Reels de 30-60s sobre [TEMA]. Comece com hook forte.", category: "roteiro" },
  { title: "Brainstorm de hooks", text: "Me dê 5 hooks para um post sobre [TEMA]. Estilo: [curiosidade/polêmica].", category: "ideia" },
  { title: "Carrossel", text: "Monte carrossel de 8 slides sobre [TEMA]. Slide 1 = hook. Último = CTA.", category: "roteiro" },
];

export function PostEditor({ open, onOpenChange, post, pillars, userId, onSaved, initialFormat, initialPlatform, initialStatus, initialDate }: PostEditorProps) {
  // lg do Tailwind (1024px): é onde a coluna da prévia aparece.
  const [telaLarga, setTelaLarga] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setTelaLarga(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const { startTour } = useTour();
  const isNew = !post;
  /* PUBLICAR SEM FECHAR E ABRIR DE NOVO (Walter, 26/11/2026: "ele só deixa eu
     postar depois que eu crio o arquivo, e aí ... tenho que abrir ele de novo").
     Post novo ganha o botão "Criar e publicar": cria o post, o editor continua
     aberto e a caixa de publicar aparece no lugar. `criado` guarda o id até o
     editor fechar; daí em diante salvar atualiza esse post em vez de criar outro. */
  const [criado, setCriado] = useState<string | null>(null);
  const criadoRef = useRef<string | null>(null);
  useEffect(() => { criadoRef.current = null; setCriado(null); }, [open, post?.id]);
  const idDoPost = post?.id ?? criado;
  /* ENVIAR PRA PARCEIRO NO POST DO CLIENTE (Walter, 19/10/2026). Quando a
     agência está dentro do Cria de um cliente (Kanban do cliente ou a conta
     dele aberta), o post é do cliente e o parceiro é da agência: o botão
     carimba a agência que delegou (posts.agencia_id). No Cria do próprio
     criador não aparece. Sem parceiro na agência, o botão some sozinho.
     MEU PERFIL TAMBÉM (Walter, 27/10/2026: "coloquei posts no Kollab mas não
     consigo mandar pra design, não tenho a ficha do cliente"). O Meu perfil é
     uma conta separada que a própria agência gerencia, igual à de um cliente
     com Cria: o mesmo carimbo de agencia_id serve. */
  const { isManaging, activeAccountId, agencyOwnerId } = useActiveAccount();
  const agenciaDoPost = isManaging && agencyOwnerId && activeAccountId && activeAccountId !== agencyOwnerId
    && post && post.user_id !== agencyOwnerId ? agencyOwnerId : null;
  // O tipo Post do editor não declara as colunas de produção (vêm no select *).
  const producaoDoPost = post as unknown as {
    assignee_id?: string | null; producao_status?: string | null; prazo_producao?: string | null;
    cache_parceiro?: number | null; urgente?: boolean | null;
  } | null;
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("instagram");
  const [format, setFormat] = useState("reels");
  const [pillarId, setPillarId] = useState("");
  const [status, setStatus] = useState("ideia");
  const [hook, setHook] = useState("");
  const [script, setScript] = useState("");
  const [caption, setCaption] = useState("");
  // Campos só do YouTube (posts.youtube, 25/11/2026): título do vídeo, tags, miniatura, categoria e idioma.
  const [yt, setYt] = useState<YoutubeDoPost>({});
  const captionRef = useRef<HTMLTextAreaElement>(null);
  // Insere o emoji na posição do cursor da legenda (não só no fim).
  const insertEmoji = (emoji: string) => {
    const ta = captionRef.current;
    if (!ta) { setCaption((c) => c + emoji); return; }
    const start = ta.selectionStart ?? caption.length;
    const end = ta.selectionEnd ?? caption.length;
    setCaption(caption.slice(0, start) + emoji + caption.slice(end));
    requestAnimationFrame(() => {
      ta.focus();
      const pos = start + emoji.length;
      ta.setSelectionRange(pos, pos);
    });
  };
  const [cta, setCta] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  // Melhores horários pra postar: acessível de forma compacta perto da data (topo),
  // escondido atrás de um clique pra não ocupar espaço no fluxo.
  const [showBestTimes, setShowBestTimes] = useState(false);
  // Estúdio de arte recolhido: só abre pra quem pedir ajuda com a imagem.
  const [ajudaArteAberta, setAjudaArteAberta] = useState(false);
  /* MÍDIA RETRÁTIL (Walter, 01/09): aberta enquanto não tem arquivo (convida a
     subir); assim que a primeira mídia chega, recolhe sozinha e vira uma linha
     de resumo, devolvendo a tela pra prévia. Reabre no toque pra trocar/somar. */
  // Celular: o editor virou 3 abas (Texto, Mídia, Prévia). Walter, 19/10/2026:
  // "não fica tudo numa tela só, muita coisa espalhada".
  const [abaMobile, setAbaMobile] = useState<"texto" | "midia" | "previa">("texto");
  // Computador: altura do painel da direita = altura visível do corpo, pra
  // Data + Mídia + Prévia caberem inteiras e a prévia nunca sair da tela.
  const [alturaPainel, setAlturaPainel] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  // Walter (20/10/2026): legenda, tarefas, notas e referências chegam recolhidas.
  const [legendaAberta, setLegendaAberta] = useState(false);
  useEffect(() => { setLegendaAberta(false); }, [post?.id, open]);
  const [weekNumber, setWeekNumber] = useState<number | null>(null);
  
  const [views, setViews] = useState("");
  const [saves, setSaves] = useState("");
  const [comments, setComments] = useState("");
  const [reach, setReach] = useState("");
  const [shares, setShares] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [showPublishCeleb, setShowPublishCeleb] = useState(false);
  const [sections, setSections] = useState<Section[]>(Array(5).fill(null).map(emptySection));
  const [referenceLink, setReferenceLink] = useState("");
  // Link do conteúdo final (arte no Canva, arquivo no Drive, etc.). Reaproveita
  // a coluna drive_folder_url da tabela posts, já usada pelos posts externos.
  const [contentLink, setContentLink] = useState("");
  // Computador: o campo de link do arquivo final só aparece se pedir ou se já tiver link.
  const [linkAberto, setLinkAberto] = useState(false);

  // AI / generation state (inlined from AIAssistantSection so we can render
  // the controls as pills in the new layout).
  const [aiTone, setAiTone] = useState("descontraido");
  const [aiLength, setAiLength] = useState("medio");
  const [aiCaption, setAiCaption] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  // Hashtags (inlined from HashtagsSection).
  const [hashSuggested, setHashSuggested] = useState<string[]>([]);
  const [hashSelected, setHashSelected] = useState<string[]>([]);
  const [hashLoading, setHashLoading] = useState(false);

  // Caption refinement
  const [refineLoading, setRefineLoading] = useState<string | null>(null);
  const [refinedPreview, setRefinedPreview] = useState<string | null>(null);
  // Caption score (nota de gancho + variações)
  const [scoreLoading, setScoreLoading] = useState(false);
  const [scoreResult, setScoreResult] = useState<CaptionScore | null>(null);

  // Refs de rolagem: mainRef é o container do fluxo vertical; conteudoRef é o
  // passo 1 (o Estúdio manda a pessoa de volta pro conteúdo com scroll suave).
  const mainRef = useRef<HTMLDivElement>(null);
  // O corpo do diálogo monta depois do primeiro efeito (portal do Radix): com
  // useRef o efeito via null e nunca media (bug de 19/10/2026). O elemento em
  // estado faz o efeito rodar quando ele aparece.
  const [mainEl, setMainEl] = useState<HTMLDivElement | null>(null);
  const ligarMain = useCallback((el: HTMLDivElement | null) => { mainRef.current = el; setMainEl(el); }, []);
  useEffect(() => { if (open) setAbaMobile("texto"); }, [open]);
  useEffect(() => {
    if (!telaLarga || !open) return;
    const el = mainEl;
    if (!el) return;
    // 32 = respiro de cima e de baixo (py-4 do corpo).
    const medir = () => setAlturaPainel(Math.max(420, el.clientHeight - 32));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [telaLarga, open, mainEl]);
  const irPraAba = (aba: "texto" | "midia" | "previa") => {
    setAbaMobile(aba);
    mainRef.current?.scrollTo({ top: 0 });
  };
  const conteudoRef = useRef<HTMLDivElement>(null);

  // References panel
  const [isRefAiLoading, setIsRefAiLoading] = useState(false);
  const [aiHookCategories, setAiHookCategories] = useState<string[]>([]);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [repurposeOpen, setRepurposeOpen] = useState(false);
  const [repurposeMode, setRepurposeMode] = useState<"repurpose" | "recycle">("repurpose");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [videoTipOpen, setVideoTipOpen] = useState(false);
  const [dontShowVideoTip, setDontShowVideoTip] = useState(false);

  // Auto-save indicator
  const [autoSaveStatus, setAutoSaveStatus] = useState<null | "saving" | "saved" | "error">(null);
  const [saving, setSaving] = useState(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialLoadCompleteRef = useRef(false);

  const { profile } = useActiveProfile();
  // Quem está logado (não a conta aberta): é por ele que YouTube e TikTok liberam.
  const { profile: meuPerfil } = useProfile();
  // LinkedIn como plataforma do post: só o master enquanto está em teste (Walter, 25/11/2026).
  // Liberado pra todos em 25/11/2026 (antes só o master via LinkedIn aqui).
  const plataformas: string[] = [...PLATFORMS, ...PLATAFORMAS_EXTRAS];
  const ehLinkedIn = platform === "linkedin";
  /* Post de YouTube, TikTok ou LinkedIn não é do Instagram (Walter, 26/11/2026:
     "se eu selecionei o YouTube, por que lá em cima tá aparecendo o Instagram e
     do lado a capa do Reels"). Some a caixa do Instagram e a capa do Reels. */
  const redeDeFora = platform === "youtube" || platform === "tiktok" || platform === "linkedin";
  // Post de YouTube com cara de YouTube (Walter, 25/11/2026, mockup aprovado).
  const ehYouTube = platform === "youtube";
  const ehVideoYt = ehYouTube && format === "video";
  // No YouTube a descrição já abre: é o texto que vai pro ar (26/11/2026).
  useEffect(() => { if (open && ehYouTube) setLegendaAberta(true); }, [open, ehYouTube, post?.id]);
  /* ORDEM PELA FASE DO KANBAN (Walter, 26/11/2026: "se a pessoa ta na ideia ...
     a parte de roteiro com gancho e cta vai estar em cima ... e depois conforme
     passar no kanban vai pra baixo"). Ideia, Planejamento e Produzindo: o roteiro
     fica em cima, é o que a pessoa está fazendo. De Pronto em diante: em cima o
     que vai pro ar (título, legenda, tags, capa) e o roteiro desce pro fim.
     A fase é lida só quando o post abre, pra os blocos não pularem de lugar
     enquanto a pessoa troca o status lá dentro. Só no editor do criador. */
  const [vaiProAr, setVaiProAr] = useState(false);
  useEffect(() => {
    if (!open) return;
    const fase = post?.status ?? initialStatus ?? "ideia";
    const pronto = fase === "editando" || fase === "agendado" || fase === "publicado";
    setVaiProAr(pronto);
    if (pronto) setLegendaAberta(true);
  }, [open, post?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Trocar de rede ajusta o formato: o LinkedIn tem lista própria (texto,
  // documento) e esses dois não existem nas outras redes.
  const trocarPlataforma = (p: string) => {
    setPlatform(p);
    if (p === "linkedin" && !FORMATS_BY_PLATFORM.linkedin.includes(format)) setFormat("foto");
    if (p !== "linkedin" && (format === "texto" || format === "documento")) setFormat("foto");
  };
  // Mapa invertido pilarId -> dias da semana, a partir da linha editorial das
  // Configuracoes (profile.editorial_line: CHAVE = dia "SEG"/"TER"..., VALOR = pilar.id).
  // Serve so de enfeite visual: ao lado de cada pilar mostramos o(s) dia(s) sugerido(s).
  // Um pilar pode cair em varios dias (mostra todos) ou nenhum (nao mostra nada).
  const EDITORIAL_DAY_ORDER = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];
  const pillarDays = useMemo(() => {
    const map: Record<string, string[]> = {};
    const line = profile?.editorial_line;
    if (!line) return map;
    for (const [day, pid] of Object.entries(line)) {
      if (typeof pid !== "string" || !pid) continue;
      (map[pid] ||= []).push(day);
    }
    // ordena os dias na sequencia natural da semana
    for (const pid of Object.keys(map)) {
      map[pid].sort((a, b) => EDITORIAL_DAY_ORDER.indexOf(a) - EDITORIAL_DAY_ORDER.indexOf(b));
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.editorial_line]);
  // Identidade da PRÉVIA: dono do post (cliente do Cria Post → conta ativa → neutro),
  // nunca automaticamente o usuário logado. No criador (conta própria) o tiktok_handle
  // dele ainda serve de fallback quando não há handle do Instagram.
  const previewIdentity = usePostPreviewIdentity(
    post?.external_client_id ?? null,
    profile?.tiktok_handle ?? null,
  );
  const { brandContext } = useBrandContext();
  // Cria Manchete (antes Foto com frase) no criador (Walter, 16/12/2026): era pra estar aqui também, não só no Cria Post.
  const [fraseOpen, setFraseOpen] = useState(false);
  const pdfRef = useRef<HTMLDivElement>(null);
  const { exportPdf, exportPdfBlob } = usePdfExport();
  const [gerandoPdf, setGerandoPdf] = useState(false);
  /* PDF DO ROTEIRO. No computador baixa direto. No celular, o download por link
     não funciona no app instalado do iPhone (o toque "não faz nada"), então o
     PDF vai pro menu de compartilhar. Gerar o PDF leva uns segundos e o iPhone
     só abre esse menu logo depois de um toque; se o tempo passou, o aviso traz
     um botão "Abrir" que usa um toque novo. */
  const baixarRoteiroPdf = async () => {
    const nome = `roteiro-${title.slice(0, 20).replace(/\s+/g, "-").toLowerCase() || "post"}`;
    const toque = typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
    if (!toque || typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
      await exportPdf(pdfRef, nome);
      return;
    }
    setGerandoPdf(true);
    try {
      const blob = await exportPdfBlob(pdfRef);
      if (!blob) return;
      const arquivo = new File([blob], `${nome}.pdf`, { type: "application/pdf" });
      if (!navigator.canShare({ files: [arquivo] })) { await exportPdf(pdfRef, nome); return; }
      const compartilhar = () => navigator.share({ files: [arquivo], title: nome }).catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        toast.error("Não consegui abrir o menu do celular.");
      });
      try {
        await navigator.share({ files: [arquivo], title: nome });
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        toast.success("PDF do roteiro pronto", { action: { label: "Abrir", onClick: () => void compartilhar() }, duration: 15000 });
      }
    } finally {
      setGerandoPdf(false);
    }
  };

  const [driveMedia, setDriveMedia] = useState<DriveRef[]>([]);
  const [pendingDriveFiles, setPendingDriveFiles] = useState<DriveRef[]>([]);
  // Capa do Reels escolhida antes do post existir (gravada no cover_url ao criar).
  const [capaNova, setCapaNova] = useState<string | null>(null);
  // Ref ids de mídia de slide (carrossel) inserida com post_id=null
  // que precisa de backfill no save. Não vai em pendingDriveFiles
  // porque mediaList usa essa lista pra renderizar a mídia primária do post.
  const [pendingSectionRefIds, setPendingSectionRefIds] = useState<string[]>([]);
  const [uploadingLocal, setUploadingLocal] = useState(false);
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  const { pickAndSave, picking } = useGoogleDrive();
  const { startUpload, updateUpload, finishUpload, hasActive: hasActiveUpload, uploads } = useUploadProgress();
  const queryClient = useQueryClient();
  
  const { createPost, updatePost, deletePost } = usePosts();
  // Walter, 29/12/2026: a prévia "Na grade" mostra o post entre os vizinhos do perfil.
  const vizinhosDaGrade = useVizinhosDaGrade(idDoPost, open);
  const { referenceFormats } = useReferenceLibrary();
  const { userHooks, userPrompts } = useUserLibrary();

  const refFormats = useMemo(
    () => [...referenceFormats].sort((a, b) => a.platform.localeCompare(b.platform)),
    [referenceFormats],
  );
  const userRefHooks = useMemo(
    () => [...userHooks].sort((a, b) => (b.is_favorite ? 1 : 0) - (a.is_favorite ? 1 : 0)),
    [userHooks],
  );
  const userRefPrompts = useMemo(
    () => [...userPrompts].sort((a, b) => (b.is_favorite ? 1 : 0) - (a.is_favorite ? 1 : 0)),
    [userPrompts],
  );

  const fetchDriveMedia = useCallback(async (postId: string) => {
    const { data } = await supabase
      .from("external_media_refs")
      .select("id, external_file_id, file_name, file_type, thumbnail_url, view_url, provider, download_url, bunny_video_id")
      .eq("post_id", postId)
      .eq("substituida", false) // versão antiga de entrega fica só no histórico
      // Ordem do carrossel: a `position` gravada no reorder manda; quem nunca
      // foi reordenado (position null) cai pro created_at, ordem de chegada.
      .order("position", { ascending: true, nullsFirst: true })
      .order("created_at", { ascending: true });
    setDriveMedia((data as DriveRef[]) || []);
  }, []);

  const removeDriveRef = async (ref: DriveRef) => {
    // Lock por id: evita re-invocação se o usuário clica no X várias vezes
    // enquanto a primeira chamada ainda está rolando.
    if (removingIds.has(ref.id)) return;
    setRemovingIds((prev) => {
      const next = new Set(prev);
      next.add(ref.id);
      return next;
    });
    // Só limpamos a UI local quando a remoção realmente foi concluída; se abortar
    // (falha no Bunny), o item precisa continuar visível pra o usuário tentar de novo.
    let removalDone = false;
    try {
      // Pega o file_size pra devolver pra cota (DriveRef em memória não tem esse campo).
      let refSize: number | null = null;
      const countsTowardQuota = ref.provider === "bunny" || ref.provider === "storage";
      if (countsTowardQuota && !ref.id.startsWith("temp-")) {
        const { data: sizeRow } = await supabase
          .from("external_media_refs")
          .select("file_size")
          .eq("id", ref.id)
          .maybeSingle();
        refSize = (sizeRow as { file_size: number | null } | null)?.file_size ?? null;
      }

      // Vídeos do Bunny: tentar deletar no Bunny PRIMEIRO (a edge confere a ref antes de deletar).
      // A edge trata 404 como sucesso (idempotência); só retorna erro em falha real.
      // Se o invoke falhar, ABORTA a remoção: NÃO apagamos a ref (senão o vídeo pago
      // fica órfão no Bunny sem ninguém pra rastreá-lo). O usuário tenta de novo.
      if (ref.provider === "bunny" && ref.external_file_id) {
        let bunnyFailed = false;
        try {
          const { error } = await supabase.functions.invoke("bunny-delete-video", {
            body: { videoGuid: ref.external_file_id, accountId: userId },
          });
          if (error) { console.error("[bunny-delete-video] invoke error", error); bunnyFailed = true; }
        } catch (e) {
          console.error("[bunny-delete-video] invoke threw", e);
          bunnyFailed = true;
        }
        if (bunnyFailed) {
          toast.error("Não foi possível remover o vídeo agora, tente de novo.");
          return; // finally libera o lock; a ref e a UI local permanecem
        }
      }
      await supabase.from("external_media_refs").delete().eq("id", ref.id);
      removalDone = true;

      // Devolve cota (bunny + storage). Drive nunca conta.
      if (countsTowardQuota && refSize && refSize > 0 && userId) {
        const { error: decErr } = await (supabase.rpc as unknown as (
          fn: string, args: unknown,
        ) => Promise<{ error: unknown }>)("increment_storage", { _user: userId, _delta: -refSize });
        if (decErr) console.error("[bunny] increment_storage failed (-)", decErr);
        queryClient.invalidateQueries({ queryKey: ["active-profile"] });
        queryClient.invalidateQueries({ queryKey: ["profile"] });
      }
    } finally {
      // Só limpa a UI local se a remoção foi concluída (abortou = item permanece).
      // O lock é SEMPRE liberado.
      if (removalDone) {
        setPendingDriveFiles((prev) => prev.filter((f) => f.id !== ref.id));
        setDriveMedia((prev) => prev.filter((m) => m.id !== ref.id));
      }
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(ref.id);
        return next;
      });
    }
  };

  // Load post data into form state
  useEffect(() => {
    initialLoadCompleteRef.current = false;
    if (post) {
      setTitle(post.title);
      setPlatform(post.platform);
      setFormat(post.format);
      setPillarId(post.pillar_id || "");
      setStatus(post.status);
      setHook(post.hook || "");
      setScript(post.script || "");
      setCaption(post.caption || "");
      setYt(lerYoutube((post as unknown as { youtube?: unknown }).youtube));
      setCta(post.cta || "");
      setScheduledDate(post.scheduled_date || "");
      setScheduledTime(post.scheduled_time || "");
      setNotes(post.notes || "");
      setWeekNumber(post.week_number ?? null);
      
      setViews(post.result_views?.toString() || "");
      setSaves(post.result_saves?.toString() || "");
      setComments(post.result_comments?.toString() || "");
      setReach(post.result_reach?.toString() || "");
      setShares(post.result_shares?.toString() || "");
      setShowResults(post.status === "publicado");
      setReferenceLink((post as unknown as { reference_link?: string }).reference_link || "");
      setContentLink((post as unknown as { drive_folder_url?: string }).drive_folder_url || "");
      try {
        const parsed = JSON.parse((post as unknown as { sections?: string }).sections || "[]");
        setSections(
          parsed.length > 0
            ? parsed.map((s: unknown) =>
                typeof s === "string" ? { ...emptySection(), text: s } : { ...emptySection(), ...(s as object) }
              )
            : Array(5).fill(null).map(emptySection)
        );
      } catch {
        setSections(Array(5).fill(null).map(emptySection));
      }
    } else {
      setTitle(""); setPlatform(initialPlatform || "instagram"); setFormat(initialFormat || "reels");
      setPillarId(""); setStatus(initialStatus || "ideia"); setHook(""); setScript("");
      setCaption(""); setYt({}); setCta(""); setScheduledDate(initialDate || ""); setScheduledTime(""); setNotes("");
      setWeekNumber(null);
      
      setViews(""); setSaves(""); setComments(""); setReach(""); setShares(""); setShowResults(false); setReferenceLink(""); setContentLink("");
      setSections(Array(5).fill(null).map(emptySection));
      setDriveMedia([]);
      setPendingDriveFiles([]);
      if (userId) {
        supabase
          .from("external_media_refs")
          .delete()
          .eq("user_id", userId)
          .is("post_id", null)
          .lt("created_at", new Date(Date.now() - 5 * 60 * 1000).toISOString())
          .then(() => {});
      }
    }
    if (post) fetchDriveMedia(post.id);

    // Allow auto-save once initial load has settled.
    const t = setTimeout(() => { initialLoadCompleteRef.current = true; }, 250);
    return () => clearTimeout(t);
  }, [post, open, fetchDriveMedia, userId]);

  // Ao fechar o editor, o aviso "sem mídia" dos quadros precisa reconferir: a
  // presença de mídia mora em external_media_refs, mas Criando, Início, Feed e
  // Aprovação leem de caches próprios (staleTime 5min) que o editor não
  // invalidava. Sem isto, adicionar mídia e voltar ao quadro ainda mostrava
  // "sem mídia" até o cache vencer (Walter, 16/11/2026).
  const editorEstavaAberto = useRef(false);
  useEffect(() => {
    if (open) { editorEstavaAberto.current = true; return; }
    if (!editorEstavaAberto.current) return;
    editorEstavaAberto.current = false;
    for (const k of ["criando-previas", "inicio-midias", "feed-thumbnails", "approval-thumbs"]) {
      queryClient.invalidateQueries({ queryKey: [k] });
    }
  }, [open, queryClient]);

  // Reset sections when format changes (only for new posts)
  useEffect(() => {
    if (isNew) {
      const structure = getFormatStructure(format);
      const count = structure.hasDynamicSections ? (structure.defaultSections || 5) : 0;
      setSections(count > 0 ? Array(count).fill(null).map(emptySection) : []);
    }
  }, [format, isNew]);

  const buildSavePayload = useCallback(() => ({
    title: sanitizeText(title),
    platform,
    format,
    pillar_id: pillarId || null,
    status,
    hook: hook ? sanitizeText(hook) : null,
    script: script ? sanitizeText(script) : null,
    caption: caption ? sanitizeText(caption) : null,
    cta: cta ? sanitizeText(cta) : null,
    scheduled_date: scheduledDate || null,
    scheduled_time: scheduledTime || null,
    notes: notes ? sanitizeText(notes) : null,
    week_number: weekNumber,
    result_views: views ? parseInt(views) : null,
    result_saves: saves ? parseInt(saves) : null,
    result_comments: comments ? parseInt(comments) : null,
    result_reach: reach ? parseInt(reach) : null,
    result_shares: shares ? parseInt(shares) : null,
    sections: JSON.stringify(
      sections.map((s) => ({ ...s, text: sanitizeText(s.text), captacao: sanitizeText(s.captacao) }))
    ),
    reference_link: referenceLink || null,
    // Link do conteúdo final (Drive/Canva). Reaproveita drive_folder_url.
    drive_folder_url: contentLink || null,
    // Só post de YouTube grava a coluna youtube; categoria e idioma já saem com o padrão.
    ...(platform === "youtube" ? {
      youtube: {
        ...yt,
        titulo: yt.titulo?.trim() ? sanitizeText(yt.titulo.trim()) : null,
        categoria: yt.categoria ?? categoriaDoNicho(profile?.niche),
        idioma: yt.idioma ?? "pt-BR",
      },
    } : {}),
    user_id: userId,
  }), [title, platform, format, pillarId, status, hook, script, caption, cta, yt, profile?.niche,
       scheduledDate, scheduledTime, notes, weekNumber, views, saves, comments, reach, shares, sections, referenceLink, contentLink, userId]);

  // Debounced auto-save for existing posts.
  // Skipped for new posts (would create empty drafts) and during initial load.
  useEffect(() => {
    if (!post || !open || !initialLoadCompleteRef.current) return;
    if (!title.trim()) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    setAutoSaveStatus("saving");
    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        /* DATA, HORA E ETAPA SÓ NO "SALVAR" (Walter, 08/11/2026: "mudo a data
           dentro do card e ela muda sozinha antes de eu apertar salvar"). E o
           auto-save regravava a etapa velha por cima de quem acabou de
           publicar (o card voltava pra Agendado com o post já no Instagram).
           O auto-save cuida só do texto; data, hora e etapa vão no Salvar. */
        const { scheduled_date: _d, scheduled_time: _t, status: _s, ...soTexto } = buildSavePayload();
        void _d; void _t; void _s;
        await updatePost.mutateAsync({ id: post.id, updates: soTexto });
        setAutoSaveStatus("saved");
        setTimeout(() => setAutoSaveStatus(null), 1500);
      } catch {
        // Falha do auto-save não pode sumir em silêncio (usuário perderia o texto ao fechar).
        setAutoSaveStatus("error");
      }
    }, 1500);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, platform, format, pillarId, hook, script, caption, cta,
       notes, weekNumber, referenceLink, contentLink, sections, open, post?.id]);

  /* Grava já o que o auto-save ainda ia gravar (Publicar no Instagram chama
     antes de abrir a conferência, pra data e hora nunca saírem velhas). */
  const gravarPendente = useCallback(async () => {
    // Agendar/publicar é uma ação explícita: grava tudo, inclusive data e hora
    // (que o auto-save não grava mais), pra conferência usar o que está na tela.
    if (!idDoPost) return;
    if (autoSaveTimerRef.current) { clearTimeout(autoSaveTimerRef.current); autoSaveTimerRef.current = null; }
    await updatePost.mutateAsync({ id: idDoPost, updates: buildSavePayload() });
    setAutoSaveStatus("saved");
    setTimeout(() => setAutoSaveStatus(null), 1500);
  }, [idDoPost, updatePost, buildSavePayload]);

  const handleAiReferences = async () => {
    if (aiHookCategories.length > 0 || isRefAiLoading) return;
    setIsRefAiLoading(true);
    try {
      const pillar = pillars.find((p) => p.id === pillarId)?.name || "";
      const result = await filterReferences({ platform, format, pillar, title }, userId);
      if (result && result.hook_categories) {
        setAiHookCategories(result.hook_categories);
      }
    } catch (e) {
      console.error("AI References failed", e);
    } finally {
      setIsRefAiLoading(false);
    }
  };

  const handleLocalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    // CRÍTICO: snapshot dos arquivos como Array ANTES de qualquer manipulação.
    // FileList é live, `e.target.value = ""` esvazia o FileList referenciado, então
    // precisamos copiar para um Array primeiro.
    const fileList = e.target.files;
    const files: File[] = fileList ? Array.from(fileList) : [];
    e.target.value = ""; // agora seguro, `files` já é snapshot independente
    const hasVideo = files.some((f) => {
      const ext = (f.name.split(".").pop() || "").toLowerCase();
      return (f.type || "").toLowerCase().startsWith("video/") || VIDEO_EXTS.includes(ext);
    });
    if (hasVideo && localStorage.getItem("hide_video_upload_tip") !== "true") {
      setVideoTipOpen(true);
    }

    if (files.length === 0 || !userId) {
      return;
    }
    let anyUploaded = false;
    try {
      setUploadingLocal(true);
      for (const initialRaw of files) {
        let raw = initialRaw;
        const ext = (raw.name.split(".").pop() || "").toLowerCase();
        const mimeLower = (raw.type || "").toLowerCase();
        // Detecta vídeo por MIME OU extensão (browsers às vezes não setam MIME pra .mov/.hevc).
        const isVideo = mimeLower.startsWith("video/") || VIDEO_EXTS.includes(ext);
        // HEIC/HEIF inclui Live Photos do iPhone (image/heic-sequence, image/heif-sequence)
        // e variantes em uppercase (alguns iOS Safari mandam "IMAGE/HEIC").
        const isHeic =
          /heic|heif/.test(mimeLower) || HEIC_EXTS.includes(ext);

        if (raw.size === 0) {
          toast.error(`${raw.name}: arquivo vazio.`);
          continue;
        }

        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

        if (isVideo) {
          // Vídeo: sem limite de 50MB; teto de sanidade de 2GB. Cota do plano controla totais.
          if (raw.size > VIDEO_MAX_BYTES) {
            toast.error(`${raw.name}: vídeo muito grande (máx 2GB).`);
            continue;
          }
          // Vídeo → Bunny Stream via TUS (player transcodifica qualquer codec)
          const toastId = toast.loading(`Preparando ${raw.name}…`);
          let trackedUploadId: string | null = null;
          let createdRefId: string | null = null;   // ref já exibido (pra limpar se o envio falhar)
          let createdRefIsTemp = false;
          try {
            /* `scope: "criapost"` (Walter, 14/09/2026): peça de cliente mora na
               library cria-criapost. A do Cria fica só pros arquivos do próprio
               produto. Sem o escopo, o vídeo do editor ia parar lá junto. */
            const { data: sig, error: sigErr } = await supabase.functions.invoke("bunny-create-video", {
              body: { fileName: raw.name, accountId: userId, scope: "criapost" },
            });
            if (sigErr || !sig?.videoGuid) {
              let reason: string | undefined = (sig as { error?: string } | null)?.error;
              if (!reason && sigErr) {
                try {
                  const body = await (sigErr as unknown as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
                  reason = body?.error;
                } catch { /* corpo já consumido */ }
                reason = reason ?? (sigErr as Error).message;
              }
              console.error("[bunny] create-video failed", reason, sigErr ?? sig);
              toast.error(`Falha ao iniciar: ${reason ?? "erro desconhecido"}`, { id: toastId });
              continue;
            }
            const { videoGuid, libraryId, signature, expiration } = sig as {
              videoGuid: string; libraryId: string | number; signature: string; expiration: number;
            };

            const viewUrl = `https://iframe.mediadelivery.net/embed/${libraryId}/${videoGuid}`;
            // A miniatura vem do CDN da MESMA library onde o vídeo foi criado.
            const thumbUrl = `https://${BUNNY_CRIAPOST_CDN_HOSTNAME}/${videoGuid}/thumbnail.jpg`;

            // 1) Cacheia o arquivo local AGORA → já dá pra publicar na hora, sem esperar o envio.
            const _shareUrl = resolveShareableUrl(viewUrl, "bunny");
            if (_shareUrl) void cacheShareFile(_shareUrl, raw);
            rememberLocalVideo(viewUrl, raw);

            // 2) Mostra o vídeo no editor JÁ (publicável). O envio pro Bunny roda em segundo plano.
            if (post?.id) {
              const { data: inserted, error: insErr } = await supabase
                .from("external_media_refs")
                .insert({
                  user_id: userId,
                  post_id: post.id,
                  provider: "bunny",
                  bunny_video_id: videoGuid,
                  external_file_id: videoGuid,
                  file_name: raw.name,
                  file_type: raw.type,
                  file_size: raw.size,
                  thumbnail_url: thumbUrl,
                  view_url: viewUrl,
                  expires_at: expiresAt,
                })
                .select("id, external_file_id, file_name, file_type, thumbnail_url, view_url, provider")
                .single();
              if (insErr || !inserted) {
                console.error("[bunny] ref insert error", insErr);
                toast.error(`Erro ao salvar referência de ${raw.name}`, { id: toastId });
                continue;
              }
              setDriveMedia((prev) => [...prev, inserted as DriveRef]);
              createdRefId = (inserted as DriveRef).id;
              createdRefIsTemp = false;
            } else {
              const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
              const tempRef: DriveRef = {
                id: tempId,
                file_name: raw.name,
                file_type: raw.type,
                thumbnail_url: thumbUrl,
                view_url: viewUrl,
                external_file_id: videoGuid,
                provider: "bunny",
                bunny_video_id: videoGuid,
                file_size: raw.size,
              };
              setPendingDriveFiles((prev) => [...prev, tempRef]);
              createdRefId = tempId;
              createdRefIsTemp = true;
            }

            // 3) Envio em segundo plano.
            toast.loading(`Enviando ${raw.name}… 0%`, { id: toastId });
            startUpload(videoGuid, raw.name);
            trackedUploadId = videoGuid;

            // App de loja (26/11/2026): segue subindo ao sair do app e retoma
            // com mais tentativas ao voltar (lib/segundoPlano). No site, igual.
            await comSegundoPlano(() => new Promise<void>((resolve, reject) => {
              const upload = new tus.Upload(raw, {
                endpoint: "https://video.bunnycdn.com/tusupload",
                retryDelays: ehAppNativo() ? esperasDoEnvio() : [0, 3000, 5000, 10000, 20000],
                headers: {
                  AuthorizationSignature: signature,
                  AuthorizationExpire: String(expiration),
                  VideoId: videoGuid,
                  LibraryId: String(libraryId),
                },
                metadata: { filetype: raw.type, title: raw.name },
                onProgress: (sent, total) => {
                  const pct = Math.round((sent / total) * 100);
                  toast.loading(`Enviando ${raw.name}… ${pct}%`, { id: toastId });
                  updateUpload(videoGuid, pct);
                },
                onError: (e) => reject(e),
                onSuccess: () => resolve(),
              });
              upload.start();
            }));

            // 4) Envio concluído → conta cota e finaliza.
            const { error: incErr } = await (supabase.rpc as unknown as (
              fn: string, args: unknown,
            ) => Promise<{ error: unknown }>)("increment_storage", { _user: userId, _delta: raw.size });
            if (incErr) console.error("[bunny] increment_storage failed (+)", incErr);
            queryClient.invalidateQueries({ queryKey: ["active-profile"] });
            queryClient.invalidateQueries({ queryKey: ["profile"] });
            toast.success(`${raw.name} enviado!`, { id: toastId });
            if (trackedUploadId) finishUpload(trackedUploadId, "done");
            anyUploaded = true;
            continue;
          } catch (e) {
            console.error("[bunny] upload failed", e);
            toast.error(`Falha no upload de ${raw.name}`, { id: toastId });
            if (trackedUploadId) finishUpload(trackedUploadId, "error");
            // Remove o vídeo que já tinha sido exibido (o envio falhou).
            if (createdRefId) {
              const refId = createdRefId;
              if (createdRefIsTemp) {
                setPendingDriveFiles((prev) => prev.filter((f) => f.id !== refId));
              } else {
                setDriveMedia((prev) => prev.filter((m) => m.id !== refId));
                await supabase.from("external_media_refs").delete().eq("id", refId);
              }
            }
            continue;
          }
        }

        // FOTO → Storage (HEIC→JPEG se necessário, compressão, upload, ref device)
        if (isHeic) {
          let converted: File | null = null;
          // Caminho principal: decode nativo (Safari/WebKit/iPhone resolve isso).
          try {
            converted = await heicToJpegNative(raw);
          } catch (errNative) {
            console.warn("[upload] heic native decode failed, trying heic2any", { name: initialRaw.name, errNative });
            // Fallback: heic2any (libheif WASM), funciona em Chrome/Firefox/Windows.
            try {
              // Import dinâmico: heic2any é pesado (~350 kB gzip). Só baixa no
              // fallback real de conversão HEIC, não a cada abertura de post.
              const heic2any = (await import("heic2any")).default;
              const out = await heic2any({ blob: raw, toType: "image/jpeg", quality: 0.85 });
              const blob = Array.isArray(out) ? out[0] : out;
              converted = new File(
                [blob as Blob],
                raw.name.replace(/\.(heic|heif)$/i, ".jpg"),
                { type: "image/jpeg" },
              );
            } catch (errLib) {
              console.error("[upload] heic conversion failed (native + heic2any)", { name: initialRaw.name, mime: initialRaw.type, errLib });
              toast.error(`Não consegui converter ${initialRaw.name}. Tente exportar como JPEG.`);
              continue;
            }
          }
          raw = converted;
        }
        const validation = validateUpload(raw, "postMedia");
        if (!validation.ok) {
          toast.error(validation.reason);
          continue;
        }
        // Qualidade cheia (04/11/2026): antes re-encodava em JPEG 82% e 1920px, e o Instagram
        // ainda comprime de novo. Agora sobe o original (só reduz acima de 4096px).
        const file = await capFullImage(raw);
        const safeName = sanitizeStoragePath(file.name);
        const path = `${userId}/${Date.now()}-${safeName}`;

        const { error: upErr } = await supabase.storage
          .from("media")
          .upload(path, file, { upsert: true, contentType: file.type });
        if (upErr) {
          console.error("[upload] storage error", upErr);
          toast.error(`Erro ao enviar ${file.name}: ${upErr.message}`);
          continue;
        }

        const { data: urlData } = supabase.storage.from("media").getPublicUrl(path);
        const publicUrl = urlData.publicUrl;

        if (post?.id) {
          const { data: inserted, error: insErr } = await supabase
            .from("external_media_refs")
            .insert({
              user_id: userId,
              post_id: post.id,
              provider: "device",
              file_name: file.name,
              file_type: file.type,
              thumbnail_url: publicUrl,
              view_url: publicUrl,
              external_file_id: path,
              expires_at: expiresAt,
            })
            .select("id, external_file_id, file_name, file_type, thumbnail_url, view_url, provider")
            .single();
          if (insErr || !inserted) {
            console.error("[upload] insert error", insErr);
            toast.error(`Erro ao salvar referência de ${file.name}`);
            continue;
          }
          setDriveMedia((prev) => [...prev, inserted as DriveRef]);
        } else {
          const tempRef: DriveRef = {
            id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            file_name: file.name,
            file_type: file.type,
            thumbnail_url: publicUrl,
            view_url: publicUrl,
            external_file_id: path,
            provider: "device",
            file_size: file.size,
          };
          setPendingDriveFiles((prev) => [...prev, tempRef]);
        }
        anyUploaded = true;
      }
      if (anyUploaded) toast.success("Mídia adicionada!");
    } catch (err) {
      console.error("[upload] unexpected", err);
      toast.error("Erro ao enviar mídia.");
    } finally {
      setUploadingLocal(false);
    }
  };

  const openLocalFilePicker = useCallback(() => {
    if (!userId) return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*,video/*";
    input.multiple = true;
    // Off-screen mas no DOM, garante que o input não seja GC'd antes do change event
    input.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none";

    const cleanup = () => {
      if (input.parentNode) input.parentNode.removeChild(input);
    };

    input.addEventListener("change", async (e) => {
      try {
        await handleLocalUpload(e as unknown as React.ChangeEvent<HTMLInputElement>);
      } finally {
        cleanup();
      }
    }, { once: true });

    // Chrome dispara 'cancel' quando o usuário fecha o picker sem selecionar nada
    input.addEventListener("cancel", cleanup, { once: true });

    // Fallback: se nada acontecer em 5min, limpa
    setTimeout(() => {
      if (!input.files || input.files.length === 0) cleanup();
    }, 5 * 60 * 1000);

    document.body.appendChild(input);
    input.click();
  }, [userId, handleLocalUpload]);

  const handleDrivePick = async () => {
    if (picking) return;
    if (isNew) {
      try {
        const pickStartedAt = new Date().toISOString();
        await pickAndSave(undefined);
        const { data } = await supabase
          .from("external_media_refs")
          .select("id, external_file_id, file_name, file_type, thumbnail_url, view_url, provider")
          .eq("user_id", userId)
          .is("post_id", null)
          .gte("created_at", pickStartedAt)
          .order("created_at", { ascending: false });
        if (data && data.length > 0) {
          setPendingDriveFiles((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const newFiles = (data as DriveRef[]).filter((d) => !existingIds.has(d.id));
            return [...newFiles, ...prev];
          });
        }
      } catch (err) {
        console.error(err);
      }
    } else {
      await pickAndSave(post?.id);
      if (post) fetchDriveMedia(post.id);
    }
  };


  const handleSave = async (opts?: { ficarAberto?: boolean }) => {
    if (!title.trim() || saving) return; // trava double-submit (inclui a etapa de IA)
    setSaving(true);
    try {
    const wasPublished = status === "publicado" && post?.status !== "publicado";
    const data: Record<string, unknown> = { ...buildSavePayload() };

    if (wasPublished) {
      data.published_at = new Date().toISOString();
      try {
        const pillar = pillars.find((p) => p.id === pillarId)?.name || "";
        const summary = await generateArchiveSummary({ title, platform, format, pillar }, userId);
        if (summary) data.archive_summary = summary;
      } catch (e) {
        console.error("AI Summary failed", e);
      }
    }

    let newPostId: string | undefined;
    try {
      const jaExiste = post?.id ?? criadoRef.current;
      if (jaExiste) {
        await updatePost.mutateAsync({ id: jaExiste, updates: data });
        newPostId = jaExiste;
      } else {
        const created = await createPost.mutateAsync(data as never);
        newPostId = created.id;
        criadoRef.current = created.id;
        setCriado(created.id);
      }
    } catch {
      toast.error("Erro ao salvar post.");
      return;
    }

    if (isNew && newPostId) {
      /* MÍDIA SUBIDA ANTES DO PRIMEIRO SALVAR (Walter, 05/11/2026: salvou o
         Reels novo e o vídeo sumiu). Vídeo e foto subidos do computador num
         post que ainda não existia ficavam só na memória, com id "temp-", e
         aqui o update por id não achava nada no banco: o post nascia sem
         mídia (e agendado sem vídeo). Agora os temporários viram linha de
         verdade com o post recém-criado, na mesma ordem da tira. */
      const temporarios = pendingDriveFiles.filter((f) => f.id.startsWith("temp-"));
      const trocaId = new Map<string, string>();
      if (temporarios.length > 0) {
        const expira = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        const { data: criados, error: refErr } = await supabase
          .from("external_media_refs")
          .insert(temporarios.map((f) => ({
            user_id: userId,
            post_id: newPostId,
            provider: f.provider ?? "device",
            bunny_video_id: f.provider === "bunny" ? (f.bunny_video_id ?? f.external_file_id ?? null) : null,
            external_file_id: f.external_file_id ?? null,
            file_name: f.file_name,
            file_type: f.file_type,
            file_size: f.file_size ?? null,
            thumbnail_url: f.thumbnail_url,
            view_url: f.view_url,
            expires_at: expira,
          })) as never)
          .select("id");
        if (refErr || !criados) {
          console.error("[save] insert dos refs temporários falhou", refErr);
          toast.error("O post foi criado, mas a mídia não ficou salva. Abra o post e suba o arquivo de novo.");
        } else {
          (criados as { id: string }[]).forEach((c, i) => trocaId.set(temporarios[i].id, c.id));
        }
      }
      if (capaNova && temCapa(format)) {
        const { error: capaErr } = await (supabase as unknown as {
          from: (t: string) => { update: (v: unknown) => { eq: (c: string, v: string) => Promise<{ error: unknown }> } };
        }).from("posts").update({ cover_url: capaNova }).eq("id", newPostId);
        if (capaErr) {
          console.error("[save] capa do post novo", capaErr);
          toast.error("O post foi criado, mas a capa não ficou salva. Abra o post e escolha de novo.");
        }
      }
      const driveIds = pendingDriveFiles.map((f) => trocaId.get(f.id) ?? f.id);
      const allPendingIds = [...driveIds, ...pendingSectionRefIds];
      if (allPendingIds.length > 0) {
        await supabase
          .from("external_media_refs")
          .update({ post_id: newPostId })
          .in("id", allPendingIds);
        // Grava a ordem do carrossel (posição) na ordem em que a tira ficou,
        // pra o reorder feito antes do primeiro save sobreviver ao recarregar.
        await Promise.all(
          driveIds.map((id, idx) =>
            id.startsWith("temp-")
              ? Promise.resolve()
              : supabase.from("external_media_refs").update({ position: idx }).eq("id", id),
          ),
        );
        /* Criou e ficou aberto pra publicar: a tira continua mostrando a mídia,
           já com os ids de verdade (o post ainda está no modo "novo" na tela). */
        setPendingDriveFiles(opts?.ficarAberto ? pendingDriveFiles.map((f) => ({ ...f, id: trocaId.get(f.id) ?? f.id })) : []);
        setPendingSectionRefIds([]);
      }
    }

    if (wasPublished) {
      // Confete + selo só na primeira publicação da semana (ver lib/confetti).
      if (primeiraPublicacaoDaSemana(userId)) {
        fireConfetti();
        setShowPublishCeleb(true);
      }
      toast.success("Conteúdo publicado!");
      /* APERTOU, SALVOU (Gabriela, 09/10/2026): "deixar liso igual de social
         mídia". Publicar mantinha o editor aberto pra preencher resultados, e
         ela tinha que fechar na mão. Agora fecha como qualquer save; os campos
         de resultado aparecem quando ela reabrir o post (status publicado). */
      onOpenChange(false);
    } else if (opts?.ficarAberto) {
      toast.success("Post criado. Agora é só publicar.");
    } else {
      toast.success(post || criado ? "Post atualizado!" : "Post criado!");
      onOpenChange(false);
    }
    onSaved();
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = (newStatus: string) => {
    setStatus(newStatus);
    if (newStatus === "publicado") setShowResults(true);
  };

  // AI: generate caption (inlined from AIAssistantSection)
  const handleGenerateCaption = async () => {
    if (!title || aiLoading) return;
    setAiLoading(true);
    setAiCaption("");
    try {
      const result = await callAIContextBuilder({
        userId,
        operation: "generate-caption",
        data: {
          titulo: title,
          formato: format,
          plataforma: platform,
          tom: aiTone,
          tamanho: aiLength,
          pilar: pillars.find((p) => p.id === pillarId)?.name,
          nicho: profile?.niche,
          conteudo: caption,
          roteiro: sections.map((s) => s.text).filter(Boolean).join(" | "),
          brandContext,
        },
      });
      const text = typeof result === "string" ? result.replace(/```\n?|```/g, "").trim() : String(result ?? "");
      setAiCaption(text);
    } catch (e) {
      console.error("Generate caption failed", e);
      toast.error("Erro ao gerar legenda.");
    } finally {
      setAiLoading(false);
    }
  };

  // AI: suggest hashtags (inlined from HashtagsSection)
  const hashGroups = useMemo(() => {
    const third = Math.ceil(hashSuggested.length / 3);
    return {
      high: hashSuggested.slice(0, third),
      medium: hashSuggested.slice(third, third * 2),
      niche: hashSuggested.slice(third * 2),
    };
  }, [hashSuggested]);

  const handleSuggestHashtags = async () => {
    if (!title || hashLoading) return;
    setHashLoading(true);
    setHashSuggested([]);
    setHashSelected([]);
    try {
      const result = await callAIContextBuilder({
        userId,
        operation: "suggest-hashtags",
        data: {
          titulo: title,
          formato: format,
          plataforma: platform,
          pilar: pillars.find((p) => p.id === pillarId)?.name,
          nicho: profile?.niche,
          legenda: caption,
          brandContext,
        },
      });
      const raw = typeof result === "string" ? result.replace(/```json?\n?|\n?```/g, "").trim() : "";
      let tags: string[] = [];
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) tags = parsed.map(String);
      } catch {
        tags = raw.split(/[,\n]+/).map((t) => t.replace(/^#?\s*/, "").trim()).filter(Boolean);
      }
      const clean = tags.slice(0, 30);
      setHashSuggested(clean);
      setHashSelected(clean.slice(0, 10));
    } catch (e) {
      console.error("Suggest hashtags failed", e);
      toast.error("Erro ao sugerir hashtags.");
    } finally {
      setHashLoading(false);
    }
  };

  const toggleHash = (tag: string) => {
    setHashSelected((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  // AI: refine existing caption (rephrase / shorten / expand / tone shifts)
  const handleRefineCaption = async (key: string, instruction: string) => {
    if (!caption || refineLoading) return;
    setRefineLoading(key);
    setRefinedPreview(null);
    try {
      const result = await callAIContextBuilder({
        userId,
        operation: "refine-caption",
        data: {
          legenda_original: caption,
          instrucao: instruction,
          nicho: profile?.niche,
          plataforma: platform,
          formato: format,
          brandContext,
        },
      });
      const text =
        typeof result === "string"
          ? result.replace(/```\n?|```/g, "").replace(/^["']|["']$/g, "").trim()
          : String(result ?? "");
      setRefinedPreview(text);
    } catch {
      toast.error("Erro ao refinar legenda.");
    } finally {
      setRefineLoading(null);
    }
  };

  // AI: avaliar legenda (nota de gancho + melhorias + 3 variações)
  const handleScoreCaption = async () => {
    if (!caption || caption.length < 10 || scoreLoading) return;
    setScoreLoading(true);
    setScoreResult(null);
    try {
      const result = await callAIContextBuilder({
        userId,
        operation: "score-caption",
        data: { legenda: caption, plataforma: platform, formato: format, nicho: profile?.niche },
      });
      const obj = (typeof result === "string" ? JSON.parse(result) : result) as CaptionScore;
      if (obj && typeof obj.nota === "number") setScoreResult(obj);
      else throw new Error("formato inesperado");
    } catch (e) {
      console.error("Score caption failed", e);
      toast.error("Erro ao avaliar legenda.");
    } finally {
      setScoreLoading(false);
    }
  };

  const mediaList: DriveRef[] = isNew ? pendingDriveFiles : driveMedia;
  const activeUpload = uploads.find((u) => u.status === "uploading") ?? null;

  // Mídia da PRÉVIA (mockup do feed/Instagram). Derivada da mídia primária do post,
  // reaproveitada tanto na prévia fixa do desktop quanto no modal fullscreen do mobile.
  const linkDriveId = contentLink.match(/\/file\/d\/([^/?#]+)/)?.[1] ?? null;
  const linkEhVideo = /reel|stor|v[ií]deo|video|tiktok|short/i.test(format ?? "");
  const previewMediaUrl = mediaList.length > 0
    ? (() => {
        const first = mediaList[0];
        const fid = first.external_file_id || first.id;
        if (first.file_type?.includes("video")) {
          return first.view_url || `https://drive.google.com/uc?id=${encodeURIComponent(fid)}`;
        }
        return first.thumbnail_url || first.view_url || `https://lh3.googleusercontent.com/d/${encodeURIComponent(fid)}=w800`;
      })()
    /* SEM ANEXO, MAS COM LINK COLADO (Walter, 09/09/2026): quem trabalha com o
       Drive raramente anexa o arquivo, cola a URL no campo de conteúdo. A prévia
       só olhava pra `mediaList` e mostrava o quadrado cinza, dando a impressão
       de que o post estava vazio. Agora, quando o link é de um ARQUIVO do Drive
       (/file/d/ID), a gente monta a miniatura pelo id e a prévia enche.
       Link de PASTA não tem miniatura, então continua no placeholder. */
    : (() => {
        const id = linkDriveId;
        if (!id) return undefined;
        /* LINK DO DRIVE EM POST DE VÍDEO (Gabriela, 25/11/2026: "o link ali do
           drive parece que não pega"). A miniatura lh3 só abre com o arquivo
           público, e mesmo aberta era foto parada. Em formato de vídeo a prévia
           agora recebe o link do arquivo e mostra o player do próprio Drive,
           que toca pra quem tem acesso. */
        return linkEhVideo
          ? `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`
          : `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w800`;
      })();
  const previewMediaType = mediaList.length > 0
    ? (mediaList[0].file_type?.includes("video") ? "video" : "image")
    : linkDriveId && linkEhVideo ? "video" : "image";
  /* Carrossel: cada mídia da tira vira a lâmina na mesma posição da prévia.
     VÍDEO NO CARROSSEL (Walter, 24/11/2026: "aqui nao aparece a visualizacao,
     aqui eu tenho vídeo dentro de carrossel"). Antes os vídeos eram filtrados
     e a prévia mostrava 4/4 com 7 mídias na tira. Agora todo item vira lâmina:
     a imagem (ou o quadro do vídeo) vai em previewCarouselMedia e, no vídeo, o
     endereço do player vai em previewCarouselVideos, na mesma posição. */
  const previewCarouselMedia = useMemo(() => mediaList
    .map((m) => m.thumbnail_url || (m.file_type?.includes("video") ? "" : m.view_url) || `https://lh3.googleusercontent.com/d/${encodeURIComponent(m.external_file_id || m.id)}=w800`),
  [mediaList]);
  const previewCarouselVideos = useMemo(() => mediaList
    .map((m) => (m.file_type?.includes("video")
      ? (m.view_url || `https://drive.google.com/uc?id=${encodeURIComponent(m.external_file_id || m.id)}`)
      : null)),
  [mediaList]);

  // Reordena a mídia (carrossel): a ordem da tira = a ordem dos slides.
  // Atualiza o estado local na hora e, no post já salvo, grava a nova `position`
  // em cada ref pra ordem sobreviver ao recarregar. No post novo, a ordem do
  // array de pendências já basta (o backfill do save mantém essa ordem).
  const reorderMedia = useCallback((orderedIds: string[]) => {
    const applyOrder = (arr: DriveRef[]) => {
      const byId = new Map(arr.map((m) => [m.id, m]));
      const next = orderedIds.map((id) => byId.get(id)).filter(Boolean) as DriveRef[];
      // Preserva qualquer item que por acaso não esteja na lista de ids (segurança).
      for (const m of arr) if (!orderedIds.includes(m.id)) next.push(m);
      return next;
    };
    if (isNew) {
      setPendingDriveFiles((prev) => applyOrder(prev));
    } else {
      setDriveMedia((prev) => applyOrder(prev));
      /* A ORDEM NÃO SALVAVA (Walter, 05/11/2026: "altera a ordem, salva, sai e
         volta e não alterou"). Era `void supabase.from(...).update(...)`: o
         builder do Supabase só manda a requisição quando alguém chama .then
         (await), e o `void` não chama. A tira mudava na tela e nenhum PATCH
         saía (os logs da API não têm nenhum). Agora a gravação é aguardada e
         avisa se falhar. */
      void Promise.all(
        orderedIds
          .filter((id) => !id.startsWith("temp-"))
          .map((id) => supabase.from("external_media_refs").update({ position: orderedIds.indexOf(id) }).eq("id", id)),
      ).then((res) => {
        const erro = res.find((r) => r.error)?.error;
        if (erro) {
          console.error("[midia] ordem não gravou", erro);
          toast.error("Não consegui salvar a nova ordem das imagens. Tente de novo.");
        }
      });
    }
  }, [isNew]);

  const handleRemoveAllMedia = () => {
    // removeDriveRef já cuida do lock + cleanup dos dois arrays.
    if (isNew) {
      pendingDriveFiles.forEach((f) => removeDriveRef(f));
    } else {
      driveMedia.forEach((m) => removeDriveRef(m));
    }
  };

  const handleDelete = () => {
    if (!post) return;
    setConfirmDeleteOpen(true);
  };

  const handleConfirmDelete = () => {
    if (!post) return;
    deletePost.mutate(post.id, {
      onSuccess: () => {
        toast.success("Post excluído");
        setConfirmDeleteOpen(false);
        onOpenChange(false);
        onSaved();
      },
      onError: () => {
        toast.error("Erro ao excluir post.");
        setConfirmDeleteOpen(false);
      },
    });
  };

  const formatStructure = getFormatStructure(format);
  // Roteiro desce pro fim só se o formato tiver roteiro (ver vaiProAr).
  const roteiroEmBaixo = vaiProAr && (formatStructure.fields.some((f) => f.key !== "caption") || !!formatStructure.hasDynamicSections);
  const captionLen = caption.length;
  // LinkedIn aceita 3.000 caracteres; descrição do YouTube, 5.000; Instagram e TikTok, 2.200.
  const captionMax = ehLinkedIn ? LINKEDIN_TEXTO_MAX : ehYouTube ? YT_DESCRICAO_MAX : 2200;
  const capitulosYt = ehVideoYt ? capitulosDoRoteiro(sections) : [];
  const ctxYt = {
    userId, formato: format, nicho: profile?.niche, pilar: pillars.find((p) => p.id === pillarId)?.name ?? null,
    descricao: caption, roteiro: sections.map((s) => s.text).filter(Boolean).join(" | "),
  };

  // Re-usable pill class helper
  const pillClass = (selected: boolean) =>
    cn(
      "px-3 py-1.5 rounded-full text-xs font-body font-medium transition-all cursor-pointer border whitespace-nowrap",
      selected
        ? "bg-primary text-primary-foreground border-primary shadow-sm"
        : "bg-card text-muted-foreground border-border hover:text-foreground hover:border-primary/30"
    );


  /* PUBLICAR TAMBÉM EM, FORA DA FAIXA DA DATA (Walter, 30/11/2026:
     "desconformidade dentro do sistema"). Na tela larga a data e este painel
     dividiam a mesma linha; com o YouTube aberto pra todos o painel ficou alto,
     a linha cresceu e o conteúdo do post foi lá pra baixo, deixando um vazio
     embaixo da data. Agora, no computador, ele fecha a coluna esquerda: monta
     o post e, no fim, publica. */
  const blocoOutrasRedes = idDoPost ? (
    <>
      {/* Publicar também em outras redes: LinkedIn e YouTube pra todos,
          TikTok pra todos desde 24/12/2026. */}
      <RedesSoMaster postId={idDoPost} legenda={caption} titulo={title} plataforma={platform}
        aoVivo={{ data: scheduledDate || null, hora: scheduledTime || null }} antesDeAgir={gravarPendente}
        onAgendou={(ligado) => setStatus((s) => (ligado ? "agendado" : s === "agendado" ? "editando" : s))}
        onPublicou={() => setStatus("publicado")} />
      {/* Resultado do post no LinkedIn, digitado à mão (só master, 25/11/2026). */}
      {ehLinkedIn && <ResultadoLinkedIn postId={idDoPost} />}
    </>
  ) : null;

  /* DATA + MÍDIA NA DIREITA (Walter, 27/09/2026: "queria que fosse igual de
     social media e ficasse essas infos do lado direito"). O bloco é o mesmo
     JSX nos dois lugares, mas só UM é montado por vez (telaLarga), porque ele
     tem input de arquivo com ref: montado duas vezes, o ref apontaria pro
     errado. */
  const blocoAgenda = (
    <>
              {/* QUANDO VAI AO AR, ANTES DE TUDO (Walter, 09/09/2026): a data
                  morava lá embaixo, depois de mídia, plataforma, formato e
                  status. Só que ela é a primeira decisão de quem está montando
                  o mês: define o dia e depois enche o post. Ficar rolando pra
                  achar a data em cada card era o atrito. Semana continua junto
                  dos outros detalhes, porque é organização interna, não prazo. */}
              <div data-tour="editor-agendamento" className="flex flex-wrap items-end gap-2.5 rounded-2xl border border-primary/25 bg-primary/5 px-3 py-2.5">
                <div className="space-y-1.5 min-w-[150px] flex-1">
                  <Label className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75 flex items-center gap-1.5">
                    <Calendar className="h-3 w-3" /> Data
                  </Label>
                  <Input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="rounded-xl h-9 text-sm w-full min-w-0 px-3 text-left bg-card [&::-webkit-date-and-time-value]:text-left [&::-webkit-datetime-edit]:text-left"
                  />
                </div>
                <div className="space-y-1.5 min-w-[120px] flex-1">
                  <Label className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75 flex items-center gap-1.5">
                    <Clock className="h-3 w-3" /> Hora
                  </Label>
                  <Input
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="rounded-xl h-9 text-sm w-full min-w-0 px-3 text-left bg-card [&::-webkit-date-and-time-value]:text-left [&::-webkit-datetime-edit]:text-left"
                  />
                </div>
              </div>

              {/* PUBLICAR NO INSTAGRAM (ciclo 5 do plano de publicar): logo
                  abaixo da data, porque "publicar sozinho na data e hora" é a
                  continuação natural dela. Só aparece pra conta que pode
                  publicar pelo Cria; pros outros a tela fica igual. */}
              {/* Post de LinkedIn não sai no Instagram (25/11/2026): a caixa some. */}
              {/* Post novo de rede que publica pelo Cria: um clique cria e a caixa
                  de publicar aparece aqui mesmo (Walter, 26/11/2026). */}
              {!idDoPost && redeDeFora && redeLiberada(platform as RedeNova, meuPerfil?.role === "admin") && (
                <div className="rounded-2xl border border-border bg-card p-3 space-y-2">
                  <p className="text-[0.8125rem] font-body font-bold text-foreground">Publicar no {NOME_REDE[platform as RedeNova]}</p>
                  <p className="text-xs font-body text-muted-foreground">Crie o post e a publicação abre aqui mesmo, sem fechar o editor.</p>
                  <Button variant="hero" size="sm" className="w-full min-h-[40px]" disabled={!title.trim() || saving} onClick={() => handleSave({ ficarAberto: true })}>
                    <Send className="h-4 w-4 mr-1.5" /> {saving ? "Criando…" : "Criar e publicar"}
                  </Button>
                  {!title.trim() && <p className="text-[0.6875rem] font-body text-muted-foreground">Dê um título ao post primeiro.</p>}
                </div>
              )}
              {idDoPost && !redeDeFora && (
                <PublicarNoInstagram
                  postId={idDoPost}
                  // O banco já move o card (ig_agendar_publicacao); aqui só alinha o
                  // status da tela pra o próximo salvar não desfazer.
                  onAgendou={(ligado) => setStatus((s) => (ligado ? "agendado" : s === "agendado" ? "editando" : s))}
                  onPublicou={() => setStatus("publicado")}
                  compacto={telaLarga}
                  formato={format}
                  aoVivo={{ data: scheduledDate || null, hora: scheduledTime || null }}
                  antesDeAgir={gravarPendente}
                />
              )}
              {/* No celular o "Publicar também em" vem logo abaixo da data. */}
              {!telaLarga && blocoOutrasRedes}

    </>
  );


  /* MÍDIA (Walter, 19/10/2026). No computador fica na direita, em cima da
     prévia, compacta: faixa de miniaturas e botões pequenos no cabeçalho, pra
     Data + Mídia + Prévia caberem numa tela. No celular é a aba "Mídia".
     Deixou de recolher: agora tem lugar próprio nos dois. */
  const temMidiaPorCena = !!formatStructure.hasDynamicSections && !formatStructure.devField;
  /* CAPA DO REELS NO EDITOR DO CRIADOR (Walter, 20/10/2026: "não achei
     nenhum lugar pra colocar a capa do vídeo pra subir junto no Instagram").
     Ela já existia no Cria Post da social mídia (posts.cover_url) e a
     publicação já manda a capa junto; faltava o lugar de escolher aqui. */
  /* Post novo (05/11/2026): a capa já aparece antes do primeiro salvar e fica
     em `capaNova` até o post ser criado (ver handleSave). */
  const comCapa = temCapa(format) && !redeDeFora;
  const { capa: capaSalva } = useCapaDoPost(comCapa && idDoPost ? idDoPost : null);
  const capaDoPost = idDoPost ? capaSalva : capaNova;

  const blocoMidia = (
    <>
              <div className={cn(telaLarga ? "space-y-2" : "space-y-2.5", !telaLarga && "rounded-2xl border border-border/70 bg-card p-3 shadow-sm")}>
                <div data-tour="editor-midia" className="w-full flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-primary/10 grid place-items-center shrink-0">
                    <ImageIcon className="h-3.5 w-3.5 text-primary" />
                  </span>
                  <span className="text-xs font-display font-semibold text-foreground">Mídia</span>
                  <span className="text-[0.6875rem] font-body text-muted-foreground truncate">
                    {mediaList.length > 0
                      ? `· ${mediaList.length} ${mediaList.length === 1 ? "arquivo" : "arquivos"}`
                      : temMidiaPorCena ? "· vídeo final" : telaLarga ? "· imagem ou vídeo" : "· adicionar imagem ou vídeo"}
                  </span>
                  {/* BAIXAR NA LINHA DA MÍDIA (Walter, 21/10/2026): antes ficava no
                      topo do editor, longe das mídias. */}
                  {!telaLarga && post?.id && driveMedia.length > 0 && (
                    <span className="ml-auto"><BaixarMidiasDoPost chip postId={post.id} midias={driveMedia} titulo={title} capa={comCapa ? capaDoPost : null} /></span>
                  )}
                  {telaLarga && (
                    <div className="ml-auto flex items-center gap-1.5 shrink-0">
                      {post?.id && driveMedia.length > 0 && <BaixarMidiasDoPost chip postId={post.id} midias={driveMedia} titulo={title} capa={comCapa ? capaDoPost : null} />}
                      {(uploadingLocal || activeUpload) && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
                      <button type="button" onClick={handleDrivePick} disabled={picking}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 h-7 text-[0.6875rem] font-body text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-50">
                        <Cloud className="h-3.5 w-3.5" /> {picking ? "Abrindo..." : "Drive"}
                      </button>
                      <button type="button" onClick={openLocalFilePicker} disabled={uploadingLocal}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 h-7 text-[0.6875rem] font-body text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-50">
                        <ImageIcon className="h-3.5 w-3.5" /> {uploadingLocal ? "Enviando..." : "Galeria / PC"}
                      </button>
                      <button type="button" onClick={() => setFraseOpen(true)} disabled={uploadingLocal}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 h-7 text-[0.6875rem] font-body text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-50">
                        <Type className="h-3.5 w-3.5" /> Cria Manchete
                      </button>
                      <button type="button" onClick={() => setLinkAberto((v) => !v)}
                        title="Link do arquivo final (Drive/Canva)" aria-label="Link do arquivo final"
                        className={cn("grid place-items-center rounded-full border h-7 w-7 hover:border-primary/40",
                          contentLink.trim() ? "border-primary/40 text-primary bg-primary/5" : "border-border bg-card text-muted-foreground")}>
                        <LinkIcon className="h-3.5 w-3.5" />
                      </button>
                      {!ajudaArteAberta && (
                        <button type="button" data-tour="editor-ajuda-arte" onClick={() => setAjudaArteAberta(true)}
                          title="Preciso de ajuda com a imagem" aria-label="Preciso de ajuda com a imagem"
                          className="grid place-items-center rounded-full border border-border bg-card h-7 w-7 text-primary hover:border-primary/40">
                          <Sparkles className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <>

                {telaLarga && format !== "carrossel" ? (
                  /* No computador a prévia logo abaixo já mostra a mídia grande;
                     aqui fica só a miniatura, pra caber tudo na tela. */
                  mediaList.length > 0 || activeUpload ? (
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-lg overflow-hidden border border-border bg-muted shrink-0 grid place-items-center">
                        {activeUpload ? (
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        ) : mediaList[0].file_type?.startsWith("video/") ? (
                          <Play className="h-4 w-4 text-muted-foreground" fill="currentColor" />
                        ) : (
                          <img
                            src={mediaList[0].thumbnail_url || mediaList[0].view_url || `https://lh3.googleusercontent.com/d/${encodeURIComponent(mediaList[0].external_file_id || mediaList[0].id)}=w200`}
                            alt={mediaList[0].file_name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-body font-medium text-foreground truncate">
                          {activeUpload ? `Enviando... ${activeUpload.pct}%` : mediaList[0].file_name}
                        </p>
                        <p className="text-[0.6875rem] font-body text-muted-foreground">A prévia logo abaixo mostra como fica.</p>
                      </div>
                      {!activeUpload && (
                        <button type="button" onClick={() => handleRemoveAllMedia()} disabled={removingIds.size > 0}
                          aria-label="Remover mídia"
                          className="shrink-0 rounded-full p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 disabled:opacity-50">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ) : null
                ) : format !== "carrossel" ? (
                  <div className="space-y-2">
                    <div className="rounded-2xl border border-border/60 overflow-hidden bg-muted/10">
                      {activeUpload ? (
                        <div className="relative">
                          <div className="aspect-[4/5] relative overflow-hidden max-h-[60vh] sm:max-h-[360px] bg-muted">
                            <MediaPreparingPlaceholder pct={activeUpload.pct} label="Enviando vídeo..." />
                          </div>
                        </div>
                      ) : mediaList.length > 0 ? (
                        <div className="relative">
                          <div className="aspect-[4/5] relative overflow-hidden max-h-[60vh] sm:max-h-[360px] bg-muted">
                            {(() => {
                              const primary = mediaList[0];
                              const fileId = primary.external_file_id || primary.id;
                              const isVideo = primary.file_type?.startsWith("video/");
                              const isBunny = isVideo && primary.provider === "bunny";
                              const isSupabaseUpload = !!primary.thumbnail_url
                                && !primary.thumbnail_url.includes("drive.google")
                                && !primary.thumbnail_url.includes("lh3.google");
                              const driveImgSrc = `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w600`;
                              const imgSrc = primary.thumbnail_url || primary.view_url || driveImgSrc;
                              return isBunny ? (
                                <VideoMediaSlot viewUrl={primary.view_url ?? ""} videoGuid={primary.external_file_id} className="w-full h-full border-0" />
                              ) : isVideo ? (
                                <a
                                  href={`https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block w-full h-full relative bg-black group"
                                >
                                  <img
                                    src={driveImgSrc}
                                    alt={primary.file_name}
                                    loading="lazy"
                                    className="w-full h-full object-contain sm:object-cover"
                                    onError={(e) => {
                                      const el = e.target as HTMLImageElement;
                                      el.classList.add("hidden");
                                      el.nextElementSibling?.classList.remove("hidden");
                                    }}
                                  />
                                  <div className="hidden absolute inset-0 bg-muted flex flex-col items-center justify-center gap-2 px-4 text-center">
                                    <Video className="h-10 w-10 text-muted-foreground" />
                                    <span className="text-xs text-muted-foreground font-body truncate max-w-full">{primary.file_name}</span>
                                    <span className="inline-flex items-center gap-1 text-[0.6875rem] text-primary font-body font-semibold">
                                      <ExternalLink className="h-3 w-3" /> Abrir no Drive
                                    </span>
                                  </div>
                                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-gradient-to-t from-black/30 to-transparent group-hover:from-black/40 transition-colors">
                                    <div className="w-14 h-14 rounded-full bg-white/90 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                                      <Play className="h-6 w-6 text-black ml-0.5" fill="currentColor" />
                                    </div>
                                  </div>
                                </a>
                              ) : (
                                <img
                                  src={imgSrc}
                                  alt={primary.file_name}
                                  className="w-full h-full object-contain sm:object-cover"
                                  loading="lazy"
                                  onError={(e) => {
                                    const el = e.target as HTMLImageElement;
                                    if (!isSupabaseUpload) {
                                      el.src = `https://drive.google.com/thumbnail?id=${fileId}&sz=w400`;
                                    } else {
                                      console.warn("[media] Supabase upload falhou ao carregar", {
                                        src: el.src,
                                        fileName: primary.file_name,
                                        path: primary.external_file_id,
                                      });
                                      // Em vez de esconder, manter placeholder visivel para o usuario saber que algo quebrou.
                                      el.src = "/placeholder.svg";
                                      el.classList.add("opacity-40");
                                    }
                                  }}
                                />
                              );
                            })()}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent pointer-events-none" />
                            <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
                              <div className="flex items-center gap-1 bg-black/40 backdrop-blur rounded-full px-2 py-0.5">
                                <Cloud className="h-2.5 w-2.5 text-white" />
                                <span className="text-[0.5625rem] text-white font-body truncate max-w-[120px]">{mediaList[0].file_name}</span>
                              </div>
                              <button aria-label="Fechar"
                                onClick={() => handleRemoveAllMedia()}
                                disabled={removingIds.size > 0}
                                className="bg-black/40 backdrop-blur rounded-full p-1 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <X className="h-3 w-3 text-white" />
                              </button>
                            </div>
                          </div>
                          {mediaList[0].file_type?.startsWith("video/") && mediaList[0].provider !== "bunny" && (
                            <a
                              href={`https://drive.google.com/file/d/${encodeURIComponent(mediaList[0].external_file_id || mediaList[0].id)}/view`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-primary font-body hover:underline mt-2 px-3"
                            >
                              <ExternalLink className="h-3 w-3" /> Abrir vídeo no Google Drive
                            </a>
                          )}
                        </div>
                      ) : (
                        /* Estado vazio COMPACTO (Walter, 01/09): botões em linha,
                           estilo Cria Post, no lugar dos dois quadrados gigantes. */
                        <div className="flex items-center gap-1.5 flex-wrap p-1.5">
                          <button
                            type="button"
                            onClick={handleDrivePick}
                            disabled={picking}
                            className="flex items-center gap-1.5 rounded-xl border border-border bg-card hover:border-primary/40 transition-all px-3 h-9 text-xs font-body text-muted-foreground disabled:opacity-50"
                          >
                            <Cloud className="h-4 w-4" />
                            {picking ? "Abrindo..." : "Google Drive"}
                          </button>
                          <button
                            type="button"
                            onClick={openLocalFilePicker}
                            disabled={uploadingLocal}
                            className="flex items-center gap-1.5 rounded-xl border border-border bg-card hover:border-primary/40 transition-all px-3 h-9 text-xs font-body text-muted-foreground disabled:opacity-50"
                          >
                            <ImageIcon className="h-4 w-4" />
                            {uploadingLocal ? "Enviando..." : "Galeria / PC"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setFraseOpen(true)}
                            disabled={uploadingLocal}
                            className="flex items-center gap-1.5 rounded-xl border border-border bg-card hover:border-primary/40 transition-all px-3 h-9 text-xs font-body text-muted-foreground disabled:opacity-50"
                          >
                            <Type className="h-4 w-4" />
                            Cria Manchete
                          </button>
                          <span className="text-[0.625rem] text-muted-foreground/60 font-body">
                            Prefira o Drive; upload direto dura 30 dias.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* CARROSSEL: um lugar só pra TODA a mídia. Sobe várias imagens de
                     uma vez e reordena arrastando pela barrinha. A ordem da tira é
                     a ordem dos slides. Nada de mídia por lâmina no carrossel. */
                  <div className="space-y-2">
                    {!telaLarga && (<>
                    <Label className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75">
                      Imagens do carrossel{mediaList.length > 1 && <span className="normal-case tracking-normal font-body font-semibold"> · arraste pra ordenar</span>}
                    </Label>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={handleDrivePick}
                        disabled={picking}
                        className="flex items-center gap-1.5 rounded-xl border border-border bg-background hover:border-primary/40 hover:bg-muted/40 transition-all px-3 py-2 text-xs font-body font-semibold text-foreground disabled:opacity-50"
                      >
                        <Cloud className="h-4 w-4 text-[#2A4BDF]" />
                        {picking ? "Abrindo..." : "Google Drive"}
                      </button>
                      <button
                        type="button"
                        onClick={openLocalFilePicker}
                        disabled={uploadingLocal}
                        className="flex items-center gap-1.5 rounded-xl border border-border bg-background hover:border-primary/40 hover:bg-muted/40 transition-all px-3 py-2 text-xs font-body font-semibold text-foreground disabled:opacity-50"
                      >
                        <ImageIcon className="h-4 w-4 text-primary" />
                        {uploadingLocal ? "Enviando..." : "Galeria / PC"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFraseOpen(true)}
                        disabled={uploadingLocal}
                        className="flex items-center gap-1.5 rounded-xl border border-border bg-background hover:border-primary/40 hover:bg-muted/40 transition-all px-3 py-2 text-xs font-body font-semibold text-foreground disabled:opacity-50"
                      >
                        <Type className="h-4 w-4 text-primary" />
                        Cria Manchete
                      </button>
                      {(uploadingLocal || activeUpload) && (
                        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                      )}
                      {mediaList.length > 0 && (
                        <span className="ml-auto text-[0.6875rem] font-body text-muted-foreground tabular-nums">
                          {mediaList.length} {mediaList.length === 1 ? "imagem" : "imagens"}
                        </span>
                      )}
                    </div>
                    </>)}
                    {mediaList.length > 0 ? (
                      <CarouselMediaStrip
                        media={mediaList}
                        onReorder={reorderMedia}
                        onRemove={removeDriveRef}
                        removingIds={removingIds}
                      />
                    ) : telaLarga ? null : (
                      <p className="text-[0.6875rem] font-body text-muted-foreground/70 rounded-xl border border-dashed border-border bg-background px-3 py-1.5 text-center">
                        Nenhuma imagem ainda. Suba pelo Drive ou pela galeria.
                      </p>
                    )}
                  </div>
                )}

                {/* Link do conteudo final (Drive/Canva/arquivo pronto). */}
                {(!telaLarga || linkAberto || !!contentLink.trim()) && (
                <div className={cn(telaLarga ? "flex items-center gap-2" : "space-y-1")}>
                  <Input
                    placeholder={telaLarga ? "Link do arquivo final (Drive/Canva)" : "Link do arquivo final OU da pasta (Drive/Canva)"}
                    value={contentLink}
                    onChange={(e) => setContentLink(e.target.value)}
                    className={cn("rounded-xl h-9 text-xs bg-card", telaLarga && "h-8 flex-1 min-w-0")}
                  />
                  {contentLink.trim() && /^https?:\/\//i.test(contentLink.trim()) && (
                    telaLarga ? (
                      <Button type="button" variant="outline" title="Abrir conteúdo" aria-label="Abrir conteúdo"
                        className="h-8 w-8 p-0 rounded-lg shrink-0"
                        onClick={() => window.open(contentLink.trim(), "_blank", "noopener,noreferrer")}>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 mt-1"
                      onClick={() => window.open(contentLink.trim(), "_blank", "noopener,noreferrer")}
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Abrir conteúdo
                    </Button>
                    )
                  )}
                </div>
                )}

                </>

                {comCapa && (
                  <EditorDeCapa
                    postId={post?.id ?? null}
                    compacto={telaLarga}
                    pendente={post?.id ? undefined : { url: capaNova, set: setCapaNova }}
                  />
                )}

                {/* Gerador de prompt do Estudio (arte a partir do conteudo real).
                    RECOLHIDO atras de um botao (Walter, 01/09): os avisos e o
                    botao de gerar pesavam a tela pra quem ja tem a arte pronta.
                    Quem precisa de ajuda toca e o estudio abre. */}
                {(!telaLarga || ajudaArteAberta) && (
                <div className={cn(!telaLarga && "pt-1 border-t border-border/50")}>
                  {!ajudaArteAberta ? (
                    <button
                      type="button"
                      data-tour="editor-ajuda-arte"
                      onClick={() => setAjudaArteAberta(true)}
                      className={cn(
                        "text-primary text-xs font-body font-semibold inline-flex items-center gap-1.5 transition-colors",
                        telaLarga
                          ? "hover:underline"
                          : "w-full h-9 rounded-xl border border-dashed border-primary/40 justify-center hover:bg-primary/5",
                      )}
                    >
                      <Sparkles className="h-4 w-4" /> Preciso de ajuda com a imagem
                    </button>
                  ) : (
                  <ArtStudio
                    titulo={title}
                    formato={format}
                    sections={sections}
                    postId={post?.id ?? null}
                    roteiro={[hook, script, cta].filter(Boolean).join("\n\n")}
                    onSalvar={(texto) => setNotes((n) => (n ? `${n}\n\n${texto}` : texto))}
                    onIrParaRoteiro={() => { setAbaMobile("texto"); setTimeout(() => conteudoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0); }}
                  />
                  )}
                </div>
                )}
              </div>
    </>
  );

  const previaConteudo = (semAbasPlataforma = false) => (
                  <PostPreviewContent
                    semAbasPlataforma={semAbasPlataforma}
                    vizinhosDaGrade={vizinhosDaGrade}
                    key={platform}
                    title={title}
                    hook={hook}
                    caption={caption}
                    platform={platform}
                    format={format}
                    userName={previewIdentity.name}
                    userHandle={previewIdentity.handle}
                    avatarUrl={previewIdentity.avatarUrl}
                    mediaUrl={previewMediaUrl}
                    mediaType={previewMediaType}
                    sections={sections}
                    carouselMedia={previewCarouselMedia}
                    carouselVideos={previewCarouselVideos}
                    capa={comCapa ? capaDoPost : null}
                    envioPct={activeUpload?.pct ?? null}
                    youtube={platform === "youtube" ? yt : null}
                  />
  );

  /* ESTRUTURA DO POST (hook, roteiro, CTA, cenas). No YouTube ela desce pro
     fim, depois do que vai pro ar (Walter, 26/11/2026: "ta confuso deixar ali o
     hook e cta em cima e a parte do texto mesmo ... la pra baixo no ponto 2").
     Nos outros formatos continua dentro do passo 1, como sempre. */
  const renderEstrutura = () => {
                  const iconMap: Record<string, React.ElementType> = {
                    Anchor, Layers, Type, Radio, MousePointerClick, MessageSquare, PenLine,
                  };
                  return (
                    <div className="space-y-4">
                      {formatStructure.fields.map((field) => {
                        if (field.key === "caption") return null; // legenda vive no passo 2
                        const IconComponent = iconMap[field.icon] || PenLine;
                        const value = field.key === "hook" ? hook
                          : field.key === "script" ? script
                          : field.key === "cta" ? cta : "";
                        const setter = field.key === "hook" ? setHook
                          : field.key === "script" ? setScript
                          : field.key === "cta" ? setCta : (() => {});
                        return (
                          <div key={field.key} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <Label className="font-body text-sm flex items-center gap-2">
                                <IconComponent className="h-4 w-4" /> {field.label}
                              </Label>
                              {field.key === "hook" && format !== "live" && (
                                <SeletorDeGanchos valorAtual={hook} onPick={setHook} />
                              )}
                              {field.key === "script" && script.trim() && (
                                <Button type="button" variant="ghost" size="sm" className="h-7 gap-1.5 text-xs text-muted-foreground"
                                  onClick={() => void baixarRoteiroPdf()} disabled={gerandoPdf}>
                                  {gerandoPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                                  Roteiro em PDF
                                </Button>
                              )}
                            </div>
                            <Textarea
                              placeholder={field.placeholder}
                              value={value}
                              onChange={(e) => setter(e.target.value)}
                              className="rounded-xl"
                              rows={field.rows}
                            />
                          </div>
                        );
                      })}
                      {formatStructure.hasDynamicSections && (
                        <CarouselWriter
                          titulo={title}
                          formato={format}
                          /* NOME do pilar, não o id (29/09/2026): ia o UUID pro
                             prompt ("Pilar: 1f73e788-...") e a IA não tinha como
                             saber que era "Casa e organização". */
                          pilar={pillars.find((p) => p.id === pillarId)?.name || undefined}
                          sections={sections}
                          onChange={setSections}
                          hook={hook}
                          onHook={setHook}
                          cta={cta}
                          onCta={setCta}
                          unify={formatStructure.devField}
                        />
                      )}
                      {formatStructure.hasDynamicSections && !formatStructure.devField && (
                        <ScriptEditor
                          sections={sections}
                          onChange={setSections}
                          sectionLabel={formatStructure.sectionLabel ?? "Seção"}
                          comMinuto={ehVideoYt}
                          picking={picking}
                          uploadingLocal={uploadingLocal}
                          onUploadLocalForSection={(index) => {
                            if (!userId) return;
                            const input = document.createElement("input");
                            input.type = "file";
                            input.accept = "image/*";
                            input.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none";

                            const cleanup = () => {
                              if (input.parentNode) input.parentNode.removeChild(input);
                            };

                            input.addEventListener("change", async () => {
                              try {
                                const raw = input.files?.[0];
                                if (!raw) return;
                                const validation = validateUpload(raw, "postMedia");
                                if (!validation.ok) {
                                  toast.error(validation.reason);
                                  return;
                                }
                                try {
                                  setUploadingLocal(true);
                                  const file = await capFullImage(raw);
                                  const safeName = sanitizeStoragePath(file.name);
                                  const path = `${userId}/${Date.now()}-${safeName}`;
                                  const { error: upErr } = await supabase.storage
                                    .from("media")
                                    .upload(path, file, { upsert: true, contentType: file.type });
                                  if (upErr) {
                                    console.error("[section-upload] storage error", upErr);
                                    toast.error(`Erro ao enviar ${file.name}: ${upErr.message}`);
                                    return;
                                  }
                                  const { data: urlData } = supabase.storage.from("media").getPublicUrl(path);

                                  // Registra em external_media_refs (provider='storage') pra
                                  // Feed e Arquivos enxergarem; cota e incrementada.
                                  let mediaRefId: string | null = null;
                                  const { data: inserted, error: insErr } = await supabase
                                    .from("external_media_refs")
                                    .insert({
                                      user_id: userId,
                                      post_id: post?.id ?? null,
                                      provider: "storage",
                                      external_file_id: path,
                                      file_name: file.name,
                                      file_type: file.type || null,
                                      file_size: file.size,
                                      thumbnail_url: urlData.publicUrl,
                                      view_url: urlData.publicUrl,
                                    })
                                    .select("id")
                                    .single();
                                  if (insErr) {
                                    console.error("[section-upload] external_media_refs insert error", insErr);
                                  } else if (inserted) {
                                    mediaRefId = (inserted as { id: string }).id;
                                    if (!post?.id) {
                                      // backfill no save (mesmo mecanismo de pendingDriveFiles, mas em lista propria)
                                      setPendingSectionRefIds((prev) => [...prev, mediaRefId!]);
                                    }
                                    const { error: incErr } = await (supabase.rpc as unknown as (
                                      fn: string, args: unknown,
                                    ) => Promise<{ error: unknown }>)("increment_storage", { _user: userId, _delta: file.size });
                                    if (incErr) console.error("[section-upload] increment_storage failed (+)", incErr);
                                  }

                                  setSections((prev) =>
                                    prev.map((s, j) =>
                                      j === index
                                        ? {
                                            ...s,
                                            driveFileId: path,
                                            driveFileName: file.name,
                                            driveThumbnail: urlData.publicUrl,
                                            mediaRefId,
                                          }
                                        : s
                                    )
                                  );
                                } catch (err) {
                                  console.error("[section-upload] unexpected", err);
                                  toast.error("Erro ao enviar midia.");
                                } finally {
                                  setUploadingLocal(false);
                                }
                              } finally {
                                cleanup();
                              }
                            }, { once: true });

                            input.addEventListener("cancel", cleanup, { once: true });
                            setTimeout(() => {
                              if (!input.files || input.files.length === 0) cleanup();
                            }, 5 * 60 * 1000);

                            document.body.appendChild(input);
                            input.click();
                          }}
                          onRemoveSectionMedia={async (index) => {
                            const sec = sections[index];
                            const refId = sec?.mediaRefId ?? null;
                            const storagePath = sec?.driveFileId ?? null;
                            // 1) limpa a UI imediatamente
                            setSections((prev) =>
                              prev.map((s, j) =>
                                j === index
                                  ? {
                                      ...s,
                                      driveFileId: null,
                                      driveFileName: null,
                                      driveThumbnail: null,
                                      mediaRefId: null,
                                    }
                                  : s
                              )
                            );
                            if (!refId) return; // midia de Drive antiga sem mediaRefId, nada a sincronizar
                            try {
                              // Busca file_size pra devolver pra cota
                              const { data: refRow } = await supabase
                                .from("external_media_refs")
                                .select("file_size, provider, external_file_id")
                                .eq("id", refId)
                                .maybeSingle();
                              await supabase.from("external_media_refs").delete().eq("id", refId);
                              // remove do state de pending se ainda estava la (post novo)
                              setPendingSectionRefIds((prev) => prev.filter((id) => id !== refId));
                              const provider = (refRow as { provider?: string | null } | null)?.provider;
                              const sizeBytes = (refRow as { file_size?: number | null } | null)?.file_size ?? null;
                              const filePath = ((refRow as { external_file_id?: string | null } | null)?.external_file_id) ?? storagePath;
                              if (provider === "storage" && filePath) {
                                await supabase.storage.from("media").remove([filePath]);
                                if (sizeBytes && sizeBytes > 0 && userId) {
                                  const { error: decErr } = await (supabase.rpc as unknown as (
                                    fn: string, args: unknown,
                                  ) => Promise<{ error: unknown }>)("increment_storage", { _user: userId, _delta: -sizeBytes });
                                  if (decErr) console.error("[section-upload] increment_storage failed (-)", decErr);
                                }
                              }
                            } catch (e) {
                              console.error("[section-upload] remove sync failed", e);
                            }
                          }}
                          onPickDriveForSection={async (index) => {
                            const before = new Date().toISOString();
                            await pickAndSave(undefined);
                            const { data } = await supabase
                              .from("external_media_refs")
                              .select("external_file_id, file_name, thumbnail_url")
                              .eq("user_id", userId)
                              .is("post_id", null)
                              .gte("created_at", before)
                              .order("created_at", { ascending: false })
                              .limit(1);
                            if (data && data[0]) {
                              setSections((prev) =>
                                prev.map((s, j) =>
                                  j === index
                                    ? {
                                        ...s,
                                        driveFileId: data[0].external_file_id,
                                        driveFileName: data[0].file_name,
                                        driveThumbnail: data[0].thumbnail_url,
                                      }
                                    : s
                                )
                              );
                            }
                          }}
                        />
                      )}
                    </div>
                  );
  };

  return (
    <>
      <StickerCelebration
        show={showPublishCeleb}
        title="Publicado!"
        subtitle="Mais uma da ideia ao post."
        onDone={() => setShowPublishCeleb(false)}
      />

      {fraseOpen && (
        <FotoComFrase open={fraseOpen} onOpenChange={setFraseOpen}
          /* Só foto do nosso storage público: imagem do Drive bloqueia o canvas (CORS). */
          fotos={mediaList.filter((m) => (m.file_type ?? "").startsWith("image") && !!m.view_url && m.view_url.includes("/storage/v1/object/public/"))
            .map((m) => ({ id: m.id, url: m.view_url as string, thumb: m.thumbnail_url || (m.view_url as string) }))}
          assunto={[title, caption].filter(Boolean).join(". ").slice(0, 500)}
          nome={profile?.name ?? undefined} arroba={previewIdentity.handle ?? undefined}
          /* Reaproveita o mesmo envio da galeria, que já trata post novo e post salvo. */
          onUsar={async (f) => {
            await handleLocalUpload({ target: { files: [f], value: "" } } as unknown as React.ChangeEvent<HTMLInputElement>);
          }} />
      )}

      <Dialog
        open={open}
        onOpenChange={async (o) => {
          if (!o && hasActiveUpload) {
            // Confirma fechar enquanto há upload rolando, TUS continua via context, mas
            // o ref insert do vídeo depende deste componente estar montado. Melhor avisar.
            const ok = await confirmar({
              titulo: "Tem um vídeo subindo agora",
              descricao: "Se você fechar, o upload pode se perder e vai ter que começar de novo.",
              acao: "Fechar mesmo assim",
              cancelar: "Esperar o upload",
            });
            if (!ok) return;
          }
          onOpenChange(o);
        }}
      >
        <DialogContent
          onOpenAutoFocus={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            // Permite fechar via ESC, mas bloqueia "clique fora", que é falsamente
            // disparado pelo file picker nativo do SO ao abrir <input type="file">.
            // Issue conhecida: radix-ui/primitives#1280.
            e.preventDefault();
          }}
          // No mobile o editor era um retângulo reto colado nas bordas: cara de
          // página quebrada, não de app. Agora ele desce um pouco do topo e ganha
          // canto arredondado em cima e embaixo, como uma folha sobre a tela.
          className="[&>button:last-child]:hidden top-2 translate-y-0 sm:top-1/2 sm:-translate-y-1/2 max-w-none w-[calc(100vw-0.75rem)] h-[calc(100dvh-1rem)] sm:w-[92vw] sm:h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-1.5rem)] sm:max-w-[1240px] p-0 overflow-hidden overflow-x-hidden flex flex-col bg-background rounded-3xl sm:rounded-2xl"
        >
          {/* CABEÇALHO
              No mobile o título disputava espaço com 6 botões e virava "O gargalo qu…".
              Agora são duas faixas: em cima SÓ as ações (fechar, tutorial, excluir,
              PDF, prévia, salvar), embaixo o título com a linha inteira pra ele.
              No desktop volta pra uma faixa só, com o título no meio. */}
          <DialogHeader className="px-3 sm:px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1.5 shrink-0 border-b border-border gap-1.5">
            <DialogTitle className="sr-only">{isNew ? "Novo Post" : "Editar Post"}</DialogTitle>

            <div className="flex items-center gap-2 sm:gap-3 min-w-0">

              {/* Título inline: só no desktop, onde sobra largura.
                  Virou textarea auto-crescente (pedido do Walter, 31/08): título
                  longo QUEBRA pra baixo em vez de escorrer por cima dos botões,
                  e a fonte diminuiu um degrau. */}
              <div className="hidden sm:flex flex-1 min-w-0 items-start gap-3">
                <textarea
                  value={title}
                  rows={1}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    e.currentTarget.style.height = "auto";
                    e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                  }}
                  ref={(el) => {
                    if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; }
                  }}
                  placeholder={isNew ? "Sobre o que é esse post?" : "Sem título"}
                  className="flex-1 min-w-0 bg-transparent border-none outline-none focus:outline-none focus:ring-0 font-display text-lg md:text-xl font-extrabold text-foreground placeholder:text-muted-foreground/40 resize-none leading-snug max-h-[3.4em] overflow-hidden"
                />
                {autoSaveStatus && (
                  <span
                    className={cn(
                      "text-[0.625rem] font-body font-medium whitespace-nowrap transition-opacity",
                      autoSaveStatus === "saving" ? "text-muted-foreground" : autoSaveStatus === "error" ? "text-destructive" : "text-secondary"
                    )}
                  >
                    {autoSaveStatus === "saving" ? "Salvando…" : autoSaveStatus === "error" ? "Não salvo, salve manualmente" : "Salvo ✓"}
                  </span>
                )}
              </div>

              {/* ml-auto empurra as ações pra direita; flex-wrap deixa elas caírem
                  pra segunda linha no mobile em vez de estourar a tela e cortar o
                  botão Salvar. */}
              <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto min-w-0">
                {!isNew && post && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    aria-label="Excluir post"
                    onClick={handleDelete}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Excluir</span>
                  </Button>
                )}
                {!isNew && post && agenciaDoPost && (
                  <EnviarParaParceiro key={post.id} postId={post.id} agenciaId={agenciaDoPost}
                    assigneeId={producaoDoPost?.assignee_id ?? null} producaoStatus={producaoDoPost?.producao_status ?? null}
                    prazo={producaoDoPost?.prazo_producao ?? null} cache={producaoDoPost?.cache_parceiro ?? null}
                    urgente={!!producaoDoPost?.urgente} onObsSalva={(t) => setNotes(t)} />
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  aria-label="Prévia do post"
                  onClick={() => setPreviewOpen(true)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Prévia</span>
                </Button>
                {!isNew && post && status === "publicado" && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                   
                    title="Reciclar conteúdo (repostar com ângulo novo)"
                    onClick={() => { setRepurposeMode("recycle"); setRepurposeOpen(true); }}
                  >
                    <Recycle className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Reciclar</span>
                  </Button>
                )}
                {!isNew && post && (status === "publicado" || status === "agendado") && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                   
                    title="Reaproveitar (adaptar para outra plataforma)"
                    onClick={() => { setRepurposeMode("repurpose"); setRepurposeOpen(true); }}
                  >
                    <Repeat2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Reaproveitar</span>
                  </Button>
                )}
                {/* Publicar é fluxo de CELULAR (copia a legenda e abre o app do
                   Instagram); no computador o botão só confundia (Walter, 31/08). */}
                {(status === "editando" || status === "agendado") && (
                  <span className="sm:hidden"><PublishButton
                    caption={caption}
                    mediaUrl={
                      mediaList.length > 0
                        ? (() => {
                            const first = mediaList[0];
                            const fid = first.external_file_id || first.id;
                            if (first.file_type?.includes("video")) {
                              return first.view_url || `https://drive.google.com/uc?id=${encodeURIComponent(fid)}`;
                            }
                            return first.thumbnail_url || first.view_url || `https://lh3.googleusercontent.com/d/${encodeURIComponent(fid)}=w800`;
                          })()
                        : undefined
                    }
                    mediaType={mediaList.length > 0 ? (mediaList[0].file_type?.includes("video") ? "video" : "image") : "image"}
                  /></span>
                )}
                <Button variant="hero" size="sm" onClick={() => handleSave()} disabled={!title.trim() || saving}>
                  {saving ? "Salvando…" : isNew && !criado ? "Criar" : "Salvar"}
                </Button>
                {/* O "?" do tutorial e o X moram na DIREITA (Walter, 01/09). */}
                <button
                  type="button"
                  onClick={() => startTour("post-editor")}
                  className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-primary shrink-0"
                  aria-label="Ver tutorial do editor"
                >
                  <CircleHelp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground shrink-0"
                  aria-label="Fechar"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* MOBILE: o título ganha a linha inteira, como campo de verdade. */}
            <div className="sm:hidden">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isNew ? "Sobre o que é esse post?" : "Sem título"}
                className="w-full bg-card shadow-sm rounded-2xl px-3.5 py-2.5 border border-border outline-none focus:border-primary/50 focus:ring-0 font-display text-lg font-extrabold text-foreground placeholder:text-muted-foreground/40 placeholder:font-body placeholder:font-normal"
              />
              {autoSaveStatus && (
                <p className={cn(
                  "mt-1 text-[0.6875rem] font-body font-medium",
                  autoSaveStatus === "saving" ? "text-muted-foreground" : autoSaveStatus === "error" ? "text-destructive" : "text-secondary",
                )}>
                  {autoSaveStatus === "saving" ? "Salvando…" : autoSaveStatus === "error" ? "Não salvo, salve manualmente" : "Salvo ✓"}
                </p>
              )}
            </div>

          </DialogHeader>

          {/* CORPO: FLUXO NUMERADO + PRÉVIA
              No celular: uma coluna só, de cima pra baixo, na ordem que a cabeça
              pensa (1 conteúdo, 2 legenda, 3 arte, 4 quando publicar); a prévia
              abre pelo botão "Prévia" do topo, em tela cheia.
              No desktop (lg pra cima): duas colunas. À esquerda (~60%) o fluxo
              numerado rolável; à direita (~40%) a prévia do post fixa (sticky),
              sempre visível enquanto a pessoa escreve. */}
          <div ref={ligarMain} className="flex-1 overflow-y-auto overflow-x-hidden bg-background">
            {/* Coluna da direita agora tem largura FIXA (a da prévia): antes era
               2fr e a prévia de 380px boiava no meio dela, deixando faixas
               vazias dos dois lados (pedido do Walter, 31/08: menos margem). */}
            <div className="mx-auto w-full max-w-3xl lg:max-w-none px-2.5 sm:px-4 py-3 sm:py-4 pb-[calc(3rem+env(safe-area-inset-bottom))] lg:grid lg:grid-cols-[minmax(0,1fr)_460px] lg:gap-5 lg:items-start">

              {/* ABAS DO CELULAR (Walter, 19/10/2026): Texto, Mídia e Prévia
                  fixas no topo, em vez de rolar procurando. */}
              {!telaLarga && (
                <div className="sticky top-0 z-20 -mx-2.5 sm:-mx-4 -mt-3 sm:-mt-4 mb-3 px-2.5 sm:px-4 pt-2.5 pb-2 bg-background/95 backdrop-blur border-b border-border/60">
                  <div className="flex gap-1 rounded-full bg-muted p-1">
                    {([
                      { k: "texto", label: "Texto" },
                      { k: "midia", label: "Mídia", n: mediaList.length },
                      { k: "previa", label: "Prévia" },
                    ] as const).map((t) => (
                      <button key={t.k} type="button" onClick={() => irPraAba(t.k)}
                        className={cn(
                          "flex-1 rounded-full py-1.5 text-xs font-body font-semibold transition-colors",
                          abaMobile === t.k ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground",
                        )}>
                        {t.label}
                        {"n" in t && t.n > 0 && <span className={cn("ml-1 font-normal", abaMobile === t.k ? "text-primary-foreground/80" : "text-muted-foreground")}>{t.n}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* COLUNA ESQUERDA: o fluxo numerado (no mobile, a aba Texto). */}
              <div className={cn("space-y-4 min-w-0", !telaLarga && abaMobile !== "texto" && "hidden")}>
              {/* Data, hora e Instagram numa faixa no topo da esquerda (Walter,
                  19/10/2026): na direita eles tiravam 150px da prévia e numa
                  tela de notebook ela virava um selo. A direita ficou só com
                  Mídia + Prévia. */}
              {telaLarga && (
                <div className="grid grid-cols-[330px_minmax(0,1fr)] gap-3 items-start [&>*]:min-w-0">{blocoAgenda}</div>
              )}
              {/* 2. O CONTEUDO DO POST */}
              <section ref={conteudoRef} className="scroll-mt-4 rounded-3xl border border-border bg-card shadow-sm p-4 sm:p-5 space-y-4">
                {/* Pilar no cabeçalho do bloco (Walter, 19/10/2026): antes ficava
                    numa linha solta em cima e desalinhava o começo das colunas. */}
                <BlocoCabecalho numero={1} titulo={ehYouTube ? "O vídeo" : "O conteúdo do post"} subtitulo={vaiProAr ? (ehYouTube ? "Formato e título. O resto vem embaixo, na ordem do YouTube." : "Formato e detalhes. O roteiro está lá embaixo.") : ehYouTube ? "Formato, título e o roteiro pra gravar." : "Escolha o formato e escreva a estrutura."} extra={<>
            {pillars.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <Popover>
                  <PopoverTrigger asChild>
                    {(() => {
                      const p = pillars.find((x) => x.id === pillarId);
                      return p ? (
                        <button type="button"
                          className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-body font-semibold transition-colors"
                          style={{ backgroundColor: `${p.color}1c`, color: p.color, borderColor: `${p.color}66` }}>
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                          {p.name}
                          {pillarDays[p.id]?.length > 0 && (
                            <span className="text-[0.625rem] font-bold px-1.5 py-px rounded bg-white/60">{pillarDays[p.id].join(" · ")}</span>
                          )}
                        </button>
                      ) : (
                        <button type="button"
                          className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1 text-xs font-body text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors">
                          + Pilar
                        </button>
                      );
                    })()}
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-60 p-1.5">
                    <button type="button" onClick={() => setPillarId("")}
                      className={cn("w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm font-body hover:bg-muted text-left", !pillarId && "font-semibold")}>
                      <span className="w-2 h-2 rounded-full bg-muted-foreground/40" /> Sem pilar
                    </button>
                    {/* O COMBINADO JUNTO DA ESCOLHA (circuito 13, 16/09/2026).
                        O pilar ganhou descrição no Brandbook, e é aqui que ela
                        serve: é neste instante que a pessoa decide se a ideia
                        cabe naquele pilar. Descrição guardada numa tela que
                        ninguém abre na hora de escrever não muda nada. */}
                    {pillars.map((p) => (
                      <button key={p.id} type="button" onClick={() => setPillarId(p.id)}
                        className={cn("w-full flex items-start gap-2 px-2.5 py-2 rounded-lg text-sm font-body hover:bg-muted text-left", pillarId === p.id && "font-semibold")}>
                        <span className="w-2 h-2 rounded-full shrink-0 mt-1.5" style={{ backgroundColor: p.color }} />
                        <span className="flex-1 min-w-0">
                          <span className="block truncate">{p.name}</span>
                          {p.descricao?.trim() && (
                            <span className="block text-[0.65625rem] font-normal text-muted-foreground leading-snug line-clamp-2 mt-0.5">
                              {p.descricao}
                            </span>
                          )}
                        </span>
                        {pillarDays[p.id]?.length > 0 && (
                          <span className="text-[0.625rem] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded shrink-0 mt-0.5">{pillarDays[p.id].join(" · ")}</span>
                        )}
                      </button>
                    ))}
                  </PopoverContent>
                </Popover>
              </div>
            )}
                </>} />

              {/* Data: no celular fica aqui, no começo do bloco 1 (a mídia tem
                  aba própria). Na tela larga sobe pro painel da direita. */}
              {!telaLarga && blocoAgenda}

                <div data-tour="editor-plataforma" className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_170px] gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75">
                      Plataforma
                    </Label>
                    <Select value={platform} onValueChange={trocarPlataforma}>
                      <SelectTrigger className="rounded-xl h-10 bg-card">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {plataformas.map((p) => (
                          <SelectItem key={p} value={p}>
                            <span className="flex items-center gap-2">
                              <PlatformIcon platform={p} size="sm" className={p === "linkedin" ? "text-[#0A66C2]" : undefined} />
                              <span className="capitalize">{p === "linkedin" ? "LinkedIn" : p}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75">
                      Formato
                    </Label>
                    <Select value={format} onValueChange={setFormat}>
                      <SelectTrigger className="rounded-xl h-10 bg-card">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ehLinkedIn
                          ? FORMATS_BY_PLATFORM.linkedin.map((f) => (
                            <SelectItem key={f} value={f}>
                              <span className="flex w-full items-center justify-between gap-3">
                                {LINKEDIN_FORMAT_LABELS[f] || f}
                                <span className="text-[0.6875rem] text-muted-foreground">{LINKEDIN_FORMAT_DICA[f]}</span>
                              </span>
                            </SelectItem>
                          ))
                          : FORMATS.map((f) => (
                            <SelectItem key={f} value={f}>{FORMAT_LABELS[f] || f}</SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75">
                      Semana
                    </Label>
                    <Select
                      value={weekNumber === null ? "none" : String(weekNumber)}
                      onValueChange={(val) => setWeekNumber(val === "none" ? null : Number(val))}
                    >
                      <SelectTrigger className="rounded-xl h-10 text-sm bg-card">
                        <SelectValue placeholder="Sem semana" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          <span className="text-muted-foreground">Sem semana</span>
                        </SelectItem>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            Semana {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* DETALHES (pilar, status, semana): decisões importantes, ficam
                    VISÍVEIS e no topo do passo 1, logo depois de plataforma/formato.
                    Antes estavam escondidas num recolhível apagado no fim do passo. */}
                {/* Sem a caixa dentro da caixa (Walter, 01/09: "baita quadradão"):
                    os detalhes ficam soltos e densos, semana/data/hora numa linha. */}
                <div className="space-y-2.5">
                  {/* O PILAR saiu daqui: subiu pro topo do editor, logo abaixo
                     do título, no estilo do "+ Etiqueta" do Cria Post
                     (pedido do Walter, 31/08). */}

                  <div data-tour="editor-status" className="space-y-1.5">
                    <Label className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75">
                      Status
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {STATUS_OPTIONS.map((s) => {
                        const active = status === s.key;
                        return (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => handleStatusChange(s.key)}
                            className={cn(
                              "px-3 py-1.5 rounded-full text-xs font-body font-medium border transition-all whitespace-nowrap",
                              active
                                ? getStatusClasses(s.key).replace("bg-", "bg-").replace("/10", "/20") + " font-semibold"
                                : "bg-card text-muted-foreground border-border hover:text-foreground hover:border-primary/30"
                            )}
                          >
                            {s.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>


                  {/* Data e hora SUBIRAM pro topo do passo 1 (bloco destacado
                      logo abaixo do cabeçalho). Aqui ficou o que é organização
                      interna: semana, link de referência e os melhores horários. */}
                  <div className="space-y-2">
                    {/* Semana subiu pra linha de plataforma e formato (Walter,
                        19/10/2026: menos coisa espalhada). Aqui fica o link. */}
                    <div>
                      <div className="space-y-1.5">
                        <Label className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75 flex items-center gap-1.5">
                          <LinkIcon className="h-3 w-3" /> Link de referência
                        </Label>
                        {/* VÁRIAS REFERÊNCIAS (Gabriela, 04/11/2026): o campo de uma
                            linha só guardava um link, e colar outro apagava o
                            anterior. Agora é a mesma lista do roteiro (um link
                            por linha na mesma coluna), com prévia de cada um. */}
                        <CampoReferencias key={post?.id ?? "novo"} valor={referenceLink} onChange={setReferenceLink} />
                      </div>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowBestTimes((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-[0.6875rem] font-body font-semibold text-primary hover:underline"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {showBestTimes ? "Ocultar melhores horários" : "Ver melhores horários pra postar"}
                        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showBestTimes && "rotate-180")} />
                      </button>
                      {showBestTimes && (
                        <div className="mt-2">
                          <BestTimesHint platform={platform} niche={profile?.niche} onPick={setScheduledTime} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Roteiro/estrutura (muda conforme o formato). A LEGENDA saiu daqui
                    de proposito: agora tem lugar unico no passo 2, pra ninguem mais
                    procurar "onde escrevo a legenda". */}
                {ehYouTube && <TituloYouTube valor={yt.titulo ?? ""} onChange={(v) => setYt((o) => ({ ...o, titulo: v }))} tituloPost={title} ctx={ctxYt} />}
                {!roteiroEmBaixo && renderEstrutura()}

              </section>

              {/* 3. A LEGENDA */}
              <section className="rounded-3xl border border-border bg-card shadow-sm p-4 sm:p-5 space-y-4">
                <button
                  type="button"
                  data-tour="editor-legenda-abrir"
                  onClick={() => setLegendaAberta((a) => !a)}
                  className="w-full text-left"
                  aria-expanded={legendaAberta}
                >
                  <BlocoCabecalho
                    numero={2}
                    titulo={ehLinkedIn ? "O texto do post" : ehYouTube ? "A descrição" : "A legenda"}
                    subtitulo={legendaAberta
                      ? ehLinkedIn
                        ? "No LinkedIn só as primeiras linhas aparecem. O gancho vem antes da linha azul."
                        : ehYouTube
                        ? "Só as primeiras linhas aparecem antes do \"mais\". As 3 primeiras hashtags vão pra cima do título."
                        : "Escreva aqui. A Cria IA te ajuda a gerar, encurtar e melhorar. É o único lugar da legenda."
                      : caption.trim()
                        ? `${caption.trim().split("\n")[0].slice(0, 90)}${caption.trim().length > 90 ? "…" : ""} · ${caption.length} caracteres`
                        : "Ainda sem legenda. Toque pra escrever ou gerar com a Cria IA."}
                    extra={<ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", legendaAberta && "rotate-180")} />}
                  />
                </button>
                {legendaAberta && (<>

                {/* O textarea vem primeiro e grande: e a resposta pra "onde escrevo?". */}
                <div className="relative rounded-2xl border border-border bg-muted/10 p-3">
                  {/* Emoji sempre visivel no canto superior direito da legenda. */}
                  <div className="absolute top-2 right-2 z-10 rounded-full bg-card/90 backdrop-blur-sm shadow-sm border border-border">
                    <EmojiPicker onPick={insertEmoji} />
                  </div>
                  {ehLinkedIn && <CorteVerMais texto={caption} textareaRef={captionRef} />}
                  {ehYouTube && <CorteVerMais texto={caption} textareaRef={captionRef} limite={YT_CORTE_MAIS} linhas={2} rotulo={'antes do "mais"'} cor="#065fd4" fundo="#e8f0fe" />}
                  <textarea
                    ref={captionRef}
                    maxLength={ehLinkedIn ? LINKEDIN_TEXTO_MAX : ehYouTube ? YT_DESCRICAO_MAX : undefined}
                    placeholder={ehLinkedIn ? "Escreva o post aqui. O gancho vem nas primeiras linhas, antes do corte do \"ver mais\"." : ehYouTube ? "O que a pessoa ganha assistindo, nas 2 primeiras linhas. Depois, detalhes, links e 3 hashtags no fim." : "Escreva sua legenda aqui ou gere com a Cria IA..."}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="w-full min-h-[220px] bg-transparent border-none outline-none focus:outline-none focus:ring-0 font-body text-base text-foreground placeholder:text-muted-foreground/40 resize-none leading-relaxed pr-10"
                  />
                  <span className="absolute bottom-2 right-2 text-[0.625rem] text-muted-foreground/70 font-mono tabular-nums">
                    {captionLen}/{captionMax}
                  </span>
                </div>

                {ehLinkedIn && <ChecagemLinkedIn texto={caption} />}
                {ehYouTube && (
                  <ChecagemYouTube texto={caption} capitulos={capitulosYt} ehVideo={ehVideoYt}
                    onPorCapitulos={() => setCaption((c) => descricaoComCapitulos(c, capitulosYt).slice(0, YT_DESCRICAO_MAX))} />
                )}

                {caption.length > 10 && (
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      // Só no LinkedIn (mockup aprovado em 25/11/2026): a estrutura do post lá é outra.
                      ...(ehLinkedIn ? [
                        { key: "li-adaptar", label: "Adaptar do Instagram", icon: Sparkles, instruction: "Reescreva este texto no estilo de post de LinkedIn: gancho forte nas 2 primeiras linhas (até 200 caracteres, antes do 'ver mais'), paragrafos curtos de 1 a 2 frases com linha em branco entre eles, tom profissional e pessoal, sem girias de Instagram, no maximo 3 hashtags no final e uma pergunta ou chamada pra comentar no fim. Mantenha a mensagem e o idioma." },
                        { key: "li-gancho", label: "Gancho pro LinkedIn", icon: Sparkles, instruction: "Reescreva so a abertura deste texto pra virar um gancho de LinkedIn que caiba em ate 200 caracteres e em no maximo 2 linhas, e mantenha o resto do texto igual." },
                      ] as const : []),
                      // Só no YouTube (mockup aprovado em 25/11/2026): descrição não é legenda.
                      ...(ehYouTube ? [
                        { key: "yt-adaptar", label: "Adaptar pro YouTube", icon: Sparkles, instruction: "Reescreva este texto como descricao de video do YouTube: as 2 primeiras linhas (ate 150 caracteres) dizem o que a pessoa ganha assistindo, com a palavra que ela buscaria; depois 1 ou 2 paragrafos curtos; sem giria de Instagram; convite pra se inscrever ou comentar; exatamente 3 hashtags no fim. Se houver um bloco 'Capitulos' com minutos, mantenha igual. Mantenha a mensagem e o idioma." },
                      ] as const : []),
                      { key: "rephrase", label: "Reescrever", icon: RefreshCw, instruction: "Reescreva essa legenda mantendo a mesma mensagem mas com palavras completamente diferentes." },
                      { key: "shorten", label: "Encurtar", icon: Minus, instruction: "Encurte essa legenda pra no maximo 2 linhas mantendo a essencia e o CTA." },
                      { key: "expand", label: "Expandir", icon: Plus, instruction: "Expanda essa legenda com mais detalhes, storytelling e contexto. Mantenha o tom." },
                      { key: "casual", label: "Mais casual", icon: SmilePlus, instruction: "Reescreva essa legenda num tom mais casual, descontraido, como conversa entre amigos. Use girias leves." },
                      { key: "formal", label: "Mais formal", icon: Briefcase, instruction: "Reescreva essa legenda num tom mais profissional e polido. Sem girias, linguagem clara e direta." },
                    ] as const).map((action) => {
                      const isLoading = refineLoading === action.key;
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.key}
                          type="button"
                          disabled={!!refineLoading}
                          onClick={() => handleRefineCaption(action.key, action.instruction)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-accent text-xs font-body font-medium text-muted-foreground hover:text-foreground transition-all disabled:opacity-50 disabled:hover:bg-card"
                        >
                          {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Icon className="h-3 w-3" />}
                          {action.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      disabled={scoreLoading}
                      onClick={handleScoreCaption}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/15 text-xs font-body font-semibold text-primary transition-all disabled:opacity-50"
                    >
                      {scoreLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <BarChart3 className="h-3 w-3" />}
                      Avaliar legenda
                    </button>
                  </div>
                )}

                {/* Ajuda da IA: recolhida por padrao pra deixar menos coisa a mostra.
                    Abre no clique com o mesmo padrao dos blocos Tarefas/Notas/Refs.
                    Fechada ocupa uma linha; o gerar/hashtags continua funcionando aberto. */}
                <div data-tour="editor-ia">
                  <Recolhivel icon={Sparkles} titulo="Ajuda da Cria IA: gerar legenda, escolher tom, hashtags">
                    <div className="space-y-3 pt-1">
                      <div className="space-y-1.5">
                        <Label className="text-[0.6875rem] text-muted-foreground">Tom</Label>
                        <div className="flex flex-wrap gap-1.5">
                          {TONE_OPTIONS.map((t) => (
                            <button key={t.key} type="button" onClick={() => setAiTone(t.key)} className={pillClass(aiTone === t.key)}>
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[0.6875rem] text-muted-foreground">Tamanho</Label>
                        <div className="flex flex-wrap gap-1.5">
                          {LENGTH_OPTIONS.map((l) => (
                            <button key={l.key} type="button" onClick={() => setAiLength(l.key)} className={pillClass(aiLength === l.key)}>
                              {l.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Button variant="hero" onClick={handleGenerateCaption} disabled={!title || aiLoading} className="w-full">
                          {aiLoading ? (
                            <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Gerando legenda...</>
                          ) : (
                            <><Sparkles className="h-4 w-4 mr-2" /> Gerar legenda</>
                          )}
                        </Button>
                        <Button variant="secondary" onClick={handleSuggestHashtags} disabled={!title || hashLoading} className="w-full">
                          {hashLoading ? (
                            <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Sugerindo...</>
                          ) : (
                            <><Hash className="h-4 w-4 mr-2" /> Sugerir hashtags</>
                          )}
                        </Button>
                      </div>
                    </div>
                  </Recolhivel>
                </div>

                {aiCaption && (
                  <div className="bg-primary/5 border border-primary/15 rounded-xl p-3">
                    <p className="text-sm font-body text-foreground whitespace-pre-line leading-relaxed">{aiCaption}</p>
                    <div className="flex gap-2 mt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 text-xs"
                        onClick={() => {
                          setCaption((prev) => (prev ? `${prev}\n\n${aiCaption}` : aiCaption));
                          toast.success("Legenda adicionada ao post!");
                        }}
                      >
                        Usar esta legenda
                      </Button>
                      <Button variant="ghost" size="sm" className="text-xs" onClick={handleGenerateCaption}>
                        Gerar outra
                      </Button>
                    </div>
                  </div>
                )}

                {scoreResult && (
                  <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      {(() => {
                        const nota = scoreResult.nota;
                        const cls = nota >= 8 ? "text-emerald-600 bg-emerald-500/10"
                          : nota >= 6 ? "text-amber-600 bg-amber-500/10"
                          : "text-destructive bg-destructive/10";
                        return (
                          <div className={`flex flex-col items-center justify-center h-14 w-14 rounded-2xl shrink-0 ${cls}`}>
                            <span className="text-xl font-display font-extrabold leading-none tabular-nums">
                              {nota.toFixed(1)}
                            </span>
                            <span className="text-[0.5625rem] font-body opacity-70">/ 10</span>
                          </div>
                        );
                      })()}
                      <div className="min-w-0 flex-1">
                        <p className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75 mb-0.5">
                          Nota de gancho
                        </p>
                        <p className="text-sm font-body text-foreground">{scoreResult.veredito}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setScoreResult(null)}
                        className="shrink-0 p-1 rounded-md text-muted-foreground/50 hover:text-foreground transition-colors"
                        aria-label="Fechar"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {scoreResult.melhorias?.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75">
                          Como melhorar
                        </p>
                        <ul className="space-y-1">
                          {scoreResult.melhorias.map((m, i) => (
                            <li key={i} className="flex gap-2 text-xs font-body text-muted-foreground">
                              <span className="text-primary">•</span>
                              <span>{m}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Atalho pros 60 ganchos prontos: aqui nao existe campo de
                        gancho (a nota e da legenda), entao o modo e COPIAR, e a
                        pessoa cola no comeco da legenda se quiser. */}
                    <div className="flex items-center gap-1.5 text-xs font-body text-muted-foreground">
                      <span>Travou no gancho?</span>
                      <SeletorDeGanchos modo="copiar" label="Experimente um destes" className="h-6 px-1.5" />
                    </div>

                    {scoreResult.variacoes?.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75">
                          Variações prontas
                        </p>
                        {scoreResult.variacoes.map((v, i) => (
                          <div key={i} className="bg-muted/40 rounded-lg p-3 space-y-2">
                            <p className="text-sm font-body text-foreground whitespace-pre-line">{v}</p>
                            <button
                              type="button"
                              onClick={() => {
                                setCaption(v);
                                setScoreResult(null);
                                toast.success("Legenda atualizada!");
                              }}
                              className="text-xs font-body font-semibold text-primary hover:underline"
                            >
                              Usar esta
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {refinedPreview && (
                  <div className="bg-primary/5 border border-primary/15 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 mb-1">
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      <span className="text-xs font-display font-semibold text-primary">Sugestão da Cria IA</span>
                    </div>
                    <div className="bg-destructive/5 rounded-lg p-2.5">
                      <p className="text-xs font-body text-muted-foreground line-through whitespace-pre-line">
                        {caption.slice(0, 200)}{caption.length > 200 ? "..." : ""}
                      </p>
                    </div>
                    <div className="bg-emerald-50 dark:bg-emerald-500/10 rounded-lg p-2.5 border border-emerald-200/50">
                      <p className="text-sm font-body text-foreground whitespace-pre-line">{refinedPreview}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="hero"
                        size="sm"
                        className="flex-1 text-xs"
                        onClick={() => {
                          setCaption(refinedPreview);
                          setRefinedPreview(null);
                          toast.success("Legenda atualizada!");
                        }}
                      >
                        Substituir
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs"
                        onClick={() => setRefinedPreview(null)}
                      >
                        Descartar
                      </Button>
                    </div>
                  </div>
                )}

                {hashSuggested.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[0.6875rem] uppercase tracking-wider font-display font-bold text-primary/75">
                        Hashtags sugeridas
                      </p>
                      {hashSelected.length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => {
                            const text = hashSelected.map((t) => `#${t}`).join(" ");
                            navigator.clipboard.writeText(text);
                            toast.success("Hashtags copiadas!");
                          }}
                        >
                          <Copy className="h-3 w-3 mr-1" /> Copiar {hashSelected.length}
                        </Button>
                      )}
                    </div>
                    {hashGroups.high.length > 0 && (
                      <HashGroup label="Alta relevância" color="text-emerald-600" tags={hashGroups.high} selected={hashSelected} onToggle={toggleHash} />
                    )}
                    {hashGroups.medium.length > 0 && (
                      <HashGroup label="Média relevância" color="text-amber-600" tags={hashGroups.medium} selected={hashSelected} onToggle={toggleHash} />
                    )}
                    {hashGroups.niche.length > 0 && (
                      <HashGroup label="Nicho específico" color="text-violet-600" tags={hashGroups.niche} selected={hashSelected} onToggle={toggleHash} />
                    )}
                    {hashSelected.length > 0 && (
                      <p className="text-xs font-body text-primary break-all border-t border-border pt-2">
                        {hashSelected.map((t) => `#${t}`).join(" ")}
                      </p>
                    )}
                  </div>
                )}
                </>)}
              </section>

              {/* YouTube na ordem do que vai pro ar (Walter, 26/11/2026): título,
                  descrição, depois tags, miniatura e categoria. O roteiro sobe ou
                  desce conforme a fase (ver vaiProAr). */}
              {ehYouTube && (
                <section className="rounded-3xl border border-border bg-card shadow-sm p-4 sm:p-5 space-y-4">
                  <BlocoCabecalho numero={3} titulo="Tags, miniatura e categoria" subtitulo="Vai junto com o vídeo no YouTube." />
                  <ExtrasYouTube yt={yt} onChange={(patch) => setYt((o) => ({ ...o, ...patch }))} ctx={ctxYt} tituloAtual={yt.titulo || title}
                    categoriaPadrao={categoriaDoNicho(profile?.niche)} />
                </section>
              )}
              {roteiroEmBaixo && (
                <section className="rounded-3xl border border-border bg-card shadow-sm p-4 sm:p-5 space-y-4">
                  <BlocoCabecalho numero={ehYouTube ? 4 : 3} titulo="O roteiro"
                    subtitulo={`Gancho, cenas e CTA de quando você criou. Não aparece no ${ehYouTube ? "YouTube" : ehLinkedIn ? "LinkedIn" : "post"}.`} />
                  {renderEstrutura()}
                </section>
              )}

              {/* O antigo passo 4 "Quando publicar" saiu daqui: data e hora agora
                  vivem compactos no topo (bloco de detalhes do passo 1), e o widget
                  de melhores horarios virou um "ver melhores horarios" ao lado da
                  data. Assim a pessoa define a data sem rolar ate o fim do fluxo. */}

              {/* MAIS: organizacao interna (secundario), recolhido pra nao poluir o fluxo. */}
              <div className="space-y-3">
                <Recolhivel icon={ListChecks} titulo="Tarefas">
                  <div className="pt-1">
                    {!isNew && post ? (
                      <PostTasks postId={post.id} />
                    ) : (
                      <div className="text-center py-6 text-sm text-muted-foreground font-body">
                        Salve o post primeiro para adicionar tarefas.
                      </div>
                    )}
                  </div>
                </Recolhivel>

                {/* Recolhida (Walter, 20/10/2026: "vir tudo minimizado"). O título
                    avisa quando tem anotação, pra o briefing não passar batido. */}
                <Recolhivel icon={StickyNote} titulo={notes.trim() ? "Notas (tem anotação)" : "Notas"}>
                  <div className="relative pt-1">
                    <textarea
                      placeholder="Anote ideias soltas, links de inspiração, lembretes para esse conteúdo..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full min-h-[220px] bg-transparent border-none outline-none focus:outline-none focus:ring-0 font-body text-base text-foreground placeholder:text-muted-foreground/40 resize-none leading-relaxed"
                    />
                  </div>
                </Recolhivel>

                <Recolhivel icon={BookOpen} titulo="Referências (hooks, formatos, prompts)" onOpen={handleAiReferences}>
                  <div className="pt-1">
                    <Tabs defaultValue="hooks">
                      <TabsList className="bg-muted/40 border border-border rounded-xl mb-4 w-full">
                        <TabsTrigger value="hooks" className="flex-1 rounded-lg font-body text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                          <Sparkles className="h-3 w-3 mr-1" /> Hooks
                        </TabsTrigger>
                        <TabsTrigger value="formatos" className="flex-1 rounded-lg font-body text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                          <FileCode2 className="h-3 w-3 mr-1" /> Formatos
                        </TabsTrigger>
                        <TabsTrigger value="prompts" className="flex-1 rounded-lg font-body text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
                          <MessageSquareText className="h-3 w-3 mr-1" /> Prompts
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="hooks" className="space-y-2">
                        {isRefAiLoading && (
                          <div className="bg-card rounded-xl p-3 border border-border animate-pulse flex items-center justify-center">
                            <Sparkles className="h-4 w-4 mr-2 animate-spin text-primary" />
                            <span className="text-xs font-body text-muted-foreground">Filtrando referências...</span>
                          </div>
                        )}
                        {aiHookCategories.length > 0 && (
                          <div className="mb-4">
                            <p className="text-[0.625rem] uppercase tracking-wider text-muted-foreground font-semibold mb-2">Sugestões da Cria IA</p>
                            <div className="flex flex-wrap gap-2">
                              {aiHookCategories.map((cat) => (
                                <span key={cat} className="px-2 py-0.5 rounded-full text-[0.625rem] font-bold bg-primary/20 text-primary border border-primary/20">
                                  {cat}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {FALLBACK_HOOKS.map((h, i) => (
                          <div key={i} className={`bg-muted/30 rounded-xl p-3 border transition-all ${aiHookCategories.includes(h.category) ? "border-primary/40 shadow-sm" : "border-border"}`}>
                            <span className={`inline-block px-1.5 py-0.5 rounded text-xs font-body mb-2 ${aiHookCategories.includes(h.category) ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"}`}>
                              {h.category}
                            </span>
                            <p className="text-sm font-body text-foreground mb-2">"{h.text}"</p>
                            <CopyButton text={h.text} />
                          </div>
                        ))}
                        {userRefHooks.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-border">
                            <p className="text-[0.625rem] uppercase tracking-wider text-muted-foreground font-semibold mb-2">Meus Hooks</p>
                            {userRefHooks.map((h, i) => (
                              <div key={`uh-${i}`} className="bg-muted/30 rounded-xl p-3 border border-border mb-2">
                                <span className="inline-block px-1.5 py-0.5 rounded text-xs font-body bg-secondary/10 text-secondary mb-1 capitalize">
                                  {h.category}
                                </span>
                                <p className="text-sm font-body text-foreground">"{h.hook_text}"</p>
                                <CopyButton text={h.hook_text} className="mt-1" />
                              </div>
                            ))}
                          </div>
                        )}
                      </TabsContent>

                      <TabsContent value="formatos" className="space-y-2">
                        {(() => {
                          const filtered = refFormats.filter((f) => f.platform === platform || f.platform === "todos" || !platform);
                          if (filtered.length === 0)
                            return (
                              <div className="bg-muted/30 rounded-xl p-4 border border-border text-center">
                                <p className="text-sm text-muted-foreground font-body">Nenhum formato cadastrado ainda.</p>
                              </div>
                            );
                          return filtered.map((f) => (
                            <div key={f.id} className="bg-muted/30 rounded-xl p-3 border border-border space-y-1.5">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <PlatformIcon platform={f.platform} size="sm" />
                                  <span className="font-body font-medium text-sm text-foreground">{f.name}</span>
                                </div>
                                <span className="px-1.5 py-0.5 rounded text-[0.625rem] font-body bg-secondary/10 text-secondary">{f.format_type}</span>
                              </div>
                              <p className="text-xs text-muted-foreground font-body whitespace-pre-line">{f.structure}</p>
                              {f.tips && <p className="text-xs text-muted-foreground font-body italic">{f.tips}</p>}
                              <CopyButton text={f.structure || f.name} />
                            </div>
                          ));
                        })()}
                      </TabsContent>

                      <TabsContent value="prompts" className="space-y-2">
                        <p className="text-xs text-muted-foreground font-body mb-3">
                          Copie, preencha os [COLCHETES] e cole no ChatGPT ou Claude
                        </p>
                        {FALLBACK_PROMPTS.map((p, i) => (
                          <div key={i} className="bg-muted/30 rounded-xl p-3 border border-border">
                            <span className="inline-block px-1.5 py-0.5 rounded text-xs font-body bg-secondary/10 text-secondary mb-2">
                              {p.category}
                            </span>
                            <p className="font-body font-medium text-sm text-foreground mb-1">{p.title}</p>
                            <p className="text-xs text-muted-foreground font-body mb-2">{p.text}</p>
                            <CopyButton text={p.text} />
                          </div>
                        ))}
                        {userRefPrompts.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-border">
                            <p className="text-[0.625rem] uppercase tracking-wider text-muted-foreground font-semibold mb-2">Meus Prompts</p>
                            {userRefPrompts.map((p, i) => (
                              <div key={i} className="bg-muted/30 rounded-xl p-3 border border-border mb-2">
                                <span className="inline-block px-1.5 py-0.5 rounded text-xs font-body bg-secondary/10 text-secondary mb-1 capitalize">
                                  {p.category}
                                </span>
                                <p className="text-sm font-body font-medium text-foreground mb-1">{p.title}</p>
                                <p className="text-xs text-muted-foreground font-body">{p.prompt_text}</p>
                                <CopyButton text={p.prompt_text} className="mt-1" />
                              </div>
                            ))}
                          </div>
                        )}
                      </TabsContent>
                    </Tabs>
                  </div>
                </Recolhivel>
              </div>

              {showResults && (
                <section className="rounded-3xl bg-card border border-border p-4 sm:p-5 space-y-3">
                  <p className="font-body font-semibold text-foreground text-sm flex items-center gap-2">
                    <BarChart3 className="h-4 w-4" /> Resultados do post
                  </p>
                  {status === "publicado" && !post?.result_views && (
                    <p className="text-xs text-muted-foreground font-body flex items-center gap-1.5">
                      <Target className="h-3 w-3" /> Quer registrar o resultado?
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="font-body text-[0.625rem] flex items-center gap-1">
                        <Eye className="h-3 w-3" /> Views
                      </Label>
                      <Input type="number" inputMode="numeric" placeholder="0" value={views} onChange={(e) => setViews(e.target.value)} className="rounded-lg h-9 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <Label className="font-body text-[0.625rem] flex items-center gap-1">
                        <Bookmark className="h-3 w-3" /> Salvos
                      </Label>
                      <Input type="number" inputMode="numeric" placeholder="0" value={saves} onChange={(e) => setSaves(e.target.value)} className="rounded-lg h-9 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <Label className="font-body text-[0.625rem] flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" /> Coment.
                      </Label>
                      <Input type="number" inputMode="numeric" placeholder="0" value={comments} onChange={(e) => setComments(e.target.value)} className="rounded-lg h-9 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <Label className="font-body text-[0.625rem] flex items-center gap-1">
                        <Radio className="h-3 w-3" /> Alcance
                      </Label>
                      <Input type="number" inputMode="numeric" placeholder="0" value={reach} onChange={(e) => setReach(e.target.value)} className="rounded-lg h-9 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <Label className="font-body text-[0.625rem] flex items-center gap-1">
                        <Repeat2 className="h-3 w-3" /> Compart.
                      </Label>
                      <Input type="number" inputMode="numeric" placeholder="0" value={shares} onChange={(e) => setShares(e.target.value)} className="rounded-lg h-9 text-sm" />
                    </div>
                  </div>
                </section>
              )}
              {telaLarga && blocoOutrasRedes}
              </div>
              {/* FIM da coluna esquerda */}

              {/* Celular: abas Mídia e Prévia. A mídia fica montada (só escondida)
                  pra não perder o input de arquivo no meio de um envio. */}
              {!telaLarga && (
                <div className={cn(abaMobile !== "midia" && "hidden")}>{blocoMidia}</div>
              )}
              {!telaLarga && abaMobile === "previa" && (
                <div className="mx-auto w-full max-w-[360px] rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
                  {previaConteudo()}
                </div>
              )}

              {/* COLUNA DIREITA (só desktop): a PRÉVIA do post, fixa enquanto rola.
                  No mobile ela não aparece aqui: fica no botão "Prévia" do topo. */}
              {/* PAINEL DA DIREITA PARADO (Walter, 19/10/2026): Mídia
                  compacta e Prévia cabem na altura da tela; só a esquerda rola.
                  Antes a Mídia aberta empurrava a prévia pra fora da tela. */}
              {telaLarga && (
              <aside style={alturaPainel ? { height: alturaPainel } : undefined}
                className="flex flex-col gap-2.5 sticky top-4 self-start w-full min-h-0 overflow-y-auto">
                <div className="shrink-0 rounded-2xl border border-border bg-card px-3 py-2.5">{blocoMidia}</div>
                {/* Prévia: ocupa o que sobra do painel e encolhe pela altura
                    (PreviaQueCabe). No celular ela é a aba "Prévia". */}
                {/* flex-[1_0_auto] (16/11/2026): com flex-1 a caixa ficava presa na
                    altura que sobrava e CORTAVA a prévia mais alta que ela, sem
                    barra de rolagem ("não tô conseguindo ver o post todo, ele não
                    vai pra baixo"). Agora ela tem no mínimo a altura da prévia,
                    e o painel da direita rola. */}
                <div className="flex flex-col flex-[1_0_auto] min-h-[480px] w-full rounded-3xl border border-border bg-background overflow-hidden shadow-sm">
                  <PreviaQueCabe>{previaConteudo(true)}</PreviaQueCabe>
                </div>
              </aside>
              )}
            </div>
          </div>
          {/* RODAPÉ FIXO NO CELULAR (pente fino 23/09/2026): o Salvar morava só
              no cabeçalho, longe do polegar, e a pessoa rolava o editor inteiro
              de volta pra cima pra salvar. No desktop o cabeçalho basta. */}
          <div className="sm:hidden shrink-0 z-20 px-3 py-2.5 border-t border-border bg-background/95 backdrop-blur flex items-center gap-2"
            style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}>
            <Button variant="outline" size="sm" className="min-h-[44px] flex-1" onClick={() => irPraAba(abaMobile === "previa" ? "texto" : "previa")}>
              <Eye className="h-4 w-4 mr-1.5" /> {abaMobile === "previa" ? "Voltar ao texto" : "Prévia"}
            </Button>
            <Button variant="hero" size="sm" className="min-h-[44px] flex-[2]" onClick={() => handleSave()} disabled={!title.trim() || saving}>
              {saving ? "Salvando…" : isNew && !criado ? "Criar post" : "Salvar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {post && (
        <RepurposeSheet
          open={repurposeOpen}
          onOpenChange={setRepurposeOpen}
          originalPost={post as unknown as DbPost}
          mode={repurposeMode}
        />
      )}
      <PostPreviewModal
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        vizinhosDaGrade={vizinhosDaGrade}
        title={title}
        hook={hook}
        caption={caption}
        platform={platform}
        format={format}
        userName={previewIdentity.name}
        userHandle={previewIdentity.handle}
        avatarUrl={previewIdentity.avatarUrl}
        mediaUrl={previewMediaUrl}
        mediaType={previewMediaType}
        sections={sections}
        carouselMedia={previewCarouselMedia}
        carouselVideos={previewCarouselVideos}
        capa={comCapa ? capaDoPost : null}
        envioPct={activeUpload?.pct ?? null}
      />
      <div style={{ position: "fixed", left: "-9999px", top: 0, zIndex: -1 }}>
        <RoteiroPdfTemplate
          ref={pdfRef}
          title={title}
          format={format}
          hook={hook}
          caption={caption}
          sections={sections}
          /* No carrossel o desenvolvimento (slides do meio + CTA) mora na
             coluna cta, entao ele entra no PDF por aqui, nao pelas laminas. */
          development={formatStructure.devField ? cta : undefined}
          referenceLink={referenceLink}
          userName={profile?.name}
          platform={platform}
        />
      </div>

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Excluir post?</AlertDialogTitle>
            <AlertDialogDescription className="font-body">
              {post ? `"${title || post.title}" será removido permanentemente. Essa ação não pode ser desfeita.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="font-body">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 font-body"
              onClick={handleConfirmDelete}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={videoTipOpen} onOpenChange={setVideoTipOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Vídeo adicionado 🎬</AlertDialogTitle>
            <AlertDialogDescription>
              Você não precisa esperar: já pode tocar em Publicar que o vídeo vai direto pro app na hora. O envio pra pré-visualização leva de 1 a 3 minutos e roda em segundo plano, pode salvar o post e seguir usando o sistema normalmente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex items-center gap-2 text-sm text-muted-foreground font-body cursor-pointer px-1">
            <input
              type="checkbox"
              checked={dontShowVideoTip}
              onChange={(e) => setDontShowVideoTip(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            Não mostrar este aviso novamente
          </label>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => {
              if (dontShowVideoTip) localStorage.setItem("hide_video_upload_tip", "true");
              setVideoTipOpen(false);
            }}>
              Entendi
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ────────────────────────────────────────────────────────────
// Helper components
// ────────────────────────────────────────────────────────────

// ─── Punho de arraste da tira do carrossel (mesmo padrão do gestor): só a
// barrinha de baixo é alça, então no celular o dedo ainda rola a tira por cima
// da miniatura e o arraste começa pegando o punho.
function MediaGrip({ handleProps }: { handleProps?: DraggableProvidedDragHandleProps }) {
  return (
    <span
      {...(handleProps ?? {})}
      aria-label="Arrastar para reordenar"
      onClick={(e) => e.stopPropagation()}
      className="absolute inset-x-0 bottom-0 z-10 h-6 grid place-items-center bg-black/60 text-white/95 cursor-grab active:cursor-grabbing touch-none"
    >
      <GripVertical className="h-4 w-4 rotate-90" />
    </span>
  );
}

// ─── Tira reordenável da mídia do carrossel. Uma imagem por slide, na ordem da
// tira. Enquanto arrasta, o item vai pro <body> via portal, porque o editor é um
// Dialog com transform, e o transform quebra o position:fixed que o dnd usa.
function CarouselMediaStrip({
  media, onReorder, onRemove, removingIds,
}: {
  media: DriveRef[];
  onReorder: (orderedIds: string[]) => void;
  onRemove: (ref: DriveRef) => void;
  removingIds: Set<string>;
}) {
  /* TIRA + LISTA (08/11/2026, Walter: "quando coloco imagem não aparece a
     lista/nome das mídias, não consigo visualizar pra colocar em ordem", com o
     editor da social mídia como exemplo). Em cima a tira numerada pra arrastar;
     embaixo a lista com o mesmo número, o nome, baixar e remover. */
  // Fechada por padrão (igual "Anexos e links" da social mídia) e lembra a escolha.
  const [listaAberta, setListaAberta] = useState<boolean>(() => {
    try { return localStorage.getItem("cria_lista_midias") === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem("cria_lista_midias", listaAberta ? "1" : "0"); } catch { /* sem storage */ }
  }, [listaAberta]);
  /* MINIATURA QUEBRADA DO VÍDEO (Walter, 24/11/2026). Logo depois do envio o
     Bunny ainda está convertendo e o thumbnail.jpg dá 404; a imagem ficava com
     o ícone de quebrada até recarregar a página. Agora esconde o ícone e tenta
     de novo a cada 5 s (até 12 vezes, cerca de 1 minuto). */
  const tentarDeNovo = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const n = Number(img.dataset.tentativa || "0");
    img.style.visibility = "hidden";
    if (n >= 12) return;
    img.dataset.tentativa = String(n + 1);
    const base = img.src.replace(/[?&]t=\d+$/, "");
    window.setTimeout(() => {
      img.onload = () => { img.style.visibility = "visible"; };
      img.src = `${base}${base.includes("?") ? "&" : "?"}t=${Date.now()}`;
    }, 5000);
  };
  /* BAIXAR ABRIA UMA ABA (Walter e Gabi, 24/11/2026). O botão era um link
     direto pro view_url: no vídeo do Bunny isso é a página do player, que abre
     numa aba e não salva. Agora usa o mesmo download do Cria Post da social
     mídia (acha o MP4 do vídeo e baixa como arquivo). */
  const [baixandoId, setBaixandoId] = useState<string | null>(null);
  const baixarUm = async (m: DriveRef, i: number) => {
    setBaixandoId(m.id);
    try {
      const nome = (m.file_name || "midia").replace(/\.[a-z0-9]{2,5}$/i, "");
      const r = await downloadMediaFile(m, mediaDownloadName(nome, i, m));
      if (r === "video") toast.message("Esse vídeo ainda está sendo preparado. Tente de novo em alguns minutos.");
      if (r === "opened") toast.message("Abri o arquivo numa aba: segure ou clique com o botão direito pra salvar.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não consegui baixar.");
    } finally {
      setBaixandoId(null);
    }
  };
  const onDragEnd = (r: DropResult) => {
    if (!r.destination) return;
    const from = r.source.index;
    const to = r.destination.index;
    if (from === to) return;
    const ids = media.map((m) => m.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    onReorder(ids);
  };
  const thumb = (m: DriveRef, cls: string) => {
    const isVideo = m.file_type?.includes("video");
    // Vídeo não usa o view_url (é o player do Bunny, não imagem).
    const src = m.thumbnail_url || (isVideo ? "" : m.view_url) || "";
    return (
      <span className={cn("relative block overflow-hidden bg-muted shrink-0", cls)}>
        {src ? (
          <img src={src} alt="" draggable={false} loading="lazy" className="w-full h-full object-cover select-none" onError={tentarDeNovo} />
        ) : (
          <span className="w-full h-full flex items-center justify-center text-muted-foreground"><ImageIcon className="h-5 w-5" /></span>
        )}
        {isVideo && (
          <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <Play className="h-4 w-4 text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,.7))]" />
          </span>
        )}
      </span>
    );
  };
  return (
    <div className="space-y-2">
      <p className="text-[0.6875rem] font-body text-muted-foreground">Arraste pela barrinha pra mudar a ordem</p>
      <div className="overflow-x-auto overflow-y-hidden pb-2.5 kanban-scroll">
        <DragDropContext onDragEnd={onDragEnd}>
          <Droppable droppableId="carousel-media" direction="horizontal">
            {(dropP) => (
              <div ref={dropP.innerRef} {...dropP.droppableProps} className="flex w-max">
                {media.map((m, i) => (
                  <Draggable key={m.id} draggableId={m.id} index={i} disableInteractiveElementBlocking>
                    {(dragP, dragS) => {
                      const item = (
                        <div ref={dragP.innerRef} {...dragP.draggableProps}
                          style={{ ...dragP.draggableProps.style, WebkitUserSelect: "none", userSelect: "none", WebkitTouchCallout: "none" }}
                          className={cn("relative shrink-0 w-16 h-16 mr-2 rounded-xl overflow-hidden border border-border bg-muted select-none",
                            dragS.isDragging && "ring-2 ring-primary/50 shadow-lg")}>
                          {thumb(m, "w-full h-full")}
                          <span className="absolute top-0.5 left-0.5 z-10 bg-black/65 text-white text-[0.625rem] font-bold w-4 h-4 rounded-full flex items-center justify-center">{i + 1}</span>
                          <button type="button" onClick={() => onRemove(m)} disabled={removingIds.has(m.id)} aria-label="Remover imagem"
                            className="absolute top-1 right-1 z-20 grid place-items-center bg-black/65 text-white rounded-full p-1 disabled:opacity-50">
                            <X className="h-3.5 w-3.5" />
                          </button>
                          <MediaGrip handleProps={dragP.dragHandleProps ?? undefined} />
                        </div>
                      );
                      return dragS.isDragging ? createPortal(item, document.body) : item;
                    }}
                  </Draggable>
                ))}
                {dropP.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>
      </div>
      <div className="rounded-2xl border border-border bg-background">
        <button type="button" onClick={() => setListaAberta((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-[0.6875rem] font-body font-bold uppercase tracking-wide text-muted-foreground">
          <span>Mídias ({media.length})</span>
          <ChevronDown className={cn("h-4 w-4 transition-transform", listaAberta && "rotate-180")} />
        </button>
        {listaAberta && (
          <div className="px-2 pb-2">
            {media.map((m, i) => {
              const baixar = m.download_url || m.view_url || m.thumbnail_url || null;
              return (
                <div key={m.id} className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 hover:bg-muted/40">
                  <span className="w-5 text-center text-[0.75rem] font-display font-extrabold tabular-nums">{i + 1}</span>
                  {thumb(m, "w-10 h-10 rounded-lg border border-border")}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.78125rem] font-body text-foreground truncate" title={m.file_name}>{m.file_name || "sem nome"}</span>
                    <span className="block text-[0.6875rem] font-body text-muted-foreground">{m.file_type?.includes("video") ? "Vídeo" : "Imagem"}</span>
                  </span>
                  {baixar && (
                    <button type="button" onClick={() => baixarUm(m, i)} disabled={baixandoId === m.id} aria-label="Baixar"
                      className="shrink-0 grid place-items-center h-8 w-8 rounded-full border border-border text-muted-foreground hover:text-foreground disabled:opacity-50">
                      {baixandoId === m.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    </button>
                  )}
                  <button type="button" onClick={() => onRemove(m)} disabled={removingIds.has(m.id)} aria-label="Remover"
                    className="shrink-0 grid place-items-center h-8 w-8 rounded-full border border-border text-muted-foreground hover:text-destructive disabled:opacity-50">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Bloco numerado do fluxo vertical: badge com o número + título + orientação.
/* PRÉVIA QUE CABE (Walter, 19/10/2026). A prévia tem abas, cabeçalho, mídia e
   legenda; a altura muda com formato e plataforma. Em vez de estimar, mede a
   altura real e reduz a escala até caber inteira no espaço que sobra. Os
   cliques continuam funcionando (transform não muda o alvo). */
function PreviaQueCabe({ children, largura = 290 }: { children: React.ReactNode; largura?: number }) {
  const caixaRef = useRef<HTMLDivElement>(null);
  const conteudoRef = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  const [alturaNatural, setAlturaNatural] = useState(0);
  useEffect(() => {
    const caixa = caixaRef.current;
    const conteudo = conteudoRef.current;
    if (!caixa || !conteudo) return;
    const medir = () => {
      const h = conteudo.offsetHeight; // offsetHeight ignora o transform
      const alturaLivre = caixa.clientHeight - 24; // p-3 em cima e embaixo
      const larguraLivre = caixa.clientWidth - 24;
      setAlturaNatural(h);
      // Cresce E encolhe (Walter, 19/10/2026: em tela alta sobrava um vão
      // embaixo com a prévia pequena). Limite: a altura que sobra e a largura
      // do painel, o que bater primeiro.
      // 08/11/2026: com a lista de mídias aberta a prévia virava um selo de 40%.
      // Agora a escala segue só a largura do painel (0.8 a 1.25) e o painel
      // rola, como na social mídia. A altura não manda mais (alturaLivre fica
      // só pra referência).
      setEscala(h > 0 && alturaLivre > 0
        ? Math.max(0.8, Math.min(1.25, larguraLivre / largura))
        : 1);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(caixa);
    ro.observe(conteudo);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={caixaRef} className="flex-1 p-3 bg-muted/20 flex justify-center">
      <div style={{ width: largura * escala, height: alturaNatural ? alturaNatural * escala : undefined }} className="shrink-0">
        <div ref={conteudoRef} style={{ width: largura, transform: `scale(${escala})`, transformOrigin: "top left" }}
          className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
          {children}
        </div>
      </div>
    </div>
  );
}

function BlocoCabecalho({ numero, titulo, subtitulo, extra }: { numero: number; titulo: string; subtitulo: string; extra?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-display font-extrabold text-sm shadow-sm">
        {numero}
      </span>
      <div className="min-w-0 pt-0.5">
        <h3 className="font-display font-bold text-[0.9375rem] sm:text-base text-foreground leading-tight">{titulo}</h3>
        <p className="text-xs font-body text-muted-foreground mt-0.5 leading-snug">{subtitulo}</p>
      </div>
      {extra && <div className="ml-auto shrink-0 pt-0.5">{extra}</div>}
    </div>
  );
}

// ─── Seção recolhível (Detalhes, Tarefas, Notas, Referências): mantém o fluxo
// principal limpo e guarda o secundário atrás de um clique.
function Recolhivel({
  icon: Icon,
  titulo,
  defaultOpen,
  onOpen,
  children,
}: {
  icon: React.ElementType;
  titulo: string;
  defaultOpen?: boolean;
  onOpen?: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  const alternar = () => {
    setOpen((o) => {
      const proximo = !o;
      if (proximo) onOpen?.();
      return proximo;
    });
  };
  return (
    <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={alternar}
        className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-muted/40 transition-colors"
      >
        <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
        <span className="flex-1 font-display font-semibold text-sm text-foreground">{titulo}</span>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

function HashGroup({
  label,
  color,
  tags,
  selected,
  onToggle,
}: {
  label: string;
  color: string;
  tags: string[];
  selected: string[];
  onToggle: (tag: string) => void;
}) {
  return (
    <div>
      <p className={cn("text-[0.625rem] uppercase tracking-wider font-body font-semibold mb-1", color)}>
        {label}
      </p>
      <div className="flex flex-wrap gap-1">
        {tags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => onToggle(tag)}
            className={cn(
              "px-2 py-0.5 rounded-full text-[0.6875rem] font-body border transition-all",
              selected.includes(tag)
                ? "bg-primary/10 text-primary border-primary/30"
                : "bg-card border-border text-muted-foreground hover:border-primary/20"
            )}
          >
            #{tag}
          </button>
        ))}
      </div>
    </div>
  );
}
