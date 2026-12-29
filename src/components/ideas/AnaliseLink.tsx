import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Lightbulb, ExternalLink, Check, Copy, Mic, PenLine, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useTier } from "@/hooks/useTier";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useBrandContext } from "@/hooks/useBrandContext";
import { useIdeas } from "@/hooks/useIdeas";
import { useUpdateSavedRef, type SavedRef } from "@/hooks/useSavedRefs";
import { usePosts } from "@/hooks/usePosts";
import { useSavePrompterScript } from "@/hooks/usePrompterScripts";
import { formatoPelaRede } from "@/lib/volta";
import { analiseDoSalvo, falaDoRoteiro, ideiaDoSalvo, nomeDaParte, roteiroEmTexto, type RoteiroAdaptado } from "@/components/ideas/ideiaDoSalvo";
import type { ResultadoAnalise } from "@/hooks/useVideoAnalysis";
import { LinhaDoTempo } from "@/components/hubcria/AnaliseProfunda";
import {
  chamarReferencias, useCreatorRefs, useUsoDoMes, autorDoSalvo,
  type AnaliseDoLink, type LeituraAudio,
} from "@/hooks/useReferencias";
import { LIMITES_MES, PLANO_MINIMO, numeroCurto, tierAlcanca } from "../../../supabase/functions/_shared/referencias-regras";

/* ANÁLISE POR LINK (Walter, 30/11/2026, mockup telas 5 e 6).
   Três níveis e cada um só roda quando a pessoa toca:
   - Leitura rápida, todos os planos: gancho, formato, por que funcionou e a
     "sua versão" pro nicho dela (IA rápida, um pedido).
   - Com o áudio, a partir do Pro: transcrição do Radar.
   - Profunda, Studio, 5 por mês: o vídeo assistido (video-analyze).
   O link é lido uma vez e serve pra todo mundo; só a "sua versão" é por pessoa.
   Tudo fica guardado no post salvo.

   29/12/2026 (Walter): a leitura rápida começa sozinha ao abrir (quem tocou em
   "Ver análise" quer a análise, não outro botão) e entrou o "Roteiro adaptado
   pra sua marca": a engenharia reversa inteira, que só existia no Radar da
   social mídia, agora com o Brandbook do criador. Dali vai pro Prompter ou
   vira post. */

const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
type RespNivel = { status: string; message?: string; audio?: LeituraAudio; profunda?: ResultadoAnalise; usados?: number; limite?: number };

