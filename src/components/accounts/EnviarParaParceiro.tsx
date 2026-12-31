import { useEffect, useState } from "react";
import { AlertCircle, Check, Loader2, MessageCircle, RotateCcw, Send, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PedidoPortfolioDoCard } from "./PedidoPortfolioDoCard";
import { NovoPrazoAjuste } from "@/components/parceiro/NovoPrazoAjuste";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { SeloPro } from "@/components/parceiro/SeloPro";
import { useParceiroProIds } from "@/hooks/useParceiroPro";
import { ROTULO_PAPEL, useConversaDoCard, useDelegarPost, useMeusParceiros, useParceirosAptos, usePedirAjuste, useUrgenteDoPost, useObsDoPost, salvarObsDoPost } from "@/hooks/useParceiro";

/* ═══════════════════════════════════════════════════════════════════════════
   ENVIAR PARA (Cria Parceiros)

   O botão que tira o "manda a arte pra Ágatha" do WhatsApp. A social mídia
   escolhe o parceiro, põe a data que as duas combinaram, e o card aparece na
   fila da pessoa com aviso na hora. Um responsável por card, decisão de
   produto: peça que precisa de duas pessoas vira dois cards.

   Só aparece quando a agência TEM parceiro acoplado: botão que abre uma lista
   vazia é convite pra frustração, não pra descoberta.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Escolha feita num post que AINDA NÃO FOI SALVO: guarda aqui e o editor
 *  delega de verdade depois do Salvar (ver CriaPostBoard.submit). */
export type EnvioPendente = { assigneeId: string; prazo: string | null; cache: number | null; nome?: string; urgente?: boolean };

