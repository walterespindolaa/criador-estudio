import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Link2, Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { copiarTexto } from "@/components/shared/PublicarDialog";

/* ═══════════════════════════════════════════════════════════════════════════
   LINKS DO CLIENTE NA SEMANA DE STORIES (Gabriela, 16/12/2026)

   "deixar salvo esses links úteis dos clientes, mas não na parte de Links
   úteis: na parte onde eu tenho a visualização de todos os stories da semana
   e consigo ver quais links eu tenho, iFood, WhatsApp etc. Pode ser de uma
   maneira bem simples."
   Uma faixa de chips: toque copia o link (é o que ela cola na figurinha de
   link do Instagram). Cadastra uma vez por cliente, em external_clients.
   links_stories, separado dos Links úteis da ficha (Drive e materiais).
   ═══════════════════════════════════════════════════════════════════════════ */

// types.ts é travado: coluna nova passa por este cast, como em useParceiro.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sbFrom = (t: string) => (supabase as any).from(t);

export type LinkStory = { nome: string; url: string };

const chave = (clientId: string) => ["links-stories", clientId];

export function useLinksDoCliente(clientId: string | null | undefined) {
  return useQuery({
    queryKey: chave(clientId ?? ""),
    enabled: !!clientId,
    staleTime: 60_000,
    queryFn: async (): Promise<LinkStory[]> => {
      const { data, error } = await sbFrom("external_clients").select("links_stories").eq("id", clientId!).maybeSingle();
      // Sem a coluna (migration não rodou) a faixa só fica vazia.
      if (error) return [];
      const lista = (data as { links_stories?: unknown } | null)?.links_stories;
      return Array.isArray(lista) ? (lista as LinkStory[]).filter((l) => l && typeof l.url === "string") : [];
    },
  });
}

// "wa.me/55..." vira https://wa.me/55...: é assim que ela costuma colar.
const comProtocolo = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);
const linkValido = (u: string) => /^(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(u.trim());

export function LinksDoClienteStories({ clientId, podeEditar }: { clientId: string; podeEditar: boolean }) {
  const qc = useQueryClient();
  const { data: links = [] } = useLinksDoCliente(clientId);
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState("");
  const [url, setUrl] = useState("");

  const salvar = useMutation({
    mutationFn: async (nova: LinkStory[]) => {
      const { error } = await sbFrom("external_clients").update({ links_stories: nova }).eq("id", clientId);
      if (error) throw error;
      return nova;
    },
    onSuccess: (nova) => qc.setQueryData(chave(clientId), nova),
    onError: () => toast.error("Não consegui salvar o link. Tente de novo."),
  });

  const copiar = async (l: LinkStory) => {
    const ok = await copiarTexto(l.url);
    if (ok) toast.success(`Link do ${l.nome} copiado.`); else toast.error("Não consegui copiar. Segure no link pra copiar.");
  };

  const adicionar = () => {
    const n = nome.trim(); const u = url.trim();
    if (!n || !linkValido(u)) return;
    salvar.mutate([...links, { nome: n.slice(0, 30), url: comProtocolo(u).slice(0, 500) }], { onSuccess: () => { setNome(""); setUrl(""); } });
  };

  if (!links.length && !podeEditar) return null;

  return (
    <div className="flex items-center gap-1.5">
      <span className="shrink-0 text-[0.6875rem] font-body font-bold uppercase tracking-wide text-muted-foreground">Links</span>
      <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5">
        {links.map((l) => (
          <button key={l.nome + l.url} type="button" onClick={() => void copiar(l)} title={`Copiar ${l.url}`}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-[0.75rem] font-body font-bold text-foreground hover:border-primary/40">
            <Copy className="h-3.5 w-3.5 text-muted-foreground" /> {l.nome}
          </button>
        ))}
        {podeEditar && (
          <button type="button" onClick={() => setEditando(true)}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border border-dashed border-border px-3 text-[0.75rem] font-body font-bold text-muted-foreground hover:border-primary/40 hover:text-foreground">
            {links.length ? <><Pencil className="h-3.5 w-3.5" /> Editar</> : <><Plus className="h-3.5 w-3.5" /> iFood, WhatsApp, site...</>}
          </button>
        )}
      </div>

      <Dialog open={editando} onOpenChange={setEditando}>
        <DialogContent className="max-w-md w-[calc(100vw-1.5rem)] rounded-3xl">
          <DialogHeader className="text-left">
            <DialogTitle className="font-display">Links do cliente</DialogTitle>
            <DialogDescription className="text-xs">Ficam no topo da semana de stories. Um toque copia, pra colar na figurinha de link.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {links.map((l, i) => (
              <div key={l.nome + l.url} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2">
                <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.8125rem] font-body font-bold">{l.nome}</span>
                  <span className="block truncate text-[0.6875rem] font-body text-muted-foreground">{l.url}</span>
                </span>
                <button type="button" aria-label={`Tirar ${l.nome}`} disabled={salvar.isPending}
                  onClick={() => salvar.mutate(links.filter((_, j) => j !== i))}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div className="space-y-2 rounded-xl bg-muted/50 p-3">
              <Input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={30} placeholder="Nome (ex.: iFood)" className="h-10 rounded-xl" aria-label="Nome do link" />
              <Input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); adicionar(); } }}
                inputMode="url" placeholder="Endereço (ex.: wa.me/5547...)" className="h-10 rounded-xl" aria-label="Endereço do link" />
              {url.trim() && !linkValido(url) && <p className="text-[0.6875rem] font-body text-destructive">Isso não parece um endereço.</p>}
              <Button type="button" className="h-10 w-full rounded-xl" disabled={!nome.trim() || !linkValido(url) || salvar.isPending} onClick={adicionar}>
                <Plus className="mr-1.5 h-4 w-4" /> Adicionar link
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
