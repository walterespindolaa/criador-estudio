import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, ImageOff, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreviaWhatsApp } from "@/components/shared/PreviaWhatsApp";
import { ddmm, primeiroDoMes, semanasQueCobrem, somaDias, ultimoDoMes } from "@/lib/agendaCliente";
import { ROTULO_APROVACAO } from "@/lib/labels";
import { cn } from "@/lib/utils";

/* MANDAR A SEMANA OU O MÊS (Gabriela, 14/12/2026): "enviar a semana pro cliente
   aprovar" e "ele tem que conseguir ver o mês todo se eu escolher o intervalo de
   datas". Escolhe o intervalo, os rascunhos dele vão pro cliente e o link já sai
   abrindo na agenda. Story sem arte fica de fora até ela dizer que quer mandar. */
type StoryPraEnviar = { id: string; scheduled_date: string | null };
type Escolha = "semana" | "mes" | "datas";

export function EnviarStoriesDialog({ aberto, onFechar, semana, selecao, stories, ehRascunho, ehCria, podeLink, onEnviar }: {
  aberto: boolean; onFechar: () => void;
  /** Segunda-feira da semana que está na tela. */
  semana: string;
  /** Só estes, marcados um a um na grade. null = escolhe pelo período. */
  selecao: string[] | null;
  stories: StoryPraEnviar[];
  ehRascunho: (id: string) => boolean;
  ehCria: boolean;
  podeLink: boolean;
  /** Grava e devolve o link da agenda do período (só no modo link). */
  onEnviar: (ids: string[], inicio: string, fim: string) => Promise<string | null>;
}) {
  const [escolha, setEscolha] = useState<Escolha>("semana");
  const [ini, setIni] = useState(semana);
  const [fim, setFim] = useState(somaDias(semana, 6));
  const [semArteTambem, setSemArteTambem] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setEscolha("semana"); setIni(semana); setFim(somaDias(semana, 6));
    setSemArteTambem(false); setLink(null);
  }, [aberto, semana]);

  // O mês é o do meio da semana: 30/11 a 06/12 é dezembro, não novembro.
  const mesDaSemana = somaDias(semana, 3);
  const escolher = (e: Escolha) => {
    setEscolha(e); setLink(null);
    if (e === "semana") { setIni(semana); setFim(somaDias(semana, 6)); }
    if (e === "mes") { setIni(primeiroDoMes(mesDaSemana)); setFim(ultimoDoMes(mesDaSemana)); }
  };
  const valido = !!ini && !!fim && ini <= fim;
  const noPeriodo = useMemo(
    () => (selecao ? stories.filter((s) => selecao.includes(s.id))
      : valido ? stories.filter((s) => s.scheduled_date && s.scheduled_date >= ini && s.scheduled_date <= fim) : []),
    [stories, ini, fim, valido, selecao],
  );
  const rascunhos = noPeriodo.filter((s) => ehRascunho(s.id));
  const ids = rascunhos.map((s) => s.id);

  const artesQ = useQuery({
    queryKey: ["stories-com-arte", [...ids].sort().join(",")],
    enabled: aberto && ids.length > 0,
    staleTime: 30_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await (supabase.from as unknown as (t: string) => ReturnType<typeof supabase.from>)("external_media_refs")
        .select("post_id").in("post_id", ids);
      if (error) throw error;
      return [...new Set(((data ?? []) as unknown as { post_id: string }[]).map((m) => m.post_id))];
    },
  });
  const comArte = new Set(artesQ.data ?? []);
  // Sem a resposta do banco não dá pra afirmar que falta arte: não acusa ninguém.
  const semArte = artesQ.data ? ids.filter((id) => !comArte.has(id)) : [];
  const vao = semArteTambem ? ids : ids.filter((id) => !semArte.includes(id));
  const jaForam = noPeriodo.length - rascunhos.length;
  const carregando = ids.length > 0 && artesQ.isLoading;

  const enviar = async () => {
    setEnviando(true);
    try {
      // Marcados: o link cobre as semanas inteiras deles, que é como o cliente lê.
      const [de, ate] = (selecao && semanasQueCobrem(noPeriodo.map((s) => s.scheduled_date))) || [ini, fim];
      const url = await onEnviar(vao, de, ate);
      setIni(de); setFim(ate);
      if (url) setLink(url); else if (!podeLink || ehCria) onFechar();
    } catch { toast.error("Não consegui enviar todos. Tente de novo."); }
    finally { setEnviando(false); }
  };
  const copiar = async () => {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); toast.success("Link copiado!"); }
    catch { toast.message(link); }
  };

  const geraLink = podeLink && !ehCria;
  const rotulo = vao.length > 0
    ? `Enviar ${vao.length} ${vao.length === 1 ? "story" : "stories"}`
    : geraLink ? "Gerar só o link" : "Nada pra enviar";

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">
            {link ? "Pronto, é só mandar o link" : selecao ? `Mandar ${selecao.length} ${selecao.length === 1 ? "story" : "stories"} pra aprovação` : "Enviar pro cliente aprovar"}
          </DialogTitle>
          <DialogDescription>
            {link ? `Este link é só dos stories, de ${ddmm(ini)} a ${ddmm(fim)}. O cliente vê dia por dia, aprova e comenta.`
              : ehCria ? `${selecao ? "Os marcados" : "Os rascunhos do período"} entram na fila de aprovação do Cria do cliente.`
              : selecao ? "Só os que você marcou. No fim sai o link pra mandar pro cliente."
              : "Escolha o período. O cliente vê os dias em colunas, como você vê aqui."}
          </DialogDescription>
        </DialogHeader>

        {link ? (
          <div className="space-y-3">
            <p className="break-all rounded-2xl border border-border bg-muted/40 px-3.5 py-3 text-[0.8125rem] font-body text-foreground">{link}</p>
            <div className="flex flex-wrap gap-2">
              <Button className="flex-1" onClick={() => void copiar()}><Copy className="mr-1.5 h-4 w-4" /> Copiar link</Button>
              <PreviaWhatsApp url={link} className="h-10" />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {!selecao && <div role="radiogroup" aria-label="Período" className="grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1">
              {([["semana", "Esta semana"], ["mes", "Mês todo"], ["datas", "Escolher"]] as [Escolha, string][]).map(([v, nome]) => (
                <button key={v} type="button" role="radio" aria-checked={escolha === v} onClick={() => escolher(v)}
                  className={cn("min-h-[44px] rounded-xl px-2 text-[0.8125rem] font-body font-bold transition-colors",
                    escolha === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>{nome}</button>
              ))}
            </div>}
            {!selecao && escolha === "datas" && (
              <div className="flex gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <Label htmlFor="stories-de" className="text-xs font-body">De</Label>
                  <Input id="stories-de" type="date" value={ini} onChange={(e) => setIni(e.target.value)} className="rounded-xl" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <Label htmlFor="stories-ate" className="text-xs font-body">Até</Label>
                  <Input id="stories-ate" type="date" value={fim} min={ini} onChange={(e) => setFim(e.target.value)} className="rounded-xl" />
                </div>
              </div>
            )}
            {!selecao && <div className="text-sm font-body text-foreground">
              {!valido ? <p className="text-red-700">O fim precisa ser depois do início.</p> : (
                <>
                  <p className="font-display text-base font-bold">{ddmm(ini)} a {ddmm(fim)}</p>
                  <p className="text-muted-foreground">
                    {noPeriodo.length === 0 ? "Nenhum story neste período."
                      : `${rascunhos.length} em rascunho${jaForam ? `, ${jaForam} já ${jaForam === 1 ? "foi enviado" : "foram enviados"}` : ""}.`}
                  </p>
                </>
              )}
            </div>}
            {semArte.length > 0 && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl bg-amber-50 px-3.5 py-3 text-[0.8125rem] font-body text-amber-900">
                <input type="checkbox" checked={semArteTambem} onChange={(e) => setSemArteTambem(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-current" />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-bold"><ImageOff className="h-3.5 w-3.5" /> {semArte.length} ainda sem arte</span>
                  Ficam de fora. Marque pra mandar mesmo assim.
                </span>
              </label>
            )}
            {/* Gabriela, 14/12/2026: "e não ter que jogar manual pro kanban de em
                aprovação". O envio já mudava a coluna; faltava a tela dizer. */}
            {vao.length > 0 && (
              <p className="text-[0.8125rem] font-body text-muted-foreground">
                No kanban, {vao.length === 1 ? "ele vai sozinho" : "eles vão sozinhos"} pra coluna <b className="text-foreground">{ehCria ? "Pronto" : ROTULO_APROVACAO.pendente}</b>. Não precisa mover card.
              </p>
            )}
            <Button className="w-full" disabled={!valido || enviando || carregando || noPeriodo.length === 0 || (vao.length === 0 && !geraLink)} onClick={() => void enviar()}>
              {enviando || carregando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : vao.length > 0 ? <Send className="mr-1.5 h-4 w-4" /> : <Check className="mr-1.5 h-4 w-4" />}
              {rotulo}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
