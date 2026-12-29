import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, ArrowDown, ArrowLeft, Ban, Check, CheckCircle2, FileDown, Flag, Handshake, Loader2, MoreHorizontal, Paperclip, PackageCheck,
  ScrollText, Send, ShieldCheck, Star, User, Wallet, X,
} from "lucide-react";
import { toast } from "sonner";
import { confirmar } from "@/components/shared/Confirm";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  ACEITA_ANEXO, anexoPermitido, useAcaoProposta, useBaseCriakut, useConversa, useMandarMensagem, useMinhasPropostas,
} from "@/hooks/useCriakut";
import {
  PONTE_TEXTO, STATUS_PROPOSTA, UNIDADES, iniciais, nomeFuncao, precoTexto, reaisParaCentavos,
  type Conversa, type ResumoProposta, type Unidade,
} from "@/lib/criakut";
import { cn } from "@/lib/utils";
import { hojeBR } from "@/lib/date-br";
import {
  DenunciarDialog, ErroComRetry, MenuAcoes, RegrasCriakut, chipTom, useBloquearComAviso, type AlvoDenuncia, type ItemMenu,
} from "./Pecas";

/* PROPOSTAS. Lista de todas as negociações (as que eu pedi e as que me
   pediram) e a conversa de cada uma. O que cada um pode fazer depende do
   papel e do momento, e o banco confere tudo de novo:
     negociando → aceitar, contrapropor, recusar (ou retirar a minha);
     fechado    → quem foi contratado entrega com arquivo; quem contratou
                  conclui (só com entrega registrada) e marca "paguei";
     concluído  → os dois avaliam, às cegas.
   O pagamento é combinado entre os dois: o Cria só registra. */

const Avatar = ({ nome, foto, className }: { nome: string; foto: string | null; className?: string }) =>
  foto ? <img src={foto} alt="" className={cn("rounded-full object-cover", className)} />
    : <span className={cn("grid place-items-center rounded-full bg-primary font-extrabold text-primary-foreground", className)}>{iniciais(nome)}</span>;

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const chaveDia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
/** "Hoje", "Ontem" ou "12 de dez." (com o ano quando não é o atual): a pílula que separa os dias na conversa. */
function rotuloDia(iso: string) {
  const d = new Date(iso), hoje = new Date();
  const ontem = new Date(hoje); ontem.setDate(hoje.getDate() - 1);
  if (d.toDateString() === hoje.toDateString()) return "Hoje";
  if (d.toDateString() === ontem.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-BR", d.getFullYear() === hoje.getFullYear() ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

/* CONVERSA EM TELA CHEIA NO CELULAR (Walter, 29/12/2026: "estilo Telegram").
   Antes a conversa era um cartão de 560px com a lista presa em 52vh: em 390px
   o campo de escrever caía pra baixo da barra do app e o teclado cobria.
   Agora, abaixo de 1024px, ela abre por cima de tudo (inclusive da barra de
   baixo), ocupa a área visível e o campo fica colado no rodapé. A altura vem
   do visualViewport porque no iPhone o teclado não encolhe 100dvh: sem isso o
   campo ficaria atrás do teclado. No computador segue dentro da página. */
function useTelaLarga() {
  const consulta = "(min-width: 1024px)";
  const [larga, setLarga] = useState(() => typeof window !== "undefined" && window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const ouvir = () => setLarga(m.matches);
    ouvir();
    m.addEventListener("change", ouvir);
    return () => m.removeEventListener("change", ouvir);
  }, []);
  return larga;
}

function TelaCheiaNoCelular({ children }: { children: ReactNode }) {
  const larga = useTelaLarga();
  const [area, setArea] = useState<{ topo: number; altura: number } | null>(null);
  useEffect(() => {
    if (larga) return;
    const vv = window.visualViewport;
    const ler = () => setArea(vv ? { topo: vv.offsetTop, altura: vv.height } : null);
    ler();
    vv?.addEventListener("resize", ler);
    vv?.addEventListener("scroll", ler);
    // A página de trás não rola enquanto a conversa está por cima.
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      vv?.removeEventListener("resize", ler);
      vv?.removeEventListener("scroll", ler);
      document.body.style.overflow = antes;
    };
  }, [larga]);
  if (larga) {
    return <div className="flex h-[calc(100dvh-14rem)] max-h-[860px] min-h-[480px] flex-col overflow-hidden rounded-[22px] border border-border bg-card lg:sticky lg:top-4">{children}</div>;
  }
  /* z-50 e no fim do <body>: fica por cima da barra de baixo (mesmo z, vem
     depois) e por baixo das janelas e menus, que abrem depois dela. */
  return createPortal(
    <div className="fixed inset-x-0 z-50 flex flex-col bg-card pt-[var(--topo-app)]"
      style={area ? { top: area.topo, height: area.altura } : { top: 0, bottom: 0 }}>
      {children}
    </div>,
    document.body,
  );
}
const dataBr = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : null);

