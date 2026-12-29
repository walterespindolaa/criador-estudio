import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bookmark, Plus, Loader2, Search, Play, Trash2, FolderInput, ExternalLink, PenLine, ScanSearch, Instagram, Music2, Linkedin, Youtube, Link2, ImageOff, RefreshCw, ChevronLeft, ChevronRight, ClipboardPaste, Lightbulb, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useSavedRefs, useSavedFolders, useAddSavedRef, useUpdateSavedRef, useDeleteSavedRef, useRefreshSavedCover, useRecoverMissingCovers, salvoChegando, type SavedRef } from "@/hooks/useSavedRefs";
import { useIdeas } from "@/hooks/useIdeas";
import { analiseDoSalvo, ideiaDoSalvo } from "@/components/ideas/ideiaDoSalvo";
import { primeiroLink } from "@/lib/compartilhadoNativo";
import { usePosts } from "@/hooks/usePosts";
import { confirmar, perguntar } from "@/components/shared/Confirm";
import { AnaliseLink } from "@/components/ideas/AnaliseLink";
import { formatoPelaRede } from "@/lib/volta";
import { ComoCompartilhar } from "@/components/ideas/ComoCompartilhar";

// Sentinelas do seletor de pasta (não colidem com nomes reais de pasta).
const FOLDER_NONE = "__none__";
const FOLDER_NEW = "__new__";

// Paginação: ~10 linhas por página. No desktop o grid tem 6 colunas,
// então 6 x 10 = 60 itens por página mantém a ideia de "10 linhas".
const PAGE_SIZE = 60;

