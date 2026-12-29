import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Briefcase, ExternalLink, Loader2, MessageCircle, Plus, Search, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ErroAoCarregar } from "@/components/shared/ErroAoCarregar";
import { ChatDoCard, CardAbertoDialog } from "@/pages/app/MinhasDemandas";
import { PainelConversa, TelaCheiaNoCelular } from "@/components/criakut/Propostas";
import {
  useAcoesDoParceiro, useApagarMensagem, useCardDoParceiro, useCoresDasAgencias, useFilaDoParceiro, useMarcarConversaLida,
} from "@/hooks/useParceiro";
import { useAcessoCriakut } from "@/hooks/useCriakut";
import { useCaixaDoParceiro, useVistoPeloOutro } from "@/hooks/useMensagensParceiro";
import {
  agenciasDaCaixa, filtrarCaixa, pecasSemConversa, pedeAtencao, quandoFoi, totalPraLer,
  type FiltroDaCaixa, type FioDaCaixa,
} from "@/lib/caixaMensagens";

/* ═══════════════════════════════════════════════════════════════════════════
   MENSAGENS DO PRESTADOR (Walter, 29/12/2026)

   "Identificar o fluxo de comunicação entre eles e a social media e também o
   fluxo de comunicação com o Criakut pra eles conseguirem receber as mensagens
   de lá." O designer, o editor e o filmmaker conversavam em dois lugares e não
   tinham lista de nenhum: a conversa com a agência morava dentro de cada card
   e a do Criakut, dentro da aba Propostas. Quem respondeu? Só abrindo um por um.

   Aqui é UMA caixa, no formato de app de mensagem: a conversa mais recente em
   cima, o número do que não foi lido, e a origem escrita na linha (Agência ou
   Criakut). No celular, uma coisa de cada vez: lista, toca, conversa, volta.

   Não nasce chat novo. A conversa da peça é a mesma do card (o que ele escreve
   aqui a agência vê lá) e a do Criakut é a mesma tela de Propostas, com
   responder, reação e tique de lida.

   A conversa aberta mora no endereço (?post= pra peça, ?p= pro Criakut): o
   aviso do sino cai direto nela e o voltar do aparelho fecha a conversa.

   Referência de tela: caixa do Linear (bolinha de não lido antes do título,
   origem na linha de apoio) e do Substack (filtros em pílula).
   ═══════════════════════════════════════════════════════════════════════════ */

const ETAPA: Record<string, { txt: string; cls: string }> = {
  aguardando: { txt: "Novo", cls: "bg-[hsl(var(--cria-laranja)/0.14)] text-[hsl(var(--cria-laranja))]" },
  em_producao: { txt: "Fazendo", cls: "bg-primary/10 text-primary" },
  ajuste: { txt: "Em ajuste", cls: "bg-[hsl(var(--cria-amarelo)/0.28)] text-foreground" },
  entregue: { txt: "Entregue", cls: "bg-[hsl(var(--cria-verde)/0.14)] text-[hsl(var(--cria-verde))]" },
};

const FILTROS: { id: FiltroDaCaixa; txt: string }[] = [
  { id: "todas", txt: "Todas" },
  { id: "nao_lidas", txt: "Não lidas" },
  { id: "agencias", txt: "Agências" },
  { id: "criakut", txt: "Criakut" },
];

