import { useEffect, useState } from "react";
import { compraPorFora } from "@/lib/nativo";
import { Loader2, UserPlus, Users, Plus, Trash2, Pause, Play, Check, CreditCard, Info, AlertTriangle, Pencil, Palette, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  useTeamMembers, useCollabSeats, useInviteMember, useUpdateMemberStatus, useRemoveMember,
  useSetMemberModule, useBuySeats, TEAM_MODULES, TEAM_MODULE_DEFAULT, useVincularParceiroPorCodigo,
  useMyTeamPermissions, PERM_PARCEIROS, PERM_COFRE, PERM_EQUIPE, useSetMemberScope, useSetParceiroClientes, useReenviarConvite,
  type TeamMember,
} from "@/hooks/useTeam";
import { useAuth } from "@/contexts/AuthContext";
import { useTerceiros, useSalvarFicha, type Terceiro } from "@/hooks/useTerceiros";
import { ROTULO_FECHAMENTO, type Fechamento } from "@/lib/fechamento";
import { useManageSubscription } from "@/hooks/useManageSubscription";
import { useCrmClients, type CrmClient } from "@/hooks/useCrm";
import { confirmar } from "@/components/shared/Confirm";
import { useNavigate, useParams } from "react-router-dom";
import { ModuleHero, type SubTab } from "@/components/brand/ModuleHero";
import { PainelComParceiros } from "@/components/accounts/PainelComParceiros";
import { BotaoRelatorioTerceiros } from "@/components/accounts/RelatorioTerceirosDialog";
import { ConversasComParceiros } from "@/components/accounts/ConversasComParceiros";
import { CanalDaMarca } from "@/components/accounts/CanalDaMarca";
import { useHasModule } from "@/hooks/useModules";
import { useActiveAccount } from "@/contexts/AccountContext";
import { clienteInativo } from "@/lib/cliente-status";
import { useExternalClients } from "@/hooks/useCriaPost";
import { SeloPro } from "@/components/parceiro/SeloPro";
import { useParceiroProIds } from "@/hooks/useParceiroPro";
import { useConversasComParceiros, useMeusParceiros, useContatosParceiros, linkWhatsApp } from "@/hooks/useParceiro";

/* ═══════════════════════════════════════════════════════════════════════════
   EQUIPE, A CENTRAL DE PRODUÇÃO (Walter, 28/09/2026)

   "Os posts que estão com parceiros deviam ficar na Equipe, hoje está
   escondido dentro do Cria Post." O painel de produção morava numa aba do
   Cria Post que só aparecia pra quem sabia procurar. Agora a Equipe junta
   tudo o que é trabalho com gente:

     Produção   o que está com cada parceiro, prazos e entregas pra revisar
     Conversas  todas as conversas com os parceiros num lugar só
     Canal      o material fixo de cada cliente pros parceiros (recado,
                pasta geral, links úteis)
     Pessoas    convites, papéis, pausar e remover (o que a tela já era)

   Produção, Conversas e Canal dependem do Cria Post, e isso é de propósito
   (Walter: "não faz sentido se não tiver"): a peça delegada É um post do
   Cria Post. Sem o módulo, a Equipe continua sendo só Pessoas, como antes.
   ═══════════════════════════════════════════════════════════════════════════ */
type Aba = "producao" | "conversas" | "canal" | "pessoas";

export default function Equipe() {
  const { aba } = useParams<{ aba?: string }>();
  const navigate = useNavigate();
  const { allowed: temCriaPost, isLoading: carregandoModulo } = useHasModule("aprovapost_externo");
  const { data: parceiros = [], isLoading: carregandoParceiros } = useMeusParceiros();
  const { data: conversas = [] } = useConversasComParceiros(temCriaPost && parceiros.length > 0);
  const { clients } = useExternalClients();

  const naoLidas = conversas.reduce((s, c) => s + (c.nao_lidas ?? 0), 0);
  /* COLABORADORA DENTRO DA AGÊNCIA (09/10/2026). Antes, agindo como equipe, a
     Equipe ficava só em Pessoas (a produção é da dona). Agora a dona pode ligar
     "Gerenciar produção com parceiros" no cartão dela: aí ela vê Produção,
     Conversas e Canal da marca DESTA conta. Pessoas continua só com a dona.
     Precisa do Cria Post liberado também: a peça delegada é um post. */
  const { actingAsTeam, agencyOwnerId } = useActiveAccount();
  const { data: permsEquipe, isLoading: carregandoPerms } = useMyTeamPermissions(actingAsTeam ? agencyOwnerId : null);
  const geridaPorMim = !actingAsTeam
    || (!!permsEquipe?.has(PERM_PARCEIROS) && !!permsEquipe?.has("cria_post"));
  /* Quem tem "Pode gerenciar a equipe" (19/10/2026) vê Pessoas DESTA conta. */
  const gereEquipe = actingAsTeam && !!permsEquipe?.has(PERM_EQUIPE);
  const vePessoas = !actingAsTeam || gereEquipe;
  const producaoLiberada = temCriaPost && geridaPorMim;
  const carregando = carregandoModulo || carregandoParceiros || (actingAsTeam && carregandoPerms);
  const padrao: Aba = actingAsTeam || (producaoLiberada && parceiros.length > 0) ? "producao" : "pessoas";
  const abaValida = aba === "producao" || aba === "conversas" || aba === "canal" || (aba === "pessoas" && vePessoas);
  const ativa: Aba = !producaoLiberada ? "pessoas" : abaValida ? (aba as Aba) : padrao;

  // /equipe sem aba (ou aba que não existe) cai na certa, sem deixar a URL mentindo.
  useEffect(() => {
    if (carregando) return;
    if (aba !== ativa) navigate(`/socialmidia/equipe/${ativa}${window.location.search}`, { replace: true });
  }, [aba, ativa, carregando, navigate]);

  const nomesClientes = (() => {
    const m: Record<string, string> = {};
    for (const c of clients as { id: string; name: string | null }[]) m[c.id] = c.name ?? "Cliente";
    return m;
  })();

  const tabs: SubTab[] | undefined = producaoLiberada
    ? [
        { to: "/socialmidia/equipe/producao", label: "Produção" },
        { to: "/socialmidia/equipe/conversas", label: naoLidas > 0 ? `Conversas (${naoLidas})` : "Conversas" },
        { to: "/socialmidia/equipe/canal", label: "Canal da marca" },
        // Pessoas: a dona, ou quem ela liberou pra gerenciar a equipe.
        ...(vePessoas ? [{ to: "/socialmidia/equipe/pessoas", label: "Pessoas" }] : []),
      ]
    : undefined;

  return (
    <>
      <ModuleHero
        title="Equipe"
        subtitle={actingAsTeam && producaoLiberada
          ? "Produção com os parceiros desta agência. Pessoas e pagamentos ficam com a dona da conta."
          : producaoLiberada
          ? "Tudo o que está com designers, editores e filmmakers: produção, conversas e pessoas."
          : "Convide colaboradores e parceiros de produção."}
        color="lilas"
        tabs={tabs}
      />
      {carregando ? (
        <div className="grid place-items-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : ativa === "producao" ? (
        parceiros.length === 0 ? <SemParceiroAinda aoConvidar={actingAsTeam ? null : () => navigate("/socialmidia/equipe/pessoas")} /> : (
          <>
            {/* Mesmo relatório do Caixa > Terceiros, aqui também (Walter, 02/10/2026).
                É financeiro: fica com a dona, não com a colaboradora. */}
            {/* O Relatório por período foi pra barra de ferramentas do painel
                (01/12/2026); antes ficava sozinho numa linha acima. */}
            <PainelComParceiros clientes={nomesClientes}
              acoesTopo={!actingAsTeam ? <BotaoRelatorioTerceiros className="h-8 rounded-full" /> : undefined} />
          </>
        )
      ) : ativa === "conversas" ? (
        <ConversasComParceiros />
      ) : ativa === "canal" ? (
        <CanalDaMarca />
      ) : vePessoas ? (
        <PessoasDaEquipe managerId={actingAsTeam ? agencyOwnerId : null} comoGerente={gereEquipe} />
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
          <Users className="h-7 w-7 mx-auto text-muted-foreground mb-2.5" />
          <p className="text-sm font-body font-semibold text-foreground">As pessoas desta equipe ficam com a dona da conta</p>
          <p className="text-xs font-body text-muted-foreground mt-1 max-w-md mx-auto leading-relaxed">
            Pra convidar e mudar acessos aqui, a dona liga "Pode gerenciar a equipe" no seu cartão, em Equipe &gt; Pessoas.
          </p>
        </div>
      )}
    </>
  );
}

