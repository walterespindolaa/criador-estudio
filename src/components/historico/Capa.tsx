import { useState } from "react";
import { ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { FORMAT_CHIP_SOFT_CLASS, formatColorVars } from "@/lib/format-colors";

/* CAPA DO POST NAS LISTAS (Walter, 29/12/2026: Histórico e Relatórios mais
   úteis). Proporção fixa 4:5 pra lista não pular enquanto as imagens chegam,
   carregamento preguiçoso (só baixa o que aparece na tela) e, sem imagem ou
   com link vencido do Instagram, um bloco na cor do formato no lugar. */
export function Capa({ src, formato, className }: { src: string | null | undefined; formato: string | null | undefined; className?: string }) {
  const [quebrou, setQuebrou] = useState(false);
  return (
    <span className={cn("relative block aspect-[4/5] shrink-0 overflow-hidden rounded-xl", FORMAT_CHIP_SOFT_CLASS, className)} style={formatColorVars(formato)}>
      {src && !quebrou ? (
        <img src={src} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" onError={() => setQuebrou(true)} />
      ) : (
        <span className="absolute inset-0 grid place-items-center"><ImageIcon className="h-5 w-5 opacity-70" strokeWidth={2} /></span>
      )}
    </span>
  );
}
