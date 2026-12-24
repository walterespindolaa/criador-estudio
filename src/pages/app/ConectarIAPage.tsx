import { ConectarIA } from "@/components/conector/ConectarIA";

/* Página "Cria na sua IA" (Walter, 24/12/2026). Mesma tela nas duas cascas:
   /app/conectar-ia (criador) e /socialmidia/conectar-ia (social mídia, equipe
   e parceiro). O conteúdo também aparece dentro das Configurações. */
export default function ConectarIAPage() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 md:py-8">
      <p className="mb-2 text-xs font-bold tracking-[1.4px] text-muted-foreground">CRIA NA SUA IA</p>
      <ConectarIA />
    </div>
  );
}
