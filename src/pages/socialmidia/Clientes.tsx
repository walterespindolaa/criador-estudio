import { useMemo, useState } from "react";
import { compraPorFora } from "@/lib/nativo";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Plus, Users, Loader2, Link2, Search, Send, Download } from "lucide-react";
import { useCrmClients, useImportCriaClients, useClientLimit, useBuyClientPacks, type CrmClient } from "@/hooks/useCrm";
import { clienteInativo } from "@/lib/cliente-status";
import { nomeExibidoCliente } from "@/lib/cliente-nome";
import { useExternalClients, type ExternalClient } from "@/hooks/useCriaPost";
import { useCriaClientProfiles } from "@/hooks/useManagerClientCria";
import { useActiveAccount } from "@/contexts/AccountContext";
import { MeuPerfilCard } from "@/components/accounts/MeuPerfilCard";
import { CartaoCliente } from "@/components/accounts/CartaoCliente";
import { NovoClienteDialog } from "@/components/accounts/NovoClienteDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { FaixaModulo, AroInsta, Etiqueta } from "@/components/visual/Criador";
import { cn } from "@/lib/utils";
import { useClientesComCadeado } from "@/hooks/useParceiroPro";
import { semLimiteDeClientes } from "@/lib/parceiroPro";
import { ClienteComCadeado } from "@/components/parceiro/ClienteComCadeado";

const initial = (n?: string | null) => (n ? n.trim().charAt(0).toUpperCase() : "?");
// Situação derivada: encerramento em data FUTURA ainda conta como ativo
// (o cliente é ativo até o dia do encerramento, inclusive). Regra única
// em src/lib/cliente-status.ts.
const isInactive = (c: CrmClient) => clienteInativo(c);
// Texto legível sobre a cor do cliente (amarelo pede texto escuro).
const textOn = (hex: string) => {
  const h = hex.replace("#", "");
  if (h.length < 6) return "#ffffff";
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 165 ? "#1c1c1a" : "#ffffff";
};
const clientColor = (c: CrmClient) => (c as { color?: string | null }).color || null;

// Pílula de filtro do visual criador (01/12/2026): ativa preta, as outras brancas.
const PILULA = "h-11 md:h-10 rounded-full border px-3.5 text-[0.8125rem] font-body font-extrabold transition-colors";
// Ativa segue preta (Gabriela, 01/12/2026): é estado selecionado, igual às
// pílulas do Hoje e das abas; o preto saiu só do botão Abrir ficha do cartão.
const PILULA_ON = "border-foreground bg-foreground text-background";
const PILULA_OFF = "border-[var(--borda-criador)] bg-card text-muted-foreground hover:text-foreground";

