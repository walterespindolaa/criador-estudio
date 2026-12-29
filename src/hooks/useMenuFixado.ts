import { useState } from "react";

/* MENU FIXADO, POR APARELHO. Uma chave só pra criador e social mídia: quem
   fixou o menu num lado encontra ele fixado no outro. O estado mora no layout
   (a margem do conteúdo depende dele), este gancho só guarda e devolve. */
const RAIL_PIN_KEY = "cria_rail_fixado";
export function useMenuFixado() {
  const [fixado, setFixado] = useState<boolean>(() => {
    try { return localStorage.getItem(RAIL_PIN_KEY) === "1"; } catch { return false; }
  });
  const alternar = () => {
    setFixado((v) => {
      const next = !v;
      try { localStorage.setItem(RAIL_PIN_KEY, next ? "1" : "0"); } catch { /* noop */ }
      return next;
    });
  };
  return [fixado, alternar] as const;
}
