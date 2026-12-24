import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, Download, Film, Image as ImageIcon, Images, ListChecks, Loader2, MessageCircle, Plus, Send, Smartphone, StickyNote, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { hojeBR, parseDateOnly } from "@/lib/date-br";
import { getThumbnailUrl, isVideoMedia, type MediaLike } from "@/lib/driveMedia";
import { emLotes, podeSalvarNoCelular, prepararMidia } from "@/lib/salvarNoCelular";
import { tokenDriveEmCache } from "@/hooks/useGoogleDrive";
import { SalvarNoCelular } from "@/components/accounts/SalvarNoCelular";
import { LinksDoClienteStories, useLinksDoCliente } from "@/components/accounts/LinksDoClienteStories";
import { NotaDoStoryDialog } from "@/components/accounts/NotaDoStoryDialog";
import { resumoFigurinhas, type OpcoesIg } from "@/hooks/usePublicarInstagram";
import type { ExternalPost } from "@/hooks/useCriaPost";
import type { useRecadosDia } from "@/hooks/useRecadosDia";
import { AlcaMover, useMoverPorToque } from "@/components/shared/MoverPorToque";
import { EnviarStoriesDialog } from "@/components/accounts/EnviarStoriesDialog";
import { BotaoFigurinhas } from "@/components/stories/FigurinhasParaColar";
import { RecadosDoDiaDialog } from "@/components/accounts/RecadosDoDiaDialog";
import { DIAS_SEMANA as DIAS, ddmm as fmtDia, ehImagemArquivo, ehVideoArquivo, jaPublicado, motivoNaoMover, naoSaiu, segundaDe, somaDias } from "@/lib/agendaCliente";

/* ═══════════════════════════════════════════════════════════════════════════
   STORIES DO CLIENTE (Walter, 29/10/2026; mockup aprovado)

   A semana de stories de UM cliente, em 7 colunas, em ordem de horário. Por
   trás são os mesmos cards do Cria Post com formato Story: nada novo pra
   cadastrar, e eles continuam no Kanban, na agenda e no relatório. A aba só
   organiza, mostra o estado de cada um e manda a semana pro cliente de uma vez.
   ═══════════════════════════════════════════════════════════════════════════ */

const ehStory = (f: string | null | undefined) => /^stor(y|ies)$/i.test(String(f ?? ""));

type PostStory = ExternalPost & { scheduled_time?: string | null; ig_opcoes?: OpcoesIg | null; status?: string | null; notes?: string | null };
type MidiaStory = MediaLike & { id: string; file_name: string; post_id: string };

/* CLIENTE QUE TEM O CRIA (08/11/2026). Os stories dele moram no Cria dele (a
   mesma base do Kanban do cliente), não nos posts de aprovação por link. Lá o
   approval_status fica "pendente" em tudo por padrão e não diz nada; o que diz
   o estado é a coluna (status) e a publicação. Pronto = fila de aprovação do
   próprio cliente no Cria dele. */
const RASCUNHO_CRIA = ["ideia", "roteiro", "gravando"];
function estadoDoCria(p: PostStory): Estado {
  if (p.publish_status === "publicado" || p.status === "publicado") return { txt: "Publicado", cls: "bg-green-600 text-white" };
  if (p.publish_status === "erro") return { txt: "Não saiu", cls: "bg-amber-100 text-amber-900" };
  if (p.publish_status === "publicando") return { txt: "Publicando", cls: "bg-violet-100 text-violet-800" };
  if ((p.publish_status === "na_fila" && p.auto_publish) || p.status === "agendado") return { txt: "Agendado", cls: "bg-sky-100 text-sky-800" };
  if (p.status === "editando") return { txt: "Pronto · aprovar", cls: "bg-amber-100 text-amber-800" };
  if (p.status === "gravando") return { txt: "Produzindo", cls: "bg-muted text-foreground" };
  if (p.status === "roteiro") return { txt: "Planejamento", cls: "bg-muted text-muted-foreground" };
  return { txt: "Ideia", cls: "bg-muted text-muted-foreground" };
}

type Estado = { txt: string; cls: string };
function estadoDo(p: PostStory): Estado {
  const celular = !!p.ig_opcoes?.pelo_celular || !!p.ig_opcoes?.musica_celular;
  if (p.publish_status === "publicado" || p.approval_status === "postado") return { txt: "Publicado", cls: "bg-green-600 text-white" };
  if (p.publish_status === "erro") return { txt: "Não saiu", cls: "bg-amber-100 text-amber-900" };
  if (p.publish_status === "publicando") return { txt: "Publicando", cls: "bg-violet-100 text-violet-800" };
  if (p.publish_status === "na_fila" && p.auto_publish) return { txt: "Agendado", cls: "bg-sky-100 text-sky-800" };
  if (p.approval_status === "ajuste_solicitado") return { txt: "Ajuste pedido", cls: "bg-red-100 text-red-700" };
  if (p.approval_status === "pendente") return { txt: "Com o cliente", cls: "bg-amber-100 text-amber-800" };
  if (p.approval_status === "aprovado") return celular
    ? { txt: "Aprovado · pelo celular", cls: "bg-violet-100 text-violet-800" }
    : { txt: "Aprovado", cls: "bg-green-100 text-green-800" };
  return { txt: "Rascunho", cls: "bg-muted text-muted-foreground" };
}

