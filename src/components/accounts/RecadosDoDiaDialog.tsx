import { useState } from "react";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { diaPorExtenso } from "@/lib/agendaCliente";
import { cn } from "@/lib/utils";
import type { useRecadosDia } from "@/hooks/useRecadosDia";

/* O que o cliente deixou num dia (Gabriela, 14/12/2026): ler, responder e
   marcar como resolvido. A resposta aparece pra ele no mesmo dia do link. */
export function RecadosDoDiaDialog({ dia, onFechar, dados, podeEditar }: {
  dia: string | null; onFechar: () => void; dados: ReturnType<typeof useRecadosDia>; podeEditar: boolean;
}) {
  const [texto, setTexto] = useState("");
  const doDia = dados.recados.filter((r) => r.dia === dia);
  const fechar = () => { setTexto(""); onFechar(); };
  return (
    <Dialog open={!!dia} onOpenChange={(o) => { if (!o) fechar(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">{dia ? diaPorExtenso(dia) : ""}</DialogTitle>
          <DialogDescription>O que o cliente escreveu neste dia, pelo link.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {doDia.map((r) => (
            <li key={r.id} className={cn("rounded-2xl border border-border px-3.5 py-3", r.autor === "equipe" ? "bg-primary/5 ml-6" : "bg-card", r.resolvido_em && "opacity-60")}>
              <p className="text-[0.75rem] font-body font-bold text-muted-foreground">
                {r.autor === "equipe" ? "Sua equipe" : r.tipo === "pedido" ? "Pedido do cliente" : "Cliente"}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-sm font-body text-foreground">{r.texto}</p>
              {r.autor === "cliente" && podeEditar && (
                <button type="button" disabled={dados.resolver.isPending}
                  onClick={() => dados.resolver.mutate({ id: r.id, resolvido: !r.resolvido_em })}
                  className="mt-1.5 inline-flex min-h-[36px] items-center gap-1.5 text-[0.8125rem] font-body font-bold text-primary">
                  {r.resolvido_em ? <><RotateCcw className="h-3.5 w-3.5" /> Reabrir</> : <><Check className="h-3.5 w-3.5" /> Marcar como resolvido</>}
                </button>
              )}
            </li>
          ))}
        </ul>
        {podeEditar && (
          <div className="space-y-2">
            <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} rows={2} className="rounded-2xl"
              aria-label="Resposta pro cliente" placeholder="Responder pro cliente" />
            <Button className="w-full" disabled={!texto.trim() || dados.responder.isPending}
              onClick={() => { if (dia) dados.responder.mutate({ dia, texto: texto.trim() }, { onSuccess: () => setTexto("") }); }}>
              {dados.responder.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Enviar resposta
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
