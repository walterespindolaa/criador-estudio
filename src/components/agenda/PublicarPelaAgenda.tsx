import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock, Check, Copy, ExternalLink, FileImage, Loader2, Pencil, Play, RotateCcw, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LogoRede } from "@/components/shared/LogoRede";
import { PublicarNoInstagram } from "@/components/shared/PublicarNoInstagram";
import { PublicarNaRede } from "@/components/shared/PublicarNasRedes";
import { ConviteInstagramCliente } from "@/components/accounts/ConviteInstagramCliente";
import { temCapa, useCapaDoPost } from "@/components/accounts/CapaDoReels";
import { BaixarMidiasDoPost } from "@/components/kanban/BaixarMidiasDoPost";
import { copiarTexto } from "@/lib/copiarECompartilhar";
import { useConexaoDoPost, usePublicacaoDoPost } from "@/hooks/usePublicarInstagram";
import { useCriaPostMedia, type CriaMedia } from "@/hooks/useCriaPostMedia";
import { useExternalPostCovers, type ExternalPostWithClient } from "@/hooks/useCriaPost";
import { useAgendarEmLote, useConexoesIgDosPosts, type ResultadoDoLote } from "@/hooks/usePublicacaoAgenda";
import { getThumbnailUrl, isVideoMedia, miniaturaLeve } from "@/lib/driveMedia";
import { formatColorVars, FORMAT_CHIP_SOFT_CLASS } from "@/lib/format-colors";
import {
  acoesDoPost, elegivelProLote, NOME_DESTINO, quandoSai, redesDoFormato, REDES_DESTINO,
  type RedeDestino, type SeloDoCard, type TomDoSelo,
} from "@/lib/publicacaoAgenda";

/* ═══════════════════════════════════════════════════════════════════════════
   PUBLICAR PELA AGENDA (Walter, 29/12/2026)

   "Como ela utiliza muito a agenda, quando ela clicar no post que já está
   aprovado, ali pela agenda mesmo ela já poder agendar o post no Instagram,
   nas redes sociais que for o destino daquele post. Hoje ela precisa entrar
   dentro do cliente e fazer o envio."

   Popup central (padrão do projeto, não painel lateral) com a prévia do post,
   os destinos, a data e a hora, e as ações. Nada aqui publica por conta
   própria: o Instagram usa o MESMO painel do editor do cliente
   (PublicarNoInstagram, com a conferência final) e as outras redes usam o
   MESMO painel de lá (PublicarNaRede). O que este arquivo acrescenta é a
   prévia, a escolha do destino, a data na mão e o conserto quando algo impede.
   ═══════════════════════════════════════════════════════════════════════════ */

const TOM: Record<TomDoSelo, string> = {
  agendado: "bg-sky-100 text-sky-800",
  saindo: "bg-violet-100 text-violet-800",
  publicando: "bg-violet-100 text-violet-800",
  publicado: "bg-green-100 text-green-800",
  erro: "bg-amber-100 text-amber-900",
};

const APROVACAO: Record<string, { txt: string; cls: string }> = {
  em_producao: { txt: "Em produção", cls: "bg-violet-100 text-violet-700" },
  pendente: { txt: "Aguardando o cliente", cls: "bg-amber-100 text-amber-700" },
  ajuste_solicitado: { txt: "Ajuste pedido", cls: "bg-orange-100 text-orange-700" },
  aprovado: { txt: "Aprovado pelo cliente", cls: "bg-green-100 text-green-700" },
  postado: { txt: "Postado", cls: "bg-slate-200 text-slate-600" },
};

/* ── Selos do card da agenda ────────────────────────────────────────────────
   O card inteiro já é um botão, então link e "Tentar de novo" são spans com
   papel de botão (botão dentro de botão não é HTML válido). */
