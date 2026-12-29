import { useState, type ReactNode } from "react";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeftRight, Check, ChevronsUpDown, Link2, Loader2, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/* SUAS CONTAS, NO PADRÃO DO INSTAGRAM (Walter, 29/12/2026, mockup aprovado: "a
   gabriela tem a conta dela de social media e a conta de criadora de conteudo e
   como ela usa principalmente a conta de social media + da agencia, nao aparece
   pra ela conseguir entrar na conta dela de criadora").
   Uma lista só, com tudo que é DA PESSOA: a própria conta, as equipes que ela
   atende (Kollab), o Meu perfil e as contas de criadora em outro login que ela
   ligou. Cliente da carteira não entra aqui (28/09: confundia).
   Celular: tocar na foto do topo abre a folha. Computador: pílula na faixa. */

export type ContaDaLista = {
  id: string | null;          // null = a própria conta da sessão
  nome: string;
  avatar: string | null;
  papel: string;
  atual: boolean;
  abrir: () => void;
};

function rotuloPlano(p: { plan?: string | null; subscription_status?: string | null }): string {
  const ativo = ["active", "trialing", "past_due", "unpaid"].includes(p.subscription_status ?? "");
  if (ativo && p.plan === "studio") return " · Studio";
  if (ativo && p.plan === "pro") return " · Pro";
  if (ativo && p.plan === "essencial") return " · Essencial";
  return "";
}

