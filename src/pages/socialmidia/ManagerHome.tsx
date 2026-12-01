import { useRef, useState } from "react";
import { nomeExibidoCliente } from "@/lib/cliente-nome";
import { useCriaClientProfiles } from "@/hooks/useManagerClientCria";
import { useNavigate, Link } from "react-router-dom";
import { Camera, ArrowRight, Ticket, Settings, Users, Sparkles, Check, Gift, Wallet, Send, CalendarDays, Eye, EyeOff, Heart, Clock, RotateCcw, ChevronRight, ChevronDown } from "lucide-react";
import { useOperationSignals, type HealthLevel } from "@/hooks/useOperationSignals";
import { OrganicBlobs } from "@/components/brand/OrganicBlobs";
import { CRIA_HEX, type CriaColor } from "@/lib/moduleTheme";
import { formatBRL } from "@/lib/money";
import { useManagerApprovalOverview } from "@/hooks/useApprovals";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { usePartner } from "@/hooks/usePartner";
import { useModules } from "@/hooks/useModules";
import { supabase } from "@/integrations/supabase/client";
import { validateUpload } from "@/lib/upload-validation";
import { ImageCropModal } from "@/components/shared/ImageCropModal";
import { CopyButton } from "@/components/shared/CopyButton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useManagerOutlet, MODULE_ICON } from "@/components/accounts/managerOutlet";
import { readLastClient } from "@/components/accounts/ClientSwitcher";
import { useCrmClients } from "@/hooks/useCrm";
import { clienteInativo } from "@/lib/cliente-status";
import { useMonthMoneyPJ } from "@/hooks/useFinance";
import { useAllExternalPosts, useExternalClients } from "@/hooks/useCriaPost";
import { FaixaModulo, CartaoCriador, BlocoNumero, Etiqueta, IconeTom, AroInsta } from "@/components/visual/Criador";
import { TOM, TOM_DO_MODULO, tomVars, type Tom } from "@/lib/visualCriador";
import { GanchoDoDia, MaisBombou, useMaisBombou } from "@/components/accounts/InicioCriadorExtras";
import { MonthOverviewPanel } from "@/components/accounts/MonthOverviewPanel";
import ParceiroHome from "@/pages/socialmidia/ParceiroHome";
import { HojeOperacao } from "@/components/accounts/HojeOperacao";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useMyTeamPermissions } from "@/hooks/useTeam";
import { CompartilharSemana } from "@/components/accounts/CompartilharSemana";
import { useCaptures } from "@/hooks/useAgenda";
import { cn } from "@/lib/utils";
import { useCrmTasks } from "@/hooks/useCrm";
import { hojeBR, parseDateOnly } from "@/lib/date-br";
import { FORMAT_LABELS } from "@/lib/constants";
import { CartaoQuantoSobra } from "@/components/accounts/QuantoSobra";
import { cumprirPromessa, promessaPendente } from "@/lib/promessaAnuncio";

function initial(name?: string | null) { return name ? name.trim().charAt(0).toUpperCase() : "?"; }
// O ícone de cada módulo vem de MODULE_ICON (fonte única, no ManagerLayout),
// casado pelo CÓDIGO DO CATÁLOGO (m.code). Assim o card da home usa o MESMO
// ícone do menu lateral. Fallback: Sparkles pra qualquer código novo/desconhecido.
const HEALTH_HEX: Record<HealthLevel, string> = { g: "#01A652", y: "#e0a500", r: "#d64545" };
function greeting(name?: string | null) {
  const first = (name ?? "").trim().split(/\s+/)[0] || "social media";
  const h = new Date().getHours();
  const part = h >= 5 && h < 12 ? "Bom dia" : h >= 12 && h < 18 ? "Boa tarde" : "Boa noite";
  return `${part}, ${first}!`;
}

export default function ManagerHome() {
  // Parceiro puro (designer/editor sem operação própria) tem a própria home:
  // a desta tela é a da social mídia e pra ele só mostrava zeros.
  const { parceiroPuro } = useManagerOutlet();
  const { actingAsTeam } = useActiveAccount();
  if (parceiroPuro) return <ParceiroHome />;
  if (actingAsTeam) return <EquipeHome />;
  return <ManagerHomeSocialMidia />;
}

/* ═══ HOME DA COLABORADORA (28/09) ═══
   Dentro da conta da agência, a home da social mídia mostrava os módulos da
   conta DELA e números da operação que ela nem tem permissão de ler (0
   clientes, faturamento). Aqui ela vê só onde está e o que foi liberado. */
const AREAS_EQUIPE: Array<{ code: string; nome: string; desc: string; to: string; icon: typeof Send; cor: CriaColor }> = [
  { code: "agenda", nome: "Agenda de criação", desc: "Captações, reuniões e tarefas da semana", to: "/socialmidia/agenda", icon: CalendarDays, cor: "amarelo" },
  { code: "cria_post", nome: "Cria Post", desc: "Posts e aprovação dos clientes", to: "/socialmidia/criapost", icon: Send, cor: "laranja" },
  { code: "cria_gestao", nome: "Cria Gestão", desc: "Clientes, tarefas e pipeline", to: "/socialmidia/criacrm", icon: Users, cor: "rosa" },
  { code: "hub_cria", nome: "Cria Radar", desc: "Pesquisa de concorrentes e pautas", to: "/socialmidia/hubcria", icon: Sparkles, cor: "verde" },
  { code: "cria_caixa", nome: "Cria Caixa", desc: "Financeiro da operação", to: "/socialmidia/criacaixa", icon: Wallet, cor: "azul" },
  { code: "cria_captacao", nome: "Cria Captação", desc: "Painel de captações", to: "/socialmidia/captacao", icon: Camera, cor: "lilas" },
];

