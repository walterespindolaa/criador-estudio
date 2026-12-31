import { lazy, Suspense } from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { ErroAoCarregar } from "@/components/shared/ErroAoCarregar";
import { useMeuParceiroPro } from "@/hooks/useParceiroPro";

/* LINK IN BIO DO PARCEIRO PRO (Walter, 31/12/2026).
   O Link in Bio é a tela do criador (/app/linkinbio), que o prestador não
   alcança: sem plano de criador ele é mandado de volta pra bancada. Aqui a
   MESMA tela abre dentro da casca do prestador, sem duplicar o editor. Sem
   BioAlvoProvider em volta, ele edita a página do próprio usuário.
   Só entra quem é Pro; quem não é vai pras vantagens do plano. A trava de
   verdade está no banco (gatilhos da migration 20270101000101): esta porta é
   só o caminho. */
const LinkInBio = lazy(() => import("@/pages/app/LinkInBio"));

const Carregando = () => (
  <div className="grid min-h-[40vh] place-items-center" aria-busy="true" aria-label="Carregando o Link in Bio">
    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
  </div>
);

export default function MinhaBio() {
  const q = useMeuParceiroPro();
  if (q.isLoading) return <Carregando />;
  if (q.isError) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-6 md:px-6">
        <ErroAoCarregar oQue="o seu plano" aoTentarDeNovo={() => void q.refetch()} tentando={q.isFetching} />
      </div>
    );
  }
  if (!q.data?.eh_pro) return <Navigate to="/socialmidia/parceiro-pro" replace />;
  return <Suspense fallback={<Carregando />}><LinkInBio /></Suspense>;
}