/** Produção sem ninguém na equipe: diz o próximo passo em vez de uma tela vazia. */
function SemParceiroAinda({ aoConvidar }: { aoConvidar: (() => void) | null }) {
  // Colaboradora dentro da agência não convida: quem vincula parceiro é a dona.
  if (!aoConvidar) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
        <Users className="h-7 w-7 mx-auto text-muted-foreground mb-2.5" />
        <p className="text-sm font-body font-semibold text-foreground">Esta agência ainda não tem parceiros</p>
        <p className="text-xs font-body text-muted-foreground mt-1 max-w-md mx-auto leading-relaxed">
          Quem vincula designer, editor ou filmmaker é a dona da conta, em Equipe &gt; Pessoas.
          Depois disso eles aparecem aqui e no <b>Enviar para</b> dos posts.
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
      <Users className="h-7 w-7 mx-auto text-muted-foreground mb-2.5" />
      <p className="text-sm font-body font-semibold text-foreground">Ninguém produzindo com você ainda</p>
      <p className="text-xs font-body text-muted-foreground mt-1 max-w-md mx-auto leading-relaxed">
        Convide um designer, editor de vídeo ou filmmaker como <b>parceiro de produção</b> (é grátis).
        Depois é só abrir um post e usar o <b>Enviar para</b>: a peça aparece aqui, com prazo e conversa.
      </p>
      <Button className="mt-4" onClick={aoConvidar}><UserPlus className="h-4 w-4 mr-2" /> Convidar parceiro</Button>
    </div>
  );
}

const ROTULO_PARC: Record<string, string> = { designer: "Designer", editor_video: "Editor de vídeo", copy: "Copy", trafego: "Tráfego", filmmaker: "Captação / filmmaker" };
const CURTO_MODULO: Record<string, string> = { cria_gestao: "Cria Gestão", cria_post: "Cria Post", hub_cria: "HUB", agenda: "Agenda", cria_caixa: "Caixa", cria_captacao: "Captação" };
const RESUMO_FECHAMENTO: Record<Fechamento, string> = { servico: "paga por serviço", dia15: "fecha dia 15", quinzenal: "fecha quinzenal", mensal: "fecha no fim do mês" };
const FECHAMENTOS = Object.keys(ROTULO_FECHAMENTO) as Fechamento[];

