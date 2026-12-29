import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink, File as FileIcon, FolderOpen, Link2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDriveFolder, type DriveItem } from "@/hooks/useDriveFolder";
import { useUserLinks, type UserLink } from "@/hooks/useUserLinks";
import { cn } from "@/lib/utils";

/* Walter, 29/12/2026: este bloco saiu de dentro de src/pages/app/Arquivos.tsx
   sem mudar o que faz, só pra página caber na cabeça. Os botões de abrir e
   remover link passaram de 36 pra 44px. */

// ── LINKS ÚTEIS / DRIVE DO USUÁRIO FINAL ──
// Mesma ideia da aba "Links úteis" do gestor (ClienteHub): o criador salva os
// próprios links (rótulo + URL) e, pros que forem do Drive, a gente lista as
// pastas/arquivos daquela pasta. A diferença é o armazenamento: aqui os links
// são da CONTA do criador (profiles.useful_links), não de um cliente.

// Detecta se um link é de Drive (pelo rótulo ou pela URL).
function isDriveLink(l: UserLink) {
  return /drive/i.test(l.label) || /drive\.google|docs\.google/i.test(l.url);
}

function fmtDriveDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const DRIVE_PAGE_SIZE = 10;

// Editor de links (rótulo + URL): adicionar / listar / remover. Grava o array
// inteiro no jsonb do perfil, igual o gestor faz com useful_links.
function UserLinksEditor({
  rows,
  onSave,
}: {
  rows: UserLink[];
  onSave: (next: UserLink[]) => void;
}) {
  const [draft, setDraft] = useState<UserLink[]>(rows);
  const [novoLabel, setNovoLabel] = useState("");
  const [novoUrl, setNovoUrl] = useState("");

  // Adota o servidor quando os links mudam de fora (só salvamos no blur).
  useEffect(() => { setDraft(rows); }, [rows]);

  const adicionar = () => {
    const url = novoUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) { toast.error("A URL precisa começar com http:// ou https://"); return; }
    onSave([...draft, { label: novoLabel.trim() || "Link", url }]);
    setNovoLabel(""); setNovoUrl("");
  };

  const remover = (i: number) => onSave(draft.filter((_, idx) => idx !== i));
  const editar = (i: number, campo: keyof UserLink, valor: string) =>
    setDraft((prev) => prev.map((r, idx) => (idx === i ? { ...r, [campo]: valor } : r)));

  const salvarEdicao = () => {
    const bad = draft.find((r) => r.url && !/^https?:\/\//i.test(r.url));
    if (bad) { toast.error("A URL precisa começar com http:// ou https://"); return; }
    onSave(draft);
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-2.5">
        <Link2 className="h-4 w-4 text-muted-foreground" />
        <p className="text-xs font-body text-muted-foreground">Seus links (Drive, pastas, materiais…)</p>
      </div>

      {draft.length > 0 && (
        <div className="space-y-2 mb-3">
          {draft.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input value={r.label} onChange={(e) => editar(i, "label", e.target.value)} onBlur={salvarEdicao}
                placeholder="Rótulo (ex.: Drive - Fotos)" className="rounded-xl h-11 text-sm w-20 sm:w-40 shrink-0" />
              <Input value={r.url} onChange={(e) => editar(i, "url", e.target.value)} onBlur={salvarEdicao}
                placeholder="https://…" className="rounded-xl h-11 text-sm flex-1 min-w-0" />
              <a href={r.url} target="_blank" rel="noopener noreferrer" title="Abrir link" aria-label="Abrir link" className="w-11 h-11 rounded-xl border border-border grid place-items-center text-muted-foreground hover:text-primary shrink-0"><ExternalLink className="h-4 w-4" /></a>
              <button onClick={() => remover(i)} title="Remover" aria-label="Remover" className="w-11 h-11 rounded-xl border border-border grid place-items-center text-muted-foreground hover:text-destructive shrink-0"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        <Input value={novoLabel} onChange={(e) => setNovoLabel(e.target.value)} placeholder="Rótulo (ex.: Drive - Aprovados)" className="rounded-xl h-11 text-sm w-28 sm:w-40" />
        <Input value={novoUrl} onChange={(e) => setNovoUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && adicionar()} placeholder="https://drive.google.com/…" className="rounded-xl h-11 text-sm flex-1 min-w-[160px]" />
        <Button onClick={adicionar} disabled={!novoUrl.trim()} className="rounded-xl h-11 gap-1.5"><Plus className="h-4 w-4" /> Adicionar</Button>
      </div>
    </div>
  );
}

// Lista o conteúdo das pastas do Drive salvas nos links do usuário. Reaproveita
// useDriveFolder (edge drive-list), com paginação de 10 por página, pastas
// primeiro (a API já ordena), nome clicável abre no Drive em nova aba.
function UserDriveFolders({ links }: { links: UserLink[] }) {
  const drives = useMemo(() => (links ?? []).filter((l) => l?.url && isDriveLink(l)), [links]);
  const [sel, setSel] = useState(0);
  const [page, setPage] = useState(0);
  const activeDrive = drives[Math.min(sel, drives.length - 1)] ?? null;
  const { data, isLoading, isError, error, isFetching, refetch } = useDriveFolder(activeDrive?.url);

  // Trocar de pasta volta pra primeira página (a paginação é por pasta).
  useEffect(() => { setPage(0); }, [sel]);

  // Sem link de Drive salvo: estado vazio com instrução.
  if (drives.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-8 text-center">
        <FolderOpen className="h-8 w-8 mx-auto text-muted-foreground/60 mb-3" />
        <p className="text-sm font-body text-foreground font-medium">Nenhuma pasta do Drive nos seus links</p>
        <p className="text-xs text-muted-foreground font-body mt-1 max-w-md mx-auto">
          Cole um link da pasta do Google Drive no editor acima, com "Drive" no rótulo.
          A pasta precisa estar compartilhada como <strong>"qualquer pessoa com o link pode ver"</strong>.
        </p>
      </div>
    );
  }

  const items: DriveItem[] = data?.items ?? [];
  const rootUrl = data?.root_url ?? activeDrive?.url ?? "";
  const totalPages = Math.max(1, Math.ceil(items.length / DRIVE_PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = items.slice(safePage * DRIVE_PAGE_SIZE, safePage * DRIVE_PAGE_SIZE + DRIVE_PAGE_SIZE);

  return (
    <div className="space-y-4">
      {/* Barra: seletor (se houver mais de uma pasta), atualizar, abrir no Drive. */}
      <div className="flex flex-wrap items-center gap-2">
        {drives.length > 1 && (
          <select
            value={sel}
            onChange={(e) => setSel(Number(e.target.value))}
            aria-label="Escolher pasta do Drive"
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-body font-semibold cursor-pointer outline-none max-w-[60%]"
          >
            {drives.map((d, i) => <option key={i} value={i}>{d.label || d.url}</option>)}
          </select>
        )}
        <div className="flex-1" />
        <Button variant="outline" size="sm" className="rounded-xl gap-1.5" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Atualizar
        </Button>
        {rootUrl && (
          <Button size="sm" className="rounded-xl gap-1.5" onClick={() => window.open(rootUrl, "_blank", "noopener,noreferrer")}>
            <FolderOpen className="h-4 w-4" /> Abrir no Drive
          </Button>
        )}
      </div>

      {/* Loading: skeleton de linhas. */}
      {isLoading && (
        <div className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <div className="h-5 w-5 rounded bg-muted animate-pulse shrink-0" />
              <div className="h-4 rounded bg-muted animate-pulse flex-1 max-w-[40%]" />
              <div className="h-3 w-20 rounded bg-muted animate-pulse ml-auto" />
            </div>
          ))}
        </div>
      )}

      {/* Erro: mensagem amigável (pasta privada, chave ausente, etc.). */}
      {!isLoading && isError && (
        <div className="rounded-2xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/20 p-6 text-center">
          <p className="text-sm font-body text-amber-800 dark:text-amber-300 font-medium">
            {(error as Error)?.message || "Não foi possível listar a pasta do Drive."}
          </p>
          <Button variant="outline" size="sm" className="rounded-xl gap-1.5 mt-3" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" /> Tentar de novo
          </Button>
        </div>
      )}

      {/* Vazia. */}
      {!isLoading && !isError && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm font-body text-muted-foreground">Esta pasta está vazia.</p>
        </div>
      )}

      {/* Listagem: pastas primeiro, nome clicável abre no Drive. Máx 10 por página. */}
      {!isLoading && !isError && items.length > 0 && (
        <>
          <div className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
            {pageItems.map((it) => (
              <a
                key={it.id}
                href={it.webViewLink ?? rootUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-4 py-3 hover:bg-muted transition-colors"
              >
                {it.isFolder
                  ? <FolderOpen className="h-5 w-5 text-primary shrink-0" />
                  : <FileIcon className="h-5 w-5 text-muted-foreground shrink-0" />}
                <span className="text-[0.8125rem] font-body text-foreground truncate flex-1 min-w-0">{it.name}</span>
                {it.modifiedTime && (
                  <span className="text-[0.6875rem] font-body text-muted-foreground shrink-0 hidden sm:inline">{fmtDriveDate(it.modifiedTime)}</span>
                )}
                <ExternalLink className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </a>
            ))}
          </div>

          {/* Paginação: só quando passa de 10 itens. Botões recuar/avançar (‹ ›). */}
          {items.length > DRIVE_PAGE_SIZE && (
            <div className="flex items-center justify-center gap-3 pt-1">
              <Button variant="outline" size="sm" className="rounded-xl h-8 w-8 p-0" aria-label="Página anterior"
                onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={safePage === 0}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-[0.75rem] font-body text-muted-foreground tabular-nums">
                Página {safePage + 1} de {totalPages}
              </span>
              <Button variant="outline" size="sm" className="rounded-xl h-8 w-8 p-0" aria-label="Próxima página"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={safePage >= totalPages - 1}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* LINKS ÚTEIS E PASTAS DO DRIVE (Walter, 06/11/2026, mockup aprovado): saem da
   primeira tela e viram duas pastas recolhidas embaixo da gaveta, com o número
   de itens na etiqueta. Abrir mostra o editor e a listagem de sempre. */
function PastaRecolhivel({ titulo, resumo, cor, aberta, onToggle, children }: {
  titulo: string; resumo: string; cor: string; aberta: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <div className="relative pt-3 min-w-0">
      <span aria-hidden className="absolute left-4 top-0 h-4 w-24 rounded-t-lg border border-b-0 border-border" style={{ background: cor }} />
      <div className="relative rounded-xl border border-border overflow-hidden" style={{ background: cor }}>
        <button type="button" onClick={onToggle} aria-expanded={aberta}
          className="w-full flex items-center gap-3 px-4 py-3 text-left text-[#1d1b18]">
          <span className="min-w-0 flex-1">
            <span className="block font-display font-extrabold text-[0.9375rem] leading-tight">{titulo}</span>
            <span className="block text-[0.71875rem] font-body text-[#1d1b18]/70">{resumo}</span>
          </span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", aberta && "rotate-180")} />
        </button>
        {aberta && <div className="bg-card border-t border-border p-3 sm:p-4 text-foreground">{children}</div>}
      </div>
    </div>
  );
}

export function LinksEDrive() {
  const { links, save } = useUserLinks();
  const [abertaLinks, setAbertaLinks] = useState(false);
  const [abertaDrive, setAbertaDrive] = useState(false);
  const drives = (links ?? []).filter((l) => l?.url && isDriveLink(l));
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
      <PastaRecolhivel titulo="Links úteis" cor="#F6DFA0" aberta={abertaLinks} onToggle={() => setAbertaLinks((v) => !v)}
        resumo={links.length ? `${links.length} ${links.length === 1 ? "link" : "links"} · toque pra abrir` : "nenhum ainda · toque pra adicionar"}>
        <UserLinksEditor rows={links} onSave={(next) => save.mutate(next)} />
      </PastaRecolhivel>
      <PastaRecolhivel titulo="Pastas do Google Drive" cor="#D7E3FF" aberta={abertaDrive} onToggle={() => setAbertaDrive((v) => !v)}
        resumo={drives.length ? `${drives.length} ${drives.length === 1 ? "pasta" : "pastas"} · toque pra abrir` : "nenhuma ainda · cole o link de uma pasta em Links úteis"}>
        <UserDriveFolders links={links} />
      </PastaRecolhivel>
    </div>
  );
}
