import { useEffect, useState } from "react";
import { COLLAB_STATUSES, COLLAB_STATUS_LABEL, useCollabs, type CollabStatus } from "@/hooks/useCollabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { cn } from "@/lib/utils";
import { FolhaOuJanela } from "./CollabAcoes";
import { STATUS_PILULA } from "./collabsVisual";

/* COLLAB EM 10 SEGUNDOS (Walter, 29/12/2026). A marca chamou no direct e a
   pessoa quer anotar antes de esquecer: o formulário completo tinha 8 campos e
   o do cachê virava "sem valor" quando se digitava "1.500,00". Aqui são três
   campos (só a marca é obrigatória) e a etapa já vem da coluna onde se tocou no
   "+". Entregáveis, briefing e orçamento ficam no contrato, que abre em seguida. */
export function CollabRapida({ aberta, onFechar, etapa, onCriada, onCompleta }: {
  aberta: boolean; onFechar: () => void; etapa: CollabStatus;
  onCriada: (id: string) => void;
  /** Abre o formulário completo no lugar deste. */
  onCompleta: () => void;
}) {
  const { createCollab } = useCollabs();
  const [marca, setMarca] = useState("");
  const [valor, setValor] = useState<number | null>(null);
  const [prazo, setPrazo] = useState("");
  const [onde, setOnde] = useState<CollabStatus>(etapa);

  useEffect(() => {
    if (!aberta) return;
    setMarca(""); setValor(null); setPrazo(""); setOnde(etapa);
  }, [aberta, etapa]);

  const salvar = () => {
    if (!marca.trim() || createCollab.isPending) return;
    createCollab.mutate({ brand: marca.trim(), value: valor, deadline: prazo || null, status: onde }, {
      onSuccess: (nova) => { onFechar(); onCriada(nova.id); },
    });
  };

  return (
    <FolhaOuJanela aberta={aberta} onFechar={onFechar} titulo="Nova collab">
      <form onSubmit={(e) => { e.preventDefault(); salvar(); }} className="space-y-3.5">
        <p className="pr-10 font-display text-[1.125rem] font-extrabold leading-tight text-foreground">Nova collab</p>
        <div>
          <Label htmlFor="collab-marca" className="text-[0.75rem] font-body text-muted-foreground">Marca</Label>
          {/* text-base: abaixo de 16px o iPhone dá zoom na tela ao focar o campo. */}
          <Input id="collab-marca" value={marca} onChange={(e) => setMarca(e.target.value)} placeholder="Ex.: Boticário"
            autoComplete="off" enterKeyHint="done" className="mt-1 h-12 rounded-xl text-base" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <Label htmlFor="collab-valor" className="text-[0.75rem] font-body text-muted-foreground">Cachê</Label>
            <div className="mt-1"><MoneyInput id="collab-valor" value={valor} onChange={setValor} className="h-12 text-base" /></div>
          </div>
          <div className="min-w-0">
            <Label htmlFor="collab-prazo" className="text-[0.75rem] font-body text-muted-foreground">Prazo</Label>
            <Input id="collab-prazo" type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} className="mt-1 h-12 w-full min-w-0 rounded-xl text-base" />
          </div>
        </div>
        <div>
          <p className="text-[0.75rem] font-body text-muted-foreground">Em que pé está</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {COLLAB_STATUSES.filter((s) => s !== "pago").map((s) => (
              <button key={s} type="button" onClick={() => setOnde(s)} aria-pressed={onde === s}
                className={cn("h-11 rounded-2xl border px-3.5 text-[0.8125rem] font-body font-extrabold text-[#1d1b18]",
                  onde === s ? "border-foreground" : "border-transparent opacity-70")}
                style={{ background: STATUS_PILULA[s] }}>
                {COLLAB_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" disabled={!marca.trim() || createCollab.isPending}
          className="h-12 w-full rounded-full bg-[#EB4918] text-[0.9375rem] font-body font-extrabold text-white disabled:opacity-50">
          {createCollab.isPending ? "Salvando..." : "Salvar e abrir o contrato"}
        </button>
        <button type="button" onClick={() => { onFechar(); onCompleta(); }}
          className="h-11 w-full rounded-full text-[0.8125rem] font-body font-bold text-muted-foreground hover:text-foreground">
          Preencher o formulário completo
        </button>
      </form>
    </FolhaOuJanela>
  );
}