function EquipeHome() {
  const navigate = useNavigate();
  const { profile } = useProfile();
  const { teamAccounts, activeAccountId, agencyOwnerId, setActiveAccount } = useActiveAccount();
  const { data: perms, isLoading } = useMyTeamPermissions(agencyOwnerId);
  const agencia = teamAccounts.find((t) => t.owner_id === activeAccountId)?.name ?? "agência";
  const areas = AREAS_EQUIPE.filter((a) => perms?.has(a.code));
  return (
    <div>
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 sm:p-7 mb-6">
        <OrganicBlobs color="laranja" />
        <div className="relative">
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-foreground tracking-tight">{greeting(profile?.name)}</h1>
          <p className="text-sm text-[0.9375rem] leading-relaxed text-muted-foreground font-body mt-1.5">
            Você está na equipe da <strong className="text-foreground">{agencia}</strong>. Aqui aparece só o que foi liberado pra você.
          </p>
          <button type="button" onClick={() => setActiveAccount(null)}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-body font-semibold text-primary hover:underline">
            <RotateCcw className="h-3.5 w-3.5" /> Voltar pra minha conta
          </button>
        </div>
      </section>

      <h2 className="text-sm font-display font-semibold text-muted-foreground uppercase tracking-wider mb-3">Liberado pra você</h2>
      {isLoading ? null : areas.length === 0 ? (
        <p className="text-sm font-body text-muted-foreground border border-dashed border-border rounded-2xl py-8 px-4 text-center">
          Nenhuma área liberada ainda. Peça pra quem te convidou liberar em Equipe.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {areas.map((a) => {
            const cor = CRIA_HEX[a.cor] ?? CRIA_HEX.laranja;
            const Icon = a.icon;
            return (
              <button key={a.code} type="button" onClick={() => navigate(a.to)}
                className="text-left bg-card border border-border rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
                style={{ borderLeftWidth: 3, borderLeftColor: cor }}>
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${cor}1f`, color: cor }}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display font-bold text-foreground text-sm leading-tight">{a.nome}</span>
                    <span className="block text-xs text-muted-foreground font-body mt-0.5 truncate">{a.desc}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ManagerHomeSocialMidia() {
  const navigate = useNavigate();
  // Nome exibido: MESMA regra da página Clientes (apelido > nome ao vivo do
  // Cria > name do CRM). Antes a home usava o name cru e divergia.
  const { data: criaProfiles } = useCriaClientProfiles();
  const nomeDe = (c: { display_name?: string | null; name?: string | null; cria_owner_id?: string | null }) =>
    nomeExibidoCliente(c, c.cria_owner_id ? criaProfiles?.[c.cria_owner_id]?.name ?? null : null);
  const { user } = useAuth();
  const { profile, updateProfile } = useProfile();
  const { partner, isPartner } = usePartner();
  const { modules } = useModules();
  const { openModule, openSettings } = useManagerOutlet();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rawImageSrc, setRawImageSrc] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  // Modo privacidade: um olho oculta TODOS os números dos cards (útil pra gravar
  // tela ou mostrar pra alguém sem expor faturamento/pendências).
  // Persistido em localStorage pra lembrar a última escolha após F5. Default visível.
  const [masked, setMasked] = useState<boolean>(() => {
    try { return localStorage.getItem("home_kpis_hidden") === "1"; } catch { return false; }
  });
  const toggleMasked = () => setMasked((v) => {
    const n = !v;
    try { localStorage.setItem("home_kpis_hidden", n ? "1" : "0"); } catch { /* segue */ }
    return n;
  });
  // Faixa "Seus clientes" recolhível (mesmo padrão da Agenda). Default aberto;
  // o estado fica no localStorage pra persistir entre sessões.
  const [clientesOpen, setClientesOpen] = useState<boolean>(() => {
    try { const v = localStorage.getItem("home_clientes_open"); return v === null ? true : v === "1"; } catch { return true; }
  });
  const toggleClientes = () => setClientesOpen((v) => {
    const n = !v;
    try { localStorage.setItem("home_clientes_open", n ? "1" : "0"); } catch { /* segue */ }
    return n;
  });
  const hasAgency = (profile?.seat_limit ?? 0) > 0;

  // Atalho "Continuar em {cliente}": retoma o último cliente visitado no hub.
  // Só aparece se o cliente ainda existe (valida contra o cadastro central).
  const { data: crmClients = [] } = useCrmClients();
  const last = readLastClient();
  const lastClient = last ? crmClients.find((c) => c.id === last.id) ?? null : null;

  // O resumo do dia. Antes a frase prometia um resumo e nada aparecia.
  // Ativo DE VERDADE: encerramento agendado pro futuro ainda conta como ativo
  // (a data manda, ver src/lib/cliente-status.ts); pausado segue fora da conta.
  const ativos = crmClients.filter((c) => !clienteInativo(c) && (c.status ?? "ativo") !== "pausado").length;
  // Dinheiro do mês: MESMA conta da Visão geral do Cria Caixa (receitaDoMesPJ).
  // Antes o card somava só o MRR puro (monthly_value da carteira) e ignorava a
  // receita AVULSA (freelance/lançamento sem cliente), então não batia com o
  // Caixa. Agora mostramos a "previsão do mês" (mensalidades + avulsos), que
  // cruza com o Caixa e faz o freelance aparecer aqui na hora que é lançado.
  const money = useMonthMoneyPJ();
  const { overview } = useManagerApprovalOverview();
  const pendentes = overview.reduce((s, r) => s + (r.pendentes ?? 0), 0);
  // Motor de sinais: alimenta o feed "Sua operação hoje" e a saúde dos clientes.
  const { signals, health, counts } = useOperationSignals();

  // Módulos: só os ativos viram card. Pacotes extras / add-ons (ex.: "Cria Radar
  // · Pacote Extra", code hub_extra) NÃO são módulo próprio é só compra de uso
  // a mais. Filtramos de vez, então nunca viram card nem upsell duplicado.
  const isAddon = (m: { code: string; name: string }) =>
    m.code === "hub_extra" || m.code.endsWith("_extra") || /pacote\s+extra/i.test(m.name);
  const catalogMods = modules.filter((m) => !isAddon(m));
  const activeMods = catalogMods.filter((m) => m.status === "active" || m.status === "past_due");
  const upsellMods = catalogMods.filter((m) =>
    m.status !== "active" && m.status !== "past_due" && !m.coming_soon &&
    !activeMods.some((a) => m.name.startsWith(a.name)),
  );
  // Clientes do CRM (todos, não só os que usam o Cria), pro grid da home.
  // Situação DERIVADA: encerramento no passado já sai da home; futuro segue ativo.
  const clientesHome = crmClients.filter((c) => !clienteInativo(c)).slice(0, 6);
  // Saúde por cliente (do motor de sinais): a bolinha + o texto de status entram
  // dentro do card de cada cliente, sem faixa separada. Fail-safe: se não houver
  // sinal, o cliente aparece sem status.
  const healthByClient = new Map(health.map((h) => [h.clientId, h]));

  // Aprovações recentes de TODOS os clientes do gestor (Cria Post por link), não
  // só da conta que conectou o CRIA. Agrega os posts externos pendentes / em
  // ajuste / aprovados, do mais recente pro mais antigo.
  const { data: allExtPosts = [] } = useAllExternalPosts();
  const { clients: extClients } = useExternalClients();
  const extClientById = new Map(extClients.map((e) => [e.id, e]));
  const APPROVAL_META: Record<string, { label: string; tom: Tom; icon: typeof Clock }> = {
    pendente: { label: "Aguardando", tom: "amarelo", icon: Clock },
    ajuste_solicitado: { label: "Em ajuste", tom: "laranja", icon: RotateCcw },
    aprovado: { label: "Aprovado", tom: "verde", icon: Check },
  };
  const recentApprovals = allExtPosts
    .filter((p) => p.approval_status === "pendente" || p.approval_status === "ajuste_solicitado" || p.approval_status === "aprovado")
    .sort((a, b) =>
      new Date(b.approval_updated_at ?? b.created_at).getTime() - new Date(a.approval_updated_at ?? a.created_at).getTime())
    .slice(0, 5);

  // "Compartilhar minha semana": posts aprovados de segunda até hoje e em quantos
  // clientes. Só números; a imagem nunca leva nome de cliente.
  const semana = (() => {
    const hoje = parseDateOnly(hojeBR());
    const seg = new Date(hoje); seg.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
    const feitos = allExtPosts.filter((p) => p.approval_status === "aprovado" && !!p.approval_updated_at && new Date(p.approval_updated_at) >= seg);
    const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    const periodo = seg.getMonth() === hoje.getMonth()
      ? (seg.getDate() === hoje.getDate() ? `${hoje.getDate()} de ${MES[hoje.getMonth()]}` : `${seg.getDate()} a ${hoje.getDate()} de ${MES[hoje.getMonth()]}`)
      : `${seg.getDate()} de ${MES[seg.getMonth()]} a ${hoje.getDate()} de ${MES[hoje.getMonth()]}`;
    return { aprovados: feitos.length, clientes: new Set(feitos.map((p) => p.external_client_id)).size, periodo };
  })();

  // "Sua semana" (Walter, 11/11/2026; mockup aprovado): de segunda a sexta, o que
  // tem em cada dia (posts com data, captações e tarefas), sem sair do Início.
  // É atalho: tocar no dia abre a Agenda. Itens concluídos ou cancelados ficam fora.
  const { data: capturasSemana = [] } = useCaptures();
  const { data: tarefasSemana = [] } = useCrmTasks();
  const diasDaSemana = (() => {
    const hojeIso = hojeBR();
    const hoje = parseDateOnly(hojeIso);
    const seg = new Date(hoje); seg.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const ROT = ["Seg", "Ter", "Qua", "Qui", "Sex"];
    return ROT.map((rot, i) => {
      const d = new Date(seg); d.setDate(seg.getDate() + i);
      const dia = iso(d);
      const itens: { cor: string; texto: string }[] = [];
      for (const p of allExtPosts) {
        if (p.scheduled_date !== dia || p.approval_status === "postado") continue;
        const cli = p.external_client_id ? extClientById.get(p.external_client_id) : undefined;
        // Formato com o nome de exibição ("Reels", "Carrossel"), não a chave em minúscula.
        const fmt = p.format ? (FORMAT_LABELS[p.format] ?? (p.format.charAt(0).toUpperCase() + p.format.slice(1))) : "Post";
        itens.push({ cor: cli?.color || "#EB4918", texto: [fmt, cli?.name].filter(Boolean).join(" · ") });
      }
      for (const c of capturasSemana) {
        if (c.capture_date !== dia || c.status !== "agendada") continue;
        itens.push({ cor: "#00A652", texto: ["Gravação", c.capture_time?.slice(0, 5), c.client_name].filter(Boolean).join(" · ") });
      }
      for (const t of tarefasSemana) {
        if (t.due_date !== dia || t.status === "concluida") continue;
        itens.push({ cor: t.color || "#0061EE", texto: [t.due_time?.slice(0, 5), t.title].filter(Boolean).join(" ") });
      }
      return { rot, num: d.getDate(), dia, hoje: dia === hojeIso, itens };
    });
  })();

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    const v = validateUpload(file, "managerAvatar");
    if (!v.ok) { toast.error(v.reason); return; }
    const reader = new FileReader();
    reader.onload = () => { setRawImageSrc(reader.result as string); setCropOpen(true); };
    reader.readAsDataURL(file);
  };
  const handleAvatarCropped = async (blob: Blob) => {
    if (!user) return;
    try {
      const path = `${user.id}/avatar.jpg`;
      const { error } = await supabase.storage.from("avatars").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
      await updateProfile.mutateAsync({ avatar_url: `${urlData.publicUrl}?t=${Date.now()}` });
      toast.success("Foto atualizada!");
    } catch { toast.error("Erro ao enviar a foto."); }
    finally { setCropOpen(false); setRawImageSrc(null); }
  };

  // VISUAL CRIADOR (Walter, 01/12/2026, mockup aprovado): números do Início em
  // blocos de cor cheia; o 4º bloco (Agenda) passa a mostrar quantos itens a
  // semana tem, contados da própria "Sua semana" abaixo, e segue abrindo a Agenda.
  const itensDaSemana = diasDaSemana.reduce((s, d) => s + d.itens.length, 0);
  const periodoSemana = (() => {
    const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    const a = parseDateOnly(diasDaSemana[0].dia); const b = parseDateOnly(diasDaSemana[4].dia);
    return a.getMonth() === b.getMonth() ? `${a.getDate()} a ${b.getDate()} de ${MES[b.getMonth()]}` : `${a.getDate()} de ${MES[a.getMonth()]} a ${b.getDate()} de ${MES[b.getMonth()]}`;
  })();
  const dataHoje = (() => {
    const s = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    return s.replace("-feira", "");
  })();
  const temHoje = signals.length > 0;
  // O que mais bombou na carteira (30 dias): sem Instagram conectado, some.
  const { data: bombou = [] } = useMaisBombou();
  const numeros = (
    <div data-tour="gh-numeros" className="relative">
      {/* Olho único: oculta TODOS os números dos cards de uma vez. */}
      <button type="button" onClick={toggleMasked}
        className="absolute -top-7 right-0 flex items-center gap-1.5 text-[0.6875rem] font-body font-semibold text-muted-foreground hover:text-foreground transition-colors"
        aria-label={masked ? "Mostrar números" : "Ocultar números"}>
        {masked ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        {masked ? "Mostrar" : "Ocultar"}
      </button>
      <div className={cn("grid grid-cols-2 gap-3", !temHoje && "lg:grid-cols-4")}>
        <BlocoNumero forte tom="rosa" valor={masked ? "••••" : String(ativos)} rotulo={ativos === 1 ? "cliente ativo" : "clientes ativos"} to="/socialmidia/clientes" />
        <BlocoNumero forte tom="azul" valor={masked ? "••••" : formatBRL(money.previstoBruto)} rotulo="previsto neste mês" to="/socialmidia/criacaixa/empresa/visao" />
        <BlocoNumero forte tom="amarelo" valor={masked ? "••••" : String(pendentes)} rotulo={pendentes === 1 ? "post esperando o cliente" : "posts esperando o cliente"} to="/socialmidia/aprovacoes" />
        <BlocoNumero forte tom="verde" valor={masked ? "••••" : String(itensDaSemana)} rotulo={<>na sua semana · Agenda</>} to="/socialmidia/agenda" />
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {/* ═══ PAINEL DE ABERTURA ═══
          Era saudação + "Aqui está o resumo do seu dia" e nenhum resumo aparecia.
          Agora o resumo existe de verdade. Visual criador (01/12/2026): faixa rosa
          com bolas de cor, foto com o aro dos stories e o adesivo do urgente. */}
      <FaixaModulo
        tom="rosa"
        claro
        eyebrow={dataHoje}
        titulo={greeting(profile?.name)}
        antes={
          <>
            <button type="button" onClick={() => fileInputRef.current?.click()}
              className="relative shrink-0 transition-transform hover:scale-[1.02]" aria-label="Trocar foto">
              <AroInsta ativo tamanho={72}>
                {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  : <span className="text-[1.75rem] text-primary">{initial(profile?.name)}</span>}
              </AroInsta>
              <span className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full border-2 border-background bg-primary shadow-sm"><Camera className="h-3.5 w-3.5 text-primary-foreground" /></span>
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarSelect} />
          </>
        }
        sub={
          counts.total > 0
            ? <><strong>{counts.total}</strong> {counts.total === 1 ? "coisa precisa" : "coisas precisam"} de você hoje{counts.red > 0 ? <>, <span className="whitespace-nowrap font-bold text-red-700 dark:text-red-400">{counts.red} urgente{counts.red > 1 ? "s" : ""}</span></> : null}. Comece pelo topo da lista.</>
            : ativos > 0
              ? <>Tudo em dia. Bom momento pra adiantar a semana.</>
              : <>Bora colocar a sua operação de pé. Comece cadastrando o primeiro cliente.</>
        }
      >
        {counts.red > 0 && (
          <span className="hidden -rotate-[4deg] rounded-[14px] bg-[#0A0A0A] px-3.5 py-2 font-display text-[0.9375rem] font-extrabold text-[#FFCF03] sm:inline-block">
            {counts.red} urgente{counts.red > 1 ? "s" : ""}
          </span>
        )}
        {lastClient && (
          <button type="button" onClick={() => navigate(`/socialmidia/clientes/${lastClient.id}/visao-geral`)}
            className="flex w-full min-h-[48px] items-center justify-between gap-3 rounded-full bg-card py-2 pl-2 pr-4 text-left text-foreground shadow-[0_8px_20px_-12px_rgba(140,42,92,.45)] transition-transform hover:-translate-y-0.5 sm:w-auto sm:justify-start">
            <AroInsta ativo tamanho={34}>
              <span className="relative grid h-full w-full place-items-center text-[0.6875rem] text-primary">
                {initial(lastClient.name)}
                {lastClient.logo && <img src={lastClient.logo} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute inset-0 h-full w-full object-cover" />}
              </span>
            </AroInsta>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.625rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">Continuar de onde parou</span>
              <span className="block max-w-[180px] truncate text-[0.875rem] font-body font-extrabold">{lastClient.name}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
          </button>
        )}
        {/* A engrenagem que ficava aqui virou duplicata: agora existe uma no
            header mobile, que é onde a pessoa espera encontrar. */}
      </FaixaModulo>

      {/* ═══ CLIENTES COMO STORIES ═══ (visual criador, 01/12/2026)
          Era a grade "Seus clientes". Mesma lista, mesma saúde (aro colorido =
          tem coisa esperando você; o motivo fica embaixo do nome e no tooltip),
          mesmo selo "Usa o Cria" / "Aprova por link" e a mesma setinha de
          recolher. Rola de lado no celular. */}
      <section>
        <div className="mb-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {/* Setinha pra recolher/expandir a lista (persistido em localStorage). */}
          <button data-tour="gh-clientes-abrir" type="button" onClick={toggleClientes} className="flex items-center gap-1.5"
            aria-expanded={clientesOpen} aria-label={clientesOpen ? "Recolher clientes" : "Expandir clientes"}>
            <h2 className="font-display text-[1.25rem] font-extrabold text-foreground">Clientes</h2>
            <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${clientesOpen ? "rotate-180" : ""}`} />
          </button>
          <span className="hidden text-[0.8125rem] font-body text-muted-foreground sm:inline">aro colorido = tem coisa esperando você</span>
          <button onClick={() => navigate("/socialmidia/clientes")} className="ml-auto flex items-center gap-1 text-[0.8125rem] font-body font-extrabold text-primary hover:underline">Ver todos <ArrowRight className="h-3 w-3" /></button>
        </div>
        {clientesOpen && (
        <TooltipProvider delayDuration={120}>
          <div data-tour="gh-clientes" className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-1.5 pt-1 sm:mx-0 sm:px-0.5">
            {/* CARTEIRA VAZIA (pente fino 23/09/2026): antes a home dizia "bora
                colocar a operação de pé" e não tinha nenhum botão. Agora o card
                de "primeiro cliente" leva pro onboarding da agência, que cria o
                cliente, conecta o Instagram e mostra o que fazer depois. */}
            {clientesHome.length === 0 && (
              <button type="button" data-tour-adiar="" onClick={() => navigate("/comecar-agencia?step=2")}
                className="flex min-h-[88px] w-full items-center gap-4 rounded-[24px] border-2 border-dashed border-primary/40 bg-primary/5 p-5 text-left transition-colors hover:bg-primary/10">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Users className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-display font-bold text-foreground">Cadastrar o primeiro cliente</span>
                  <span className="block text-sm font-body text-muted-foreground">Nome e @ bastam. Em dois minutos você já manda o primeiro post pra aprovação.</span>
                </span>
                <ArrowRight className="h-5 w-5 shrink-0 text-primary" />
              </button>
            )}
            {clientesHome.map((c) => {
              const cor = (c as { color?: string | null }).color || "#0F6E56";
              const h = healthByClient.get(c.id);
              const pend = !!h && h.level !== "g";
              const nome = nomeDe(c) || c.name || "Sem nome";
              return (
                <Tooltip key={c.id}>
                  <TooltipTrigger asChild>
                    <button type="button" onClick={() => navigate(`/socialmidia/clientes/${c.id}/visao-geral`)}
                      aria-label={`${nome}${h ? `. ${h.reason}` : ""}`}
                      className="flex w-[84px] shrink-0 flex-col items-center gap-1.5 text-center">
                      <AroInsta ativo={pend} tamanho={72} className={!pend ? "!bg-[var(--borda-criador)]" : undefined}>
                        <span className="relative grid h-full w-full place-items-center text-[1.125rem] text-white" style={{ background: cor }}>
                          {initial(nome)}
                          {c.logo && <img src={c.logo} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute inset-0 h-full w-full object-cover" />}
                        </span>
                      </AroInsta>
                      <span className="w-full truncate text-[0.75rem] font-body font-bold leading-tight text-foreground">{nome}</span>
                      {h && (
                        <span className={cn("max-w-full truncate rounded-full px-2 py-0.5 text-[0.65625rem] font-body leading-tight",
                          pend ? "bg-[#0A0A0A] font-extrabold text-[#FFCF03] dark:bg-foreground dark:text-background" : "font-bold text-muted-foreground")}>{h.reason}</span>
                      )}
                      <span className={cn("text-[0.625rem] font-body font-bold", c.cria_owner_id ? "text-primary" : "text-muted-foreground")}>{c.cria_owner_id ? "Usa o Cria" : "Aprova por link"}</span>
                    </button>
                  </TooltipTrigger>
                  {h && <TooltipContent>{h.reason}</TooltipContent>}
                </Tooltip>
              );
            })}
          </div>
        </TooltipProvider>
        )}
      </section>

      {/* HOJE (Walter, 29/11/2026; mockup aprovado): a lista do dia, de todos os
          clientes. No computador divide a linha com os números (visual criador,
          01/12/2026); no celular vem antes deles. */}
      <div className={cn("grid gap-6", temHoje && "lg:grid-cols-12 lg:items-start")}>
        {temHoje && <div className="min-w-0 lg:col-span-8"><HojeOperacao signals={signals} /></div>}
        <div className={cn("flex min-w-0 flex-col gap-6", temHoje && "lg:col-span-4")}>
          {/* Gancho do dia em post-it (Walter, 01/12/2026, "Pode construir"). */}
          <GanchoDoDia />
          <div className="pt-7">{numeros}</div>
        </div>
      </div>

      {/* A CONTA DE QUANTO SOBRA (Walter, 30/11/2026): convite logo abaixo do
          "Hoje". Some quando a pessoa guarda a primeira conta ou toca em "Agora
          não". Quem veio do anúncio "chuta quanto sobra" recebe a conta aberta,
          uma vez (ver src/lib/promessaAnuncio.ts). */}
      <CartaoQuantoSobra
        userId={user?.id}
        abrirSozinho={promessaPendente(user) === "conta"}
        aoAbrirSozinho={() => cumprirPromessa(user?.id)}
      />

      {/* ═══ O QUE MAIS BOMBOU + SUA SEMANA ═══ lado a lado no computador. */}
      <div className={cn("grid gap-6", bombou.length > 0 && "lg:grid-cols-12 lg:items-stretch")}>
      {bombou.length > 0 && <MaisBombou itens={bombou} className="min-w-0 lg:order-1 lg:col-span-4" />}
      {/* SUA SEMANA: de segunda a sexta. Faixa azul (visual criador). No celular
          vem antes do "mais bombou" (ordem do mockup do celular). */}
      <CartaoCriador tom="azul" titulo="Sua semana" sub={periodoSemana} className={cn("min-w-0 -order-1", bombou.length > 0 && "lg:order-2 lg:col-span-8")}
        direita={<button type="button" onClick={() => navigate("/socialmidia/agenda")} className="text-[0.8125rem] font-body font-extrabold hover:underline">Abrir a agenda</button>}>
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 snap-x sm:-mx-5 sm:px-5 md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0 md:pb-0">
          {diasDaSemana.map((d) => (
            <button key={d.dia} type="button" onClick={() => navigate("/socialmidia/agenda")} aria-label={`Abrir a agenda. ${d.rot} ${d.num}`}
              /* flex-col + justify-start (13/11/2026): o cartão é um <button>, e botão
                 centraliza o conteúdo na vertical. Agora todos começam do topo. */
              className={cn("flex min-h-[124px] w-[68vw] max-w-[260px] shrink-0 snap-start flex-col items-stretch justify-start rounded-[18px] p-3.5 text-left transition-shadow hover:shadow-warm-md md:w-auto md:max-w-none",
                d.hoje ? "border-2 border-[#EA4918] bg-[#FFF1EB] dark:bg-[hsl(var(--cria-laranja)/0.14)]" : "border border-[var(--borda-criador)] bg-background")}>
              <div className="mb-2.5 flex items-baseline gap-1.5">
                <span className={cn("text-[0.6875rem] font-body font-extrabold uppercase tracking-wider", d.hoje ? "text-primary" : "text-muted-foreground")}>{d.rot}</span>
                <span className="font-display text-2xl font-extrabold leading-none text-foreground">{d.num}</span>
                {d.hoje && <span className="ml-auto text-[0.625rem] font-body font-extrabold uppercase text-primary">Hoje</span>}
              </div>
              {d.itens.length === 0
                ? <p className="text-[0.78125rem] font-body italic text-muted-foreground/80">dia livre</p>
                : d.itens.slice(0, 4).map((it, i) => (
                  <p key={i} className="mb-1.5 flex items-center gap-1.5 rounded-[10px] bg-muted px-2 py-1 text-[0.75rem] font-body font-bold text-foreground">
                    <i className="block h-2 w-2 shrink-0 rounded-full" style={{ background: it.cor }} />
                    <span className="truncate">{it.texto}</span>
                  </p>
                ))}
              {d.itens.length > 4 && <p className="mt-0.5 text-[0.71875rem] font-body font-semibold text-muted-foreground">+{d.itens.length - 4} no dia</p>}
            </button>
          ))}
        </div>
      </CartaoCriador>
      </div>

      {/* ═══ VISÃO GERAL DO MÊS + APROVAÇÕES RECENTES ═══ lado a lado no computador. */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Painel de produção do mês: contagem de posts do Cria Post por status
            (todos os clientes), total, destaques e mini evolução. */}
        <div className="min-w-0 lg:col-span-7"><MonthOverviewPanel /></div>

        {/* Agrega os posts de aprovação por link de TODOS os clientes do gestor
            (Cria Post), não só da conta que conectou o CRIA. Faixa rosa. */}
        <CartaoCriador tom="rosa" titulo="Aprovações recentes" className="min-w-0 lg:col-span-5" corpoClassName="p-2 sm:p-3"
          direita={<button type="button" onClick={() => navigate("/socialmidia/aprovacoes")} className="flex items-center gap-1 text-[0.8125rem] font-body font-extrabold hover:underline">Ver todas <ArrowRight className="h-3 w-3" /></button>}>
          {recentApprovals.length > 0 ? (
            <div data-tour="gh-aprovacoes">
              {recentApprovals.map((p) => {
                const ext = extClientById.get(p.external_client_id);
                const meta = APPROVAL_META[p.approval_status ?? "pendente"] ?? APPROVAL_META.pendente;
                const MetaIcon = meta.icon;
                const to = ext?.crm_client_id ? `/socialmidia/clientes/${ext.crm_client_id}/posts` : "/socialmidia/criapost";
                return (
                  <button key={p.id} type="button" onClick={() => navigate(to)}
                    className="flex w-full items-center gap-3 rounded-2xl border-b border-[var(--borda-criador)] px-2.5 py-3 text-left transition-colors last:border-b-0 hover:bg-muted/50">
                    <div className="flex h-12 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-muted">
                      {ext?.logo_url ? <img src={ext.logo_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                        : <span className="text-sm font-display font-bold text-primary">{initial(ext?.name)}</span>}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.84375rem] font-body font-extrabold text-foreground">{p.title || "Sem título"}</p>
                      <p className="truncate text-[0.75rem] font-body text-muted-foreground">{ext?.name ?? "Cliente"}</p>
                      {p.approval_status === "ajuste_solicitado" && p.last_comment && (
                        <p className="mt-0.5 truncate text-[0.6875rem] font-body text-orange-700 dark:text-orange-400">"{p.last_comment}"</p>
                      )}
                    </div>
                    <Etiqueta tom={meta.tom} className="shrink-0"><MetaIcon className="h-3 w-3" />{meta.label}</Etiqueta>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
          ) : (
            <div data-tour="gh-aprovacoes" className="px-4 py-6 text-center">
              <p className="text-xs font-body text-muted-foreground">Nenhuma aprovação por aqui ainda. Mande um post pro cliente aprovar no Cria Post.</p>
            </div>
          )}
        </CartaoCriador>
      </div>

      <CompartilharSemana aprovados={semana.aprovados} clientes={semana.clientes} periodo={semana.periodo} />

      {isPartner && partner?.coupon_code && (
        <section>
          <h2 className="mb-3 font-display text-[1.125rem] font-extrabold text-foreground">Seu cupom de parceira</h2>
          <div className="cartao-criador flex items-center gap-3 px-4 py-3">
            <IconeTom tom="amarelo" tamanho={40} className="rounded-xl"><Ticket className="h-5 w-5" /></IconeTom>
            <div className="min-w-0 flex-1">
              <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-muted-foreground">Seu cupom</p>
              <p className="truncate font-display text-lg font-extrabold tracking-wider text-foreground">{partner.coupon_code}</p>
            </div>
            <CopyButton text={partner.coupon_code} />
          </div>
        </section>
      )}

      {/* ═══ SEUS MÓDULOS ═══ no fim do Início (Gabriela, 30/11/2026: "seus modulos poderia estar mais pra baixo"). O menu lateral já leva a cada módulo; aqui é atalho. */}
      <section>
        <h2 className="mb-3 font-display text-[1.125rem] font-extrabold text-foreground">Seus módulos</h2>
        {/* 2 colunas no celular, todos na mesma linha no computador. Cada módulo
            com o quadradinho na cor dele (a mesma do menu lateral). */}
        <div data-tour="gh-modulos" className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {activeMods.map((m) => {
            const Icon = MODULE_ICON[m.code] ?? Sparkles;
            const tom = TOM_DO_MODULO[m.code] ?? "laranja";
            return (
              <button key={m.code} type="button" onClick={() => openModule(m)}
                className="cartao-criador flex flex-col items-start gap-2.5 p-3.5 text-left transition-transform hover:-translate-y-0.5">
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconeTom tom={tom} tamanho={34} className="rounded-xl"><Icon className="h-4 w-4" /></IconeTom>
                  <span className="truncate font-body text-[0.875rem] font-extrabold leading-tight text-foreground">{m.name}</span>
                </span>
                <span className="flex w-full items-center justify-between gap-1">
                  <Etiqueta tom="verde">Ativo</Etiqueta>
                  <span className="truncate text-[0.625rem] font-body text-muted-foreground">Toque para abrir</span>
                </span>
              </button>
            );
          })}
        </div>
        {/* Upsell: quem NÃO tem módulo nenhum vê cards coloridos (é a vitrine);
            quem já tem algum vê só a linha discreta de ampliar. */}
        {upsellMods.length > 0 && (activeMods.length === 0 ? (
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
            {upsellMods.map((m) => {
              const tom = TOM_DO_MODULO[m.code] ?? "laranja";
              const Icon = MODULE_ICON[m.code] ?? Sparkles;
              return (
                <button key={m.code} type="button" onClick={() => openModule(m)}
                  className="tom-claro relative overflow-hidden rounded-[20px] p-3.5 text-left transition-transform hover:-translate-y-0.5" style={tomVars(tom)}>
                  <span className="absolute -right-7 -top-7 h-16 w-16 rounded-full opacity-90" style={{ background: TOM[tom].forte }} aria-hidden />
                  <span className="relative mb-2 grid h-8 w-8 place-items-center rounded-xl bg-card shadow-sm"><Icon className="h-4 w-4" /></span>
                  <p className="relative truncate font-display text-[0.875rem] font-extrabold leading-tight text-foreground">{m.name}</p>
                  <p className="relative mt-1 text-[0.6875rem] font-body font-bold">
                    R$ {(m.price_cents / 100).toFixed(2).replace(".", ",")}/mês · conhecer
                  </p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[20px] border border-dashed border-border bg-card/60 px-4 py-3">
            <span className="text-xs font-body font-bold text-foreground">Amplie seu plano:</span>
            {upsellMods.map((m) => {
              const tom = TOM_DO_MODULO[m.code] ?? "laranja";
              return (
                <button key={m.code} type="button" onClick={() => openModule(m)}
                  className="tom-claro rounded-full px-3 py-1.5 text-xs font-body font-extrabold transition-transform hover:-translate-y-0.5" style={tomVars(tom)}>
                  {m.name}
                </button>
              );
            })}
          </div>
        ))}
      </section>

      {/* Indique e ganhe: quem ainda não é parceira vê o convite direto no dashboard. */}
      {!isPartner && (
        <button type="button" onClick={() => navigate("/socialmidia/parceria")}
          className="cartao-criador flex w-full items-center gap-3 px-4 py-3 text-left transition-transform hover:-translate-y-0.5">
          <IconeTom tom="amarelo" tamanho={40} className="rounded-xl"><Gift className="h-5 w-5" /></IconeTom>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-display font-bold text-foreground">Indique o CRIA e ganhe comissão recorrente</p>
            <p className="mt-0.5 text-xs font-body text-muted-foreground">Vire parceira, compartilhe seu cupom e receba todo mês enquanto a indicação for assinante.</p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
        </button>
      )}

      {/* Convite do Cria pro Cliente (ex-Plano de Agência), no cartão do criador. */}
      {!hasAgency && (
        <CartaoCriador tom="laranja" titulo="Dê o Cria pro seu cliente" icone={<span className="grid h-8 w-8 place-items-center rounded-xl bg-white/20"><Users className="h-4 w-4" /></span>} tituloAs="h3">
          <p className="max-w-2xl text-sm font-body leading-relaxed text-muted-foreground">
            Cada cliente seu ganha a conta <strong className="text-foreground">Cria Studio completa</strong>, conectada à sua e sem custo pra ele. Você paga por cliente (<strong className="text-foreground">R$ 36,90</strong> vs R$ 49,90 avulso) e entrega uma plataforma junto do serviço.
          </p>

          <div className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[0.6875rem] font-bold uppercase tracking-wider text-primary">O que muda pra você</p>
              <div className="space-y-1.5">
                {[
                  "Cada cliente com login próprio no Cria",
                  "Os posts prontos dele entram na sua produção sem re-upload",
                  "Você entra na conta do cliente em 1 clique pra ajudar",
                  "Cliente cancelou? Pausa no inventário e libera o assento",
                  "Adiciona cliente na hora, sem depender de ninguém",
                ].map((b) => (
                  <div key={b} className="flex items-start gap-2 text-[0.8125rem] font-body text-foreground"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--cria-verde))]" /> {b}</div>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-[0.6875rem] font-bold uppercase tracking-wider text-primary">O que cada cliente recebe</p>
              <div className="space-y-1.5">
                {[
                  "Cria Plano: a Cria IA monta o mês de conteúdo",
                  "Cria IA: ideias, legendas e score de post",
                  "Media Kit automático pra fechar publi",
                  "Calendário + melhor horário pra postar",
                  "Link na bio, Brandbook e insights do Instagram",
                ].map((b) => (
                  <div key={b} className="flex items-start gap-2 text-[0.8125rem] font-body text-foreground"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--cria-verde))]" /> {b}</div>
                ))}
              </div>
            </div>
          </div>

          <button onClick={() => navigate("/socialmidia/contas")} className="mt-5 inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-extrabold text-background transition hover:opacity-90">
            <Sparkles className="h-4 w-4" /> Conhecer o Cria pro Cliente
          </button>
        </CartaoCriador>
      )}

      {rawImageSrc && (
        <ImageCropModal open={cropOpen} onOpenChange={(o) => { setCropOpen(o); if (!o) setRawImageSrc(null); }}
          imageSrc={rawImageSrc} onCropComplete={handleAvatarCropped} aspectRatio={1} cropShape="round" />
      )}
    </div>
  );
}
