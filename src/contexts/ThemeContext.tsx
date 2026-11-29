import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { definirModo, modoAtual, modoResolvido, ouvirModo, type ModoResolvido, type ModoTema } from "@/lib/tema";

/* Fachada React do lib/tema.ts, que é o único dono da classe do <html>
   (Walter, 29/11/2026). Aqui só se lê o modo e se troca pelo seletor de
   Configurações; quem grava no perfil é o próprio seletor. */

type Theme = ModoTema;

interface ThemeContextValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
  resolvedTheme: ModoResolvido;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  setTheme: () => {},
  resolvedTheme: "light",
});

export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [, setVersao] = useState(0);

  useEffect(() => ouvirModo(() => setVersao((v) => v + 1)), []);

  return (
    <ThemeContext.Provider value={{ theme: modoAtual(), setTheme: definirModo, resolvedTheme: modoResolvido() }}>
      {children}
    </ThemeContext.Provider>
  );
}