export function EnviarParaParceiro({ postId, assigneeId: assigneeIdProp, producaoStatus, prazo, cache, urgente, adiado, pendente, onAdiar, agenciaId, onObsSalva }: {
  postId: string;
  /** A observação mora em posts.notes, o mesmo campo do editor do post.
   *  Avisa o editor do texto salvo, senão o Salvar dele grava o valor antigo
   *  por cima (Gabriela, 04/11/2026: "salvo e a observação some"). */
  onObsSalva?: (texto: string) => void;
  assigneeId: string | null;
  producaoStatus: string | null;
  prazo: string | null;
  /** Cachê combinado (R$). Vira despesa no Caixa quando o parceiro entregar. */
  cache?: number | null;
  /** Prioridade marcada pra este card (15/10/2026). */
  urgente?: boolean;
  /* POST NOVO (Gabriela, 29/09/2026): "só aparece depois que eu crio o post,
     salvo, e tenho que voltar nele pra adicionar a pessoa". Agora aparece desde
     o "+". Num rascunho a escolha fica guardada e só vira delegação quando ela
     salva: se cancelar, o rascunho some e o parceiro nunca recebe um card
     fantasma. */
  adiado?: boolean;
  pendente?: EnvioPendente | null;
  onAdiar?: (v: EnvioPendente | null) => void;
  /* POST DA CONTA DO CLIENTE (Walter, 19/10/2026). No Kanban do cliente que
     usa o Cria o post é DELE; a agência que delega vai em posts.agencia_id e
     o parceiro passa a enxergar o card. Nulo = post da própria agência. */
  agenciaId?: string | null;
}) {
  const { data: parceiros = [] } = useMeusParceiros();
  // Selo Pro (Walter, 31/12/2026): aparece na hora de escolher pra quem mandar a peça.
  const idsPro = useParceiroProIds();
  /* PARCEIRO POR CLIENTE (Gabriela, 19/10/2026): na lista só entra quem atende
     o cliente deste post (Equipe > Pessoas > Editar). Quem já está no card
     continua aparecendo, pra dar pra ver e tirar. */
  const { data: aptos } = useParceirosAptos(postId);
  /* O editor do Kanban do cliente segura o post de quando abriu; sem este
     espelho o botão continuava "Enviar para" depois de enviar. */
  const [assigneeId, setAssigneeId] = useState<string | null>(assigneeIdProp);
  useEffect(() => { setAssigneeId(assigneeIdProp); }, [assigneeIdProp]);
  const delegar = useDelegarPost();
  const [aberto, setAberto] = useState(false);
  const [escolhido, setEscolhido] = useState<string | null>(adiado ? (pendente?.assigneeId ?? null) : assigneeId);
  const [dataEntrega, setDataEntrega] = useState((adiado ? pendente?.prazo : prazo) ?? "");
  const [valorCache, setValorCache] = useState(
    adiado ? (pendente?.cache != null ? String(pendente.cache) : "") : (cache != null ? String(cache) : ""));
  const [ehUrgente, setEhUrgente] = useState(!!(adiado ? pendente?.urgente : urgente));
  /* O quadro de posts não traz a coluna (se ela faltar no banco o quadro
     inteiro cairia), então o valor salvo vem desta leitura à parte. */
  const { data: urgenteSalvo } = useUrgenteDoPost(adiado ? null : postId);
  useEffect(() => { if (!adiado && urgenteSalvo !== undefined) setEhUrgente(urgenteSalvo); }, [adiado, urgenteSalvo]);
  const [pedindoAjuste, setPedindoAjuste] = useState(false);
  const [motivoAjuste, setMotivoAjuste] = useState("");
  const [prazoAjuste, setPrazoAjuste] = useState("");
  const [mensagem, setMensagem] = useState("");
  // Observação = posts.notes (o que o card do parceiro mostra). Só aparece com
  // alguém escolhido; no post novo do board ela já tem o campo Observações.
  const { data: obsSalva } = useObsDoPost(adiado ? null : postId);
  const [obs, setObs] = useState("");
  useEffect(() => { if (obsSalva !== undefined) setObs(obsSalva); }, [obsSalva]);
  const mostraObs = !adiado && !!escolhido;
  const pedirAjuste = usePedirAjuste();
  const conversa = useConversaDoCard(assigneeId ? postId : null);

  if (parceiros.length === 0) return null;
  const atual = adiado ? undefined : parceiros.find((p) => p.member_id === assigneeId);
  const escolhaGuardada = adiado && pendente ? parceiros.find((p) => p.member_id === pendente.assigneeId) : undefined;
  /* Entregou e o campo de cachê está vazio: é o furo que some do financeiro
     dos dois lados. Olha o valor DIGITADO, não o salvo, pra o aviso apagar
     assim que ela corrige (Walter, 14/09/2026). */
  const entregueSemCache = producaoStatus === "entregue" && !!atual
    && !(Number(valorCache.replace(",", ".")) > 0);

  const enviar = async () => {
    if (!escolhido) return;
    const nome = parceiros.find((p) => p.member_id === escolhido)?.nome;
    const cacheNum = valorCache.trim() ? Number(valorCache.replace(",", ".")) : null;
    if (adiado) {
      onAdiar?.({
        assigneeId: escolhido, prazo: dataEntrega || null, nome, urgente: ehUrgente,
        cache: cacheNum != null && !Number.isNaN(cacheNum) && cacheNum > 0 ? cacheNum : null,
      });
      setAberto(false);
      return;
    }
    await delegar.mutateAsync({
      postId, assigneeId: escolhido, prazo: dataEntrega || null, nomeParceiro: nome, urgente: ehUrgente,
      cache: cacheNum != null && !Number.isNaN(cacheNum) && cacheNum > 0 ? cacheNum : null,
      ...(agenciaId ? { agenciaId } : {}),
    });
    if (obs.trim() !== (obsSalva ?? "").trim()) { await salvarObsDoPost(postId, obs); onObsSalva?.(obs.trim()); }
    setAssigneeId(escolhido);
    setAberto(false);
  };

  const remover = async () => {
    await delegar.mutateAsync({ postId, assigneeId: null, prazo: null, ...(agenciaId ? { agenciaId } : {}) });
    setAssigneeId(null);
    setAberto(false);
  };

  return (
    <>
    {/* Pedido do parceiro pra mostrar a peça no portfólio (30/10/2026). */}
    {!adiado && <PedidoPortfolioDoCard postId={postId} />}
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        {/* min-w-0 + truncate: no topo do editor no celular o nome longo
            empurrava o "Salvar e reenviar" pra fora da tela (28/12/2026). */}
        <Button variant="outline" size="sm" className={cn("min-w-0 max-w-full", (atual || escolhaGuardada) && "border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100",
          (atual || escolhaGuardada) && ehUrgente && "border-red-400 bg-red-50 text-red-800 hover:bg-red-100")}>
          {(atual || escolhaGuardada) && ehUrgente
            ? <AlertCircle className="h-3.5 w-3.5 mr-1.5 shrink-0 text-red-600" />
            : <Send className="h-3.5 w-3.5 mr-1.5 shrink-0" />}
          <span className="truncate">{atual
            ? `Com ${atual.nome.split(" ")[0]}${producaoStatus === "entregue" ? " · entregue" : ""}`
            : escolhaGuardada ? `Pra ${escolhaGuardada.nome.split(" ")[0]} ao salvar`
            : "Enviar para"}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3 rounded-2xl">
        <p className="font-display font-bold text-sm mb-2.5">Enviar pra produção</p>
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {parceiros.filter((p) => !aptos || aptos.has(p.member_id) || p.member_id === assigneeId).map((p) => (
            <button key={p.member_id} type="button" onClick={() => setEscolhido(p.member_id)}
              className={cn("w-full flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors",
                escolhido === p.member_id ? "border-violet-400 bg-violet-50" : "border-border hover:border-violet-200")}>
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-400 to-violet-700 text-white grid place-items-center text-[0.6875rem] font-bold shrink-0">
                {p.nome.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5 text-[0.8125rem] font-body font-bold text-foreground"><span className="truncate">{p.nome}</span>{idsPro.has(p.member_id) && <SeloPro />}</span>
                <span className="block text-[0.6875rem] font-body text-muted-foreground">{ROTULO_PAPEL[p.role] ?? p.role}</span>
              </span>
              {escolhido === p.member_id && <Check className="h-4 w-4 text-violet-600 shrink-0" />}
            </button>
          ))}
        </div>
        {aptos && parceiros.some((p) => !aptos.has(p.member_id) && p.member_id !== assigneeId) && (
          <p className="mt-2 text-[0.6875rem] font-body text-muted-foreground leading-relaxed">
            Só aparece quem atende este cliente. Pra liberar outra pessoa: Equipe &gt; Pessoas &gt; Editar.
          </p>
        )}

        {mostraObs && (
          <div className="mt-3">
            <Label className="text-xs">Observação pro parceiro <span className="font-normal text-muted-foreground">(opcional)</span></Label>
            <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={3} maxLength={1000}
              placeholder="Ex.: usar a foto 2 na capa, fonte do brandbook, sem preço na arte"
              className="rounded-xl mt-1 text-[0.8125rem] resize-none" />
            <p className="text-[0.65625rem] font-body text-muted-foreground mt-1">Aparece no card dele. O cliente não vê.</p>
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <Label className="text-xs">Entregar até</Label>
            <Input type="date" value={dataEntrega} onChange={(e) => setDataEntrega(e.target.value)} className="rounded-xl h-10 mt-1" />
          </div>
          <div>
            <Label className="text-xs">Cachê (R$)</Label>
            <Input inputMode="decimal" placeholder="Ex.: 150" value={valorCache} onChange={(e) => setValorCache(e.target.value)} className="rounded-xl h-10 mt-1" />
          </div>
        </div>
        {/* URGENTE (Walter, 14/10/2026; mockup aprovado em 15/10). O parceiro vê
            o card em vermelho e ele sobe pro topo da fila dele. Vale ao salvar
            o combinado, junto com a data e o cachê. */}
        <button type="button" aria-pressed={ehUrgente} onClick={() => setEhUrgente((v) => !v)}
          className={cn("mt-2.5 w-full flex items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition-colors",
            ehUrgente ? "border-red-500 bg-red-50" : "border-border hover:border-red-200")}>
          <span className={cn("w-7 h-7 rounded-full grid place-items-center shrink-0",
            ehUrgente ? "bg-red-600 text-white" : "bg-muted text-muted-foreground")}>
            <AlertCircle className="h-4 w-4" strokeWidth={2.6} />
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn("block text-[0.8125rem] font-body font-bold", ehUrgente ? "text-red-800" : "text-foreground")}>Urgente</span>
            <span className={cn("block text-[0.6875rem] font-body leading-snug", ehUrgente ? "text-red-900/80" : "text-muted-foreground")}>
              Vai em vermelho e pro topo da fila do parceiro
            </span>
          </span>
          <span className={cn("relative w-9 h-5 rounded-full shrink-0 transition-colors", ehUrgente ? "bg-red-600" : "bg-muted-foreground/30")}>
            <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-card shadow transition-all", ehUrgente ? "right-0.5" : "left-0.5")} />
          </span>
        </button>

        <p className="text-[0.6875rem] font-body text-muted-foreground mt-1.5 leading-relaxed">
          {entregueSemCache
            ? "Corrigir aqui não desfaz a entrega: só o valor e a data mudam, e o Caixa acompanha."
            : "Data e valor combinados. O cachê vira despesa no Caixa quando a entrega for marcada. Vazio = a combinar."}
        </p>

        {/* ENTREGOU E NINGUÉM COMBINOU O VALOR. Sem este aviso a peça some do
            financeiro dos dois lados e ninguém percebe até a cobrança. */}
        {entregueSemCache && (
          <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
            <p className="text-[0.71875rem] font-body text-amber-900 leading-snug">
              <span className="font-bold">Entregue sem cachê.</span>{" "}
              {atual?.nome.split(" ")[0] ?? "O parceiro"} fez o trabalho e esta peça não entrou no Caixa nem no
              {" "}"a receber" dele. Preencha o valor combinado acima.
            </p>
          </div>
        )}

        {adiado && (
          <p className="text-[0.6875rem] font-body text-violet-800 bg-violet-50 border border-violet-200 rounded-lg px-2.5 py-1.5 mt-2 leading-snug">
            Post novo: o card chega pro parceiro quando você clicar em <b>Salvar</b>.
          </p>
        )}

        <div className="flex gap-2 mt-3">
          {adiado && escolhaGuardada && (
            <Button variant="ghost" size="sm" onClick={() => { onAdiar?.(null); setEscolhido(null); setAberto(false); }}
              className="rounded-xl text-destructive hover:text-destructive">
              <X className="h-3.5 w-3.5 mr-1" /> Tirar
            </Button>
          )}
          {atual && (
            <Button variant="ghost" size="sm" onClick={() => void remover()} disabled={delegar.isPending}
              className="rounded-xl text-destructive hover:text-destructive">
              <X className="h-3.5 w-3.5 mr-1" /> Remover
            </Button>
          )}
          <Button size="sm" onClick={() => void enviar()} disabled={!escolhido || delegar.isPending} className="rounded-xl flex-1">
            {delegar.isPending ? <Loader2 className="h-4 w-4 animate-spin" />
              : adiado ? "Enviar ao salvar"
              : !atual ? "Enviar"
              : escolhido === assigneeId ? "Salvar combinado"
              : "Trocar de parceiro"}
          </Button>
        </div>

        {/* PEDIR AJUSTE: só quando o parceiro entregou. A pesquisa é unânime:
            revisão sem feedback consolidado vira pingado de áudio e o
            freelancer perde a conta. Motivo obrigatório, num texto só, que
            entra na conversa do card. */}
        {atual && producaoStatus === "entregue" && (
          !pedindoAjuste ? (
            <Button variant="outline" size="sm" className="w-full rounded-xl mt-2 border-orange-300 text-orange-700 hover:bg-orange-50"
              onClick={() => setPedindoAjuste(true)}>
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Pedir ajuste
            </Button>
          ) : (
            <div className="mt-2 rounded-xl border border-orange-200 bg-orange-50/60 p-2.5 space-y-2">
              <p className="text-[0.6875rem] font-body font-bold text-orange-900">
                O que precisa mudar? Junte TUDO num texto só: é uma rodada, não um pingado.
              </p>
              <Textarea value={motivoAjuste} onChange={(e) => setMotivoAjuste(e.target.value)} rows={3}
                placeholder="Ex.: trocar a foto do slide 2, aumentar o logo e ajustar a cor do fundo pro tom do brandbook"
                className="rounded-lg resize-none text-[0.78125rem] bg-background" />
              <NovoPrazoAjuste id={`prazo-ajuste-enviar-${postId}`} valor={prazoAjuste} onChange={setPrazoAjuste} quem="o parceiro" />
              <Button size="sm" className="w-full rounded-xl bg-orange-600 hover:bg-orange-700"
                disabled={!motivoAjuste.trim() || pedirAjuste.isPending}
                onClick={async () => {
                  // Falhou ou a pessoa desistiu na confirmação do ajuste extra
                  // (29/12/2026): o texto digitado fica onde está.
                  try { await pedirAjuste.mutateAsync({ postId, motivo: motivoAjuste, prazo: prazoAjuste || null }); } catch { return; }
                  setMotivoAjuste(""); setPrazoAjuste(""); setPedindoAjuste(false); setAberto(false);
                }}>
                {pedirAjuste.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Devolver pro parceiro com o motivo"}
              </Button>
            </div>
          )
        )}

        {/* CONVERSA NO CARD (fase 3): a thread que o parceiro já vê no card
            dele, agora também do lado de cá. Cada mensagem avisa o outro lado. */}
        {atual && (
          <div className="mt-3 border-t border-border pt-2.5">
            <p className="text-[0.6875rem] font-display font-bold uppercase tracking-wider text-muted-foreground mb-1.5 inline-flex items-center gap-1">
              <MessageCircle className="h-3 w-3" /> Conversa com {atual.nome.split(" ")[0]}
            </p>
            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
              {conversa.mensagens.length === 0 && (
                <p className="text-[0.6875rem] font-body text-muted-foreground">Nada ainda. O que você mandar aqui chega no card dele.</p>
              )}
              {conversa.mensagens.map((m) => (
                <div key={m.id} className={cn("rounded-lg px-2.5 py-1.5 text-[0.75rem] font-body leading-snug",
                  m.author_role === "social_media" ? "bg-violet-50 text-violet-950 ml-6" : "bg-muted text-foreground mr-6")}>
                  <span className="block text-[0.625rem] text-muted-foreground mb-0.5">
                    {m.author_role === "social_media" ? "Você" : atual.nome.split(" ")[0]} · {new Date(m.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                  </span>
                  {m.content}
                </div>
              ))}
            </div>
            <div className="flex gap-1.5 mt-2">
              <Input value={mensagem} onChange={(e) => setMensagem(e.target.value)} placeholder="Escrever pro parceiro..."
                className="rounded-xl h-9 text-[0.78125rem]"
                onKeyDown={(e) => { if (e.key === "Enter" && mensagem.trim()) { void conversa.enviar.mutateAsync(mensagem).then(() => setMensagem("")); } }} />
              <Button size="sm" className="rounded-xl h-9 px-3" disabled={!mensagem.trim() || conversa.enviar.isPending}
                onClick={() => void conversa.enviar.mutateAsync(mensagem).then(() => setMensagem(""))}>
                {conversa.enviar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
    </>
  );
}