const chip = (on: boolean) => cn(
  "inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-4 text-[0.8125rem] font-bold transition-colors",
  on ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground");

function Retrato({ fio, className }: { fio: Pick<FioDaCaixa, "foto" | "cor" | "quem" | "origem">; className?: string }) {
  return (
    <span className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-full text-[0.8125rem] font-extrabold text-white", className)}
      style={{ backgroundColor: fio.cor || (fio.origem === "criakut" ? "#EC4899" : "#7C6FF0") }}>
      {fio.foto ? <img src={fio.foto} alt="" loading="lazy" className="h-full w-full object-cover" /> : fio.quem.charAt(0).toUpperCase()}
    </span>
  );
}

/* ── A CONVERSA DA PEÇA ─────────────────────────────────────────────────────
   Isolada num componente pra que a consulta do card e o carimbo de leitura
   existam só pra conversa que está na tela. */
function ConversaDaPeca({ postId, aoVoltar, aoAbrirCard }: { postId: string; aoVoltar: () => void; aoAbrirCard: () => void }) {
  const { data: card, isLoading, isError, refetch, isFetching } = useCardDoParceiro(postId);
  const { comentar, anexar } = useAcoesDoParceiro(postId);
  const marcarLida = useMarcarConversaLida();
  const apagar = useApagarMensagem();
  const { data: cores = {} } = useCoresDasAgencias();
  const [texto, setTexto] = useState("");
  const qtd = card?.comentarios?.length ?? 0;
  const { data: vistoAte = null } = useVistoPeloOutro(postId, qtd);

  // Leu = abriu. Refaz quando chega fala nova com a conversa na tela.
  useEffect(() => {
    if (card) marcarLida.mutate(postId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, !!card, qtd]);

  const cabecalho = (titulo: string, apoio: string, etapa?: string | null, cor?: string | null, logo?: string | null) => (
    <div className="flex shrink-0 items-center gap-1 border-b border-border py-1.5 pl-1 pr-2 lg:pl-3">
      <button type="button" onClick={aoVoltar} aria-label="Voltar pra Mensagens" className="grid h-11 w-11 shrink-0 place-items-center lg:hidden">
        <ArrowLeft className="h-5 w-5" />
      </button>
      <Retrato fio={{ foto: logo ?? null, cor: cor ?? null, quem: apoio || "A", origem: "demanda" }} className="h-10 w-10" />
      <span className="ml-1.5 min-w-0 flex-1 leading-tight">
        <b className="block truncate text-[0.9375rem]">{titulo}</b>
        <span className="flex min-w-0 items-center gap-1.5 text-[0.75rem] text-muted-foreground">
          <span className="truncate">{apoio}</span>
          {etapa && ETAPA[etapa] && <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold", ETAPA[etapa].cls)}>{ETAPA[etapa].txt}</span>}
        </span>
      </span>
      <Button size="sm" variant="outline" className="h-11 shrink-0 rounded-2xl" onClick={aoAbrirCard}>
        <ExternalLink className="h-4 w-4 sm:mr-1.5" /> <span className="max-sm:sr-only">Abrir card</span>
      </Button>
    </div>
  );

  if (isLoading) {
    return (
      <TelaCheiaNoCelular>
        {cabecalho("Carregando", "", null)}
        <div className="grid flex-1 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      </TelaCheiaNoCelular>
    );
  }
  if (isError || !card) {
    return (
      <TelaCheiaNoCelular>
        {cabecalho("Conversa", "", null)}
        <div className="grid flex-1 place-items-center p-6">
          {isError
            ? <ErroAoCarregar oQue="esta conversa" aoTentarDeNovo={() => void refetch()} tentando={isFetching} compacto />
            : <p className="text-center text-[0.875rem] text-muted-foreground">Esta peça saiu da sua fila. A conversa dela não abre mais por aqui.</p>}
        </div>
      </TelaCheiaNoCelular>
    );
  }

  const cor = card.marca.cor || "#4B3FA8";
  const enviar = async () => {
    const t = texto.trim();
    if (!t) return;
    await comentar.mutateAsync(t);
    setTexto("");
  };

  return (
    <TelaCheiaNoCelular>
      <ChatDoCard
        className="flex h-full min-h-0 flex-1 flex-col bg-card"
        cor={cor}
        mensagens={card.comentarios}
        vistoAte={vistoAte}
        texto={texto}
        setTexto={setTexto}
        enviar={enviar}
        enviando={comentar.isPending}
        anexando={anexar.isPending}
        aoMandarImagem={(arquivo) => anexar.mutate({ arquivo, naConversa: true, legenda: texto.trim() || undefined })}
        aoLimparTexto={() => setTexto("")}
        aoApagar={(id) => apagar.mutate(id)}
        rodape="Enter manda. A agência recebe o aviso e vê a mesma conversa dentro do card."
        quem={{ meuPapel: "parceiro", nomeAgencia: card.agencia, corAgencia: card.agencia_id ? cores[card.agencia_id] ?? null : null }}
        titulo={cabecalho(card.titulo || "Sem título", [card.agencia, card.marca.nome].filter(Boolean).join(" · "), card.producao_status, card.marca.cor, card.marca.logo)}
      />
    </TelaCheiaNoCelular>
  );
}

export default function Mensagens() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const caixa = useCaixaDoParceiro(30_000);
  const { data: fila = [] } = useFilaDoParceiro();
  const { temAcesso: temCriakut } = useAcessoCriakut();
  const [filtro, setFiltro] = useState<FiltroDaCaixa>("todas");
  const [busca, setBusca] = useState("");
  const [agenciaId, setAgenciaId] = useState<string | null>(null);
  const [comecando, setComecando] = useState(false);
  const [cardAberto, setCardAberto] = useState<string | null>(null);

  const postAberto = params.get("post");
  const propostaAberta = params.get("p");
  const temAberta = !!postAberto || !!propostaAberta;
  const abrir = (fio: Pick<FioDaCaixa, "origem" | "id"> | null) => {
    const n = new URLSearchParams(params);
    n.delete("post"); n.delete("p");
    if (fio) n.set(fio.origem === "demanda" ? "post" : "p", fio.id);
    setParams(n, { replace: !fio });
  };

  const agencias = useMemo(() => agenciasDaCaixa(caixa.fios), [caixa.fios]);
  const visiveis = useMemo(
    () => filtrarCaixa(caixa.fios, { filtro, busca, agenciaId: filtro === "criakut" ? null : agenciaId }),
    [caixa.fios, filtro, busca, agenciaId],
  );
  const praLer = useMemo(() => totalPraLer(caixa.fios), [caixa.fios]);
  /* Peças abertas que ainda não têm conversa: é daqui que nasce uma nova. Sem
     a migration da caixa (disponivel = false), TODA peça aberta entra aqui: a
     tela segue útil, só sem prévia e sem contador. */
  const semConversa = useMemo(() => pecasSemConversa(fila, caixa.conversas), [fila, caixa.conversas]);

  const linha = (f: FioDaCaixa) => {
    const ativa = f.origem === "demanda" ? f.id === postAberto : f.id === propostaAberta;
    // A conversa aberta não mostra contador: ela se marca como lida sozinha.
    const novas = ativa ? 0 : f.naoLidas;
    const atencao = !ativa && pedeAtencao(f);
    return (
      <button key={f.chave} type="button" onClick={() => abrir(f)} aria-current={ativa ? "true" : undefined}
        className={cn("flex min-h-[76px] w-full items-start gap-3 px-3.5 py-3 text-left transition-colors",
          ativa ? "bg-primary/[0.07]" : "hover:bg-muted/50")}>
        <Retrato fio={f} className="mt-0.5 h-11 w-11" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            {atencao && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-primary" />}
            <span className={cn("min-w-0 flex-1 truncate text-[0.9375rem] leading-tight", atencao ? "font-extrabold" : "font-bold")}>{f.titulo}</span>
            <span className={cn("shrink-0 text-[0.6875rem]", atencao ? "font-bold text-primary" : "text-muted-foreground")}>{quandoFoi(f.em)}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[0.75rem] text-muted-foreground">
            {f.origem === "criakut"
              ? <UsersRound className="h-3.5 w-3.5 shrink-0 text-pink-500" aria-label="Criakut" />
              : <Briefcase className="h-3.5 w-3.5 shrink-0 text-violet-500" aria-label="Agência" />}
            <span className="truncate">{f.quem}{f.apoio ? ` · ${f.apoio}` : ""}</span>
          </span>
          <span className="mt-1 flex items-center gap-2">
            <span className={cn("min-w-0 flex-1 truncate text-[0.8125rem]", atencao ? "font-semibold text-foreground" : "text-muted-foreground")}>
              {f.minha ? "Você: " : ""}{f.previa}
            </span>
            {novas > 0 ? (
              <span aria-label={`${novas} não lida${novas > 1 ? "s" : ""}`}
                className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[0.6875rem] font-extrabold leading-none text-primary-foreground tabular-nums">
                {novas > 99 ? "99+" : novas}
              </span>
            ) : f.suaVez && !ativa ? (
              <span className="shrink-0 rounded-md bg-primary px-1.5 py-0.5 text-[0.6875rem] font-bold text-primary-foreground">Sua vez</span>
            ) : null}
          </span>
        </span>
      </button>
    );
  };

  const vazio = caixa.fios.length === 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[380px_minmax(0,1fr)]">
      {/* ── A LISTA ── (no celular some quando uma conversa está aberta) */}
      <div className={cn("min-w-0", temAberta && "max-lg:hidden")}>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
          {FILTROS.filter((f) => f.id !== "criakut" || temCriakut || caixa.fios.some((x) => x.origem === "criakut")).map((f) => (
            <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)} className={chip(filtro === f.id)}>
              {f.txt}
              {f.id === "nao_lidas" && praLer > 0 && (
                <span className={cn("grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[0.6875rem] font-extrabold tabular-nums",
                  filtro === f.id ? "bg-background text-foreground" : "bg-primary text-primary-foreground")}>{praLer > 99 ? "99+" : praLer}</span>
              )}
            </button>
          ))}
        </div>

        <div className="mt-3 flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar nas mensagens</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar peça, agência ou pessoa"
              className="h-11 w-full rounded-2xl border border-border bg-card pl-10 pr-3 text-base sm:text-[0.875rem]" />
          </label>
          {semConversa.length > 0 && (
            <Button variant="outline" className="h-11 shrink-0 rounded-2xl" aria-expanded={comecando} onClick={() => setComecando((v) => !v)}>
              <Plus className="mr-1 h-4 w-4" /> Nova
            </Button>
          )}
        </div>

        {agencias.length > 1 && filtro !== "criakut" && (
          <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
            <button type="button" aria-pressed={!agenciaId} onClick={() => setAgenciaId(null)} className={chip(!agenciaId)}>Todas as agências</button>
            {agencias.map((a) => (
              <button key={a.id} type="button" aria-pressed={agenciaId === a.id} onClick={() => setAgenciaId(a.id)} className={chip(agenciaId === a.id)}>{a.nome}</button>
            ))}
          </div>
        )}

        {/* Começar conversa sobre uma peça que ainda não tem fala. */}
        {comecando && semConversa.length > 0 && (
          <div className="mt-3 overflow-hidden rounded-[22px] border border-border bg-card">
            <p className="px-4 pb-1 pt-3 text-[0.75rem] font-bold uppercase tracking-wider text-muted-foreground">Falar com a agência sobre qual peça?</p>
            <div className="max-h-72 divide-y divide-border/60 overflow-y-auto">
              {semConversa.map((p) => (
                <button key={p.post_id} type="button" onClick={() => { setComecando(false); abrir({ origem: "demanda", id: p.post_id }); }}
                  className="flex min-h-[52px] w-full flex-col justify-center px-4 py-2 text-left hover:bg-muted/50">
                  <span className="truncate text-[0.875rem] font-semibold">{p.titulo || "Sem título"}</span>
                  <span className="truncate text-[0.75rem] text-muted-foreground">{p.agencia_nome} · {p.cliente_nome}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-3">
          {caixa.carregando ? (
            <div className="grid place-items-center rounded-[22px] border border-border bg-card py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : caixa.erro ? (
            <ErroAoCarregar oQue="suas mensagens" aoTentarDeNovo={caixa.tentarDeNovo} tentando={caixa.tentando} />
          ) : vazio ? (
            /* VAZIO QUE ENSINA O PRÓXIMO PASSO: de onde vem a primeira conversa. */
            <div className="rounded-[22px] border border-dashed border-border bg-card px-5 py-10 text-center">
              <MessageCircle className="mx-auto mb-3 h-8 w-8 text-muted-foreground/70" />
              <p className="text-[0.9375rem] font-bold">Nenhuma conversa ainda</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[0.8125rem] leading-relaxed text-muted-foreground">
                {semConversa.length > 0
                  ? "Você tem peça na fila. Toque em Nova pra tirar uma dúvida com a agência sem sair daqui: a conversa fica guardada no card."
                  : "Aqui chegam as falas das agências em cada peça e as propostas do Criakut. Elas aparecem quando uma agência te mandar a primeira demanda ou alguém pedir orçamento na sua página."}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button className="h-11 rounded-2xl" onClick={() => (semConversa.length > 0 ? setComecando(true) : navigate("/socialmidia/demandas"))}>
                  {semConversa.length > 0 ? "Começar uma conversa" : "Ver minhas demandas"}
                </Button>
                {temCriakut && (
                  <Button variant="outline" className="h-11 rounded-2xl" onClick={() => navigate("/socialmidia/criakut")}>Abrir minha página no Criakut</Button>
                )}
              </div>
            </div>
          ) : visiveis.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-border bg-card px-5 py-10 text-center">
              <p className="text-[0.875rem] font-semibold">{filtro === "nao_lidas" && !busca ? "Tudo lido por aqui" : "Nada com esse filtro"}</p>
              <Button variant="outline" className="mt-3 h-11 rounded-2xl" onClick={() => { setFiltro("todas"); setBusca(""); setAgenciaId(null); }}>Ver todas</Button>
            </div>
          ) : (
            <div className="divide-y divide-border/60 overflow-hidden rounded-[22px] border border-border bg-card">{visiveis.map(linha)}</div>
          )}
        </div>
      </div>

      {/* ── A CONVERSA ── */}
      <div className={cn("min-w-0", !temAberta && "max-lg:hidden")}>
        {/* key: trocar de conversa zera rolagem, rascunho e o canal de tempo real da anterior. */}
        {postAberto ? (
          <ConversaDaPeca key={postAberto} postId={postAberto} aoVoltar={() => abrir(null)} aoAbrirCard={() => setCardAberto(postAberto)} />
        ) : propostaAberta ? (
          <PainelConversa key={propostaAberta} id={propostaAberta} onVoltar={() => abrir(null)} voltarPara="Mensagens" />
        ) : (
          <div className="grid h-full min-h-[320px] place-items-center rounded-[22px] border border-dashed border-border p-8 text-center">
            <div>
              <MessageCircle className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
              <p className="text-[0.875rem] font-semibold">Escolha uma conversa</p>
              <p className="mx-auto mt-1 max-w-xs text-[0.8125rem] leading-relaxed text-muted-foreground">
                As conversas com as agências e as do Criakut ficam juntas aqui, a mais recente em cima.
              </p>
            </div>
          </div>
        )}
      </div>

      <CardAbertoDialog postId={cardAberto} aoFechar={() => setCardAberto(null)} />
    </div>
  );
}
