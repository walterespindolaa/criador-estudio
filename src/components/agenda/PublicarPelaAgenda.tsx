import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock, Check, ChevronDown, Copy, ExternalLink, FileImage, FolderOpen, Link2, Loader2, Pencil, Play, RotateCcw, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { useExternalPostCovers, useUpdateExternalPost, type ExternalPostWithClient } from "@/hooks/useCriaPost";
import { useAgendarEmLote, useConexoesIgDosPosts, type ResultadoDoLote } from "@/hooks/usePublicacaoAgenda";
import { getThumbnailUrl, isDriveUrl, isVideoMedia, miniaturaLeve } from "@/lib/driveMedia";
import { formatColorVars, FORMAT_CHIP_SOFT_CLASS } from "@/lib/format-colors";
import { parseRefLinks, refLinkHref } from "@/lib/refLinks";
import { contarLegenda, decidirSaida, ESPERA_GRAVAR_MS, ETAPAS_DA_AGENDA, oQueFaltaGravar, tituloPraGravar } from "@/lib/edicaoAgenda";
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

   UM POPUP SÓ (Walter, 31/12/2026): "tanto no da agência quanto no da social
   media, ela clica num post e os dois estão vindo diferente, um dá para editar
   legenda, o outro não. Precisa caminhar tudo na mesma direção." Este popup
   passou a abrir pra QUALQUER post, em qualquer etapa, na Agenda e no
   calendário do Cria Post, e também edita: título no lugar, etapa no seletor e
   legenda num campo que grava sozinho. Os popups antigos "Editar post" saíram.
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

const ROTULO = "text-[0.6875rem] font-body font-bold uppercase tracking-wide text-muted-foreground";