export function SavedRefs({ initialUrl }: { initialUrl?: string }) {
  const navigate = useNavigate();
  const { data: refs = [], isLoading } = useSavedRefs();
  const folders = useSavedFolders();
  const add = useAddSavedRef();
  const upd = useUpdateSavedRef();
  const del = useDeleteSavedRef();
  const refreshCover = useRefreshSavedCover();
  const recoverCovers = useRecoverMissingCovers();
  const { createPost } = usePosts();
  const { createIdea } = useIdeas();
  const campoLink = useRef<HTMLInputElement>(null);
  // Salvos que já viraram ideia nesta visita (o botão vira "Na lista").
  const [viraram, setViraram] = useState<Set<string>>(new Set());

  // Salvos SEM capa (thumbnail vazio/null): só esses entram no lote.
  const missingCovers = useMemo(() => refs.filter((r) => !r.thumbnail_url).map((r) => ({ id: r.id, url: r.url })), [refs]);

  const [url, setUrl] = useState(initialUrl ?? "");
  // Seletor de pasta: valor do select (sentinela "sem pasta"/"nova pasta" ou nome existente)
  // + texto da pasta nova. O valor final vira o mesmo campo "folder" do save().
  const [folderSel, setFolderSel] = useState<string>(FOLDER_NONE);
  const [newFolder, setNewFolder] = useState("");
  const [search, setSearch] = useState("");
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  // Análise por link (Walter, 30/11/2026): abre no salvo, cada nível roda no toque.
  const [analisarId, setAnalisarId] = useState<string | null>(null);
  const analisando = refs.find((r) => r.id === analisarId) ?? null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return refs.filter((r) => {
      if (activeFolder && (r.folder ?? "") !== activeFolder) return false;
      if (!q) return true;
      return (r.author ?? "").toLowerCase().includes(q) || (r.caption ?? "").toLowerCase().includes(q) || (r.folder ?? "").toLowerCase().includes(q);
    });
  }, [refs, search, activeFolder]);

  // Paginação client-side sobre a lista JÁ filtrada (busca + pasta).
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  // Ao mudar busca/pasta (ou a lista encolher), volta pra página 1.
  useEffect(() => { setPage(1); }, [search, activeFolder]);
  // Segurança: se a página atual passou do total (ex.: itens excluídos), reajusta.
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);
  const paged = useMemo(() => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [filtered, page]);

  // Resolve a pasta escolhida: existente selecionada, nova digitada ou nenhuma.
  const resolveFolder = () => {
    if (folders.length === 0) return newFolder.trim();
    if (folderSel === FOLDER_NEW) return newFolder.trim();
    if (folderSel === FOLDER_NONE) return "";
    return folderSel;
  };

  /* LINK REPETIDO ABRE O QUE JÁ EXISTE (Walter, 29/12/2026): em vez de salvar
     duas vezes, mostra a análise do salvo que já estava lá. `abrir` fica falso
     quando o link chegou sozinho (compartilhar do Android), pra não abrir
     janela a cada recarregada. */
  const guardar = (link: string, abrir = true) => {
    const limpo = link.trim();
    if (!limpo) return;
    add.mutate({ url: limpo, folder: resolveFolder() || null }, {
      onSuccess: (r) => { setUrl(""); if (r.existente && abrir) setAnalisarId(r.id); },
    });
  };
  const save = () => guardar(url);

  /* COLAR LINK (29/12/2026): um toque lê a área de transferência e já salva.
     O iPhone pergunta "Permitir colar"; se a pessoa negar, ou o navegador não
     deixar ler, o campo ganha o foco pra ela colar do jeito de sempre. */
  const colar = async () => {
    let texto = "";
    try { texto = (await navigator.clipboard?.readText?.()) ?? ""; } catch { texto = ""; }
    const link = primeiroLink(texto);
    if (link) { guardar(link); return; }
    campoLink.current?.focus();
    toast(texto.trim() ? "O que está copiado não é um link. Cole o link aqui no campo." : "Segure no campo e toque em Colar.");
  };

  // Link que chegou pelo compartilhar do Android (?url= ou ?text=): salva sozinho, uma vez.
  const chegouSalvo = useRef(false);
  useEffect(() => {
    if (chegouSalvo.current || !initialUrl || !/^https?:\/\//i.test(initialUrl)) return;
    chegouSalvo.current = true;
    guardar(initialUrl, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl]);

  const virarIdeia = async (r: SavedRef) => {
    try {
      await createIdea.mutateAsync(ideiaDoSalvo(r));
      setViraram((v) => new Set(v).add(r.id));
      toast.success("Ideia guardada no seu banco.");
    } catch { toast.error("Não consegui guardar a ideia."); }
  };

  const move = async (r: SavedRef) => {
    setMenuId(null);
    const f = await perguntar({ titulo: "Mover para qual pasta?", valor: r.folder ?? "", placeholder: "Nome da pasta (vazio tira da pasta)", acao: "Mover" });
    if (f === null) return;
    upd.mutate({ id: r.id, patch: { folder: f.trim() || null } });
  };

  const criarPost = async (r: SavedRef) => {
    setMenuId(null);
    try {
      const title = (r.caption?.split("\n")[0] || `Post inspirado em @${r.author || "referência"}`).slice(0, 120);
      const post = await createPost.mutateAsync({
        title,
        // 07/12/2026: salvo do TikTok, LinkedIn e YouTube vira post na rede certa.
        platform: formatoPelaRede(r.platform).platform,
        format: r.platform === "instagram" || !["tiktok", "linkedin", "youtube"].includes(r.platform)
          ? (r.media_type === "video" ? "reels" : r.media_type === "carousel" ? "carrossel" : "foto")
          : formatoPelaRede(r.platform).format,
        status: "ideia",
        notes: `Referência salva: ${r.url}${r.caption ? `\n\nLegenda original:\n${r.caption.slice(0, 500)}` : ""}`,
      } as never);
      const newId = (post as { id?: string })?.id ?? null;
      upd.mutate({ id: r.id, patch: { status: "usado", used_post_id: newId } });
      toast.success("Post criado no Criando a partir do salvo.");
      navigate("/app/criando");
    } catch { toast.error("Não consegui criar o post."); }
  };

  return (
    <div className="space-y-4">
      {/* Adicionar */}
      <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Bookmark className="h-4 w-4 text-primary" />
          <p className="text-sm font-display font-bold text-foreground">Salvar um link</p>
        </div>
        <Button onClick={() => void colar()} disabled={add.isPending} className="h-11 w-full rounded-full">
          {add.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ClipboardPaste className="h-4 w-4 mr-2" />}
          Colar link
        </Button>
        <div className="flex gap-2">
          <Input ref={campoLink} type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done"
            aria-label="Link do post" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }}
            placeholder="ou digite o link aqui" className="h-11 flex-1" />
          <Button variant="outline" onClick={save} disabled={add.isPending || !url.trim()} className="h-11 shrink-0">
            <Plus className="h-4 w-4 mr-1.5" />
            Salvar
          </Button>
        </div>
        {/* Seletor de pasta: escolhe uma existente ou cria uma nova (opcional). */}
        <div className="flex flex-col sm:flex-row gap-2">
          {folders.length > 0 && (
            <Select value={folderSel} onValueChange={setFolderSel}>
              <SelectTrigger className="w-full sm:w-52 h-9">
                <span className="text-muted-foreground mr-1 text-xs shrink-0">Pasta:</span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={FOLDER_NONE}>Sem pasta</SelectItem>
                {folders.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                <SelectItem value={FOLDER_NEW}>+ Nova pasta…</SelectItem>
              </SelectContent>
            </Select>
          )}
          {(folders.length === 0 || folderSel === FOLDER_NEW) && (
            <Input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} placeholder="Pasta (ex.: Ganchos)" className="w-full sm:w-52 h-9" autoFocus={folders.length > 0 && folderSel === FOLDER_NEW} />
          )}
        </div>
        <p className="text-[0.75rem] font-body text-muted-foreground">Vale link do Instagram, TikTok, YouTube e LinkedIn. O Cria puxa a capa, lê o gancho e já deixa pronto pra virar ideia.</p>
        <ComoCompartilhar />
      </div>

      {/* Busca + pastas */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por @ ou palavra…" className="pl-9" />
        </div>
        {/* Recuperar capas faltantes EM LOTE: só aparece se houver salvos sem capa. */}
        {missingCovers.length > 0 && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => recoverCovers.recover(missingCovers)}
              disabled={recoverCovers.running}
            >
              {recoverCovers.running ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1.5" />}
              {recoverCovers.running
                ? `Recuperando capas… ${recoverCovers.progress.done} de ${recoverCovers.progress.total}`
                : `Recuperar capas faltantes (${missingCovers.length})`}
            </Button>
            {recoverCovers.running && (
              <button onClick={recoverCovers.cancel} className="text-[0.6875rem] font-body text-muted-foreground hover:text-foreground underline shrink-0">
                cancelar
              </button>
            )}
          </div>
        )}
        {folders.length > 0 && (
          <div className="flex gap-1.5 flex-wrap">
            <button onClick={() => setActiveFolder(null)} className={cn("px-3 h-8 rounded-full text-xs font-body border", !activeFolder ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground")}>Todas</button>
            {folders.map((f) => (
              <button key={f} onClick={() => setActiveFolder(activeFolder === f ? null : f)} className={cn("px-3 h-8 rounded-full text-xs font-body border", activeFolder === f ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground")}>{f}</button>
            ))}
          </div>
        )}
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="py-16 text-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" /></div>
      ) : filtered.length === 0 ? (
        <div className="border border-dashed border-border rounded-2xl py-14 text-center">
          <Bookmark className="h-7 w-7 text-muted-foreground/40 mx-auto mb-2" strokeWidth={1.5} />
          <p className="text-sm font-body text-foreground font-medium">{refs.length === 0 ? "Nenhum salvo ainda" : "Nada nesse filtro"}</p>
          <p className="text-xs font-body text-muted-foreground mt-1">{refs.length === 0 ? "Copie o link de um post e toque em Colar link." : "Tenta outra pasta ou busca."}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2">
            {paged.map((r) => (
              <SavedCard key={r.id} r={r} open={menuId === r.id} onToggleMenu={() => setMenuId(menuId === r.id ? null : r.id)}
                onOpen={() => window.open(r.url, "_blank", "noopener")}
                onCriar={() => criarPost(r)} onIdeia={() => void virarIdeia(r)} virouIdeia={viraram.has(r.id)} onAnalisar={() => { setMenuId(null); setAnalisarId(r.id); }} onMove={() => move(r)} onDelete={async () => { setMenuId(null); if (await confirmar({ titulo: "Excluir esta referência salva?", acao: "Excluir", destrutivo: true })) del.mutate(r.id); }}
                onRefreshCover={() => refreshCover.mutate({ id: r.id, url: r.url })}
                refreshing={refreshCover.isPending && refreshCover.variables?.id === r.id}
                loadingCover={salvoChegando(r)} />
            ))}
          </div>
          {/* Controles de página: só quando há mais de uma página. */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button variant="outline" size="sm" className="h-8 text-xs" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                <ChevronLeft className="h-3.5 w-3.5 mr-1" /> Anterior
              </Button>
              <span className="text-xs font-body text-muted-foreground">Página {page} de {totalPages}</span>
              <Button variant="outline" size="sm" className="h-8 text-xs" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                Próxima <ChevronRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
          )}
        </>
      )}
      {analisando && <AnaliseLink salvo={analisando} aoFechar={() => setAnalisarId(null)} />}
    </div>
  );
}

