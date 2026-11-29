import { useEffect } from "react";
import { forcarClaro } from "@/lib/tema";

// Páginas PÚBLICAS (portal de aprovação, cronograma, proposta, bio) são vistas
// pelo cliente do cliente, que nunca configurou tema. Elas são desenhadas 100%
// claras (cards brancos, chips claros). Este hook fixa o modo claro enquanto a
// página pública está montada e devolve o modo da pessoa ao sair. Desde
// 29/11/2026 passa pelo lib/tema.ts, o dono único do tema, pra o "seguir o
// celular" não pintar a página pública de escuro por cima.
export function useForceLightTheme() {
  useEffect(() => forcarClaro(), []);
}
