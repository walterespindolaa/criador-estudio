/**
 * Botão "?" da barra superior, reabre o tour da tela atual quando quiser.
 * Desde 02/10/2026 também abre o vídeo tutorial da tela (quando existe) e a
 * página com todos os tutoriais.
 */
import { CircleHelp, Clapperboard, MonitorPlay, PlayCircle, Route, Sparkles } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTour } from "./TourProvider";
import { duracaoTexto, tutorialDaRota, useCatalogoTutoriais, type Trilha } from "@/hooks/useTutoriais";

export function HelpButton({ light = false, trilhas }: { light?: boolean; trilhas?: Trilha[] }) {
  const { startTour, startTraining, startBoasVindas, hasTourForRoute } = useTour();
  const location = useLocation();
  const available = hasTourForRoute(location.pathname);
  const navigate = useNavigate();
  const { data: tutoriais } = useCatalogoTutoriais();
  /* Só vídeo da trilha de quem vê (27/11/2026). Sem a trilha informada, decide
     pelo lugar: /socialmidia é social mídia, o resto é criador. */
  const minhas = trilhas ?? [location.pathname.startsWith("/socialmidia") ? "social_midia" : "criador"];
  const video = tutorialDaRota(tutoriais?.filter((t) => minhas.includes(t.publico)), location.pathname);
  const baseTutoriais = location.pathname.startsWith("/socialmidia") ? "/socialmidia/tutoriais" : "/app/tutoriais";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label="Ajuda e tutorial"
          data-ajuda-botao
          className={
            light
              ? "rounded-xl p-2 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
              : "rounded-xl p-2 text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          }
        >
          <CircleHelp className="h-5 w-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {video && (
          <>
            <DropdownMenuItem onClick={() => navigate(`${baseTutoriais}?v=${video.slug}`)} className="gap-2 font-body">
              <MonitorPlay className="h-4 w-4 text-[#E8458B]" />
              <div className="flex flex-col">
                <span className="font-semibold">Assistir o vídeo desta tela</span>
                <span className="text-[0.6875rem] text-muted-foreground">{video.titulo}{video.duracao_s ? ` · ${duracaoTexto(video.duracao_s)}` : ""}</span>
              </div>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem
          disabled={!available}
          onClick={() => startTour()}
          className="gap-2 font-body"
        >
          <PlayCircle className="h-4 w-4" />
          {available ? "Ver tutorial desta tela" : "Tutorial em breve nesta tela"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => startTraining()} className="gap-2 font-body">
          <Route className="h-4 w-4" />
          <div className="flex flex-col">
            <span>Fazer o tour completo</span>
            <span className="text-[0.6875rem] text-muted-foreground">Todas as telas, uma por uma</span>
          </div>
        </DropdownMenuItem>
        {/* Rever as boas-vindas (30/11/2026): o tutorial só abre sozinho uma
            vez, então precisa de um lugar pra chamar de novo. */}
        <DropdownMenuItem onClick={() => startBoasVindas()} className="gap-2 font-body">
          <Sparkles className="h-4 w-4" />
          <div className="flex flex-col">
            <span>Rever as boas-vindas</span>
            <span className="text-[11px] text-muted-foreground">O que o Cria faz, em 6 telas</span>
          </div>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate(baseTutoriais)} className="gap-2 font-body">
          <Clapperboard className="h-4 w-4" />
          Ver todos os tutoriais
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default HelpButton;
