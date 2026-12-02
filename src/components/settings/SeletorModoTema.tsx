import { Monitor, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useTheme } from "@/contexts/ThemeContext";
import { useProfile } from "@/hooks/useProfile";
import { CHAVE_ESCOLHIDO, type ModoTema } from "@/lib/tema";

/* CLARO, ESCURO OU SISTEMA (Walter, 29/11/2026, decisão do plano do app: "o
   modo escuro segue o celular por padrão, com escolha manual"). É da pessoa,
   não da conta: grava no aparelho na hora e no próprio perfil, pra valer
   também no outro aparelho. */
const OPCOES: { valor: ModoTema; rotulo: string; Icone: typeof Sun }[] = [
  { valor: "system", rotulo: "Sistema", Icone: Monitor },
  { valor: "light", rotulo: "Claro", Icone: Sun },
  { valor: "dark", rotulo: "Escuro", Icone: Moon },
];

export function SeletorModoTema() {
  const { theme, setTheme } = useTheme();
  const { updateProfile } = useProfile();

  const escolher = (m: ModoTema) => {
    if (m === theme) return;
    // Escolha de verdade: o "Sistema" do perfil passa a valer (ver tema.ts).
    try { localStorage.setItem(CHAVE_ESCOLHIDO, "1"); } catch { /* storage bloqueado */ }
    setTheme(m);
    updateProfile.mutate({ theme_mode: m } as never, {
      onError: () => toast.error("Mudou neste aparelho, mas não consegui salvar no perfil."),
    });
  };

  return (
    <div role="radiogroup" aria-label="Modo de cor" className="grid grid-cols-3 gap-2">
      {OPCOES.map(({ valor, rotulo, Icone }) => {
        const on = theme === valor;
        return (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => escolher(valor)}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border bg-background px-2 py-2.5 text-xs font-body font-bold transition-colors",
              on ? "border-foreground text-foreground ring-1 ring-foreground" : "border-border text-muted-foreground hover:border-foreground/30",
            )}
          >
            <Icone className="h-4 w-4" aria-hidden="true" />
            {rotulo}
          </button>
        );
      })}
    </div>
  );
}
