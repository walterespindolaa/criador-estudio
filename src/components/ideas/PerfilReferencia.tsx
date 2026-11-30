import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, ExternalLink, Trash2, Lightbulb, Play, Check, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useTier } from "@/hooks/useTier";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useBrandContext } from "@/hooks/useBrandContext";
import { useIdeas } from "@/hooks/useIdeas";
import { useAddSavedRef, useSavedRefs } from "@/hooks/useSavedRefs";
import { confirmar } from "@/components/shared/Confirm";
import {
  useBombou, useAtualizarBombou, useIdeiasDoPerfil, useAtualizaRef, useRemoveRef, autorDoSalvo,
  type CreatorRef, type IdeiaDoPerfil, type Motivo,
} from "@/hooks/useReferencias";
import { Avatar, COR_MOTIVO, iconeDaRede, rotuloMotivo } from "@/components/ideas/Referencias";
import { AnaliseLink } from "@/components/ideas/AnaliseLink";
import { DIAS_MIN_ATUALIZAR, LIMITES_MES, MOTIVOS, numeroCurto, passouDaMedia, podeAtualizarNaMao, type PostComMedia } from "../../../supabase/functions/_shared/referencias-regras";

/* O PERFIL ABERTO (Walter, 30/11/2026, mockup telas 3 e 4).
   "O que bombou" é do Studio: os posts que mais passaram da média do próprio
   perfil (conta feita no servidor, sem IA). Quem não é Studio vê uma prévia
   borrada com o convite; a prévia é de mentira de propósito, pra não entregar
   o dado pago no navegador. "Seus salvos" é livre. */

const diasDesde = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));

