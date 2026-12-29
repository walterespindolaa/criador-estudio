import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { vibrar } from "@/lib/vibrar";
import {
  AlertTriangle, ArrowDown, Ban, Check, CheckCheck, Copy, CornerUpLeft, FileDown, Flag, Loader2, MoreHorizontal, PackageCheck, Paperclip, Pencil,
  Send, ShieldCheck, Trash2, X, type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { confirmar } from "@/components/shared/Confirm";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ACEITA_ANEXO, anexoPermitido, useMandarMensagem } from "@/hooks/useCriakut";
import type { useChatCriakut } from "@/hooks/useCriakutChat";
import type { Conversa, Mensagem } from "@/lib/criakut";
import {
  REACOES_PADRAO, contarNaoLidas, ehImagem, montarLinhas, novasDepoisDe, podeMexer, resumirReacoes, statusLeitura, trechoMensagem,
} from "@/lib/criakutChat";
import { cn } from "@/lib/utils";

/* CONVERSA ESTILO TELEGRAM (Walter, 29/12/2026: "se o chat na hora do criakut
   tem como fazer estilo telegram"). Esta peça é o miolo da conversa da
   proposta: a lista de balões e o campo de escrever. O cabeçalho, as ações da
   proposta e os diálogos continuam em Propostas.tsx.

   O que tem aqui: responder citando, reação com emoji, tiques de enviada e
   lida, "mensagem apagada", editar a própria, foto dentro do balão, balões
   seguidos agrupados, pílula de dia, botão de ir pro fim com o número de
   novas, e mensagens antigas buscadas de 50 em 50 sem a tela pular.

   Se o banco ainda não tem a migration do chat (c.chat não vem), tudo que é
   novo some e a conversa funciona como antes. */

