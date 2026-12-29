import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { RotateCcw, ChevronRight, CalendarRange, Link2, Users, Package, Inbox, CheckCircle2, ExternalLink, Copy } from "lucide-react";
import { ManagerSectionTitle } from "@/components/accounts/ManagerSectionTitle";
import { AcoesDeRevisao } from "@/components/accounts/RevisaoDaEntrega";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useAuth } from "@/contexts/AuthContext";
import { useAllExternalPosts, useExternalClients, useExternalPostCovers } from "@/hooks/useCriaPost";
import { useCronogramas } from "@/hooks/useCronograma";
import { useManagerApprovalItems } from "@/hooks/useApprovals";
import { useManagerPendingMaterials } from "@/hooks/useClientMaterials";
import { useCrmClients } from "@/hooks/useCrm";
import { clienteInativo } from "@/lib/cliente-status";
import { useEntregasPraRevisar, type PecaDaEquipe } from "@/hooks/useEntregasPraRevisar";
import { useAssumirRevisao } from "@/hooks/useParceiro";
import { getThumbnailUrl } from "@/lib/driveMedia";
import { FORMAT_LABELS } from "@/lib/constants";
import { FORMAT_CHIP_SOFT_CLASS, formatColorVars } from "@/lib/format-colors";
import { brlReais } from "@/lib/money";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/* ═══════════════════════════════════════════════════════════════════════════
   APROVAÇÕES NUM LUGAR SÓ (Walter, 29/11/2026; plano do Cria completo, fase 3,
   mockup aprovado: https://claude.ai/artifact/BCaCRHdA1ka6mRwiRzTqiP)

   A revisão das entregas da equipe morava só em Equipe > Produção e o Cria
   Post tinha uma segunda lista de aprovações. Agora tudo cai aqui, em duas
   abas: "Com você" (entregas da equipe, ajuste pedido pelo cliente, conteúdo
   pra revisar, material pedido) e "Com o cliente" (o que já foi e espera
   resposta, do mais parado pro mais novo). As ações da entrega são as mesmas
   do painel de Produção (AcoesDeRevisao).
   Celular: cartão por peça com botões grandes, filtros no topo. iPad e
   computador: lista de um lado e a peça aberta do outro.
   ═══════════════════════════════════════════════════════════════════════════ */

type PendType = "entrega" | "ajuste" | "conteudo" | "material" | "criapost" | "cronograma";
type Aba = "voce" | "cliente";

type PendItem = {
  key: string;
  type: PendType;
  aba: Aba;
  clientName: string;
  title: string;
  sub?: string;
  quote?: string | null;
  ts: number;
  /** Dias parado esperando o cliente (aba "Com o cliente"). */
  dias?: number;
  /** Peça da equipe: tem revisão com ações. */
  peca?: PecaDaEquipe;
  to?: string;
  onClick?: () => void;
  /** Cliente inativo: fica fora da contagem e da lista, a não ser que peça pra ver. */
  inativo?: boolean;
  /** Cliente do portal: habilita o "Copiar link" na linha (cobrar quem está parado). */
  linkDe?: string;
};

const TYPE_META: Record<PendType, { label: string; icon: typeof Link2 }> = {
  entrega: { label: "Entregas da equipe", icon: CheckCircle2 },
  ajuste: { label: "Ajuste do cliente", icon: RotateCcw },
  conteudo: { label: "Conteúdo do cliente", icon: Users },
  material: { label: "Materiais", icon: Package },
  criapost: { label: "Cria Post", icon: Link2 },
  cronograma: { label: "Cronogramas", icon: CalendarRange },
};
const ORDEM: PendType[] = ["entrega", "ajuste", "conteudo", "material", "criapost", "cronograma"];

function initial(name: string) {
  return (name ?? "?").trim().charAt(0).toUpperCase() || "?";
}
function diasDesde(iso: string | null | undefined) {
  if (!iso) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
}
function quandoEntregou(iso: string | null | undefined) {
  const d = diasDesde(iso);
  return d === 0 ? "hoje" : d === 1 ? "ontem" : `há ${d} dias`;
}
function rotuloFormato(f: string | null) {
  return f ? (FORMAT_LABELS[f] ?? f.charAt(0).toUpperCase() + f.slice(1)) : "Peça";
}