export function PerfilReferencia({ refPerfil, salvos, aoFechar }: { refPerfil: CreatorRef; salvos: number; aoFechar: () => void }) {
  const [aba, setAba] = useState<"bombou" | "salvos">("bombou");
  const [editando, setEditando] = useState(false);
  const remove = useRemoveRef();
  const Icone = iconeDaRede(refPerfil.network);
  const urlPerfil = refPerfil.network === "instagram" ? `https://www.instagram.com/${refPerfil.handle}/`
    : refPerfil.network === "youtube" ? (refPerfil.handle.startsWith("uc") ? `https://www.youtube.com/channel/${refPerfil.handle}` : `https://www.youtube.com/@${refPerfil.handle}`)
    : `https://www.tiktok.com/@${refPerfil.handle}`;

  const tirar = async () => {
    if (await confirmar({ titulo: `Tirar @${refPerfil.handle} das referências?`, descricao: "Os posts salvos dele continuam nos Salvos.", acao: "Tirar", destrutivo: true })) {
      remove.mutate(refPerfil.id, { onSuccess: aoFechar });
    }
  };

  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar(); }}>
      <DialogContent className="max-w-lg max-h-[92dvh] overflow-y-auto p-4 sm:p-6">
        <div className="flex items-center gap-3 rounded-3xl border-2 border-foreground bg-muted/60 p-3 pr-10">
          <Avatar nome={refPerfil.display_name || refPerfil.handle} url={refPerfil.avatar_url} tamanho="h-14 w-14" />
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate font-display text-[1.25rem] font-extrabold leading-tight">{refPerfil.display_name || `@${refPerfil.handle}`}</DialogTitle>
            <DialogDescription className="flex items-center gap-1 text-[0.8125rem]"><Icone className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">@{refPerfil.handle}</span></DialogDescription>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {refPerfil.motivos.map((m) => (
                <span key={m} className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-body font-extrabold", COR_MOTIVO[m])}>{rotuloMotivo(m)}</span>
              ))}
              <button type="button" onClick={() => setEditando((v) => !v)} className="text-[0.75rem] font-body font-semibold text-muted-foreground underline">
                {editando ? "fechar" : refPerfil.motivos.length ? "editar" : "marcar o motivo"}
              </button>
            </div>
          </div>
        </div>

        {editando && <EditarMotivos refPerfil={refPerfil} aoSalvar={() => setEditando(false)} />}
        {!editando && refPerfil.note && <p className="text-[0.8125rem] font-body italic text-muted-foreground">{refPerfil.note}</p>}

        <div className="flex gap-1 rounded-full bg-muted p-1">
          <button type="button" onClick={() => setAba("bombou")} className={cn("flex-1 rounded-full py-2 text-[0.8125rem] font-body font-extrabold", aba === "bombou" ? "bg-foreground text-background" : "text-muted-foreground")}>O que bombou</button>
          <button type="button" onClick={() => setAba("salvos")} className={cn("flex-1 rounded-full py-2 text-[0.8125rem] font-body font-extrabold", aba === "salvos" ? "bg-foreground text-background" : "text-muted-foreground")}>Seus salvos · {salvos}</button>
        </div>

        {aba === "bombou" ? <OQueBombou refPerfil={refPerfil} /> : <SeusSalvos refPerfil={refPerfil} />}

        <div className="flex items-center justify-between gap-2 pt-1">
          <a href={urlPerfil} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[0.8125rem] font-body font-semibold text-muted-foreground hover:text-foreground">
            <ExternalLink className="h-3.5 w-3.5" /> Abrir o perfil
          </a>
          <button type="button" onClick={() => void tirar()} className="inline-flex items-center gap-1 text-[0.8125rem] font-body text-muted-foreground hover:text-destructive">
            <Trash2 className="h-3.5 w-3.5" /> Tirar das referências
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EditarMotivos({ refPerfil, aoSalvar }: { refPerfil: CreatorRef; aoSalvar: () => void }) {
  const atualiza = useAtualizaRef();
  const [motivos, setMotivos] = useState<Motivo[]>(refPerfil.motivos);
  const [nota, setNota] = useState(refPerfil.note ?? "");
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5">
        {MOTIVOS.map((m) => {
          const on = motivos.includes(m.id);
          return (
            <button key={m.id} type="button" aria-pressed={on} onClick={() => setMotivos((v) => (on ? v.filter((x) => x !== m.id) : [...v, m.id]))}
              className={cn("rounded-2xl border-2 p-2 text-left font-body text-[0.8125rem] font-extrabold", on ? "border-foreground bg-primary/10" : "border-border bg-card")}>
              {m.label}
            </button>
          );
        })}
      </div>
      <Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Uma nota pra você (opcional)" rows={2} maxLength={500} />
      <Button size="sm" className="w-full rounded-full" disabled={atualiza.isPending}
        onClick={() => atualiza.mutate({ id: refPerfil.id, patch: { motivos, note: nota.trim() || null } }, { onSuccess: aoSalvar })}>
        Salvar
      </Button>
    </div>
  );
}