export function Propostas() {
  const [params, setParams] = useSearchParams();
  const aberta = params.get("p");
  const lista = useMinhasPropostas();
  const [filtro, setFiltro] = useState<"todas" | "vez" | "andamento" | "fim">("todas");
  const abrir = (id: string | null) => {
    const n = new URLSearchParams(params);
    if (id) n.set("p", id); else n.delete("p");
    setParams(n, { replace: !id });
  };
  const itens = (lista.data ?? []).filter((p) =>
    filtro === "todas" ? true
      : filtro === "vez" ? p.minha_vez || (p.status === "concluida" && !p.ja_avaliei)
      : filtro === "andamento" ? p.status === "aberta" || p.status === "fechada"
      : p.status === "concluida" || p.status === "recusada" || p.status === "cancelada");

  return (
    <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
      <div className={cn("min-w-0", aberta && "max-lg:hidden")}>
        <h1 className="font-display text-[clamp(22px,3.4vw,38px)] font-extrabold leading-[1.05]">Propostas</h1>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {([["todas", "Todas"], ["vez", "Sua vez"], ["andamento", "Em andamento"], ["fim", "Encerradas"]] as const).map(([k, n]) => (
            <button key={k} type="button" onClick={() => setFiltro(k)}
              className={chipTom(filtro === k)}>{n}</button>
          ))}
        </div>
        <div className="mt-3 grid gap-2">
          {lista.isLoading ? <Loader2 className="mx-auto my-10 h-5 w-5 animate-spin text-muted-foreground" />
            : lista.isError ? <ErroComRetry texto="Não consegui abrir suas propostas agora." onRetry={() => void lista.refetch()} tentando={lista.isFetching} />
            : itens.length === 0 ? <p className="py-10 text-center text-[0.84375rem] text-muted-foreground">Nada aqui. Peça orçamento numa página ou mande proposta no mural.</p>
            : itens.map((p) => <ItemLista key={p.id} p={p} ativo={p.id === aberta} onClick={() => abrir(p.id)} />)}
        </div>
      </div>
      <div className={cn("min-w-0", !aberta && "max-lg:hidden")}>
        {aberta ? <PainelConversa id={aberta} onVoltar={() => abrir(null)} />
          : <div className="grid h-full min-h-[320px] place-items-center rounded-[22px] border border-dashed border-border text-[0.84375rem] text-muted-foreground">Escolha uma proposta pra ver a conversa.</div>}
      </div>
    </div>
  );
}

