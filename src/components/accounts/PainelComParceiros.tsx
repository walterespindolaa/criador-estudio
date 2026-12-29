import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, AlertTriangle, Ban, CalendarDays, Check, CheckCircle2, ChevronDown, Clock, KanbanSquare, List, Loader2, MessageCircle, PauseCircle, Send, Users, Wallet } from "lucide-react";
import { CardAbertoDialog } from "@/pages/app/MinhasDemandas";
import { ManagerCalendar } from "@/components/accounts/ManagerCalendar";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { hojeBR } from "@/lib/date-br";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useExternalClients, type ExternalClient } from "@/hooks/useCriaPost";
import { useCrmClients } from "@/hooks/useCrm";
import {
  ROTULO_PAPEL, useCachesDosParceiros, useConversasComParceiros, useMeusParceiros, usePecasComParceiros, useResolverPrazoSugerido,
  type PecaExterna,
} from "@/hooks/useParceiro";
import { brlReais } from "@/lib/money";
import { FORMAT_CHIP_SOLID_CLASS, formatColorVars } from "@/lib/format-colors";
import { rotuloVisto, useAcompanhamento, useAssumirRevisao, useCacheDispensado, useDispensarCache, useMarcaDosClientes, usePedidosDoCliente } from "@/hooks/useParceiro";
import { AcoesDeRevisao } from "@/components/accounts/RevisaoDaEntrega";
import { MaterialAbertoDialog } from "@/components/parceiro/MaterialAbertoDialog";
import { FechamentoDoParceiroDialog } from "@/components/accounts/CaixaTerceiros";
import { TIPO_MATERIAL, useMateriaisComParceiros } from "@/hooks/useMaterialParceiro";

const brl = brlReais;

/* ETIQUETA DE FORMATO NA COR DO FORMATO (Walter, 29/09/2026: "deixar
   coloridinho as etiquetas de formato"). Mesma língua do resto do app:
   carrossel verde, reels azul, estático laranja. */
function ChipFormato({ formato, className }: { formato: string | null; className?: string }) {
  if (!formato) return null;
  return (
    <span style={formatColorVars(formato)}
      className={cn("text-[0.6875rem] font-bold px-2 py-0.5 rounded-full", FORMAT_CHIP_SOLID_CLASS, className)}>
      {FORMATO[formato] ?? formato}
    </span>
  );
}

/* Post mostra o formato (Carrossel, Reels...); material mostra o tipo
   (Apresentação, Flyer...) num chip neutro, pra não confundir com formato. */
function ChipTipo({ p, className }: { p: PecaExterna; className?: string }) {
  if (p.material) {
    return (
      <span className={cn("text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-slate-700 text-white", className)}>
        {TIPO_MATERIAL[p.material.tipo ?? "outro"] ?? "Material"}
      </span>
    );
  }
  return <ChipFormato formato={p.format} className={className} />;
}

/* O CACHÊ À VISTA NO CARD (Walter, 29/09/2026: "acabei não colocando de uns,
   queria revisar todos"). Com valor: discreto. Sem valor: âmbar, pra saltar. */
function ChipCache({ valor }: { valor: number | null }) {
  const n = Number(valor ?? 0);
  return n > 0
    ? <span className="text-[0.6875rem] font-bold px-1.5 py-0.5 rounded-full bg-green-50 text-green-800 border border-green-200 tabular-nums">{brl(n)}</span>
    : <span className="text-[0.6875rem] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">sem cachê</span>;
}

/* Fundo "beeem clarinho" da cor do cliente (Walter, 29/09/2026). Só aceita
   hex de 6 dígitos: é o que a ficha grava; qualquer outra coisa cai no cinza
   padrão em vez de virar CSS inválido. */
function tintaDoCliente(cor: string | null | undefined): React.CSSProperties | undefined {
  if (!cor || !/^#[0-9a-f]{6}$/i.test(cor)) return undefined;
  return { backgroundColor: `${cor}14`, borderColor: `${cor}40` };
}

/* ═══════════════════════════════════════════════════════════════════════════
   COM PARCEIROS: a produção externa vista pela social mídia

   A pergunta que esta tela responde é a que a Gabriela faz todo dia sem ter
   onde olhar: "o que está com o designer, em que etapa, e quanto tempo falta
   pro prazo de cada peça?". No Trello ela abriria o board do freelancer e
   caçaria coluna por coluna; aqui a resposta vem pronta, com o que exige
   ação DELA em cima (entregas pra revisar e prazos pra responder).

   Semáforo: verde no prazo · âmbar vence em até 48h · vermelho estourado.
   ═══════════════════════════════════════════════════════════════════════════ */

const FORMATO: Record<string, string> = {
  reels: "Reels", carrossel: "Carrossel", foto: "Estático", story: "Story",
  video: "Vídeo", shorts: "Shorts", live: "Live",
};

const dataBR = (iso: string | null) => {
  if (!iso) return null;
  const [a, m, d] = iso.split("-");
  return a && m && d ? `${d}/${m}` : null;
};

/** Quantos dias entre hoje e o prazo (negativo = estourou). */
function diasAte(prazo: string, hoje: string): number {
  const [a1, m1, d1] = hoje.split("-").map(Number);
  const [a2, m2, d2] = prazo.split("-").map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
}

function ContagemPrazo({ prazo, hoje }: { prazo: string | null; hoje: string }) {
  if (!prazo) return <span className="text-[0.6875rem] font-body text-muted-foreground">prazo a combinar</span>;
  const d = diasAte(prazo, hoje);
  const rotulo = d < 0 ? `atrasou ${-d} dia${d === -1 ? "" : "s"}`
    : d === 0 ? "vence hoje"
    : d === 1 ? "vence amanhã"
    : `vence em ${d} dias`;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[0.6875rem] font-bold px-2 py-0.5 rounded-full",
      // Cor só quando pede atenção (Walter e Gabriela, 01/12/2026): atrasou em
      // vermelho, até 2 dias em âmbar; com folga fica neutro, sem competir.
      d < 0 ? "bg-red-600 text-white" : d <= 2 ? "bg-amber-100 text-amber-800" : "bg-muted text-muted-foreground")}>
      <Clock className="h-3 w-3" /> {dataBR(prazo)} · {rotulo}
    </span>
  );
}

const ETAPA: Record<string, { txt: string; cls: string }> = {
  aguardando: { txt: "Novo", cls: "bg-orange-100 text-orange-700" },
  em_producao: { txt: "Fazendo", cls: "bg-blue-100 text-blue-700" },
  ajuste: { txt: "Em ajuste", cls: "bg-violet-100 text-violet-700" },
  entregue: { txt: "Entregue", cls: "bg-green-100 text-green-700" },
};


/* ═══════════════════════════════════════════════════════════════════════════
   O QUADRO DO PARCEIRO, COLUNA POR CLIENTE (Walter, 20/09/2026)

   A Gabriela tem um board no Trello chamado "DESIGN - Ágatha Chagas": uma
   coluna por cliente, e dentro os cards que estão com a designer, cada um com
   a etiqueta da etapa. É assim que ela bate o olho e sabe o que a Ágatha tem
   de cada cliente na mão. A lista de cima responde "o que está atrasado";
   o quadro responde "como está a entrega de cada prestador, por cliente".

   Uma pessoa por vez, escolhida nas pílulas. Colunas = clientes que têm peça
   com ela. Não tem arrastar, de propósito: a etapa quem move é o parceiro na
   área dele. Aqui é leitura. Clicar no card abre a peça.

   Entregues aparecem embaixo, apagadas, só as dos últimos 30 dias: é o
   "Aprovado" do Trello dela, o que já saiu mas ainda é do mês.
   ═══════════════════════════════════════════════════════════════════════════ */
/* O PAINEL RENOVA A CADA FECHAMENTO (Walter, 18/10/2026: "dar um check que ja
   paguei esses quadros ... e renovar esse quadro, sem sair o historico").
   Peça entregue com cachê fica no painel até o cachê ser PAGO; pago, sai daqui
   e mora no histórico (Caixa > Terceiros e o popup do parceiro). Peça entregue
   sem cachê não tem pagamento pra esperar: segue a regra antiga dos 30 dias.
   A fonte é a despesa no Caixa, a mesma que o Caixa e o parceiro leem. */
export type CacheDaPeca = { status: string; pago_em: string | null };
const ehPagoCache = (st?: string) => (st ?? "").trim().toLowerCase() === "pago";
function entregueFicaNoPainel(p: PecaExterna, cachePorPeca: Map<string, CacheDaPeca>, limite30: string) {
  const c = cachePorPeca.get(p.id);
  if (c) return !ehPagoCache(c.status);
  return (p.entregue_em ?? p.updated_at ?? "") >= limite30;
}

const ORDEM_ETAPA: Record<string, number> = { ajuste: 0, aguardando: 1, em_producao: 2, entregue: 3 };

/* COR DE CADA PARCEIRO (Gabriela, 01/12/2026: "ver os 2 juntos... e só marca
   nome com quem tá"). Com "Todos", o card leva a bolinha e o primeiro nome de
   quem está fazendo; a cor sai da ordem do parceiro na equipe. */