type Chat = ReturnType<typeof useChatCriakut>;

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Tela de computador (duas colunas) ou celular e tablet (conversa em tela cheia). */
export function useTelaLarga() {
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

/* ── BALÃO ──────────────────────────────────────────────────────────────────
   Memorizado: com centenas de mensagens na tela, chegar uma nova só desenha a
   nova. Por isso as funções que ele recebe não mudam entre um desenho e outro
   e cada mensagem que não mudou continua o mesmo objeto (ver mesclarMensagens). */
type BalaoProps = {
  m: Mensagem; primeira: boolean; ultima: boolean; leitura: "enviada" | "lida" | null; destacada: boolean;
  /** Banco novo, conversa de pé e sem bloqueio: dá pra reagir e responder. */
  interativo: boolean; nomeOutro: string;
  onMenu: (m: Mensagem) => void; onReagir: (id: string, emoji: string) => void; onIrPara: (id: string) => void;
};

const Balao = memo(function Balao({ m, primeira, ultima, leitura, destacada, interativo, nomeOutro, onMenu, onReagir, onIrPara }: BalaoProps) {
  /* Segurar o dedo abre o menu (no computador: botão direito ou os três pontos). */
  const toque = useRef<{ t: ReturnType<typeof setTimeout> | null; x: number; y: number; abriu: boolean }>({ t: null, x: 0, y: 0, abriu: false });
  const soltar = () => { if (toque.current.t) clearTimeout(toque.current.t); toque.current.t = null; };
  useEffect(() => soltar, []);
  const reacoes = useMemo(() => resumirReacoes(m.reacoes), [m.reacoes]);

  if (m.sistema) {
    return (
      <div data-msg={m.id} className="mx-auto my-2 max-w-[88%] rounded-2xl bg-muted px-3 py-1.5 text-center text-[0.75rem] leading-snug text-muted-foreground">
        {m.texto}<span className="ml-1.5 whitespace-nowrap opacity-60">{hora(m.criado_em)}</span>
      </div>
    );
  }

  const temMenu = !m.apagado;
  const foto = !m.apagado && m.anexo_url && ehImagem(m.anexo_nome ?? m.anexo_url);
  return (
    <div data-msg={m.id} className={cn("group flex items-end gap-0.5 transition-colors duration-500", m.meu ? "justify-end" : "justify-start",
      primeira ? "mt-2" : "mt-0.5", destacada && "rounded-2xl bg-primary/10")}>
      {/* Os três pontos: sempre à vista na mensagem da outra pessoa (denunciar tem que estar à mão);
          na minha, aparece ao passar o mouse no computador. No celular, segurar o balão faz o mesmo. */}
      {temMenu && m.meu && (
        <button type="button" aria-label="Opções da mensagem" onClick={() => onMenu(m)}
          className="grid h-11 w-9 shrink-0 place-items-center rounded-full text-muted-foreground/60 hover:text-foreground focus-visible:opacity-100 max-lg:hidden lg:opacity-0 lg:group-hover:opacity-100">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      )}
      <div className={cn("flex min-w-0 max-w-[78%] flex-col", m.meu ? "items-end" : "items-start")}>
        <div
          onContextMenu={(e) => { if (!temMenu) return; e.preventDefault(); onMenu(m); }}
          onPointerDown={(e) => {
            if (!temMenu || e.pointerType === "mouse") return;
            toque.current = { t: setTimeout(() => { toque.current.t = null; toque.current.abriu = true; onMenu(m); }, 450), x: e.clientX, y: e.clientY, abriu: false };
          }}
          onPointerMove={(e) => { if (toque.current.t && Math.hypot(e.clientX - toque.current.x, e.clientY - toque.current.y) > 10) soltar(); }}
          onPointerUp={soltar} onPointerCancel={soltar} onPointerLeave={soltar}
          // Depois de abrir o menu segurando, o toque não pode também abrir o anexo ou pular pra citação.
          onClickCapture={(e) => { if (toque.current.abriu) { toque.current.abriu = false; e.preventDefault(); e.stopPropagation(); } }}
          className={cn("max-w-full rounded-[20px] px-3.5 py-2 text-[0.9375rem] leading-snug [-webkit-touch-callout:none] [@media(pointer:coarse)]:select-none",
            m.meu ? "bg-primary text-primary-foreground" : "bg-muted",
            ultima && (m.meu ? "rounded-br-md" : "rounded-bl-md"),
            m.eh_entrega && "ring-2 ring-emerald-500")}>
          {m.eh_entrega && <p className={cn("mb-1 flex items-center gap-1 text-[0.6875rem] font-bold", m.meu ? "text-primary-foreground" : "text-emerald-600")}><PackageCheck className="h-3.5 w-3.5" /> ENTREGA</p>}
          {m.responde_a && !m.apagado && (
            <button type="button" onClick={() => onIrPara(m.responde_a!.id)}
              className={cn("mb-1.5 block min-h-[44px] w-full max-w-full rounded-lg border-l-[3px] px-2.5 py-1 text-left text-[0.8125rem] leading-tight",
                m.meu ? "border-primary-foreground/70 bg-white/15" : "border-primary bg-background/70")}>
              <b className="block truncate">{m.responde_a.meu ? "Você" : nomeOutro}</b>
              <span className={cn("block truncate opacity-80", m.responde_a.apagado && "italic")}>{trechoMensagem(m.responde_a)}</span>
            </button>
          )}
          {m.apagado ? (
            <p className="flex items-center gap-1.5 italic opacity-70"><Ban className="h-3.5 w-3.5 shrink-0" /> Mensagem apagada</p>
          ) : (
            <>
              {foto && (
                /* Tamanho fixo: a foto carregando não empurra a conversa nem tira a pessoa do fim. */
                <a href={m.anexo_url!} target="_blank" rel="noopener noreferrer" aria-label={`Abrir foto ${m.anexo_nome ?? ""}`} className="-mx-1.5 mb-1 block">
                  <img src={m.anexo_url!} alt="" loading="lazy" decoding="async" draggable={false} className="h-48 w-60 max-w-full rounded-2xl bg-black/10 object-cover" />
                </a>
              )}
              {m.texto && <p className="whitespace-pre-wrap break-words">{m.texto}</p>}
              {m.anexo_url && !foto && (
                <a href={m.anexo_url} target="_blank" rel="noopener noreferrer"
                  className={cn("mt-1 inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-xl px-2.5 text-[0.8125rem] font-semibold underline", m.meu ? "bg-white/15" : "bg-background/70")}>
                  <FileDown className="h-4 w-4 shrink-0" /> <span className="truncate">{m.anexo_nome ?? "arquivo"}</span>
                </a>
              )}
              {m.tem_contato && <p className="mt-1 flex items-center gap-1 text-[0.6875rem] opacity-80"><AlertTriangle className="h-3 w-3" /> contato fora do Cria</p>}
            </>
          )}
          <p className="mt-0.5 flex items-center justify-end gap-1 text-[0.6875rem] leading-none opacity-70">
            {m.editado_em && !m.apagado && <span>editada</span>}
            <span>{hora(m.criado_em)}</span>
            {leitura === "lida" && <CheckCheck className="h-3.5 w-3.5" aria-label="Lida" />}
            {leitura === "enviada" && <Check className="h-3.5 w-3.5" aria-label="Enviada" />}
          </p>
        </div>
        {reacoes.length > 0 && (
          <div className={cn("mt-0.5 flex flex-wrap gap-1", m.meu && "justify-end")}>
            {reacoes.map((r) => (
              <button key={r.emoji} type="button" disabled={!interativo} onClick={() => onReagir(m.id, r.emoji)}
                aria-label={`${r.emoji} ${r.n}${r.minha ? ", sua reação. Toque pra tirar" : ""}`} aria-pressed={r.minha}
                // h-8 de desenho, 44px de área de toque (o ::after estica pra cima e pra baixo).
                className={cn("relative inline-flex h-8 min-w-11 items-center justify-center gap-1 rounded-full border px-2 text-[0.8125rem] font-bold after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-['']",
                  r.minha ? "border-primary bg-primary/15" : "border-border bg-card")}>
                <span aria-hidden>{r.emoji}</span><span className="text-[0.75rem]">{r.n}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {temMenu && !m.meu && (
        <button type="button" aria-label="Opções da mensagem" onClick={() => onMenu(m)}
          className="grid h-11 w-9 shrink-0 place-items-center rounded-full text-muted-foreground/60 hover:text-foreground">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      )}
    </div>
  );
});

/* ── MENU DA MENSAGEM ───────────────────────────────────────────────────────
   Um só pra conversa inteira (não um por balão): gaveta de baixo no celular,
   janela pequena no computador. */
type ItemAcao = { rotulo: string; icone: LucideIcon; onClick: () => void; perigo?: boolean };

function MenuMensagem({ m, larga, emojis, minha, itens, onReagir, onFechar }: {
  m: Mensagem | null; larga: boolean; emojis: string[]; minha: string | null; itens: ItemAcao[];
  onReagir: (emoji: string) => void; onFechar: () => void;
}) {
  const corpo = m && (
    <div className="grid gap-1 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:pb-2">
      {emojis.length > 0 && (
        <div className="mb-1 grid grid-cols-8 gap-0.5 rounded-2xl bg-muted p-1" role="group" aria-label="Reagir">
          {emojis.map((e) => (
            <button key={e} type="button" onClick={() => { onReagir(e); onFechar(); }} aria-label={`Reagir com ${e}`} aria-pressed={minha === e}
              className={cn("grid h-11 place-items-center rounded-xl text-[1.375rem] transition-transform active:scale-90", minha === e && "bg-primary/20")}>
              {e}
            </button>
          ))}
        </div>
      )}
      {itens.map((i) => (
        <button key={i.rotulo} type="button" onClick={() => { onFechar(); i.onClick(); }}
          className={cn("flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem] font-semibold hover:bg-muted", i.perigo && "text-destructive")}>
          <i.icone className="h-4 w-4 shrink-0" /> {i.rotulo}
        </button>
      ))}
    </div>
  );
  if (larga) {
    return (
      <Dialog open={!!m} onOpenChange={(o) => { if (!o) onFechar(); }}>
        <DialogContent className="max-w-xs gap-0 p-2 pt-10">
          <DialogTitle className="sr-only">Opções da mensagem</DialogTitle>
          <DialogDescription className="sr-only">Reagir, responder e outras ações.</DialogDescription>
          {corpo}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Drawer open={!!m} onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DrawerContent className="rounded-t-[22px]">
        <DrawerTitle className="sr-only">Opções da mensagem</DrawerTitle>
        <DrawerDescription className="sr-only">Reagir, responder e outras ações.</DrawerDescription>
        {corpo}
      </DrawerContent>
    </Drawer>
  );
}

/* ── A CONVERSA ───────────────────────────────────────────────────────────── */
export function ConversaChat({ id, c, chat, ativa, onDenunciar, entre }: {
  id: string; c: Conversa; chat: Chat;
  /** Proposta em andamento: dá pra escrever. */
  ativa: boolean;
  onDenunciar: (mensagemId: string) => void;
  /** O que fica entre a lista e o campo de escrever (as ações do momento da proposta). */
  entre?: ReactNode;
}) {
  const larga = useTelaLarga();
  const msg = useMandarMensagem();
  const { mensagens, novo, temMais, buscando, carregarAntigas, avisarDigitando, marcarLida } = chat;
  const info = novo ? c.chat! : null;
  const bloqueada = !!info?.bloqueada;
  const interativo = novo && ativa && !bloqueada;
  const emojis = info?.reacoes?.length ? info.reacoes : REACOES_PADRAO;
  const minutosEditar = info?.minutos_editar ?? 0;
  const nomeOutro = c.outro.nome.split(" ")[0] || "Pessoa";

  const [texto, setTexto] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [respondendo, setRespondendo] = useState<Mensagem | null>(null);
  const [editando, setEditando] = useState<Mensagem | null>(null);
  const [menu, setMenu] = useState<Mensagem | null>(null);
  const [destacada, setDestacada] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const campoRef = useRef<HTMLTextAreaElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);

  /* ROLAGEM (Walter, 29/12/2026). A conversa abre na última mensagem. Mensagem
     nova só puxa pro fim se a pessoa já estava lá embaixo (ou se foi ela que
     mandou): quem subiu pra reler não é arrancado do lugar e ganha o botão
     "ir pro fim" com o número de mensagens novas. */
  const noFim = useRef(true);
  const [noFimTela, setNoFimTela] = useState(true);
  const [longeDoFim, setLongeDoFim] = useState(false);
  const [novas, setNovas] = useState(0);
  const vistoId = useRef<string | null>(null);
  const ancora = useRef<{ altura: number; topo: number } | null>(null);
  const n = mensagens.length;
  const primeiraId = mensagens[0]?.id;
  const ultima = n > 0 ? mensagens[n - 1] : null;
  const ultimaId = ultima?.id ?? null;
  const ultimaMinha = !!ultima?.meu;
  const mensagensRef = useRef(mensagens); mensagensRef.current = mensagens;

  const irProFim = useCallback((suave = false) => {
    const el = listaRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: suave ? "smooth" : "auto" });
    noFim.current = true; setNoFimTela(true);
    const lista = mensagensRef.current;
    vistoId.current = lista[lista.length - 1]?.id ?? null;
    setNovas(0);
  }, []);

  /** Busca a página anterior guardando onde a tela estava, pra não pular. */
  const puxarAntigas = useCallback(async () => {
    const el = listaRef.current;
    if (!el) return [];
    ancora.current = { altura: el.scrollHeight, topo: el.scrollTop };
    const pagina = await carregarAntigas();
    if (pagina.length === 0) ancora.current = null;
    return pagina;
  }, [carregarAntigas]);

  const aoRolar = () => {
    const el = listaRef.current;
    if (!el) return;
    const falta = el.scrollHeight - el.scrollTop - el.clientHeight;
    const fim = falta < 80;
    if (fim !== noFim.current) { noFim.current = fim; setNoFimTela(fim); }
    setLongeDoFim(falta > 240);
    if (fim) { vistoId.current = ultimaId; if (novas) setNovas(0); }
    if (el.scrollTop < 200 && temMais && !buscando && !ancora.current) void puxarAntigas();
  };

  /* Entraram mensagens ANTIGAS em cima: devolve a tela pro mesmo ponto. */
  useLayoutEffect(() => {
    const el = listaRef.current, a = ancora.current;
    if (!el || !a) return;
    ancora.current = null;
    el.scrollTop = el.scrollHeight - a.altura + a.topo;
  }, [primeiraId]);

  /* Entrou mensagem NOVA embaixo (ou a conversa acabou de abrir). */
  const abriu = useRef(false);
  useLayoutEffect(() => {
    if (!ultimaId) return;
    if (!abriu.current || noFim.current || ultimaMinha) { abriu.current = true; irProFim(); }
    else setNovas(novasDepoisDe(mensagensRef.current, vistoId.current));
  }, [ultimaId, ultimaMinha, irProFim]);

  /* O teclado abriu (a área da conversa encolheu): quem estava no fim continua no fim. */
  useEffect(() => {
    const el = listaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => { if (noFim.current) el.scrollTop = el.scrollHeight; });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* LIDO: marca quando a conversa está aberta, a aba está à vista e a pessoa
     está no fim. Uma vez por mensagem nova da outra pessoa. */
  const [visivel, setVisivel] = useState(() => typeof document === "undefined" || document.visibilityState === "visible");
  useEffect(() => {
    const ouvir = () => setVisivel(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", ouvir);
    return () => document.removeEventListener("visibilitychange", ouvir);
  }, []);
  const euLiAte = info?.eu_li_ate ?? null;
  const naoLidas = useMemo(() => (novo ? contarNaoLidas(mensagens, euLiAte) : 0), [novo, mensagens, euLiAte]);
  const marcado = useRef<string | null>(null);
  useEffect(() => {
    if (!novo || !visivel || !noFimTela || naoLidas === 0 || !ultimaId || marcado.current === ultimaId) return;
    marcado.current = ultimaId;
    void marcarLida();
  }, [novo, visivel, noFimTela, naoLidas, ultimaId, marcarLida]);

  /* Tocar na citação leva até a mensagem original e pisca ela. Se ela é antiga
     e ainda não está na tela, busca páginas anteriores até achar (no máximo 6). */
  const destaqueT = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (destaqueT.current) clearTimeout(destaqueT.current); }, []);
  const puxarRef = useRef(puxarAntigas); puxarRef.current = puxarAntigas;
  const irPara = useCallback(async (alvo: string) => {
    const achar = () => listaRef.current?.querySelector<HTMLElement>(`[data-msg="${alvo}"]`) ?? null;
    let el = achar();
    for (let i = 0; !el && i < 6; i++) {
      const pagina = await puxarRef.current();
      if (pagina.length === 0) break;
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      el = achar();
    }
    if (!el) { toast.message("Essa mensagem é antiga demais pra abrir daqui. Role pra cima."); return; }
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setDestacada(alvo);
    if (destaqueT.current) clearTimeout(destaqueT.current);
    destaqueT.current = setTimeout(() => setDestacada(null), 1400);
  }, []);

  const reagirMutate = chat.reagir.mutate;
  const reagir = useCallback((mensagem: string, emoji: string) => reagirMutate({ mensagem, emoji }), [reagirMutate]);
  const abrirMenu = useCallback((m: Mensagem) => { vibrar("leve"); setMenu(m); }, []);

  const outroLeuAte = info?.outro_leu_ate ?? null;
  const linhas = useMemo(() => montarLinhas(mensagens), [mensagens]);

  /* ── ESCREVER ───────────────────────────────────────────────────────────── */
  // Espera a gaveta do menu fechar: ela devolve o foco pra onde estava e tiraria do campo.
  const focar = () => setTimeout(() => campoRef.current?.focus(), 320);
  const comecarResposta = (m: Mensagem) => { setEditando(null); setRespondendo(m); focar(); };
  const comecarEdicao = (m: Mensagem) => { setRespondendo(null); setArquivo(null); setEditando(m); setTexto(m.texto ?? ""); focar(); };
  const cancelarBarra = () => { if (editando) setTexto(""); setEditando(null); setRespondendo(null); };

  const ocupado = msg.isPending || chat.editar.isPending;
  const enviar = async () => {
    if (ocupado) return;
    const t = texto.trim();
    if (editando) {
      if (!t && !editando.anexo_url) return;
      const r = await chat.editar.mutateAsync({ mensagem: editando.id, texto: t });
      setTexto(""); setEditando(null);
      if (r?.aviso_contato) toast.warning("Combinar por fora tira a proteção do histórico e da avaliação. Se der problema, só vale o que está aqui.", { duration: 7000 });
      return;
    }
    if (!t && !arquivo) return;
    const r = await msg.mutateAsync({ proposta: id, texto: t, arquivo, responde_a: respondendo?.id ?? null });
    setTexto(""); setArquivo(null); setRespondendo(null);
    noFim.current = true;
    if (r?.aviso_contato) toast.warning("Combinar por fora tira a proteção do histórico e da avaliação. Se der problema, só vale o que está aqui.", { duration: 7000 });
  };

  const apagarMensagem = async (m: Mensagem) => {
    if (!(await confirmar({ titulo: "Apagar essa mensagem?", descricao: "Ela some pros dois e fica escrito \"Mensagem apagada\".", acao: "Apagar" }))) return;
    chat.apagar.mutate(m.id);
    if (editando?.id === m.id) cancelarBarra();
  };
  const copiar = async (m: Mensagem) => {
    try { await navigator.clipboard.writeText(m.texto ?? ""); toast.success("Mensagem copiada."); }
    catch { toast.error("Não consegui copiar."); }
  };

  const itensMenu: ItemAcao[] = menu ? [
    ...(interativo ? [{ rotulo: "Responder", icone: CornerUpLeft, onClick: () => comecarResposta(menu) }] : []),
    ...(menu.texto ? [{ rotulo: "Copiar texto", icone: Copy, onClick: () => void copiar(menu) }] : []),
    ...(interativo && menu.texto && podeMexer(menu, minutosEditar) ? [{ rotulo: "Editar", icone: Pencil, onClick: () => comecarEdicao(menu) }] : []),
    ...(interativo && podeMexer(menu, minutosEditar) ? [{ rotulo: "Apagar", icone: Trash2, perigo: true, onClick: () => void apagarMensagem(menu) }] : []),
    ...(!menu.meu ? [{ rotulo: "Denunciar mensagem", icone: Flag, perigo: true, onClick: () => onDenunciar(menu.id) }] : []),
  ] : [];
  const barra = editando ?? respondendo;

  return (
    <>
      {/* Mensagens: é a única parte que rola. */}
      <div className="relative min-h-0 flex-1">
        <div ref={listaRef} onScroll={aoRolar} className="h-full overflow-y-auto overscroll-contain px-3 py-3 [overflow-anchor:none]">
          {temMais ? (
            /* Altura fixa: trocar o botão pelo aviso de "buscando" não mexe na conta da rolagem. */
            <div className="flex h-11 items-center justify-center">
              {buscando ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Buscando mensagens anteriores" />
                : <button type="button" onClick={() => void puxarAntigas()} className="h-11 rounded-full px-4 text-[0.75rem] font-bold text-muted-foreground hover:text-foreground">Mensagens anteriores</button>}
            </div>
          ) : (
            /* Aviso fixo de segurança, no começo de verdade da conversa. */
            <p className="mx-auto mb-2 flex max-w-[92%] items-start gap-1.5 rounded-2xl bg-amber-50 px-3 py-2 text-[0.75rem] leading-snug text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Combine valor e entrega por aqui. Não envie senha nem dados de cartão.
            </p>
          )}
          {linhas.map((l) => l.tipo === "dia" ? (
            <div key={l.chave} className="my-2 flex justify-center">
              <span className="rounded-full bg-muted px-3 py-1 text-[0.6875rem] font-bold text-muted-foreground">{l.rotulo}</span>
            </div>
          ) : (
            <Balao key={l.chave} m={l.m} primeira={l.primeira} ultima={l.ultima} interativo={interativo} nomeOutro={nomeOutro}
              leitura={novo ? statusLeitura(l.m, outroLeuAte) : null} destacada={destacada === l.m.id}
              onMenu={abrirMenu} onReagir={reagir} onIrPara={irPara} />
          ))}
        </div>
        {longeDoFim && (
          <button type="button" onClick={() => irProFim(true)} aria-label={novas ? `Ir pra última mensagem, ${novas} nova${novas > 1 ? "s" : ""}` : "Ir pra última mensagem"}
            className="absolute bottom-3 right-3 grid h-11 w-11 place-items-center rounded-full border border-border bg-card shadow-lg">
            <ArrowDown className="h-5 w-5" />
            {novas > 0 && (
              <span className="absolute -right-1 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[0.6875rem] font-extrabold leading-none text-primary-foreground ring-2 ring-card">
                {novas > 99 ? "99+" : novas}
              </span>
            )}
          </button>
        )}
      </div>

      {entre}

      {/* Escrever: colado no rodapé, com a folga da barra do iPhone. */}
      {ativa && !bloqueada ? (
        <div className="border-t border-border px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {barra && (
            <div className="mb-1.5 flex items-center gap-2 rounded-xl border-l-[3px] border-primary bg-muted pl-2.5 text-[0.8125rem]">
              {editando ? <Pencil className="h-4 w-4 shrink-0 text-primary" /> : <CornerUpLeft className="h-4 w-4 shrink-0 text-primary" />}
              <span className="min-w-0 flex-1 leading-tight">
                <b className="block truncate text-primary">{editando ? "Editando mensagem" : `Respondendo ${barra.meu ? "a você" : nomeOutro}`}</b>
                <span className="block truncate text-muted-foreground">{trechoMensagem(barra)}</span>
              </span>
              <button type="button" className="grid h-11 w-11 shrink-0 place-items-center" onClick={cancelarBarra} aria-label={editando ? "Cancelar edição" : "Cancelar resposta"}><X className="h-4 w-4" /></button>
            </div>
          )}
          {arquivo && (
            <div className="mb-1.5 flex items-center gap-2 rounded-xl bg-muted pl-3 text-[0.8125rem]">
              <Paperclip className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 truncate">{arquivo.name}</span>
              <button type="button" className="grid h-11 w-11 shrink-0 place-items-center" onClick={() => setArquivo(null)} aria-label="Tirar anexo"><X className="h-4 w-4" /></button>
            </div>
          )}
          <div className="flex items-end gap-1.5">
            <button type="button" disabled={!!editando} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground disabled:opacity-40" onClick={() => fileRef.current?.click()} aria-label="Anexar"><Paperclip className="h-5 w-5" /></button>
            <input ref={fileRef} type="file" accept={ACEITA_ANEXO} className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const erro = anexoPermitido(f); if (erro) toast.error(erro); else setArquivo(f); }} />
            {/* text-base (16px): abaixo disso o iPhone dá zoom na tela ao focar o campo. */}
            <Textarea ref={campoRef} rows={1} value={texto} maxLength={2000} placeholder="Mensagem" className="max-h-32 min-h-11 resize-none rounded-[22px] px-4 py-2.5 text-base lg:text-[0.9375rem]"
              onKeyDown={(e) => {
                if (e.key === "Escape" && barra) { e.preventDefault(); cancelarBarra(); }
                if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); void enviar().catch(() => undefined); }
              }}
              onChange={(e) => { setTexto(e.target.value); if (e.target.value.trim()) avisarDigitando(); }} />
            <Button className="h-11 w-11 shrink-0 rounded-full p-0" disabled={ocupado || (!texto.trim() && !arquivo && !editando?.anexo_url)} onClick={() => void enviar().catch(() => undefined)} aria-label={editando ? "Salvar edição" : "Mandar"}>
              {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : editando ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      ) : <p className="border-t border-border px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-[0.8125rem] text-muted-foreground">Conversa encerrada.</p>}

      <MenuMensagem m={menu} larga={larga} emojis={menu && interativo ? emojis : []} minha={menu?.reacoes?.find((r) => r.minha)?.emoji ?? null}
        itens={itensMenu} onReagir={(e) => { if (menu) reagir(menu.id, e); }} onFechar={() => setMenu(null)} />
    </>
  );
}
