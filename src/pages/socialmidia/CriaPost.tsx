import { useEffect } from "react";
import { Link, useParams, useNavigate, useLocation } from "react-router-dom";
import { Contact, Users } from "lucide-react";
import { ModuleGate } from "@/components/accounts/ModuleGate";
import { ModuleHero, type SubTab } from "@/components/brand/ModuleHero";
import { ManagerCalendar } from "@/components/accounts/ManagerCalendar";
import { ExternalApprovalsPanel } from "@/components/accounts/ExternalApprovalsPanel";
import { PublicacoesBoard } from "@/components/accounts/PublicacoesBoard";
import { QuickReportCard } from "@/components/accounts/QuickReportCard";
import { LinksEnviados } from "@/components/accounts/LinksEnviados";
import { Button } from "@/components/ui/button";
import { useMeusParceiros } from "@/hooks/useParceiro";

// O Cria Post virou o painel de APROVAÇÕES por link. A lista de clientes que morava
// aqui foi consolidada em /socialmidia/clientes (hub único): clicar em qualquer post
// abre o cliente lá. Assim não existem mais duas listas de clientes concorrentes.
//
// "COM PARCEIROS" SAIU DAQUI (Walter, 28/09/2026): a produção com designers e
// editores foi pra Equipe, que é onde se pensa em gente. O endereço antigo
// continua valendo (avisos antigos no sino apontam pra ele): redireciona pra
// Equipe > Produção levando o ?post= junto.
export default function CriaPost() {
  const { tab } = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const { search } = useLocation();
  const { data: parceiros = [] } = useMeusParceiros();
  const ativa = tab === "publicacoes" ? "publicacoes" : tab === "links" ? "links" : tab === "quadro" ? "quadro" : "calendario";

  /* APROVAÇÕES NUM LUGAR SÓ (Walter, 29/11/2026; plano do Cria completo, fase 3).
     A aba Aprovações daqui era uma segunda lista, ao lado da central. Agora o
     endereço antigo (avisos do sino, atalhos) leva pra central /socialmidia/aprovacoes,
     e /criapost sem aba cai no Calendário geral. */
  useEffect(() => {
    if (tab === "parceiros") navigate(`/socialmidia/equipe/producao${search}`, { replace: true });
    else if (tab === "aprovacoes") navigate(`/socialmidia/aprovacoes${search}`, { replace: true });
    else if (!tab) navigate("/socialmidia/criapost/calendario", { replace: true });
  }, [tab, navigate, search]);

  // Aba = rota. Dá pra favoritar o calendário geral e o "voltar" funciona.
  // Aprovações vai por último (29/11/2026): é a única que sai do módulo, pra central.
  const tabs: SubTab[] = [
    { to: "/socialmidia/criapost/calendario", label: "Calendário geral" },
    // Quadro (Gabriela, 03/12/2026: "eu tinha um lugar que via o que tava em
    // aprovação, aprovado e postado"). Tinha saído em 29/11, quando a aba
    // Aprovações passou a levar pra central; a central só mostra pendência.
    { to: "/socialmidia/criapost/quadro", label: "Quadro" },
    // Publicações (Walter, 28/10/2026): o que sai hoje, o que sai sozinho, o
    // que precisa de conferência e o que já saiu, de todos os clientes.
    { to: "/socialmidia/criapost/publicacoes", label: "Agendamentos" },
    // Links enviados (Walter, 12/11/2026): todos os links mandados pros
    // clientes num lugar só, com copiar e desligar.
    { to: "/socialmidia/criapost/links", label: "Links enviados" },
    { to: "/socialmidia/aprovacoes", label: "Aprovações" },
  ];


  return (
    <ModuleGate code="aprovapost_externo" nivelCode="cria_post">
      <ModuleHero
        title="Cria Post"
        subtitle="O calendário, os agendamentos e os links de todos os clientes. Pra criar e editar posts, abra o cliente."
        color="laranja"
        tabs={tabs}
        actions={
          <>
            {/* Atalho pra quem ainda procura a produção aqui. */}
            {parceiros.length > 0 && (
              <Button variant="outline" size="sm" className="bg-background/70" asChild>
                <Link to="/socialmidia/equipe/producao"><Users className="h-4 w-4 mr-1.5" /> Com parceiros</Link>
              </Button>
            )}
            <Button variant="outline" size="sm" className="bg-background/70" asChild>
              <Link to="/socialmidia/clientes"><Contact className="h-4 w-4 mr-1.5" /> Ver clientes</Link>
            </Button>
          </>
        }
      />

      {ativa === "publicacoes" ? (
        <PublicacoesBoard />
      ) : ativa === "quadro" ? (
        <ExternalApprovalsPanel />
      ) : ativa === "links" ? (
        <LinksEnviados />
      ) : (
        // No celular o calendário vem primeiro e o relatório rápido desce (29/11/2026).
        <div className="flex flex-col">
          {/* Relatório rápido (cliente + período + 1 clique): veio da antiga aba Aprovações. */}
          <div className="order-2 mt-5 md:order-1 md:mt-0"><QuickReportCard /></div>
          <div className="order-1 md:order-2"><ManagerCalendar /></div>
        </div>
      )}
    </ModuleGate>
  );
}