export function AnaliseLink({ salvo, aoFechar }: { salvo: SavedRef; aoFechar: () => void }) {
  const { activeAccountId } = useActiveAccount();
  const { tier, isOutraConta } = useTier();
  const { ehMeuPerfil } = useActiveAccount();
  const { brandContext } = useBrandContext();
  const { createIdea } = useIdeas();
  const { data: refs = [] } = useCreatorRefs();
  const { data: uso } = useUsoDoMes();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; }, []);

  const guardada = (salvo.analise ?? null) as AnaliseDoLink | null;
  const [a, setA] = useState<AnaliseDoLink | null>(guardada);
  const [lendo, setLendo] = useState(false);
  const [audioEstado, setAudioEstado] = useState<"parado" | "rodando">("parado");
  const [profEstado, setProfEstado] = useState<"parado" | "rodando">("parado");
  const [profunda, setProfunda] = useState<ResultadoAnalise | null>(null);
  const [aviso, setAviso] = useState<{ audio?: string; profunda?: string }>({});
  const [virou, setVirou] = useState(false);
  const { createPost } = usePosts();
  const salvarNoPrompter = useSavePrompterScript();
  const atualizarSalvo = useUpdateSavedRef();
  const [roteiro, setRoteiro] = useState<RoteiroAdaptado | null>(analiseDoSalvo(salvo)?.roteiro ?? null);
  const [escrevendo, setEscrevendo] = useState(false);
  const [avisoRoteiro, setAvisoRoteiro] = useState<string | null>(null);
  const [destino, setDestino] = useState<"prompter" | "post" | null>(null);

  // A leitura pode chegar do servidor com a janela aberta (o salvo acabou de ser criado).
  useEffect(() => {
    const nova = analiseDoSalvo(salvo);
    if (!nova) return;
    setA((v) => ({ ...nova, ...v }));
    if (nova.roteiro) setRoteiro((v) => v ?? nova.roteiro ?? null);
  }, [salvo]);

  const autor = autorDoSalvo(salvo);
  const jaReferencia = refs.some((r) => r.status === "ativo" && r.handle === autor && r.network === salvo.platform);
  const extra = { url: salvo.url, savedRefId: salvo.id };
  const atualizarSalvos = () => qc.invalidateQueries({ queryKey: ["saved-refs"] });
  const podeAssinar = !(isOutraConta && !ehMeuPerfil);

  const leituraRapida = async () => {
    setLendo(true);
    try {
      const r = await chamarReferencias<AnaliseDoLink>("link_rapida", activeAccountId, { ...extra, brandContext: brandContext ?? "" });
      if (vivo.current) setA((v) => ({ ...v, ...r }));
      atualizarSalvos();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não consegui ler agora."); } finally { if (vivo.current) setLendo(false); }
  };

  /* Os níveis pagos rodam fora do pedido (transcrição e vídeo levam minutos):
     a tela pergunta de novo até ficar pronto. Perguntar não debita de novo. */
  const acompanhar = async (acao: "link_audio" | "link_profunda", intervalo: number, tentativas: number) => {
    for (let i = 0; i < tentativas && vivo.current; i++) {
      const r = await chamarReferencias<RespNivel>(acao, activeAccountId, extra);
      if (r.status !== "rodando") return r;
      await espera(intervalo);
    }
    return { status: "rodando", message: "Ainda processando. Feche e abra de novo daqui a pouco: o resultado fica guardado." } as RespNivel;
  };

  const lerAudio = async () => {
    setAudioEstado("rodando"); setAviso((v) => ({ ...v, audio: undefined }));
    try {
      const r = await acompanhar("link_audio", 6000, 30);
      if (!vivo.current) return;
      if (r.status === "ok" && r.audio) { setA((v) => ({ ...v, audio: r.audio })); atualizarSalvos(); }
      else setAviso((v) => ({ ...v, audio: r.status === "sem_saldo" ? `Você já usou as ${LIMITES_MES.audio} leituras de áudio deste mês.` : r.message ?? "Não deu pra ler o áudio." }));
      qc.invalidateQueries({ queryKey: ["ref-uso"] });
    } catch (e) { setAviso((v) => ({ ...v, audio: e instanceof Error ? e.message : "Não deu pra ler o áudio." })); } finally { if (vivo.current) setAudioEstado("parado"); }
  };

  const lerProfunda = async () => {
    setProfEstado("rodando"); setAviso((v) => ({ ...v, profunda: undefined }));
    try {
      const r = await acompanhar("link_profunda", 8000, 40);
      if (!vivo.current) return;
      if (r.status === "ok" && r.profunda) { setProfunda(r.profunda); atualizarSalvos(); }
      else setAviso((v) => ({ ...v, profunda: r.status === "sem_saldo" ? `Você já usou as ${LIMITES_MES.profunda} análises profundas deste mês.` : r.message ?? "Não deu pra analisar o vídeo." }));
      qc.invalidateQueries({ queryKey: ["ref-uso"] });
    } catch (e) { setAviso((v) => ({ ...v, profunda: e instanceof Error ? e.message : "Não deu pra analisar o vídeo." })); } finally { if (vivo.current) setProfEstado("parado"); }
  };

  // Profunda já feita: busca do cache (não gasta).
  useEffect(() => {
    if (guardada?.profunda === true && tier === "studio") void lerProfunda();
    // Sem leitura ainda: começa sozinha. Salvo recém-criado espera o servidor,
    // que já está lendo (pedir aqui também gastaria a leitura do dia em dobro).
    const recente = Date.now() - new Date(salvo.created_at).getTime() < 90_000;
    if (!guardada?.rapida && !recente) void leituraRapida();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* A ideia nasce com a rede do salvo (antes TikTok e LinkedIn viravam ideia
     de Instagram) e com a "sua versão" no título, nunca o link cru. */
  const virarIdeia = async () => {
    try {
      await createIdea.mutateAsync(ideiaDoSalvo({ ...salvo, analise: { ...(salvo.analise ?? {}), ...(a ?? {}) } }));
      setVirou(true);
      toast.success("Ideia guardada no seu banco.");
    } catch { toast.error("Não consegui guardar a ideia."); }
  };

  const podeRoteiro = tierAlcanca(tier, PLANO_MINIMO.roteiro);
  const escreverRoteiro = async () => {
    setEscrevendo(true); setAvisoRoteiro(null);
    try {
      const r = await chamarReferencias<{ status: string; roteiro?: RoteiroAdaptado }>("link_roteiro", activeAccountId, { ...extra, brandContext: brandContext ?? "" });
      if (!vivo.current) return;
      if (r.status === "ok" && r.roteiro) { setRoteiro(r.roteiro); atualizarSalvos(); }
      else setAvisoRoteiro(r.status === "bloqueado" ? "O roteiro adaptado faz parte do Pro." : "Não deu pra escrever o roteiro agora. Tente de novo.");
    } catch (e) { if (vivo.current) setAvisoRoteiro(e instanceof Error ? e.message : "Não deu pra escrever o roteiro agora."); }
    finally { if (vivo.current) setEscrevendo(false); }
  };

  const tituloRoteiro = (roteiro?.titulo || a?.sua_versao || "Roteiro adaptado").slice(0, 120);
  const mandarProPrompter = async () => {
    if (!roteiro) return;
    setDestino("prompter");
    try {
      const id = await salvarNoPrompter.mutateAsync({ title: tituloRoteiro, script: falaDoRoteiro(roteiro), source: "ia" });
      toast.success("Roteiro no Prompter.", id ? { action: { label: "Gravar agora", onClick: () => navigate(`/app/prompter/gravar/${id}`) } } : undefined);
    } catch { /* o hook já avisa */ } finally { if (vivo.current) setDestino(null); }
  };
  const virarPost = async () => {
    if (!roteiro) return;
    setDestino("post");
    try {
      const rede = formatoPelaRede(salvo.platform);
      const post = await createPost.mutateAsync({
        title: tituloRoteiro,
        platform: rede.platform,
        format: salvo.platform === "instagram" && salvo.media_type === "carousel" ? "carrossel" : rede.format,
        status: "ideia",
        script: roteiroEmTexto({ ...roteiro, legenda: "" }),
        caption: roteiro.legenda || null,
        notes: `Roteiro adaptado de: ${salvo.url}`,
      } as never);
      atualizarSalvo.mutate({ id: salvo.id, patch: { status: "usado", used_post_id: (post as { id?: string })?.id ?? null } });
      toast.success("Post criado no Criando, com o roteiro e a legenda.");
      aoFechar();
      navigate("/app/criando");
    } catch { toast.error("Não consegui criar o post."); } finally { if (vivo.current) setDestino(null); }
  };
  const copiarRoteiro = async () => {
    if (!roteiro) return;
    try { await navigator.clipboard.writeText(roteiroEmTexto(roteiro)); toast.success("Roteiro copiado."); }
    catch { toast.error("Não deu pra copiar. Selecione o texto e copie."); }
  };

  // Salvo recém-criado: o servidor está lendo; o botão só volta se passar de 90 s.
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { const t = window.setTimeout(() => setAgora(Date.now()), 30_000); return () => clearTimeout(t); }, [agora]);
  const esperandoServidor = !a?.rapida && agora - new Date(salvo.created_at).getTime() < 90_000;
  const st = a?.stats;
  const numeros = st ? [st.views ? `${numeroCurto(st.views)} views` : st.likes != null ? `${numeroCurto((st.likes ?? 0) + (st.comments ?? 0))} curtidas e comentários` : "", st.multiplo ? `${String(st.multiplo).replace(".", ",")}x a média dele` : ""].filter(Boolean).join(" · ") : "";
  const ehVideo = salvo.media_type === "video" || salvo.media_type == null;
  const ehInstagram = salvo.platform === "instagram";

  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar(); }}>
      <DialogContent className="max-w-lg max-h-[92dvh] overflow-y-auto p-4 sm:p-6">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5 pr-10">
          <a href={salvo.url} target="_blank" rel="noopener noreferrer" className="relative block h-[4.5rem] w-[3.25rem] shrink-0 overflow-hidden rounded-xl bg-muted">
            {salvo.thumbnail_url && <img src={salvo.thumbnail_url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          </a>
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate font-display text-[1.0625rem] font-extrabold">{salvo.author ? `@${autor || salvo.author}` : "Post salvo"}</DialogTitle>
            <DialogDescription className="text-[0.75rem]">{numeros || "Análise do post"}</DialogDescription>
            {jaReferencia && <p className="text-[0.75rem] font-body text-muted-foreground">já está nas suas referências</p>}
          </div>
        </div>

        <Rotulo>Leitura rápida</Rotulo>
        {a?.rapida ? (
          <div className="space-y-1.5">
            <Ficha titulo="Gancho">{a.rapida.gancho}</Ficha>
            <Ficha titulo="Formato">{a.rapida.formato}</Ficha>
            <Ficha titulo="Por que funcionou">{a.rapida.porque}</Ficha>
            {a.sua_versao && (
              <div className="rounded-2xl bg-primary/10 p-3 text-[0.875rem] font-body text-foreground">
                <b>Sua versão:</b> {a.sua_versao}
              </div>
            )}
            <Button className="w-full h-11 rounded-full" variant={virou ? "outline" : "default"} disabled={virou || createIdea.isPending} onClick={() => void virarIdeia()}>
              {virou ? <><Check className="h-4 w-4 mr-1" /> No seu banco de ideias</> : <><Lightbulb className="h-4 w-4 mr-1" /> Virar ideia</>}
            </Button>

            <Rotulo selo="PRO">Roteiro adaptado pra sua marca</Rotulo>
            {roteiro ? (
              <div className="space-y-2 rounded-[22px] border border-border bg-card p-3">
                {roteiro.titulo && <p className="font-display text-[0.9375rem] font-extrabold text-foreground">{roteiro.titulo}</p>}
                <ol className="space-y-2">
                  {roteiro.blocos.map((b, i) => (
                    <li key={`${i}-${b.funcao}`} className="text-[0.8125rem] font-body text-foreground">
                      <p className="text-[0.6875rem] font-extrabold uppercase tracking-wider text-muted-foreground">{i + 1}. {nomeDaParte(b.funcao)}</p>
                      <p className="mt-0.5 leading-snug">{b.fala}</p>
                      {b.na_tela && <p className="mt-0.5 text-[0.75rem] text-muted-foreground">Na tela: {b.na_tela}</p>}
                    </li>
                  ))}
                </ol>
                {roteiro.legenda && (
                  <div className="rounded-xl bg-muted p-2.5">
                    <p className="text-[0.6875rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">Legenda</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-[0.8125rem] font-body text-foreground">{roteiro.legenda}</p>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button className="h-11 rounded-full" disabled={destino !== null} onClick={() => void mandarProPrompter()}>
                    {destino === "prompter" ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Mic className="h-4 w-4 mr-1.5" />} Mandar pro Prompter
                  </Button>
                  <Button variant="outline" className="h-11 rounded-full" disabled={destino !== null} onClick={() => void virarPost()}>
                    {destino === "post" ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <PenLine className="h-4 w-4 mr-1.5" />} Virar post
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button type="button" onClick={() => void copiarRoteiro()} className="inline-flex h-11 items-center gap-1.5 px-1 text-[0.8125rem] font-body font-semibold text-muted-foreground hover:text-foreground">
                    <Copy className="h-3.5 w-3.5" /> Copiar
                  </button>
                  <button type="button" disabled={escrevendo} onClick={() => void escreverRoteiro()} className="inline-flex h-11 items-center gap-1.5 px-1 text-[0.8125rem] font-body font-semibold text-muted-foreground hover:text-foreground disabled:opacity-60">
                    {escrevendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Escrever outro
                  </button>
                </div>
              </div>
            ) : podeRoteiro ? (
              <Button variant="outline" className="w-full h-11 rounded-full" disabled={escrevendo} onClick={() => void escreverRoteiro()}>
                {escrevendo ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Escrevendo o roteiro...</> : <><ScrollText className="h-4 w-4 mr-1.5" /> Roteiro adaptado pra sua marca</>}
              </Button>
            ) : (
              <Trava texto="O roteiro inteiro desse post, reescrito pro seu nicho e no seu tom, pronto pro Prompter." plano="pro" podeAssinar={podeAssinar} navigate={navigate} />
            )}
            {avisoRoteiro && <Nota>{avisoRoteiro}</Nota>}
          </div>
        ) : (
          <Button className="w-full h-11 rounded-full" disabled={lendo || esperandoServidor} onClick={() => void leituraRapida()}>
            {lendo || esperandoServidor ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Lendo o post...</> : "Fazer a leitura rápida"}
          </Button>
        )}

        {a?.rapida && (
          <>
            <Rotulo selo="PRO">Com o áudio</Rotulo>
            {a.audio ? (
              <div className="rounded-2xl border border-border bg-card p-3 text-[0.8125rem] font-body text-foreground">
                <p className="font-display text-[0.9375rem] font-extrabold">"{a.audio.gancho_falado}"</p>
                <p className="mt-1 text-muted-foreground">
                  {a.audio.segundos_gancho ? `Gancho falado em ${String(a.audio.segundos_gancho).replace(".", ",")} s. ` : ""}
                  {a.audio.partes.length ? `Fala em ${a.audio.partes.length} partes: ${a.audio.partes.join(", ")}. ` : ""}
                  {a.audio.cta ? `CTA: ${a.audio.cta}` : ""}
                </p>
                {a.audio.leitura && <p className="mt-1">{a.audio.leitura}</p>}
              </div>
            ) : !ehInstagram || !ehVideo ? (
              <Nota>{!ehInstagram ? "A leitura do áudio, por enquanto, é só de Reels do Instagram." : "Esse post não é vídeo, então não tem áudio pra ler."}</Nota>
            ) : tier === "pro" || tier === "studio" ? (
              <Button variant="outline" className="w-full h-11 rounded-full" disabled={audioEstado === "rodando"} onClick={() => void lerAudio()}>
                {audioEstado === "rodando" ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Ouvindo o vídeo…</> : "Ler o que ele fala"}
              </Button>
            ) : (
              <Trava texto="A fala do vídeo, o gancho falado e onde entra o CTA." plano="pro" podeAssinar={podeAssinar} navigate={navigate} />
            )}
            {aviso.audio && <Nota>{aviso.audio}</Nota>}

            <Rotulo selo="STUDIO">Profunda</Rotulo>
            {profunda ? (
              <ResumoProfunda r={profunda} />
            ) : !ehInstagram || !ehVideo ? (
              <Nota>{!ehInstagram ? "A análise profunda, por enquanto, é só de Reels do Instagram." : "Esse post não é vídeo."}</Nota>
            ) : tier === "studio" ? (
              <Button variant="outline" className="w-full h-11 rounded-full" disabled={profEstado === "rodando"} onClick={() => void lerProfunda()}>
                {profEstado === "rodando" ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Assistindo o vídeo… (até 3 min)</> : "Assistir o vídeo a fundo"}
              </Button>
            ) : (
              <Trava texto="Linha do tempo do vídeo: cortes, texto na tela, ritmo e onde a atenção cai." plano="studio" podeAssinar={podeAssinar} navigate={navigate} />
            )}
            {aviso.profunda && <Nota>{aviso.profunda}</Nota>}
            {tier === "studio" && (
              <p className="text-[0.75rem] font-body text-muted-foreground">
                Profunda: {uso?.profunda ?? 0} de {LIMITES_MES.profunda} deste mês. Link que alguém já analisou a fundo não gasta da sua conta.
              </p>
            )}
          </>
        )}

        <a href={salvo.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[0.8125rem] font-body font-semibold text-muted-foreground hover:text-foreground">
          <ExternalLink className="h-3.5 w-3.5" /> Abrir o original
        </a>
      </DialogContent>
    </Dialog>
  );
}

function Rotulo({ children, selo }: { children: React.ReactNode; selo?: "PRO" | "STUDIO" }) {
  return (
    <p className="mt-1 flex items-center gap-1.5 text-[0.6875rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">
      {children}
      {selo && <span className={cn("rounded-full px-2 py-0.5 text-[0.625rem] normal-case tracking-normal", selo === "PRO" ? "bg-secondary text-secondary-foreground" : "bg-foreground text-background")}>{selo === "PRO" ? "Pro" : "Studio"}</span>}
    </p>
  );
}
function Ficha({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <p className="font-display text-[0.9375rem] font-extrabold text-foreground">{titulo}</p>
      <p className="mt-0.5 text-[0.8125rem] font-body text-muted-foreground">{children}</p>
    </div>
  );
}
const Nota = ({ children }: { children: React.ReactNode }) => <p className="rounded-xl bg-muted p-2.5 text-[0.8125rem] font-body text-muted-foreground">{children}</p>;

function Trava({ texto, plano, podeAssinar, navigate }: { texto: string; plano: "pro" | "studio"; podeAssinar: boolean; navigate: (to: string) => void }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-dashed border-border p-3">
      <p className="flex-1 text-[0.8125rem] font-body text-muted-foreground">{texto}{!podeAssinar && " Quem libera é a dona da conta."}</p>
      {podeAssinar && (
        <Button size="sm" variant="outline" className="shrink-0 rounded-full" onClick={() => navigate(`/app/assinar?plano=${plano}`)}>
          {plano === "pro" ? "Ver o Pro" : "Ver o Studio"}
        </Button>
      )}
    </div>
  );
}

function ResumoProfunda({ r }: { r: ResultadoAnalise }) {
  const m = r.metricas;
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card p-3">
      <p className="font-display text-[0.9375rem] font-extrabold text-foreground">Linha do tempo do vídeo</p>
      {m?.duracao ? <LinhaDoTempo blocos={r.estrutura ?? []} duracao={m.duracao} /> : null}
      <p className="text-[0.8125rem] font-body text-muted-foreground">
        {[r.formula, m?.cortes_por_minuto ? `${m.cortes_por_minuto} cortes por minuto` : "", m?.segundos_ate_cta ? `CTA aos ${m.segundos_ate_cta} s` : ""].filter(Boolean).join(". ")}
      </p>
      {r.gancho?.texto && <p className="text-[0.8125rem] font-body text-foreground"><b>Gancho:</b> {r.gancho.texto}{r.gancho.por_que_prende ? `. ${r.gancho.por_que_prende}` : ""}</p>}
      {r.por_que_funciona?.length > 0 && (
        <ul className="list-disc pl-4 text-[0.8125rem] font-body text-foreground space-y-0.5">
          {r.por_que_funciona.slice(0, 4).map((x) => <li key={x}>{x}</li>)}
        </ul>
      )}
      {r.ganchos_alternativos && r.ganchos_alternativos.length > 0 && (
        <div>
          <p className="text-[0.75rem] font-body font-extrabold text-muted-foreground">Outros ganchos pra testar</p>
          <ul className="list-disc pl-4 text-[0.8125rem] font-body text-foreground">
            {r.ganchos_alternativos.slice(0, 3).map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
      )}
      {r.checklist_de_gravacao && r.checklist_de_gravacao.length > 0 && (
        <div>
          <p className="text-[0.75rem] font-body font-extrabold text-muted-foreground">O que gravar</p>
          <ul className="list-disc pl-4 text-[0.8125rem] font-body text-foreground">
            {r.checklist_de_gravacao.slice(0, 5).map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