export function PublicarPelaAgenda({ post, cliente, onClose, onAbrirCliente: abrirCliente, onAbrirInstagramDoCliente: abrirInstagramDoCliente, soVer }: {
  post: ExternalPostWithClient | null;
  cliente: ClienteDaAgenda | null;
  onClose: () => void;
  onAbrirCliente: () => void;
  onAbrirInstagramDoCliente: () => void;
  /** Equipe com acesso só de ver: enxerga, não edita nem publica. */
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

  /* EDIÇÃO NO LUGAR (Walter, 31/12/2026). Título, legenda e etapa gravam pela
     MESMA mutação que o popup antigo usava (useUpdateExternalPost), então o
     kanban do cliente, a agenda e o calendário atualizam juntos.
     `salvo` é o que já está no banco; `tela` é o que ela digitou. O que difere
     grava sozinho depois de uma pausa curta, ao sair do campo, ao fechar e
     antes de publicar (antesDeAgir), pra publicar usar a legenda nova. */
  const atualizar = useUpdateExternalPost();
  const [titulo, setTitulo] = useState("");
  const [rascunhoTitulo, setRascunhoTitulo] = useState<string | null>(null);
  const [legenda, setLegenda] = useState("");
  const [textoEst, setTextoEst] = useState<"parado" | "salvando" | "salvo" | "erro">("parado");
  const [etapaOtimista, setEtapaOtimista] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const salvo = useRef<{ title: string | null; caption: string | null }>({ title: null, caption: null });
  const tela = useRef({ title: "", caption: "" });
  const idAberto = useRef<string | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendenteTexto = useRef<Promise<void>>(Promise.resolve());
  const avisouFalha = useRef(false);
  const campoLegenda = useRef<HTMLTextAreaElement>(null);

  // Semeia a cada post que abre (não carrega data nem destino do anterior).
  useEffect(() => {
    if (!post) return;
    setData(post.scheduled_date ?? "");
    setHora(((post as { scheduled_time?: string | null }).scheduled_time ?? "").slice(0, 5));
    const p = (post.platform ?? "").toLowerCase() as RedeDestino;
    setRede(REDES_DESTINO.includes(p) ? p : "instagram");
    setLegendaInteira(false); setConvite(false);
    // Trocou de post com texto ainda na espera: grava o do anterior antes de semear o novo.
    if (espera.current) { clearTimeout(espera.current); espera.current = null; }
    const sobra = idAberto.current && idAberto.current !== post.id && !soVer ? oQueFaltaGravar(salvo.current, tela.current) : null;
    if (sobra && idAberto.current) atualizar.mutate({ id: idAberto.current, patch: sobra });
    idAberto.current = post.id;
    salvo.current = { title: post.title ?? null, caption: post.caption ?? null };
    tela.current = { title: post.title ?? "", caption: post.caption ?? "" };
    setTitulo(post.title ?? ""); setRascunhoTitulo(null); setLegenda(post.caption ?? "");
    setTextoEst("parado"); setEtapaOtimista(null); setPedindo(false); avisouFalha.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);

  // O campo da legenda cresce com o texto; o teto (max-h) vem do CSS e rola por dentro.
  useLayoutEffect(() => {
    const el = campoLegenda.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.scrollHeight) el.style.height = `${el.scrollHeight + 2}px`;
  }, [legenda, post?.id, soVer]);

  // A etapa otimista sai de cena quando o banco confirma (ou quando o cliente muda a etapa pelo portal).
  const etapaDoBanco = est?.approval_status ?? post?.approval_status ?? null;
  useEffect(() => { if (etapaOtimista && etapaDoBanco === etapaOtimista) setEtapaOtimista(null); }, [etapaDoBanco, etapaOtimista]);

  // Os painéis de publicar e a conferência leem o post salvo: depois de gravar, releem.
  const relerPublicacao = (postId: string) => {
    for (const k of [["ig-publicacao", postId], ["post-para-youtube", postId], ["conferencia", postId], ["publicacoes"]]) {
      void qc.invalidateQueries({ queryKey: k });
    }
  };

  /* Grava título e legenda pendentes, em fila (uma gravação por vez, na ordem).
     Falhou: o texto fica no campo, o indicador vira "não salvou" e quem chamou
     recebe o erro pra não fechar nem sair por cima. */
  const gravarTexto = (): Promise<void> => {
    if (espera.current) { clearTimeout(espera.current); espera.current = null; }
    const alvo = idAberto.current;
    if (!alvo || soVer) return Promise.resolve();
    const anterior = pendenteTexto.current;
    const p = (async () => {
      await anterior.catch(() => undefined);
      if (idAberto.current !== alvo) return;
      const patch = oQueFaltaGravar(salvo.current, tela.current);
      if (!patch) return;
      setTextoEst("salvando");
      try { await atualizar.mutateAsync({ id: alvo, patch }); }
      catch (e) { setTextoEst("erro"); throw e; }
      if (idAberto.current === alvo) salvo.current = { ...salvo.current, ...patch };
      relerPublicacao(alvo);
      setTextoEst("salvo");
    })();
    pendenteTexto.current = p;
    void p.catch(() => undefined);
    return p;
  };
  const gravarTextoRef = useRef(gravarTexto);
  gravarTextoRef.current = gravarTexto;
  // Popup desmontado com texto na espera (a tela em volta navegou): grava assim mesmo.
  useEffect(() => () => { if (espera.current) void gravarTextoRef.current().catch(() => undefined); }, []);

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
      for (const k of [["external-posts-all"], ["manager-calendar"], ["ig-publicacao", id], ["post-para-youtube", id], ["conferencia", id], ["publicacoes"]]) {
        void qc.invalidateQueries({ queryKey: k });
      }
    })();
    void pendente.current.catch(() => undefined).finally(() => setGravando(false));
  };
  // Antes de agendar ou publicar: a legenda e o título pendentes vão pro banco, junto com a data.
  const antesDeAgir = async () => { await Promise.all([pendente.current, gravarTexto()]); };
  // Depois de agendar ou publicar numa rede, o card da agenda atualiza.
  const atualizarAgenda = () => { void qc.invalidateQueries({ queryKey: ["external-posts-all"] }); void qc.invalidateQueries({ queryKey: ["manager-calendar"] }); };

  if (!post) return null;

  const etapa = etapaOtimista ?? etapaDoBanco ?? "em_producao";
  const estado = { ...post, ...(est ?? {}), approval_status: etapa as ExternalPostWithClient["approval_status"], scheduled_date: data || null, scheduled_time: hora || null };
  const cx = cxQ.isLoading ? undefined : (cxQ.data ?? null);
  const acoes = acoesDoPost(estado, { cx, midias: midiaQ.isLoading ? undefined : midias.length, soVer });
  const destinos = redesDoFormato(post.format, midiaQ.isLoading ? null : contagem);
  const destinoOk = destinos[rede].ok;
  const aprov = APROVACAO[etapa];
  const temHistorico = !!estado.publish_status;
  const conserto = acoes.bloqueio?.conserto ?? null;
  const legendaLimpa = legenda.trim();
  const copiarLegenda = async () => {
    if (await copiarTexto(legendaLimpa)) toast.success("Legenda copiada.");
    else toast.error("Não consegui copiar. Selecione o texto da legenda e copie na mão.");
  };
  const conta = contarLegenda(legenda);
  // Já saiu na rede (pelo Cria) ou foi marcado como postado: editar aqui não muda o que está no ar.
  const jaSaiu = estado.publish_status === "publicado" || etapa === "postado";
  const pastaDrive = parseRefLinks(post.drive_folder_url)[0] ?? null;
  const referencias = parseRefLinks(post.reference_url);

  const digitarLegenda = (v: string) => {
    setLegenda(v); tela.current.caption = v; avisouFalha.current = false;
    if (textoEst !== "parado") setTextoEst("parado");
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => { espera.current = null; void gravarTexto().catch(() => undefined); }, ESPERA_GRAVAR_MS);
  };
  const confirmarTitulo = () => {
    if (rascunhoTitulo === null) return;
    const novo = tituloPraGravar(rascunhoTitulo);
    setRascunhoTitulo(null); setTitulo(novo); tela.current.title = novo;
    void gravarTexto().catch(() => undefined);
  };
  /* Etapa: grava na hora, com a mesma gravação do popup antigo (etapa + quando
     mudou). Nenhuma troca era barrada lá, então nenhuma é barrada aqui. */
  const mudarEtapa = (nova: string, aviso?: string) => {
    if (soVer || nova === etapa) return;
    setEtapaOtimista(nova); setPedindo(true);
    atualizar.mutate({ id: post.id, patch: { approval_status: nova, approval_updated_at: new Date().toISOString() } }, {
      onSuccess: () => { relerPublicacao(post.id); if (aviso) toast.success(aviso); },
      onError: () => setEtapaOtimista(null),
      onSettled: () => setPedindo(false),
    });
  };
  // "Pedir aprovação" do bloco de publicar: mesmo caminho do seletor de etapa.
  const onPedirAprovacao = () => mudarEtapa("pendente", "Enviado pro cliente aprovar.");

  /* Fechar ou sair pra outra tela: grava antes o que estiver pendente. Se não
     gravar, o popup fica aberto com o texto no campo (regra em decidirSaida). */
  const sairCom = async (f: () => void) => {
    let gravou = true;
    if (!soVer) {
      if (rascunhoTitulo !== null) { tela.current.title = tituloPraGravar(rascunhoTitulo); setTitulo(tela.current.title); setRascunhoTitulo(null); }
      try { await gravarTexto(); } catch { gravou = false; }
    }
    if (decidirSaida({ gravou, jaAvisou: avisouFalha.current }) === "sair") {
      if (!gravou) toast.error("Saí sem salvar a última mudança de texto deste post.");
      avisouFalha.current = false; f(); return;
    }
    avisouFalha.current = true;
    toast.error("O texto não foi salvo e continua aqui. Tente de novo, ou copie a legenda antes de fechar.");
  };
  const onAbrirCliente = () => void sairCom(abrirCliente);
  const onAbrirInstagramDoCliente = () => void sairCom(abrirInstagramDoCliente);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) void sairCom(onClose); }}>
      <DialogContent className="sm:max-w-lg gap-4 p-4 sm:p-6"
        onEscapeKeyDown={(e) => { if (rascunhoTitulo !== null) { e.preventDefault(); setRascunhoTitulo(null); } }}>
        <DialogHeader className="space-y-1.5 pr-9 text-left">
          {/* Título editável no lugar: toque no título (ou no lápis), Enter ou sair do campo grava, Esc desiste. */}
          <DialogTitle className="font-display text-lg leading-tight">
            {soVer ? (titulo || "Post") : rascunhoTitulo !== null ? (
              <Input autoFocus aria-label="Título do post" value={rascunhoTitulo} maxLength={200}
                className="h-11 w-full min-w-0 rounded-xl px-3 font-display text-base"
                onChange={(e) => setRascunhoTitulo(e.target.value)} onBlur={confirmarTitulo}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); confirmarTitulo(); } }} />
            ) : (
              <button type="button" aria-label="Editar o título" onClick={() => setRascunhoTitulo(titulo)}
                className="group -my-1 flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg text-left">
                <span className="min-w-0 break-words">{titulo || "Post"}</span>
                <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
              </button>
            )}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-wrap items-center gap-1.5">
              {cliente?.name && <span className="text-[0.8125rem] font-body font-bold text-foreground">{cliente.name}</span>}
              {post.format && <span style={formatColorVars(post.format)} className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-body font-bold capitalize", FORMAT_CHIP_SOFT_CLASS)}>{post.format}</span>}
              {/* Etapa como seletor: o chip é o desenho, o select nativo fica por cima,
                  invisível (abre a roda do celular) e com área de toque de 44px.
                  Equipe só de ver: chip parado. */}
              {aprov && (soVer ? (
                <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-body font-bold", aprov.cls)}>{aprov.txt}</span>
              ) : (
                <span className={cn("relative inline-flex h-7 items-center gap-1 rounded-full pl-2.5 pr-1.5 text-[0.6875rem] font-body font-bold", aprov.cls)}>
                  <span aria-hidden>{aprov.txt}</span>
                  {pedindo ? <Loader2 aria-hidden className="h-3 w-3 animate-spin" /> : <ChevronDown aria-hidden className="h-3 w-3" />}
                  <select aria-label="Etapa do post" value={etapa} disabled={pedindo} onChange={(e) => mudarEtapa(e.target.value)}
                    className="absolute -inset-y-2 inset-x-0 h-11 w-full cursor-pointer appearance-none text-base opacity-0">
                    {ETAPAS_DA_AGENDA.map((k) => <option key={k} value={k}>{APROVACAO[k].txt}</option>)}
                  </select>
                </span>
              ))}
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
          {/* Atalhos que o popup antigo tinha: pasta do Drive e links de referência do post. */}
          {(midias.length > 0 || pastaDrive || referencias.length > 0) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {midias.length > 0 && <BaixarMidiasDoPost chip postId={post.id} midias={midias} titulo={titulo || undefined} capa={capa} />}
              {pastaDrive && (
                <a href={refLinkHref(pastaDrive)} target="_blank" rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1 text-[0.75rem] font-body font-semibold text-muted-foreground hover:text-primary">
                  <FolderOpen className="h-3.5 w-3.5" /> Abrir pasta no Drive
                </a>
              )}
              {referencias.map((url, i) => (
                <a key={url} href={refLinkHref(url)} target="_blank" rel="noopener noreferrer" title={url}
                  className="inline-flex h-9 items-center gap-1 text-[0.75rem] font-body font-semibold text-muted-foreground hover:text-primary">
                  <Link2 className="h-3.5 w-3.5" /> {isDriveUrl(url) ? "Referência no Drive" : "Referência"}{referencias.length > 1 ? ` ${i + 1}` : ""}
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Legenda. Equipe só de ver lê; os demais editam aqui mesmo e o texto
            grava sozinho (Walter, 31/12/2026: "um dá para editar legenda, o outro não"). */}
        {soVer ? (
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className={ROTULO}>Legenda</p>
              {legendaLimpa && <BotaoCopiarLegenda onClick={() => void copiarLegenda()} />}
            </div>
            {legendaLimpa ? (
              <>
                <p className={cn("select-text whitespace-pre-line text-[0.8125rem] font-body text-foreground/85", !legendaInteira && "line-clamp-3")}>{legendaLimpa}</p>
                {legendaLimpa.length > 140 && (
                  <button type="button" onClick={() => setLegendaInteira((v) => !v)} className="mt-0.5 h-8 text-[0.75rem] font-body font-semibold text-primary">
                    {legendaInteira ? "Mostrar menos" : "Ver legenda inteira"}
                  </button>
                )}
              </>
            ) : <p className="text-[0.8125rem] font-body text-muted-foreground">Sem legenda.</p>}
          </div>
        ) : (
          <div>
            <div className="mb-1 flex min-h-9 items-center justify-between gap-2">
              <label htmlFor="legenda-da-agenda" className={cn(ROTULO, "flex items-center gap-1.5")}>
                Legenda
                <span aria-live="polite" className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold normal-case tracking-normal">
                  {textoEst === "salvando" && <><Loader2 className="h-3 w-3 animate-spin" /> salvando</>}
                  {textoEst === "salvo" && <><Check className="h-3 w-3 text-green-600" /> salvo</>}
                </span>
              </label>
              <BotaoCopiarLegenda disabled={!legendaLimpa} onClick={() => void copiarLegenda()} />
            </div>
            {/* 16px no celular: abaixo disso o iPhone dá zoom ao focar o campo. */}
            <Textarea id="legenda-da-agenda" ref={campoLegenda} value={legenda} rows={4} placeholder="Escreva a legenda do post"
              className="max-h-[13.5rem] min-h-[6.5rem] resize-none overflow-y-auto rounded-xl px-3 py-2.5 text-base leading-snug sm:max-h-[38dvh] sm:text-[0.8125rem]"
              onChange={(e) => digitarLegenda(e.target.value)} onBlur={() => void gravarTexto().catch(() => undefined)} />
            <div className="mt-1 flex items-start justify-between gap-3 text-[0.71875rem] font-body text-muted-foreground">
              <span className="min-w-0">
                {textoEst === "erro" ? (
                  <span className="text-amber-800 dark:text-amber-200">
                    Não salvou, o texto continua aqui.{" "}
                    <button type="button" className="font-bold underline" onClick={() => void gravarTexto().catch(() => undefined)}>Tentar de novo</button>
                  </span>
                ) : conta.passou ? (
                  <span className="text-amber-800 dark:text-amber-200">Passou do limite do Instagram em {Math.abs(conta.sobra).toLocaleString("pt-BR")}. Ele recusa legenda maior.</span>
                ) : jaSaiu ? "Este post já saiu. Mudar aqui muda o registro no Cria, não o que está publicado na rede." : null}
              </span>
              <span className={cn("shrink-0 tabular-nums", conta.passou && "font-bold text-amber-800 dark:text-amber-200")}>
                {conta.n.toLocaleString("pt-BR")} / {conta.limite.toLocaleString("pt-BR")}
              </span>
            </div>
            {/* Passou do limite ou deu erro num post que já saiu: o aviso honesto não some. */}
            {jaSaiu && (textoEst === "erro" || conta.passou) && (
              <p className="mt-1 text-[0.71875rem] font-body text-muted-foreground">Este post já saiu. Mudar aqui muda o registro no Cria, não o que está publicado na rede.</p>
            )}
          </div>
        )}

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
                <button key={r} type="button" role="tab" aria-selected={rede === r} aria-label={NOME_DESTINO[r]} title={d.motivo ?? NOME_DESTINO[r]} onClick={() => setRede(r)}
                  className={cn("flex h-11 min-w-0 items-center justify-center gap-1 rounded-full border px-1.5 sm:h-10 text-[0.65625rem] font-body font-bold transition-colors",
                    rede === r ? "border-foreground bg-muted/60 text-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
                    !d.ok && "opacity-45")}>
                  {/* Walter, 31/12/2026: "aqui poderia deixar só as logos das
                      empresas no mobile". No celular o nome cortava ("Instag...");
                      fica só a logo, maior. O nome segue no computador e pro
                      leitor de tela (aria-label no botão). */}
                  <span className="sm:hidden"><LogoRede marca={r} tamanho={22} /></span>
                  <span className="hidden sm:inline-flex"><LogoRede marca={r} tamanho={16} /></span>
                  <span className="hidden min-w-0 truncate sm:inline">{NOME_DESTINO[r]}</span>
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
            <PublicarNaRede postId={post.id} rede={rede} legenda={legendaLimpa || null} titulo={titulo || post.title}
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
          <button type="button" onClick={onAbrirCliente} className="inline-flex min-h-11 items-center gap-1.5 text-left text-[0.78125rem] font-body font-semibold text-muted-foreground hover:text-primary sm:min-h-9">
            <ExternalLink className="h-3.5 w-3.5 shrink-0" /> {soVer ? "Abrir no cliente" : "Abrir no cliente pra editar mídia e roteiro"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function BotaoCopiarLegenda({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-primary/10 px-3 text-[0.6875rem] font-body font-bold text-primary transition-colors hover:bg-primary/15 disabled:pointer-events-none disabled:opacity-40">
      <Copy className="h-3.5 w-3.5" /> Copiar legenda
    </button>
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
