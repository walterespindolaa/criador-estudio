import { useEffect, useRef, useState } from "react";
import { CloudOff, RefreshCw, CheckCircle2 } from "lucide-react";
import { onlineManager, useIsMutating, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { mudancasNaFila, ouvirFila, subirFila } from "@/lib/filaDeMudancas";
import { SUPABASE_FUNCTIONS_URL } from "@/integrations/supabase/client";

/* ═══════════════════════════════════════════════════════════════════════════
   OFFLINE, SEM PERDER O TRABALHO

   O react-query já PAUSA as mutações quando não tem rede e as retoma quando a
   rede volta (networkMode "online", que é o padrão). O problema é que isso
   acontecia de forma invisível: a pessoa arrastava o card no elevador, via o
   card mudar (update otimista), não entendia se tinha salvado, dava refresh
   por insegurança e aí sim perdia a alteração.

   Este componente torna o estado VISÍVEL:
   - offline  → "Sem internet" + quantas alterações estão esperando a rede

   HONESTIDADE SOBRE O QUE ISSO GARANTE: a fila do react-query vive na MEMÓRIA
   da aba. Enquanto ela estiver aberta, a alteração é reenviada sozinha quando a
   rede volta. Se a pessoa FECHAR a aba (ou o iOS descarregar a página) com algo
   pendente, aquilo se perde. Por isso o texto diz "deixe esta aba aberta" em vez
   de "nada se perde": prometer mais do que se entrega faz a pessoa fechar o app
   confiante e perder o trabalho.
   - voltou   → "Sincronizando 3 alterações..." e retoma a fila
   - terminou → "Tudo sincronizado" e some sozinho
   E avisa antes de fechar a aba com coisa pendente.

   DESDE 29/11/2026 (plano do app, fase 4): editar post, tarefa e roteiro sem
   internet vai pra fila do aparelho (lib/filaDeMudancas), que sobrevive a
   fechar o app e sobe aqui quando a rede volta. Conflito: vale a mais recente,
   com aviso. Sem rede, o aviso diz de que horas é o que está na tela.
   ═══════════════════════════════════════════════════════════════════════════ */

/* SEM INTERNET DE VERDADE? (Walter, 29/12/2026, print do emulador do Android:
   o aviso "Sem internet" apareceu na tela de entrar.) O react-query confia no
   navigator.onLine, e dentro do WebView do Android ele pode dizer "sem rede"
   por um instante na abertura, antes do aparelho validar a conexão. Antes de
   mostrar o aviso, espera um pouco e faz um pedido leve ao servidor do Cria:
   qualquer resposta prova que tem rede. Só falha de rede (ou 4 s sem resposta)
   conta como sem internet. "no-cors" porque só interessa saber se chegou lá. */
const ESPERA_ANTES_DE_AVISAR = 1500;
const SAUDE_DO_SERVIDOR = `${SUPABASE_FUNCTIONS_URL.replace(/\/functions\/v1$/, "")}/auth/v1/health`;

async function temRedeDeVerdade(): Promise<boolean> {
  const corta = new AbortController();
  const relogio = window.setTimeout(() => corta.abort(), 4000);
  try {
    await fetch(`${SAUDE_DO_SERVIDOR}?t=${Date.now()}`, { mode: "no-cors", cache: "no-store", signal: corta.signal });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(relogio);
  }
}

function horaBR(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}h${String(d.getMinutes()).padStart(2, "0")}`;
}

function avisarConflitos(r: { substituiuOutro: string[]; ficouOutro: string[] }) {
  const lista = (xs: string[]) => xs.slice(0, 2).join(" e ") + (xs.length > 2 ? ` e mais ${xs.length - 2}` : "");
  if (r.substituiuOutro.length) {
    toast.message("Ficou a sua versão", {
      description: `${lista(r.substituiuOutro)} também tinha mudado em outro aparelho. A sua mudança é a mais recente e foi a que valeu.`,
      duration: 9000,
    });
  }
  if (r.ficouOutro.length) {
    toast.warning("Ficou a versão do outro aparelho", {
      description: `${lista(r.ficouOutro)} mudou em outro aparelho depois da sua edição sem internet. Vale a mais recente, então a sua não entrou.`,
      duration: 12000,
    });
  }
}

export function OfflineBanner() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const naMemoria = useIsMutating();
  const [naFila, setNaFila] = useState(() => mudancasNaFila(user?.id));
  // Começa como "com rede": o aviso só entra depois da conferência abaixo.
  const [online, setOnline] = useState(true);
  const avisouSemRede = useRef(false);
  const [sincronizou, setSincronizou] = useState(false);
  const pendentes = naMemoria + naFila;

  useEffect(() => {
    setNaFila(mudancasNaFila(user?.id));
    return ouvirFila(() => setNaFila(mudancasNaFila(user?.id)));
  }, [user?.id]);

  // Sobe a fila do aparelho: ao voltar a rede e ao abrir o app já com rede.
  useEffect(() => {
    if (!user?.id) return;
    let subindo = false;
    const subir = async () => {
      if (subindo || !onlineManager.isOnline() || mudancasNaFila(user.id) === 0) return;
      subindo = true;
      try {
        const r = await subirFila(user.id);
        if (r.subiram || r.ficouOutro.length) {
          avisarConflitos(r);
          void qc.invalidateQueries();
          setSincronizou(true);
          setTimeout(() => setSincronizou(false), 2500);
        }
      } finally { subindo = false; }
    };
    void subir();
    return onlineManager.subscribe((estaOnline) => { if (estaOnline) void subir(); });
  }, [qc, user?.id]);

  useEffect(() => {
    let vez = 0;
    let relogio: number | undefined;
    const mudou = (estaOnline: boolean) => {
      const minha = ++vez;
      window.clearTimeout(relogio);
      if (estaOnline) {
        setOnline(true);
        // Só diz "Tudo sincronizado" se o aviso de sem internet chegou a aparecer.
        const avisar = avisouSemRede.current;
        avisouSemRede.current = false;
        // Retoma o que ficou parado na fila.
        void qc.resumePausedMutations().then(() => {
          if (!avisar) return;
          setSincronizou(true);
          setTimeout(() => setSincronizou(false), 2500);
        });
        return;
      }
      relogio = window.setTimeout(() => {
        void temRedeDeVerdade().then((tem) => {
          if (minha !== vez) return;
          // Alarme falso do aparelho: o servidor respondeu. Destrava o
          // react-query (ele tinha pausado tudo) e não mostra nada.
          if (tem) { onlineManager.setOnline(true); return; }
          avisouSemRede.current = true;
          setOnline(false);
        });
      }, ESPERA_ANTES_DE_AVISAR);
    };
    if (!onlineManager.isOnline()) mudou(false);
    const tirar = onlineManager.subscribe(mudou);
    return () => { vez++; window.clearTimeout(relogio); tirar(); };
  }, [qc]);

  // O que está na tela é de quando? (a última resposta do servidor guardada)
  const atualizadoEm = !online
    ? qc.getQueryCache().getAll().reduce((max, q) => Math.max(max, q.state.dataUpdatedAt || 0), 0)
    : 0;

  // Fechar a aba com alteração SÓ NA MEMÓRIA = perder a alteração. Avisa.
  // (O que está na fila do aparelho não se perde.)
  useEffect(() => {
    if (naMemoria === 0) return;
    const aviso = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [naMemoria]);

  const mostrar = !online || (pendentes > 0 && !online) || sincronizou;
  if (!mostrar) return null;

  const conteudo = !online
    ? {
        Icone: CloudOff,
        titulo: "Sem internet",
        linha:
          (atualizadoEm ? `Atualizado às ${horaBR(atualizadoEm)}. ` : "") +
          (pendentes > 0
            ? `${pendentes} ${pendentes === 1 ? "alteração guardada" : "alterações guardadas"} no aparelho, sobem sozinhas quando a rede voltar.`
            // Na tela de entrar não tem nada sendo guardado: sem promessa de "sobe depois".
            : user?.id ? "O que você mudar fica guardado e sobe quando a rede voltar." : "Confira a conexão pra continuar."),
        cor: "bg-amber-500",
      }
    : {
        Icone: sincronizou ? CheckCircle2 : RefreshCw,
        titulo: "Tudo sincronizado",
        linha: "As alterações que ficaram guardadas já foram enviadas.",
        cor: "bg-emerald-600",
      };

  const { Icone, titulo, linha, cor } = conteudo;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 z-[120] -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-2.5 shadow-lg"
      style={{ top: "calc(8px + var(--topo-app, 0px))", maxWidth: "92vw" }}
    >
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-white ${cor}`}>
        <Icone className={`h-4 w-4 ${!online && pendentes > 0 ? "animate-pulse" : ""}`} />
      </span>
      <div className="min-w-0">
        <p className="text-[0.8125rem] font-display font-bold text-foreground leading-tight">{titulo}</p>
        <p className="text-[0.6875rem] font-body text-muted-foreground leading-tight">{linha}</p>
      </div>
    </div>
  );
}