function OQueBombou({ refPerfil }: { refPerfil: CreatorRef }) {
  const { tier, isLoading: tierCarregando, isOutraConta } = useTier();
  const { ehMeuPerfil } = useActiveAccount();
  const navigate = useNavigate();
  const ehStudio = tier === "studio";
  const q = useBombou(refPerfil.network, refPerfil.handle, ehStudio);

  if (tierCarregando) return <div className="py-10 text-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground mx-auto" /></div>;

  if (!ehStudio) {
    const outraConta = isOutraConta && !ehMeuPerfil;
    return (
      <div className="relative min-h-[22rem]">
        {/* Prévia de mentira, borrada: o convite dá vontade sem vazar dado pago. */}
        <div aria-hidden className="space-y-2 blur-[3px] opacity-60 select-none pointer-events-none">
          {["Essa função economiza uma hora...", "Testei 3 jeitos no mesmo vídeo...", "Meu setup de R$ 300..."].map((t, i) => (
            <div key={t} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5">
              <span className={cn("h-16 w-12 shrink-0 rounded-xl", i === 0 ? "bg-foreground/70" : i === 1 ? "bg-primary/60" : "bg-secondary/60")} />
              <div><p className="font-display font-extrabold text-foreground">"{t}"</p><p className="text-[0.75rem] text-muted-foreground">{["1,9 mi views · 8x a média", "740 mil views · 4x a média", "410 mil views · 2,5x"][i]}</p></div>
            </div>
          ))}
        </div>
        <div className="absolute inset-x-0 top-10 rounded-3xl border-2 border-foreground bg-card p-4 text-center shadow-lg">
          <span className="rounded-full bg-foreground px-2.5 py-0.5 text-[0.6875rem] font-body font-extrabold text-background">STUDIO</span>
          <h4 className="mt-2 font-display text-[1.25rem] font-extrabold leading-tight text-foreground">Veja o que bombou nos perfis que te inspiram</h4>
          <p className="mt-1 mb-3 text-[0.8125rem] font-body text-muted-foreground">
            {outraConta
              ? "Isso está no Studio, e esta conta não tem esse plano. Quem libera é a dona da conta."
              : "Os posts que mais passaram da média de cada referência, prontos pra virar ideia sua."}
          </p>
          {!outraConta && (
            <Button className="w-full rounded-full" onClick={() => navigate("/app/assinar?plano=studio")}>Conhecer o Studio</Button>
          )}
        </div>
      </div>
    );
  }

  if (refPerfil.network === "tiktok") {
    return <p className="rounded-2xl bg-muted p-4 text-[0.875rem] font-body text-muted-foreground">O que bombou no TikTok chega numa segunda fase. Por enquanto o perfil fica na lista e os salvos dele aparecem ao lado.</p>;
  }

  if (q.isLoading || q.data?.status === "buscando") {
    return (
      <div className="py-10 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" />
        <p className="mt-2 text-[0.8125rem] font-body text-muted-foreground">Lendo os últimos posts dele. Pode levar até um minuto.</p>
      </div>
    );
  }
  if (q.isError) return <p className="rounded-2xl bg-muted p-4 text-[0.875rem] font-body text-muted-foreground">{(q.error as Error).message}</p>;

  const r = q.data;
  const perfil = r?.perfil;
  if (!perfil && r?.status === "sem_leitura") return <LerPrimeiraVez refPerfil={refPerfil} usados={r?.usados ?? 0} />;
  if (!perfil) {
    return (
      <p className="rounded-2xl bg-muted p-4 text-[0.875rem] font-body text-muted-foreground">
        {r?.status === "sem_saldo"
          ? `Você já usou as ${LIMITES_MES.bombou} atualizações deste mês. Perfis que alguém já buscou nesta semana continuam abrindo de graça.`
          : r?.message ?? "Não consegui ler esse perfil agora."}
      </p>
    );
  }
  return <ListaBombou refPerfil={refPerfil} perfil={perfil} status={r!.status} usados={r?.usados ?? 0} message={r?.message} />;
}

/* Ninguém leu esse perfil ainda: a busca só sai no toque (Walter, 30/11/2026:
   "somente sob demanda pra nao gastarmos atoa"). */
function LerPrimeiraVez({ refPerfil, usados }: { refPerfil: CreatorRef; usados: number }) {
  const atualizar = useAtualizarBombou();
  const semSaldo = usados >= LIMITES_MES.bombou;
  return (
    <div className="rounded-2xl bg-muted p-4 text-center">
      <p className="font-display text-[1rem] font-extrabold text-foreground">Ainda não lemos os posts dele</p>
      <p className="mt-1 text-[0.8125rem] font-body text-muted-foreground">
        Lê os últimos 12 posts e mostra quais passaram da média. Usa 1 das {LIMITES_MES.bombou} leituras do mês ({usados} usadas).
      </p>
      <Button className="mt-3 h-11 rounded-full px-5" disabled={semSaldo || atualizar.isPending}
        onClick={() => atualizar.mutate({ network: refPerfil.network, handle: refPerfil.handle }, {
          onSuccess: (x) => { if (x.status === "sem_saldo") toast.error("Sem leituras neste mês."); },
          onError: () => toast.error("Não consegui ler agora. Não contou no seu mês."),
        })}>
        {atualizar.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Lendo os posts, até um minuto</> : <><RefreshCw className="h-4 w-4 mr-2" /> Ler os posts dele</>}
      </Button>
      {semSaldo && <p className="mt-2 text-[0.75rem] font-body text-muted-foreground">Você já usou as leituras deste mês.</p>}
    </div>
  );
}