function SavedCard({ r, open, onToggleMenu, onOpen, onCriar, onIdeia, virouIdeia, onAnalisar, onMove, onDelete, onRefreshCover, refreshing, loadingCover }: {
  r: SavedRef; open: boolean; onToggleMenu: () => void; onOpen: () => void; onCriar: () => void; onIdeia: () => void; virouIdeia: boolean; onAnalisar: () => void; onMove: () => void; onDelete: () => void;
  onRefreshCover: () => void; refreshing: boolean; loadingCover: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  void open; void onToggleMenu; // o menu de toque longo saiu: todas as ações estão à vista no cartão
  const PlatIcon = r.platform === "tiktok" ? Music2 : r.platform === "linkedin" ? Linkedin : r.platform === "youtube" ? Youtube : r.platform === "instagram" ? Instagram : Link2;
  // Sem capa OU capa quebrou (URL de CDN expirada): mostra placeholder decente.
  const showPlaceholder = !r.thumbnail_url || imgFailed;
  const provisorio = r.id.startsWith("temp-");
  // O gancho da leitura rápida (29/12/2026): é o que a pessoa quer levar do post.
  const gancho = analiseDoSalvo(r)?.rapida?.gancho;
  const semCapa = showPlaceholder && !loadingCover;
  return (
    <div className={cn("relative rounded-xl border border-border bg-card overflow-hidden group", provisorio && "opacity-80")}>
      <div className="aspect-[4/5] bg-muted relative">
        <button onClick={onOpen} aria-label="Abrir o post original" className="absolute inset-0 block w-full text-left">
          {!showPlaceholder ? (
            <img src={r.thumbnail_url!} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" onError={() => setImgFailed(true)} />
          ) : loadingCover ? (
            // Capa vindo do servidor: a pessoa pode sair do app que ela chega do mesmo jeito.
            <div className="absolute inset-0 grid place-items-center bg-gradient-to-b from-muted to-muted/60 animate-pulse">
              <div className="flex flex-col items-center gap-1 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.5} />
                <span className="text-[0.6875rem] font-body">puxando a capa</span>
              </div>
            </div>
          ) : (
            <div className="absolute inset-0 grid place-items-center bg-gradient-to-b from-muted to-muted/60">
              <div className="flex flex-col items-center gap-1 text-muted-foreground/70">
                <PlatIcon className="h-7 w-7" strokeWidth={1.5} />
                <span className="text-[0.6875rem] font-body inline-flex items-center gap-1"><ImageOff className="h-3 w-3" /> sem capa</span>
              </div>
            </div>
          )}
          {r.media_type === "video" && (
            <span className="absolute top-1.5 left-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/45 text-white"><Play className="h-3 w-3" /></span>
          )}
          {r.status === "usado" && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-secondary/90 text-white text-[0.6875rem] font-bold px-1.5 py-0.5">usado</span>}
          <span className="absolute top-1.5 right-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/40 text-white"><PlatIcon className="h-2.5 w-2.5" /></span>
        </button>
        {/* Salvo que ficou sem capa: um botão à vista pra buscar de novo (29/12/2026). */}
        {semCapa && !provisorio && (
          <button onClick={onRefreshCover} disabled={refreshing}
            className="absolute inset-x-2 bottom-2 inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-border bg-card text-[0.75rem] font-body font-semibold text-foreground disabled:opacity-60">
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} /> Buscar capa de novo
          </button>
        )}
      </div>
      {/* Mobile (2 col): textos maiores pra ler; a partir de sm o grid aperta. */}
      <div className="p-2 sm:p-1.5">
        {r.author && <p className="text-xs sm:text-[0.6875rem] font-body font-semibold text-foreground truncate">@{r.author}</p>}
        {gancho
          ? <p className="text-[0.75rem] sm:text-[0.6875rem] font-body text-foreground line-clamp-3 mt-0.5 leading-snug"><b>Gancho:</b> {gancho}</p>
          : r.caption
            ? <p className="text-[0.6875rem] font-body text-muted-foreground line-clamp-2 mt-0.5 leading-snug">{r.caption}</p>
            : loadingCover && <p className="text-[0.6875rem] font-body text-muted-foreground mt-0.5">Lendo o post...</p>}
        {r.folder && <span className="inline-block mt-1 text-[0.6875rem] font-body px-1.5 py-0.5 rounded-full bg-primary/10 text-primary truncate max-w-full">{r.folder}</span>}
      </div>
      {/* Ações à vista. No celular os alvos têm 44px; no computador o grid aperta e eles encolhem. */}
      <div className="px-2 pb-2 sm:px-1.5 sm:pb-1.5 space-y-1.5 sm:space-y-1">
        <div className="grid grid-cols-1 gap-1.5 sm:gap-1">
          <Button size="sm" className="h-11 sm:h-8 text-xs sm:text-[0.6875rem] px-1" onClick={onIdeia} disabled={virouIdeia || provisorio}>
            {virouIdeia ? <><Check className="h-3.5 w-3.5 mr-1" /> No banco de ideias</> : <><Lightbulb className="h-3.5 w-3.5 mr-1" /> Virar ideia</>}
          </Button>
          <Button size="sm" variant="outline" className="h-11 sm:h-8 text-xs sm:text-[0.6875rem] px-1" onClick={onAnalisar} disabled={provisorio}>
            <ScanSearch className="h-3.5 w-3.5 mr-1" /> Ver análise
          </Button>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-1">
          <button onClick={onCriar} disabled={provisorio} title="Criar post" aria-label="Criar post" className="flex-1 h-11 sm:h-7 grid place-items-center rounded-md bg-muted/60 text-muted-foreground hover:text-foreground disabled:opacity-50"><PenLine className="h-4 w-4 sm:h-3.5 sm:w-3.5" /></button>
          <button onClick={onOpen} title="Abrir original" aria-label="Abrir original" className="flex-1 h-11 sm:h-7 grid place-items-center rounded-md bg-muted/60 text-muted-foreground hover:text-foreground"><ExternalLink className="h-4 w-4 sm:h-3.5 sm:w-3.5" /></button>
          <button onClick={onMove} disabled={provisorio} title="Mover de pasta" aria-label="Mover de pasta" className="flex-1 h-11 sm:h-7 grid place-items-center rounded-md bg-muted/60 text-muted-foreground hover:text-foreground disabled:opacity-50"><FolderInput className="h-4 w-4 sm:h-3.5 sm:w-3.5" /></button>
          <button onClick={onDelete} disabled={provisorio} title="Excluir" aria-label="Excluir" className="flex-1 h-11 sm:h-7 grid place-items-center rounded-md bg-muted/60 text-muted-foreground hover:text-destructive disabled:opacity-50"><Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" /></button>
        </div>
      </div>
    </div>
  );
}
