import { useNavigate } from "react-router-dom";
import { useActiveAccount } from "@/contexts/AccountContext";
import { ArrowLeft, Eye, Home, Sparkles } from "lucide-react";
import { AccountSwitcher } from "@/components/accounts/AccountSwitcher";

export function ManagingBanner() {
  const { isManaging, managedAccounts, activeAccountId, setActiveAccount, ehMeuPerfil, ehContaPropria, contasProprias } = useActiveAccount();
  const navigate = useNavigate();
  if (!isManaging) return null;

  /* CONTA DE CRIADORA EM OUTRO LOGIN (Walter, 29/12/2026). É da própria pessoa,
     então não diz "gerenciando a conta de": diz onde ela está, e a pílula abre
     a mesma lista "Suas contas" pra voltar pra social mídia ou pra agência. */
  if (ehContaPropria) {
    const nome = contasProprias.find((c) => c.owner_id === activeAccountId)?.name;
    return (
      <div
        className="w-full md:-ml-[88px] md:w-[calc(100%+88px)] xl:-ml-[104px] xl:w-[calc(100%+104px)] bg-primary text-primary-foreground px-4 pb-2.5 flex items-center justify-between gap-3 shadow-sm"
        style={{ paddingTop: "0.625rem" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2} />
          <p className="text-sm sm:text-base font-body font-semibold truncate">
            Sua conta de criadora{nome ? <span className="hidden sm:inline">: <span className="font-bold">{nome}</span></span> : null}
          </p>
        </div>
        <AccountSwitcher faixa />
      </div>
    );
  }

  // Meu perfil: é o Cria da própria pessoa, não uma conta que ela gerencia.
  // A faixa diz onde ela está e leva de volta pros clientes (mockup tela 2).
  if (ehMeuPerfil) {
    return (
      <div
        className="w-full md:-ml-[88px] md:w-[calc(100%+88px)] xl:-ml-[104px] xl:w-[calc(100%+104px)] bg-primary text-primary-foreground px-4 pb-2.5 flex items-center justify-between gap-3 shadow-sm"
        style={{ paddingTop: "0.625rem" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2} />
          <p className="text-sm sm:text-base font-body font-semibold truncate">
            Você está no <span className="font-bold">Meu perfil</span>
          </p>
        </div>
        <button
          onClick={() => { setActiveAccount(null); navigate("/socialmidia/clientes"); }}
          className="flex items-center gap-1.5 text-sm font-body font-semibold bg-white/15 hover:bg-white/25 transition-colors rounded-lg px-3 py-1.5 shrink-0 whitespace-nowrap"
          aria-label="Voltar pros meus clientes"
        >
          <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Voltar pros meus clientes</span><span className="sm:hidden">Clientes</span>
        </button>
      </div>
    );
  }

  const current = managedAccounts.find((m) => m.owner_id === activeAccountId);
  const name = current?.name;

  return (
    <div
      className="w-full md:-ml-[88px] md:w-[calc(100%+88px)] xl:-ml-[104px] xl:w-[calc(100%+104px)] bg-primary text-primary-foreground px-4 pb-2.5 flex items-center justify-between gap-3 shadow-sm"
      style={{ paddingTop: "0.625rem" }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Eye className="h-4 w-4 shrink-0" strokeWidth={2} />
        <p className="text-sm sm:text-base font-body font-semibold truncate">
          Você está gerenciando a conta de{" "}
          {name ? (
            <span className="font-bold">{name}</span>
          ) : (
            <span className="opacity-70 italic">carregando…</span>
          )}
        </p>
      </div>
      <button
        onClick={() => setActiveAccount(null)}
        className="flex items-center gap-1.5 text-sm font-body font-semibold bg-white/15 hover:bg-white/25 transition-colors rounded-lg px-3 py-1.5 shrink-0 whitespace-nowrap"
        aria-label="Voltar para minha conta"
      >
        <Home className="h-4 w-4" /> Voltar pra minha conta
      </button>
    </div>
  );
}
