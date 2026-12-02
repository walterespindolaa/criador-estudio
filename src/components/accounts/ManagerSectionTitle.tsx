import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { FaixaModulo } from "@/components/visual/Criador";
import { tomDaRota, type Tom } from "@/lib/visualCriador";

/* Título de página da social mídia. Desde o visual criador (Walter, 01/12/2026,
   mockup aprovado) vira a faixa grande na cor da área (Aprovações em amarelo
   claro, Suas contas em areia...). Mesmo texto de antes. */
export function ManagerSectionTitle({ t, s, tom, children }: { t: string; s?: string; tom?: Tom; children?: ReactNode }) {
  const { pathname } = useLocation();
  const cor = tom ?? tomDaRota(pathname);
  return (
    <FaixaModulo tom={cor} claro={cor === "amarelo" || cor === "areia"} titulo={t} sub={s} className="mb-5 sm:mb-6">
      {children}
    </FaixaModulo>
  );
}