export function SelosPublicacaoAgenda({ selos, className, onTentarDeNovo }: { selos: SeloDoCard[]; className?: string; onTentarDeNovo?: () => void }) {
  if (!selos.length) return null;
  const erro = selos.find((s) => s.tom === "erro");
  return (
    <span className={cn("block space-y-0.5", className)}>
      <span className="flex flex-wrap gap-1">
        {selos.map((s) => {
          const corpo = <><LogoRede marca={s.rede} tamanho={12} /> {s.txt}{s.link && <ExternalLink className="h-2.5 w-2.5" />}</>;
          const cls = cn("inline-flex items-center gap-1 rounded-full pl-0.5 pr-1.5 py-0.5 text-[0.625rem] font-body font-bold whitespace-nowrap", TOM[s.tom]);
          return s.link ? (
            <span key={s.rede} role="link" tabIndex={0} title="Abrir a publicação" className={cn(cls, "cursor-pointer hover:brightness-95")}
              onClick={(e) => { e.stopPropagation(); window.open(s.link!, "_blank", "noopener,noreferrer"); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); window.open(s.link!, "_blank", "noopener,noreferrer"); } }}>
              {corpo}
            </span>
          ) : <span key={s.rede} title={s.motivo ?? undefined} className={cls}>{corpo}</span>;
        })}
      </span>
      {erro && (
        <span className="flex items-start gap-1 text-[0.625rem] font-body leading-tight text-amber-900">
          <span className="min-w-0 flex-1 line-clamp-2">{erro.motivo}</span>
          {onTentarDeNovo && (
            <span role="button" tabIndex={0} className="shrink-0 font-bold underline cursor-pointer"
              onClick={(e) => { e.stopPropagation(); onTentarDeNovo(); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onTentarDeNovo(); } }}>
              Tentar de novo
            </span>
          )}
        </span>
      )}
    </span>
  );
}

function Miniatura({ m }: { m: CriaMedia }) {
  const video = isVideoMedia(m);
  const original = getThumbnailUrl(m, 480) || "";
  const src = video ? original : (miniaturaLeve(original) ?? original);
  return (
    <button type="button" onClick={() => { if (m.view_url) window.open(m.view_url, "_blank", "noopener,noreferrer"); }}
      aria-label="Abrir mídia" className="relative h-28 w-[5.25rem] shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
      {src
        ? <img src={src} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover"
            onError={(e) => { const i = e.currentTarget; if (src !== original && !i.dataset.orig) { i.dataset.orig = "1"; i.src = original; } else i.style.display = "none"; }} />
        : <span className="grid h-full w-full place-items-center text-muted-foreground"><FileImage className="h-5 w-5" /></span>}
      {video && <span className="pointer-events-none absolute inset-0 grid place-items-center"><Play className="h-5 w-5 text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,.7))]" /></span>}
    </button>
  );
}

/** O que o popup precisa saber do cliente do post. */
export type ClienteDaAgenda = { name: string; crm_client_id: string | null; instagram_handle?: string | null };

type PostsUpdate = { from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (c: string, v: string) => Promise<{ error: Error | null }> } } };

