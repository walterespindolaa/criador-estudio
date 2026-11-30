/* CAIXA SEM O MÓDULO ATIVO, PRA QUEM JÁ TEM CLIENTE COM MENSALIDADE
   (Walter, 30/11/2026; mockup aprovado). Antes, no 8º dia do teste, o Caixa
   virava um cartão genérico de "módulo não está ativo" e a pessoa não via o
   que estava perdendo. Agora ela vê os próprios clientes e o que cada um paga;
   só o que sobra fica escondido, com o preço do lado.
   O valor borrado é um texto de enfeite, não o número de verdade: assim nada
   do módulo pago vai pra tela de quem não assinou. */
import { useState } from "react";
import { useCrmClients } from "@/hooks/useCrm";
import type { ModuleWithStatus } from "@/hooks/useModules";
import { useManagerOutlet } from "@/components/accounts/managerOutlet";
import { ModuleGate } from "@/components/accounts/ModuleGate";
import { QuantoSobraDialog } from "@/components/accounts/QuantoSobra";
import { clienteInativo } from "@/lib/cliente-status";
import { brlCentavos } from "@/lib/money";
import { reaisCurto } from "@/lib/quantoSobra";

const CORES = ["#0061EE", "#FF77B9", "#EA4918", "#01A652", "#FFCF03"];

export function CaixaTrancado({ mod }: { mod: ModuleWithStatus }) {
  const { data: clientes = [], isLoading } = useCrmClients();
  const { openModule } = useManagerOutlet();
  const [conta, setConta] = useState(false);
  const lista = clientes.filter((c) => !clienteInativo(c) && Number(c.monthly_value) > 0);

  if (isLoading) return <div className="h-40 rounded-2xl bg-muted animate-pulse" />;
  // Sem cliente com mensalidade não há número pra esconder: vale o cartão padrão.
  if (lista.length === 0) return <ModuleGate code={mod.code}>{null}</ModuleGate>;

  const total = lista.reduce((s, c) => s + Number(c.monthly_value), 0);
  return (
    <div className="mx-auto w-full max-w-[460px]">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-[1.375rem] font-extrabold text-foreground">{mod.name}</h1>
        <span className="rounded-full bg-primary px-3 py-[5px] font-body text-[0.71875rem] font-extrabold uppercase tracking-[.06em] text-primary-foreground">Módulo não ativo</span>
      </div>

      <p className="mt-5 font-body text-[1rem] text-foreground/80">Neste mês sobram</p>
      <p aria-hidden className="mt-1 select-none font-display text-[3.5rem] font-extrabold leading-none text-foreground blur-[10px]">R$ 0.000</p>
      <p className="mt-2 font-body text-[0.875rem] text-foreground/70">
        de {reaisCurto(total)} que {lista.length === 1 ? "entra do seu cliente" : `entram dos seus ${lista.length} clientes`}
      </p>

      <ul className="mt-4 rounded-[20px] border-2 border-foreground bg-card px-4">
        {lista.slice(0, 6).map((c, i) => {
          const nome = c.display_name || c.name;
          return (
            <li key={c.id} className="flex items-center gap-3 border-b border-dashed border-foreground/20 py-3 last:border-0">
              <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-foreground font-display font-extrabold text-white" style={{ background: CORES[i % CORES.length], color: CORES[i % CORES.length] === "#FFCF03" ? "#0A0A0A" : undefined }}>
                {nome.trim().charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-body text-[0.9375rem] font-extrabold text-foreground">{nome}</span>
                <span className="block font-body text-[0.8125rem] text-muted-foreground">paga {reaisCurto(Number(c.monthly_value))}</span>
              </span>
              <span aria-hidden className="select-none font-display text-[1.25rem] font-extrabold text-foreground blur-[7px]">R$ 000</span>
              <span className="sr-only">Quanto sobra: disponível com o módulo ativo</span>
            </li>
          );
        })}
      </ul>
      {lista.length > 6 && <p className="mt-2 text-center font-body text-[0.8125rem] text-muted-foreground">e mais {lista.length - 6}</p>}

      <h2 className="mt-6 font-display text-[1.625rem] font-extrabold leading-[1.1] text-foreground">Seus números continuam aqui.</h2>
      <p className="mt-2 font-body text-[0.9375rem] leading-snug text-foreground/75">
        Clientes e lançamentos ficam guardados. Pra ver quanto sobra de cada um:
      </p>
      <button
        type="button" onClick={() => openModule(mod)}
        className="mt-5 flex min-h-[54px] w-full items-center justify-center rounded-full border-2 border-foreground bg-primary px-4 py-2 text-center font-display text-[1.125rem] font-bold leading-tight text-primary-foreground shadow-[4px_4px_0_hsl(var(--foreground))] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_hsl(var(--foreground))]"
      >
        Assinar o Caixa · {brlCentavos(mod.price_cents)} por mês
      </button>
      <button type="button" onClick={() => setConta(true)} className="mx-auto mt-3 flex h-11 items-center font-body text-[0.9375rem] text-muted-foreground underline underline-offset-4">
        Fazer a conta de um cliente
      </button>
      <QuantoSobraDialog open={conta} onOpenChange={setConta} />
    </div>
  );
}