export function StoriesDoCliente({ posts, podeEditar, onNovo, onSubirArquivo, onAbrir, onMover, onMarcarSaiu, onEnviar, onNota, clienteId, podeLink = false, recados, diaInicial, modo = "aprovacao" }: {
  posts: ExternalPost[];
  /** "cria": stories do Cria do próprio cliente (estado pela coluna e pela publicação). */
  modo?: "aprovacao" | "cria";
  podeEditar: boolean;
  onNovo: (dia: string) => void;
  /** Cria um story com este arquivo dentro e devolve o id. */
  onSubirArquivo: (dia: string, arquivo: File, titulo: string) => Promise<string>;
  onAbrir: (p: ExternalPost) => void;
  /** Muda só o dia; o horário fica (Gabriela, 14/12/2026). */
  onMover: (id: string, dia: string) => void;
  /** "Já saiu": publicado na mão, fora do Cria. */
  onMarcarSaiu: (id: string) => void;
  /** Rascunhos do período viram "com o cliente"; devolve o link da agenda. */
  onEnviar: (ids: string[], inicio: string, fim: string) => Promise<string | null>;
  podeLink?: boolean;
  /** Comentários e pedidos do cliente por dia (só no link de aprovação). */
  recados?: ReturnType<typeof useRecadosDia>;
  /** Dia que veio no aviso do sino. */
  diaInicial?: string | null;
  /** Grava a nota do story (posts.notes, as Observações internas do editor). */
  onNota?: (id: string, texto: string) => Promise<void>;
  /** Cliente externo: liga a faixa de links (iFood, WhatsApp...) no topo. */
  clienteId?: string | null;
}) {
  const hoje = hojeBR();
  const [inicio, setInicio] = useState(() => segundaDe(diaInicial ?? hoje));
  const fim = somaDias(inicio, 6);
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => somaDias(inicio, i)), [inicio]);
  const [diaCel, setDiaCel] = useState(() => diaInicial ?? hoje);
  const [enviarAberto, setEnviarAberto] = useState(false);
  const [recadosDe, setRecadosDe] = useState<string | null>(diaInicial ?? null);
  // Chegou por outro aviso com a tela já aberta: vai pro dia dele.
  useEffect(() => {
    if (!diaInicial) return;
    setInicio(segundaDe(diaInicial)); setDiaCel(diaInicial); setRecadosDe(diaInicial);
  }, [diaInicial]);

  const stories = useMemo(() => (posts as PostStory[])
    // Arquivado (27/11/2026) fica só na coluna Arquivados do quadro.
    .filter((p) => ehStory(p.format) && p.scheduled_date && p.scheduled_date >= inicio && p.scheduled_date <= fim
      && (p as { approval_status?: string | null }).approval_status !== "arquivado")
    .sort((a, b) => (a.scheduled_date! + (a.scheduled_time ?? "99")).localeCompare(b.scheduled_date! + (b.scheduled_time ?? "99"))
      // Sem horário: ordem em que subiram, igual à agenda do cliente.
      || (a.created_at ?? "").localeCompare(b.created_at ?? "")), [posts, inicio, fim]);
  const ehCria = modo === "cria";
  const estado = ehCria ? estadoDoCria : estadoDo;
  const semData = (posts as PostStory[]).filter((p) => ehStory(p.format) && !p.scheduled_date
    && (ehCria ? p.status !== "publicado" : p.approval_status !== "postado" && p.approval_status !== "arquivado"));

  // Miniatura: a primeira mídia de cada story da semana.
  const ids = stories.map((p) => p.id).join(",");
  // As mídias inteiras vêm junto: o "Salvar" da seleção usa (16/12/2026).
  const { data: midiasDaSemana } = useQuery({
    queryKey: ["stories-capas", ids],
    enabled: stories.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await (supabase.from as unknown as (t: string) => ReturnType<typeof supabase.from>)("external_media_refs")
        .select("id, post_id, provider, external_file_id, view_url, thumbnail_url, download_url, file_type, file_name, bunny_video_id, position, substituida")
        .in("post_id", stories.map((p) => p.id));
      const capas: Record<string, { url: string | null; video: boolean }> = {};
      const porPost: Record<string, MidiaStory[]> = {};
      const linhas = ((data ?? []) as Array<MidiaStory & { position: number | null; substituida?: boolean }>)
        .filter((m) => !m.substituida)
        .sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
      for (const m of linhas) {
        if (!capas[m.post_id]) capas[m.post_id] = { url: getThumbnailUrl(m, 360), video: isVideoMedia(m) };
        (porPost[m.post_id] ??= []).push(m);
      }
      return { capas, porPost };
    },
  });
  const capas = midiasDaSemana?.capas ?? {};

  const rascunhos = ehCria
    ? stories.filter((p) => RASCUNHO_CRIA.includes(p.status ?? "ideia"))
    : stories.filter((p) => !p.approval_status || p.approval_status === "em_producao");
  const n = (f: (p: PostStory) => boolean) => stories.filter(f).length;

  /* MARCAR VÁRIOS (Gabriela, 14/12/2026: "eu queria conseguir colocar stories em
     lote também pra aprovação"). Marca card por card, o dia ou a semana, e manda
     só esses. A marca atravessa as semanas. Ajuste pedido também entra: é como
     ela devolve os corrigidos de uma vez; no envio por período ele fica de fora,
     pra não voltar pro cliente sem ela ter mexido. */
  const [marcando, setMarcando] = useState(false);
  const [marcados, setMarcados] = useState<string[]>([]);
  // null = envio por período; lista = só os marcados (fica parada enquanto o popup está aberto).
  const [selecao, setSelecao] = useState<string[] | null>(null);
  const podeMarcar = (p: PostStory) => !jaPublicado(p) && !!p.scheduled_date && p.approval_status !== "arquivado"
    && (ehCria ? RASCUNHO_CRIA.includes(p.status ?? "ideia") : !p.approval_status || ["em_producao", "ajuste_solicitado"].includes(p.approval_status));
  /* SALVAR OS MARCADOS (Gabriela, 16/12/2026: "consegui selecionar, mas salvar a
     mídia quando estou visualizando naquela parte dos stories precisa
     revisar"). A seleção só servia pra mandar pra aprovação, então o story já
     aprovado nem marcava. Agora marca qualquer story com mídia: "Mandar" leva
     só os que podem ir pro cliente, "Salvar" baixa as mídias de todos. */
  const temMidia = (p: PostStory) => !!midiasDaSemana?.porPost[p.id]?.length;
  const podeSelecionar = (p: PostStory) => podeMarcar(p) || (!!p.scheduled_date && temMidia(p));
  const marcadosValidos = marcados.filter((id) => (posts as PostStory[]).some((p) => p.id === id && podeMarcar(p)));
  const midiasMarcadas = useMemo(() => {
    const ordem = stories.filter((p) => marcados.includes(p.id));
    return ordem.flatMap((p) => midiasDaSemana?.porPost[p.id] ?? []);
  }, [stories, marcados, midiasDaSemana]);
  const [celular] = useState(podeSalvarNoCelular);
  const [baixando, setBaixando] = useState<{ feitos: number; total: number } | null>(null);
  // Computador: baixa arquivo por arquivo pelo mesmo proxy do celular (tem CORS
  // e acerta o tipo). O navegador pergunta uma vez se libera vários downloads.
  const baixarNoComputador = async () => {
    const lista = midiasMarcadas;
    if (!lista.length) return;
    const token = tokenDriveEmCache();
    let feitos = 0; let falhas = 0;
    setBaixando({ feitos: 0, total: lista.length });
    await emLotes(lista, 2, async (m) => {
      try {
        const f = await prepararMidia(m, `stories ${titulo}`, lista.indexOf(m), token);
        const url = URL.createObjectURL(f);
        const a = document.createElement("a"); a.href = url; a.download = f.name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      } catch { falhas += 1; }
      feitos += 1; setBaixando({ feitos, total: lista.length });
    });
    setBaixando(null);
    if (falhas) toast.error(`${falhas} ${falhas === 1 ? "mídia não baixou" : "mídias não baixaram"}. Abra o story e baixe por lá.`);
    else toast.success(lista.length === 1 ? "Mídia baixada." : `${lista.length} mídias baixadas.`);
  };
  const pararDeMarcar = () => { setMarcando(false); setMarcados([]); };
  // Tudo marcado: desmarca. Senão, completa o que falta.
  const alternar = (ids: string[]) => setMarcados((m) => (ids.every((id) => m.includes(id)) ? m.filter((id) => !ids.includes(id)) : [...new Set([...m, ...ids])]));
  const idsMarcaveis = (dia?: string) => stories.filter((p) => (!dia || p.scheduled_date === dia) && podeSelecionar(p)).map((p) => p.id);
  const botaoMarcar = (ids: string[], nome: string) => {
    if (!ids.length) return null;
    const todos = ids.every((id) => marcados.includes(id));
    return (
      <button type="button" aria-pressed={todos} onClick={(e) => { e.stopPropagation(); alternar(ids); }}
        className={cn("inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[0.75rem] font-body font-bold",
          todos ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:border-primary/40")}>
        <Check className="h-3.5 w-3.5" /> {nome}
      </button>
    );
  };
  const resumo = ehCria ? [
    `${stories.length} ${stories.length === 1 ? "story" : "stories"} na semana`,
    n((p) => estadoDoCria(p).txt === "Agendado") ? `${n((p) => estadoDoCria(p).txt === "Agendado")} agendados` : null,
    n((p) => p.status === "editando") ? `${n((p) => p.status === "editando")} prontos pra aprovar` : null,
    rascunhos.length ? `${rascunhos.length} ${rascunhos.length === 1 ? "rascunho" : "rascunhos"}` : null,
  ].filter(Boolean).join(" · ") : [
    `${stories.length} ${stories.length === 1 ? "story" : "stories"} na semana`,
    n((p) => p.approval_status === "aprovado") ? `${n((p) => p.approval_status === "aprovado")} ${n((p) => p.approval_status === "aprovado") === 1 ? "aprovado" : "aprovados"}` : null,
    n((p) => p.approval_status === "pendente") ? `${n((p) => p.approval_status === "pendente")} com o cliente` : null,
    rascunhos.length ? `${rascunhos.length} ${rascunhos.length === 1 ? "rascunho" : "rascunhos"}` : null,
    n((p) => !!p.ig_opcoes?.pelo_celular || !!p.ig_opcoes?.musica_celular) ? `${n((p) => !!p.ig_opcoes?.pelo_celular || !!p.ig_opcoes?.musica_celular)} pelo celular` : null,
  ].filter(Boolean).join(" · ");

  const titulo = `${fmtDia(inicio)} a ${fmtDia(fim)}`;

  /* VÁRIAS FOTOS NO DIA, UM STORY PRA CADA (Walter, 14/12/2026). Uma de cada
     vez: mantém a ordem da escolha e não engasga o 4G. */
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const diaDoUpload = useRef(hoje);
  const [subindo, setSubindo] = useState<{ dia: string; feitos: number; total: number } | null>(null);
  const escolherFotos = (dia: string) => { diaDoUpload.current = dia; inputRef.current?.click(); };
  const subirFotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const todos = Array.from(e.target.files ?? []);
    e.target.value = "";
    const dia = diaDoUpload.current;
    const arquivos = todos.filter((f) => ehImagemArquivo(f) || (!ehCria && ehVideoArquivo(f)));
    if (arquivos.length < todos.length) toast.error(ehCria ? "Aqui só entram fotos. Vídeo, abra o story e suba nele." : "Só entram fotos e vídeos. O resto ficou de fora.");
    if (!arquivos.length) return;
    const jaTem = (posts as PostStory[]).filter((p) => ehStory(p.format) && p.scheduled_date === dia).length;
    const criados: string[] = [];
    const falhas: string[] = [];
    let motivo = "";
    for (const [i, f] of arquivos.entries()) {
      setSubindo({ dia, feitos: i, total: arquivos.length });
      try { criados.push(await onSubirArquivo(dia, f, `Story ${jaTem + criados.length + 1}`)); }
      catch (err) { falhas.push(f.name); motivo = err instanceof Error ? err.message : ""; }
      // O card aparece antes da arte; sem isto a miniatura ficava vazia.
      void qc.invalidateQueries({ queryKey: ["stories-capas"] });
    }
    setSubindo(null);
    void qc.invalidateQueries({ queryKey: ["midia-da-entrega"] });
    if (falhas.length) toast.error(`Não subiu: ${falhas.join(", ")}.${motivo ? ` ${motivo}` : ""}`, { duration: 10000 });
    if (criados.length) {
      toast.success(`${criados.length} ${criados.length === 1 ? "story criado" : "stories criados"} em ${fmtDia(dia)}.`, {
        duration: 10000,
        action: { label: "Mandar pra aprovação", onClick: () => { setSelecao(criados); setEnviarAberto(true); } },
      });
    }
  };
  const botaoSubir = (dia: string) => {
    const aqui = subindo?.dia === dia ? subindo : null;
    return (
      <button type="button" disabled={!!subindo} onClick={(e) => { e.stopPropagation(); escolherFotos(dia); }}
        aria-label={`Subir ${ehCria ? "fotos" : "fotos ou vídeos"} em ${fmtDia(dia)}, um story pra cada`}
        className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-2 py-1.5 text-center text-[0.71875rem] font-body font-bold text-foreground hover:border-primary/40 disabled:opacity-60">
        {aqui ? <><Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> Subindo {aqui.feitos + 1} de {aqui.total}</>
          : <><Images className="h-3.5 w-3.5 shrink-0" /> Subir fotos</>}
      </button>
    );
  };

  /* O QUE NÃO SAIU (Gabriela, 14/12/2026: "também ver sobre posts que não
     saíram"). Últimos 30 dias: mais velho que isso é arquivo, não pendência. */
  const atrasados = (posts as PostStory[])
    .filter((p) => ehStory(p.format) && naoSaiu(p, hoje) && p.scheduled_date! >= somaDias(hoje, -30))
    .sort((a, b) => b.scheduled_date!.localeCompare(a.scheduled_date!));

  /* ARRASTAR PRA MUDAR O DIA (Gabriela, 14/12/2026). Arraste nativo no
     computador (decisão de 02/12: grade não usa @hello-pangea/dnd, que mira pelo
     meio do card) e a alça do MoverPorToque no celular. Card e coluna são
     funções, não componentes: componente criado dentro do render remonta a cada
     estado novo e o navegador cancelava o arraste no meio. */
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const moverPara = (id: string, dia: string) => {
    const p = (posts as PostStory[]).find((x) => x.id === id);
    if (!p || p.scheduled_date === dia) return;
    const motivo = motivoNaoMover(p, dia);
    if (motivo) { toast.error(motivo); return; }
    const antes = p.scheduled_date;
    onMover(id, dia);
    toast.success(`${p.title || "Story"} foi pra ${fmtDia(dia)}${p.scheduled_time ? `, ${p.scheduled_time.slice(0, 5)}` : ""}.`,
      antes && !motivoNaoMover(p, antes) ? { action: { label: "Desfazer", onClick: () => onMover(id, antes) } } : undefined);
  };
  const toque = useMoverPorToque(podeEditar ? moverPara : undefined);
  const alvo = (dia: string) => (podeEditar ? {
    "data-mover-destino": dia,
    onDragEnter: (e: DragEvent) => { if (!arrastando) return; e.preventDefault(); setSobre(dia); },
    onDragOver: (e: DragEvent) => { if (!arrastando) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (sobre !== dia) setSobre(dia); },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre((o) => (o === dia ? null : o)); },
    onDrop: (e: DragEvent) => { e.preventDefault(); if (arrastando) moverPara(arrastando, dia); setArrastando(null); setSobre(null); },
  } : {});
  const aceso = (dia: string) => sobre === dia || toque.sobre === dia;
  const arraste = (p: PostStory) => (podeEditar && !marcando && !jaPublicado(p) ? {
    draggable: true,
    onDragStart: (e: DragEvent) => { e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; setArrastando(p.id); },
    onDragEnd: () => { setArrastando(null); setSobre(null); },
  } : {});

  const recadosDo = (dia: string) => (recados?.recados ?? []).filter((r) => r.dia === dia);
  const botaoRecados = (dia: string) => {
    const lista = recadosDo(dia);
    if (!lista.length) return null;
    const abertos = lista.filter((r) => r.autor === "cliente" && !r.resolvido_em);
    const ultimo = abertos[abertos.length - 1];
    return (
      <button type="button" onClick={() => setRecadosDe(dia)}
        className={cn("w-full rounded-xl px-2 py-1.5 text-left text-[0.6875rem] font-body", ultimo ? "bg-amber-100 text-amber-900" : "bg-muted text-muted-foreground")}>
        <span className="flex items-center gap-1 font-bold"><MessageCircle className="h-3 w-3 shrink-0" />
          {ultimo ? `${abertos.length} ${abertos.length === 1 ? "recado novo" : "recados novos"}` : "Recados resolvidos"}</span>
        {ultimo && <span className="line-clamp-2 break-words">{ultimo.texto}</span>}
      </button>
    );
  };

  const [notaDe, setNotaDe] = useState<PostStory | null>(null);
  const { data: linksCliente = [] } = useLinksDoCliente(clienteId);

  const card = (p: PostStory) => {
    const atrasado = naoSaiu(p, hoje);
    const st = atrasado ? { txt: "Não saiu", cls: "bg-red-100 text-red-800" } : estado(p);
    const capa = capas[p.id];
    const fig = resumoFigurinhas(p.ig_opcoes?.figurinhas);
    const marcavel = marcando && podeSelecionar(p);
    const marcado = marcavel && marcados.includes(p.id);
    return (
      <div key={p.id} className="relative w-full min-w-0">
      {podeEditar && !marcando && !jaPublicado(p) && <AlcaMover mover={toque} id={p.id} className="absolute right-0 top-8 z-10 h-11 w-11 shadow-sm" />}
      <button type="button" {...arraste(p)} onClick={() => (marcando ? alternar([p.id]) : onAbrir(p))}
        disabled={marcando && !marcavel} aria-pressed={marcavel ? marcado : undefined}
        className={cn("w-full text-left rounded-xl bg-card p-1.5 shadow-sm border border-border/60 hover:border-primary/40 transition-colors",
          podeEditar && !marcando && !jaPublicado(p) && "cursor-grab active:cursor-grabbing",
          marcando && !marcavel && "opacity-40", marcado && "border-primary ring-2 ring-primary",
          (arrastando === p.id || toque.arraste?.id === p.id) && "opacity-50", toque.movendo === p.id && "ring-2 ring-primary")}>
        <div className="relative aspect-[9/16] rounded-lg overflow-hidden bg-muted grid place-items-center">
          {capa?.url ? <img src={capa.url} alt="" loading="lazy" draggable={false} className="w-full h-full object-cover" />
            : <ImageIcon className="h-5 w-5 text-muted-foreground/60" />}
          {/* flex-wrap: na coluna estreita o horário e o formato se atropelavam
              (print da Gabriela, 14/12/2026). Agora o segundo desce. */}
          <span className="absolute inset-x-1 top-1 flex flex-wrap items-start justify-between gap-0.5">
          {p.scheduled_time && <span className="rounded bg-black/65 px-1 text-[0.625rem] font-bold text-white">{p.scheduled_time.slice(0, 5)}</span>}
          {capa && <span className="ml-auto rounded bg-white/90 px-1 text-[0.625rem] font-bold text-neutral-900 flex items-center gap-0.5">{capa.video ? <><Film className="h-2.5 w-2.5" />Vídeo</> : "Foto"}</span>}
          </span>
          {marcavel && (
            <span aria-hidden className={cn("absolute right-1.5 top-7 grid h-7 w-7 place-items-center rounded-full border-2 shadow-sm",
              marcado ? "border-primary bg-primary text-primary-foreground" : "border-white bg-black/35 text-transparent")}>
              <Check className="h-4 w-4" strokeWidth={3} />
            </span>
          )}
          {fig && <span className="absolute inset-x-1 bottom-1 rounded bg-white/90 px-1 py-0.5 text-[0.59375rem] font-bold text-violet-800 truncate flex items-center gap-1"><Smartphone className="h-2.5 w-2.5 shrink-0" />{fig}</span>}
        </div>
        <p className="mt-1 px-0.5 text-[0.71875rem] font-body font-semibold leading-tight line-clamp-2 text-foreground">{p.title || "Story"}</p>
        <span className={cn("mt-1 inline-block rounded-full px-1.5 py-0.5 text-[0.625rem] font-body font-bold", st.cls)}>{st.txt}</span>
      </button>
      {/* NOTA DO STORY (Gabriela, 16/12/2026: "uma observação tipo como se fosse
          uma nota ali no Stories, ou 'aqui vai o link do iFood'"). É o mesmo
          campo das Observações do editor: o cliente não vê. */}
      {!marcando && (p.notes?.trim() ? (
        <button type="button" disabled={!onNota || !podeEditar} onClick={() => setNotaDe(p)}
          className="mt-1 flex w-full items-start gap-1 rounded-lg bg-amber-100 px-1.5 py-1 text-left text-[0.6875rem] font-body font-semibold leading-snug text-amber-950 hover:bg-amber-200/70 disabled:hover:bg-amber-100">
          <StickyNote className="mt-0.5 h-3 w-3 shrink-0" /><span className="line-clamp-3 break-words">{p.notes}</span>
        </button>
      ) : onNota && podeEditar && (
        <button type="button" onClick={() => setNotaDe(p)}
          className="mt-0.5 flex min-h-[32px] w-full items-center gap-1 rounded-lg px-1.5 text-[0.6875rem] font-body font-bold text-muted-foreground hover:bg-muted hover:text-foreground">
          <StickyNote className="h-3 w-3 shrink-0" /> Nota
        </button>
      ))}
      </div>
    );
  };

  const coluna = (dia: string, i: number) => {
    const doDia = stories.filter((p) => p.scheduled_date === dia);
    const d = parseDateOnly(dia);
    return (
      <div key={dia} {...alvo(dia)} onClick={() => { toque.soltarEm(dia); }}
        className={cn("min-w-0 rounded-2xl bg-muted/40 p-2 min-h-[260px] flex flex-col gap-2 transition-colors", dia === hoje && "ring-2 ring-primary/40",
          toque.movendo && "cursor-pointer", aceso(dia) && "bg-primary/10 ring-2 ring-primary")}>
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[0.6875rem] font-body font-bold uppercase tracking-wide text-muted-foreground">{DIAS[i]} {d.getDate()}</span>
          {podeEditar && (
            <button type="button" onClick={() => onNovo(dia)} aria-label={`Novo story em ${fmtDia(dia)}`}
              className="h-7 w-7 grid place-items-center rounded-lg text-primary hover:bg-primary/10"><Plus className="h-4 w-4" /></button>
          )}
        </div>
        {marcando && botaoMarcar(idsMarcaveis(dia), "Dia todo")}
        {botaoRecados(dia)}
        {doDia.map(card)}
        {doDia.length === 0 && (
          <button type="button" disabled={!podeEditar} onClick={() => { if (!toque.movendo) onNovo(dia); }}
            className="rounded-xl border-2 border-dashed border-border px-2 py-5 text-center text-[0.6875rem] font-body text-muted-foreground hover:border-primary/40 disabled:hover:border-border">
            Nada ainda.{podeEditar && <><br />Toque pra criar.</>}
          </button>
        )}
        {podeEditar && !marcando && botaoSubir(dia)}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <p className="font-display font-bold text-lg mr-auto">{titulo}</p>
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => { const x = somaDias(inicio, -7); setInicio(x); setDiaCel(x); }}>
          <ChevronLeft className="h-4 w-4" /><span className="hidden sm:inline ml-1">Semana anterior</span>
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => { const x = segundaDe(hoje); setInicio(x); setDiaCel(hoje); }}>Hoje</Button>
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => { const x = somaDias(inicio, 7); setInicio(x); setDiaCel(x); }}>
          <span className="hidden sm:inline mr-1">Próxima</span><ChevronRight className="h-4 w-4" />
        </Button>
        {/* Walter, 24/12/2026: figurinhas pra copiar e colar no story do cliente. */}
        <BotaoFigurinhas />
        {podeEditar && (
          /* Gabriela, 14/12/2026: o botão agora abre a escolha do período (semana,
             mês ou datas) e sai com o link da agenda pronto. */
          <div className="flex w-full gap-2 sm:w-auto">
            <Button type="button" variant="outline" size="sm" aria-pressed={marcando} className={cn("rounded-full", marcando && "flex-1")} onClick={() => (marcando ? pararDeMarcar() : setMarcando(true))}>
              {marcando ? <><X className="h-3.5 w-3.5 mr-1.5" /> Cancelar seleção</> : <><ListChecks className="h-3.5 w-3.5 mr-1.5" /> Selecionar</>}
            </Button>
            {!marcando && (
              <Button type="button" size="sm" className="min-w-0 flex-1 rounded-full" onClick={() => { setSelecao(null); setEnviarAberto(true); }}>
                <Send className="h-3.5 w-3.5 mr-1.5 shrink-0" /> {ehCria ? "Mandar pra aprovação" : "Enviar pro cliente aprovar"}{rascunhos.length ? ` (${rascunhos.length})` : ""}
              </Button>
            )}
          </div>
        )}
      </div>
      {clienteId && <LinksDoClienteStories clientId={clienteId} podeEditar={podeEditar} />}
      {marcando ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-[0.8125rem] font-body text-muted-foreground">
            {idsMarcaveis().length ? "Toque nos stories pra mandar pra aprovação ou salvar as mídias." : "Nenhum story desta semana pra marcar."}
          </p>
          {botaoMarcar(idsMarcaveis(), "Semana toda")}
        </div>
      ) : <p className="text-[0.8125rem] font-body text-muted-foreground">{resumo}</p>}

      {atrasados.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/40">
          <p className="mb-2 text-[0.8125rem] font-body text-red-900 dark:text-red-100">
            <b>{atrasados.length === 1 ? "1 story não saiu na data" : `${atrasados.length} stories não saíram na data`}.</b>
            {podeEditar && " Arraste pro dia novo, ou marque que já saiu."}
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {atrasados.map((p) => (
              <div key={p.id} {...arraste(p)} className={cn("flex shrink-0 items-center gap-1 rounded-xl border border-border bg-card py-1 pl-3 pr-1", podeEditar && "cursor-grab active:cursor-grabbing", arrastando === p.id && "opacity-50")}>
                <button type="button" onClick={() => onAbrir(p)} className="min-h-[40px] max-w-[170px] text-left">
                  <span className="block truncate text-[0.75rem] font-body font-semibold text-foreground">{p.title || "Story"}</span>
                  <span className="block text-[0.6875rem] font-body text-muted-foreground">era {fmtDia(p.scheduled_date!)}{p.scheduled_time ? `, ${p.scheduled_time.slice(0, 5)}` : ""}</span>
                </button>
                {podeEditar && (
                  <>
                    <AlcaMover mover={toque} id={p.id} className="h-10 w-10" />
                    <button type="button" onClick={() => onMarcarSaiu(p.id)} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2 text-[0.75rem] font-body font-bold text-green-800 hover:bg-green-50 dark:text-green-300">
                      <Check className="h-3.5 w-3.5" /> Já saiu
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {toque.banner}

      {/* Computador: as 7 colunas. Celular: escolhe o dia e vê a lista. */}
      <div className="hidden md:grid grid-cols-7 gap-2">
        {dias.map((dia, i) => coluna(dia, i))}
      </div>
      <div className="md:hidden space-y-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {dias.map((dia, i) => {
            const qtd = stories.filter((p) => p.scheduled_date === dia).length;
            return (
              <button key={dia} type="button" {...alvo(dia)} onClick={() => { if (!toque.soltarEm(dia)) setDiaCel(dia); }}
                className={cn("relative shrink-0 rounded-xl px-3 py-2 text-center min-w-[52px]", aceso(dia) && "ring-2 ring-primary ring-inset", diaCel === dia ? "bg-foreground text-background" : "bg-muted text-foreground")}>
                <span className="block text-[0.625rem] font-bold uppercase">{DIAS[i]}</span>
                <span className="block text-[0.9375rem] font-display font-bold leading-tight">{parseDateOnly(dia).getDate()}</span>
                <span className={cn("block text-[0.625rem]", diaCel === dia ? "opacity-80" : "text-muted-foreground")}>
                  {marcando && qtd ? `${stories.filter((p) => p.scheduled_date === dia && marcados.includes(p.id)).length}/${qtd}` : qtd || "·"}
                </span>
                {recadosDo(dia).some((r) => r.autor === "cliente" && !r.resolvido_em) && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500" aria-label="Recado do cliente" />}
              </button>
            );
          })}
        </div>
        {podeEditar && !marcando && botaoSubir(diaCel)}
        {marcando && <div className="grid">{botaoMarcar(idsMarcaveis(diaCel), "Marcar o dia todo")}</div>}
        {botaoRecados(diaCel)}
        <div className="grid grid-cols-2 gap-2">
          {stories.filter((p) => p.scheduled_date === diaCel).map(card)}
          {podeEditar && !marcando && (
            <button type="button" onClick={() => onNovo(diaCel)}
              className="aspect-[9/16] rounded-xl border-2 border-dashed border-border grid place-items-center text-[0.75rem] font-body text-muted-foreground">
              <span><Plus className="h-5 w-5 mx-auto mb-1" />Novo story</span>
            </button>
          )}
        </div>
      </div>

      {semData.length > 0 && (
        <div className="rounded-2xl border border-dashed border-border p-3">
          <p className="text-[0.75rem] font-body font-bold text-muted-foreground mb-2">Stories sem data ({semData.length}): {podeEditar ? "arraste pro dia, ou abra e escolha." : "ainda sem dia marcado."}</p>
          <div className="flex gap-2 overflow-x-auto">
            {semData.map((p) => (
              <span key={p.id} className="flex shrink-0 items-center gap-1">
                <button type="button" {...arraste(p)} onClick={() => onAbrir(p)} className={cn("min-h-[40px] max-w-[200px] truncate rounded-xl border border-border bg-card px-3 py-2 text-[0.75rem] font-body font-semibold", podeEditar && "cursor-grab active:cursor-grabbing", arrastando === p.id && "opacity-50")}>{p.title || "Story"}</button>
                {podeEditar && <AlcaMover mover={toque} id={p.id} className="h-10 w-10" />}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Reserva o espaço da barra: sem isso ela cobria a última linha de cards. */}
      {marcando && <div aria-hidden className="h-16" />}
      {marcando && createPortal(
        <div className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 flex items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-background shadow-2xl md:inset-x-auto md:bottom-5 md:left-1/2 md:w-[min(520px,calc(100vw-8rem))] md:-translate-x-1/2">
          <p aria-live="polite" className="min-w-0 flex-1 text-[0.8125rem] font-body font-extrabold">
            {marcados.length === 0 ? "Nenhum marcado" : `${marcados.length} ${marcados.length === 1 ? "marcado" : "marcados"}`}
          </p>
          {/* Salvar: celular manda pra Galeria; computador baixa os arquivos. */}
          {celular ? (
            <SalvarNoCelular midias={midiasMarcadas} titulo={`stories ${titulo}`} gatilho={(abrir) => (
              <Button type="button" size="sm" className="min-h-[40px] shrink-0 rounded-full bg-background text-foreground hover:bg-background/90" onClick={abrir}>
                <Download className="mr-1.5 h-3.5 w-3.5" /> Salvar
              </Button>
            )} />
          ) : (
            <Button type="button" size="sm" className="min-h-[40px] shrink-0 rounded-full bg-background text-foreground hover:bg-background/90" disabled={!midiasMarcadas.length || !!baixando}
              onClick={() => void baixarNoComputador()}>
              {baixando ? <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> {baixando.feitos} de {baixando.total}</>
                : <><Download className="mr-1.5 h-3.5 w-3.5" /> Salvar{midiasMarcadas.length ? ` (${midiasMarcadas.length})` : ""}</>}
            </Button>
          )}
          {podeEditar && (
            <Button type="button" size="sm" className="min-h-[40px] shrink-0 rounded-full" disabled={!marcadosValidos.length}
              onClick={() => { setSelecao(marcadosValidos); setEnviarAberto(true); }}>
              <Send className="mr-1.5 h-3.5 w-3.5" /> Mandar{marcadosValidos.length && marcadosValidos.length !== marcados.length ? ` (${marcadosValidos.length})` : ""}
            </Button>
          )}
        </div>, document.body)}

      <input ref={inputRef} type="file" multiple hidden accept={ehCria ? "image/*,.heic,.heif" : "image/*,video/*,.heic,.heif"} onChange={(e) => void subirFotos(e)} />

      <EnviarStoriesDialog aberto={enviarAberto} onFechar={() => setEnviarAberto(false)} semana={inicio} selecao={selecao} ehCria={ehCria} podeLink={podeLink}
        stories={(posts as PostStory[]).filter((p) => ehStory(p.format) && p.approval_status !== "arquivado")}
        ehRascunho={(id) => {
          const p = (posts as PostStory[]).find((x) => x.id === id);
          if (!p || jaPublicado(p)) return false;
          if (selecao) return podeMarcar(p);
          return ehCria ? RASCUNHO_CRIA.includes(p.status ?? "ideia") : !p.approval_status || p.approval_status === "em_producao";
        }}
        onEnviar={async (ids, de, ate) => {
          const url = await onEnviar(ids, de, ate);
          if (selecao) pararDeMarcar();
          return url;
        }} />
      {onNota && <NotaDoStoryDialog story={notaDe} links={linksCliente} onFechar={() => setNotaDe(null)} onSalvar={onNota} />}
      {recados && <RecadosDoDiaDialog dia={recadosDe} onFechar={() => setRecadosDe(null)} dados={recados} podeEditar={podeEditar} />}
    </div>
  );
}