function PessoasDaEquipe({ managerId = null, comoGerente = false }: { managerId?: string | null; comoGerente?: boolean }) {
  /* comoGerente: colaboradora com "Pode gerenciar a equipe" mexendo na equipe
     da conta em que está. Convida, pausa, remove e muda acessos; não compra
     assento nem abre a cobrança (isso é da dona). */
  const { data: members = [], isLoading } = useTeamMembers(managerId);
  const { data: seats } = useCollabSeats(managerId);
  const { data: clients = [] } = useCrmClients();
  const invite = useInviteMember();
  const buySeats = useBuySeats();
  const { user } = useAuth();
  /* Fechamento e pagamento do parceiro: a mesma ficha do Caixa > Terceiros.
     Financeiro é da dona: quem só gerencia a equipe não vê nem mexe. */
  const { data: terceiros = [] } = useTerceiros();
  const fichaPorMembro = new Map<string, Terceiro>();
  for (const t of terceiros) if (t.member_id) fichaPorMembro.set(t.member_id, t);
  /* Cartão de visita do parceiro (onboarding do prestador, 25/10/2026): foto,
     WhatsApp, cidade e portfólio. Só na própria conta: a RPC filtra pela dona. */
  const { data: contatos } = useContatosParceiros(!managerId && !comoGerente);
  // Selo Pro (Walter, 31/12/2026): a agência vê quem da equipe assina o Parceiro Pro.
  const idsPro = useParceiroProIds();
  const [editId, setEditId] = useState<string | null>(null);
  const editando = members.find((m) => m.id === editId) ?? null;
  // Portal do Stripe: é onde a pessoa vê TODAS as assinaturas dela (inclusive
  // uma órfã de antes da correção dos assentos) e cancela sozinha, sem suporte.
  const { openPortal, isLoading: portalLoading } = useManageSubscription();

  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [codigoParceiro, setCodigoParceiro] = useState("");
  const vincular = useVincularParceiroPorCodigo();
  /* TIPO DE ACESSO. Colaborador entra na conta e consome assento; parceiro
     (designer, editor, copy) só recebe cards, de graça, e não escolhe módulo
     nem cliente: o acesso dele nasce da delegação, card a card. */
  const [tipoAcesso, setTipoAcesso] = useState<"colaborador" | "parceiro">("colaborador");
  const [papelParceiro, setPapelParceiro] = useState("designer");
  const [name, setName] = useState("");
  const [mods, setMods] = useState<Set<string>>(new Set(TEAM_MODULE_DEFAULT));
  const [scope, setScope] = useState<"all" | "some">("all");
  const [cliIds, setCliIds] = useState<Set<string>>(new Set());

  // Parceiro de produção (designer, editor, copy, tráfego) NÃO consome assento:
  // o servidor já exclui esses papéis da contagem (manager-member-invite). A
  // tela contava todo mundo e bloqueava o convite com "Sem assentos livres"
  // depois do primeiro parceiro (auditoria 04/09).
  const PAPEIS_PARCEIRO = ["designer", "editor_video", "copy", "trafego", "filmmaker"];
  const used = members.filter((m) => m.status === "ativo" && !PAPEIS_PARCEIRO.includes((m as { role?: string }).role ?? "")).length;
  const total = seats?.total ?? 1;
  const full = used >= total;

  const resetForm = () => { setEmail(""); setName(""); setMods(new Set(TEAM_MODULE_DEFAULT)); setScope("all"); setCliIds(new Set()); };
  // O modal abre sempre: parceiro de produção não usa assento. A trava de
  // assento cheio vale só na hora de enviar convite de COLABORADOR.
  const openInvite = () => { resetForm(); setOpen(true); };

  const toggleMod = (code: string) => setMods((s) => { const n = new Set(s); if (n.has(code)) n.delete(code); else n.add(code); return n; });
  const toggleCli = (id: string) => setCliIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const doInvite = () => {
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { toast.error("Informe um e-mail válido."); return; }
    if (tipoAcesso !== "parceiro") {
      if (full) { toast.error("Sem assentos livres pra colaborador. Adicione um assento ou convide como parceiro de produção (não usa assento)."); return; }
      if (mods.size === 0) { toast.error("Marque ao menos um módulo."); return; }
      if (scope === "some" && cliIds.size === 0) { toast.error("Escolha ao menos um cliente ou marque 'Todos'."); return; }
    }
    const emNomeDe = comoGerente && managerId ? { manager_id: managerId } : {};
    invite.mutate(
      tipoAcesso === "parceiro"
        ? { email: e, name: name.trim() || undefined, role: papelParceiro, ...emNomeDe }
        : { email: e, name: name.trim() || undefined, modules: [...mods], all_clients: scope === "all", client_ids: scope === "some" ? [...cliIds] : [], ...emNomeDe },
      { onSuccess: () => { setOpen(false); resetForm(); } },
    );
  };

  return (
    <div className="space-y-5">
      {/* COLABORADOR x PARCEIRO (Walter, 19/10/2026): a Gabriela não sabia
          a diferença nem onde ficavam os acessos de cada um. */}
      {members.length > 0 && (
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl bg-primary/[0.04] border border-primary/15 px-4 py-3">
          <p className="text-[0.8125rem] font-body font-bold text-foreground flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-primary" /> Colaborador
          </p>
          <p className="text-[0.78125rem] font-body text-foreground/80 leading-relaxed mt-1">
            Trabalha <strong>dentro da sua conta</strong>, como você. No Editar você escolhe os <strong>módulos</strong>, os <strong>clientes</strong> e as chaves de confiança. Usa assento: o 1º é grátis, depois R$ 29,90/mês por pessoa.
          </p>
        </div>
        <div className="rounded-xl bg-violet-500/[0.05] border border-violet-300/40 px-4 py-3">
          <p className="text-[0.8125rem] font-body font-bold text-foreground flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5 text-violet-600" /> Parceiro
          </p>
          <p className="text-[0.78125rem] font-body text-foreground/80 leading-relaxed mt-1">
            Designer, editor, filmmaker: <strong>não entra na sua conta</strong>. Só recebe os posts que você manda pelo <strong>"Enviar para"</strong>. No Editar você escolhe os <strong>clientes que ele atende</strong> e o pagamento. Não usa assento.
          </p>
        </div>
      </div>
      )}

      {/* Assentos */}
      <div data-tour="eq-assentos" className="bg-card border border-border rounded-2xl p-4 flex items-center gap-4 flex-wrap">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Users className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-display font-bold text-foreground">Assentos: {used} de {total} em uso</p>
          <p className="text-[0.75rem] font-body text-muted-foreground">1 grátis + {seats?.paid ?? 0} pago(s).{compraPorFora() ? " Cada assento extra é R$ 29,90/mês." : ""}</p>
        </div>
        {/* COBRANÇA COM CONFIRMAÇÃO (pente fino 23/09/2026, UX 1). Com assinatura
            ativa, um clique aqui alterava o Stripe na hora, com pró-rata, sem
            perguntar. Agora diz o valor e o novo total antes. */}
        {!compraPorFora() ? null : comoGerente ? (
          <p className="text-[0.75rem] font-body text-muted-foreground">Assento novo quem compra é a dona da conta.</p>
        ) : (
        <Button variant="outline" size="sm" className="min-h-[44px]" disabled={buySeats.isPending}
          onClick={async () => {
            const novos = (seats?.paid ?? 0) + 1;
            const ok = await confirmar({
              titulo: `Adicionar 1 assento por R$ 29,90/mês?`,
              descricao: `Você passa a ter ${novos} assento${novos === 1 ? "" : "s"} pago${novos === 1 ? "" : "s"} (R$ ${(novos * 29.9).toFixed(2).replace(".", ",")}/mês no total). ${(seats?.paid ?? 0) > 0 ? "A diferença deste mês entra proporcional na próxima fatura." : "Você vai pro checkout pra confirmar o pagamento."}`,
              acao: "Adicionar e cobrar",
            });
            if (ok) buySeats.mutate(novos);
          }}>
          {buySeats.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <CreditCard className="h-4 w-4 mr-1.5" />}
          Adicionar assento (R$ 29,90/mês)
        </Button>
        )}
        {compraPorFora() && !comoGerente && (seats?.paid ?? 0) > 0 && (
          <Button variant="ghost" size="sm" onClick={() => void openPortal()} disabled={portalLoading}
            className="min-h-[44px] text-muted-foreground hover:text-foreground">
            {portalLoading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : null}
            Gerenciar cobrança
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <Button data-tour="eq-convidar" onClick={openInvite} className="min-h-[44px]"><UserPlus className="h-4 w-4 mr-2" /> Convidar colaborador</Button>
        {/* Parceiro que já tem conta no Cria manda o código dele pelo WhatsApp;
            a social mídia cola aqui e pronto, sem e-mail de convite. */}
        {!comoGerente && (
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (codigoParceiro.trim()) vincular.mutate(codigoParceiro, { onSuccess: () => setCodigoParceiro("") }); }}>
          <Input value={codigoParceiro} onChange={(e) => setCodigoParceiro(e.target.value.toUpperCase())} placeholder="Código do parceiro (ex.: K7M2XP)"
            maxLength={8} className="h-11 w-full sm:w-64 rounded-xl uppercase tracking-widest font-mono" aria-label="Código do parceiro" />
          <Button type="submit" variant="outline" className="min-h-[44px] shrink-0" disabled={vincular.isPending || codigoParceiro.trim().length < 6}>
            {vincular.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Adicionar"}
          </Button>
        </form>
        )}
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : members.length === 0 ? (
        <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-card p-5 sm:p-6">
          <span aria-hidden className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-primary/10 blur-2xl" />
          <div className="relative">
            <h2 className="text-lg font-display font-extrabold text-foreground">Sua operação não precisa depender só de você</h2>
            <p className="text-[0.8125rem] font-body text-muted-foreground mt-1 max-w-2xl leading-relaxed">
              Colaborador entra <strong className="text-foreground">dentro da sua conta</strong>, com o próprio login, vendo só o que você liberar: por módulo E por cliente. Sem senha compartilhada, sem print no WhatsApp.
            </p>

            <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4 mt-5">
              <div>
                <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-primary mb-2">Te soa familiar?</p>
                <div className="space-y-1.5">
                  {[
                    "O designer manda a arte no WhatsApp e VOCÊ sobe post por post",
                    "Você viaja e a operação inteira para junto",
                    "Alguém pediu sua senha pra ajudar e você (com razão) travou",
                  ].map((b) => (
                    <div key={b} className="flex items-start gap-2 text-[0.8125rem] font-body text-foreground">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" /> {b}
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-primary mb-2">Na prática</p>
                <div className="space-y-1.5">
                  {[
                    "O designer entra só no Cria Post dos clientes dele: sobe a arte direto no kanban e você só aprova",
                    "A assistente cuida da Agenda e do CRM sem enxergar o seu Caixa",
                    "Saiu do time? Pausa o acesso num clique e o assento fica livre",
                  ].map((b) => (
                    <div key={b} className="flex items-start gap-2 text-[0.8125rem] font-body text-foreground">
                      <Check className="h-4 w-4 shrink-0 mt-0.5 text-[hsl(var(--cria-verde))]" /> {b}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3 flex-wrap">
              <Button onClick={openInvite}><UserPlus className="h-4 w-4 mr-2" /> Convidar meu 1º colaborador</Button>
              <p className="text-[0.75rem] font-body text-muted-foreground">
                O <strong className="text-foreground">1º colaborador é grátis</strong>. A partir do 2º, R$ 29,90/mês por pessoa.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {/* LISTA ENXUTA (Gabriela, 19/10/2026; mockup aprovado): nome, papel,
              uma linha de resumo e a bolinha de ativo/pausado. Módulos, chaves,
              clientes e pagamento moram no Editar. */}
          {members.map((m) => {
            const paused = m.status === "pausado";
            const papelParc = ROTULO_PARC[m.role ?? ""];
            const souEu = m.member_id === user?.id;
            const contato = papelParc ? contatos?.get(m.member_id) : undefined;
            const zap = linkWhatsApp(contato?.phone);
            const portfolio = contato?.portfolio_url && /^https?:\/\//i.test(contato.portfolio_url) ? contato.portfolio_url : null;
            const insta = contato?.instagram_handle?.replace(/^@/, "") || null;
            let resumo: string;
            if (papelParc) {
              const n = m.clientes_atendidos?.length ?? 0;
              const ficha = fichaPorMembro.get(m.member_id);
              resumo = [papelParc, n > 0 ? `${n} cliente${n === 1 ? "" : "s"}` : "todos os clientes",
                ficha && !comoGerente ? RESUMO_FECHAMENTO[ficha.fechamento] : null].filter(Boolean).join(" · ");
            } else {
              const mods = TEAM_MODULES.filter((mod) => m.permissions.some((p) => p.module_code === mod.code)).map((mod) => CURTO_MODULO[mod.code] ?? mod.label);
              const escopo = m.permissions.find((p) => !p.all_clients && p.client_ids?.length);
              resumo = [mods.length ? mods.join(", ") : "Nenhum módulo",
                escopo ? `${escopo.client_ids.length} cliente${escopo.client_ids.length === 1 ? "" : "s"}` : "todos os clientes"].join(" · ");
            }
            return (
              <div key={m.id} className={cn("bg-card border border-border rounded-2xl px-3.5 py-3 flex items-center gap-3", paused && "opacity-70")}>
                {contato?.avatar_url ? (
                  <img src={contato.avatar_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                ) : (
                  <div className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full font-display font-bold",
                    papelParc ? "bg-violet-100 text-violet-700" : "bg-primary/10 text-primary")}>
                    {(m.name || m.email || "?").charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-1.5 text-sm font-body font-semibold text-foreground"><span className="truncate">{m.name || m.email || "(sem nome)"}</span>{papelParc && idsPro.has(m.member_id) && <SeloPro />}</p>
                  <p className="text-[0.75rem] font-body text-muted-foreground truncate">{resumo}{contato?.cidade ? ` · ${contato.cidade}` : ""}</p>
                  {papelParc && (zap || portfolio || insta) && (
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.75rem] font-body">
                      {zap && <a href={zap} target="_blank" rel="noopener noreferrer" className="font-semibold text-[hsl(var(--cria-verde))] hover:underline">WhatsApp</a>}
                      {portfolio && <a href={portfolio} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">Portfólio</a>}
                      {insta && <a href={`https://instagram.com/${insta}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">@{insta}</a>}
                    </div>
                  )}
                </div>
                <span className={cn("hidden sm:inline text-[0.6875rem] font-body font-bold px-2.5 py-1 rounded-full shrink-0",
                  papelParc ? "bg-violet-100 text-violet-700" : "bg-primary/10 text-primary")}>
                  {papelParc ? "Parceiro" : "Colaborador"}
                </span>
                <span title={paused ? "Pausado" : "Ativo"} aria-label={paused ? "Pausado" : "Ativo"}
                  className={cn("h-2 w-2 rounded-full shrink-0", paused ? "bg-muted-foreground/40" : "bg-emerald-500")} />
                {souEu ? (
                  <span className="text-[0.75rem] font-body text-muted-foreground shrink-0 px-2">Você</span>
                ) : (
                  <Button variant="outline" size="sm" className="shrink-0 h-11 rounded-xl" onClick={() => setEditId(m.id)}>
                    <Pencil className="h-3.5 w-3.5 mr-1.5" /> Editar
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* POPUP CENTRAL (Walter, 29/12/2026, padrão do visual criador: popup no
          centro, não painel lateral). Era um painel que entrava pela direita. */}
      <Dialog open={!!editando} onOpenChange={(v) => { if (!v) setEditId(null); }}>
        <DialogContent className="sm:max-w-lg max-h-[88dvh] overflow-y-auto">
          {editando && (
            <EditarPessoa key={editando.id} m={editando} clients={clients} comoGerente={comoGerente}
              managerId={managerId} semAssento={full}
              ficha={fichaPorMembro.get(editando.member_id) ?? null} aoFechar={() => setEditId(null)} />
          )}
        </DialogContent>
      </Dialog>

      {/* Popup de convite: módulos + clientes ANTES de convidar */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg sm:max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-display font-extrabold">Convidar colaborador</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-[0.6875rem] font-body font-semibold text-muted-foreground uppercase tracking-wider mb-1">Nome (opcional)</p>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Ana Souza" className="h-11" />
              </div>
              <div>
                <p className="text-[0.6875rem] font-body font-semibold text-muted-foreground uppercase tracking-wider mb-1">E-mail</p>
                <Input value={email} type="email" onChange={(e) => setEmail(e.target.value)} placeholder="colaborador@email.com" className="h-11" />
              </div>
            </div>

            {/* Tipo de acesso: a escolha que muda todo o resto do formulário. */}
            <div>
              <p className="text-[0.6875rem] font-body font-semibold text-foreground mb-1.5">Tipo de acesso</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button type="button" onClick={() => setTipoAcesso("colaborador")}
                  className={cn("rounded-xl border-2 bg-card px-3 py-2.5 text-left transition-all",
                    tipoAcesso === "colaborador"
                      ? "border-primary shadow-[0_4px_14px_rgba(234,73,24,0.16)]"
                      : "border-border hover:border-primary/50 hover:shadow-sm")}>
                  <span className="block text-[0.8125rem] font-body font-bold text-foreground">Colaborador</span>
                  <span className="block text-[0.6875rem] font-body text-muted-foreground leading-snug mt-0.5">
                    Trabalha dentro da sua conta, nos módulos e clientes que você escolher. Usa assento.
                  </span>
                </button>
                <button type="button" onClick={() => setTipoAcesso("parceiro")}
                  className={cn("rounded-xl border-2 bg-card px-3 py-2.5 text-left transition-all",
                    tipoAcesso === "parceiro"
                      ? "border-violet-500 shadow-[0_4px_14px_rgba(124,58,237,0.18)]"
                      : "border-border hover:border-violet-400 hover:shadow-sm")}>
                  <span className="flex items-center gap-1.5 text-[0.8125rem] font-body font-bold text-foreground">
                    Parceiro de produção
                    <span className="text-[0.6875rem] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-violet-100 text-violet-700">grátis</span>
                  </span>
                  <span className="block text-[0.6875rem] font-body text-muted-foreground leading-snug mt-0.5">
                    Designer, editor ou copy. Só vê os posts que você enviar pra ele, com prazo e a identidade do cliente.
                  </span>
                </button>
              </div>
              {tipoAcesso === "parceiro" && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {[
                    { v: "designer", r: "Designer" },
                    { v: "editor_video", r: "Editor de vídeo" },
                    { v: "filmmaker", r: "Captação / filmmaker" },
                    { v: "copy", r: "Copy" },
                    { v: "trafego", r: "Tráfego" },
                  ].map((o) => (
                    <button key={o.v} type="button" onClick={() => setPapelParceiro(o.v)}
                      className={cn("px-3 min-h-[44px] rounded-lg text-[0.75rem] font-body border transition-colors",
                        papelParceiro === o.v ? "bg-violet-100 border-violet-400 text-violet-800" : "bg-card border-border text-muted-foreground hover:text-foreground")}>
                      {o.r}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Módulos (só colaborador: parceiro não tem módulo, tem card) */}
            {tipoAcesso === "colaborador" && (
            <div>
              <p className="text-[0.6875rem] font-body font-semibold text-foreground mb-1.5">O que ele pode acessar</p>
              <div className="flex flex-wrap gap-2">
                {TEAM_MODULES.map((mod) => {
                  const on = mods.has(mod.code);
                  return (
                    <button key={mod.code} type="button" onClick={() => toggleMod(mod.code)}
                      className={cn("flex items-center gap-1.5 px-3 min-h-[44px] rounded-lg text-[0.75rem] font-body border transition-colors",
                        on ? "bg-primary/10 border-primary text-primary" : "bg-card border-border text-muted-foreground hover:text-foreground")}>
                      {on && <Check className="h-3 w-3" />} {mod.label}
                      {mod.code === "cria_caixa" && (
                        <span className="ml-0.5 rounded px-1 py-px text-[0.6875rem] font-semibold uppercase tracking-wide text-amber-700 bg-amber-500/15">financeiro</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {/* Walter, 31/12/2026 ("restringe sendo opcional"): a opção já é este
                  botão. O banco só entrega crm_clients, e as tabelas filhas do
                  CRM, pra dona e pra quem tem cria_gestao (policies
                  crm_clients_team e afins, conferido em produção). A linha
                  abaixo diz isso pra dona na hora de escolher. */}
              <p className="mt-2 text-[0.71875rem] font-body text-muted-foreground leading-relaxed">
                {mods.has("cria_gestao")
                  ? <>Com <strong>Gestão de clientes (CRM)</strong> ligada, a pessoa vê e edita a ficha dos clientes (contato, valores, contratos e tarefas).</>
                  : <>Sem <strong>Gestão de clientes (CRM)</strong>, a pessoa não vê nem edita a ficha de nenhum cliente. Ela só enxerga o nome do cliente nos posts e na agenda que você liberou.</>}
              </p>
              {mods.has("cria_caixa") && (
                <div className="mt-2 flex items-start gap-2 rounded-xl bg-amber-500/[0.08] border border-amber-500/25 px-3 py-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                  <p className="text-[0.71875rem] font-body text-amber-900/80 leading-relaxed">
                    O <strong>Cria Caixa</strong> libera o financeiro da <strong>empresa</strong> (faturamento, despesas e mensalidades dos clientes). O colaborador <strong>não vê o seu financeiro pessoal</strong>.
                  </p>
                </div>
              )}
            </div>
            )}

            {/* Escopo de clientes */}
            {tipoAcesso === "colaborador" && (
            <div>
              <p className="text-[0.6875rem] font-body font-semibold text-foreground mb-1.5">Quais clientes</p>
              <div className="flex gap-2 mb-2">
                <button type="button" onClick={() => setScope("all")}
                  className={cn("px-3 min-h-[44px] rounded-lg text-[0.75rem] font-body border transition-colors", scope === "all" ? "bg-primary/10 border-primary text-primary" : "bg-card border-border text-muted-foreground")}>
                  Todos os clientes
                </button>
                <button type="button" onClick={() => setScope("some")}
                  className={cn("px-3 min-h-[44px] rounded-lg text-[0.75rem] font-body border transition-colors", scope === "some" ? "bg-primary/10 border-primary text-primary" : "bg-card border-border text-muted-foreground")}>
                  Clientes específicos
                </button>
              </div>
              {scope === "some" && (
                clients.length === 0 ? (
                  <p className="text-[0.6875rem] font-body text-muted-foreground">Você ainda não tem clientes cadastrados.</p>
                ) : (
                  <div className="max-h-44 overflow-y-auto rounded-xl border border-border divide-y divide-border/60">
                    {clients.filter((c) => !clienteInativo(c) || cliIds.has(c.id)).map((c) => {
                      const on = cliIds.has(c.id);
                      return (
                        <button key={c.id} type="button" onClick={() => toggleCli(c.id)}
                          className="w-full flex items-center gap-2 px-3 min-h-[44px] text-left hover:bg-muted/40 transition-colors">
                          <span className={cn("h-4 w-4 rounded border flex items-center justify-center shrink-0", on ? "bg-primary border-primary" : "border-muted-foreground/40")}>
                            {on && <Check className="h-3 w-3 text-primary-foreground" />}
                          </span>
                          <span className="text-[0.8125rem] font-body text-foreground truncate">{c.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </div>
            )}
            <p className="text-[0.6875rem] font-body text-muted-foreground">
              {tipoAcesso === "parceiro"
                ? 'Ele recebe um e-mail pra definir a senha e cai direto na área de parceiro. Depois é só abrir um post e usar o "Enviar para": a peça aparece em Equipe > Produção.'
                : "Ele recebe um e-mail pra definir a senha e já entra na sua conta. Dá pra ajustar tudo isso depois."}
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={doInvite} disabled={invite.isPending}>
              {invite.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
              Enviar convite
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   EDITAR PESSOA (Gabriela, 19/10/2026; mockup aprovado)

   Tudo o que antes ficava aberto no cartão mora aqui. Cada mudança grava na
   hora (como era no cartão), menos o pagamento, que tem Salvar próprio.
   Parceiro: clientes que atende (nenhum = todos) e a ficha do Caixa >
   Terceiros. Colaborador: módulos, quais clientes e as chaves de confiança.
   ═══════════════════════════════════════════════════════════════════════════ */
function EditarPessoa({ m, clients, comoGerente, managerId, semAssento, ficha, aoFechar }: {
  m: TeamMember;
  clients: CrmClient[];
  comoGerente: boolean;
  /** Conta em que a gerente está mexendo (null = a própria). */
  managerId: string | null;
  /** Todos os assentos de colaborador já estão em uso. */
  semAssento: boolean;
  ficha: Terceiro | null;
  aoFechar: () => void;
}) {
  const reenviar = useReenviarConvite();
  /* Quem gerencia a equipe só passa adiante o que tem (29/12/2026, segurança;
     o banco confere igual na migration 20261229000750). A dona pode tudo. */
  const { data: meusAcessos } = useMyTeamPermissions(comoGerente ? managerId : null);
  const possoDar = (code: string) => !comoGerente || !!meusAcessos?.has(code);
  const setStatus = useUpdateMemberStatus();
  const removeMember = useRemoveMember();
  const setModule = useSetMemberModule();
  const setScope = useSetMemberScope();
  const setParcClientes = useSetParceiroClientes();
  const salvarFicha = useSalvarFicha();

  const papelParc = ROTULO_PARC[m.role ?? ""];
  const paused = m.status === "pausado";
  const enabled = new Set(m.permissions.map((p) => p.module_code));
  const escopoAtual = m.permissions.find((p) => !p.all_clients && p.client_ids?.length);
  // Cliente inativo some da escolha, a não ser que já esteja marcado.
  const jaMarcados = new Set([...(m.clientes_atendidos ?? []), ...(escopoAtual?.client_ids ?? [])]);
  const ativos = clients.filter((c) => !clienteInativo(c) || jaMarcados.has(c.id));

  // Colaborador: escopo de clientes (mesmo mecanismo do convite).
  const [modoClientes, setModoClientes] = useState<"all" | "some">(escopoAtual ? "some" : "all");
  const [cliSel, setCliSel] = useState<Set<string>>(new Set(escopoAtual?.client_ids ?? []));
  const gravarEscopo = (modo: "all" | "some", sel: Set<string>) => {
    if (modo === "some" && sel.size === 0) return; // espera escolher ao menos um
    setScope.mutate({ memberRowId: m.id, allClients: modo === "all", clientIds: [...sel] });
  };

  // Parceiro: clientes que atende (vazio = todos).
  const [parcSel, setParcSel] = useState<Set<string>>(new Set(m.clientes_atendidos ?? []));
  const toggleParc = (id: string) => {
    const n = new Set(parcSel);
    if (n.has(id)) n.delete(id); else n.add(id);
    setParcSel(n);
    setParcClientes.mutate({ id: m.id, clientes: [...n] });
  };

  // Pagamento: a ficha do Caixa > Terceiros.
  const [fechamento, setFechamento] = useState<Fechamento>(ficha?.fechamento ?? "mensal");
  const [pagamento, setPagamento] = useState(ficha?.pagamento ?? "");
  const mudouFicha = !!ficha && (fechamento !== ficha.fechamento || pagamento !== (ficha.pagamento ?? ""));

  const chave = (code: string, titulo: string, desc: string, aviso?: string | null) => {
    const on = enabled.has(code);
    const travada = !on && !possoDar(code);
    return (
      <div key={code} className="py-2">
        <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
          <span className="min-w-0">
            <span className="block text-[0.8125rem] font-body font-semibold text-foreground">{titulo}</span>
            <span className="block text-[0.75rem] font-body text-muted-foreground leading-relaxed">{desc}</span>
          </span>
          {/* A chave nasce com o MESMO recorte de clientes da pessoa (29/12/2026).
              Antes nascia como "todos os clientes": ligar o cofre ou a produção
              numa colaboradora restrita a dois clientes abria a carteira inteira
              pra ela, porque o banco aceita qualquer linha com "todos". */}
          <input type="checkbox" checked={on} disabled={setModule.isPending || travada}
            onChange={() => setModule.mutate({ memberRowId: m.id, moduleCode: code, enabled: !on,
              allClients: !escopoAtual, clientIds: escopoAtual?.client_ids ?? [] })}
            className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
        </label>
        {travada && <p className="mt-1 text-[0.75rem] font-body text-muted-foreground">Só quem tem esta chave consegue ligar pra outra pessoa.</p>}
        {on && aviso && <p className="mt-1 text-[0.75rem] font-body text-amber-700 dark:text-amber-400">{aviso}</p>}
      </div>
    );
  };

  const secao = "py-4 border-b border-border/60 last:border-b-0";
  const titSecao = "text-[0.6875rem] font-body font-bold uppercase tracking-wider text-muted-foreground mb-2";

  return (
    <div className="pb-4">
      <DialogHeader className="text-left pb-4 pr-8 border-b border-border/60">
        <div className="flex items-center gap-3">
          <div className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full font-display font-bold",
            papelParc ? "bg-violet-100 text-violet-700" : "bg-primary/10 text-primary")}>
            {(m.name || m.email || "?").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-base truncate">{m.name || m.email || "(sem nome)"}</DialogTitle>
            <DialogDescription className="text-[0.75rem] truncate">{[m.email, papelParc].filter(Boolean).join(" · ")}</DialogDescription>
          </div>
          <span className={cn("text-[0.6875rem] font-body font-bold px-2.5 py-1 rounded-full shrink-0",
            papelParc ? "bg-violet-100 text-violet-700" : "bg-primary/10 text-primary")}>
            {papelParc ? "Parceiro" : "Colaborador"}
          </span>
        </div>
      </DialogHeader>

      {papelParc ? (
        <>
          <div className={secao}>
            <p className={titSecao}>Clientes que atende</p>
            {ativos.length === 0 ? (
              <p className="text-[0.75rem] font-body text-muted-foreground">Você ainda não tem clientes cadastrados.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {ativos.map((c) => {
                  const on = parcSel.has(c.id);
                  return (
                    <button key={c.id} type="button" onClick={() => toggleParc(c.id)} aria-pressed={on}
                      className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.75rem] font-body font-semibold transition-colors min-h-[44px]",
                        on ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground hover:border-primary/40")}>
                      <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: c.color || "#9CA3AF" }} />
                      {c.name}
                    </button>
                  );
                })}
              </div>
            )}
            <p className="mt-2 text-[0.75rem] font-body text-muted-foreground leading-relaxed">
              {parcSel.size === 0
                ? <><strong className="text-foreground">Nenhum marcado: atende todos os clientes.</strong> Marque os clientes pra limitar.</>
                : <>No <strong className="text-foreground">Enviar para</strong> de um post, só aparece nos {parcSel.size} cliente{parcSel.size === 1 ? "" : "s"} marcado{parcSel.size === 1 ? "" : "s"}.</>}
            </p>
          </div>

          {!comoGerente && (
            <div className={secao}>
              <p className={titSecao}>Pagamento</p>
              {ficha ? (
                <>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="text-[0.6875rem] font-body text-muted-foreground">Fechamento</span>
                      <select value={fechamento} onChange={(e) => setFechamento(e.target.value as Fechamento)}
                        className="mt-1 w-full h-11 rounded-xl border border-input bg-card px-3 text-sm">
                        {FECHAMENTOS.map((f) => <option key={f} value={f}>{ROTULO_FECHAMENTO[f]}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[0.6875rem] font-body text-muted-foreground">Forma de pagamento</span>
                      <Input value={pagamento} onChange={(e) => setPagamento(e.target.value)} placeholder="Ex.: Pix no celular" className="mt-1 h-11 rounded-xl bg-card" />
                    </label>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <p className="text-[0.71875rem] font-body text-muted-foreground">É a mesma ficha do Caixa &gt; Terceiros. Mudou aqui, muda lá.</p>
                    {mudouFicha && (
                      <Button size="sm" className="rounded-xl shrink-0 min-h-[44px]" disabled={salvarFicha.isPending}
                        onClick={() => salvarFicha.mutate({ terceiro_id: ficha.terceiro_id, member_id: m.member_id, fechamento, pagamento: pagamento.trim() },
                          { onSuccess: () => toast.success("Pagamento salvo.") })}>
                        {salvarFicha.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-[0.75rem] font-body text-muted-foreground">O combinado de pagamento fica no Cria Caixa &gt; Terceiros.</p>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <div className={secao}>
            <p className={titSecao}>O que ela pode fazer em cada módulo</p>
            {/* NÍVEIS (Walter, 19/10/2026; mockup aprovado). Sem acesso apaga a
                permissão; os outros gravam o nível. O banco confere de novo. */}
            <div className="space-y-2">
              {TEAM_MODULES.map((mod) => {
                const perm = m.permissions.find((p) => p.module_code === mod.code);
                const atual: "nenhum" | "ver" | "editar" | "total" = perm ? (perm.nivel ?? "total") : "nenhum";
                const escolher = (v: "nenhum" | "ver" | "editar" | "total") => {
                  if (v === atual) return;
                  if (v === "nenhum") { setModule.mutate({ memberRowId: m.id, moduleCode: mod.code, enabled: false }); return; }
                  setModule.mutate({ memberRowId: m.id, moduleCode: mod.code, enabled: true, nivel: v,
                    allClients: perm ? perm.all_clients : (modoClientes === "all" || cliSel.size === 0),
                    clientIds: perm ? perm.client_ids : [...cliSel] });
                };
                return (
                  <div key={mod.code} className="grid grid-cols-1 sm:grid-cols-[150px_1fr] items-center gap-1.5 sm:gap-3">
                    <span className="text-[0.78125rem] font-body font-semibold text-foreground">{mod.label}</span>
                    <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
                      {([["nenhum", "Sem acesso"], ["ver", "Ver"], ["editar", "Editar"], ["total", "Total"]] as const).map(([v, l]) => (
                        <button key={v} type="button" disabled={setModule.isPending || (v !== "nenhum" && !possoDar(mod.code))} onClick={() => escolher(v)}
                          aria-pressed={atual === v}
                          className={cn("rounded-lg min-h-[44px] text-[0.75rem] font-body font-bold transition-colors disabled:opacity-40",
                            atual === v
                              ? v === "total" ? "bg-primary text-primary-foreground" : v === "nenhum" ? "bg-card text-muted-foreground shadow-sm" : "bg-card text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground")}>
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[0.71875rem] font-body text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Ver</strong>: só olha. <strong className="text-foreground">Editar</strong>: cria, edita, sobe mídia, comenta e muda de coluna. <strong className="text-foreground">Total</strong>: tudo do Editar e mais apagar, mandar pro cliente aprovar e gerar o link de aprovação.
            </p>
          </div>

          <div className={secao}>
            <p className={titSecao}>Quais clientes</p>
            <div className="flex gap-2 mb-2">
              <button type="button" onClick={() => { setModoClientes("all"); gravarEscopo("all", cliSel); }}
                className={cn("px-3 min-h-[44px] rounded-lg text-[0.75rem] font-body border transition-colors", modoClientes === "all" ? "bg-primary/10 border-primary text-primary" : "bg-card border-border text-muted-foreground")}>
                Todos os clientes
              </button>
              <button type="button" onClick={() => { setModoClientes("some"); gravarEscopo("some", cliSel); }}
                className={cn("px-3 min-h-[44px] rounded-lg text-[0.75rem] font-body border transition-colors", modoClientes === "some" ? "bg-primary/10 border-primary text-primary" : "bg-card border-border text-muted-foreground")}>
                Escolher clientes
              </button>
            </div>
            {modoClientes === "some" && (
              ativos.length === 0 ? (
                <p className="text-[0.75rem] font-body text-muted-foreground">Você ainda não tem clientes cadastrados.</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {ativos.map((c) => {
                      const on = cliSel.has(c.id);
                      return (
                        <button key={c.id} type="button" aria-pressed={on}
                          onClick={() => { const n = new Set(cliSel); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); setCliSel(n); gravarEscopo("some", n); }}
                          className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.75rem] font-body font-semibold transition-colors min-h-[44px]",
                            on ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground hover:border-primary/40")}>
                          <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: c.color || "#9CA3AF" }} />
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                  {cliSel.size === 0 && (
                    <p className="mt-2 text-[0.75rem] font-body text-amber-700 dark:text-amber-400">Marque ao menos um cliente. Até lá, ela continua vendo todos.</p>
                  )}
                </>
              )
            )}
          </div>

          <div className={secao}>
            <p className={titSecao}>Chaves de confiança</p>
            {chave(PERM_EQUIPE, "Pode gerenciar a equipe",
              "Vê a aba Pessoas desta conta: convida, pausa, remove e muda os acessos de quem trabalha aqui. Não mexe no próprio acesso nem compra assento.")}
            {chave(PERM_PARCEIROS, "Gerenciar produção com parceiros",
              // Walter, 29/12/2026: contrato de peça é aceito pela dona "e quem ela disponibilizar no acesso". É esta chave.
              "Envia peças pros parceiros desta conta, acompanha prazos e entregas e conversa no card. Também emite e aceita contrato de peça em nome da agência: quem pode aceitar contrato é você e quem tem esta chave. Marcar pagamento continua só com a dona.",
              !enabled.has("cria_post") ? "Libere também o Cria Post pra ela: a peça enviada ao parceiro é um post." : null)}
            {chave(PERM_COFRE, "Ver o cofre de acessos",
              "Vê e copia logins e senhas dos clientes na aba Acessos. Cada vez que ela abre uma senha fica no histórico.")}
          </div>
        </>
      )}

      <div className={secao}>
        <p className={titSecao}>Acesso</p>
        <div className="flex gap-2">
          <button type="button" disabled={setStatus.isPending} onClick={() => {
              if (!paused) return;
              // Reativar colaborador ocupa assento de novo (o banco confere igual).
              if (!papelParc && semAssento) { toast.error("Sem assento livre pra reativar. Adicione um assento ou pause outra pessoa."); return; }
              setStatus.mutate({ id: m.id, status: "ativo" });
            }}
            className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.75rem] font-body font-semibold border transition-colors min-h-[44px]",
              !paused ? "bg-primary/10 border-primary text-primary" : "bg-card border-border text-foreground")}>
            <Play className="h-3.5 w-3.5" /> Ativo
          </button>
          <button type="button" disabled={setStatus.isPending} onClick={() => !paused && setStatus.mutate({ id: m.id, status: "pausado" })}
            className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.75rem] font-body font-semibold border transition-colors min-h-[44px]",
              paused ? "bg-primary/10 border-primary text-primary" : "bg-card border-border text-foreground")}>
            <Pause className="h-3.5 w-3.5" /> Pausado
          </button>
        </div>
        <p className="mt-2 text-[0.75rem] font-body text-muted-foreground">
          {papelParc ? "Pausado, não recebe card novo." : "Pausado, perde o acesso à conta e o assento fica livre."}
        </p>
        {/* "NÃO RECEBI O E-MAIL" (Walter, 29/12/2026, pente fino): antes a saída
            era remover e convidar de novo, perdendo módulos e clientes. */}
        {m.email && !paused && (
          <Button variant="outline" className="mt-3 min-h-[44px] rounded-xl" disabled={reenviar.isPending}
            onClick={() => reenviar.mutate({ email: m.email!, role: m.role, ...(comoGerente && managerId ? { manager_id: managerId } : {}) })}>
            {reenviar.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Send className="h-4 w-4 mr-1.5" />}
            Reenviar o convite por e-mail
          </Button>
        )}
      </div>

      <div className="pt-4 flex items-center justify-between gap-2">
        <Button variant="outline" className="rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10" disabled={removeMember.isPending}
          onClick={async () => {
            if (await confirmar({ titulo: `Remover ${m.name || "esta pessoa"} da equipe?`, descricao: papelParc ? "Ele para de receber cards desta conta na hora." : "Ela perde o acesso à sua conta na hora. O assento volta pra você.", acao: "Remover" })) {
              removeMember.mutate(m.id, { onSuccess: aoFechar });
            }
          }}>
          <Trash2 className="h-4 w-4 mr-1.5" /> Remover da equipe
        </Button>
        <Button variant="ghost" className="rounded-xl" onClick={aoFechar}>Fechar</Button>
      </div>
    </div>
  );
}