/** As contas da pessoa, na ordem do mockup, e se dá pra ligar uma conta nova. */
export function useSuasContas() {
  const { teamAccounts, activeAccountId, setActiveAccount, meuPerfil, contasProprias, managedAccounts, actingAsTeam } = useActiveAccount();
  const { user } = useAuth();
  const { profile } = useProfile();
  const navigate = useNavigate();
  const ehGestora = profile?.account_type === "manager";
  const casa = ehGestora ? "/socialmidia/dashboard" : "/app";

  const contas: ContaDaLista[] = [
    {
      id: null,
      nome: profile?.name || "Minha conta",
      avatar: (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null,
      papel: ehGestora ? "Social mídia" : (profile as { parceiro_role?: string | null } | null)?.parceiro_role ? "Parceiro" : "Criadora",
      atual: !activeAccountId || activeAccountId === user?.id,
      abrir: () => { setActiveAccount(null); navigate(casa); },
    },
    ...teamAccounts.map((t) => ({
      id: t.owner_id, nome: t.name, avatar: t.avatar_url, papel: "Agência · equipe",
      atual: activeAccountId === t.owner_id,
      abrir: () => { setActiveAccount(t.owner_id); navigate("/socialmidia/dashboard"); },
    })),
    ...(meuPerfil ? [{
      id: meuPerfil.owner_id, nome: meuPerfil.name || "Meu perfil", avatar: meuPerfil.avatar_url,
      papel: `Meu perfil${rotuloPlano(meuPerfil)}`, atual: activeAccountId === meuPerfil.owner_id,
      abrir: () => { setActiveAccount(meuPerfil.owner_id); navigate("/app"); },
    }] : []),
    ...contasProprias.map((c) => ({
      id: c.owner_id, nome: c.name, avatar: c.avatar_url, papel: `Criadora${rotuloPlano(c)}`,
      atual: activeAccountId === c.owner_id,
      abrir: () => { setActiveAccount(c.owner_id); navigate("/app"); },
    })),
  ];

  // Ligar: só a gestora na própria conta, com algum Cria de cliente ainda não ligado.
  const ligaveis = ehGestora && !actingAsTeam
    ? managedAccounts.filter((m) => !contasProprias.some((c) => c.owner_id === m.owner_id))
    : [];

  return { contas, ligaveis, atual: contas.find((c) => c.atual) ?? contas[0] };
}

function Foto({ nome, avatar, className }: { nome: string; avatar: string | null; className?: string }) {
  return (
    <Avatar className={cn("h-9 w-9 shrink-0", className)}>
      <AvatarImage src={avatar ?? undefined} alt="" />
      <AvatarFallback className="bg-primary/12 font-display text-sm font-bold text-primary">
        {(nome.trim().charAt(0) || "C").toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

/** Escolher qual Cria de cliente é, na verdade, a própria conta de criadora. */
function LigarConta({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const { ligaveis } = useSuasContas();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [ligando, setLigando] = useState<string | null>(null);

  const ligar = async (ownerId: string) => {
    setLigando(ownerId);
    const { error } = await (supabase.rpc as unknown as (fn: string, a: unknown) => Promise<{ error: unknown }>)(
      "marcar_conta_propria", { _owner: ownerId, _sim: true });
    setLigando(null);
    if (error) { toast.error("Não consegui ligar essa conta agora. Tente de novo."); return; }
    await qc.invalidateQueries({ queryKey: ["contas-proprias", user?.id] });
    toast.success("Pronto. Agora ela aparece em Suas contas.");
    onFechar();
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Ligar minha conta de criadora</DialogTitle>
          <DialogDescription>
            Escolha qual destas contas é sua. Ela sai do meio dos clientes e passa a abrir pela sua foto, sem sair e entrar de novo.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col">
          {ligaveis.length === 0 && (
            <p className="py-3 text-sm text-muted-foreground">
              Nenhuma conta pra ligar. A conta de criadora precisa estar na sua carteira como cliente com Cria.
            </p>
          )}
          {ligaveis.map((m) => (
            <button key={m.owner_id} type="button" disabled={!!ligando} onClick={() => void ligar(m.owner_id)}
              className="flex min-h-12 items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-accent/60">
              <Foto nome={m.name} avatar={m.avatar_url} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{m.name}</span>
                {m.instagram_handle && <span className="block truncate text-xs text-muted-foreground">@{m.instagram_handle.replace(/^@/, "")}</span>}
              </span>
              {ligando === m.owner_id && <Loader2 className="h-4 w-4 animate-spin" />}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* FOTO DO TOPO NO CELULAR. Com uma conta só, continua levando direto pras
   Configurações (desenho de 29/12/2026). Com mais de uma, ganha o selinho de
   troca e abre a folha "Suas contas", com Configurações no fim: 2 toques pra
   trocar, como no Instagram. */
export function FotoQueTrocaConta({ children, onConfiguracoes, label = "Meu perfil e configurações" }: {
  children: ReactNode; onConfiguracoes: () => void; label?: string;
}) {
  const { contas } = useSuasContas();
  const [aberta, setAberta] = useState(false);
  const varias = contas.length > 1;

  return (
    <>
      <button type="button" data-tour="nav-config-m"
        onClick={() => (varias ? setAberta(true) : onConfiguracoes())}
        aria-label={varias ? "Trocar de conta" : label}
        className="relative shrink-0 rounded-full border border-border bg-primary p-[2px] active:scale-95 transition-transform">
        {children}
        {varias && (
          <span aria-hidden className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-background bg-foreground text-background">
            <ArrowLeftRight className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
        )}
      </button>
      {varias && (
        <Drawer open={aberta} onOpenChange={setAberta}>
          <DrawerContent>
            <DrawerHeader className="pb-1">
              <DrawerTitle className="text-center text-base">Suas contas</DrawerTitle>
              <DrawerDescription className="sr-only">Escolha a conta que quer abrir</DrawerDescription>
            </DrawerHeader>
            <ListaDeContas onEscolher={() => setAberta(false)} onConfiguracoes={() => { setAberta(false); onConfiguracoes(); }} />
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}

function ListaDeContas({ onEscolher, onConfiguracoes }: { onEscolher: () => void; onConfiguracoes?: () => void }) {
  const { contas, ligaveis } = useSuasContas();
  const [ligar, setLigar] = useState(false);
  return (
    <div className="flex flex-col px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      {contas.map((c) => (
        <button key={c.id ?? "eu"} type="button"
          onClick={() => { onEscolher(); if (!c.atual) c.abrir(); }}
          className="flex min-h-14 items-center gap-3 rounded-xl px-1 py-2 text-left active:bg-accent/60">
          <Foto nome={c.nome} avatar={c.avatar} className="h-11 w-11" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.95rem] font-semibold">{c.nome}</span>
            <span className="block truncate text-xs text-muted-foreground">{c.papel}</span>
          </span>
          {c.atual && <Check className="h-5 w-5 text-primary" strokeWidth={2.5} />}
        </button>
      ))}
      <div className="mt-1 flex flex-col border-t border-border pt-1">
        {ligaveis.length > 0 && (
          <button type="button" onClick={() => setLigar(true)}
            className="flex min-h-12 items-center gap-3 px-1 text-left text-sm font-semibold text-muted-foreground">
            <Link2 className="h-5 w-5" /> Ligar minha conta de criadora
          </button>
        )}
        {onConfiguracoes && (
          <button type="button" onClick={onConfiguracoes}
            className="flex min-h-12 items-center gap-3 px-1 text-left text-sm font-semibold text-muted-foreground">
            <Settings className="h-5 w-5" /> Configurações
          </button>
        )}
      </div>
      <LigarConta aberto={ligar} onFechar={() => setLigar(false)} />
    </div>
  );
}

/* PÍLULA DO COMPUTADOR (hero: faixa colorida da social mídia; faixa: dentro da
   conta de criadora). Mostra a conta aberta e abre a mesma lista. Some quando
   não há pra onde trocar nem conta pra ligar. */
export function AccountSwitcher({ hero = false, faixa = false }: { hero?: boolean; faixa?: boolean }) {
  const { contas, ligaveis, atual } = useSuasContas();
  const [ligar, setLigar] = useState(false);
  if (contas.length < 2 && ligaveis.length === 0) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Trocar de conta (${atual.nome})`}
          className={
            hero || faixa
              ? "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-body font-semibold text-white backdrop-blur transition-colors hover:bg-white/25"
              : "w-full flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-body hover:bg-accent/50 transition-colors"
          }
        >
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
          <span className="max-w-[200px] truncate">
            {contas.length < 2 ? "Suas contas" : faixa ? "Trocar de conta" : `${atual.nome} · ${atual.papel.split(" · ")[0].toLowerCase()}`}
          </span>
          <ChevronsUpDown className="h-3 w-3 opacity-70 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-xs">Suas contas</DropdownMenuLabel>
          {contas.map((c) => (
            <DropdownMenuItem key={c.id ?? "eu"} onClick={() => { if (!c.atual) c.abrir(); }} className="gap-2.5 py-2">
              <Foto nome={c.nome} avatar={c.avatar} className="h-8 w-8" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{c.nome}</span>
                <span className="block truncate text-xs text-muted-foreground">{c.papel}</span>
              </span>
              {c.atual && <Check className="h-4 w-4 text-primary" />}
            </DropdownMenuItem>
          ))}
          {ligaveis.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setLigar(true)} className="gap-2.5 text-muted-foreground">
                <Link2 className="h-4 w-4" /> Ligar minha conta de criadora
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <LigarConta aberto={ligar} onFechar={() => setLigar(false)} />
    </>
  );
}
