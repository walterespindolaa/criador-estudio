import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Link2, Loader2, Paperclip, RotateCcw, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MoneyInput } from "@/components/shared/MoneyInput";
import { useAprovarEntrega, useAtualizarCache, useMidiaDaEntrega, usePedidosDoCliente, usePedirAjuste, useProporPrazo, type PedidoDoCliente } from "@/hooks/useParceiro";
import { hojeBR } from "@/lib/date-br";
import { brlReais } from "@/lib/money";

/* ═══════════════════════════════════════════════════════════════════════════
   O LADO DA SOCIAL MÍDIA DENTRO DO CARD (Walter, 29/09/2026)

   Duas coisas que ela procurava e não achava no card aberto:
    1. "tá pra eu revisar, mas não tem onde eu dar check que tá ok ou pedir
       ajuste". A peça aparecia em "Pra você revisar" e, aberta, só tinha a
       conversa e o "Ir até o post". Agora a revisão acontece aqui mesmo.
    2. "tem como ter um espaço pra ver o cachê? acabei não colocando de uns".
       O cachê só existia dentro do "Enviar para", no editor do post. Aqui ele
       aparece e edita sem sair do card, e sem mexer em parceiro nem prazo.

   Revisar = a entrega foi feita E ainda não foi pro cliente. Mesma regra da
   lista "Pra você revisar" do painel, pra as duas nunca discordarem.
   ═══════════════════════════════════════════════════════════════════════════ */

export const JA_FOI_PRO_CLIENTE = ["pendente", "aprovado", "postado"];

/** Já foi pro cliente (ou ele aprovou), mas o cliente pediu alteração por fora
 *  do Cria (WhatsApp, ligação). Postado fica de fora. (Walter, 12/10/2026) */
export function podeReabrirAposCliente(producaoStatus: string | null | undefined, aprovacao: string | null | undefined) {
  return producaoStatus === "entregue" && ["pendente", "aprovado"].includes(aprovacao ?? "");
}

export function precisaRevisar(producaoStatus: string | null | undefined, aprovacao: string | null | undefined) {
  // Arquivado sai da revisão: a peça não vai mais pro ar (30/11/2026).
  return producaoStatus === "entregue" && aprovacao !== "arquivado" && !JA_FOI_PRO_CLIENTE.includes(aprovacao ?? "");
}

/** Os botões de revisão. `compacto` é a versão da linha da lista (sem textos
 *  de apoio); o card usa a completa. */
