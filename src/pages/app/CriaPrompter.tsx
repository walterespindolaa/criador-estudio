import { useEffect, useMemo, useRef, useState } from "react";
import { TituloTela } from "@/components/TituloTela";
import { motion } from "framer-motion";
import { falaDoStory } from "@/lib/storyRoteiro";
import { useNavigate } from "react-router-dom";
import {
  Check, ChevronDown, Clapperboard, FolderOpen, Kanban, Loader2, Mic, MoreHorizontal, Pencil, Play, Plus, Sparkles, Trash2, Undo2, Video,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { confirmar } from "@/components/shared/Confirm";
import { hojeBR, parseDateOnly } from "@/lib/date-br";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePosts, type Post } from "@/hooks/usePosts";
// tomVarsFixo (Walter, 29/12/2026): prazo, "pra gravar" e "gravado" são status; ficam com a cor do Cria na opção "Minha cor".
import { tomVars, tomVarsFixo } from "@/lib/visualCriador";
import { FORMAT_LABELS, normalizarFormato } from "@/lib/constants";
import { formatColorVars, FORMAT_CHIP_SOFT_CLASS } from "@/lib/format-colors";
import { CaixaVazia, CartaoEsqueleto, ROTULO, segmento } from "@/components/plano/pecas";
import {
  usePrompterScripts, useSavePrompterScript, useDeletePrompterScript,
  useRenamePrompterFolder, useDeletePrompterFolder, useSendPostToPrompter,
  useFilaPrompterScript, type PrompterScript,
} from "@/hooks/usePrompterScripts";
import { chaveRascunho, editorMudou, lerRascunho, rascunhoServe, tempoMMSS } from "@/components/prompter/prompterLogica";
import { descartarVideoPendenteDoPrompter, videoPendenteDoPrompter } from "@/components/prompter/videoPendente";

/* ═══════════════════════════════════════════════════════════════════════════
   CRIA PROMPTER BIBLIOTECA
   O roteiro nasce aqui (manual) ou chega pronto dos outros módulos: a seção
   "Na fase Produzindo" espelha a coluna do Criando (status = gravando) e
   transforma o post em roteiro com 1 toque, sempre na versão mais recente.
   A trava de plano mora na rota (App.tsx → UpgradeGate feature="prompter").

   LAPIDADA DA LISTA (Walter, 29/12/2026, com print do iPhone: "ajustar essas
   partes"). No print, o "Novo roteiro" saía verde escuro numa tela rosa e as
   três abas quebravam em duas linhas. Agora o botão e as abas usam a cor do
   Mundo CRIA, as abas são três colunas iguais numa linha só (nome curto no
   celular), os cartões seguem o padrão (borda fina, canto de 22px, botões de
   44px) e o carregamento mostra o formato dos cartões. Só a lista mudou: o
   player e a gravação ficaram como estavam.
   ═══════════════════════════════════════════════════════════════════════════ */

const SOURCE_LABEL: Record<PrompterScript["source"], string | null> = {
  manual: null, criando: "Em produção", stories: "Cria Stories", ia: "Cria IA",
};

/* O que se FALA no vídeo: hook (destacado no prompter) + roteiro + CTA.
   Legenda fica de fora é texto escrito, não falado. */
function postToSpokenScript(p: Post): string {
  /* Story (28/10/2026): o roteiro vem em partes; só a fala é lida. */
  if (ehStory(p)) return falaDoStory(p.script).fala;
  const parts: string[] = [];
  if (p.hook?.trim()) parts.push("**" + p.hook.trim() + "**");
  if (p.script?.trim()) parts.push(p.script.trim());
  if (p.cta?.trim()) parts.push(p.cta.trim());
  return parts.join("\n\n");
}

const ehStory = (p: Post) => ["story", "stories"].includes((p.format ?? "").toLowerCase());

type EditorState = { open: false } | { open: true; id?: string; title: string; script: string; folder: string };