const CORES_PARCEIRO = ["#8D93F2", "#FF77B9", "#0061EE", "#01A652", "#EA4918", "#E0A500"];
function corDoParceiro(parceiros: { member_id: string }[], id: string) {
  const i = parceiros.findIndex((p) => p.member_id === id);
  return CORES_PARCEIRO[(i < 0 ? 0 : i) % CORES_PARCEIRO.length];
}
function EtiquetaParceiro({ nome, cor, papel }: { nome: string; cor: string; papel?: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full border px-1.5 py-0.5 text-[0.6875rem] font-bold text-foreground"
      style={{ borderColor: `${cor}66`, backgroundColor: `${cor}1a` }} title={papel ? `${nome} · ${papel}` : nome}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: cor }} />
      <span className="truncate">{nome.split(" ")[0]}</span>
    </span>
  );
}

function QuadroDoParceiro({ parceiros, pecas, extClients, hoje, abrirPeca, nomeParceiro, cachePorPeca, quem }: {
  /** Parceiros escolhidos na barra do painel; vazio = todos. */
  quem: string[];
  cachePorPeca: Map<string, CacheDaPeca>;
  parceiros: { member_id: string; nome: string; role: string }[];
  pecas: PecaExterna[];
  extClients: ExternalClient[];
  hoje: string;
  abrirPeca: (p: PecaExterna) => void;
  nomeParceiro: Map<string, { nome: string; role: string }>;
}) {
  const limite30 = useMemo(() => {
    const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString();
  }, []);

  const minhas = useMemo(() => (quem.length === 0 ? pecas : pecas.filter((p) => quem.includes(p.assignee_id))), [pecas, quem]);
  const { data: marcas } = useMarcaDosClientes(extClients.map((c) => c.crm_client_id ?? "").filter(Boolean));

  const colunas = useMemo(() => {
    const mapa = new Map<string, { abertas: PecaExterna[]; entregues: PecaExterna[]; pagas: number; pagoEm: string | null }>();
    for (const p of minhas) {
      const k = p.external_client_id ?? "sem-cliente";
      const c = mapa.get(k) ?? { abertas: [], entregues: [], pagas: 0, pagoEm: null };
      if (p.producao_status === "entregue") {
        if (entregueFicaNoPainel(p, cachePorPeca, limite30)) c.entregues.push(p);
        else {
          // Último pagamento deste cliente: vira a faixa "pago em dd/mm" no topo da coluna.
          const pg = cachePorPeca.get(p.id)?.pago_em ?? null;
          if (pg && (!c.pagoEm || pg > c.pagoEm)) { c.pagoEm = pg; c.pagas = 0; }
          if (pg && pg === c.pagoEm) c.pagas++;
        }
      } else c.abertas.push(p);
      mapa.set(k, c);
    }
    const ordenar = (a: PecaExterna, b: PecaExterna) => {
      const e = (ORDEM_ETAPA[a.producao_status ?? ""] ?? 9) - (ORDEM_ETAPA[b.producao_status ?? ""] ?? 9);
      if (e !== 0) return e;
      return (a.prazo_producao ?? "9999").localeCompare(b.prazo_producao ?? "9999");
    };
    return [...mapa.entries()]
      .filter(([, c]) => c.abertas.length + c.entregues.length + c.pagas > 0)
      // Cliente inativo sem nada aberto nem a pagar sai do quadro: só sobrava
      // a faixa "pago em dd/mm" de um cliente que já foi embora (13/11/2026).
      .filter(([id, c]) => {
        const cli = extClients.find((e) => e.id === id);
        return !(cli && cli.active === false && c.abertas.length === 0 && c.entregues.length === 0);
      })
      .map(([id, c]) => ({
        id,
        cliente: extClients.find((e) => e.id === id) ?? null,
        abertas: c.abertas.sort(ordenar),
        entregues: c.entregues,
        pagas: c.pagas,
        pagoEm: c.pagoEm,
        atrasadas: c.abertas.filter((p) => p.prazo_producao && diasAte(p.prazo_producao, hoje) < 0).length,
      }))
      // Quem tem mais coisa aberta vem primeiro; atrasada desempata.
      .sort((a, b) => (b.atrasadas - a.atrasadas) || (b.abertas.length - a.abertas.length));
  }, [minhas, extClients, limite30, hoje, cachePorPeca]);

  /* CARD MAIS LIMPO (Walter e Gabriela, 01/12/2026: "dá pra dar uma
     reorganizada visual"): título em cima, etiquetas menores numa linha e o
     prazo embaixo, com o parceiro. Mesmas informações de antes. */
  const cartao = (p: PecaExterna, apagado = false) => {
    const d = p.prazo_producao ? diasAte(p.prazo_producao, hoje) : null;
    const pc = nomeParceiro.get(p.assignee_id);
    return (
      <button key={p.id} type="button" onClick={() => abrirPeca(p)}
        className={cn(
          "w-full text-left rounded-2xl border bg-card p-3 shadow-[0_8px_18px_-16px_rgba(60,30,10,.4)] hover:shadow-md hover:-translate-y-px transition-all",
          apagado ? "opacity-60 border-[var(--borda-criador)]" : p.urgente ? "border-2 border-red-600" : d !== null && d < 0 ? "border-red-300" : "border-[var(--borda-criador)]",
        )}>
        <span className="block font-body font-extrabold text-[0.8125rem] leading-snug line-clamp-3">{p.title || "Sem título"}</span>
        <span className="flex items-center gap-1 flex-wrap mt-1.5 [&>span]:!text-[0.6875rem] [&>span]:!px-1.5">
          {p.urgente && !apagado && (
            <span className="inline-flex items-center gap-1 text-[0.6875rem] font-extrabold px-2 py-0.5 rounded-full bg-red-600 text-white">
              <AlertCircle className="h-3 w-3" strokeWidth={3} /> Urgente
            </span>
          )}
          {p.producao_status && ETAPA[p.producao_status] && (
            <span className={cn("text-[0.6875rem] font-bold px-2 py-0.5 rounded-full", ETAPA[p.producao_status].cls)}>
              {ETAPA[p.producao_status].txt}
            </span>
          )}
          {p.producao_impedimento && !apagado && p.producao_status !== "entregue" && (
            <span className="inline-flex items-center gap-1 text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 max-w-full truncate">
              <PauseCircle className="h-3 w-3 shrink-0 text-amber-700" />
              <span className="truncate">Pausado: {p.producao_impedimento}</span>
            </span>
          )}
          <ChipTipo p={p} />
          {(p.revisoes ?? 0) > 0 && (
            <span className={cn("text-[0.6875rem] font-bold px-2 py-0.5 rounded-full",
              (p.revisoes ?? 0) >= 3 ? "bg-red-100 text-red-700" : "bg-violet-100 text-violet-700")}>
              {p.revisoes}ª rev.
            </span>
          )}
          <ChipCache valor={p.cache_parceiro} />
        </span>
        <span className="mt-2 flex items-center justify-between gap-2">
          {apagado
            ? <span className="text-[0.6875rem] font-body text-muted-foreground">entregue {p.entregue_em ? new Date(p.entregue_em).toLocaleDateString("pt-BR") : ""}</span>
            : <ContagemPrazo prazo={p.prazo_producao} hoje={hoje} />}
          <EtiquetaParceiro nome={pc?.nome ?? "Parceiro"} cor={corDoParceiro(parceiros, p.assignee_id)} papel={pc ? (ROTULO_PAPEL[pc.role] ?? pc.role) : undefined} />
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-3">
      {colunas.length === 0 ? (
        <Card className="p-8 rounded-2xl border-dashed text-center">
          <p className="text-sm font-body font-medium text-foreground">
            {quem.length === 0 ? "Nada com os parceiros agora"
              : `Nada com ${quem.map((id) => nomeParceiro.get(id)?.nome.split(" ")[0] ?? "parceiro").join(" e ")} agora`}
          </p>
          <p className="text-xs text-muted-foreground font-body mt-1">Delegue pelo "Enviar para" dentro do post.</p>
        </Card>
      ) : (
        /* Trilho horizontal, igual ao quadro do parceiro: uma coluna por cliente,
           78vw no celular, 260px no desktop. */
        <div className="flex gap-3 overflow-x-auto pb-3 -mx-1 px-1 snap-x">
          {colunas.map((col) => {
            // A ficha do CRM manda (é onde a Gabriela cadastra logo e cor);
            // o portal é o reserva.
            const ficha = col.cliente?.crm_client_id ? marcas?.get(col.cliente.crm_client_id) : undefined;
            const cor = ficha?.color || col.cliente?.color || col.cliente?.brand_color || null;
            const logo = ficha?.logo || col.cliente?.logo_url || null;
            const tinta = tintaDoCliente(cor);
            return (
              <div key={col.id} style={tinta}
                className={cn("w-[78vw] max-w-[270px] shrink-0 snap-start rounded-[20px] border p-2.5", tinta ? "" : "bg-muted/40 border-border")}>
                <div className="flex items-center gap-2 rounded-2xl bg-card/80 px-2 py-1.5 mb-2.5">
                  <LogoDoCliente key={logo ?? "sem-logo"} src={logo} nome={col.cliente?.name ?? "?"} cor={cor} />
                  <span className="font-display font-extrabold text-[0.84375rem] truncate flex-1">{col.cliente?.name ?? "Sem cliente"}</span>
                  {col.atrasadas > 0 && <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" title={`${col.atrasadas} atrasada(s)`} />}
                  <span className="text-[0.6875rem] font-extrabold tabular-nums rounded-full px-2 py-0.5 bg-background text-foreground">{col.abertas.length}</span>
                </div>
                <div className="space-y-2">
                  {col.abertas.map((p) => cartao(p))}
                  {/* Entregues e a pagar no pé da coluna, separados e discretos. */}
                  {col.entregues.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-dashed border-foreground/15 pt-2.5">
                      <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground px-1">Entregues · a pagar ({col.entregues.length})</p>
                      {col.entregues.map((p) => cartao(p, true))}
                    </div>
                  )}
                  {/* O histórico de pagamento fecha o card, depois das peças
                      (Walter, 19/10/2026): o que está em produção vem primeiro. */}
                  {col.pagoEm && (
                    <p className="flex items-center gap-1.5 rounded-xl border border-dashed border-green-300 bg-card/80 px-2.5 py-1.5 text-[0.6875rem] font-body text-green-800">
                      <Check className="h-3 w-3 shrink-0" />
                      <span>Pago em {col.pagoEm.slice(8, 10)}/{col.pagoEm.slice(5, 7)} · {col.pagas} peça{col.pagas === 1 ? "" : "s"} no histórico</span>
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


/* ═══════════════════════════════════════════════════════════════════════════
   O QUADRO DE PRODUÇÃO, TODO MUNDO JUNTO (Walter, 28/09/2026: "o kanban onde
   eu vejo o que tá com ele, achar um lugar melhor")

   O quadro de antes mostrava UM parceiro por vez, com uma coluna por cliente:
   bom pra conferir a carga da designer, ruim pra responder "o que está em
   ajuste agora?" sem clicar em cada pessoa. Este é o kanban da operação:

     Novo · Fazendo · Ajuste · Entregue (30 dias)

   com filtro por parceiro e por cliente em cima. É leitura, de propósito: a
   etapa quem move é o parceiro (Estou fazendo, Marcar entregue) e o ajuste
   quem pede é ela, dentro do card. Clicar abre o card com a conversa.
   A visão antiga (colunas por cliente) continua no "Agrupar por cliente".
   ═══════════════════════════════════════════════════════════════════════════ */
const COLUNAS_ETAPA: { etapa: string; titulo: string; fundo: string; ponto: string }[] = [
  { etapa: "aguardando", titulo: "Novo", fundo: "bg-orange-50/60", ponto: "bg-orange-500" },
  { etapa: "em_producao", titulo: "Fazendo", fundo: "bg-blue-50/60", ponto: "bg-blue-500" },
  { etapa: "ajuste", titulo: "Ajuste", fundo: "bg-violet-50/60", ponto: "bg-violet-500" },
  { etapa: "entregue", titulo: "Entregue · a pagar", fundo: "bg-green-50/60", ponto: "bg-green-600" },
];

function QuadroDeProducao({ parceiros, pecas, extClients, hoje, abrirPeca, nomeParceiro, naoLidas, cachePorPeca, quem }: {
  quem: string[];
  cachePorPeca: Map<string, CacheDaPeca>;
  parceiros: { member_id: string; nome: string; role: string }[];
  pecas: PecaExterna[];
  extClients: ExternalClient[];
  hoje: string;
  abrirPeca: (p: PecaExterna) => void;
  nomeParceiro: Map<string, { nome: string; role: string }>;
  naoLidas: Map<string, number>;
}) {
  const [cliente, setCliente] = useState<string>("todos");
  const limite30 = useMemo(() => {
    const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString();
  }, []);

  const clientesComPeca = useMemo(() => {
    const ids = new Set(pecas.map((p) => p.external_client_id).filter(Boolean) as string[]);
    return extClients.filter((c) => ids.has(c.id)).sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
  }, [pecas, extClients]);

  /* VISTO PELO PRESTADOR (Walter, 29/11/2026): o card diz se quem recebeu a
     peça já abriu. Só as que ainda estão com ele. */
  const { data: acomp } = useAcompanhamento(pecas.filter((p) => p.producao_status !== "entregue").map((p) => p.id));
  const visiveis = useMemo(() => pecas.filter((p) =>
    (quem.length === 0 || quem.includes(p.assignee_id))
    && (cliente === "todos" || p.external_client_id === cliente)
    && (p.producao_status !== "entregue" || entregueFicaNoPainel(p, cachePorPeca, limite30))),
  [pecas, quem, cliente, limite30, cachePorPeca]);

  const porEtapa = useMemo(() => {
    const m = new Map<string, PecaExterna[]>();
    for (const c of COLUNAS_ETAPA) m.set(c.etapa, []);
    for (const p of visiveis) {
      const e = p.producao_status ?? "aguardando";
      (m.get(e) ?? m.get("aguardando")!).push(p);
    }
    // Atrasada primeiro, depois o prazo mais perto. Entregue: a mais recente em cima.
    for (const [e, lista] of m) {
      lista.sort(e === "entregue"
        ? (a, b) => (b.entregue_em ?? "").localeCompare(a.entregue_em ?? "")
        : (a, b) => (a.prazo_producao ?? "9999").localeCompare(b.prazo_producao ?? "9999"));
    }
    return m;
  }, [visiveis]);

  const cartao = (p: PecaExterna) => {
    const cli = p.external_client_id ? extClients.find((c) => c.id === p.external_client_id) : null;
    const cor = cli?.color || cli?.brand_color || "#9ca3af";
    const d = p.prazo_producao ? diasAte(p.prazo_producao, hoje) : null;
    const entregue = p.producao_status === "entregue";
    const novas = naoLidas.get(p.id) ?? 0;
    const pc = nomeParceiro.get(p.assignee_id);
    return (
      <button key={p.id} type="button" onClick={() => abrirPeca(p)}
        className={cn("w-full text-left rounded-xl border bg-card shadow-sm hover:shadow-md hover:-translate-y-px transition-all overflow-hidden",
          !entregue && p.urgente ? "border-2 border-red-600" : !entregue && d !== null && d < 0 ? "border-red-300" : "border-border", entregue && "opacity-75")}>
        <span className="block h-1" style={{ backgroundColor: cor }} />
        <span className="block p-2.5">
          <span className="flex items-center gap-1.5 mb-1">
            <span className="text-[0.6875rem] font-body font-semibold text-muted-foreground truncate flex-1">{cli?.name ?? "Sem cliente"}</span>
            {novas > 0 && (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[0.6875rem] font-bold text-primary-foreground" title={`${novas} mensagem(ns) nova(s)`}>
                <MessageCircle className="h-2.5 w-2.5" /> {novas}
              </span>
            )}
          </span>
          {p.urgente && !entregue && (
            <span className="inline-flex items-center gap-1 text-[0.6875rem] font-extrabold px-2 py-0.5 rounded-full bg-red-600 text-white mb-1">
              <AlertCircle className="h-3 w-3" strokeWidth={3} /> Urgente
            </span>
          )}
          <span className="block font-display font-bold text-[0.8125rem] leading-snug line-clamp-3">{p.title || "Sem título"}</span>
          <span className="flex items-center gap-1.5 flex-wrap mt-2">
            <EtiquetaParceiro nome={pc?.nome ?? "Parceiro"} cor={corDoParceiro(parceiros, p.assignee_id)} papel={pc ? (ROTULO_PAPEL[pc.role] ?? pc.role) : undefined} />
            <ChipTipo p={p} className="px-1.5" />
            {(p.revisoes ?? 0) > 0 && (
              <span className={cn("text-[0.6875rem] font-bold px-1.5 py-0.5 rounded-full",
                (p.revisoes ?? 0) >= 3 ? "bg-red-100 text-red-700" : "bg-violet-100 text-violet-700")}>
                {p.revisoes}ª rev.
              </span>
            )}
            <ChipCache valor={p.cache_parceiro} />
            {!entregue && rotuloVisto(acomp?.get(p.id)?.visto_em) && (
              <span className="text-[0.6875rem] font-bold px-1.5 py-0.5 rounded-full border border-border text-muted-foreground"
                title={`O prestador abriu a peça (${rotuloVisto(acomp?.get(p.id)?.visto_em)})`}>
                {rotuloVisto(acomp?.get(p.id)?.visto_em)}
              </span>
            )}
            {p.prazo_status === "negociando" && (
              <span className="text-[0.6875rem] font-bold px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-800">prazo pra responder</span>
            )}
          </span>
          <span className="block mt-1.5">
            {entregue
              ? <span className="text-[0.6875rem] font-body text-muted-foreground">entregue {p.entregue_em ? new Date(p.entregue_em).toLocaleDateString("pt-BR") : ""}</span>
              : <ContagemPrazo prazo={p.prazo_producao} hoje={hoje} />}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-3">
      {/* Filtro de cliente (o de parceiro mora na barra do painel). */}
      {clientesComPeca.length > 1 && (
        <select value={cliente} onChange={(e) => setCliente(e.target.value)} aria-label="Filtrar por cliente"
          className="h-9 w-full rounded-full border border-[var(--borda-criador)] bg-card px-3 text-[0.8125rem] font-body sm:w-56">
          <option value="todos">Todos os clientes</option>
          {clientesComPeca.map((c) => <option key={c.id} value={c.id}>{c.name ?? "Cliente"}</option>)}
        </select>
      )}

      {/* Quatro colunas no desktop; no celular vira trilho de lado, 78vw cada. */}
      <div className="flex lg:grid lg:grid-cols-4 gap-3 overflow-x-auto lg:overflow-visible pb-3 -mx-1 px-1 snap-x">
        {COLUNAS_ETAPA.map((col) => {
          const lista = porEtapa.get(col.etapa) ?? [];
          return (
            <div key={col.etapa} className={cn("w-[78vw] max-w-[300px] lg:w-auto lg:max-w-none shrink-0 snap-start rounded-2xl border border-border p-2.5", col.fundo)}>
              <div className="flex items-center gap-2 px-1 mb-2.5">
                <span className={cn("w-2 h-2 rounded-full", col.ponto)} />
                <span className="font-display font-bold text-[0.8125rem] flex-1">{col.titulo}</span>
                <span className="text-[0.6875rem] font-bold tabular-nums rounded-full px-1.5 py-0.5 bg-card border border-border text-muted-foreground">{lista.length}</span>
              </div>
              <div className="space-y-2">
                {lista.length === 0
                  ? <p className="text-[0.71875rem] font-body text-muted-foreground text-center py-4">nada aqui</p>
                  : lista.map(cartao)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type SecaoPainel = "revisar" | "prazos" | "semCache" | "producao" | "caches";
const CHAVE_SECOES = "equipe_producao_secoes_abertas";

/** Título de seção com a setinha de recolher/abrir. */
function BotaoSecao({ aberta, onToggle, className, children }: { aberta: boolean; onToggle: () => void; className?: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={aberta}
      className={cn("mb-2 flex min-h-[32px] items-center gap-1.5 rounded-lg px-0.5 text-left text-[0.6875rem] font-bold uppercase tracking-wider hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
      <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", !aberta && "-rotate-90")} />
      {children}
    </button>
  );
}

export function PainelComParceiros({ clientes, acoesTopo }: {
  /** Botões extras na barra de ferramentas (ex.: Relatório por período). */
  acoesTopo?: ReactNode;
  /** id do external_client → nome, vindo de quem monta a tela. */
  clientes: Record<string, string>;
}) {
  const navigate = useNavigate();
  // Só pra traduzir external_client_id -> crm_client_id na hora de abrir a peça.
  const { clients: extReais } = useExternalClients();
  // Fichas do CRM: dão nome à coluna do material cujo cliente não tem portal
  // (ex.: cliente que usa o Cria). Colaboradora sem Gestão não lê: fica [].
  const { data: crmClients = [] } = useCrmClients();
  const { data: parceiros = [] } = useMeusParceiros();
  const { data: pecasDePost = [], isLoading } = usePecasComParceiros(parceiros.length > 0);
  /* POSTS + MATERIAIS NO MESMO QUADRO (Walter, 12/10/2026). O material vira
     uma "peça" com `material` preenchido: entra nas mesmas colunas, filtros e
     cachês, e o clique abre o card do material. Aprovação do material:
     "Em aprovação" no quadro dele = aguardando cliente; Finalizado = aprovado.
     Cliente: o material pode ter só a ficha do CRM; aí acha o cliente do
     portal ligado a ela, pra cair na coluna certa. */
  const { data: materiais = [] } = useMateriaisComParceiros(parceiros.length > 0);
  const { agencyOwnerId: agenciaAtual, meuPerfil, setActiveAccount } = useActiveAccount();
  /* UMA COLUNA POR CLIENTE, DE VERDADE (Gabriela, 13/11/2026: "o Cria tá
     duplicado"). O mesmo cliente podia chegar com três chaves diferentes: o
     portal do Cria Post, a ficha do CRM (`crm:`) e o perfil da própria agência
     (`perfil:`). Cada chave virava uma coluna. Aqui tudo converge pra uma:
     primeiro pelo vínculo (portal ligado à ficha), depois pelo nome igual. */
  const chaveUnica = useMemo(() => {
    const norm = (t?: string | null) => (t ?? "").trim().toLowerCase();
    const portalPorNome = new Map(extReais.map((c) => [norm(c.name), c.id] as const));
    const daFicha = (fichaId: string): string => {
      const portal = extReais.find((c) => c.crm_client_id === fichaId);
      if (portal) return portal.id;
      const ficha = crmClients.find((c) => c.id === fichaId);
      return (ficha && portalPorNome.get(norm(ficha.name))) || `crm:${fichaId}`;
    };
    return (k: string | null): string | null => {
      if (!k) return k;
      if (k.startsWith("crm:")) return daFicha(k.slice(4));
      if (k.startsWith("perfil:") && meuPerfil?.name) {
        const portal = portalPorNome.get(norm(meuPerfil.name));
        if (portal) return portal;
        const ficha = crmClients.find((c) => norm(c.name) === norm(meuPerfil.name));
        if (ficha) return daFicha(ficha.id);
      }
      return k;
    };
  }, [extReais, crmClients, meuPerfil]);
  const pecas = useMemo<PecaExterna[]>(() => [
    /* Post da conta Cria do cliente (19/10/2026): não tem portal, então a
       coluna é a ficha do CRM ligada àquela conta (`crm:<id>`). */
    ...pecasDePost.map((p): PecaExterna => {
      if (p.external_client_id || !p.user_id || p.user_id === agenciaAtual) return p;
      const ficha = crmClients.find((c) => c.cria_owner_id === p.user_id);
      if (ficha) return { ...p, external_client_id: `crm:${ficha.id}` };
      /* MEU PERFIL (Walter, 29/10/2026): post do perfil da própria agência
         caía em "Sem cliente". Vira uma coluna com o nome do perfil. */
      if (meuPerfil?.owner_id === p.user_id) return { ...p, external_client_id: `perfil:${p.user_id}` };
      return { ...p, external_client_id: null };
    }),
    ...materiais.map((m): PecaExterna => ({
      id: m.id,
      title: m.title,
      format: null,
      producao_status: m.producao_status ?? "aguardando",
      prazo_producao: m.prazo_producao,
      prazo_status: null,
      prazo_sugerido: null,
      approval_status: m.status === "em_aprovacao" ? "pendente" : m.status === "finalizado" || m.status === "aprovado" ? "aprovado" : null,
      scheduled_date: null,
      assignee_id: m.assignee_id,
      external_client_id: m.external_client_id
        ?? (m.crm_client_id ? (extReais.find((c) => c.crm_client_id === m.crm_client_id)?.id ?? `crm:${m.crm_client_id}`) : null),
      updated_at: m.updated_at,
      cache_parceiro: m.cache_parceiro,
      entregue_em: m.entregue_em,
      revisoes: m.revisoes,
      material: { tipo: m.kind },
    })),
  ].map((p) => {
    const k = chaveUnica(p.external_client_id);
    return k === p.external_client_id ? p : { ...p, external_client_id: k };
  }), [pecasDePost, materiais, extReais, crmClients, agenciaAtual, meuPerfil, chaveUnica]);
  /* MATERIAL DE CLIENTE SEM PORTAL (Walter, 19/10/2026). Material ligado só à
     ficha do CRM, sem portal do Cria Post (o caso de quem usa o Cria, que
     aprova por dentro), caía na coluna "Sem cliente". Agora vira uma coluna
     com o nome da ficha, chave `crm:<id>`, e logo/cor vêm da ficha. */
  const extClients = useMemo<ExternalClient[]>(() => {
    const faltam = new Set(pecas
      .map((p) => p.external_client_id)
      .filter((id): id is string => !!id && id.startsWith("crm:"))
      .map((id) => id.slice(4)));
    const daFicha = crmClients.filter((c) => faltam.has(c.id)).map((c): ExternalClient => ({
      id: `crm:${c.id}`, manager_id: c.manager_id, name: c.name, logo_url: null,
      instagram_handle: null, notes: null, active: c.status !== "inativo", created_at: "",
      color: (c as { color?: string | null }).color ?? null, crm_client_id: c.id, brand_color: null, portal_settings: null,
    }));
    const perfil: ExternalClient[] = meuPerfil && pecas.some((p) => p.external_client_id === `perfil:${meuPerfil.owner_id}`)
      ? [{
          id: `perfil:${meuPerfil.owner_id}`, manager_id: agenciaAtual ?? "", name: meuPerfil.name, logo_url: meuPerfil.avatar_url,
          instagram_handle: meuPerfil.instagram_handle, notes: null, active: true, created_at: "",
          color: null, crm_client_id: null, brand_color: null, portal_settings: null,
        } as ExternalClient]
      : [];
    /* CLIENTE INATIVO NA FICHA (Gabriela, 13/11/2026: "Lorem tá inativa e
       ainda aparece aqui"). O portal continuava "ativo" mesmo com a ficha do
       CRM marcada como inativa. A ficha manda. */
    const fichaInativa = new Set(crmClients.filter((c) => c.status === "inativo").map((c) => c.id));
    const portais = (extReais as ExternalClient[]).map((c) =>
      c.crm_client_id && fichaInativa.has(c.crm_client_id) ? { ...c, active: false } : c);
    return [...portais, ...daFicha, ...perfil];
  }, [extReais, pecas, crmClients, meuPerfil, agenciaAtual]);
  const [materialAberto, setMaterialAberto] = useState<string | null>(null);
  const resolver = useResolverPrazoSugerido();
  // Mensagens novas por peça: o quadro mostra a bolinha em cima do card.
  const { data: conversas = [] } = useConversasComParceiros(parceiros.length > 0);
  const naoLidas = useMemo(() => new Map(conversas.map((c) => [c.post_id, c.nao_lidas ?? 0])), [conversas]);
  /* Agrupar o quadro por ETAPA (padrão, todo mundo junto) ou por CLIENTE (a
     visão de antes, um parceiro por vez, igual ao board do Trello dela). */
  const [agrupar, setAgrupar] = useState<"etapa" | "cliente">(() => {
    try { return localStorage.getItem("cria.parceiros.agrupar") === "cliente" ? "cliente" : "etapa"; } catch { return "etapa"; }
  });
  /* Quem aparece no quadro: "todos" (padrão) ou um parceiro. Vale pros dois
     agrupamentos e pra lista (Gabriela, 01/12/2026). */
  /* MULTISSELEÇÃO (Gabriela, 02/12/2026: "se eu tiver 3 parceiros, consigo
     filtrar só 2?"). Vazio = Todos; tocar num parceiro liga ou desliga ele. */
  const [quemParceiro, setQuemParceiro] = useState<string[]>([]);
  useEffect(() => {
    const validos = quemParceiro.filter((id) => parceiros.some((p) => p.member_id === id));
    if (validos.length !== quemParceiro.length) setQuemParceiro(validos);
  }, [parceiros, quemParceiro]);
  const alternarParceiro = (id: string) => setQuemParceiro((atual) => {
    const n = atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id];
    // Marcou todos um por um: volta pra "Todos".
    return n.length === parceiros.length ? [] : n;
  });
  const trocarAgrupar = (v: "etapa" | "cliente") => { setAgrupar(v); try { localStorage.setItem("cria.parceiros.agrupar", v); } catch { /* sem storage */ } };
  /* Lista ou quadro, lembrado no navegador. O quadro é o jeito que a Gabriela
     já usa no Trello, então é o padrão. */
  type Visao = "quadro" | "lista" | "calendario";
  /* SEÇÕES QUE RECOLHEM (Walter, 01/12/2026). Todas começam abertas; a
     escolha de cada uma fica no aparelho. */
  const [secoesAbertas, setSecoesAbertas] = useState<Record<SecaoPainel, boolean>>(() => {
    const base = { revisar: true, prazos: true, semCache: true, producao: true, caches: true };
    try { return { ...base, ...JSON.parse(localStorage.getItem(CHAVE_SECOES) || "{}") }; } catch { return base; }
  });
  const alternar = (k: SecaoPainel) => setSecoesAbertas((p) => {
    const n = { ...p, [k]: !p[k] };
    try { localStorage.setItem(CHAVE_SECOES, JSON.stringify(n)); } catch { /* segue */ }
    return n;
  });
  const [visao, setVisao] = useState<Visao>(() => {
    try {
      const v = localStorage.getItem("cria.parceiros.visao");
      return v === "lista" || v === "calendario" ? v : "quadro";
    } catch { return "quadro"; }
  });
  const trocarVisao = (v: Visao) => { setVisao(v); try { localStorage.setItem("cria.parceiros.visao", v); } catch { /* sem storage */ } };
  /* CLICAR NA PECA ABRE O CARD DO PARCEIRO (Walter, 20/09/2026), a mesma
     janela que o designer ve, com a conversa. "Ir ate o post" dentro dela e o
     que leva pro editor no cliente. */
  const [cardAberto, setCardAberto] = useState<PecaExterna | null>(null);
  /* O AVISO DO SINO ABRE A PEÇA (28/09/2026): "sugeriu outro prazo" e peça sem
     cliente no CRM chegam aqui com ?post=. Abre o card uma vez e limpa a URL,
     senão fechar o card e dar F5 abriria de novo. */
  const [params, setParams] = useSearchParams();
  const postDaUrl = params.get("post");
  useEffect(() => {
    if (!postDaUrl || isLoading) return;
    const p = pecas.find((x) => x.id === postDaUrl);
    /* Fora da lista (ela vem com teto de 300): abre mesmo assim. O card busca
       tudo pelo id; só o nome do parceiro fica em branco no cabeçalho. */
    setCardAberto(p ?? ({ id: postDaUrl, assignee_id: "", external_client_id: null } as unknown as PecaExterna));
    const n = new URLSearchParams(params); n.delete("post"); setParams(n, { replace: true });
  }, [postDaUrl, pecas, isLoading, params, setParams]);
  const hoje = hojeBR();
  // Cachês (fase 3): despesas do Caixa ligadas a parceiro, agrupadas por pessoa.
  const { agencyOwnerId } = useActiveAccount();
  const { data: caches = [] } = useCachesDosParceiros(agencyOwnerId);
  /* FEITO x AINDA NÃO FEITO (Walter, 08/10/2026). O cachê só vira despesa no
     Caixa quando a peça é entregue; até lá ele mora no card (cache_parceiro).
     Agora cada parceiro mostra o que já foi feito e está a pagar (forte) e,
     ao lado e mais claro, o total contando o que ainda está em produção. */
  const cachesPorParceiro = useMemo(() => {
    const m = new Map<string, { pendente: number; pago: number; qtd: number; emProducao: number; qtdProducao: number }>();
    const pegar = (id: string) => m.get(id) ?? { pendente: 0, pago: 0, qtd: 0, emProducao: 0, qtdProducao: 0 };
    for (const c of caches) {
      const a = pegar(c.assignee_id);
      if (c.status === "pago") a.pago += Number(c.amount); else { a.pendente += Number(c.amount); a.qtd++; }
      m.set(c.assignee_id, a);
    }
    /* PEÇA EM AJUSTE NÃO É PEÇA NOVA (Walter, 12/10/2026: "coloquei 2 pra
       ajuste e tá contabilizando +100"). Peça que já foi entregue uma vez tem
       a despesa no Caixa (uma por post). Quando volta pra ajuste, o status sai
       de "entregue" e ela era somada DE NOVO em "em produção". Quem já tem
       lançamento no Caixa conta só lá. */
    const jaNoCaixa = new Set(caches.flatMap((c) => [c.post_id, c.material_id]).filter(Boolean));
    for (const p of pecas) {
      const v = Number(p.cache_parceiro ?? 0);
      if (!v || !p.assignee_id || p.producao_status === "entregue" || jaNoCaixa.has(p.id)) continue;
      const a = pegar(p.assignee_id);
      a.emProducao += v; a.qtdProducao++;
      m.set(p.assignee_id, a);
    }
    return m;
  }, [caches, pecas]);
  const cachePorPeca = useMemo(() => {
    const m = new Map<string, CacheDaPeca>();
    for (const c of caches) {
      const id = c.post_id ?? c.material_id;
      if (id) m.set(id, { status: c.status, pago_em: c.pago_em ?? null });
    }
    return m;
  }, [caches]);
  /* PARCEIRO QUE SAIU DA EQUIPE CONTINUA COM NOME (18/10/2026). O cachê a pagar
     dele segue aparecendo (a dívida não some com o vínculo), mas aparecia como
     "Parceiro". O nome vem da descrição que o gatilho grava: "Cachê Fulana: peça". */
  const nomePelaDescricao = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of caches) {
      const r = /^Cachê ([^:]+):/.exec(c.description ?? "");
      if (r && !m.has(c.assignee_id)) m.set(c.assignee_id, r[1].trim());
    }
    return m;
  }, [caches]);
  const [fechamentoDe, setFechamentoDe] = useState<string | null>(null);
  const totalCachePendente = [...cachesPorParceiro.values()].reduce((s, a) => s + a.pendente, 0);
  const totalCacheProducao = [...cachesPorParceiro.values()].reduce((s, a) => s + a.emProducao, 0);

  const nomeParceiro = useMemo(() => {
    const m = new Map<string, { nome: string; role: string }>();
    for (const p of parceiros) m.set(p.member_id, { nome: p.nome, role: p.role });
    return m;
  }, [parceiros]);

  // O que exige ação DELA, sempre em cima.
  // Entregue e ainda não foi pro cliente. Inclui o caso "cliente pediu ajuste,
  // parceiro entregou de novo": approval_status fica ajuste_solicitado e antes
  // a peça sumia desta lista (auditoria 07/09).
  // Arquivado também sai (Gabriela, 30/11/2026), mesmo se a busca ainda trouxer.
  const paraRevisarBruto = pecas.filter((p) => p.producao_status === "entregue" && !["pendente", "aprovado", "postado", "arquivado"].includes(p.approval_status ?? ""));
  // Pedido do cliente final ainda não tratado (02/10/2026): a linha mostra o
  // texto e troca os botões por "Mandar pro parceiro" / "Eu resolvo".
  const { data: pedidos = {} } = usePedidosDoCliente(
    paraRevisarBruto.filter((p) => p.approval_status === "ajuste_solicitado").map((p) => p.id));
  /* "EU RESOLVO" TIRA DA FILA (27/10/2026). A peça que ela assumiu some daqui;
     volta se o parceiro entregar de novo ou o cliente pedir outro ajuste
     depois de ela assumir. */
  const praRevisar = paraRevisarBruto.filter((p) => {
    const a = p.revisao_assumida_em;
    if (!a) return true;
    if (p.entregue_em && p.entregue_em > a) return true;
    const ped = pedidos[p.id];
    return !!ped && ped.em > a;
  });
  const assumir = useAssumirRevisao();
  const euResolvo = (p: PecaExterna) => assumir.mutate(p.id, {
    onSuccess: () => toast.success("Ficou com você. A peça saiu da revisão e segue na coluna Ajuste do cliente.", {
      action: { label: "Abrir o post", onClick: () => irAoPost(p) },
      duration: 7000,
    }),
  });
  const prazosPraResponder = pecas.filter((p) => p.prazo_status === "negociando" && p.prazo_sugerido);
  const abertas = pecas.filter((p) => p.producao_status !== "entregue");
  /* ENTREGUE SEM CACHÊ (Walter, 14/09/2026): o parceiro fez o trabalho e a peça
     não entrou no Caixa nem no "a receber" dele. Sem esta lista, o furo só
     aparece quando ele cobra, e aí a conversa já começa errada. */
  /* "Sem cachê" (Gabriela, 24/11/2026): peça ou parceiro que ela marcou como
     sem cobrança (ou valor fixo) sai do aviso. */
  const { data: dispensado } = useCacheDispensado();
  const dispensar = useDispensarCache();
  /* Some NA HORA ao tocar (Walter, 27/11/2026: "não consigo tirar"). Antes a
     peça só saía depois da resposta do banco, e sem retorno visível parecia
     que o botão não fazia nada. Se der erro, ela volta. */
  const [escondidas, setEscondidas] = useState<Set<string>>(() => new Set());
  const semCache = pecas.filter((p) => p.producao_status === "entregue" && !Number(p.cache_parceiro ?? 0)
    && !escondidas.has(p.id)
    && !dispensado?.pecas.has(p.id) && !dispensado?.parceiros.has(p.assignee_id));
  const marcarSemCache = (p: PecaExterna) => {
    const nome = nomeParceiro.get(p.assignee_id)?.nome ?? nomePelaDescricao.get(p.assignee_id) ?? "este parceiro";
    setEscondidas((prev) => new Set(prev).add(p.id));
    dispensar.mutate({ pecaId: p.id }, {
      onError: () => setEscondidas((prev) => { const n = new Set(prev); n.delete(p.id); return n; }),
      onSuccess: () => toast.success("Marcada como sem cachê.", {
        description: `Se ${nome} recebe valor fixo, dá pra parar de avisar de todas as peças.`,
        action: {
          label: "Nunca avisar",
          onClick: () => dispensar.mutate({ memberId: p.assignee_id }, {
            onSuccess: () => toast.success(`Peças de ${nome} não entram mais neste aviso.`),
          }),
        },
        cancel: { label: "Desfazer", onClick: () => {
          setEscondidas((prev) => { const n = new Set(prev); n.delete(p.id); return n; });
          dispensar.mutate({ pecaId: p.id, desfazer: true });
        } },
        duration: 9000,
      }),
    });
  };

  const porParceiro = useMemo(() => {
    const mapa = new Map<string, PecaExterna[]>();
    for (const p of abertas) mapa.set(p.assignee_id, [...(mapa.get(p.assignee_id) ?? []), p]);
    return [...mapa.entries()];
  }, [abertas]);

  if (parceiros.length === 0) return null;

  /* CLIQUE MORTO, ACHADO NA REVISÃO DE 14/09/2026.
     A rota é /socialmidia/clientes/<id do CRM>/posts, mas aqui ia o id do
     external_clients. A tela procurava um cliente do CRM com esse id, não
     achava, e a pessoa caía numa página vazia sem entender por quê. Agora
     traduz um id no outro antes de navegar.
     E `?post=` abre o editor DAQUELA peça, em vez de largar ela num kanban com
     dezenas de cards pra achar o título de novo na mão. */
  const irAoPost = (p: PecaExterna) => {
    const ec = p.external_client_id ? extClients.find((c) => c.id === p.external_client_id) : null;
    // Post do Meu perfil mora no Criando do perfil.
    if (ec?.id.startsWith("perfil:")) { setActiveAccount(ec.id.slice(7)); navigate("/app/criando"); return; }
    // Post da conta do cliente mora no Kanban do cliente, não no Cria Post.
    if (ec?.crm_client_id && ec.id.startsWith("crm:")) navigate(`/socialmidia/clientes/${ec.crm_client_id}/kanban-cliente`);
    else if (ec?.crm_client_id) navigate(`/socialmidia/clientes/${ec.crm_client_id}/posts?post=${p.id}`);
    else navigate("/socialmidia/criapost"); // sem cliente no CRM: o quadro geral, nunca clique morto
  };
  const abrirPeca = (p: PecaExterna) => (p.material ? setMaterialAberto(p.id) : setCardAberto(p));

  const linhaPeca = (p: PecaExterna, extra?: React.ReactNode) => (
    <button key={p.id} type="button" onClick={() => abrirPeca(p)}
      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors">
      <span className="min-w-0 flex-1">
        <span className="block font-display font-bold text-[0.875rem] leading-tight truncate">{p.title || "Sem título"}</span>
        <span className="flex items-center gap-2 mt-1 flex-wrap">
          {p.external_client_id && clientes[p.external_client_id] && (
            <span className="text-[0.71875rem] font-body font-semibold text-foreground/85">{clientes[p.external_client_id]}</span>
          )}
          <ChipTipo p={p} />
          {p.urgente && p.producao_status !== "entregue" && (
            <span className="inline-flex items-center gap-1 text-[0.6875rem] font-extrabold px-2 py-0.5 rounded-full bg-red-600 text-white">
              <AlertCircle className="h-3 w-3" strokeWidth={3} /> Urgente
            </span>
          )}
          {p.producao_status && ETAPA[p.producao_status] && (
            <span className={cn("text-[0.6875rem] font-bold px-2 py-0.5 rounded-full", ETAPA[p.producao_status].cls)}>
              {ETAPA[p.producao_status].txt}
            </span>
          )}
          {p.producao_impedimento && p.producao_status !== "entregue" && (
            <span className="inline-flex items-center gap-1 text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 max-w-full truncate">
              <PauseCircle className="h-3 w-3 shrink-0 text-amber-700" />
              <span className="truncate">Pausado: {p.producao_impedimento}</span>
            </span>
          )}
          {p.prazo_status === "proposto" && (
            <span className="text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">aguardando aceite do prazo</span>
          )}
          {/* QUANTAS VEZES ESTA PEÇA VOLTOU (Walter, 14/09/2026). Sem este
              número, revisão vira sensação: ela lembra que "esse cliente pede
              muito ajuste" mas não tem o que mostrar numa conversa de escopo.
              A partir da terceira, o chip fica vermelho: aí não é capricho do
              cliente, é briefing que saiu errado. */}
          {(p.revisoes ?? 0) > 0 && (
            <span className={cn("text-[0.6875rem] font-bold px-2 py-0.5 rounded-full",
              (p.revisoes ?? 0) >= 3 ? "bg-red-100 text-red-700" : "bg-violet-100 text-violet-700")}>
              {p.revisoes}ª revisão
            </span>
          )}
        </span>
      </span>
      <span className="shrink-0 flex items-center gap-2">
        {extra ?? <ContagemPrazo prazo={p.prazo_producao} hoje={hoje} />}
      </span>
    </button>
  );

  return (
    <div className="space-y-5">
      {isLoading ? (
        <div className="grid place-items-center py-14"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          {/* ── 1. PRA VOCÊ REVISAR: entregas esperando ela levar pro cliente ── */}
          {praRevisar.length > 0 && (
            <section>
              <BotaoSecao aberta={secoesAbertas.revisar} onToggle={() => alternar("revisar")} className="text-green-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> Pra você revisar ({praRevisar.length})
              </BotaoSecao>
              {secoesAbertas.revisar && (<>
              <Card className="rounded-2xl border-green-200 bg-green-50/40 overflow-hidden divide-y divide-green-100">
                {/* Linha + ações (Walter, 29/09/2026: "não tem onde eu dar
                    check que tá ok ou pedir ajuste"). As ações ficam FORA do
                    botão da linha: botão dentro de botão é HTML inválido e o
                    clique vazava pra abrir o card. */}
                {praRevisar.map((p) => (
                  <div key={p.id}>
                    {linhaPeca(p, pedidos[p.id]
                      ? <span className="text-[0.6875rem] font-bold text-orange-800 bg-orange-100 rounded-full px-2.5 py-1">cliente pediu ajuste</span>
                      : <span className="text-[0.6875rem] font-bold text-green-700 bg-green-100 rounded-full px-2.5 py-1">
                        {/* entregue_em é gravado na transição de status. `updated_at`
                            mudava a cada edição e mostrava a data errada aqui. */}
                        entregue {p.entregue_em ? new Date(p.entregue_em).toLocaleDateString("pt-BR") : ""}
                      </span>)}
                    {/* Material revisa dentro do card dele (Tá ok / Pedir ajuste). */}
                    {!p.material && <div className="px-4 pb-3 -mt-1">
                      <AcoesDeRevisao postId={p.id} nomeParceiro={nomeParceiro.get(p.assignee_id)?.nome} compacto
                        pedidoCliente={pedidos[p.id] ?? null} onEuResolvo={() => euResolvo(p)} onAbrirPost={() => irAoPost(p)} />
                    </div>}
                  </div>
                ))}
              </Card>
              <p className="text-[0.6875rem] font-body text-muted-foreground mt-1.5 px-0.5">
                Abra a peça pra ver o material. <b>Tá ok</b> manda pra "Aguardando cliente"; <b>Pedir ajuste</b> devolve pro parceiro com o motivo.
                Quando é o cliente que pediu ajuste, o parceiro só fica sabendo se você <b>mandar pra ele</b>.
              </p>
                </>)}
          </section>
          )}

          {/* ── 2. PRAZOS PRA RESPONDER: contrapropostas do parceiro ── */}
          {prazosPraResponder.length > 0 && (
            <section>
              <BotaoSecao aberta={secoesAbertas.prazos} onToggle={() => alternar("prazos")} className="text-blue-800">
                <AlertTriangle className="h-3.5 w-3.5" /> Prazos pra responder ({prazosPraResponder.length})
              </BotaoSecao>
              {secoesAbertas.prazos && (<>
              <Card className="rounded-2xl border-blue-200 bg-blue-50/40 overflow-hidden divide-y divide-blue-100">
                {prazosPraResponder.map((p) => linhaPeca(p,
                  <span className="flex items-center gap-2">
                    <span className="text-[0.71875rem] font-body text-blue-900">
                      {nomeParceiro.get(p.assignee_id)?.nome.split(" ")[0] ?? "Parceiro"} sugeriu <b>{dataBR(p.prazo_sugerido)}</b>
                    </span>
                    <Button size="sm" className="rounded-xl h-8" disabled={resolver.isPending}
                      onClick={(e) => { e.stopPropagation(); resolver.mutate({ postId: p.id, dataAceita: p.prazo_sugerido! }); }}>
                      <Check className="h-3.5 w-3.5 mr-1" /> Aceitar
                    </Button>
                  </span>))}
              </Card>
              <p className="text-[0.6875rem] font-body text-muted-foreground mt-1.5 px-0.5">
                Prefere outra data? Abra o post e reenvie pelo "Enviar para" com o novo prazo.
              </p>
                </>)}
          </section>
          )}

          {/* ── 2b. ENTREGUE SEM CACHÊ COMBINADO ── */}
          {semCache.length > 0 && (
            <section>
              {/* Setinha de recolher (Walter, 01/12/2026: "conseguir minimizar
                  aqui"). Recolhida, fica o título com o número, que segue
                  atualizando; a escolha fica guardada no aparelho. */}
              <BotaoSecao aberta={secoesAbertas.semCache} onToggle={() => alternar("semCache")} className="text-amber-800">
                <Wallet className="h-3.5 w-3.5" /> Entregas sem cachê combinado ({semCache.length})
              </BotaoSecao>
              {secoesAbertas.semCache && (<>
              <Card className="rounded-2xl border-amber-200 bg-amber-50/50 overflow-hidden divide-y divide-amber-100">
                {/* DOIS BOTÕES DE VERDADE (Walter, 27/11/2026: "tá zoado assim").
                    "definir valor" e "sem cachê" pareciam duas etiquetas iguais e
                    nenhum tinha cara de botão. Agora: Definir valor abre a peça
                    (cor de ação), Sem cachê tira do aviso. No celular os dois
                    descem pra baixo do título. */}
                {semCache.map((p) => (
                  <div key={p.id} className="flex flex-col sm:flex-row sm:items-center gap-2 pb-3 sm:pb-0 sm:pr-3 hover:bg-muted/40 transition-colors">
                    <div className="min-w-0 flex-1 [&>button:hover]:bg-transparent">
                      {linhaPeca(p, <span />)}
                    </div>
                    <div className="flex items-center gap-2 px-4 sm:px-0 shrink-0">
                      <button type="button" onClick={() => abrirPeca(p)}
                        className="inline-flex items-center gap-1.5 h-8 rounded-full bg-amber-600 px-3 text-[0.75rem] font-body font-bold text-white hover:bg-amber-700">
                        <Wallet className="h-3.5 w-3.5" /> Definir valor
                      </button>
                      <button type="button" onClick={() => marcarSemCache(p)}
                        title="Combinado sem cobrança: tira do aviso"
                        className="inline-flex items-center gap-1.5 h-8 rounded-full border border-border bg-card px-3 text-[0.75rem] font-body font-bold text-foreground/80 hover:text-foreground hover:border-foreground/40">
                        <Ban className="h-3.5 w-3.5" /> Sem cachê
                      </button>
                    </div>
                  </div>
                ))}
              </Card>
              <p className="text-[0.6875rem] font-body text-muted-foreground mt-1.5 px-0.5">
                Enquanto o valor estiver em branco, a peça não entra no seu Caixa nem no "a receber" do parceiro.
                Clique na peça e preencha o "Cachê desta peça" no card: salva só o valor, sem mexer na entrega nem no prazo.
                Combinou que não tem cobrança? Toque em "Sem cachê".
              </p>
                </>)}
          </section>
          )}

          {/* ── 3. NA MÃO DE CADA PARCEIRO: quadro por cliente ou lista ── */}
          <section>
            <BotaoSecao aberta={secoesAbertas.producao} onToggle={() => alternar("producao")} className="text-muted-foreground">
              <Users className="h-3.5 w-3.5" /> Produção com parceiros
            </BotaoSecao>

            {secoesAbertas.producao && (<>
            {/* BARRA ÚNICA DE FERRAMENTAS (Walter e Gabriela, 01/12/2026: "dá pra
                dar uma reorganizada visual"). À esquerda o agrupamento e quem
                (Todos ou um parceiro, com a carga e as atrasadas); à direita a
                visão e o relatório por período. Antes eram quatro linhas soltas. */}
            <div className="mb-3 flex flex-col gap-2 rounded-[20px] border border-[var(--borda-criador)] bg-card p-2 lg:flex-row lg:items-center">
              <div className="flex min-w-0 flex-1 flex-col gap-2 xl:flex-row xl:items-center xl:gap-4">
                {/* Duas linhas com rótulo e jeitos diferentes (Walter e Gabriela,
                    02/12/2026: pareciam um grupo só). Agrupar é um seletor de
                    dois lados; Parceiros são pílulas com a cor de cada um. */}
                {visao === "quadro" && (
                  <div className="flex shrink-0 items-center gap-2 text-[0.75rem] font-body">
                    <span className="font-bold text-muted-foreground">Agrupar por:</span>
                    <div className="inline-flex rounded-full bg-muted p-0.5" role="radiogroup" aria-label="Agrupar por">
                      {(["etapa", "cliente"] as const).map((v) => (
                        <button key={v} type="button" role="radio" aria-checked={agrupar === v} onClick={() => trocarAgrupar(v)}
                          className={cn("rounded-full px-3 py-1 font-bold transition-colors",
                            agrupar === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                          {v === "etapa" ? "Etapa" : quemParceiro.length === 1 ? "Cliente (um parceiro)" : "Cliente"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-[0.75rem] font-body font-bold text-muted-foreground">Parceiros:</span>
                  <div className="flex min-w-0 gap-1.5 overflow-x-auto scrollbar-none">
                    {[{ member_id: "todos", nome: "Todos", role: "" }, ...parceiros].map((pc) => {
                      const todos = pc.member_id === "todos";
                      const ativa = todos ? quemParceiro.length === 0 : quemParceiro.includes(pc.member_id);
                      const lista = pecas.filter((p) => p.producao_status !== "entregue" && (todos || p.assignee_id === pc.member_id));
                      const atrasadas = lista.filter((p) => p.prazo_producao && diasAte(p.prazo_producao, hoje) < 0).length;
                      const cor = todos ? "#EA4918" : corDoParceiro(parceiros, pc.member_id);
                      return (
                        <button key={pc.member_id} type="button" aria-pressed={ativa}
                          onClick={() => (todos ? setQuemParceiro([]) : alternarParceiro(pc.member_id))}
                          title={todos ? "Peças de todos os parceiros" : `${pc.nome} · ${ROTULO_PAPEL[pc.role] ?? pc.role} (toque pra somar ou tirar)`}
                          className={cn("shrink-0 inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-0.5 text-[0.75rem] font-body font-bold transition-colors",
                            ativa ? "text-foreground" : "border-[var(--borda-criador)] bg-background text-muted-foreground hover:text-foreground")}
                          style={ativa ? { borderColor: cor, backgroundColor: `${cor}1f` } : undefined}>
                          {!todos && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cor }} />}
                          {ativa && !todos && <Check className="h-3 w-3" />}
                          {todos ? "Todos" : pc.nome.split(" ")[0]}
                          <span className="tabular-nums opacity-70">{lista.length}</span>
                          {atrasadas > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[0.6875rem] text-white">{atrasadas} atrasada{atrasadas === 1 ? "" : "s"}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <div className="inline-flex rounded-full bg-background p-0.5">
                  {([["quadro", KanbanSquare, "Quadro"], ["lista", List, "Lista"], ["calendario", CalendarDays, "Calendário"]] as const).map(([v, Icone, rotulo]) => (
                    <button key={v} type="button" onClick={() => trocarVisao(v)}
                      className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.71875rem] font-body font-bold transition-colors",
                        visao === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                      <Icone className="h-3.5 w-3.5" /> {rotulo}
                    </button>
                  ))}
                </div>
                {acoesTopo}
              </div>
            </div>
            {visao === "calendario" ? (
              /* O calendario geral, ja no modo Com parceiros e sem o botao de
                 sair dele: entrega e postagem de cada peca, por parceiro. */
              <ManagerCalendar somenteParceiros compacto />
            ) : visao === "quadro" ? (
              <div className="space-y-2.5">
                {agrupar === "etapa" ? (
                  <QuadroDeProducao
                    parceiros={parceiros}
                    pecas={pecas}
                    extClients={extClients as ExternalClient[]}
                    hoje={hoje}
                    abrirPeca={abrirPeca}
                    nomeParceiro={nomeParceiro}
                    naoLidas={naoLidas}
                    cachePorPeca={cachePorPeca}
                    quem={quemParceiro}
                  />
                ) : (
                  <QuadroDoParceiro
                    parceiros={parceiros}
                    pecas={pecas}
                    extClients={extClients as ExternalClient[]}
                    hoje={hoje}
                    abrirPeca={abrirPeca}
                    nomeParceiro={nomeParceiro}
                    cachePorPeca={cachePorPeca}
                    quem={quemParceiro}
                  />
                )}
              </div>
            ) : porParceiro.length === 0 && praRevisar.length === 0 ? (
              <Card className="p-10 rounded-2xl border-dashed text-center">
                <Users className="h-7 w-7 mx-auto text-muted-foreground mb-2.5" />
                <p className="text-sm font-body font-medium text-foreground">Nada com parceiros agora</p>
                <p className="text-xs text-muted-foreground font-body mt-1 max-w-md mx-auto">
                  Delegue um post pelo botão <b>Enviar para</b> dentro do editor: ele aparece aqui com a
                  etapa e a contagem do prazo, e o parceiro recebe o aviso na hora.
                </p>
              </Card>
            ) : (
              <div className="space-y-5">
                {porParceiro.filter(([id]) => quemParceiro.length === 0 || quemParceiro.includes(id)).map(([assigneeId, lista]) => {
                  const quem = nomeParceiro.get(assigneeId);
                  const atrasadas = lista.filter((p) => p.prazo_producao && diasAte(p.prazo_producao, hoje) < 0).length;
                  return (
                    <div key={assigneeId}>
                      <p className="flex items-center gap-2 mb-2 px-0.5">
                        <span className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-400 to-violet-700 text-white grid place-items-center text-[0.6875rem] font-bold">
                          {(quem?.nome ?? "P").charAt(0).toUpperCase()}
                        </span>
                        <span className="font-display font-bold text-[0.875rem]">{quem?.nome ?? "Parceiro"}</span>
                        <span className="text-[0.6875rem] font-body text-muted-foreground">
                          {quem ? (ROTULO_PAPEL[quem.role] ?? quem.role) : ""} · {lista.length} na mão
                        </span>
                        {atrasadas > 0 && (
                          <span className="text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                            {atrasadas} atrasada{atrasadas === 1 ? "" : "s"}
                          </span>
                        )}
                      </p>
                      <Card className="rounded-2xl border-border overflow-hidden divide-y divide-border">
                        {lista.map((p) => linhaPeca(p))}
                      </Card>
                    </div>
                  );
                })}
              </div>
            )}
            </>)}
          </section>

          {/* ── 4. CACHÊS: o que você deve aos parceiros (nasce ao entregar) ── */}
          {cachesPorParceiro.size > 0 && (
            <section>
              <p className="flex items-center gap-2 mb-2 px-0.5">
                <button type="button" onClick={() => alternar("caches")} aria-expanded={secoesAbertas.caches}
                  aria-label={secoesAbertas.caches ? "Recolher Cachês dos parceiros" : "Abrir Cachês dos parceiros"}
                  className="-ml-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
                  <ChevronDown className={cn("h-4 w-4 transition-transform", !secoesAbertas.caches && "-rotate-90")} />
                </button>
                <Wallet className="h-4 w-4 text-green-700" />
                <span className="font-display font-bold text-[0.875rem]">Cachês dos parceiros</span>
                {totalCachePendente > 0 && (
                  <span className="text-[0.6875rem] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{brl(totalCachePendente)} a pagar</span>
                )}
                {totalCacheProducao > 0 && (
                  <span className="text-[0.6875rem] font-body text-muted-foreground">+ {brl(totalCacheProducao)} em produção</span>
                )}
              </p>
              {secoesAbertas.caches && (<>
              <Card className="rounded-2xl border-border overflow-hidden divide-y divide-border">
                {[...cachesPorParceiro.entries()].map(([id, a]) => {
                  const quem = nomeParceiro.get(id) ?? (nomePelaDescricao.has(id) ? { nome: nomePelaDescricao.get(id)!, role: "" } : undefined);
                  return (
                    <button key={id} type="button" onClick={() => setFechamentoDe(id)}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors">
                      <span className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-400 to-violet-700 text-white grid place-items-center text-[0.6875rem] font-bold shrink-0">
                        {(quem?.nome ?? "P").charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display font-bold text-[0.84375rem] leading-tight truncate">{quem?.nome ?? "Parceiro"}</span>
                        <span className="block text-[0.6875rem] font-body text-muted-foreground">
                          {a.qtd > 0 ? `${a.qtd} entrega${a.qtd > 1 ? "s" : ""} a pagar` : "Nada a pagar"}
                          {a.qtdProducao > 0 && ` · ${a.qtdProducao} em produção (${brl(a.emProducao)})`}
                          {" · "}{brl(a.pago)} já pago
                        </span>
                      </span>
                      {/* Forte: o que já foi feito e falta pagar. Claro, ao lado:
                          o total contando o que ainda está em produção. */}
                      <span className="shrink-0 text-right leading-tight">
                        <span className={cn("block text-[0.84375rem] font-display font-extrabold", a.pendente > 0 ? "text-amber-800" : "text-green-700")}>
                          {a.pendente > 0 ? brl(a.pendente) : a.emProducao > 0 ? brl(0) : "ok"}
                        </span>
                        {a.emProducao > 0 && (
                          <span className="block text-[0.6875rem] font-body text-muted-foreground" title="Já feito a pagar + o que ainda está em produção">
                            de {brl(a.pendente + a.emProducao)} no total
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </Card>
              <p className="text-[0.6875rem] font-body text-muted-foreground px-0.5 mt-1.5">
                Toque no parceiro pra ver o fechamento dele, baixar a lista e marcar como pago. Cada cachê é uma despesa no Caixa, e o parceiro confirma o recebimento na área dele.
              </p>
              <FechamentoDoParceiroDialog
                memberId={fechamentoDe}
                nomeReserva={fechamentoDe ? (nomeParceiro.get(fechamentoDe)?.nome ?? nomePelaDescricao.get(fechamentoDe) ?? null) : null}
                aoFechar={() => setFechamentoDe(null)}
              />
                </>)}
          </section>
          )}

          <p className="text-[0.6875rem] font-body text-muted-foreground px-0.5 flex items-center gap-1.5">
            <Send className="h-3 w-3" /> Clique numa peça pra abrir o card que o parceiro vê, com a conversa.
            Dentro dele, "Ir até o post" leva pro editor.
          </p>

          <MaterialAbertoDialog materialId={materialAberto} aoFechar={() => setMaterialAberto(null)} />

          <CardAbertoDialog
            postId={cardAberto?.id ?? null}
            aoFechar={() => setCardAberto(null)}
            agencia={cardAberto ? {
              nomeDoParceiro: nomeParceiro.get(cardAberto.assignee_id)?.nome ?? null,
              crmClientId: cardAberto.external_client_id
                ? (extClients.find((c) => c.id === cardAberto.external_client_id)?.crm_client_id ?? null)
                : null,
              irAoPost: () => { const p = cardAberto; setCardAberto(null); irAoPost(p); },
              euResolvo: () => { const p = cardAberto; setCardAberto(null); euResolvo(p); },
            } : undefined}
          />
        </>
      )}
    </div>
  );
}

/* LOGO DA COLUNA DO CLIENTE (Walter, 14/10/2026: "bugou ali a logo").
   O campo logo da ficha nem sempre é endereço de imagem: fichas antigas
   guardam o emoji 🏢 de marcador, e um <img src="🏢"> vira o ícone de imagem
   quebrada. E um link que morre (arquivo apagado, link assinado vencido)
   dava o mesmo ícone. Agora: só vira <img> o que é http(s), e se a imagem
   falhar ao carregar, cai na bolinha com a inicial na cor do cliente. */
function LogoDoCliente({ src, nome, cor }: { src: string | null; nome: string; cor: string | null }) {
  const [falhou, setFalhou] = useState(false);
  const url = src && /^https?:\/\//i.test(src.trim()) ? src.trim() : null;
  if (url && !falhou) {
    return (
      <img src={url} alt="" onError={() => setFalhou(true)}
        className="w-7 h-7 rounded-full object-cover shrink-0 bg-card ring-1 ring-black/5" />
    );
  }
  return (
    <span className="w-7 h-7 rounded-full shrink-0 grid place-items-center text-[0.6875rem] font-bold text-white"
      style={{ backgroundColor: cor ?? "#9ca3af" }}>
      {nome.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
