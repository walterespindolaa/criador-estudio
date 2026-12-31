import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { CLIENTES_NO_GRATIS } from "@/lib/parceiroPro";

/* CLIENTE COM CADEADO (Walter, 31/12/2026: os excedentes "ficam com um
   cadeado"). Quem sai do Parceiro Pro com mais clientes do que o teto continua
   vendo todos na lista; os que passaram do teto não abrem nem editam, e aqui
   está a explicação de como destravar. Nada é apagado. Quem diz qual cliente
   está travado é o banco (RPC parceiro_pro_clientes_travados), e a edição
   também é barrada lá (gatilho trg_crm_clients_cadeado_pro). */
export function ClienteComCadeado({ nome, aoVoltar }: { nome?: string | null; aoVoltar?: () => void }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-[18px] bg-muted text-foreground">
        <Lock className="h-6 w-6" strokeWidth={2.2} />
      </span>
      <h2 className="mt-4 font-display text-[1.375rem] font-extrabold leading-tight text-foreground [text-wrap:balance]">
        {nome ? `${nome} está com cadeado` : "Este cliente está com cadeado"}
      </h2>
      <p className="mt-2 text-[0.9375rem] font-body leading-relaxed text-muted-foreground [text-wrap:pretty]">
        Sem o Parceiro Pro, ficam abertos os {CLIENTES_NO_GRATIS} clientes mais antigos. Os outros continuam guardados, do jeito que estavam, e abrem na hora quando você volta ao Pro.
      </p>
      <div className="mt-5 flex flex-col gap-2">
        <Link to="/socialmidia/parceiro-pro"
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-5 font-body text-[0.9375rem] font-extrabold text-primary-foreground">
          Ver o Parceiro Pro
        </Link>
        {aoVoltar && (
          <button type="button" onClick={aoVoltar}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-border bg-card px-5 font-body text-[0.875rem] font-bold text-foreground">
            Voltar pros clientes
          </button>
        )}
      </div>
    </div>
  );
}