export default function CriaPrompter() {
  const navigate = useNavigate();
  const { data: scripts = [], isLoading, isError, refetch } = usePrompterScripts();
  const { posts, isLoading: carregandoPosts, updatePost, deletePost } = usePosts();
  const { user } = useAuth();
  const saveMut = useSavePrompterScript();
  const delMut = useDeletePrompterScript();
  const renameFolderMut = useRenamePrompterFolder();
  const delFolderMut = useDeletePrompterFolder();
  const sendPost = useSendPostToPrompter();
  const filaMut = useFilaPrompterScript();

  const [curFolder, setCurFolder] = useState<string>("all");
  const [editor, setEditor] = useState<EditorState>({ open: false });
  const [confirmDel, setConfirmDel] = useState<PrompterScript | null>(null);
  const [renameFolder, setRenameFolder] = useState<{ from: string; value: string } | null>(null);
  const [confirmDelFolder, setConfirmDelFolder] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const folders = useMemo(
    () => Array.from(new Set(scripts.map((s) => s.folder).filter(Boolean))).sort() as string[],
    [scripts],
  );
  const producing = useMemo(() => posts.filter((p) => p.status === "gravando"), [posts]);

  const gravar = (id: string) => navigate(`/app/prompter/gravar/${id}`);

  /* DOIS TOQUES SEGUIDOS (Walter, 29/12/2026: validar o Prompter). O botão só
     desabilita depois que a tela redesenha; dois toques rápidos passavam e o
     roteiro era criado duas vezes. A trava em ref vale no mesmo instante. */
  const enviandoRef = useRef(false);
  const salvandoRef = useRef(false);

  const gravarPost = (p: Post) => {
    if (enviandoRef.current) return;
    const spoken = postToSpokenScript(p);
    if (!spoken.trim()) {
      toast.error("Esse post ainda não tem roteiro escrito. Abre ele no Criando e preenche o gancho/roteiro primeiro.");
      return;
    }
    enviandoRef.current = true;
    setSendingId(p.id);
    sendPost.mutate(
      { postId: p.id, title: p.title, script: spoken, source: ehStory(p) ? "stories" : "criando" },
      { onSuccess: (id) => gravar(id), onSettled: () => { enviandoRef.current = false; setSendingId(null); } },
    );
  };

  /* RASCUNHO DO ROTEIRO (29/12/2026). O editor só salvava no botão: escrever
     no celular, trocar de app pra copiar um trecho e voltar com a página
     recarregada perdia tudo; tocar fora da janela também. Agora o que está
     sendo escrito fica guardado neste aparelho (um rascunho pro roteiro novo,
     outro pra edição), volta sozinho ao reabrir e some ao salvar. Fechar com
     texto não salvo pergunta antes. */
  const originalRef = useRef({ title: "", script: "", folder: "" });
  const chaveDoRascunho = (id?: string) => chaveRascunho(user?.id) + (id ? ".edicao" : ".novo");
  const limparRascunho = (id?: string) => { try { localStorage.removeItem(chaveDoRascunho(id)); } catch { /* modo privado */ } };
  const abrirEditorCom = (base: { id?: string; title: string; script: string; folder: string }) => {
    originalRef.current = { title: base.title, script: base.script, folder: base.folder };
    let r = null;
    try { r = lerRascunho(localStorage.getItem(chaveDoRascunho(base.id))); } catch { /* modo privado */ }
    if (rascunhoServe(r, base.id) && editorMudou(r, base)) {
      setEditor({ open: true, id: base.id, title: r.title, script: r.script, folder: r.folder });
      toast.success("Recuperei o que você tinha escrito e não salvou.");
      return;
    }
    setEditor({ open: true, ...base });
  };
  const editorRef = useRef(editor);
  editorRef.current = editor;
  const gravarRascunho = () => {
    const e = editorRef.current;
    if (!e.open) return;
    try {
      if (!editorMudou(e, originalRef.current)) { localStorage.removeItem(chaveDoRascunho(e.id)); return; }
      localStorage.setItem(chaveDoRascunho(e.id), JSON.stringify({ id: e.id ?? null, title: e.title, script: e.script, folder: e.folder, em: Date.now() }));
    } catch { /* modo privado ou sem espaço: segue sem rascunho */ }
  };
  const gravarRascunhoRef = useRef(gravarRascunho);
  gravarRascunhoRef.current = gravarRascunho;
  /* guarda meio segundo depois da última tecla */
  useEffect(() => {
    if (!editor.open) return;
    const t = setTimeout(() => gravarRascunhoRef.current(), 500);
    return () => clearTimeout(t);
  }, [editor]);
  /* e na hora em que o app sai da tela (o meio segundo pode não chegar) */
  useEffect(() => {
    const aoSair = () => { if (document.visibilityState === "hidden") gravarRascunhoRef.current(); };
    document.addEventListener("visibilitychange", aoSair);
    window.addEventListener("pagehide", aoSair);
    return () => { document.removeEventListener("visibilitychange", aoSair); window.removeEventListener("pagehide", aoSair); };
  }, []);
  const perguntandoRef = useRef(false);
  const fecharEditor = async () => {
    const e = editorRef.current;
    if (!e.open) return;
    if (salvandoRef.current || perguntandoRef.current) return; /* salvando ou já perguntando: não fecha no meio */
    if (editorMudou(e, originalRef.current)) {
      perguntandoRef.current = true;
      const ok = await confirmar({
        titulo: "Descartar o que você escreveu?", descricao: "O texto deste roteiro ainda não foi salvo.",
        acao: "Descartar", cancelar: "Continuar escrevendo", destrutivo: true,
      }).finally(() => { perguntandoRef.current = false; });
      if (!ok) return;
    }
    limparRascunho(e.id);
    setEditor({ open: false });
  };

  const salvar = () => {
    if (!editor.open || salvandoRef.current) return;
    /* sem internet o salvar ficava girando sem dizer nada */
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      toast.error("Sem internet. O texto fica guardado neste aparelho: salve quando a conexão voltar.");
      gravarRascunho();
      return;
    }
    salvandoRef.current = true;
    const idSalvo = editor.id;
    saveMut.mutate(
      {
        id: editor.id,
        title: editor.title.trim() || "Sem título",
        script: editor.script,
        folder: editor.folder.trim() || null,
      },
      {
        onSettled: () => { salvandoRef.current = false; },
        onSuccess: () => {
          const novo = !editor.id;
          limparRascunho(idSalvo);
          setEditor({ open: false });
          /* roteiro novo nasce na fila: leva a pessoa pra onde ele está */
          if (novo) { setAba("gravar"); toast.success("Roteiro salvo. Ele está em Pra gravar."); }
        },
      },
    );
  };

  const wordCount = (s: string) => (s.trim().match(/\S+/g) || []).length;
  const minutos = (w: number) => Math.max(1, Math.ceil(w / 140));

  /* ═══ PROMPTER REPAGINADO (mockup aprovado pelo Walter, 25/10/2026) ═══
     Antes era uma parede de cards iguais: sem data, sem como tirar um card
     dali e com o selo do formato quase invisível. Agora são três abas:
       Pra gravar     os posts da fase Produzindo do Criando, o mais urgente
                      (data de postar mais perto) primeiro
       Meus roteiros  os roteiros avulsos, por pasta
       Já gravados    o que foi marcado "Já gravei" AQUI e foi pra Pronto
     "Já gravei" anda o post pra Pronto (status editando) e guarda a marca no
     aparelho só pra lista de gravados; "Desfazer" devolve pra Produzindo. */
  const [aba, setAba] = useState<"gravar" | "roteiros" | "gravados">("gravar");
  const chaveGravados = `cria.prompter.gravados.${user?.id ?? "anon"}`;
  const [gravadosAqui, setGravadosAqui] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(chaveGravados) ?? "{}") as Record<string, string>; } catch { return {}; }
  });
  const salvarGravados = (m: Record<string, string>) => {
    setGravadosAqui(m);
    try { localStorage.setItem(chaveGravados, JSON.stringify(m)); } catch { /* modo privado */ }
  };

  const hoje = parseDateOnly(hojeBR());
  const diasAte = (iso: string | null | undefined) =>
    iso ? Math.round((parseDateOnly(iso.slice(0, 10)).getTime() - hoje.getTime()) / 86400000) : null;
  const dataCurta = (iso: string) => {
    const d = parseDateOnly(iso.slice(0, 10));
    return d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "");
  };
  const criadoEm = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

  const producingOrdenados = useMemo(() => {
    const com = producing.filter((p) => p.scheduled_date).sort((a, b) => (a.scheduled_date ?? "").localeCompare(b.scheduled_date ?? ""));
    const sem = producing.filter((p) => !p.scheduled_date).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { com, sem };
  }, [producing]);
  const gravados = useMemo(
    () => posts.filter((p) => gravadosAqui[p.id] && p.status !== "gravando").sort((a, b) => (gravadosAqui[b.id] ?? "").localeCompare(gravadosAqui[a.id] ?? "")),
    [posts, gravadosAqui],
  );
  // Roteiro que nasceu de um post do Criando já aparece como card do post.
  const roteirosAvulsos = useMemo(() => scripts.filter((s) => s.source !== "criando"), [scripts]);
  const foldersAvulsos = useMemo(
    () => Array.from(new Set(roteirosAvulsos.map((s) => s.folder).filter(Boolean))).sort() as string[],
    [roteirosAvulsos],
  );
  const roteirosVisiveis = curFolder === "all" ? roteirosAvulsos : roteirosAvulsos.filter((s) => s.folder === curFolder);
  /* FILA DE ROTEIROS AVULSOS (25/10/2026). Antes "Pra gravar" só mostrava
     posts do Criando e o roteiro subido aqui ficava só na biblioteca. Agora
     roteiro novo nasce na fila (na_fila) e sai dela no "Já gravei". */
  const filaRoteiros = useMemo(
    () => roteirosAvulsos.filter((s) => s.na_fila && !s.gravado_em).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [roteirosAvulsos],
  );
  const roteirosGravados = useMemo(
    () => roteirosAvulsos.filter((s) => !!s.gravado_em).sort((a, b) => (b.gravado_em ?? "").localeCompare(a.gravado_em ?? "")),
    [roteirosAvulsos],
  );
  const roteiroJaGravei = (s: PrompterScript) =>
    filaMut.mutate({ id: s.id, na_fila: false, gravado_em: new Date().toISOString() }, { onSuccess: () => toast.success("Marcado como gravado.") });
  const roteiroPraFila = (s: PrompterScript) =>
    filaMut.mutate({ id: s.id, na_fila: true, gravado_em: null }, { onSuccess: () => toast.success("Foi pra Pra gravar.") });
  const roteiroTirarDaFila = (s: PrompterScript) =>
    filaMut.mutate({ id: s.id, na_fila: false, gravado_em: s.gravado_em ?? null }, { onSuccess: () => toast.success("Saiu da fila. Continua em Meus roteiros.") });

  const jaGravei = (p: Post) => {
    updatePost.mutate({ id: p.id, updates: { status: "editando" } }, {
      onSuccess: () => {
        salvarGravados({ ...gravadosAqui, [p.id]: new Date().toISOString() });
        toast.success("Gravado. O post foi pra Pronto no Criando.");
      },
    });
  };
  const desfazerGravado = (p: Post) => {
    updatePost.mutate({ id: p.id, updates: { status: "gravando" } }, {
      onSuccess: () => {
        const m = { ...gravadosAqui }; delete m[p.id]; salvarGravados(m);
      },
    });
  };
  const voltarPraRoteiro = (p: Post) => {
    updatePost.mutate({ id: p.id, updates: { status: "roteiro" } }, {
      onSuccess: () => toast.success("Voltou pra fase Roteiro no Criando."),
    });
  };
  const mandarPraLixeira = async (p: Post) => {
    if (!(await confirmar({ titulo: `Mandar "${p.title}" pra lixeira?`, descricao: "O post sai do Criando e do Prompter. Dá pra recuperar na Lixeira.", acao: "Mandar pra lixeira", destrutivo: true }))) return;
    deletePost.mutate(p.id, { onSuccess: () => toast.success("Foi pra Lixeira.") });
  };

  const seloPrazo = (iso: string | null) => {
    const d = diasAte(iso);
    if (d === null) return <span className="text-[0.75rem] font-body font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">sem data pra postar</span>;
    const texto = d < 0 ? `era pra ${dataCurta(iso!)}` : d === 0 ? "posta hoje" : d === 1 ? "posta amanhã" : `posta ${dataCurta(iso!)}`;
    return (
      /* Cor da paleta (visualCriador) em vez de hex solto: laranja pro que está em cima da hora, azul pro resto. */
      <span style={tomVarsFixo(d <= 2 ? "laranja" : "azul")} className="tom-claro text-[0.75rem] font-body font-semibold px-2 py-0.5 rounded-full">{texto}</span>
    );
  };

  const cardDoPost = (p: Post, gravado = false) => {
    const spoken = postToSpokenScript(p);
    const words = wordCount(spoken);
    return (
      <div key={p.id} className="bg-card border border-border rounded-[22px] p-4 flex flex-col gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {p.format && (
            <span style={formatColorVars(p.format)} className={cn("text-[0.6875rem] font-body font-bold px-2 py-0.5 rounded-full", FORMAT_CHIP_SOFT_CLASS)}>{FORMAT_LABELS[normalizarFormato(p.format)] ?? p.format}</span>
          )}
          {seloPrazo(p.scheduled_date)}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="ml-auto -mr-2 -my-1.5 grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Mais ações">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => navigate(`/app/criando?post=${p.id}`)}>
                <Pencil className="h-3.5 w-3.5 mr-2" /> Editar roteiro no Criando
              </DropdownMenuItem>
              {!gravado && (
                <DropdownMenuItem onClick={() => voltarPraRoteiro(p)}>
                  <Undo2 className="h-3.5 w-3.5 mr-2" /> Voltar pra Roteiro
                </DropdownMenuItem>
              )}
              <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => void mandarPraLixeira(p)}>
                <Trash2 className="h-3.5 w-3.5 mr-2" /> Mandar pra lixeira
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <p className="text-[0.9375rem] font-body font-semibold text-foreground leading-snug">{p.title}</p>
        <p className="text-[0.8125rem] font-body text-muted-foreground leading-relaxed line-clamp-2">
          {spoken ? spoken.replace(/\*\*/g, "") : "Sem roteiro ainda: preencha gancho e roteiro no post."}
        </p>
        <p className="text-[0.75rem] font-body text-muted-foreground">
          Criado em {criadoEm(p.created_at)}{spoken ? ` · ${words} palavras · ~${minutos(words)} min` : " · roteiro vazio"}
        </p>
        <div className="mt-auto pt-2.5 border-t border-border/60 flex items-center gap-2 flex-wrap">
          {gravado ? (
            <>
              <span className="min-w-0 text-[0.8125rem] font-body font-semibold text-foreground inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" /> Gravado em {criadoEm(gravadosAqui[p.id] ?? p.updated_at)} · está em Pronto
              </span>
              <Button variant="outline" className="ml-auto h-11 px-4 text-[0.8125rem] font-bold" onClick={() => desfazerGravado(p)}>Desfazer</Button>
            </>
          ) : (
            <>
              <Button className="h-11 px-5 text-[0.8125rem] flex-1 sm:flex-none" disabled={sendingId === p.id} onClick={() => gravarPost(p)}>
                {sendingId === p.id ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Play className="h-4 w-4 mr-1.5" />}
                Gravar
              </Button>
              <Button variant="outline" className="h-11 px-4 text-[0.8125rem] font-bold flex-1 sm:flex-none" disabled={updatePost.isPending} onClick={() => jaGravei(p)}>
                <Check className="h-4 w-4 mr-1.5" /> Já gravei
              </Button>
            </>
          )}
        </div>
      </div>
    );
  };

  /* Card do roteiro avulso. "fila" = Pra gravar, "gravado" = Já gravados,
     "biblioteca" = Meus roteiros (mostra onde ele está). */
  const cardDoRoteiro = (s: PrompterScript, ctx: "fila" | "gravado" | "biblioteca") => {
    const words = wordCount(s.script);
    const srcLabel = SOURCE_LABEL[s.source];
    const naFila = !!s.na_fila && !s.gravado_em;
    const abrirEditor = () => abrirEditorCom({ id: s.id, title: s.title, script: s.script, folder: s.folder ?? "" });
    return (
      <div key={s.id} className="bg-card border border-border rounded-[22px] p-4 flex flex-col gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="tom-claro text-[0.6875rem] font-body font-bold px-2 py-0.5 rounded-full">{srcLabel ?? "Roteiro"}</span>
          {s.folder && <span className="max-w-[45%] text-[0.75rem] font-body font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground inline-flex items-center gap-1"><FolderOpen className="h-3 w-3 shrink-0" /> <span className="truncate">{s.folder}</span></span>}
          {ctx === "biblioteca" && naFila && <span style={tomVarsFixo("laranja")} className="tom-claro text-[0.75rem] font-body font-semibold px-2 py-0.5 rounded-full">pra gravar</span>}
          {ctx === "biblioteca" && s.gravado_em && <span style={tomVarsFixo("verde")} className="tom-claro text-[0.75rem] font-body font-semibold px-2 py-0.5 rounded-full">gravado {criadoEm(s.gravado_em)}</span>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="ml-auto -mr-2 -my-1.5 grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Mais ações">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={abrirEditor}>
                <Pencil className="h-3.5 w-3.5 mr-2" /> Editar roteiro
              </DropdownMenuItem>
              {!naFila && (
                <DropdownMenuItem onClick={() => roteiroPraFila(s)}>
                  <Kanban className="h-3.5 w-3.5 mr-2" /> {s.gravado_em ? "Gravar de novo (volta pra fila)" : "Mandar pra gravar"}
                </DropdownMenuItem>
              )}
              {naFila && (
                <DropdownMenuItem onClick={() => roteiroTirarDaFila(s)}>
                  <Undo2 className="h-3.5 w-3.5 mr-2" /> Tirar de Pra gravar
                </DropdownMenuItem>
              )}
              {!s.gravado_em && ctx !== "fila" && (
                <DropdownMenuItem onClick={() => roteiroJaGravei(s)}>
                  <Check className="h-3.5 w-3.5 mr-2" /> Já gravei
                </DropdownMenuItem>
              )}
              <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setConfirmDel(s)}>
                <Trash2 className="h-3.5 w-3.5 mr-2" /> Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <p className="text-[0.9375rem] font-body font-semibold text-foreground leading-snug">{s.title}</p>
        <p className="text-[0.8125rem] font-body text-muted-foreground leading-relaxed line-clamp-2">
          {s.script.slice(0, 200) || "Roteiro vazio"}
        </p>
        <p className="text-[0.75rem] font-body text-muted-foreground">
          Criado em {criadoEm(s.created_at)} · {words} palavras · ~{minutos(words)} min
        </p>
        <div className="mt-auto pt-2.5 border-t border-border/60 flex items-center gap-2 flex-wrap">
          {ctx === "gravado" ? (
            <>
              <span className="min-w-0 text-[0.8125rem] font-body font-semibold text-foreground inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" /> Gravado em {criadoEm(s.gravado_em ?? s.updated_at)}
              </span>
              <Button variant="outline" className="ml-auto h-11 px-4 text-[0.8125rem] font-bold" disabled={filaMut.isPending} onClick={() => roteiroPraFila(s)}>Desfazer</Button>
            </>
          ) : (
            <>
              <Button className="h-11 px-5 text-[0.8125rem] flex-1 sm:flex-none" onClick={() => gravar(s.id)}>
                <Play className="h-4 w-4 mr-1.5" /> Gravar
              </Button>
              {ctx === "fila" ? (
                <Button variant="outline" className="h-11 px-4 text-[0.8125rem] font-bold flex-1 sm:flex-none" disabled={filaMut.isPending} onClick={() => roteiroJaGravei(s)}>
                  <Check className="h-4 w-4 mr-1.5" /> Já gravei
                </Button>
              ) : (
                <Button variant="outline" className="h-11 px-4 text-[0.8125rem] font-bold flex-1 sm:flex-none" onClick={abrirEditor}>
                  <Pencil className="h-4 w-4 mr-1.5" /> Editar
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  const ABAS = [
    { k: "gravar" as const, nome: "Pra gravar", curto: "Pra gravar", n: producing.length + filaRoteiros.length, dica: "Roteiro novo e post na fase Produzindo do Criando entram aqui sozinhos." },
    { k: "roteiros" as const, nome: "Meus roteiros", curto: "Roteiros", n: roteirosAvulsos.length, dica: "Roteiros avulsos, separados por pasta." },
    { k: "gravados" as const, nome: "Já gravados", curto: "Gravados", n: gravados.length + roteirosGravados.length, dica: "Desfazer devolve pra Pra gravar." },
  ];

  const novoRoteiro = () => abrirEditorCom({ title: "", script: "", folder: curFolder === "all" ? "" : curFolder });
  /* Falha de rede aparecia como "Nenhum roteiro aqui ainda": a pessoa achava
     que tinha perdido os roteiros. Agora diz que não carregou e deixa tentar. */
  const erroLista = isError && scripts.length === 0;
  const caixaErro = (
    <CaixaVazia icone={Clapperboard} titulo="Não consegui carregar os roteiros"
      texto="Seus roteiros continuam salvos. Confira a conexão e tente de novo.">
      <Button className="h-11" onClick={() => void refetch()}>Tentar de novo</Button>
    </CaixaVazia>
  );
  /* Vídeo gravado que ficou sem salvar (saiu do player pelo voltar do celular). */
  const [pendente, setPendente] = useState(() => videoPendenteDoPrompter());
  const descartarPendente = async () => {
    if (!(await confirmar({ titulo: "Descartar o vídeo gravado?", descricao: "Ele ainda não foi salvo e não dá pra recuperar depois.", acao: "Descartar vídeo", destrutivo: true }))) return;
    descartarVideoPendenteDoPrompter(); setPendente(null);
  };
  /* Carregando: três cartões no formato dos que vão chegar, em vez da rodinha. */
  const esqueleto = (
    <div role="status" aria-label="Carregando" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      <CartaoEsqueleto /><CartaoEsqueleto /><CartaoEsqueleto className="hidden sm:flex" />
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
      className="pb-24 md:pb-0 flex flex-col gap-4" style={tomVars("rosa")}>
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        {/* Walter, 04/12/2026: no computador o nome da tela já está na barra de cima; aqui só no celular. */}
        <div className="min-w-0">
          <TituloTela tom="rosa" icone={Video} titulo="Cria Prompter" className="md:hidden" />
          <p className="text-[0.8125rem] font-body text-muted-foreground mt-1 md:mt-0">
            Teleprompter com comando de voz: o texto segue a sua fala. Grave direto daqui.
          </p>
        </div>
        {/* Walter, 29/12/2026: o botão saía na cor do tema (verde escuro no
            aparelho dele) numa tela rosa. Agora é a cor cheia do Mundo CRIA,
            largura toda no celular. */}
        <button type="button" data-tour="prompter-novo" onClick={novoRoteiro}
          className="tom-forte h-11 w-full sm:w-auto shrink-0 rounded-full px-5 inline-flex items-center justify-center gap-1.5 text-[0.875rem] font-body font-extrabold transition-opacity hover:opacity-90">
          <Plus className="h-4 w-4" strokeWidth={2.6} /> Novo roteiro
        </button>
      </div>

      {pendente && (
        <div style={tomVars("laranja")} className="tom-claro rounded-[22px] p-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <p className="flex-1 text-[0.8125rem] font-body font-semibold leading-relaxed">
            Você saiu do Prompter com um vídeo gravado sem salvar ({tempoMMSS(pendente.seg)}, {pendente.mb.toFixed(1)} MB).
            Ele fica guardado só enquanto o app estiver aberto.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button className="h-11 flex-1 sm:flex-none" onClick={() => navigate(pendente.rota.startsWith("/app/prompter/gravar/") ? pendente.rota : (scripts[0] ? `/app/prompter/gravar/${scripts[0].id}` : pendente.rota))}>Abrir pra salvar</Button>
            <Button variant="outline" className="h-11 flex-1 sm:flex-none" onClick={() => void descartarPendente()}>Descartar</Button>
          </div>
        </div>
      )}

      {/* Abas: três colunas iguais numa linha só. Em 390px sobram 358px de
          largura; tirando os 2 vãos de 8px, cada aba fica com 114px, e o maior
          rótulo ("Pra gravar" + contador) ocupa perto de 100px. No print do
          Walter (29/12/2026) elas eram pílulas do tamanho do texto e a terceira
          caía pra linha de baixo. */}
      <div className="flex flex-col gap-2">
        <div data-tour="prompter-abas" role="tablist" aria-label="Seções do Prompter" className="grid grid-cols-3 gap-2">
          {ABAS.map((a) => (
            <button key={a.k} type="button" role="tab" aria-selected={aba === a.k} aria-label={`${a.nome}, ${a.n}`} onClick={() => setAba(a.k)}
              className={cn(segmento(aba === a.k), "inline-flex items-center justify-center gap-1.5")}>
              {a.k === "gravar" ? <Kanban className="hidden sm:block h-4 w-4 shrink-0" /> : a.k === "roteiros" ? <FolderOpen className="hidden sm:block h-4 w-4 shrink-0" /> : <Check className="hidden sm:block h-4 w-4 shrink-0" />}
              <span className="truncate sm:hidden">{a.curto}</span>
              <span className="truncate hidden sm:inline">{a.nome}</span>
              <span className={cn("shrink-0 min-w-[20px] h-5 px-1 rounded-full grid place-items-center text-[0.6875rem] tabular-nums",
                aba === a.k ? "bg-black/10" : "bg-background/70 dark:bg-white/10")}>{a.n > 99 ? "99+" : a.n}</span>
            </button>
          ))}
        </div>
        <p className="text-[0.8125rem] font-body text-muted-foreground">{ABAS.find((a) => a.k === aba)?.dica}</p>
      </div>

      {/* Pra gravar */}
      {aba === "gravar" && (
        (carregandoPosts || isLoading) && producing.length === 0 && filaRoteiros.length === 0 ? esqueleto
        : erroLista && producing.length === 0 ? caixaErro
        : producing.length === 0 && filaRoteiros.length === 0 ? (
          <CaixaVazia icone={Clapperboard} titulo="Nada pra gravar agora"
            texto="Roteiro novo que você cria aqui e post do Criando que chega em Produzindo aparecem nesta aba.">
            <Button className="h-11" onClick={novoRoteiro}><Plus className="h-4 w-4 mr-1.5" /> Novo roteiro</Button>
            <Button variant="outline" className="h-11" onClick={() => navigate("/app/criando")}>Abrir o Criando</Button>
          </CaixaVazia>
        ) : (
          <div data-tour="prompter-lista" className="flex flex-col gap-5">
            {producingOrdenados.com.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className={ROTULO}>Com data pra postar · o mais urgente primeiro</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {producingOrdenados.com.map((p) => cardDoPost(p))}
                </div>
              </section>
            )}
            {producingOrdenados.sem.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className={ROTULO}>Sem data marcada · mais novos primeiro</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {producingOrdenados.sem.map((p) => cardDoPost(p))}
                </div>
              </section>
            )}
            {filaRoteiros.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className={ROTULO}>Roteiros avulsos · mais novos primeiro</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filaRoteiros.map((r) => cardDoRoteiro(r, "fila"))}
                </div>
              </section>
            )}
          </div>
        )
      )}

      {/* Já gravados */}
      {aba === "gravados" && (
        (carregandoPosts || isLoading) && gravados.length === 0 && roteirosGravados.length === 0 ? esqueleto
        : erroLista && gravados.length === 0 ? caixaErro
        : gravados.length === 0 && roteirosGravados.length === 0 ? (
          <CaixaVazia icone={Check} titulo="Nada marcado como gravado ainda"
            texto={'Depois de gravar, toque em "Já gravei" no cartão. Post do Criando anda pra Pronto; roteiro avulso fica listado aqui.'} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {gravados.map((p) => cardDoPost(p, true))}
            {roteirosGravados.map((r) => cardDoRoteiro(r, "gravado"))}
          </div>
        )
      )}

      {/* Meus roteiros */}
      {aba === "roteiros" && (<>
      {/* Pastas: rolam de lado numa linha só (antes quebravam em várias). */}
      {foldersAvulsos.length > 0 && (
        <div data-tour="prompter-pastas" className="flex items-center gap-2 overflow-x-auto snap-x scroll-px-4 -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap pb-1">
          <button type="button" aria-pressed={curFolder === "all"} onClick={() => setCurFolder("all")}
            className={cn("shrink-0 snap-start h-11 rounded-full px-4 text-[0.8125rem] font-body font-bold transition-colors", curFolder === "all" ? "tom-forte" : "tom-claro")}>
            Todos
          </button>
          {foldersAvulsos.map((f) => (
            <div key={f} className={cn("shrink-0 snap-start flex items-center rounded-full transition-colors", curFolder === f ? "tom-forte" : "tom-claro")}>
              <button type="button" aria-pressed={curFolder === f} onClick={() => setCurFolder(f)} className="max-w-[180px] truncate pl-4 pr-1 h-11 text-[0.8125rem] font-body font-bold">
                {f}
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="h-11 w-9 grid place-items-center opacity-70 hover:opacity-100" aria-label={`Opções da pasta ${f}`}>
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onClick={() => setRenameFolder({ from: f, value: f })}>
                    <Pencil className="h-3.5 w-3.5 mr-2" /> Renomear pasta
                  </DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setConfirmDelFolder(f)}>
                    <Trash2 className="h-3.5 w-3.5 mr-2" /> Excluir pasta
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
        </div>
      )}
      <p className="text-[0.75rem] font-body text-muted-foreground inline-flex items-center gap-1.5">
        <FolderOpen className="h-3.5 w-3.5 shrink-0" /> A pasta você escolhe ao salvar o roteiro.
      </p>

      {isLoading ? esqueleto : erroLista ? caixaErro : roteirosVisiveis.length === 0 ? (
        <CaixaVazia icone={Clapperboard} titulo={curFolder === "all" ? "Nenhum roteiro aqui ainda" : `Nada na pasta "${curFolder}"`}
          texto="Crie um roteiro do zero, ou gere um na Cria IA ou no Cria Stories e mande pra cá. Depois é só tocar em Gravar e ler olhando pra câmera.">
          <Button className="h-11" onClick={novoRoteiro}><Plus className="h-4 w-4 mr-1.5" /> Criar o primeiro</Button>
        </CaixaVazia>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {roteirosVisiveis.map((s) => cardDoRoteiro(s, "biblioteca"))}
        </div>
      )}
      </>)}

      {/* Como funciona */}
      <div data-tour="prompter-voz" className="bg-card border border-border rounded-[22px] p-4">
        <div className="flex items-center gap-2 mb-2">
          <Mic className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-display font-bold text-foreground">Como usar na gravação</h2>
        </div>
        {/* 25/10/2026: o modo por voz voltou a seguir palavra por palavra, pela
            transcrição na nuvem (edge prompter-voz + vozNuvem.ts), que usa o
            mesmo microfone da gravação. Sem conexão, cai no modo por volume. */}
        <ul className="text-[0.8125rem] font-body text-muted-foreground leading-relaxed space-y-1.5">
          <li><span className="font-semibold text-foreground">Por voz:</span> o texto segue as suas palavras, inclusive gravando no iPhone. Pulou um trecho ou voltou pra repetir, ele acha. Sem internet, anda enquanto você fala e para quando você para.</li>
          <li><span className="font-semibold text-foreground">Rolagem:</span> anda sozinho na velocidade que você escolhe no − / + da lateral (em palavras por minuto).</li>
          <li><span className="font-semibold text-foreground">Toque no texto</span> pra pausar e continuar. As setas ← → pulam de cena num teclado ou controle Bluetooth.</li>
          <li>
            No roteiro: <span className="font-semibold text-foreground">**trecho**</span> destaca na cor da marca,{" "}
            <span className="font-semibold text-foreground">[pausa]</span> marca uma respirada, uma linha{" "}
            <span className="font-semibold text-foreground">Cena 2:</span> vira título de cena e uma linha{" "}
            <span className="font-semibold text-foreground">[close no rosto]</span> vira direção (aparece, mas não é pra ler).
          </li>
        </ul>
      </div>

      {/* Editor */}
      <Dialog open={editor.open} onOpenChange={(o) => { if (!o) void fecharEditor(); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">{editor.open && editor.id ? "Editar roteiro" : "Novo roteiro"}</DialogTitle>
          </DialogHeader>
          {editor.open && (
            <div className="space-y-3">
              <Input className="h-11 rounded-2xl"
                placeholder="Título do roteiro"
                value={editor.title}
                onChange={(e) => setEditor({ ...editor, title: e.target.value })}
              />
              <div>
                <Input className="h-11 rounded-2xl"
                  list="prompter-folders"
                  placeholder="Pasta (opcional) digite pra criar uma nova"
                  value={editor.folder}
                  onChange={(e) => setEditor({ ...editor, folder: e.target.value })}
                />
                <datalist id="prompter-folders">
                  {folders.map((f) => <option key={f} value={f} />)}
                </datalist>
              </div>
              <Textarea
                placeholder="Cole ou escreva seu roteiro aqui..."
                value={editor.script}
                onChange={(e) => setEditor({ ...editor, script: e.target.value })}
                className="min-h-[200px] rounded-2xl font-body text-[0.9375rem] leading-relaxed"
              />
              <p className="text-[0.75rem] font-body text-muted-foreground">
                {wordCount(editor.script)} palavras · ~{Math.max(1, Math.ceil(wordCount(editor.script) / 140))} min a 140 wpm ·
                Dica: <b>**destaque**</b> e <b>[pausa]</b>
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" className="h-11" onClick={() => void fecharEditor()}>Cancelar</Button>
            <Button className="h-11" onClick={salvar} disabled={saveMut.isPending}>
              {saveMut.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1.5" />}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Renomear pasta */}
      <Dialog open={!!renameFolder} onOpenChange={(o) => { if (!o) setRenameFolder(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display">Renomear pasta</DialogTitle>
          </DialogHeader>
          <Input
            value={renameFolder?.value ?? ""}
            onChange={(e) => renameFolder && setRenameFolder({ ...renameFolder, value: e.target.value })}
            placeholder="Nome da pasta"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameFolder(null)}>Cancelar</Button>
            <Button
              disabled={!renameFolder?.value.trim() || renameFolderMut.isPending}
              onClick={() => {
                if (!renameFolder) return;
                const to = renameFolder.value.trim();
                renameFolderMut.mutate({ from: renameFolder.from, to }, {
                  onSuccess: () => { if (curFolder === renameFolder.from) setCurFolder(to); setRenameFolder(null); },
                });
              }}
            >
              Renomear
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmar exclusão de pasta */}
      <AlertDialog open={!!confirmDelFolder} onOpenChange={(o) => { if (!o) setConfirmDelFolder(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Excluir a pasta "{confirmDelFolder}"?</AlertDialogTitle>
            <AlertDialogDescription>Os roteiros não são apagados: eles voltam pra "Todos".</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (confirmDelFolder) {
                  delFolderMut.mutate(confirmDelFolder);
                  if (curFolder === confirmDelFolder) setCurFolder("all");
                }
                setConfirmDelFolder(null);
              }}
            >
              Excluir pasta
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmar exclusão de roteiro */}
      <AlertDialog open={!!confirmDel} onOpenChange={(o) => { if (!o) setConfirmDel(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Excluir "{confirmDel?.title}"?</AlertDialogTitle>
            <AlertDialogDescription>O roteiro some da biblioteca. Isso não apaga vídeos já gravados.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (confirmDel) delMut.mutate(confirmDel.id); setConfirmDel(null); }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>
  );
}