export function PublicarPelaAgenda({ post, cliente, onClose, onEditar, onAbrirCliente, onAbrirInstagramDoCliente, onPedirAprovacao, pedindo, soVer }: {
  post: ExternalPostWithClient | null;
  cliente: ClienteDaAgenda | null;
  onClose: () => void;
  /** Abre o popup de edição (título, legenda, status). */
  onEditar: () => void;
  onAbrirCliente: () => void;
  onAbrirInstagramDoCliente: () => void;
  /** Manda o post pro cliente aprovar (mesmo caminho do seletor de status). */
  onPedirAprovacao: () => void;
  pedindo?: boolean;
  /** Equipe com acesso só de ver na Agenda: enxerga, não age. */
  soVer?: boolean;
}) {
  const open = !!post;
  const id = post?.id ?? null;
  const qc = useQueryClient();
  const { data: est } = usePublicacaoDoPost(open ? id : null);
  const cxQ = useConexaoDoPost(open ? id : null);
  const { list: midiaQ } = useCriaPostMedia(open ? id : null);
  const midias = useMemo(() => midiaQ.data ?? [], [midiaQ.data]);
  const contagem = useMemo(() => {
    const videos = midias.filter((m) => isVideoMedia(m)).length;
    return { fotos: midias.length - videos, videos };
  }, [midias]);

  // Gabriela, 30/12/2026: "na agenda não tá dando de salvar a mídia, e se for
  // vídeo com capa, salvar a capa também". Mesma capa que o editor do cliente usa.
  const { capa } = useCapaDoPost(open && temCapa(post?.format) ? id : null);

  const [data, setData] = useState("");
  const [hora, setHora] = useState("");
  const [rede, setRede] = useState<RedeDestino>("instagram");
  const [legendaInteira, setLegendaInteira] = useState(false);
  const [convite, setConvite] = useState(false);
  const [gravando, setGravando] = useState(false);
  const pendente = useRef<Promise<void>>(Promise.resolve());

  // Semeia a cada post que abre (não carrega data nem destino do anterior).
  useEffect(() => {
    if (!post) return;
    setData(post.scheduled_date ?? "");
    setHora(((post as { scheduled_time?: string | null }).scheduled_time ?? "").slice(0, 5));
    const p = (post.platform ?? "").toLowerCase() as RedeDestino;
    setRede(REDES_DESTINO.includes(p) ? p : "instagram");
    setLegendaInteira(false); setConvite(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);

  /* A DATA GRAVA NA HORA. Os painéis de publicar leem o post SALVO (a RPC de
     agendar usa a data do banco), então a data digitada aqui vai pro banco
     antes de qualquer ação. Post já agendado: o gatilho do banco move o
     publicar_em junto, não precisa reagendar. */
  const gravar = (d: string, h: string) => {
    if (!id) return;
    setGravando(true);
    const anterior = pendente.current;
    pendente.current = (async () => {
      await anterior.catch(() => undefined);
      const { error } = await (supabase as unknown as PostsUpdate).from("posts")
        .update({ scheduled_date: d || null, scheduled_time: h || null }).eq("id", id);
      if (error) { toast.error("Não consegui salvar a data. Tente de novo."); throw error; }
      for (const k of [["external-posts-all"], ["ig-publicacao", id], ["post-para-youtube", id], ["conferencia", id], ["publicacoes"]]) {
        void qc.invalidateQueries({ queryKey: k });
      }
    })();
    void pendente.current.catch(() => undefined).finally(() => setGravando(false));
  };
  const antesDeAgir = async () => { await pendente.current; };
  // Depois de agendar ou publicar numa rede, o card da agenda atualiza.
  const atualizarAgenda = () => { void qc.invalidateQueries({ queryKey: ["external-posts-all"] }); };

  if (!post) return null;

  const estado = { ...post, ...(est ?? {}), scheduled_date: data || null, scheduled_time: hora || null };
  const cx = cxQ.isLoading ? undefined : (cxQ.data ?? null);
  const acoes = acoesDoPost(estado, { cx, midias: midiaQ.isLoading ? undefined : midias.length, soVer });
  const destinos = redesDoFormato(post.format, midiaQ.isLoading ? null : contagem);
  const destinoOk = destinos[rede].ok;
  const aprov = APROVACAO[estado.approval_status ?? "em_producao"];
  const temHistorico = !!estado.publish_status;
  const conserto = acoes.bloqueio?.conserto ?? null;
  const legenda = (post.caption ?? "").trim();
  const copiarLegenda = async () => {
    if (await copiarTexto(legenda)) toast.success("Legenda copiada.");
    else toast.error("Não consegui copiar. Abra a legenda inteira e copie na mão.");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg gap-4 p-4 sm:p-6">
        <DialogHeader className="space-y-1.5 pr-9 text-left">
          <DialogTitle className="font-display text-lg leading-tight">{post.title || "Post"}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-wrap items-center gap-1.5">
              {cliente?.name && <span className="text-[0.8125rem] font-body font-bold text-foreground">{cliente.name}</span>}
              {post.format && <span style={formatColorVars(post.format)} className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-body font-bold capitalize", FORMAT_CHIP_SOFT_CLASS)}>{post.format}</span>}
              {aprov && <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-body font-bold", aprov.cls)}>{aprov.txt}</span>}
            </div>
          </DialogDescription>
        </DialogHeader>

        {/* Prévia: a mídia em tira (rola pro lado) e a legenda. */}
        <div className="space-y-2">
          {midiaQ.isLoading ? <div className="h-28 rounded-xl bg-muted/50 animate-pulse" />
            : midias.length === 0 ? <p className="rounded-xl bg-muted/50 px-3 py-2 text-[0.8125rem] font-body text-muted-foreground">Sem mídia anexada.</p>
            : <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">{midias.map((m) => <Miniatura key={m.id} m={m} />)}</div>}
          {/* Salvar a mídia (com a capa do vídeo) e copiar a legenda sem sair da
              agenda. No celular vai pra Galeria; no computador baixa o .zip. */}
          {(midias.length > 0 || legenda) && (
            <div className="flex flex-wrap items-center gap-2">
              <BaixarMidiasDoPost chip postId={post.id} midias={midias} titulo={post.title ?? undefined} capa={capa} />
              {legenda && (
                <button type="button" onClick={() => void copiarLegenda()}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 text-[0.6875rem] font-body font-bold text-primary transition-colors hover:bg-primary/15">
                  <Copy className="h-3.5 w-3.5" /> Copiar legenda
                </button>
              )}
            </div>
          )}
          {legenda ? (
            <div>
              <p className={cn("select-text whitespace-pre-line text-[0.8125rem] font-body text-foreground/85", !legendaInteira && "line-clamp-3")}>{legenda}</p>
              {legenda.length > 140 && (
                <button type="button" onClick={() => setLegendaInteira((v) => !v)} className="mt-0.5 h-8 text-[0.75rem] font-body font-semibold text-primary">
                  {legendaInteira ? "Mostrar menos" : "Ver legenda inteira"}
                </button>
              )}
            </div>
          ) : <p className="text-[0.8125rem] font-body text-muted-foreground">Sem legenda.</p>}
        </div>

        {/* Quando. grid-cols-2 trava cada coluna em 50% (o input de hora nativo
            transbordava no celular); abaixo de 390px empilha. */}
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-[0.6875rem] font-body font-bold uppercase tracking-wide text-muted-foreground">
            Quando sai {gravando && <Loader2 className="h-3 w-3 animate-spin" />}
          </p>
          <div className="grid grid-cols-2 gap-2 max-[389px]:grid-cols-1">
            <Input type="date" aria-label="Data" value={data} disabled={soVer} className="h-11 w-full min-w-0 rounded-xl px-3"
              onChange={(e) => { setData(e.target.value); gravar(e.target.value, hora); }} />
            <Input type="time" aria-label="Horário" value={hora} disabled={soVer} className="h-11 w-full min-w-0 rounded-xl px-3"
              onChange={(e) => { setHora(e.target.value); gravar(data, e.target.value); }} />
          </div>
          <p className="mt-1 text-[0.71875rem] font-body text-muted-foreground">
            {data ? `Horário de Brasília. ${hora ? "" : "Sem hora marcada, sai às 09:00. "}Mudou aqui, muda no post.` : "Sem data, só dá pra publicar agora."}
          </p>
        </div>

        {/* Destinos. Gabriela, 30/12/2026: "onde tem as plataformas, ser um pouco
            menor". Logo e nome na mesma linha, em pílula. */}
        <div>
          <p className="mb-1.5 text-[0.6875rem] font-body font-bold uppercase tracking-wide text-muted-foreground">Onde vai sair</p>
          <div role="tablist" aria-label="Rede de destino" className="grid grid-cols-4 gap-1.5">
            {REDES_DESTINO.map((r) => {
              const d = destinos[r];
              return (
                <button key={r} type="button" role="tab" aria-selected={rede === r} title={d.motivo ?? undefined} onClick={() => setRede(r)}
                  className={cn("flex h-10 min-w-0 items-center justify-center gap-1 rounded-full border px-1.5 text-[0.65625rem] font-body font-bold transition-colors",
                    rede === r ? "border-foreground bg-muted/60 text-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
                    !d.ok && "opacity-45")}>
                  <LogoRede marca={r} tamanho={16} />
                  <span className="min-w-0 truncate">{NOME_DESTINO[r]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Painel do destino escolhido. fieldset desligado enquanto a data grava:
            ninguém agenda com a hora antiga. */}
        <fieldset disabled={gravando} className="min-w-0 space-y-2.5">
          {soVer ? (
            <Aviso>{acoes.bloqueio?.motivo}</Aviso>
          ) : !destinoOk ? (
            <Aviso>{destinos[rede].motivo} Escolha outro destino ou troque a mídia no cliente.</Aviso>
          ) : rede !== "instagram" ? (
            <PublicarNaRede postId={post.id} rede={rede} legenda={post.caption} titulo={post.title}
              aoVivo={{ data: data || null, hora: hora || null }} antesDeAgir={antesDeAgir}
              onAgendou={atualizarAgenda} onPublicou={atualizarAgenda} />
          ) : cxQ.isLoading ? (
            <p className="flex items-center gap-2 text-[0.8125rem] font-body text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Conferindo o Instagram deste cliente…</p>
          ) : conserto === "conectar_instagram" && !temHistorico ? (
            <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
              <p className="flex items-start gap-2 text-[0.8125rem] font-body"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{acoes.bloqueio?.motivo}</span></p>
              <div className="flex flex-wrap gap-2">
                {cliente?.crm_client_id && (
                  <Button type="button" size="sm" className="h-11 rounded-xl sm:h-9" onClick={() => setConvite((v) => !v)}>Conectar Instagram deste cliente</Button>
                )}
                <Button type="button" size="sm" variant="outline" className="h-11 rounded-xl bg-card sm:h-9" onClick={onAbrirInstagramDoCliente}>
                  Abrir a ficha do cliente <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </div>
              {convite && cliente?.crm_client_id && (
                <div className="rounded-xl bg-card p-2 text-foreground"><ConviteInstagramCliente crmClientId={cliente.crm_client_id} nomeCliente={cliente.name} /></div>
              )}
            </div>
          ) : conserto === "anexar_midia" && !temHistorico ? (
            <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
              <p className="flex items-start gap-2 text-[0.8125rem] font-body"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{acoes.bloqueio?.motivo}</span></p>
              <Button type="button" size="sm" className="h-11 rounded-xl sm:h-9" onClick={onAbrirCliente}>Abrir no cliente pra anexar <ExternalLink className="ml-1.5 h-3.5 w-3.5" /></Button>
            </div>
          ) : (
            <>
              {acoes.pedirAprovacao && (
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
                  <p className="min-w-[10rem] flex-1 text-[0.8125rem] font-body">O cliente ainda não aprovou. Peça a aprovação, ou publique sem ela dizendo o motivo.</p>
                  <Button type="button" size="sm" className="h-11 rounded-xl sm:h-9" disabled={pedindo} onClick={onPedirAprovacao}>
                    {pedindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Send className="mr-1.5 h-3.5 w-3.5" /> Pedir aprovação</>}
                  </Button>
                </div>
              )}
              {(conserto === "definir_data" || conserto === "mudar_data") && <Aviso>{acoes.bloqueio?.motivo}</Aviso>}
              <PublicarNoInstagram postId={post.id} formato={post.format} aoVivo={{ data: data || null, hora: hora || null }}
                antesDeAgir={antesDeAgir} rotuloCancelar="Tirar da fila" />
            </>
          )}
        </fieldset>

        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3">
          {!soVer && (
            <button type="button" onClick={onEditar} className="inline-flex h-9 items-center gap-1.5 text-[0.78125rem] font-body font-semibold text-muted-foreground hover:text-primary">
              <Pencil className="h-3.5 w-3.5" /> Editar título, legenda e status
            </button>
          )}
          <button type="button" onClick={onAbrirCliente} className="inline-flex h-9 items-center gap-1.5 text-[0.78125rem] font-body font-semibold text-muted-foreground hover:text-primary">
            <ExternalLink className="h-3.5 w-3.5" /> Abrir no cliente
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-muted/60 px-3 py-2.5 text-[0.8125rem] font-body text-muted-foreground">{children}</p>;
}

/* ── Agendar todos nos horários marcados ─────────────────────────────────────
   Só Instagram: LinkedIn, YouTube e TikTok pedem escolhas por post
   (privacidade, visibilidade, "feito para crianças") que não têm padrão.
   A conferência final (Walter, 28/10/2026: "confirmação final do social media")
   continua valendo: a lista mostra cada post com o perfil em que vai sair e o
   botão só libera depois do "Conferi". Cada post passa pela mesma RPC. */
export function AgendarVariosDialog({ open, posts, clientes, onClose }: {
  open: boolean;
  posts: ExternalPostWithClient[];
  clientes: Map<string, ClienteDaAgenda>;
  onClose: () => void;
}) {
  const ids = useMemo(() => posts.map((p) => p.id), [posts]);
  const cxs = useConexoesIgDosPosts(ids, open);
  const capas = useExternalPostCovers(open ? ids : []);
  const lote = useAgendarEmLote();
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [conferi, setConferi] = useState(false);
  const [resultado, setResultado] = useState<Map<string, ResultadoDoLote> | null>(null);
  useEffect(() => { if (open) { setFora(new Set()); setConferi(false); setResultado(null); } }, [open]);

  const carregando = cxs.isLoading || capas.isLoading;
  const linhas = useMemo(() => [...posts]
    .sort((a, b) => `${a.scheduled_date ?? ""}${(a as { scheduled_time?: string | null }).scheduled_time ?? ""}`.localeCompare(`${b.scheduled_date ?? ""}${(b as { scheduled_time?: string | null }).scheduled_time ?? ""}`))
    .map((p) => {
      const cx = cxs.data?.get(p.id) ?? null;
      const capa = capas.data?.get(p.id) ?? null;
      const e = carregando ? { ok: false, motivo: null } : elegivelProLote(p, { cx, midias: capas.data ? (capa ? 1 : 0) : undefined });
      // O @ conectado tem que bater com o @ cadastrado do cliente (mesmo aviso da conferência).
      const limpo = (h: string | null | undefined) => (h ?? "").trim().replace(/^@/, "").toLowerCase();
      const cadastro = limpo(clientes.get(p.external_client_id)?.instagram_handle);
      const naoBate = !!cx?.username && !!cadastro && limpo(cx.username) !== cadastro;
      return { p, cx, capa, e, naoBate, cadastro };
    }), [posts, cxs.data, capas.data, carregando, clientes]);
  const escolhidos = linhas.filter((l) => l.e.ok && !fora.has(l.p.id));
  const acabou = !!resultado;
  const deuCerto = acabou ? [...resultado!.values()].filter((r) => r.ok).length : 0;

  const agendar = () => {
    if (!conferi || !escolhidos.length || lote.isPending) return;
    lote.mutate(escolhidos.map((l) => l.p.id), {
      onSuccess: (r) => {
        setResultado(new Map(r.map((x) => [x.id, x])));
        const ok = r.filter((x) => x.ok).length;
        if (ok) toast.success(`${ok} ${ok === 1 ? "post agendado" : "posts agendados"}. Saem sozinhos no horário.`);
        if (ok < r.length) toast.error(`${r.length - ok} não ${r.length - ok === 1 ? "entrou" : "entraram"} na fila. Veja o motivo na lista.`);
      },
      onError: () => toast.error("Não consegui agendar agora. Tente de novo."),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !lote.isPending) onClose(); }}>
      <DialogContent className="sm:max-w-lg gap-4 p-4 sm:p-6">
        <DialogHeader className="pr-9 text-left">
          <DialogTitle className="font-display text-lg">Agendar todos no Instagram</DialogTitle>
          <DialogDescription className="text-[0.8125rem]">
            Cada post sai sozinho no dia e na hora que está marcado nele. Confira a lista: o que não puder sair mostra o motivo.
          </DialogDescription>
        </DialogHeader>

        {carregando ? (
          <div className="grid place-items-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <ul className="space-y-1.5">
            {linhas.map(({ p, cx, capa, e, naoBate, cadastro }) => {
              const r = resultado?.get(p.id);
              const marcado = e.ok && !fora.has(p.id);
              const thumb = capa ? getThumbnailUrl(capa, 160) : null;
              return (
                <li key={p.id}>
                  <button type="button" disabled={!e.ok || acabou || lote.isPending} aria-pressed={marcado}
                    onClick={() => setFora((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })}
                    className={cn("flex w-full min-w-0 items-center gap-2.5 rounded-2xl border p-2 text-left transition-colors", marcado ? "border-foreground/60 bg-muted/40" : "border-border", !e.ok && "opacity-70")}>
                    <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-md border-2", marcado ? "border-foreground bg-foreground" : "border-muted-foreground/40")}>
                      {marcado && <Check className="h-3.5 w-3.5 text-background" strokeWidth={3} />}
                    </span>
                    <span className="h-12 w-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {thumb && <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" onError={(ev) => { ev.currentTarget.style.display = "none"; }} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.8125rem] font-body font-bold text-foreground">{p.title || "Post"}</span>
                      <span className="block truncate text-[0.71875rem] font-body text-muted-foreground">
                        {clientes.get(p.external_client_id)?.name ?? "Cliente"}{cx?.username ? ` · @${cx.username}` : ""}
                      </span>
                      <span className="block text-[0.71875rem] font-body font-semibold text-foreground/80">
                        <CalendarClock className="mr-1 inline h-3 w-3" />{quandoSai(p.scheduled_date, (p as { scheduled_time?: string | null }).scheduled_time)}
                      </span>
                      {!e.ok && e.motivo && <span className="block text-[0.71875rem] font-body text-amber-800">{e.motivo}</span>}
                      {e.ok && naoBate && <span className="block text-[0.71875rem] font-body text-red-700">O @ cadastrado é @{cadastro}. Confira antes de agendar.</span>}
                      {r && (r.ok
                        ? <span className="block text-[0.71875rem] font-body font-bold text-green-700">Agendado.</span>
                        : <span className="block text-[0.71875rem] font-body font-bold text-red-700">Não entrou: {r.erro}</span>)}
                    </span>
                  </button>
                </li>
              );
            })}
            {linhas.length === 0 && <li className="py-6 text-center text-[0.8125rem] font-body text-muted-foreground">Nenhum post aprovado sem agendar neste período.</li>}
          </ul>
        )}

        {!acabou && !carregando && linhas.length > 0 && (
          <button type="button" role="checkbox" aria-checked={conferi} onClick={() => setConferi((v) => !v)}
            className="flex w-full items-start gap-2.5 rounded-2xl border px-3 py-3 text-left hover:bg-muted/40">
            <span className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2", conferi ? "border-foreground bg-foreground" : "border-muted-foreground/50")}>
              {conferi && <Check className="h-3.5 w-3.5 text-background" strokeWidth={3} />}
            </span>
            <span className="text-[0.8125rem] font-body leading-snug">Conferi cada post marcado: o perfil é o do cliente certo, a mídia e a legenda são as aprovadas e o horário está certo.</span>
          </button>
        )}

        <div className="flex gap-2">
          <Button type="button" variant="outline" className="h-12 flex-1 rounded-full" disabled={lote.isPending} onClick={onClose}>{acabou ? "Fechar" : "Voltar"}</Button>
          {!acabou && (
            <Button type="button" className="h-12 flex-[1.6] rounded-full font-bold" disabled={!conferi || !escolhidos.length || lote.isPending} onClick={agendar}>
              {lote.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <><CalendarClock className="mr-1.5 h-4 w-4" /> Agendar {escolhidos.length || ""} {escolhidos.length === 1 ? "post" : "posts"}</>}
            </Button>
          )}
          {acabou && deuCerto < (resultado?.size ?? 0) && (
            <Button type="button" variant="outline" className="h-12 flex-1 rounded-full" onClick={() => setResultado(null)}><RotateCcw className="mr-1.5 h-4 w-4" /> Tentar de novo</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