export default function Clientes() {
  const navigate = useNavigate();
  const { data: clients = [], isLoading } = useCrmClients();
  const { clients: ext, pending, emAjuste, copyLink } = useExternalClients();
  // Mesma importação do Cria Gestão: puxa as contas Cria vinculadas pra cá,
  // sem duplicar (o hook ignora quem já tem cria_owner_id no CRM).
  const importCria = useImportCriaClients();
  const { managedAccounts, agencyOwnerId } = useActiveAccount();
  // Foto da conta CRIA do cliente sempre atual: avatar do profile → logo manual → inicial.
  const { data: criaProfiles } = useCriaClientProfiles();
  const avatarOf = (c: CrmClient) => {
    const criaAvatar = c.cria_owner_id ? criaProfiles?.[c.cria_owner_id]?.avatar_url : null;
    return criaAvatar ?? c.logo;
  };
  // Nome exibido pro gestor: apelido (display_name) > nome AO VIVO do Cria > name do CRM.
  // Mesma regra do cockpit e da agenda (src/lib/cliente-nome.ts). O apelido é só do
  // gestor; sem ele, cai no nome ao vivo do profile do cliente.
  const nameOf = (c: CrmClient) => {
    const live = c.cria_owner_id ? criaProfiles?.[c.cria_owner_id]?.name?.trim() : null;
    return nomeExibidoCliente(c, live) || null;
  };

  const [filter, setFilter] = useState<"todos" | "cria" | "link">("todos");
  // Filtro Ativos/Inativos: clicar de novo no chip selecionado limpa o filtro.
  // COMEÇA EM "Ativos" e LEMBRA a escolha. Quem já encerrou contrato reaparecia
  // na vitrine toda vez que a tela abria, e a lista virava um cemitério.
  const [statusF, setStatusF] = useState<"" | "ativos" | "inativos">(() => {
    try {
      const salvo = localStorage.getItem("clientes:status");
      if (salvo === "" || salvo === "ativos" || salvo === "inativos") return salvo;
    } catch { /* navegador sem storage: cai no padrão */ }
    return "ativos";
  });
  const mudarStatus = (v: "" | "ativos" | "inativos") => {
    setStatusF(v);
    try { localStorage.setItem("clientes:status", v); } catch { /* sem storage, sem drama */ }
  };
  const [q, setQ] = useState("");
  const [onlyPend, setOnlyPend] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  // Carteira: teto atual e compra de pacotes (+10 clientes por R$19,90/mês).
  const { data: lim } = useClientLimit();
  const buyPacks = useBuyClientPacks();
  const [packOpen, setPackOpen] = useState(false);
  const [packs, setPacks] = useState(1);
  /* PARCEIRO PRO (Walter, 31/12/2026). Pro tem carteira sem limite: o banco
     devolve um teto enorme e a tela escreve "sem limite" em vez do número.
     Quem saiu do Pro com clientes a mais vê os excedentes com cadeado. */
  const semLimite = semLimiteDeClientes(lim?.teto);
  const comCadeado = useClientesComCadeado(agencyOwnerId);
  const [cadeadoDe, setCadeadoDe] = useState<string | null>(null);
  const carteiraCheia = !!lim && !semLimite && lim.usados >= lim.teto;
  // Quantos pacotes PAGOS a pessoa teria ao todo se comprar o que está no stepper.
  // No app de loja não se vende pacote (ver compraPorFora): só avisa.
  const abrirAmpliar = () => {
    if (!compraPorFora()) { toast.info("Sua carteira de clientes está cheia."); return; }
    setPacks(1); setPackOpen(true);
  };

  // "aguardando" por cliente central: soma dos posts pendentes do external vinculado.
  const pendingByCrm = useMemo(() => {
    const m: Record<string, number> = {};
    ext.forEach((e) => { if (e.crm_client_id && pending[e.id]) m[e.crm_client_id] = (m[e.crm_client_id] ?? 0) + pending[e.id]; });
    return m;
  }, [ext, pending]);
  // Quantos desses são AJUSTE pedido (esperam a social mídia, não o cliente).
  const ajusteByCrm = useMemo(() => {
    const m: Record<string, number> = {};
    ext.forEach((e) => { if (e.crm_client_id && emAjuste[e.id]) m[e.crm_client_id] = (m[e.crm_client_id] ?? 0) + emAjuste[e.id]; });
    return m;
  }, [ext, emAjuste]);

  // Cliente externo (Cria Post) vinculado a cada cliente central: habilita o atalho do link.
  const extByCrm = useMemo(() => {
    const m: Record<string, ExternalClient> = {};
    ext.forEach((e) => { if (e.crm_client_id) m[e.crm_client_id] = e; });
    return m;
  }, [ext]);

  const shown = useMemo(() => clients.filter((c) => {
    if (filter === "cria" && !c.cria_owner_id) return false;
    if (filter === "link" && c.cria_owner_id) return false;
    if (statusF === "ativos" && isInactive(c)) return false;
    if (statusF === "inativos" && !isInactive(c)) return false;
    if (onlyPend && !((pendingByCrm[c.id] ?? 0) > 0)) return false;
    const term = q.trim().toLowerCase();
    if (term) {
      const hay = `${nameOf(c) ?? ""} ${c.instagram ?? ""} ${c.segment ?? ""}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  })
    /* QUEM PRECISA DE VOCÊ VEM PRIMEIRO (Walter, 29/12/2026, pente fino): ajuste
       pedido no topo, depois quem tem post esperando o cliente; o resto mantém a
       ordem de sempre (o sort é estável). */
    .sort((a, b) => (ajusteByCrm[b.id] ?? 0) - (ajusteByCrm[a.id] ?? 0) || Math.sign(pendingByCrm[b.id] ?? 0) - Math.sign(pendingByCrm[a.id] ?? 0)),
  [clients, filter, statusF, onlyPend, q, pendingByCrm, ajusteByCrm, criaProfiles]);
  // Lista vazia por causa de filtro ou busca não é "carteira vazia" (29/12/2026).
  const filtrando = !!q.trim() || filter !== "todos" || onlyPend || (statusF !== "" && clients.length > 0);
  const limparFiltros = () => { setQ(""); setFilter("todos"); setOnlyPend(false); mudarStatus(""); };
  // O card "Meu perfil" fica no começo da carteira, mas some quando a pessoa
  // está filtrando (busca, só link, inativos, pendências): ali ele não é resposta.
  const mostraMeuPerfil = !q.trim() && filter !== "link" && statusF !== "inativos" && !onlyPend;

  const open = (id: string) => navigate(`/socialmidia/clientes/${id}/visao-geral`);


  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="pb-24 md:pb-0">
      {/* Faixa rosa clara do visual criador (Walter, 01/12/2026, mockup aprovado). */}
      <FaixaModulo tom="rosa" claro titulo="Clientes"
        sub={<>
          Todos os seus clientes num lugar só, usem o Cria ou aprovem por link.
          {lim && (
            <button onClick={semLimite ? undefined : abrirAmpliar} title={semLimite ? "Parceiro Pro: clientes sem limite" : "Ampliar carteira"}
              className={cn("mt-3 flex w-max max-w-full flex-wrap items-center gap-1 rounded-full px-3 py-1.5 text-[0.78125rem] font-body font-extrabold transition-colors",
                carteiraCheia ? "bg-amber-500 text-white" : "bg-card text-foreground hover:brightness-95")}>
              <span>{semLimite ? `${lim.usados} ${lim.usados === 1 ? "cliente" : "clientes"} · sem limite no Pro` : `${lim.usados} de ${lim.teto} clientes na carteira`}</span>
              {!compraPorFora() || semLimite ? null : carteiraCheia ? <span>· ampliar</span> : <span className="text-primary">· +10 por R$ 19,90/mês</span>}
            </button>
          )}
        </>}>
        <Button variant="outline" onClick={() => importCria.mutate()} disabled={importCria.isPending || managedAccounts.length === 0} className="h-11 shrink-0 rounded-full border-foreground bg-card px-4 font-extrabold" title="Importar clientes do Cria">
          {importCria.isPending ? <Loader2 className="h-4 w-4 sm:mr-1.5 animate-spin" /> : <Download className="h-4 w-4 sm:mr-1.5" />}
          <span className="hidden sm:inline">Importar do Cria</span>
        </Button>
        <Button data-tour="cli-novo" onClick={() => (carteiraCheia ? abrirAmpliar() : setNewOpen(true))} className="h-11 shrink-0 rounded-full bg-primary px-5 font-extrabold text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4 sm:mr-1.5" /> <span className="hidden sm:inline">Novo cliente</span><span className="sm:hidden">Novo</span></Button>
      </FaixaModulo>

      <div className="flex items-center gap-2 mt-5 mb-3 flex-wrap">
        <label className="flex h-[46px] flex-1 min-w-[220px] max-w-md items-center gap-2 rounded-full border border-[var(--borda-criador)] bg-card px-4">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente ou @…" aria-label="Buscar cliente"
            className="w-full bg-transparent outline-none text-sm font-body placeholder:text-muted-foreground/70" />
        </label>
      </div>

      {/* Filtros em pílula: ativo preto (visual criador). */}
      <div data-tour="cli-filtros" className="flex items-center gap-2 mb-5 flex-wrap">
        {([["todos", "Todos"], ["cria", "Usam o Cria"], ["link", "Aprovam por link"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={cn(PILULA, filter === k ? PILULA_ON : PILULA_OFF)}>{l}</button>
        ))}
        <button onClick={() => setOnlyPend((v) => !v)} className={cn(PILULA, onlyPend ? "border-amber-500 bg-amber-500 text-white" : PILULA_OFF)}>Com pendências</button>
        <span className="h-4 w-px bg-border mx-0.5" aria-hidden />
        {([["ativos", "Ativos"], ["inativos", "Inativos"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => mudarStatus(statusF === k ? "" : k)} className={cn(PILULA, statusF === k ? PILULA_ON : PILULA_OFF)}>{l}</button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-44 rounded-[24px] bg-muted animate-pulse" />)}</div>
      ) : shown.length === 0 ? (
        <>
        {mostraMeuPerfil && <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3 mb-3"><MeuPerfilCard /></div>}
        {filtrando && clients.length > 0 ? (
        <div className="rounded-[24px] border border-dashed border-border bg-card/60 p-10 text-center">
          <p className="text-base font-display font-bold text-foreground">Nenhum cliente com esses filtros</p>
          <p className="text-sm text-muted-foreground font-body mt-1.5">Você tem {clients.length} {clients.length === 1 ? "cliente" : "clientes"} na carteira. Limpe a busca e os filtros pra ver todos.</p>
          <Button variant="outline" onClick={limparFiltros} className="mt-5 min-h-[44px]">Limpar filtros</Button>
        </div>
        ) : (
        <div className="rounded-[24px] border border-dashed border-border bg-card/60 p-12 text-center">
          <div className="w-16 h-16 rounded-full bg-primary/10 grid place-items-center mx-auto mb-4"><Users className="h-7 w-7 text-primary" /></div>
          <p className="text-base font-display font-bold text-foreground">Sua vitrine de clientes começa aqui</p>
          <p className="text-sm text-muted-foreground font-body mt-1.5 max-w-sm mx-auto">Crie o primeiro cliente e organize posts, aprovações, cronograma e relatório num lugar só.</p>
          <Button onClick={() => (carteiraCheia ? abrirAmpliar() : setNewOpen(true))} className="mt-5 min-h-[44px]"><Plus className="h-4 w-4 mr-1.5" /> Criar primeiro cliente</Button>
        </div>
        )}
        </>
      ) : (
        <div data-tour="cli-grid" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3">
          {mostraMeuPerfil && <MeuPerfilCard />}
          {shown.map((c) => {
            const aguardando = pendingByCrm[c.id] ?? 0;
            const ajustes = ajusteByCrm[c.id] ?? 0;
            const extc = extByCrm[c.id] ?? null;
            const inactive = isInactive(c);
            const cor = clientColor(c);                       // cor escolhida na ficha
            /* SEM COR = NEUTRO (Walter, 19/10/2026). O cartão caía num verde padrão
               e parecia cor escolhida; a agenda, pro mesmo cliente sem cor, usava o
               vermelho de "Post", e o seletor de cor aparecia vazio. Agora sem cor é
               cinza e ponto: dá pra ver na lista quem ainda não tem cor. */
            const accent = cor ?? "#9CA3AF";
            return (
              <CartaoCliente key={c.id}
                nome={nameOf(c) || ""} instagram={c.instagram ?? null} avatar={avatarOf(c) ?? null}
                cor={cor} corTexto={textOn(accent)} aguardando={aguardando} temLink={!!extc}
                status={ajustes > 0 ? `${ajustes} ${ajustes > 1 ? "ajustes" : "ajuste"} pra você` : aguardando > 0 ? `${aguardando} ${aguardando > 1 ? "posts" : "post"} com o cliente` : extc ? "Aprovações em dia" : c.segment || "Sem posts na fila"}
                usaCria={!!c.cria_owner_id} inativo={inactive}
                travado={comCadeado.has(c.id)}
                onAbrir={() => (comCadeado.has(c.id) ? setCadeadoDe(nameOf(c) || "Este cliente") : open(c.id))}
                onCopiarLink={extc ? () => void copyLink(extc.id) : undefined}
                onPosts={() => navigate(`/socialmidia/clientes/${c.id}/posts`)} />
            );
          })}
        </div>
      )}

      <Dialog open={packOpen} onOpenChange={setPackOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">Ampliar carteira de clientes</DialogTitle>
            <DialogDescription className="font-body">
              {carteiraCheia
                ? `Você está usando ${lim?.usados ?? 0} de ${lim?.teto ?? 3} clientes. Pra cadastrar mais, adicione pacotes de +10.`
                : `Sua carteira comporta ${lim?.teto ?? 3} clientes hoje. Cada pacote adiciona +10 por R$19,90/mês, sem fidelidade.`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-center gap-4 py-2">
            <Button variant="outline" size="icon" onClick={() => setPacks((v) => Math.max(1, v - 1))} disabled={packs <= 1}>−</Button>
            <div className="text-center min-w-[130px]">
              <p className="text-2xl font-display font-extrabold text-foreground">+{packs * 10} clientes</p>
              <p className="text-xs text-muted-foreground font-body">{packs} pacote(s) · R$ {(packs * 19.9).toFixed(2).replace(".", ",")}/mês</p>
            </div>
            <Button variant="outline" size="icon" onClick={() => setPacks((v) => Math.min(10, v + 1))}>+</Button>
          </div>
          <p className="text-[0.6875rem] text-muted-foreground font-body text-center -mt-1">
            O valor é somado à sua assinatura de pacotes (pró-rata). Cancela quando quiser, dentro do app.
          </p>
          <Button onClick={() => buyPacks.mutate(packs)} disabled={buyPacks.isPending} className="w-full">
            {buyPacks.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : null}
            Ampliar por R$ {(packs * 19.9).toFixed(2).replace(".", ",")}/mês
          </Button>
        </DialogContent>
      </Dialog>

      {/* Cadeado do Parceiro Pro: o toque no cliente travado explica como destravar. */}
      <Dialog open={cadeadoDe !== null} onOpenChange={(o) => { if (!o) setCadeadoDe(null); }}>
        <DialogContent className="max-w-md rounded-[22px] p-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Cliente com cadeado</DialogTitle>
            <DialogDescription>Como destravar este cliente</DialogDescription>
          </DialogHeader>
          <ClienteComCadeado nome={cadeadoDe} aoVoltar={() => setCadeadoDe(null)} />
        </DialogContent>
      </Dialog>

      {/* Cadastro novo (19/10/2026): prévia ao vivo, atalhos de material e detalhes. */}
      <NovoClienteDialog open={newOpen} onOpenChange={setNewOpen} />
    </motion.div>
  );
}
