import { cn } from "@/lib/utils";

/* SELO PRO (Walter, 31/12/2026): aparece ao lado do nome do prestador que
   assina o Parceiro Pro, no perfil do Criakut, nos cartões da busca e onde a
   agência vê o parceiro. Quem diz quem é Pro é o banco (RPC parceiro_pro_ids):
   este componente só desenha.
   Preto e branco de propósito, pra não brigar com o selo laranja de Destaque
   que pode estar do lado. 11px é o piso de letra do projeto. */
export function SeloPro({ className }: { className?: string }) {
  return (
    <span
      title="Parceiro Pro"
      aria-label="Parceiro Pro"
      className={cn(
        "inline-flex shrink-0 items-center rounded-full bg-foreground px-2 py-0.5 align-middle text-[0.6875rem] font-body font-extrabold leading-none tracking-wide text-background",
        className,
      )}
    >
      PRO
    </span>
  );
}