function ItemLista({ p, ativo, onClick }: { p: ResumoProposta; ativo: boolean; onClick: () => void }) {
  const st = STATUS_PROPOSTA[p.status];
  const avaliar = p.status === "concluida" && !p.ja_avaliei;
  return (
    <button type="button" onClick={onClick}
      className={cn("grid grid-cols-[auto_1fr] gap-3 rounded-[22px] border bg-card p-3 text-left transition-colors", ativo ? "border-primary" : "border-border hover:border-foreground/40")}>
      <Avatar nome={p.outro_nome} foto={p.outro_foto} className="h-11 w-11 text-[0.8125rem]" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <b className="truncate text-[0.875rem]">{p.outro_nome}</b>
          <span className="ml-auto shrink-0 text-[0.6875rem] text-muted-foreground">{p.papel === "contratante" ? "você contrata" : "você é contratada(o)"}</span>
        </span>
        <span className="block truncate text-[0.8125rem] font-semibold">{p.titulo}</span>
        <span className="block truncate text-[0.75rem] text-muted-foreground">{p.ultima_msg ?? ""}</span>
        <span className="mt-1.5 flex flex-wrap gap-1 text-[0.6875rem] font-bold">
          <span className={cn("rounded-md px-1.5 py-0.5", st.cor)}>{st.nome}</span>
          {(p.minha_vez || avaliar) && <span className="rounded-md bg-primary px-1.5 py-0.5 text-primary-foreground">{avaliar ? "Avalie" : "Sua vez"}</span>}
          {p.parada && <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-red-800 dark:bg-red-950/50 dark:text-red-300">15 dias sem entrega</span>}
          <span className="rounded-md bg-muted px-1.5 py-0.5 font-semibold">{precoTexto(p.valor_centavos, p.unidade)}</span>
        </span>
      </span>
    </button>
  );
}

function PainelConversa({ id, onVoltar }: { id: string; onVoltar: () => void }) {
  const navigate = useNavigate();
  const base = useBaseCriakut();
  const q = useConversa(id);
  const acao = useAcaoProposta();
  const msg = useMandarMensagem();
  const bloqueio = useBloquearComAviso();
  const [texto, setTexto] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [contra, setContra] = useState(false);
  const [entregar, setEntregar] = useState(false);
  const [avaliar, setAvaliar] = useState(false);
  const [denuncia, setDenuncia] = useState<AlvoDenuncia>(null);
  const [regras, setRegras] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  /* ROLAGEM (Walter, 29/12/2026). A conversa abre na última mensagem. Mensagem
     nova só puxa pro fim se a pessoa já estava lá embaixo (ou se foi ela que
     mandou): quem subiu pra reler não é arrancado do lugar, e ganha o botão
     "ir pro fim" com o aviso de mensagem nova. */
  const noFim = useRef(true);
  const [longeDoFim, setLongeDoFim] = useState(false);
  const [temNova, setTemNova] = useState(false);
  const mensagens = q.data?.mensagens;
  const n = mensagens?.length ?? 0;
  const ultimaMinha = n > 0 ? !!mensagens![n - 1].meu : false;
  const irProFim = (suave = false) => {
    const el = listaRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: suave ? "smooth" : "auto" });
    setTemNova(false);
  };
  const aoRolar = () => {
    const el = listaRef.current;
    if (!el) return;
    const falta = el.scrollHeight - el.scrollTop - el.clientHeight;
    noFim.current = falta < 80;
    setLongeDoFim(falta > 240);
    if (noFim.current) setTemNova(false);
  };
  useEffect(() => { setTexto(""); setArquivo(null); noFim.current = true; setLongeDoFim(false); setTemNova(false); }, [id]);
  useLayoutEffect(() => {
    if (n === 0) return;
    if (noFim.current || ultimaMinha) irProFim(); else setTemNova(true);
  }, [n, id, ultimaMinha]);

  if (q.isLoading) return <TelaCheiaNoCelular><CabecalhoSimples onVoltar={onVoltar} /><div className="grid flex-1 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div></TelaCheiaNoCelular>;
  const c = q.data;
  if (q.isError && !c) return <TelaCheiaNoCelular><CabecalhoSimples onVoltar={onVoltar} /><ErroComRetry className="flex-1 justify-center" texto="Não consegui abrir essa conversa agora." onRetry={() => void q.refetch()} tentando={q.isFetching} /></TelaCheiaNoCelular>;
  if (!c) return <TelaCheiaNoCelular><CabecalhoSimples onVoltar={onVoltar} /><p className="grid flex-1 place-items-center p-8 text-center text-[0.875rem] text-muted-foreground">Essa conversa não existe ou não é sua.</p></TelaCheiaNoCelular>;

  const p = c.proposta;
  const souContratante = c.papel === "contratante";
  const ativa = p.status === "aberta" || p.status === "fechada" || p.status === "concluida";
  const st = STATUS_PROPOSTA[p.status];
  /* A outra pessoa pode ter apagado a página (29/12/2026): a conversa fica, mas sem endereço pra abrir. */
  const outro = c.outro as Conversa["outro"] & { slug: string | null; user_id?: string | null };
  const autor = outro.slug ? { nome: outro.nome, slug: outro.slug } : null;
  const abrirPagina = () => { if (outro.slug) navigate(`${base}/${outro.slug}`); };

  const enviar = async () => {
    if (!texto.trim() && !arquivo) return;
    const r = await msg.mutateAsync({ proposta: id, texto: texto.trim(), arquivo });
    setTexto(""); setArquivo(null);
    if (r?.aviso_contato) toast.warning("Combinar por fora tira a proteção do histórico e da avaliação. Se der problema, só vale o que está aqui.", { duration: 7000 });
  };

  const ponteLink = (() => {
    if (!p.ponte || base !== "/socialmidia/criakut") return null;
    if (p.ponte === "parceiros") return souContratante ? { txt: "Abrir Equipe", to: "/socialmidia/equipe" } : { txt: "Minhas demandas", to: "/socialmidia/demandas" };
    if (p.ponte === "carteira" && !souContratante) return { txt: "Abrir Clientes", to: "/socialmidia/clientes" };
    return null;
  })();

  /* MENU DA CONVERSA (Apple 1.2): denunciar e bloquear à mão, no cabeçalho. */
  const itensMenu: ItemMenu[] = [
    ...(outro.slug ? [{ rotulo: "Ver página", icone: User, onClick: abrirPagina }] : []),
    { rotulo: "Regras do Criakut", icone: ScrollText, onClick: () => setRegras(true) },
    ...(outro.user_id ? [{ rotulo: "Denunciar", icone: Flag, onClick: () => setDenuncia({ tipo: "perfil", id: outro.user_id!, autor }) }] : []),
    ...(outro.slug ? [{
      rotulo: `Bloquear ${outro.nome.split(" ")[0]}`, icone: Ban, perigo: true,
      onClick: async () => { if (await bloqueio.pedir(outro.slug!, outro.nome)) onVoltar(); },
    }] : []),
  ];

  return (
    <TelaCheiaNoCelular>
      {/* Cabeçalho */}
      <div className="flex items-center gap-1 border-b border-border py-1.5 pl-1 pr-1 lg:pl-3">
        <button type="button" onClick={onVoltar} className="grid h-11 w-11 shrink-0 place-items-center lg:hidden" aria-label="Voltar"><ArrowLeft className="h-5 w-5" /></button>
        <button type="button" onClick={abrirPagina} disabled={!outro.slug} className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left">
          <Avatar nome={outro.nome} foto={outro.foto_url} className="h-10 w-10 shrink-0 text-[0.8125rem]" />
          <span className="min-w-0 leading-tight">
            <b className="block truncate text-[0.9375rem]">{outro.nome}</b>
            <span className="block truncate text-[0.75rem] text-muted-foreground">{outro.funcao ? `${nomeFuncao(outro.funcao)} · ` : ""}{souContratante ? "você contrata" : "você é contratada(o)"}</span>
          </span>
        </button>
        <MenuAcoes itens={itensMenu} rotulo="Mais opções da conversa" />
      </div>
      {/* O trabalho: título e etiquetas numa faixa só, que rola de lado se não couber. */}
      <div className="border-b border-border px-4 py-2">
        <h2 className="truncate font-display text-[1rem] font-bold leading-snug">{p.titulo}</h2>
        <div className="-mx-4 mt-1 flex gap-1.5 overflow-x-auto px-4 text-[0.71875rem] font-bold [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0">
          <span className={cn("rounded-md px-2 py-0.5", st.cor)}>{st.nome}</span>
          <span className="rounded-md bg-muted px-2 py-0.5">{precoTexto(p.valor_centavos, p.unidade)}{p.recorrente && " · todo mês"}</span>
          {p.prazo && <span className="rounded-md bg-muted px-2 py-0.5">prazo {dataBr(p.prazo)}</span>}
          {p.pago_em && <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">pago</span>}
          {p.recebido_em && <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">recebido</span>}
        </div>
      </div>

      {p.ponte && (
        <div className="flex items-center gap-2 border-b border-border bg-primary/5 py-1 pl-4 pr-2 text-[0.78125rem]">
          <Handshake className="h-4 w-4 shrink-0 text-primary" /><b className="min-w-0 flex-1 py-1.5">{PONTE_TEXTO[p.ponte]}</b>
          {ponteLink && <Button size="sm" variant="outline" className="h-11 shrink-0 rounded-xl" onClick={() => navigate(ponteLink.to)}>{ponteLink.txt}</Button>}
        </div>
      )}

      {/* Mensagens: é a única parte que rola. */}
      <div className="relative min-h-0 flex-1">
        <div ref={listaRef} onScroll={aoRolar} className="h-full space-y-1.5 overflow-y-auto overscroll-contain px-3 py-3">
          {/* Aviso fixo de segurança, sempre no começo da conversa. */}
          <p className="mx-auto mb-2 flex max-w-[92%] items-start gap-1.5 rounded-2xl bg-amber-50 px-3 py-2 text-[0.75rem] leading-snug text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Combine valor e entrega por aqui. Não envie senha nem dados de cartão.
          </p>
          {c.mensagens.map((m, i) => {
            const novoDia = i === 0 || chaveDia(c.mensagens[i - 1].criado_em) !== chaveDia(m.criado_em);
            return (
              <div key={m.id}>
                {novoDia && (
                  <div className="my-2 flex justify-center">
                    <span className="rounded-full bg-muted px-3 py-1 text-[0.6875rem] font-bold text-muted-foreground">{rotuloDia(m.criado_em)}</span>
                  </div>
                )}
                {m.sistema ? (
                  <div className="mx-auto my-1.5 max-w-[88%] rounded-2xl bg-muted px-3 py-1.5 text-center text-[0.75rem] leading-snug text-muted-foreground">
                    {m.texto}<span className="ml-1.5 whitespace-nowrap opacity-60">{hora(m.criado_em)}</span>
                  </div>
                ) : (
                  <div className={cn("flex items-end gap-0.5", m.meu ? "justify-end" : "justify-start")}>
                    <div className={cn("max-w-[78%] rounded-[20px] px-3.5 py-2 text-[0.9375rem] leading-snug",
                      m.meu ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted", m.eh_entrega && "ring-2 ring-emerald-500")}>
                      {m.eh_entrega && <p className={cn("mb-1 flex items-center gap-1 text-[0.6875rem] font-bold", m.meu ? "text-primary-foreground" : "text-emerald-600")}><PackageCheck className="h-3.5 w-3.5" /> ENTREGA</p>}
                      {m.texto && <p className="whitespace-pre-wrap break-words">{m.texto}</p>}
                      {m.anexo_url && (
                        <a href={m.anexo_url} target="_blank" rel="noopener noreferrer"
                          className={cn("mt-1 inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-xl px-2.5 text-[0.8125rem] font-semibold underline", m.meu ? "bg-white/15" : "bg-background/70")}>
                          <FileDown className="h-4 w-4 shrink-0" /> <span className="truncate">{m.anexo_nome ?? "arquivo"}</span>
                        </a>
                      )}
                      {m.tem_contato && <p className="mt-1 flex items-center gap-1 text-[0.6875rem] opacity-80"><AlertTriangle className="h-3 w-3" /> contato fora do Cria</p>}
                      <p className="mt-0.5 text-right text-[0.6875rem] leading-none opacity-70">{hora(m.criado_em)}</p>
                    </div>
                    {/* Denunciar a mensagem da outra pessoa (Apple 1.2). */}
                    {!m.meu && (
                      <MenuAcoes rotulo="Opções da mensagem" className="h-11 w-9 text-muted-foreground/60"
                        itens={[{ rotulo: "Denunciar mensagem", icone: Flag, onClick: () => setDenuncia({ tipo: "mensagem", id: m.id, autor }) }]}>
                        <MoreHorizontal className="h-4 w-4" />
                      </MenuAcoes>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {longeDoFim && (
          <button type="button" onClick={() => irProFim(true)} aria-label="Ir pra última mensagem"
            className="absolute bottom-3 right-3 grid h-11 w-11 place-items-center rounded-full border border-border bg-card shadow-lg">
            <ArrowDown className="h-5 w-5" />
            {temNova && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-primary ring-2 ring-card" />}
          </button>
        )}
      </div>

      {/* Ações do momento */}
      <AcoesDoMomento c={c} pendente={acao.isPending}
        onAceitar={() => acao.mutate({ tipo: "aceitar", id }, { onSuccess: () => toast.success("Fechado!") })}
        onRecusar={async () => { if (await confirmar({ titulo: c.minha_vez ? "Recusar essa proposta?" : "Retirar sua proposta?", acao: c.minha_vez ? "Recusar" : "Retirar" })) acao.mutate({ tipo: "recusar", id }); }}
        onContra={() => setContra(true)}
        onEntregar={() => setEntregar(true)}
        onMarcar={async (a) => {
          const pergunta = a === "concluir" ? "Concluir o trabalho? Depois disso os dois avaliam." : a === "paguei" ? "Marcar que você pagou?" : "Confirmar que o valor caiu?";
          if (await confirmar({ titulo: pergunta, acao: "Confirmar", destrutivo: false })) acao.mutate({ tipo: "marcar", id, acao: a });
        }}
        onAvaliar={() => setAvaliar(true)} />

      {/* Escrever: colado no rodapé, com a folga da barra do iPhone. */}
      {ativa ? (
        <div className="border-t border-border px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {arquivo && (
            <div className="mb-1.5 flex items-center gap-2 rounded-xl bg-muted pl-3 text-[0.8125rem]">
              <Paperclip className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 truncate">{arquivo.name}</span>
              <button type="button" className="grid h-11 w-11 shrink-0 place-items-center" onClick={() => setArquivo(null)} aria-label="Tirar anexo"><X className="h-4 w-4" /></button>
            </div>
          )}
          <div className="flex items-end gap-1.5">
            <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground" onClick={() => fileRef.current?.click()} aria-label="Anexar"><Paperclip className="h-5 w-5" /></button>
            <input ref={fileRef} type="file" accept={ACEITA_ANEXO} className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const erro = anexoPermitido(f); if (erro) toast.error(erro); else setArquivo(f); }} />
            {/* text-base (16px): abaixo disso o iPhone dá zoom na tela ao focar o campo. */}
            <Textarea rows={1} value={texto} maxLength={2000} placeholder="Mensagem" className="max-h-32 min-h-11 resize-none rounded-[22px] px-4 py-2.5 text-base lg:text-[0.9375rem]"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); void enviar().catch(() => undefined); } }}
              onChange={(e) => setTexto(e.target.value)} />
            <Button className="h-11 w-11 shrink-0 rounded-full p-0" disabled={msg.isPending || (!texto.trim() && !arquivo)} onClick={() => void enviar().catch(() => undefined)} aria-label="Mandar">
              {msg.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      ) : <p className="border-t border-border px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-[0.8125rem] text-muted-foreground">Conversa encerrada.</p>}

      <Contraproposta open={contra} onOpenChange={setContra} c={c} />
      <EnviarEntrega open={entregar} onOpenChange={setEntregar} propostaId={id} />
      <Avaliar open={avaliar} onOpenChange={setAvaliar} c={c} />
      <DenunciarDialog alvo={denuncia} onClose={() => setDenuncia(null)} onBloqueou={onVoltar} />
      <RegrasCriakut open={regras} onOpenChange={setRegras} />
    </TelaCheiaNoCelular>
  );
}

/** Topo mínimo da conversa enquanto carrega ou quando deu erro: no celular ela cobre a tela, então o "voltar" não pode faltar. */
function CabecalhoSimples({ onVoltar }: { onVoltar: () => void }) {
  return (
    <div className="flex items-center border-b border-border py-1.5 pl-1 lg:hidden">
      <button type="button" onClick={onVoltar} className="inline-flex h-11 items-center gap-1 px-2.5 text-[0.875rem] font-bold" aria-label="Voltar"><ArrowLeft className="h-5 w-5" /> Propostas</button>
    </div>
  );
}

function AcoesDoMomento({ c, pendente, onAceitar, onRecusar, onContra, onEntregar, onMarcar, onAvaliar }: {
  c: Conversa; pendente: boolean; onAceitar: () => void; onRecusar: () => void; onContra: () => void;
  onEntregar: () => void; onMarcar: (a: "concluir" | "paguei" | "recebi") => void; onAvaliar: () => void;
}) {
  const p = c.proposta;
  const souContratante = c.papel === "contratante";
  const botoes: JSX.Element[] = [];
  let dica: string | null = null;

  if (p.status === "aberta") {
    if (c.minha_vez) {
      botoes.push(<Button key="a" size="sm" className="h-11 rounded-xl" disabled={pendente} onClick={onAceitar}><Check className="mr-1 h-4 w-4" /> Aceitar</Button>);
      botoes.push(<Button key="c" size="sm" variant="outline" className="h-11 rounded-xl" disabled={pendente} onClick={onContra}>Contrapropor</Button>);
      botoes.push(<Button key="r" size="sm" variant="ghost" className="h-11 rounded-xl text-muted-foreground" disabled={pendente} onClick={onRecusar}>Recusar</Button>);
    } else {
      dica = "Esperando a resposta da outra pessoa.";
      botoes.push(<Button key="r" size="sm" variant="ghost" className="h-11 rounded-xl text-muted-foreground" disabled={pendente} onClick={onRecusar}>Retirar</Button>);
    }
  }
  if (p.status === "fechada" || p.status === "concluida") {
    if (!souContratante && p.status === "fechada") botoes.push(<Button key="e" size="sm" className="h-11 rounded-xl" disabled={pendente} onClick={onEntregar}><PackageCheck className="mr-1 h-4 w-4" /> Enviar entrega</Button>);
    if (souContratante && p.status === "fechada") {
      botoes.push(<Button key="k" size="sm" className="h-11 rounded-xl" disabled={pendente || !c.tem_entrega} onClick={() => onMarcar("concluir")}><CheckCircle2 className="mr-1 h-4 w-4" /> Concluir trabalho</Button>);
      if (!c.tem_entrega) dica = p.ponte === "parceiros" ? "Concluir libera quando chegar uma entrega (aqui ou no Cria Post)." : "Concluir libera quando chegar uma entrega com arquivo.";
    }
    if (souContratante && !p.pago_em) botoes.push(<Button key="p" size="sm" variant="outline" className="h-11 rounded-xl" disabled={pendente} onClick={() => onMarcar("paguei")}><Wallet className="mr-1 h-4 w-4" /> Paguei</Button>);
    if (!souContratante && !p.recebido_em) botoes.push(<Button key="rb" size="sm" variant="outline" className="h-11 rounded-xl" disabled={pendente} onClick={() => onMarcar("recebi")}><Wallet className="mr-1 h-4 w-4" /> Recebi</Button>);
    if (p.status === "concluida" && !c.ja_avaliei) botoes.push(<Button key="av" size="sm" className="h-11 rounded-xl" disabled={pendente} onClick={onAvaliar}><Star className="mr-1 h-4 w-4" /> Avaliar</Button>);
    if (p.status === "concluida" && c.ja_avaliei) dica = "Você já avaliou. A nota aparece na página quando os dois avaliarem (ou em 14 dias).";
  }
  if (!botoes.length && !dica) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border bg-muted/40 px-3 py-2">
      {botoes}
      {dica && <span className="text-[0.75rem] text-muted-foreground">{dica}</span>}
    </div>
  );
}

function Contraproposta({ open, onOpenChange, c }: { open: boolean; onOpenChange: (o: boolean) => void; c: Conversa }) {
  const acao = useAcaoProposta();
  const [valor, setValor] = useState("");
  const [unidade, setUnidade] = useState<Unidade>(c.proposta.unidade);
  const [prazo, setPrazo] = useState("");
  const [escopo, setEscopo] = useState("");
  useEffect(() => {
    if (open) {
      setValor(c.proposta.valor_centavos != null ? String(c.proposta.valor_centavos / 100).replace(".", ",") : "");
      setUnidade(c.proposta.unidade); setPrazo(c.proposta.prazo ?? ""); setEscopo("");
    }
  }, [open, c.proposta]);
  /* Dia de Brasília (07/12/2026): em UTC, depois das 21h o "hoje" já era amanhã e o prazo de hoje dava "já passou". */
  const hoje = hojeBR();
  const gravar = () => {
    if (prazo && prazo < hoje) { toast.error("O prazo já passou."); return; }
    acao.mutate({ tipo: "contrapropor", id: c.proposta.id, valor_centavos: reaisParaCentavos(valor), unidade, prazo: prazo || null, escopo: escopo.trim() || null },
      { onSuccess: () => { toast.success("Contraproposta enviada."); onOpenChange(false); } });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Contraproposta</DialogTitle><DialogDescription>Depois disso a vez é da outra pessoa.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <div className="grid gap-1.5"><Label>Valor (R$)</Label><Input inputMode="decimal" value={valor} placeholder="em branco = a combinar" onChange={(e) => setValor(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label>Por</Label>
              <select className="h-10 rounded-md border border-input bg-background px-2 text-[0.8125rem]" value={unidade} onChange={(e) => setUnidade(e.target.value as Unidade)}>
                {UNIDADES.map((u) => <option key={u.valor} value={u.valor}>{u.sufixo.replace("/", "").trim()}</option>)}
              </select></div>
          </div>
          <div className="grid gap-1.5"><Label>Prazo</Label><Input type="date" min={hoje} value={prazo} onChange={(e) => setPrazo(e.target.value)} /></div>
          <div className="grid gap-1.5"><Label>Mudou o escopo? (opcional)</Label><Textarea rows={3} maxLength={2000} value={escopo} onChange={(e) => setEscopo(e.target.value)} /></div>
          <Button className="rounded-xl" disabled={acao.isPending} onClick={gravar}>{acao.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Mandar contraproposta</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EnviarEntrega({ open, onOpenChange, propostaId }: { open: boolean; onOpenChange: (o: boolean) => void; propostaId: string }) {
  const msg = useMandarMensagem();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [texto, setTexto] = useState("");
  useEffect(() => { if (open) { setArquivo(null); setTexto(""); } }, [open]);
  const gravar = () => {
    if (!arquivo) { toast.error("Escolha o arquivo da entrega."); return; }
    msg.mutate({ proposta: propostaId, texto: texto.trim(), arquivo, entrega: true },
      { onSuccess: () => { toast.success("Entrega registrada!"); onOpenChange(false); } });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Enviar entrega</DialogTitle>
          <DialogDescription>Fica marcada como entrega na conversa: é o que libera a conclusão e a avaliação. Imagem, vídeo, PDF, áudio ou ZIP até 200 MB.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border p-4 text-[0.8125rem]">
            <Paperclip className="h-4 w-4" /> <span className="truncate">{arquivo ? arquivo.name : "Escolher arquivo"}</span>
            <input type="file" accept={ACEITA_ANEXO} className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const erro = anexoPermitido(f); if (erro) toast.error(erro); else setArquivo(f); }} />
          </label>
          <Textarea rows={3} maxLength={2000} value={texto} placeholder="Recado da entrega (opcional)" onChange={(e) => setTexto(e.target.value)} />
          <Button className="rounded-xl" disabled={msg.isPending || !arquivo} onClick={gravar}>{msg.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Registrar entrega</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Escala({ valor, max, onChange, rotulos }: { valor: number; max: number; onChange: (v: number) => void; rotulos?: string[] }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: max }, (_, i) => i + 1).map((v) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={cn("rounded-lg border px-2.5 py-1 text-[0.78125rem] font-semibold", valor === v ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>
          {rotulos ? rotulos[v - 1] : "★".repeat(v)}
        </button>
      ))}
    </div>
  );
}

function Avaliar({ open, onOpenChange, c }: { open: boolean; onOpenChange: (o: boolean) => void; c: Conversa }) {
  const acao = useAcaoProposta();
  const [nota, setNota] = useState(5);
  const [prazo, setPrazo] = useState(3);
  const [cria, setCria] = useState(3);
  const [com, setCom] = useState(3);
  const [dep, setDep] = useState("");
  useEffect(() => { if (open) { setNota(5); setPrazo(3); setCria(3); setCom(3); setDep(""); } }, [open]);
  const tres = ["Abaixo", "Ok", "Ótimo"];
  const avaliandoContratado = c.papel === "contratante";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Avaliar {c.outro.nome.split(" ")[0]}</DialogTitle>
          <DialogDescription>Às cegas: ninguém vê a nota do outro antes de avaliar. Aparece na página depois que os dois avaliarem (ou em 14 dias). Não dá pra mudar depois.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <div><Label>Nota geral</Label><div className="mt-1.5"><Escala valor={nota} max={5} onChange={setNota} /></div></div>
          <div><Label>{avaliandoContratado ? "Cumpriu o prazo" : "Respeitou os combinados"}</Label><div className="mt-1.5"><Escala valor={prazo} max={3} onChange={setPrazo} rotulos={tres} /></div></div>
          <div><Label>{avaliandoContratado ? "Criatividade" : "Clareza no pedido"}</Label><div className="mt-1.5"><Escala valor={cria} max={3} onChange={setCria} rotulos={tres} /></div></div>
          <div><Label>Comunicação</Label><div className="mt-1.5"><Escala valor={com} max={3} onChange={setCom} rotulos={tres} /></div></div>
          <div className="grid gap-1.5"><Label>Depoimento (aparece na página)</Label><Textarea rows={3} maxLength={600} value={dep} onChange={(e) => setDep(e.target.value)} placeholder="Como foi trabalhar junto?" /></div>
          <Button className="rounded-xl" disabled={acao.isPending}
            onClick={() => acao.mutate({ tipo: "avaliar", id: c.proposta.id, nota, no_prazo: prazo, criatividade: cria, comunicacao: com, depoimento: dep.trim() },
              { onSuccess: () => { toast.success("Avaliação registrada. Obrigado!"); onOpenChange(false); } })}>
            {acao.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Mandar avaliação
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
