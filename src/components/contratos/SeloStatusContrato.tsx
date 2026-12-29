import { cn } from "@/lib/utils";
import { ROTULO_STATUS, type StatusContrato } from "@/lib/contratoModelos";

const COR: Record<StatusContrato, string> = {
  rascunho: "bg-muted text-muted-foreground",
  enviado: "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300",
  visto: "bg-sky-100 text-sky-900 dark:bg-sky-950/50 dark:text-sky-300",
  aceito: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
  recusado: "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300",
  cancelado: "bg-muted text-muted-foreground",
  expirado: "bg-muted text-muted-foreground",
};

/** Etiqueta do status do contrato, igual em todas as telas. */
export function SeloStatusContrato({ status, className }: { status: StatusContrato; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 font-body text-[0.6875rem] font-bold leading-none", COR[status] ?? COR.rascunho, className)}>
      {ROTULO_STATUS[status] ?? status}
    </span>
  );
}