function ListaBombou({ refPerfil, perfil, status, usados, message }: {
  refPerfil: CreatorRef; perfil: NonNullable<ReturnType<typeof useBombou>["data"]>["perfil"] & object; status: string; usados: number; message?: string;
}) {
  const { brandContext } = useBrandContext();
  const ideias = useIdeiasDoPerfil();
  const { createIdea } = useIdeas();
  const [guardadas, setGuardadas] = useState<Set<number>>(new Set());
  const [verTodos, setVerTodos] = useState(false);
  const top = perfil.posts.slice(0, 3);
  const resto = perfil.posts.slice(3);
  const dias = diasDesde(perfil.fetched_at);
  const atualizar = useAtualizarBombou();
  const addSalvo = useAddSavedRef();
  const { data: jaSalvos = [] } = useSavedRefs();
  const [salvosUrls, setSalvosUrls] = useState<Set<string>>(() => new Set(jaSalvos.map((x) => x.url)));
  const podeNaMao = podeAtualizarNaMao(perfil.fetched_at);
  const faltam = Math.max(0, DIAS_MIN_ATUALIZAR - (dias ?? 0));
  const metrica = perfil.metrica === "views" ? "views" : "curtidas e comentários";

  const ideiaDo = (i: number): IdeiaDoPerfil | undefined => ideias.data?.ideias.find((x) => x.post === i + 1);
  const pedirIdeias = () => ideias.mutate({ network: refPerfil.network, handle: refPerfil.handle, brandContext: brandContext ?? "" });
  const guardar = async (i: number, idea: IdeiaDoPerfil) => {
    try {
      await createIdea.mutateAsync({
        title: idea.titulo,
        notes: `Gancho: ${idea.gancho}\nFormato: ${idea.formato}\nPor que funciona: ${idea.porque}\n\nReferência: @${refPerfil.handle} (${perfil.posts[i]?.url ?? ""})`,
        platform: refPerfil.network === "youtube" ? "youtube" : "instagram",
        origin: "referencia",
      });
      setGuardadas((s) => new Set(s).add(i));
      toast.success("Ideia guardada no seu banco.");
    } catch { toast.error("Não consegui guardar a ideia."); }
  };

  return (
    <div className="space-y-2">
      <p className="text-[0.8125rem] font-body text-muted-foreground">
        Os posts dele que mais passaram da média ({metrica}).{" "}
        {dias === 0 ? "Atualizado hoje." : `Atualizado há ${dias} ${dias === 1 ? "dia" : "dias"}.`}{" "}
        <span className="whitespace-nowrap">Atualizações do mês: {usados} de {LIMITES_MES.bombou}.</span>
      </p>
      <div className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2">
        <p className="text-[0.75rem] font-body text-muted-foreground">
          {podeNaMao
            ? usados >= LIMITES_MES.bombou ? "Sem atualizações neste mês." : "Pode atualizar agora (gasta 1 do mês)."
            : `Só atualiza quando você pede. Libera de novo em ${faltam} ${faltam === 1 ? "dia" : "dias"}.`}
        </p>
        <Button size="sm" variant="outline" className="h-9 shrink-0 rounded-full"
          disabled={!podeNaMao || usados >= LIMITES_MES.bombou || atualizar.isPending}
          onClick={() => atualizar.mutate({ network: refPerfil.network, handle: refPerfil.handle }, {
            onSuccess: (r) => { if (r.status === "ok") toast.success("Atualizado."); else if (r.status === "sem_saldo") toast.error("Sem atualizações neste mês."); },
            onError: () => toast.error("Não consegui atualizar agora. Não contou no seu mês."),
          })}>
          {atualizar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}
          {atualizar.isPending ? "" : "Atualizar"}
        </Button>
      </div>
      {status === "sem_saldo" && <p className="rounded-xl bg-primary/10 p-2 text-[0.75rem] font-body text-foreground">Sem atualizações neste mês: mostrando a última leitura.</p>}
      {status === "erro" && message && <p className="rounded-xl bg-primary/10 p-2 text-[0.75rem] font-body text-foreground">{message} Mostrando a última leitura.</p>}

      {top.map((p, i) => {
        const idea = ideiaDo(i);
        return (
          <div key={p.url} className="rounded-2xl border border-border bg-card p-2.5">
            <div className="flex items-center gap-3">
              <PostThumb p={p} />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-display text-[0.9375rem] font-extrabold leading-snug text-foreground">{p.caption.split("\n")[0] || "(sem legenda)"}</p>
                <p className="mt-0.5 text-[0.75rem] font-body text-muted-foreground">{linhaNumeros(p, perfil.metrica)}</p>
              </div>
              {/* Guarda este post nos salvos do perfil (30/11/2026). */}
              <Button size="sm" variant="outline" className="h-9 shrink-0 rounded-full px-3" aria-label="Salvar este post nos seus salvos"
                disabled={salvosUrls.has(p.url) || addSalvo.isPending}
                onClick={() => addSalvo.mutate({ url: p.url, note: `Referência: @${refPerfil.handle}` }, {
                  onSuccess: () => { setSalvosUrls((x) => new Set(x).add(p.url)); toast.success("Guardado nos salvos deste perfil."); },
                })}>
                {salvosUrls.has(p.url) ? <Check className="h-4 w-4" /> : "Salvar"}
              </Button>
            </div>
            {idea && (
              <div className="mt-2 rounded-xl bg-primary/10 p-2.5 text-[0.8125rem] font-body text-foreground">
                {/* ENGENHARIA REVERSA À VISTA (Walter, 30/11/2026: "ele vai fazer a
                    engenharia reversa? ou vai criar baseado no que a ideia? falta
                    direcionar melhor isso"). Primeiro o mecanismo que fez o post
                    dele funcionar; depois a versão dela com o mesmo mecanismo. */}
                <p className="text-[0.6875rem] font-extrabold uppercase tracking-wide text-muted-foreground">Por que funcionou</p>
                <p className="mb-2">{idea.porque}</p>
                <p className="text-[0.6875rem] font-extrabold uppercase tracking-wide text-muted-foreground">Sua versão, com o mesmo mecanismo</p>
                <p className="font-extrabold">{idea.titulo}</p>
                <p className="mt-0.5"><span className="text-muted-foreground">Gancho:</span> {idea.gancho}</p>
                <p><span className="text-muted-foreground">Formato:</span> {idea.formato}</p>
                <Button size="sm" variant={guardadas.has(i) ? "outline" : "default"} className="mt-2 h-9 w-full rounded-full" disabled={guardadas.has(i) || createIdea.isPending} onClick={() => void guardar(i, idea)}>
                  {guardadas.has(i) ? <><Check className="h-4 w-4 mr-1" /> No seu banco</> : "Guardar no banco de ideias"}
                </Button>
              </div>
            )}
          </div>
        );
      })}

      {!ideias.data && top.length > 0 && (
        <Button className="w-full h-11 rounded-full" onClick={pedirIdeias} disabled={ideias.isPending}>
          {ideias.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Lightbulb className="h-4 w-4 mr-2" />}
          {ideias.isPending ? "Desmontando os 3 posts…" : "Engenharia reversa dos 3"}
        </Button>
      )}
      <p className="text-[0.6875rem] font-body text-muted-foreground">
        {ideias.data
          ? "Cada post mostra por que funcionou e a sua versão. Guarde as que fizerem sentido."
          : "O Cria descobre por que cada post funcionou (gancho, estrutura, gatilho) e cria a sua versão com o mesmo mecanismo, no seu nicho. Leva o mecanismo, nunca o texto dele."}
      </p>

      {resto.length > 0 && (
        <div>
          <button type="button" className="text-[0.8125rem] font-body font-semibold text-muted-foreground underline" onClick={() => setVerTodos((v) => !v)}>
            {verTodos ? "Esconder os outros" : `Ver os outros ${resto.length} posts lidos`}
          </button>
          {verTodos && (
            <ul className="mt-2 space-y-1.5">
              {resto.map((p) => (
                <li key={p.url}>
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-xl border border-border bg-card p-2">
                    <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-body text-foreground">{p.caption.split("\n")[0] || "(sem legenda)"}</span>
                    <span className="shrink-0 text-[0.75rem] font-body text-muted-foreground">{p.multiplo != null ? `${String(p.multiplo).replace(".", ",")}x` : ""}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function linhaNumeros(p: PostComMedia, metrica: string | null) {
  const base = metrica === "views" && p.views ? `${numeroCurto(p.views)} views` : `${numeroCurto(p.likes + p.comments)} curtidas e comentários`;
  if (p.multiplo == null) return base;
  return `${base} · ${String(p.multiplo).replace(".", ",")}x a média dele`;
}

function PostThumb({ p }: { p: PostComMedia }) {
  const [falhou, setFalhou] = useState(false);
  return (
    <a href={p.url} target="_blank" rel="noopener noreferrer" className="relative block h-[4.75rem] w-14 shrink-0 overflow-hidden rounded-xl bg-muted">
      {p.thumb && !falhou && <img src={p.thumb} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" referrerPolicy="no-referrer" onError={() => setFalhou(true)} />}
      {(p.formato === "reels" || p.formato === "shorts" || p.formato === "video") && <Play className="absolute left-1 bottom-1 h-3 w-3 text-white drop-shadow" />}
      {passouDaMedia(p.multiplo) && (
        <span className="absolute right-0.5 top-0.5 rounded-full bg-primary px-1.5 text-[0.625rem] font-body font-extrabold text-primary-foreground">{String(p.multiplo).replace(".", ",")}x</span>
      )}
    </a>
  );
}

/* MAIS POSTS DA MESMA REFERÊNCIA, DENTRO DO PERFIL (Walter, 30/11/2026:
   "como eu adiciono mais videos dessa referencia dentro dele mesmo?"). Cola o
   link de um post dele aqui mesmo, sem ir pra aba Salvos. */
function ColarPostDele({ refPerfil }: { refPerfil: CreatorRef }) {
  const add = useAddSavedRef();
  const [url, setUrl] = useState("");
  const enviar = () => {
    const u = url.trim();
    if (!/^https?:\/\//i.test(u)) { toast.error("Cole o link do post (começa com https://)."); return; }
    add.mutate({ url: u, note: `Referência: @${refPerfil.handle}` }, {
      onSuccess: () => { setUrl(""); toast.success("Post guardado nos salvos deste perfil."); },
    });
  };
  return (
    <div className="mb-2 flex gap-2">
      <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") enviar(); }}
        placeholder="Cole o link de um post dele" aria-label="Link de um post deste perfil"
        className="h-11 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-[0.875rem] font-body text-foreground placeholder:text-muted-foreground" />
      <Button className="h-11 rounded-full px-4" onClick={enviar} disabled={add.isPending || !url.trim()}>
        {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar"}
      </Button>
    </div>
  );
}

function SeusSalvos({ refPerfil }: { refPerfil: CreatorRef }) {
  const { data: salvos = [] } = useSavedRefs();
  const [analisar, setAnalisar] = useState<string | null>(null);
  const dele = useMemo(() => salvos.filter((s) => autorDoSalvo(s) === refPerfil.handle && s.platform === refPerfil.network), [salvos, refPerfil]);
  if (!dele.length) return (
    <>
      <ColarPostDele refPerfil={refPerfil} />
      <p className="rounded-2xl bg-muted p-4 text-[0.875rem] font-body text-muted-foreground">Nenhum post dele salvo ainda. Cole o link acima, ou toque em "Salvar" num post de "O que bombou".</p>
    </>
  );
  const aberto = dele.find((s) => s.id === analisar) ?? null;
  return (
    <>
      <ColarPostDele refPerfil={refPerfil} />
      <div className="grid grid-cols-3 gap-1.5">
        {dele.map((s) => (
          <button key={s.id} type="button" onClick={() => setAnalisar(s.id)} className="relative aspect-[9/14] overflow-hidden rounded-xl border border-border bg-muted text-left">
            {s.thumbnail_url && <img src={s.thumbnail_url} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />}
            <span className="absolute inset-x-1 bottom-1 text-[0.625rem] font-body font-extrabold text-white drop-shadow">
              {(s as { analise?: unknown }).analise ? "Analisado" : "Analisar"}
            </span>
          </button>
        ))}
      </div>
      {aberto && <AnaliseLink salvo={aberto} aoFechar={() => setAnalisar(null)} />}
    </>
  );
}
