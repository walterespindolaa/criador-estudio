import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, ImageOff, Loader2, MessageCircle, PenLine, Play, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { isVideoMedia } from "@/lib/driveMedia";
import { hojeBR, parseDateOnly } from "@/lib/date-br";
import { DIAS_SEMANA, ddmm, diaPorExtenso, primeiroDoMes, semanasDoIntervalo, somaDias, ultimoDoMes } from "@/lib/agendaCliente";
import { cn } from "@/lib/utils";
import { imagemDoPost } from "@/components/aprovar/PortalVisoes";
import type { PortalPost } from "@/pages/AprovarPortal";

/* ═══════════════════════════════════════════════════════════════════════════
   AGENDA DO CLIENTE (Gabriela, 14/12/2026)

   "O cliente precisa ver os stories nesse formato", "não só a semana: o mês todo
   se eu escolher o intervalo", "também precisa de visualização em agenda", "pode
   deixar comentários nos dias, fazer solicitações e aprovar, mas de uma maneira
   mais simples".

   As mesmas colunas por dia que a social mídia usa, com as peças em 9:16. Um
   toque na peça abre ela grande com dois botões: aprovar ou pedir mudança. Cada
   dia tem o seu "Comentar". No celular os dias descem um embaixo do outro e as
   peças do dia correm de lado: sete colunas em 390px ninguém lê.
   ═══════════════════════════════════════════════════════════════════════════ */

type AnyRpc = (fn: string, args?: Record<string, unknown>) => ReturnType<typeof supabase.rpc>;
const sbRpc = supabase.rpc.bind(supabase) as unknown as AnyRpc;

export type ItemAgenda = {
  post_id: string | null; title: string | null; format: string | null;
  scheduled_date: string; scheduled_time: string | null;
  estado: "em_producao" | "pendente" | "ajuste_solicitado" | "aprovado" | "publicado";
  nao_saiu: boolean; cover_url: string | null; media: PortalPost["media"];
};
type Recado = { id: string; dia: string; autor: "cliente" | "equipe"; tipo: "comentario" | "pedido"; texto: string; resolvido: boolean; created_at: string };

const ESTADO: Record<ItemAgenda["estado"], { rotulo: string; cls: string }> = {
  pendente: { rotulo: "Pra aprovar", cls: "bg-amber-100 text-amber-900" },
  ajuste_solicitado: { rotulo: "Você pediu mudança", cls: "bg-orange-100 text-orange-900" },
  aprovado: { rotulo: "Aprovado", cls: "bg-green-100 text-green-800" },
  publicado: { rotulo: "Publicado", cls: "bg-green-700 text-white" },
  em_producao: { rotulo: "Em produção", cls: "bg-muted text-muted-foreground" },
};
const FORMATO: Record<string, string> = {
  story: "Story", stories: "Story", reels: "Reels", reel: "Reels", carrossel: "Carrossel", carousel: "Carrossel", video: "Vídeo",
};
const nomeFormato = (f: string | null) => (f ? FORMATO[f.toLowerCase()] ?? "Post" : "Post");

export function useAgendaDoToken(token: string | undefined, ligado: boolean) {
  return useQuery({
    queryKey: ["portal-agenda", token],
    enabled: !!token && ligado,
    queryFn: async (): Promise<ItemAgenda[]> => {
      const { data, error } = await sbRpc("agenda_by_token", { _token: token });
      if (error) throw error;
      return (data as unknown as ItemAgenda[]) ?? [];
    },
  });
}

