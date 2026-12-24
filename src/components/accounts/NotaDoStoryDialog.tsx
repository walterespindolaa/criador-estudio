import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { LinkStory } from "@/components/accounts/LinksDoClienteStories";

/* NOTA DO STORY (Gabriela, 16/12/2026: "conseguir colocar uma observação tipo
   como se fosse uma nota ali no Stories, ou 'aqui vai o link do iFood', 'aqui
   vai tal coisa'"). Grava em posts.notes, o mesmo campo das Observações do
   editor: recado interno, o cliente não vê. Os links do cliente viram atalho
   pra escrever "Link do iFood aqui" com um toque. */
export function NotaDoStoryDialog({ story, links, onFechar, onSalvar }: {
  story: { id: string; title?: string | null; notes?: string | null } | null;
  links: LinkStory[];
  onFechar: () => void;
  onSalvar: (id: string, texto: string) => Promise<void>;
}) {
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (story) setTexto(story.notes ?? ""); }, [story]);

  const salvar = async () => {
    if (!story) return;
    setSalvando(true);
    try { await onSalvar(story.id, texto.trim()); onFechar(); }
    catch { toast.error("Não consegui salvar a nota. Tente de novo."); }
    finally { setSalvando(false); }
  };
  const inserir = (l: LinkStory) => setTexto((t) => (t.trim() ? `${t.trim()}\n` : "") + `Link do ${l.nome} aqui`);

  return (
    <Dialog open={!!story} onOpenChange={(o) => { if (!o && !salvando) onFechar(); }}>
      <DialogContent className="max-w-md w-[calc(100vw-1.5rem)] rounded-3xl">
        <DialogHeader className="text-left">
          <DialogTitle className="font-display">Nota do story</DialogTitle>
          <DialogDescription className="text-xs">{story?.title || "Story"}. Só você e a equipe veem, o cliente não.</DialogDescription>
        </DialogHeader>
        <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={500} autoFocus
          placeholder="Ex.: aqui vai o link do iFood" className="rounded-xl text-sm" aria-label="Nota do story" />
        {links.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {links.map((l) => (
              <button key={l.nome + l.url} type="button" onClick={() => inserir(l)}
                className="min-h-[36px] rounded-full border border-border px-3 text-[0.75rem] font-body font-bold hover:border-primary/40">
                + Link do {l.nome}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          {story?.notes?.trim() && (
            <Button type="button" variant="outline" className="h-11 rounded-xl" disabled={salvando} onClick={() => setTexto("")}>Apagar</Button>
          )}
          <Button type="button" className="h-11 flex-1 rounded-xl" disabled={salvando} onClick={() => void salvar()}>
            {salvando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar nota
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
