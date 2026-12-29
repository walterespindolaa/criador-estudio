import { useState } from "react";
import { Send, Link2, Check, Loader2, Trash2, Clock, MessageSquare, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { confirmar } from "@/components/shared/Confirm";
import { cenasParaTexto, type CaptureScene, type CaptureScript } from "@/hooks/useCaptureScripts";
import {
  useScriptApprovals, useCreateScriptApproval, useApplyScriptApproval, useDeleteScriptApproval,
  mudancasDoItem, itemFoiTocado, type ScriptApproval, type ScriptApprovalItem,
} from "@/hooks/useScriptApprovals";
import { PreviaWhatsApp } from "@/components/shared/PreviaWhatsApp";
import { origemPublica } from "@/lib/nativo";

/* ═══════════════════════════════════════════════════════════════════════════
   ENVIAR OS ROTEIROS PRO CLIENTE E RECEBER DE VOLTA

   O botão gera o link e copia. Quando o cliente finaliza, aparece aqui um
   painel com o que ele mudou, lado a lado com o texto original, e um botão que
   aplica tudo de uma vez no roteiro de verdade.
   ═══════════════════════════════════════════════════════════════════════════ */

const textoDe = (titulo: string | null, conteudo: string | null, cenas: CaptureScene[] | null) => {
  const c = Array.isArray(cenas) && cenas.length ? cenasParaTexto(cenas) : (conteudo ?? "");
  return c.trim();
};

/* O QUE VAI NO LINK (Gabriela, 23/09/2026: "aqui tem 5 / aqui tem 6, porque
   está puxando esse primeiro que é de outro dia e não do dia específico").

   O botão só existia na PASTA do cliente, e de lá ele manda o mês inteiro. Faz
   sentido pra quem planeja o mês, mas não pra quem vai gravar amanhã: o cliente
   recebia roteiro de uma gravação que já passou misturado com os de amanhã, e
   ficava sem saber o que revisar.

   Agora o mesmo botão serve nos dois lugares, e QUEM CHAMA decide o recorte:
   a pasta passa o mês, o card do dia passa só os roteiros daquele dia. O
   `escopo` existe só pra escrever a verdade no rótulo e no aviso, porque o
   erro anterior não foi técnico, foi de expectativa: ela clicou achando que
   mandava um recorte e mandava outro. */
export function BotaoEnviarAprovacao({
  month, crmClientId, clientName, roteiros, className, titulo, escopo = "mes",
}: {
  month: string;
  crmClientId?: string | null;
  clientName?: string | null;
  roteiros: CaptureScript[];
  className?: string;
  /** Nome do envio, que o cliente lê no topo da página. Ex.: "Roteiros de 24/09". */
  titulo?: string;
  escopo?: "mes" | "dia";
}) {
  const criar = useCreateScriptApproval();
  const doDia = escopo === "dia";

  const enviar = async () => {
    if (roteiros.length === 0) {
      toast.error(doDia ? "Escreva pelo menos um roteiro desta gravação." : "Escreva pelo menos um roteiro deste mês.");
      return;
    }
    try {
      const a = await criar.mutateAsync({ month, crmClientId, clientName, roteiros, title: titulo });
      const url = `${origemPublica()}/roteiros/${a.token}`;
      const quantos = `${roteiros.length} ${roteiros.length === 1 ? "roteiro" : "roteiros"}`;
      try { await navigator.clipboard.writeText(url); toast.success(`Link copiado com ${quantos}. Mande pro cliente revisar.`); }
      catch { toast.success(`Link gerado com ${quantos}.`); }
    } catch { /* o hook já avisa */ }
  };

  return (
    <Button size="sm" variant="outline" onClick={() => void enviar()} disabled={criar.isPending || roteiros.length === 0}
      className={cn("rounded-xl h-9", className)}
      title={roteiros.length === 0
        ? (doDia ? "Escreva pelo menos um roteiro desta gravação." : "Escreva pelo menos um roteiro deste mês.")
        : `Gera um link onde o cliente lê ${doDia ? "os roteiros DESTA gravação" : "os roteiros do MÊS INTEIRO"} (${roteiros.length}), ajusta o texto e a ordem, e devolve pra você conferir.`}>
      {criar.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Send className="h-3.5 w-3.5 mr-1.5" />}
      {/* O rótulo diz o recorte: era "Enviar pro cliente" nos dois, e a pessoa
          não tinha como saber o que ia junto. */}
      {/* Em 390px a barra do dia não cabe o rótulo inteiro (Gabriela, 07/12/2026). */}
      {doDia
        ? <><span className="sm:hidden">Enviar ({roteiros.length})</span><span className="hidden sm:inline">Enviar esta gravação ({roteiros.length})</span></>
        : `Enviar o mês (${roteiros.length})`}
    </Button>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   ESCOLHER O QUE VAI NO LINK (Gabriela, 23/09/2026: "ainda não deu de
   selecionar a data")

   O botão da pasta mandava o mês inteiro e pronto. Botei um botão por dia
   dentro do card da gravação, mas ele só aparece quando o dia JÁ TEM roteiro,
   e pra usá-lo ela tinha que rolar até o dia certo e abrir o card. Continuava
   sem um lugar onde ela escolhe a data ANTES de gerar o link.

   Agora o botão da pasta abre uma escolha: o mês inteiro, uma gravação
   específica, ou os roteiros que ainda não têm dia marcado. Cada linha mostra
   a data e quantos roteiros vão junto, então ela confere o número antes de
   mandar, em vez de descobrir depois abrindo o link como cliente.
   ═══════════════════════════════════════════════════════════════════════════ */
type CapturaLeve = { id: string; capture_date: string; capture_time: string | null };
const ddmmDe = (iso: string) => { const [, m, d] = iso.split("-"); return `${d}/${m}`; };

export function BotaoEnviarEscolhendo({
  month, mesLabel, crmClientId, clientName, roteiros, caps, className,
}: {
  month: string;
  /** "setembro de 2026", só pra escrever o nome do envio do mês. */
  mesLabel: string;
  crmClientId?: string | null;
  clientName?: string | null;
  /** Todos os roteiros do mês (a mesma lista que vai no guia em PDF). */
  roteiros: CaptureScript[];
  /** As gravações marcadas do mês, pra virarem opção de recorte. */
  caps: CapturaLeve[];
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [escolha, setEscolha] = useState<string>("mes");
  const criar = useCreateScriptApproval();

  // Uma opção por gravação (com quantos roteiros tem), mais os sem dia marcado.
  const porCaptura = new Map<string, CaptureScript[]>();
  const soltos: CaptureScript[] = [];
  for (const r of roteiros) {
    if (r.capture_id) porCaptura.set(r.capture_id, [...(porCaptura.get(r.capture_id) ?? []), r]);
    else soltos.push(r);
  }
  const opcoes = [
    { valor: "mes", rotulo: "O mês inteiro", detalhe: mesLabel, lista: roteiros, titulo: `Roteiros de ${mesLabel}` },
    ...[...caps]
      .sort((a, b) => a.capture_date.localeCompare(b.capture_date))
      .map((c) => ({
        valor: `cap:${c.id}`,
        rotulo: `Gravação de ${ddmmDe(c.capture_date)}`,
        detalhe: c.capture_time ? `às ${c.capture_time.slice(0, 5)}` : "sem horário",
        lista: porCaptura.get(c.id) ?? [],
        titulo: `Roteiros de ${ddmmDe(c.capture_date)}`,
      })),
    ...(soltos.length > 0
      ? [{ valor: "soltos", rotulo: "Só os sem dia marcado", detalhe: "ainda não estão numa gravação", lista: soltos, titulo: `Roteiros de ${mesLabel}` }]
      : []),
  ];
  const atual = opcoes.find((o) => o.valor === escolha) ?? opcoes[0];

  const gerar = async () => {
    if (atual.lista.length === 0) return;
    try {
      const a = await criar.mutateAsync({
        month, crmClientId, clientName, roteiros: atual.lista, title: atual.titulo,
      });
      const url = `${origemPublica()}/roteiros/${a.token}`;
      const quantos = `${atual.lista.length} ${atual.lista.length === 1 ? "roteiro" : "roteiros"}`;
      try { await navigator.clipboard.writeText(url); toast.success(`Link copiado com ${quantos}. Mande pro cliente revisar.`); }
      catch { toast.success(`Link gerado com ${quantos}.`); }
      setAberto(false);
    } catch { /* o hook já avisa */ }
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => { setEscolha("mes"); setAberto(true); }}
        disabled={roteiros.length === 0} className={cn("rounded-xl h-9", className)}
        title={roteiros.length === 0
          ? "Escreva pelo menos um roteiro deste mês."
          : "Escolha o que o cliente vai revisar: o mês inteiro ou uma gravação específica."}>
        <Send className="h-3.5 w-3.5 mr-1.5" /> Enviar pro cliente
      </Button>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">O que o cliente vai revisar?</DialogTitle>
            <DialogDescription>
              Ele abre um link, lê os roteiros, ajusta o texto e a ordem, e devolve pra você conferir.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-1">
            {opcoes.map((o) => {
              const vazia = o.lista.length === 0;
              const marcada = o.valor === escolha;
              return (
                <button key={o.valor} type="button" disabled={vazia}
                  onClick={() => setEscolha(o.valor)}
                  className={cn(
                    "w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                    vazia ? "border-border opacity-45 cursor-not-allowed"
                      : marcada ? "border-primary bg-primary/5" : "border-border hover:border-primary/40",
                  )}>
                  <span className={cn("w-4 h-4 rounded-full border-2 shrink-0 grid place-items-center",
                    marcada ? "border-primary" : "border-muted-foreground/40")}>
                    {marcada && <span className="w-2 h-2 rounded-full bg-primary" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-body font-semibold text-foreground">{o.rotulo}</span>
                    <span className="block text-xs font-body text-muted-foreground">{o.detalhe}</span>
                  </span>
                  <span className={cn("shrink-0 text-xs font-body font-bold px-2 py-1 rounded-full",
                    vazia ? "text-muted-foreground bg-muted" : "text-primary bg-primary/10")}>
                    {vazia ? "sem roteiro" : `${o.lista.length} ${o.lista.length === 1 ? "roteiro" : "roteiros"}`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAberto(false)} className="rounded-xl">Cancelar</Button>
            <Button onClick={() => void gerar()} disabled={criar.isPending || atual.lista.length === 0} className="rounded-xl">
              {criar.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Link2 className="h-4 w-4 mr-1.5" />}
              Gerar link e copiar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Painel dos envios: link aberto, revisão que voltou, e o histórico. */
export function PainelAprovacoes({
  month, crmClientId, clientName,
}: { month: string; crmClientId?: string | null; clientName?: string | null }) {
  const { data: envios = [] } = useScriptApprovals(month, crmClientId, clientName);
  const [vendo, setVendo] = useState<ScriptApproval | null>(null);
  const aplicar = useApplyScriptApproval();
  const excluir = useDeleteScriptApproval();

  if (envios.length === 0) return null;

  const copiarLink = async (a: ScriptApproval) => {
    const url = `${origemPublica()}/roteiros/${a.token}`;
    try { await navigator.clipboard.writeText(url); toast.success("Link copiado."); }
    catch { toast.error("Copie manualmente: " + url); }
  };

  return (
    <>
      <div className="space-y-2">
        {envios.map((a) => {
          const mudou = (a.itens ?? []).filter(itemFoiTocado).length;
          const comentarios = (a.itens ?? []).filter((i) => !!i.client_comment?.trim()).length;
          const aprovados = (a.itens ?? []).filter((i) => !!i.approved_at && !i.removed).length;
          const voltou = a.status === "enviado";
          const feito = a.status === "aplicado";
          return (
            <div key={a.id}
              className={cn("rounded-2xl border p-3.5",
                voltou ? "border-primary/40 bg-primary/5" : "border-border bg-card")}>
              <div className="flex items-start gap-2.5 flex-wrap">
                <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-xl",
                  voltou ? "bg-primary text-primary-foreground" : feito ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground")}>
                  {voltou ? <MessageSquare className="h-4 w-4" /> : feito ? <Check className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.84375rem] font-display font-bold text-foreground">
                    {voltou ? "O cliente revisou os roteiros" : feito ? "Revisão aplicada" : "Aguardando o cliente"}
                  </p>
                  <p className="text-[0.71875rem] font-body text-muted-foreground mt-0.5">
                    {(a.itens ?? []).length} roteiro(s) enviados
                    {aprovados > 0 && ` · ${aprovados} aprovado(s) pelo cliente`}
                    {voltou && (mudou > 0 ? ` · ${mudou} com ajuste` : " · nada foi alterado")}
                    {comentarios > 0 && ` · ${comentarios} comentário(s)`}
                    {a.submitted_at && ` · devolvido em ${new Date(a.submitted_at).toLocaleDateString("pt-BR")}`}
                  </p>
                  {a.client_note && (
                    <p className="mt-1.5 text-[0.75rem] font-body text-foreground bg-muted/50 rounded-lg px-2.5 py-1.5 leading-relaxed">
                      Recado do cliente: {a.client_note}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button size="sm" variant={voltou ? "default" : "outline"} onClick={() => setVendo(a)}
                    className="rounded-xl h-8"
                    title="Abre o que o cliente escreveu: texto, ordem e comentários">
                    {voltou ? "Ver o que mudou" : feito ? "Ver a revisão" : "Acompanhar"}
                  </Button>
                  {!feito && (
                    <Button size="sm" variant="outline" onClick={() => void copiarLink(a)} className="rounded-xl h-8">
                      <Link2 className="h-3.5 w-3.5 mr-1" /> Link
                    </Button>
                  )}
                  {!feito && <PreviaWhatsApp url={`${origemPublica()}/roteiros/${a.token}`} />}
                  <button type="button" aria-label="Excluir este envio" title="Excluir este envio"
                    onClick={async () => {
                      const ok = await confirmar({
                        titulo: "Excluir este envio?",
                        descricao: "O link para de funcionar. Os roteiros não são afetados.",
                        acao: "Excluir",
                      });
                      if (ok) excluir.mutate(a.id);
                    }}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground/50 hover:text-destructive hover:bg-destructive/5 transition-colors">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={!!vendo} onOpenChange={(o) => { if (!o) setVendo(null); }}>
        <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">
              {vendo?.status === "aberto" ? "O que o cliente já escreveu" : "O que o cliente mudou"}
            </DialogTitle>
            <DialogDescription className="font-body">
              {vendo?.status === "aberto"
                ? "O cliente ainda não finalizou: isto é o rascunho dele até agora. Dá pra aplicar assim mesmo se já estiver bom."
                : "Confirmando, o texto do cliente vira o texto oficial do roteiro. O que ele não tocou fica como está."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {(vendo?.itens ?? [])
              .slice()
              .sort((a, b) => (a.client_position ?? a.position) - (b.client_position ?? b.position))
              .map((i, idx) => <LinhaDiff key={i.id} item={i} numero={idx + 1} />)}
          </div>

          <div className="flex items-center gap-2 pt-1">
            {vendo?.status !== "aplicado" && (
              <Button className="rounded-xl flex-1" disabled={aplicar.isPending}
                onClick={() => { if (vendo) aplicar.mutate(vendo.id, { onSuccess: () => setVendo(null) }); }}>
                {aplicar.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Check className="h-4 w-4 mr-1.5" />}
                Confirmar e aplicar nos roteiros
              </Button>
            )}
            <Button variant="ghost" className="rounded-xl" onClick={() => setVendo(null)}>Fechar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function LinhaDiff({ item, numero }: { item: ScriptApprovalItem; numero: number }) {
  const m = mudancasDoItem(item);
  const antes = textoDe(item.orig_title, item.orig_content, item.orig_scenes);
  const depois = textoDe(item.client_title, item.client_content, item.client_scenes);
  const mudouTexto = m.texto || m.cenas;

  return (
    <div className={cn("rounded-xl border p-3", itemFoiTocado(item) ? "border-primary/40 bg-primary/5" : "border-border bg-muted/20")}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[0.6875rem] font-display font-extrabold text-primary">{numero}</span>
        <span className="text-[0.8125rem] font-display font-bold text-foreground truncate">
          {item.client_title?.trim() || item.orig_title?.trim() || `Vídeo ${numero}`}
        </span>
        {item.approved_at && !m.removido && <Etiqueta tom="ok">aprovado pelo cliente</Etiqueta>}
        {m.removido && <Etiqueta tom="ruim">o cliente tirou este vídeo</Etiqueta>}
        {m.ordem && <Etiqueta>mudou de posição</Etiqueta>}
        {m.titulo && <Etiqueta>título</Etiqueta>}
        {mudouTexto && <Etiqueta>texto</Etiqueta>}
        {!itemFoiTocado(item) && !item.approved_at && <Etiqueta tom="neutro">não revisado</Etiqueta>}
      </div>

      {item.client_comment && (
        <p className="mt-2 text-[0.75rem] font-body text-foreground bg-card border border-border rounded-lg px-2.5 py-1.5 leading-relaxed">
          Comentário: {item.client_comment}
        </p>
      )}

      {mudouTexto && (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div>
            <p className="text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground mb-1">Seu texto</p>
            <p className="text-[0.71875rem] font-body text-muted-foreground whitespace-pre-wrap leading-relaxed line-clamp-[12] bg-card border border-border rounded-lg p-2">
              {antes || "(vazio)"}
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[0.6875rem] font-body font-bold uppercase tracking-wider text-primary mb-1">
              <ArrowRight className="h-3 w-3" /> Como o cliente quer
            </p>
            <p className="text-[0.71875rem] font-body text-foreground whitespace-pre-wrap leading-relaxed line-clamp-[12] bg-card border border-primary/30 rounded-lg p-2">
              {depois || "(vazio)"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function Etiqueta({ children, tom = "bom" }: { children: React.ReactNode; tom?: "bom" | "ruim" | "neutro" | "ok" }) {
  return (
    <span className={cn("shrink-0 text-[0.6875rem] font-body font-semibold px-1.5 py-0.5 rounded-md",
      tom === "ruim" ? "bg-destructive/10 text-destructive"
        : tom === "ok" ? "bg-emerald-500/10 text-emerald-700"
        : tom === "neutro" ? "bg-muted text-muted-foreground"
          : "bg-primary/10 text-primary")}>
      {children}
    </span>
  );
}
