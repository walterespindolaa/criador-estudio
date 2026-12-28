/* ═══════════════════════════════════════════════════════════════════════════
   PAINEL DE ADMIN (refeito em 28/12/2026, mockup aprovado pelo Walter:
   "quero uma pagina muito melhor e mais completa, sem bugs e de visao
   simplificada e detalhada").

   Antes eram nove abas com sub-abas, e duas delas (Piloto e Início) repetiam
   a mesma conta com números diferentes. Agora são duas vistas:
     · Simplificada: como está o Cria, o que precisa de você, quem chegou e o
       dinheiro do mês. Responde em 10 segundos.
     · Completa: seis áreas por assunto (Contas, Dinheiro, Tráfego, Produto e
       Cria IA, Saúde, Conversas). Cada tela antiga continua existindo, só
       mudou de lugar.
   A vista fica salva no aparelho. ?vista=completa&aba=dinheiro&sub=cupons abre
   direto num lugar (o sino de resposta de e-mail usa ?aba=respostas).
   ═══════════════════════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, Plus, RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { TOM, type Tom } from "@/lib/visualCriador";
import { AdminGuard } from "@/components/AdminGuard";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { UserDetailsDrawer } from "@/components/admin/UserDetailsDrawer";
import { AdminSimplificada } from "@/components/admin/AdminSimplificada";
import { AdminContasLista } from "@/components/admin/AdminContasLista";
import { AdminNovaConta, type NovaConta } from "@/components/admin/AdminNovaConta";
import { TrendBankAdminCard, StoryBankAdminCard } from "@/components/admin/AdminBancos";
import { AdminBenchmarks } from "@/components/admin/AdminBenchmarks";
import { AdminPartners } from "@/components/admin/AdminPartners";
import { AdminReferrals } from "@/components/admin/AdminReferrals";
import { AdminLogs } from "@/components/admin/AdminLogs";
import { AdminRobos } from "@/components/admin/AdminRobos";
import { AdminRecados } from "@/components/admin/AdminRecados";
import { AdminFaturamento } from "@/components/admin/AdminFaturamento";
import { AdminFeedback } from "@/components/admin/AdminFeedback";
import { AdminMotivosVolta } from "@/components/admin/AdminMotivosVolta";
import { AdminCriakut } from "@/components/admin/AdminCriakut";
import { AdminGrowth } from "@/components/admin/AdminGrowth";
import { AdminCupons } from "@/components/admin/cupons/AdminCupons";
import { AdminTrafego } from "@/components/admin/AdminTrafego";
import { AdminRespostas, useRespostasNovas } from "@/components/admin/AdminRespostas";
import { AdminFunil } from "@/components/admin/AdminFunil";
import { CartaoErros } from "@/components/admin/piloto/PilotoBlocos";
import { intervaloDo, useResumoPiloto, type PeriodoChave } from "@/components/admin/piloto/usePiloto";

type Vista = "simples" | "completa";
type Area = { valor: string; rotulo: string; tom: Tom; subs: { valor: string; rotulo: string }[] };

const AREAS: Area[] = [
  { valor: "contas", rotulo: "Contas", tom: "laranja", subs: [
    { valor: "lista", rotulo: "Todas as contas" }, { valor: "funil", rotulo: "Funil de quem chega" },
    { valor: "parceiros", rotulo: "Parceiros" }, { valor: "historico", rotulo: "Histórico de ações" },
  ] },
  { valor: "dinheiro", rotulo: "Dinheiro", tom: "verde", subs: [
    { valor: "faturamento", rotulo: "Faturamento do Stripe" }, { valor: "cupons", rotulo: "Cupons e parceiros" },
    { valor: "comissoes", rotulo: "Comissões" },
  ] },
  { valor: "trafego", rotulo: "Tráfego", tom: "azul", subs: [] },
  { valor: "produto", rotulo: "Produto e Cria IA", tom: "rosa", subs: [
    { valor: "uso", rotulo: "Uso do app" }, { valor: "ia", rotulo: "Custo da IA" },
    { valor: "criakut", rotulo: "Criakut" }, { valor: "bancos", rotulo: "Bancos" },
  ] },
  { valor: "saude", rotulo: "Saúde", tom: "amarelo", subs: [
    { valor: "erros", rotulo: "Erros" }, { valor: "robos", rotulo: "Robôs" },
  ] },
  { valor: "conversas", rotulo: "Conversas", tom: "lilas", subs: [
    { valor: "respostas", rotulo: "Respostas de e-mail" }, { valor: "travou", rotulo: "O que travou" },
    { valor: "feedback", rotulo: "Feedback" }, { valor: "recados", rotulo: "Recados" },
  ] },
];
// Nomes das abas antigas, pra link salvo continuar abrindo no lugar certo.
const ABA_ANTIGA: Record<string, [string, string?]> = {
  piloto: ["", undefined], inicio: ["", undefined], uso: ["produto", "uso"], rede: ["conversas", "recados"],
  respostas: ["conversas", "respostas"], cupons: ["dinheiro", "cupons"],
};

const CHAVE_VISTA = "cria-admin-vista";
const PERIODOS: { valor: PeriodoChave; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Hoje" }, { valor: "7d", rotulo: "7 dias" }, { valor: "30d", rotulo: "30 dias" },
];

function lerUrl() {
  try {
    const q = new URLSearchParams(window.location.search);
    let aba = q.get("aba") ?? "";
    let sub = q.get("sub") ?? "";
    if (ABA_ANTIGA[aba]) { const [a, s] = ABA_ANTIGA[aba]; aba = a; sub = sub || s || ""; }
    const area = AREAS.find((x) => x.valor === aba);
    const vistaUrl = q.get("vista");
    const vista: Vista | null = vistaUrl === "completa" || area ? "completa" : vistaUrl === "simples" ? "simples" : null;
    return { vista, area: area?.valor ?? null, sub: area?.subs.some((s) => s.valor === sub) ? sub : null };
  } catch { return { vista: null, area: null, sub: null }; }
}

function Pilula({ ativo, onClick, children, tom }: { ativo: boolean; onClick: () => void; children: ReactNode; tom?: Tom }) {
  const estilo = ativo && tom ? { background: TOM[tom].forte, color: TOM[tom].sobre, borderColor: TOM[tom].forte } : undefined;
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo} style={estilo}
      className={cn("shrink-0 whitespace-nowrap rounded-full border px-3.5 min-h-[36px] text-[0.84375rem] font-body font-bold transition-colors",
        ativo ? (tom ? "" : "bg-foreground text-background border-foreground") : "border-border bg-card text-foreground/80 hover:text-foreground")}>
      {children}
    </button>
  );
}

function ErrosDoApp() {
  const intervalo = useMemo(() => intervaloDo("30d"), []);
  const { data, isLoading } = useResumoPiloto(intervalo);
  if (isLoading || !data) return <p className="text-sm text-muted-foreground py-8 text-center">Lendo os erros...</p>;
  return <CartaoErros resumo={data} />;
}

const AdminInner = () => {
  const inicio = useMemo(lerUrl, []);
  const [vista, setVistaState] = useState<Vista>(() => {
    if (inicio.vista) return inicio.vista;
    try { return (localStorage.getItem(CHAVE_VISTA) as Vista) === "completa" ? "completa" : "simples"; } catch { return "simples"; }
  });
  const [area, setArea] = useState(inicio.area ?? "contas");
  // Sub-aba lembrada por área: voltar pra uma área devolve onde a pessoa estava.
  const [subs, setSubs] = useState<Record<string, string>>(() => {
    const base = Object.fromEntries(AREAS.map((a) => [a.valor, a.subs[0]?.valor ?? ""]));
    if (inicio.area && inicio.sub) base[inicio.area] = inicio.sub;
    return base;
  });
  const [periodo, setPeriodo] = useState<PeriodoChave>("7d");
  const [contaAberta, setContaAberta] = useState<string | null>(null);
  const [novaConta, setNovaConta] = useState<NovaConta>(null);
  const [atualizadoEm, setAtualizadoEm] = useState(() => new Date());
  const qc = useQueryClient();
  const { data: respostasNovas = 0 } = useRespostasNovas();

  const setVista = (v: Vista) => {
    setVistaState(v);
    try { localStorage.setItem(CHAVE_VISTA, v); } catch { /* aba anônima: só não lembra */ }
  };
  const irPara = (a: string, s?: string) => {
    setVista("completa");
    setArea(a);
    if (s) setSubs((x) => ({ ...x, [a]: s }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // A URL acompanha onde a pessoa está, pra dar pra mandar o link.
  useEffect(() => {
    const q = new URLSearchParams();
    q.set("vista", vista);
    if (vista === "completa") { q.set("aba", area); if (subs[area]) q.set("sub", subs[area]); }
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${q.toString()}`);
  }, [vista, area, subs]);

  const atualizar = () => {
    void qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0] ?? "").startsWith("admin") || q.queryKey[0] === "piloto-resumo" });
    setAtualizadoEm(new Date());
  };

  const areaAtual = AREAS.find((a) => a.valor === area) ?? AREAS[0];
  const sub = subs[areaAtual.valor];

  return (
    <div className="pb-24 md:pb-6 space-y-4">
      {/* Topo: a chave das vistas e as ações. O nome da tela não se repete aqui. */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Vista do painel" className="inline-flex rounded-full bg-muted p-1">
          {(["simples", "completa"] as Vista[]).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={vista === v} onClick={() => setVista(v)}
              className={cn("rounded-full px-4 min-h-[34px] text-[0.84375rem] font-body font-extrabold transition-colors",
                vista === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {v === "simples" ? "Simplificada" : "Completa"}
            </button>
          ))}
        </div>
        {vista === "simples" && (
          <div className="flex gap-1.5 order-3 w-full sm:order-none sm:w-auto">
            {PERIODOS.map((p) => <Pilula key={p.valor} ativo={periodo === p.valor} onClick={() => setPeriodo(p.valor)}>{p.rotulo}</Pilula>)}
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={atualizar} title="Atualizar os números"
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 min-h-[36px] text-[0.75rem] font-body text-muted-foreground hover:text-foreground">
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">atualizado às {atualizadoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="inline-flex items-center gap-1.5 rounded-full bg-[#EA4918] text-white px-3.5 min-h-[36px] text-[0.84375rem] font-body font-extrabold hover:bg-[#C93A0F]">
                <Plus className="h-4 w-4" />Nova conta<ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem onClick={() => setNovaConta("criador")}>Criador de conteúdo</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setNovaConta("social")}>Social mídia ou parceiro</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {vista === "simples" ? (
        <AdminSimplificada periodo={periodo} aoAbrirConta={setContaAberta} irPara={irPara} />
      ) : (
        <div className="space-y-4">
          <nav aria-label="Áreas do painel" className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex-wrap">
            {AREAS.map((a) => (
              <Pilula key={a.valor} ativo={area === a.valor} tom={a.tom} onClick={() => setArea(a.valor)}>
                {a.rotulo}
                {a.valor === "conversas" && respostasNovas > 0 && (
                  <span className="ml-1.5 rounded-full bg-[#EA4918] px-1.5 text-[0.6875rem] text-white">{respostasNovas}</span>
                )}
              </Pilula>
            ))}
          </nav>
          {areaAtual.subs.length > 0 && (
            <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-4 overflow-x-auto border-b border-border [scrollbar-width:none]">
              {areaAtual.subs.map((s) => (
                <button key={s.valor} type="button" onClick={() => setSubs((x) => ({ ...x, [areaAtual.valor]: s.valor }))}
                  aria-current={sub === s.valor ? "page" : undefined}
                  className={cn("shrink-0 whitespace-nowrap border-b-2 pb-2 pt-1 text-[0.84375rem] font-body font-bold transition-colors",
                    sub === s.valor ? "text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
                  style={sub === s.valor ? { borderColor: TOM[areaAtual.tom].forte } : undefined}>
                  {s.rotulo}
                </button>
              ))}
            </div>
          )}

          <div className="min-w-0">
            {area === "contas" && (
              sub === "funil" ? <AdminFunil aoAbrirConta={setContaAberta} />
              : sub === "parceiros" ? <AdminPartners />
              : sub === "historico" ? <AdminLogs />
              : <AdminContasLista aoAbrirConta={setContaAberta} />
            )}
            {area === "dinheiro" && (
              sub === "cupons" ? <AdminCupons /> : sub === "comissoes" ? <AdminReferrals /> : <AdminFaturamento />
            )}
            {area === "trafego" && <AdminTrafego />}
            {area === "produto" && (
              sub === "ia" ? <AdminBenchmarks />
              : sub === "criakut" ? <AdminCriakut />
              : sub === "bancos" ? <div><TrendBankAdminCard /><StoryBankAdminCard /></div>
              : <AdminGrowth />
            )}
            {area === "saude" && (sub === "robos" ? <AdminRobos /> : <ErrosDoApp />)}
            {area === "conversas" && (
              sub === "travou" ? <AdminMotivosVolta />
              : sub === "feedback" ? <AdminFeedback />
              : sub === "recados" ? <AdminRecados />
              : <AdminRespostas aoAbrirConta={setContaAberta} />
            )}
          </div>
        </div>
      )}

      <AdminNovaConta abrir={novaConta} aoFechar={() => setNovaConta(null)} />
      <UserDetailsDrawer open={!!contaAberta} onOpenChange={(o) => !o && setContaAberta(null)} userId={contaAberta} />
    </div>
  );
};

const Admin = () => (
  <AdminGuard>
    <AdminInner />
  </AdminGuard>
);

export default Admin;