function Peca({ item, brand, onAbrir }: { item: ItemAgenda; brand: string; onAbrir?: () => void }) {
  const [falhou, setFalhou] = useState(false);
  const producao = item.estado === "em_producao";
  const src = producao ? null : imagemDoPost(
    { post_id: item.post_id ?? "", media: item.media } as PortalPost,
    item.cover_url && item.post_id ? { [item.post_id]: item.cover_url } : {},
  );
  const e = item.nao_saiu ? { rotulo: "Não saiu", cls: "bg-red-100 text-red-800" } : ESTADO[item.estado];
  const video = !producao && !!item.media[0] && isVideoMedia(item.media[0]);
  const conteudo = (
    <>
      <span className={cn("relative block aspect-[9/16] w-full overflow-hidden rounded-xl", producao && "border-2 border-dashed")}
        style={producao ? { borderColor: `${brand}66`, background: `${brand}0d` } : { background: `${brand}1f` }}>
        {src && !falhou
          ? <img src={src} alt="" loading="lazy" onError={() => setFalhou(true)} className="absolute inset-0 h-full w-full object-cover" />
          : <span className="absolute inset-0 grid place-items-center text-muted-foreground">{producao ? <PenLine className="h-5 w-5" /> : <ImageOff className="h-5 w-5" />}</span>}
        {video && <span className="absolute left-1/2 top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white"><Play className="h-4 w-4 fill-current" /></span>}
        {item.scheduled_time && <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[0.6875rem] font-body font-bold leading-none text-white">{item.scheduled_time.slice(0, 5)}</span>}
      </span>
      <span className="mt-1.5 line-clamp-2 block text-[0.8125rem] font-body font-semibold leading-tight text-foreground">
        {producao ? nomeFormato(item.format) : item.title || nomeFormato(item.format)}
      </span>
      <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-[0.6875rem] font-body font-bold leading-tight", e.cls)}>{e.rotulo}</span>
    </>
  );
  return onAbrir
    ? <button type="button" onClick={onAbrir} aria-label={`${item.title || nomeFormato(item.format)}, ${ddmm(item.scheduled_date)}, ${e.rotulo}`} className="block w-full min-w-0 rounded-xl text-left">{conteudo}</button>
    : <div className="min-w-0">{conteudo}</div>;
}

export function PortalAgenda({ token, itens, posts, brand, periodo, desenhar, ocupado, onAprovar, onAjustar, onAbrirNaLista, motivoErro, coresDaMarca }: {
  token: string;
  itens: ItemAgenda[];
  posts: PortalPost[];
  brand: string;
  periodo: { inicio: string; fim: string } | null;
  /** A peça grande, com a mesma moldura da lista. */
  desenhar: (p: PortalPost) => ReactNode;
  ocupado: boolean;
  onAprovar: (id: string) => Promise<unknown>;
  onAjustar: (id: string, texto: string) => Promise<unknown>;
  onAbrirNaLista: (id: string) => void;
  motivoErro: (e: unknown, acao: string) => string;
  /** O popup abre fora da página (portal do Radix) e perdia a cor do cliente. */
  coresDaMarca: CSSProperties;
}) {
  const qc = useQueryClient();
  const hoje = hojeBR();

  /* Link de período curto (semana, quinzena, mês) mostra tudo de uma vez. Sem
     período, ou com um bem longo, vai de mês em mês. */
  const inteiro = !!periodo && periodo.fim <= somaDias(periodo.inicio, 45);
  const [mes, setMes] = useState(() => {
    const alvo = itens.find((i) => i.estado === "pendente")?.scheduled_date
      ?? itens.find((i) => i.scheduled_date >= hoje)?.scheduled_date ?? itens[itens.length - 1]?.scheduled_date ?? hoje;
    return primeiroDoMes(alvo);
  });
  let ini = inteiro ? periodo!.inicio : mes;
  let fim = inteiro ? periodo!.fim : ultimoDoMes(mes);
  if (!inteiro && periodo) { if (periodo.inicio > ini) ini = periodo.inicio; if (periodo.fim < fim) fim = periodo.fim; }
  const andar = (n: number) => setMes((m) => primeiroDoMes(n > 0 ? somaDias(ultimoDoMes(m), 1) : somaDias(m, -1)));

  const porDia = useMemo(() => {
    const m = new Map<string, ItemAgenda[]>();
    for (const i of itens) m.set(i.scheduled_date, [...(m.get(i.scheduled_date) ?? []), i]);
    return m;
  }, [itens]);
  const visiveis = itens.filter((i) => i.scheduled_date >= ini && i.scheduled_date <= fim);
  const pendentes = visiveis.filter((i) => i.estado === "pendente" && i.post_id);

  // ── Recados do dia ─────────────────────────────────────────────────────────
  const recadosQ = useQuery({
    queryKey: ["portal-recados-dia", token],
    queryFn: async (): Promise<Recado[]> => {
      const { data, error } = await sbRpc("recados_dia_by_token", { _token: token });
      if (error) throw error;
      return (data as unknown as Recado[]) ?? [];
    },
  });
  const recadosDo = (dia: string) => (recadosQ.data ?? []).filter((r) => r.dia === dia);
  const [diaAberto, setDiaAberto] = useState<string | null>(null);
  const [tipo, setTipo] = useState<Recado["tipo"]>("comentario");
  const [texto, setTexto] = useState("");
  const enviarRecado = useMutation({
    mutationFn: async () => {
      const { error } = await sbRpc("enviar_recado_dia_by_token", { _token: token, _dia: diaAberto, _texto: texto.trim(), _tipo: tipo });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(tipo === "pedido" ? "Pedido enviado!" : "Comentário enviado!");
      setTexto(""); setTipo("comentario");
      void qc.invalidateQueries({ queryKey: ["portal-recados-dia", token] });
    },
    onError: (e) => toast.error(/limite_do_dia/.test(String((e as { message?: string })?.message))
      ? "Você já mandou bastante recado hoje. Guarde este pra amanhã." : motivoErro(e, "Enviar")),
  });

  // ── Peça aberta ────────────────────────────────────────────────────────────
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const [ajuste, setAjuste] = useState("");
  useEffect(() => { setPedindo(false); setAjuste(""); }, [abertoId]);
  const aberto = posts.find((p) => p.post_id === abertoId) ?? null;
  const podeAbrir = (i: ItemAgenda) => !!i.post_id && posts.some((p) => p.post_id === i.post_id);
  const fila = visiveis.filter(podeAbrir);
  const pos = fila.findIndex((i) => i.post_id === abertoId);
  // Depois de aprovar vai sozinho pra próxima que falta; acabou, fecha.
  const seguir = (id: string) => {
    const i = fila.findIndex((x) => x.post_id === id);
    const prox = [...fila.slice(i + 1), ...fila.slice(0, Math.max(i, 0))].find((x) => x.estado === "pendente" && x.post_id !== id);
    setAbertoId(prox?.post_id ?? null);
  };
  // O erro já vira aviso na tela mãe; aqui só não avança.
  const aprovar = async (id: string) => { try { await onAprovar(id); seguir(id); } catch { /* avisado */ } };
  const ajustar = async (id: string) => { try { await onAjustar(id, ajuste.trim()); seguir(id); } catch { /* avisado */ } };

  // Aprovar tudo pede um segundo toque: vale pra todas as peças do período.
  const [confirmar, setConfirmar] = useState(false);
  const [aprovandoTodos, setAprovandoTodos] = useState(false);
  const aprovarTodos = async () => {
    setAprovandoTodos(true);
    try { for (const i of pendentes) await onAprovar(i.post_id!); }
    catch { /* avisado na tela mãe; para no primeiro que falhar */ }
    finally { setAprovandoTodos(false); setConfirmar(false); }
  };

  const dentro = (dia: string) => dia >= ini && dia <= fim;
  const botaoComentar = (dia: string) => {
    const n = recadosDo(dia).length;
    return (
      <button type="button" onClick={() => setDiaAberto(dia)} aria-label={`Comentar no dia ${ddmm(dia)}`}
        className={cn("inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-[0.75rem] font-body font-bold lg:w-full lg:justify-center lg:px-1",
          n ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted")}>
        <MessageCircle className="h-3.5 w-3.5 shrink-0" /> {n ? `${n} ${n === 1 ? "recado" : "recados"}` : "Comentar"}
      </button>
    );
  };
  const peca = (i: ItemAgenda, k: number) => (
    <Peca key={i.post_id ?? `prod-${i.scheduled_date}-${k}`} item={i} brand={brand} onAbrir={podeAbrir(i) ? () => setAbertoId(i.post_id) : undefined} />
  );

  const semanas = semanasDoIntervalo(ini, fim);
  // Celular: só os dias com alguma coisa, mais hoje em diante. Um mês de dias
  // vazios empurrava o que importa pra fora da tela.
  const diasCelular = semanas.flat().filter((d) => dentro(d) && (porDia.has(d) || recadosDo(d).length > 0 || (inteiro && semanas.length <= 2)));

  return (
    <div>
      {!inteiro && (
        <div className="mb-4 flex items-center justify-center gap-3">
          <button type="button" onClick={() => andar(-1)} disabled={!!periodo && periodo.inicio >= mes} aria-label="Mês anterior" className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
          <p className="min-w-[150px] text-center font-display text-base font-extrabold text-foreground">
            {(() => { const t = parseDateOnly(mes).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); })()}
          </p>
          <button type="button" onClick={() => andar(1)} disabled={!!periodo && periodo.fim <= ultimoDoMes(mes)} aria-label="Próximo mês" className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
        </div>
      )}

      {pendentes.length > 0 ? (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-3xl border border-border bg-card px-4 py-3.5">
          <div className="min-w-0 flex-1 basis-48">
            <p className="font-display text-[0.9375rem] font-extrabold text-foreground">{pendentes.length} pra aprovar{inteiro ? `, de ${ddmm(ini)} a ${ddmm(fim)}` : ""}</p>
            <p className="text-[0.8125rem] font-body text-muted-foreground">Toque numa peça pra ver grande, aprovar ou pedir mudança.</p>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <Button variant="outline" className="h-11 flex-1 rounded-full" onClick={() => setAbertoId(pendentes[0].post_id)} disabled={aprovandoTodos}>Ver uma a uma</Button>
            {confirmar ? (
              <Button className="h-11 flex-1 rounded-full bg-green-700 text-white hover:bg-green-800" onClick={() => void aprovarTodos()} disabled={aprovandoTodos}>
                {aprovandoTodos ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />} Confirmar {pendentes.length}
              </Button>
            ) : (
              <Button className="h-11 flex-1 rounded-full" onClick={() => setConfirmar(true)}>Aprovar tudo</Button>
            )}
          </div>
        </div>
      ) : visiveis.length === 0 ? (
        <p className="mb-5 rounded-3xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm font-body text-muted-foreground">Nenhum conteúdo marcado neste período.</p>
      ) : null}

      {/* Computador: uma faixa de sete colunas por semana. */}
      <div className="hidden space-y-4 lg:block">
        {semanas.map((semana) => (
          <div key={semana[0]} className="grid grid-cols-7 gap-2">
            {semana.map((dia, i) => (
              <section key={dia} aria-label={diaPorExtenso(dia)}
                className={cn("flex min-w-0 flex-col gap-2.5 rounded-2xl p-2", dentro(dia) ? "bg-card border border-border" : "opacity-40", dia === hoje && "ring-2 ring-primary/50")}>
                <p className="px-0.5 text-[0.75rem] font-body font-bold text-muted-foreground">{DIAS_SEMANA[i]} <span className="font-display text-sm text-foreground">{ddmm(dia)}</span></p>
                {dentro(dia) && (porDia.get(dia) ?? []).map(peca)}
                {dentro(dia) && <div className="mt-auto">{botaoComentar(dia)}</div>}
              </section>
            ))}
          </div>
        ))}
      </div>

      {/* Celular: um dia embaixo do outro, peças correndo de lado. */}
      <div className="space-y-3 lg:hidden">
        {diasCelular.map((dia) => {
          const doDia = porDia.get(dia) ?? [];
          return (
            <section key={dia} aria-label={diaPorExtenso(dia)} className={cn("rounded-3xl border border-border bg-card py-3", dia === hoje && "border-primary")}>
              <div className="flex items-center justify-between gap-2 px-3.5">
                <p className="min-w-0 truncate font-display text-[0.9375rem] font-extrabold text-foreground">{diaPorExtenso(dia)}</p>
                <span className="shrink-0">{botaoComentar(dia)}</span>
              </div>
              {doDia.length > 0 ? (
                <div className="mt-1.5 flex snap-x gap-2.5 overflow-x-auto px-3.5 pb-1 scroll-px-3.5">
                  {doDia.map((i, k) => <div key={i.post_id ?? `p-${k}`} className="w-[132px] shrink-0 snap-start">{peca(i, k)}</div>)}
                </div>
              ) : <p className="px-3.5 text-[0.8125rem] font-body text-muted-foreground">Nada marcado.</p>}
            </section>
          );
        })}
      </div>

      {/* A peça grande, com os dois botões. */}
      <Dialog open={!!aberto} onOpenChange={(o) => { if (!o) setAbertoId(null); }}>
        <DialogContent style={coresDaMarca} className="p-4 sm:max-w-md sm:p-5">
          {aberto && (
            <>
              <DialogHeader className="pr-8 text-left">
                <DialogTitle className="truncate font-display text-base">{aberto.title || nomeFormato(aberto.format)}</DialogTitle>
                <DialogDescription>
                  {aberto.scheduled_date ? diaPorExtenso(aberto.scheduled_date) : "Sem data"}{aberto.scheduled_time ? `, ${aberto.scheduled_time.slice(0, 5)}` : ""}
                </DialogDescription>
              </DialogHeader>
              <div className="flex items-center justify-center gap-1.5">
                <button type="button" disabled={pos <= 0} onClick={() => setAbertoId(fila[pos - 1].post_id)} aria-label="Anterior" className="grid h-11 w-9 shrink-0 place-items-center rounded-full hover:bg-muted disabled:opacity-25"><ChevronLeft className="h-5 w-5" /></button>
                {/* A altura manda: em 390px os botões de baixo têm que aparecer sem rolar. */}
                <div key={aberto.post_id} className="min-w-0 flex-1" style={{ maxWidth: "min(270px, calc((100dvh - 330px) * 0.5625))", minWidth: 150 }}>{desenhar(aberto)}</div>
                <button type="button" disabled={pos < 0 || pos >= fila.length - 1} onClick={() => setAbertoId(fila[pos + 1].post_id)} aria-label="Próxima" className="grid h-11 w-9 shrink-0 place-items-center rounded-full hover:bg-muted disabled:opacity-25"><ChevronRight className="h-5 w-5" /></button>
              </div>
              {aberto.caption && (aberto.format || "").toLowerCase() !== "story" && (
                <p className="max-h-32 overflow-y-auto whitespace-pre-wrap text-[0.8125rem] font-body leading-snug text-foreground">{aberto.caption}</p>
              )}
              {aberto.approval_status === "ajuste_solicitado" && aberto.last_comment && aberto.last_comment_role === "cliente_externo" && (
                <p className="whitespace-pre-wrap rounded-2xl bg-orange-50 px-3.5 py-2.5 text-[0.8125rem] font-body text-orange-900"><b>Você pediu:</b> {aberto.last_comment}</p>
              )}
              {aberto.approval_status === "aprovado" ? (
                <p className="flex items-center justify-center gap-2 rounded-2xl bg-green-50 px-4 py-3 text-sm font-body font-bold text-green-800"><Check className="h-4 w-4" /> Aprovado</p>
              ) : pedindo ? (
                <div className="space-y-2">
                  <Textarea autoFocus value={ajuste} onChange={(e) => setAjuste(e.target.value)} maxLength={2000} rows={3} aria-label="O que você quer mudar" placeholder="O que você quer mudar?" className="rounded-2xl text-base sm:text-sm" />
                  <div className="flex gap-2">
                    <Button variant="ghost" className="h-12 rounded-2xl" onClick={() => setPedindo(false)} disabled={ocupado}>Voltar</Button>
                    <Button className="h-12 flex-1 rounded-2xl" disabled={ocupado || !ajuste.trim()} onClick={() => void ajustar(aberto.post_id)}>
                      {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar pedido"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button variant="secondary" className="h-12 rounded-2xl" onClick={() => setPedindo(true)} disabled={ocupado}><RotateCcw className="mr-1.5 h-4 w-4" /> Pedir mudança</Button>
                  <Button className="h-12 flex-1 rounded-2xl font-bold" onClick={() => void aprovar(aberto.post_id)} disabled={ocupado}>
                    {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Check className="mr-1.5 h-4 w-4" /> Aprovar</>}
                  </Button>
                </div>
              )}
              <button type="button" onClick={() => { const id = aberto.post_id; setAbertoId(null); onAbrirNaLista(id); }}
                className="mx-auto min-h-[36px] text-[0.8125rem] font-body font-semibold text-muted-foreground underline underline-offset-2">Ver todos os detalhes</button>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Comentar no dia. */}
      <Dialog open={!!diaAberto} onOpenChange={(o) => { if (!o) { setDiaAberto(null); setTexto(""); } }}>
        <DialogContent style={coresDaMarca} className="sm:max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle className="font-display">{diaAberto ? diaPorExtenso(diaAberto) : ""}</DialogTitle>
            <DialogDescription>Fale do dia inteiro, ou peça alguma coisa pra ele.</DialogDescription>
          </DialogHeader>
          {diaAberto && recadosDo(diaAberto).length > 0 && (
            <ul className="max-h-56 space-y-2 overflow-y-auto">
              {recadosDo(diaAberto).map((r) => (
                <li key={r.id} className={cn("rounded-2xl px-3.5 py-2.5 text-sm font-body", r.autor === "cliente" ? "ml-6 bg-primary/10" : "mr-6 bg-muted")}>
                  <p className="text-[0.75rem] font-bold text-muted-foreground">{r.autor === "cliente" ? (r.tipo === "pedido" ? "Seu pedido" : "Você") : "Sua social mídia"}{r.resolvido ? ", resolvido" : ""}</p>
                  <p className="whitespace-pre-wrap break-words text-foreground">{r.texto}</p>
                </li>
              ))}
            </ul>
          )}
          <div role="radiogroup" aria-label="Tipo do recado" className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
            {([["comentario", "Comentário"], ["pedido", "Pedido"]] as const).map(([v, nome]) => (
              <button key={v} type="button" role="radio" aria-checked={tipo === v} onClick={() => setTipo(v)}
                className={cn("min-h-[44px] rounded-xl text-[0.8125rem] font-body font-bold", tipo === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>{nome}</button>
            ))}
          </div>
          <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} rows={3} aria-label="Seu recado"
            placeholder={tipo === "pedido" ? "Ex.: queria um story da promoção neste dia" : "Ex.: neste dia a loja fecha mais cedo"} className="rounded-2xl text-base sm:text-sm" />
          <Button className="h-12 rounded-2xl" disabled={!texto.trim() || enviarRecado.isPending} onClick={() => enviarRecado.mutate()}>
            {enviarRecado.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Send className="mr-1.5 h-4 w-4" /> Enviar</>}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