/** Capa da peça: a primeira mídia, ou um bloco na cor do formato. */
function Capa({ format, url, className }: { format: string | null; url: string | null; className?: string }) {
  if (url) return <img src={url} alt="" loading="lazy" className={cn("object-cover bg-muted", className)} />;
  return (
    <span style={formatColorVars(format)}
      className={cn("grid place-items-center text-[0.6875rem] font-body font-bold uppercase tracking-wide", FORMAT_CHIP_SOFT_CLASS, className)}>
      {rotuloFormato(format)}
    </span>
  );
}

export default function Aprovacoes() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { agencyOwnerId, setActiveAccount } = useActiveAccount();
  /* LEMBRA A ABA (Walter, 29/12/2026, pente fino): quem cobra cliente todo dia
     voltava sempre pra "Com você" e tocava de novo em "Com o cliente". */
  const [aba, setAbaEstado] = useState<Aba>(() => {
    try { return localStorage.getItem("aprovacoes:aba") === "cliente" ? "cliente" : "voce"; } catch { return "voce"; }
  });
  const setAba = (a: Aba) => { setAbaEstado(a); try { localStorage.setItem("aprovacoes:aba", a); } catch { /* sem storage, segue */ } };
  const [filter, setFilter] = useState<PendType | null>(null);
  const [selKey, setSelKey] = useState<string | null>(null);
  const assumir = useAssumirRevisao();

  // ── Fontes de dados (hooks existentes) ────────────────────────────────────
  const { clients, copyLink } = useExternalClients();
  const { data: extPosts = [], isLoading: carregandoPosts } = useAllExternalPosts();
  const { cronogramas } = useCronogramas();
  const { items: approvalItems } = useManagerApprovalItems();
  const { pending: pendingMaterials } = useManagerPendingMaterials();
  const { data: crmClients = [] } = useCrmClients();
  const { praRevisar, isLoading: carregandoEntregas } = useEntregasPraRevisar();
  // Sem isto a tela dizia "Nada esperando você" enquanto ainda buscava (29/12/2026).
  const carregando = carregandoPosts || carregandoEntregas;

  const extById = useMemo(() => {
    const m = new Map<string, { name: string; crmId: string | null; ativo: boolean }>();
    for (const c of clients) m.set(c.id, { name: c.name, crmId: c.crm_client_id, ativo: c.active !== false });
    return m;
  }, [clients]);
  /* CLIENTE INATIVO NÃO PESA NA CENTRAL (Walter, 02/12/2026: "Lorem
     Fisioterapia", já inativo, aparecia com 2 ajustes). A ficha do CRM manda
     (mesma regra de src/lib/cliente-status.ts); o portal inativo também conta.
     Nada é apagado: as pendências dele ficam atrás de um botão no fim. */
  const crmInativo = useMemo(() => new Set(crmClients.filter((c) => clienteInativo(c) || c.status === "inativo").map((c) => c.id)), [crmClients]);
  const [verInativos, setVerInativos] = useState(false);
  const crmNameById = useMemo(() => new Map(crmClients.map((c) => [c.id, c.name] as const)), [crmClients]);
  // A conta pessoal do gestor não entra na Central.
  const selfIds = useMemo(() => new Set([user?.id, agencyOwnerId].filter(Boolean) as string[]), [user?.id, agencyOwnerId]);

  const allItems: PendItem[] = useMemo(() => {
    const out: PendItem[] = [];
    const naRevisao = new Set(praRevisar.map((p) => p.id));
    // 1. Entregas da equipe (e as que o cliente pediu ajuste depois de entregues).
    for (const p of praRevisar) {
      const quem = p.parceiroNome?.split(" ")[0] ?? "A equipe";
      out.push({
        key: `en-${p.id}`, type: p.pedido ? "ajuste" : "entrega", aba: "voce",
        clientName: p.clienteNome, title: p.title || "Peça sem título",
        sub: p.pedido ? `peça de ${quem}` : `${quem} entregou ${quandoEntregou(p.entregue_em)}`,
        quote: p.pedido?.texto ?? null,
        ts: new Date(p.entregue_em ?? p.updated_at ?? 0).getTime(), peca: p, to: p.to,
        inativo: !!p.clienteCrmId && crmInativo.has(p.clienteCrmId),
      });
    }
    // 2. Cria Post por link: ajuste (com você) e pendente (com o cliente).
    for (const p of extPosts) {
      if (naRevisao.has(p.id)) continue;
      if (p.approval_status !== "pendente" && p.approval_status !== "ajuste_solicitado") continue;
      const info = extById.get(p.external_client_id);
      const crmId = info?.crmId ?? null;
      const ajuste = p.approval_status === "ajuste_solicitado";
      out.push({
        key: `cp-${p.id}`, type: ajuste ? "ajuste" : "criapost", aba: ajuste ? "voce" : "cliente",
        clientName: info?.name ?? "Cliente", title: p.title || "Post sem título",
        sub: ajuste ? "o cliente pediu alteração" : "Cria Post",
        quote: ajuste ? p.last_comment ?? null : null,
        ts: new Date(p.approval_updated_at ?? p.created_at).getTime(),
        dias: ajuste ? undefined : diasDesde(p.approval_updated_at ?? p.created_at),
        to: crmId ? `/socialmidia/clientes/${crmId}/posts?post=${p.id}` : "/socialmidia/criapost",
        inativo: info ? (!info.ativo || (!!crmId && crmInativo.has(crmId))) : false,
        linkDe: ajuste ? undefined : p.external_client_id,
      });
    }
    // 3. Cronogramas aguardando o cliente.
    for (const c of cronogramas) {
      if (c.status !== "enviado") continue;
      out.push({
        key: `cr-${c.id}`, type: "cronograma", aba: "cliente",
        clientName: c.client_label || (c.crm_client_id ? crmNameById.get(c.crm_client_id) : null) || "Cliente",
        title: c.title || "Cronograma", sub: "Cronograma",
        ts: new Date(c.created_at).getTime(), dias: diasDesde(c.created_at),
        to: c.crm_client_id ? `/socialmidia/clientes/${c.crm_client_id}/cronograma` : "/socialmidia/clientes",
        inativo: !!c.crm_client_id && crmInativo.has(c.crm_client_id),
      });
    }
    // 4. Conteúdo das contas gerenciadas, pra revisar.
    for (const it of approvalItems) {
      if (selfIds.has(it.owner_id)) continue;
      out.push({
        key: `co-${it.post_id}`, type: "conteudo", aba: "voce",
        clientName: it.client_name ?? "Cliente", title: it.title || "Conteúdo",
        sub: it.approval_status === "ajuste_solicitado" ? "em ajuste" : "pra você revisar",
        ts: new Date(it.approval_updated_at ?? 0).getTime(),
        onClick: () => { setActiveAccount(it.owner_id); navigate("/app/aprovacao"); },
      });
    }
    // 5. Materiais pedidos pelo cliente.
    for (const m of pendingMaterials) {
      const ajusteCliente = m.cliente_resposta?.acao === "ajuste";
      out.push({
        key: `ma-${m.id}`, type: "material", aba: "voce",
        clientName: (m.crm_client_id ? crmNameById.get(m.crm_client_id) : null) ?? "Cliente",
        title: m.title || "Material",
        sub: ajusteCliente ? "o cliente pediu ajuste no link de pedidos" : `pedido ${quandoEntregou(m.created_at)}`,
        quote: ajusteCliente ? m.cliente_resposta?.texto ?? null : null,
        ts: new Date(ajusteCliente ? m.cliente_resposta!.em : m.created_at).getTime(),
        to: m.crm_client_id ? `/socialmidia/clientes/${m.crm_client_id}/materiais` : "/socialmidia/clientes",
        inativo: !!m.crm_client_id && crmInativo.has(m.crm_client_id),
      });
    }
    // Com você: por tipo (equipe primeiro), depois o mais antigo. Com o cliente: o mais parado primeiro.
    return out.sort((a, b) => a.aba === "voce" && b.aba === "voce"
      ? ORDEM.indexOf(a.type) - ORDEM.indexOf(b.type) || a.ts - b.ts
      : a.ts - b.ts);
  }, [praRevisar, extPosts, extById, cronogramas, crmNameById, approvalItems, selfIds, pendingMaterials, setActiveAccount, navigate, crmInativo]);

  const qtdInativos = allItems.filter((i) => i.inativo).length;
  const ativos = verInativos ? allItems : allItems.filter((i) => !i.inativo);
  const daAba = ativos.filter((i) => i.aba === aba);
  const totalVoce = ativos.filter((i) => i.aba === "voce").length;
  const totalCliente = ativos.length - totalVoce;
  const tipos = ORDEM.filter((t) => daAba.some((i) => i.type === t));
  const filtroValido = filter && tipos.includes(filter) ? filter : null;
  const visible = filtroValido ? daAba.filter((i) => i.type === filtroValido) : daAba;

  // Capas das peças (uma consulta só pra todas).
  const pecaIds = visible.filter((i) => i.peca).map((i) => i.peca!.id);
  const { data: capas } = useExternalPostCovers(pecaIds);
  const capaDe = (id: string) => { const m = capas?.get(id); return m ? getThumbnailUrl(m as never, 480) : null; };

  // Peça aberta no painel da direita (iPad e computador): a escolhida ou a primeira.
  const selecionada = visible.find((i) => i.key === selKey && i.peca) ?? visible.find((i) => i.peca) ?? null;

  const abrir = (it: PendItem) => { if (it.onClick) it.onClick(); else if (it.to) navigate(it.to); };
  const euResolvo = (p: PecaDaEquipe) => assumir.mutate(p.id, {
    onSuccess: () => toast.success("Ficou com você. A peça saiu da revisão.", { action: { label: "Abrir o post", onClick: () => navigate(p.to) } }),
  });
  const acoes = (p: PecaDaEquipe, grande: boolean) => (
    <AcoesDeRevisao postId={p.id} nomeParceiro={p.parceiroNome} compacto={grande} grande={grande}
      pedidoCliente={p.pedido} onAbrirPost={() => navigate(p.to)} onEuResolvo={() => euResolvo(p)} />
  );

  const tag = (it: PendItem) => it.dias !== undefined ? (
    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-bold tabular-nums",
      it.dias >= 5 ? "bg-destructive/12 text-destructive" : "bg-muted text-foreground")}>
      {it.dias === 0 ? "hoje" : it.dias === 1 ? "1 dia" : `${it.dias} dias`}
    </span>
  ) : null;

  /* Linha simples (item que abre outra tela). `naLista` = computador, onde a
     peça abre no painel ao lado; no celular não existe painel, então a peça abre
     o post (29/12/2026: tocar numa peça em grupo misto não fazia nada).
     "Copiar link" (29/12/2026, pente fino): cobrar o cliente parado sem entrar
     na ficha dele. Padrão do Trello e do Linear: a ação do dia fica na linha. */
  const linha = (it: PendItem, sel = false, naLista = false) => (
    <div key={it.key}
      className={cn("flex min-h-[64px] w-full items-center border-b border-border transition-colors last:border-b-0 hover:bg-muted/40",
        sel && "bg-primary/10 shadow-[inset_3px_0_0_hsl(var(--primary))]")}>
      <button type="button" onClick={() => (it.peca && naLista ? setSelKey(it.key) : abrir(it))}
        className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left">
        {it.peca
          ? <Capa format={it.peca.format} url={capaDe(it.peca.id)} className="h-12 w-10 shrink-0 rounded-lg" />
          : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted text-sm font-display font-bold text-primary">{initial(it.clientName)}</span>}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.875rem] font-body font-bold text-foreground">{it.title}</span>
          <span className="block truncate text-[0.75rem] font-body text-muted-foreground">
            <b className="font-bold text-foreground">{it.clientName}</b>{it.sub ? ` · ${it.sub}` : ""}
          </span>
          {it.quote && <span className="mt-0.5 block truncate text-[0.75rem] font-body italic text-muted-foreground">"{it.quote}"</span>}
        </span>
        {tag(it)}
        {!(it.peca && naLista) && !it.linkDe && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
      </button>
      {it.linkDe && (
        <button type="button" onClick={() => void copyLink(it.linkDe!)} aria-label={`Copiar o link de aprovação de ${it.clientName}`} title="Copiar o link de aprovação"
          className="mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
          <Copy className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  // Agrupa por tipo, na ordem fixa, pros títulos de seção.
  const grupos = ORDEM.map((t) => ({ t, itens: visible.filter((i) => i.type === t) })).filter((g) => g.itens.length > 0);
  const temPecas = visible.some((i) => i.peca);

  return (
    <div>
      <ManagerSectionTitle t="Aprovações" s="Tudo que espera você ou o cliente, num lugar só." />

      {/* Duas abas: o que depende de você e o que depende do cliente.
          Visual criador (01/12/2026): trilho branco com a aba ativa preta. */}
      <div data-tour="aprov-cards" className="flex gap-1 rounded-full border border-[var(--borda-criador)] bg-card p-1 md:inline-flex">
        {([["voce", "Com você", totalVoce], ["cliente", "Com o cliente", totalCliente]] as const).map(([id, label, n]) => (
          <button key={id} type="button" onClick={() => { setAba(id); setFilter(null); }} aria-pressed={aba === id}
            className={cn("h-11 flex-1 rounded-full px-4 text-[0.875rem] font-body font-extrabold transition-colors md:h-10 md:flex-none",
              aba === id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
            {label} · {n}
          </button>
        ))}
      </div>

      {/* Filtros por tipo: rolam de lado no celular. */}
      <div data-tour="aprov-filtros" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-0.5 md:mx-0 md:flex-wrap md:px-0">
        {([null, ...tipos] as (PendType | null)[]).map((t) => {
          const n = t ? daAba.filter((i) => i.type === t).length : daAba.length;
          const on = filtroValido === t;
          return (
            <button key={t ?? "todos"} type="button" onClick={() => setFilter(t)} aria-pressed={on}
              className={cn("inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[0.8125rem] font-body font-bold transition-colors md:h-9",
                on ? "border-foreground bg-foreground text-background" : "border-[var(--borda-criador)] bg-card text-muted-foreground hover:text-foreground")}>
              {t ? TYPE_META[t].label : "Tudo"} <span className={on ? "text-background" : "text-foreground"}>{n}</span>
            </button>
          );
        })}
      </div>

      {carregando && visible.length === 0 ? (
        <div data-tour="aprov-lista" className="mt-4 space-y-2.5" aria-busy="true" aria-label="Carregando as aprovações">
          {[0, 1, 2].map((i) => <div key={i} className="h-[72px] animate-pulse rounded-[22px] bg-muted" />)}
        </div>
      ) : visible.length === 0 ? (
        <div data-tour="aprov-lista" className="mt-4 rounded-2xl border border-dashed border-border bg-card/40 p-10 text-center">
          <Inbox className="mx-auto mb-3 h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm font-body font-medium text-foreground">
            {aba === "voce" ? "Nada esperando você" : "Nada esperando o cliente"}
          </p>
          <p className="mt-1 text-xs font-body text-muted-foreground">Assim que algo precisar de aprovação, aparece nesta lista.</p>
          {aba === "voce" && (
            <Button variant="outline" size="sm" className="mt-4 min-h-[44px]" onClick={() => navigate("/socialmidia/clientes")}>
              Ir pros clientes e montar um post
            </Button>
          )}
        </div>
      ) : (
        <div data-tour="aprov-lista">
          {/* ── CELULAR: cartão por peça, ações grandes ── */}
          <div className="md:hidden">
            {grupos.map((g) => (
              <section key={g.t}>
                <p className="mb-2 mt-5 px-0.5 text-[0.8125rem] font-display font-extrabold uppercase tracking-wider text-muted-foreground">
                  {TYPE_META[g.t].label} <span className="font-body text-[0.6875rem] normal-case tracking-normal">{g.itens.length}</span>
                </p>
                {/* POR ITEM, NÃO PELO PRIMEIRO DO GRUPO (29/12/2026, pente fino): "Ajuste
                    do cliente" mistura peça da equipe com post por link. Decidir pelo
                    primeiro quebrava a tela (it.peca vazio) ou deixava a peça sem ação. */}
                {g.itens.some((it) => it.peca) && (
                  <div className="space-y-2.5">
                    {g.itens.filter((it) => it.peca).map((it) => (
                      <div key={it.key} className="rounded-[22px] border border-border bg-card p-3">
                        <button type="button" onClick={() => abrir(it)} className="flex w-full gap-3 text-left">
                          <Capa format={it.peca!.format} url={capaDe(it.peca!.id)} className="h-20 w-16 shrink-0 rounded-xl" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[0.9375rem] font-body font-bold leading-tight text-foreground">{it.title}</span>
                            <span className="mt-1 block text-[0.78125rem] font-body text-muted-foreground">
                              <b className="font-bold text-foreground">{it.clientName}</b> · {it.sub}
                            </span>
                          </span>
                        </button>
                        <div className="mt-3">{acoes(it.peca!, true)}</div>
                      </div>
                    ))}
                  </div>
                )}
                {g.itens.some((it) => !it.peca) && (
                  <div className={cn("cartao-criador", g.itens.some((it) => it.peca) && "mt-2.5")}>{g.itens.filter((it) => !it.peca).map((it) => linha(it))}</div>
                )}
              </section>
            ))}
          </div>

          {/* ── IPAD E COMPUTADOR: lista de um lado, peça aberta do outro ── */}
          {/* iPad em pé (768 a 1023): lista mais estreita pra sobrar espaço pra
              peça aberta ao lado (Walter, 29/11/2026, plano do app, fase 4). */}
          <div className={cn("mt-4 hidden md:grid md:gap-4 lg:gap-5", temPecas && "md:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] md:items-start")}>
            <div>
              {grupos.map((g) => (
                <section key={g.t}>
                  <p className="mb-2 mt-1 px-0.5 text-[0.78125rem] font-display font-extrabold uppercase tracking-wider text-muted-foreground first:mt-0">
                    {TYPE_META[g.t].label} <span className="font-body text-[0.6875rem] normal-case tracking-normal">{g.itens.length}</span>
                  </p>
                  <div className="cartao-criador mb-4">
                    {g.itens.map((it) => linha(it, it.key === selecionada?.key, true))}
                  </div>
                </section>
              ))}
            </div>
            {temPecas && selecionada?.peca && (
              <section className="cartao-criador sticky top-4 flex flex-col gap-4 p-5 xl:grid xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)] xl:gap-5">
                <Capa format={selecionada.peca.format} url={capaDe(selecionada.peca.id)} className="aspect-[4/5] max-h-[420px] w-full rounded-2xl" />
                <div className="flex min-w-0 flex-col gap-3">
                  <div>
                    <p className="text-[0.78125rem] font-body text-muted-foreground">
                      <b className="text-foreground">{selecionada.clientName}</b> · {rotuloFormato(selecionada.peca.format)}
                      {selecionada.peca.scheduled_date ? ` · sai ${selecionada.peca.scheduled_date.slice(8, 10)}/${selecionada.peca.scheduled_date.slice(5, 7)}` : ""}
                    </p>
                    <h2 className="mt-1 text-[1.375rem] font-display font-extrabold leading-tight text-foreground">{selecionada.title}</h2>
                    <p className="mt-1 text-[0.8125rem] font-body text-muted-foreground">
                      {selecionada.sub}
                      {selecionada.peca.revisoes ? ` · ${selecionada.peca.revisoes + 1}ª versão` : ""}
                      {selecionada.peca.cache_parceiro ? ` · cachê ${brlReais(Number(selecionada.peca.cache_parceiro))}` : ""}
                    </p>
                  </div>
                  {acoes(selecionada.peca, false)}
                  <button type="button" onClick={() => navigate(selecionada.peca!.to)}
                    className="inline-flex items-center gap-1.5 self-start text-[0.8125rem] font-body font-bold text-primary hover:underline">
                    <ExternalLink className="h-3.5 w-3.5" /> Abrir o post completo
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {qtdInativos > 0 && (
        <button type="button" onClick={() => setVerInativos((v) => !v)}
          className="mt-5 w-full rounded-2xl border border-dashed border-border px-4 py-3 text-left text-[0.8125rem] font-body text-muted-foreground hover:text-foreground">
          {verInativos
            ? `Esconder as ${qtdInativos} pendência${qtdInativos === 1 ? "" : "s"} de clientes inativos`
            : `${qtdInativos} pendência${qtdInativos === 1 ? "" : "s"} de clientes inativos fora da lista · ver`}
        </button>
      )}
    </div>
  );
}
