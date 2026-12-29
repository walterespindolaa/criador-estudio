import { useState } from "react";
import { PartyPopper } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { comemoracoesLigadas, ligarComemoracoes } from "@/lib/conquista";

/* LIGA E DESLIGA AS COMEMORAÇÕES (Walter, 29/12/2026). Vale pra este aparelho
   (fica no localStorage, como a memória das próprias comemorações): nada novo
   no banco. Desligado, não sai cartão, grão nem vibração. */
export function InterruptorComemoracoes() {
  const [ligado, setLigado] = useState(() => comemoracoesLigadas());
  return (
    <label className="flex min-h-[44px] items-center justify-between gap-4 rounded-xl border border-border px-4 py-3.5">
      <span className="flex items-start gap-3">
        <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-primary" strokeWidth={1.8} />
        <span>
          <span className="block font-body text-[15px] font-semibold text-foreground">Comemorar conquistas</span>
          <span className="block font-body text-[13px] text-muted-foreground">Um aviso curto quando você bate a meta, publica ou zera as tarefas do dia. Vale pra este aparelho.</span>
        </span>
      </span>
      <Switch checked={ligado} onCheckedChange={(v) => { ligarComemoracoes(v); setLigado(v); }} aria-label="Comemorar conquistas" />
    </label>
  );
}
