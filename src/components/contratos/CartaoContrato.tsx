/* O CARTÃO DO CONTRATO DENTRO DE OUTRA TELA (Walter, 29/12/2026).
   É a única porta de entrada do contrato no card da peça e na conversa do
   Criakut: mostra em que pé está e abre o popup certo. Quem usa são
   ContratoDaDemanda e ContratoDaProposta. */
import { useState } from "react";
import { AlertTriangle, ChevronRight, FileSignature } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ContratoAbertoDialog } from "@/components/contratos/ContratoAbertoDialog";
import { ContratoPrestadorDialog, type ContextoDoContrato } from "@/components/contratos/ContratoPrestadorDialog";
import { SeloStatusContrato } from "@/components/contratos/SeloStatusContrato";
import { useContrato } from "@/hooks/useContratos";
import { fraseDasRodadas, O_QUE_CONTA_COMO_RODADA, type SituacaoRodadas, type StatusContrato } from "@/lib/contratoModelos";

export type ContratoNoCartao = {
  id: string;
  status: StatusContrato;
  eu_sou: "emissor" | "contraparte" | "equipe" | "publico";
  posso_responder: boolean;
};

export function CartaoContrato({ contrato, contexto, rodadas, carregando, compacto, className }: {
  contrato: ContratoNoCartao | null;
  /** Como montar um contrato novo a partir desta tela. null = não dá pra criar daqui. */
  contexto: ContextoDoContrato | null;
  /** Situação das rodadas de ajuste da peça, quando há contrato aceito. */
  rodadas?: SituacaoRodadas | null;
  carregando?: boolean;
  /** Faixa fina (conversa do Criakut) em vez de cartão. */
  compacto?: boolean;
  className?: string;
}) {
  const [criando, setCriando] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [rascunhoId, setRascunhoId] = useState<string | null>(null);
  const rascunho = useContrato(rascunhoId);

  if (carregando) return null;
  // Contrato recusado, cancelado ou expirado libera um novo.
  const vivo = contrato && ["rascunho", "enviado", "visto", "aceito"].includes(contrato.status) ? contrato : null;
  if (!vivo && !contexto) return null;

  const pedeResposta = !!vivo?.posso_responder;
  const meuRascunho = vivo?.status === "rascunho" && vivo.eu_sou === "emissor";

  const titulo = !vivo ? "Fechar por escrito"
    : pedeResposta ? "Contrato pra você aceitar"
    : meuRascunho ? "Contrato em rascunho"
    : vivo.status === "aceito" ? "Contrato aceito"
    : "Contrato enviado";
  const apoio = !vivo ? "Prazo, valor e rodadas de ajuste num contrato curto, com aceite dos dois lados."
    : pedeResposta ? "Leia e aceite com seu nome e documento."
    : meuRascunho ? "Falta assinar e enviar."
    : vivo.status === "aceito" ? (rodadas ? fraseDasRodadas(rodadas) : "Vale o que está no contrato.")
    : "Aguardando o aceite da outra parte.";
  const acao = !vivo ? "Montar contrato" : pedeResposta ? "Ler e aceitar" : meuRascunho ? "Continuar" : "Ver";

  const abrir = () => {
    if (!vivo) { setCriando(true); return; }
    if (meuRascunho && contexto) { setRascunhoId(vivo.id); return; }
    setAberto(vivo.id);
  };

  const extra = !!rodadas && vivo?.status === "aceito" && (rodadas.extras > 0 || rodadas.proximoEhExtra);

  return (
    <>
      <div className={cn(
        compacto ? "flex items-center gap-2 border-t border-border bg-card px-3 py-2"
          : "flex items-center gap-3 rounded-[22px] border border-border bg-card p-4",
        pedeResposta && "border-primary/60 bg-primary/5",
        className,
      )}>
        <span className={cn("grid shrink-0 place-items-center rounded-xl", compacto ? "h-9 w-9" : "h-11 w-11",
          extra ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300" : "bg-primary/10 text-primary")}>
          {extra ? <AlertTriangle className="h-5 w-5" /> : <FileSignature className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 font-display text-sm font-bold leading-tight text-foreground">
            {titulo}
            {vivo && !pedeResposta && vivo.status !== "aceito" && <SeloStatusContrato status={vivo.status} />}
            {rodadas && rodadas.extras > 0 && vivo?.status === "aceito" && (
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-1 text-[0.6875rem] font-bold leading-none text-amber-900 dark:bg-amber-950/50 dark:text-amber-300">
                Ajuste extra
              </span>
            )}
          </p>
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{apoio}</p>
          {/* Walter, 31/12/2026: onde o contador aparece, uma linha diz o que conta. */}
          {!compacto && rodadas && vivo?.status === "aceito" && (
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{O_QUE_CONTA_COMO_RODADA}</p>
          )}
        </div>
        <Button size="sm" variant={pedeResposta || !vivo ? "default" : "outline"} className="h-11 shrink-0 rounded-xl px-3" onClick={abrir}>
          {acao}<ChevronRight className="ml-0.5 h-4 w-4" />
        </Button>
      </div>

      {contexto && (
        <ContratoPrestadorDialog
          aberto={criando || (!!rascunhoId && !!rascunho.data)}
          aoFechar={() => { setCriando(false); setRascunhoId(null); }}
          contexto={contexto}
          rascunho={rascunhoId ? rascunho.data ?? null : null}
        />
      )}
      <ContratoAbertoDialog id={aberto} aoFechar={() => setAberto(null)} />
    </>
  );
}