export function AcoesDeRevisao({ postId, nomeParceiro, compacto = false, grande = false, pedidoCliente, onEuResolvo, onAbrirPost }: {
  postId: string; nomeParceiro?: string | null; compacto?: boolean;
  /** Botões de 44px no celular (Hoje do Início e Aprovações, 29/11/2026). */
  grande?: boolean;
  /** Pedido de ajuste do cliente final, ainda não tratado (02/10/2026). */
  pedidoCliente?: PedidoDoCliente | null;
  /** "Eu resolvo": leva ao post pra ela mesma ajustar e reenviar ao cliente. */
  onEuResolvo?: () => void;
  /** Só abre o post (sem mudar nada), pra anexar a arte. */
  onAbrirPost?: () => void;
}) {
  const aprovar = useAprovarEntrega();
  const ajuste = usePedirAjuste();
  const [pedindo, setPedindo] = useState(false);
  const [motivo, setMotivo] = useState("");
  useEffect(() => { setPedindo(false); setMotivo(""); }, [postId]);
  const abrirPedido = () => {
    // Pedido do cliente já entra como motivo: ela só edita se quiser.
    if (pedidoCliente && !motivo.trim()) setMotivo(`O cliente pediu: "${pedidoCliente.texto}"`);
    setPedindo(true);
  };
  const ocupado = aprovar.isPending || ajuste.isPending;
  // No celular o toque pede botão grande; do sm pra cima volta ao tamanho do painel.
  const alt = grande ? "h-11 flex-1 text-[0.84375rem] sm:h-9 sm:flex-none" : "h-8";
  const quem = nomeParceiro?.split(" ")[0] ?? "o parceiro";
  const { data: midia } = useMidiaDaEntrega([postId]);
  const entrega = midia?.[postId];
  const semArquivo = !!entrega && !entrega.temMidia;

  if (pedindo) {
    return (
      // stopPropagation: na lista, a linha inteira abre o card. Digitar o
      // motivo não pode abrir nada.
      <div className="w-full space-y-2" onClick={(e) => e.stopPropagation()}>
        <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} autoFocus
          placeholder={`O que ${quem} precisa mudar? Junte tudo num texto só.`}
          className="resize-none text-[0.8125rem] bg-card" />
        <div className="flex items-center gap-2 justify-end">
          <Button size="sm" variant="ghost" className={cn("rounded-xl", alt)} disabled={ocupado} onClick={() => { setPedindo(false); setMotivo(""); }}>
            Cancelar
          </Button>
          <Button size="sm" className={cn("rounded-xl", alt, "bg-violet-600 hover:bg-violet-700 text-white")} disabled={ocupado || !motivo.trim()}
            onClick={() => ajuste.mutate({ postId, motivo }, { onSuccess: () => { setPedindo(false); setMotivo(""); } })}>
            {ajuste.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><RotateCcw className="h-3.5 w-3.5 mr-1" /> Mandar pro {quem}</>}
          </Button>
        </div>
      </div>
    );
  }

  if (pedidoCliente) {
    return (
      <div className="w-full space-y-2" onClick={(e) => e.stopPropagation()}>
        <div className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2">
          <p className="text-[0.65625rem] font-bold uppercase tracking-wider text-orange-800">O cliente pediu ajuste</p>
          <p className={cn("text-[0.78125rem] font-body text-orange-950 whitespace-pre-line", compacto && "line-clamp-3")}>{pedidoCliente.texto}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" className={cn("rounded-xl", alt, "bg-violet-600 hover:bg-violet-700 text-white")} disabled={ocupado} onClick={abrirPedido}
            title={`Volta pra coluna Ajuste de ${quem}, com o pedido do cliente`}>
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Mandar pro {quem}
          </Button>
          {onEuResolvo && (
            <Button size="sm" variant="outline" className={cn("rounded-xl", alt)} disabled={ocupado} onClick={onEuResolvo}
              title="Ajuste que você mesma faz (legenda, data). Abre o post.">
              Eu resolvo
            </Button>
          )}
        </div>
      </div>
    );
  }

  /* Entrega sem arquivo (19/11/2026). Gabriela, 29/11/2026: "quando a pessoa
     coloca o link, não consigo dar o tá ok". O "Tá ok" e o "Pedir ajuste"
     voltam pro lugar de sempre. O link da entrega já fica gravado na Pasta do
     Drive do post (RPC parceiro_marcar) e o cliente abre por lá na aprovação.
     Anexar a arte continua aqui pra quem quer o post pronto pra publicar. */
  if (semArquivo) {
    const pedirArquivo = () => ajuste.mutate({ postId, motivo: "Sobe o arquivo final no card, por favor." });
    const nomeQuem = quem === "o parceiro" ? "O parceiro" : quem;
    return (
      <div className="w-full space-y-2" onClick={(e) => e.stopPropagation()}>
        <div className={cn("rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2.5", compacto && "py-2")}>
          <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5" /> {entrega?.link ? "A entrega veio só como link" : "A entrega veio sem arquivo"}
          </p>
          {!compacto && (
            <p className="text-[0.78125rem] font-body text-amber-950/80 leading-snug mt-1">
              {entrega?.link
                ? <>{nomeQuem} mandou o link e não subiu o arquivo. O link fica na <b>Pasta do Drive</b> do post e o cliente abre por lá. Pra publicar pelo Cria, anexe a arte no post.</>
                : <>{nomeQuem} marcou como entregue sem link e sem arquivo. Confira com {quem === "o parceiro" ? "ele" : quem} antes de mandar pro cliente.</>}
            </p>
          )}
          {entrega?.link && (
            <a href={entrega.link} target="_blank" rel="noreferrer"
              className="mt-2 flex items-center gap-2 rounded-lg border border-amber-200 bg-card px-2.5 py-1.5 text-[0.75rem] font-semibold text-[#0050C8] min-w-0">
              <Link2 className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{entrega.link.replace(/^https?:\/\//, "")}</span>
            </a>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" className={cn("rounded-xl", alt, "bg-green-600 hover:bg-green-700 text-white")} disabled={ocupado}
            title="A peça vai pra 'Aguardando cliente'. O cliente abre o link pela pasta do Drive."
            onClick={() => aprovar.mutate({ postId, destino: "cliente" })}>
            {aprovar.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><Check className="h-3.5 w-3.5 mr-1" /> Tá ok</>}
          </Button>
          <Button size="sm" variant="outline" className={cn("rounded-xl", alt, "border-violet-300 text-violet-700 hover:bg-violet-50")} disabled={ocupado}
            onClick={abrirPedido}>
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Pedir ajuste
          </Button>
          {onAbrirPost && (
            <Button size="sm" variant="outline" className={cn("rounded-xl", alt)} disabled={ocupado} onClick={onAbrirPost}>
              <Paperclip className="h-3.5 w-3.5 mr-1" /> Anexar a arte
            </Button>
          )}
        </div>
        <button type="button" disabled={ocupado} onClick={pedirArquivo}
          className="text-[0.71875rem] font-body text-muted-foreground hover:text-foreground underline underline-offset-2">
          pedir pra {quem} subir o arquivo no card
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 flex-wrap" onClick={(e) => e.stopPropagation()}>
      <Button size="sm" className={cn("rounded-xl", alt, "bg-green-600 hover:bg-green-700 text-white")} disabled={ocupado}
        title="A peça vai pra 'Aguardando cliente' no quadro do Cria Post"
        onClick={() => aprovar.mutate({ postId, destino: "cliente" })}>
        {aprovar.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><Check className="h-3.5 w-3.5 mr-1" /> Tá ok</>}
      </Button>
      <Button size="sm" variant="outline" className={cn("rounded-xl", alt, "border-violet-300 text-violet-700 hover:bg-violet-50")} disabled={ocupado}
        onClick={abrirPedido}>
        <RotateCcw className="h-3.5 w-3.5 mr-1" /> Pedir ajuste
      </Button>
      {!compacto && (
        <button type="button" disabled={ocupado} onClick={() => aprovar.mutate({ postId, destino: "direto" })}
          className="text-[0.71875rem] font-body text-muted-foreground hover:text-foreground underline underline-offset-2">
          aprovar sem mandar pro cliente
        </button>
      )}
    </div>
  );
}

/** Bloco que entra no card aberto quando quem abre é a social mídia. */
export function PainelDaAgenciaNoCard({ postId, producaoStatus, aprovacao, cache, nomeParceiro, onEuResolvo, onAbrirPost }: {
  postId: string;
  onAbrirPost?: () => void;
  producaoStatus: string | null | undefined;
  aprovacao: string | null | undefined;
  cache: number | null | undefined;
  nomeParceiro?: string | null;
  onEuResolvo?: () => void;
}) {
  const salvarCache = useAtualizarCache();
  const [valor, setValor] = useState<number | null>(cache ?? null);
  useEffect(() => { setValor(cache ?? null); }, [cache, postId]);
  // Compara como número: null e 0 são o mesmo "sem cachê".
  const mudou = Number(valor ?? 0) !== Number(cache ?? 0);
  const revisar = precisaRevisar(producaoStatus, aprovacao);
  const semCache = !cache || Number(cache) <= 0;
  const { data: pedidos = {} } = usePedidosDoCliente(revisar && aprovacao === "ajuste_solicitado" ? [postId] : []);
  const pedido = pedidos[postId] ?? null;
  const { data: midia } = useMidiaDaEntrega(revisar ? [postId] : []);
  const semArquivo = revisar && !pedido && !!midia?.[postId] && !midia[postId].temMidia;

  return (
    <div className="mt-4 space-y-3">
      {revisar && semArquivo && (
        <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/40 p-3.5">
          <AcoesDeRevisao postId={postId} nomeParceiro={nomeParceiro} onEuResolvo={onEuResolvo} onAbrirPost={onAbrirPost ?? onEuResolvo} />
        </div>
      )}
      {revisar && !semArquivo && (
        <div className="rounded-2xl border-2 border-green-200 bg-green-50/60 p-3.5">
          <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-green-800 flex items-center gap-1.5 mb-0.5">
            <CheckCircle2 className="h-3.5 w-3.5" /> {pedido ? "Volta do cliente pra você decidir" : "Entrega pra você revisar"}
          </p>
          <p className="text-[0.75rem] font-body text-green-900/75 mb-2.5 leading-snug">
            {pedido
              ? <>O parceiro ainda não sabe deste pedido. <b>Mandar pro parceiro</b> devolve a peça pra ele com o texto do cliente; <b>Eu resolvo</b> é quando o ajuste é seu (legenda, data).</>
              : <>Confira o material. <b>Tá ok</b> manda a peça pra "Aguardando cliente". <b>Pedir ajuste</b> devolve pro parceiro com o motivo.</>}
          </p>
          <AcoesDeRevisao postId={postId} nomeParceiro={nomeParceiro} pedidoCliente={pedido} onEuResolvo={onEuResolvo} />
        </div>
      )}

      {podeReabrirAposCliente(producaoStatus, aprovacao) && (
        <AjusteForaDoCria postId={postId} aprovacao={aprovacao} nomeParceiro={nomeParceiro} />
      )}

      <div className={cn("rounded-2xl border p-3.5", semCache ? "border-amber-200 bg-amber-50/60" : "border-border bg-muted/30")}>
        <p className={cn("text-[0.6875rem] font-bold uppercase tracking-wider flex items-center gap-1.5 mb-2",
          semCache ? "text-amber-800" : "text-muted-foreground")}>
          <Wallet className="h-3.5 w-3.5" /> Cachê desta peça
          {!semCache && <span className="normal-case tracking-normal font-display text-[0.8125rem] text-foreground ml-auto">{brlReais(Number(cache))}</span>}
        </p>
        <div className="flex items-center gap-2">
          <MoneyInput value={valor} onChange={setValor} className="h-9 rounded-xl flex-1 bg-card" />
          <Button size="sm" className="rounded-xl h-9" disabled={!mudou || salvarCache.isPending}
            onClick={() => salvarCache.mutate({ postId, cache: valor })}>
            {salvarCache.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Salvar"}
          </Button>
        </div>
        <p className="text-[0.6875rem] font-body text-muted-foreground mt-1.5 leading-snug">
          {semCache
            ? "Sem valor, a peça não entra no seu Caixa nem no \"a receber\" do parceiro."
            : producaoStatus === "entregue"
              ? "Já está no Caixa como despesa. Mudar aqui corrige o valor enquanto não estiver pago."
              : "Vira despesa no Caixa quando o parceiro entregar."}
        </p>
      </div>
    </div>
  );
}

/** O cliente já aprovou (ou está com a peça) e pediu alteração por fora do Cria.
 *  Devolve pro parceiro com o motivo e reabre a aprovação: a arte nova volta
 *  pra "Pra você revisar" e depois vai de novo pro cliente. */
function AjusteForaDoCria({ postId, aprovacao, nomeParceiro }: {
  postId: string; aprovacao: string | null | undefined; nomeParceiro?: string | null;
}) {
  const ajuste = usePedirAjuste();
  const proporPrazo = useProporPrazo();
  const [pedindo, setPedindo] = useState(false);
  const [motivo, setMotivo] = useState("");
  /* NOVA DATA JUNTO DO AJUSTE (Walter, 14/10/2026). Ajuste pedido depois do
     prazo combinado quase sempre precisa de prazo novo, e antes ela tinha que
     mandar o ajuste e depois abrir o "Entrega" no topo. Opcional: vazio, o
     prazo fica como estava. Vai como proposta, o parceiro topa ou sugere outra. */
  const [novaData, setNovaData] = useState("");
  const limpar = () => { setPedindo(false); setMotivo(""); setNovaData(""); };
  useEffect(() => { limpar(); }, [postId]);
  const ocupado = ajuste.isPending || proporPrazo.isPending;
  const mandar = () => {
    const data = novaData;
    ajuste.mutate({ postId, motivo: `O cliente pediu: ${motivo.trim()}` }, {
      onSuccess: () => {
        if (data) proporPrazo.mutate({ postId, data }, { onSettled: limpar });
        else limpar();
      },
    });
  };
  const quem = nomeParceiro?.split(" ")[0] ?? "o parceiro";
  const aprovado = aprovacao === "aprovado";

  if (!pedindo) {
    return (
      <div>
        <Button size="sm" variant="outline" className="rounded-xl h-8 border-violet-300 text-violet-700 hover:bg-violet-50"
          onClick={() => setPedindo(true)}>
          <RotateCcw className="h-3.5 w-3.5 mr-1" /> Pedir ajuste pro {quem}
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border-2 border-violet-200 bg-violet-50/50 p-3.5 space-y-2">
      <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-violet-800">Ajuste pedido fora do Cria</p>
      <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} autoFocus
        placeholder={`O que o cliente pediu? Junte tudo num texto só pra ${quem}.`}
        className="resize-none text-[0.8125rem] bg-card" />
      <div className="flex items-center gap-2 flex-wrap">
        <label htmlFor={`nova-data-${postId}`} className="text-[0.75rem] font-body font-semibold text-violet-900">
          Nova data de entrega
        </label>
        <input id={`nova-data-${postId}`} type="date" value={novaData} min={hojeBR()}
          onChange={(e) => setNovaData(e.target.value)}
          className="h-8 rounded-lg border border-violet-200 bg-card px-2 text-[0.78125rem] font-body text-foreground" />
        <span className="text-[0.6875rem] font-body text-muted-foreground">
          {novaData ? `${quem} topa ou sugere outra.` : "Opcional. Vazio, o prazo fica como está."}
        </span>
      </div>
      <p className="text-[0.6875rem] font-body text-muted-foreground leading-snug">
        {aprovado ? "A aprovação do cliente é desfeita" : "A peça sai de \"Aguardando cliente\""}: quando {quem} entregar de novo, volta pra você revisar e depois vai pro cliente.
      </p>
      <div className="flex items-center gap-2 justify-end">
        <Button size="sm" variant="ghost" className="rounded-xl h-8" disabled={ocupado}
          onClick={limpar}>
          Cancelar
        </Button>
        <Button size="sm" className="rounded-xl h-8 bg-violet-600 hover:bg-violet-700 text-white" disabled={ocupado || !motivo.trim()}
          onClick={mandar}>
          {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><RotateCcw className="h-3.5 w-3.5 mr-1" /> Mandar pro {quem}</>}
        </Button>
      </div>
    </div>
  );
}
