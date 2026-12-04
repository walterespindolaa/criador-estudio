import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import type { ModoCria } from "@/hooks/useCriaConversas";

type CriaAIContextValue = {
  open: boolean;
  /** `modo` abre a Cria IA já num modo (04/12/2026: Tendências do LinkedIn abrem no modo LinkedIn). */
  openCria: (initialPrompt?: string, modo?: ModoCria) => void;
  closeCria: () => void;
  initialPrompt: string | null;
  consumeInitialPrompt: () => string | null;
  consumeInitialModo: () => ModoCria | null;
};

const CriaAIContext = createContext<CriaAIContextValue | null>(null);

export function CriaAIProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [initialPrompt, setInitialPrompt] = useState<string | null>(null);

  const modoRef = useRef<ModoCria | null>(null);
  const openCria = (prompt?: string, modo?: ModoCria) => {
    modoRef.current = prompt ? modo ?? null : null;
    if (prompt) setInitialPrompt(prompt);
    setOpen(true);
  };
  const consumeInitialModo = () => { const m = modoRef.current; modoRef.current = null; return m; };

  const closeCria = () => setOpen(false);

  const consumeInitialPrompt = () => {
    const p = initialPrompt;
    setInitialPrompt(null);
    return p;
  };

  return (
    <CriaAIContext.Provider value={{ open, openCria, closeCria, initialPrompt, consumeInitialPrompt, consumeInitialModo }}>
      {children}
    </CriaAIContext.Provider>
  );
}

export function useCriaAI() {
  const ctx = useContext(CriaAIContext);
  if (!ctx) throw new Error("useCriaAI must be used inside CriaAIProvider");
  return ctx;
}
