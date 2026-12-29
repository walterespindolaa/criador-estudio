import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { falaDoStory } from "@/lib/storyRoteiro";
import { useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrompterScript, type PrompterScript } from "@/hooks/usePrompterScripts";
import { PrompterPlayer } from "@/components/prompter/PrompterPlayer";
import { supabase } from "@/integrations/supabase/client";
import { useActiveAccount } from "@/contexts/AccountContext";
import { uploadVideoFileToBunny } from "@/lib/bunny-upload";

/* Tela de gravação: carrega o roteiro e entrega pro player fullscreen.
   O player cobre o app inteiro (position:fixed, z-60), então o layout
   (rail/bottombar) continua montado por baixo sair é instantâneo. */

export default function PrompterGravar() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const consulta = usePrompterScript(id);
  /* TEXTO VELHO NO PLAYER (Walter, 29/12/2026: validar o Prompter). O player
     monta uma vez e não troca o texto depois. Com o roteiro em cache (o app
     guarda por 24 h), ele montava na hora com a versão ANTIGA e a nova, que
     chegava um instante depois, era ignorada: editar o roteiro e tocar em
     Gravar mostrava o texto de antes. Agora espera a busca desta abertura
     terminar; sem internet (busca parada) ou com erro, usa o que tem em cache.
     Depois de montado, o roteiro fica travado: busca nova não mexe na tela
     no meio de uma gravação. */
  const esperando = consulta.isLoading || (consulta.isFetching && !consulta.isFetchedAfterMount);
  const [travado, setTravado] = useState<PrompterScript | null>(null);
  const script = travado ?? (esperando ? undefined : consulta.data);
  useEffect(() => { if (!travado && script) setTravado(script); }, [travado, script]);
  const isLoading = !travado && esperando;
  const semRede = !travado && !consulta.data && consulta.fetchStatus === "paused";
  const deuErro = !travado && !consulta.data && consulta.isError;
  const { activeAccountId } = useActiveAccount();

  /* Token da transcrição na nuvem (edge prompter-voz). Qualquer falha = null:
     o player segue pelo volume da voz, sem travar a gravação. */
  const obterTokenVoz = useCallback(async (): Promise<string | null> => {
    try {
      const { data, error } = await supabase.functions.invoke("prompter-voz", { body: { accountId: activeAccountId } });
      if (error || !data?.token) return null;
      return String(data.token);
    } catch { return null; }
  }, [activeAccountId]);

  const exit = useCallback(() => {
    /* Volta pra onde a pessoa estava (Criando, Stories, biblioteca).
       Deep link sem histórico dentro do app cai na biblioteca. */
    const idx = (window.history.state && (window.history.state as { idx?: number }).idx) || 0;
    if (idx > 0) navigate(-1);
    else navigate("/app/prompter", { replace: true });
  }, [navigate]);

  /* STORY (28/10/2026, mockup aba 5): o roteiro que veio do Cria Stories abre
     no modo story do player. "Mostrar" e "Na tela" saem do post e viram
     etiquetas; a fala já foi gravada no roteiro do Prompter. */
  const ehStory = script?.source === "stories" && !!script.source_id;
  const { data: partes, isLoading: carregandoPost } = useQuery({
    queryKey: ["prompter-story-partes", script?.source_id],
    enabled: ehStory,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("posts").select("script").eq("id", script!.source_id!).maybeSingle();
      const p = falaDoStory((data as { script?: string | null } | null)?.script ?? null);
      return { mostrar: p.mostrar || null, tela: p.tela || null };
    },
  });

  /* Sem internet ou com erro, a tela dizia "Roteiro não encontrado, pode ter
     sido excluído" (ou girava pra sempre). Agora diz o que houve e dá saída. */
  if (semRede || deuErro) {
    return (
      <div className="fixed inset-0 z-[60] grid place-items-center bg-black text-center px-6">
        <div>
          <p className="text-white font-body font-medium">{semRede ? "Sem internet" : "Não consegui abrir o roteiro"}</p>
          <p className="text-white/60 text-sm font-body mt-1">
            {semRede ? "Este roteiro ainda não foi aberto neste aparelho. Conecte e tente de novo." : "Confira a conexão e tente de novo."}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button className="h-11" onClick={() => void consulta.refetch()}>Tentar de novo</Button>
            <Button variant="outline" className="h-11" onClick={() => navigate("/app/prompter", { replace: true })}>Ir pra biblioteca</Button>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading || (ehStory && carregandoPost)) {
    return (
      <div className="fixed inset-0 z-[60] grid place-items-center bg-black">
        <Loader2 className="h-6 w-6 animate-spin text-white/70" />
        {/* a rodinha não prende ninguém: sempre tem como voltar */}
        <Button variant="ghost" className="absolute left-3 top-[calc(env(safe-area-inset-top)+0.5rem)] h-11 text-white/80 hover:text-white hover:bg-white/10" onClick={exit}>Voltar</Button>
      </div>
    );
  }

  if (!script) {
    return (
      <div className="fixed inset-0 z-[60] grid place-items-center bg-black text-center px-6">
        <div>
          <p className="text-white font-body font-medium">Roteiro não encontrado</p>
          <p className="text-white/60 text-sm font-body mt-1">Ele pode ter sido excluído em outro aparelho.</p>
          <Button className="mt-4" onClick={() => navigate("/app/prompter", { replace: true })}>Ir pra biblioteca</Button>
        </div>
      </div>
    );
  }

  /* Roteiro que veio de um post (Criando ou story do Cria Stories): o vídeo
     gravado sobe direto pro post e ele vai pra Pronto (28/10/2026). */
  const postId = script.source === "criando" || script.source === "stories" ? script.source_id : null;
  const anexar = postId ? async (file: File) => {
    await uploadVideoFileToBunny(file, postId);
    const upd = supabase.from("posts").update({ status: "editando" } as never).eq("id", postId);
    await upd;
  } : undefined;

  return <PrompterPlayer title={script.title} text={script.script} onExit={exit} obterTokenVoz={obterTokenVoz}
    onAnexar={anexar} rotuloAnexar={ehStory ? "Mandar pro story" : "Mandar o vídeo pro post"}
    story={ehStory ? (partes ?? { mostrar: null, tela: null }) : null} />;
}
