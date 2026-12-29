import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { definirPessoaDaConquista, ouvirConquistas, type ConquistaNaTela } from "./celebrar";

/* MOMENTOS DE CONQUISTA: quem desenha (Walter, 29/12/2026). Montado UMA vez no
   App. Parado, devolve null e não custa nada; o cartão, os grãos e o CSS deles
   só baixam na primeira comemoração (lazy). O estado mora aqui dentro, então
   uma festa renderiza só este componente, nunca a árvore do app. */
const CartaoConquista = lazy(() => import("./CartaoConquista"));

/* Rede de segurança: se o fim da animação não avisar (aba em segundo plano, por
   exemplo), o cartão sai por tempo. */
const TETO_MS = 4500;

export function Conquistas() {
  const { user } = useAuth();
  const [atual, setAtual] = useState<ConquistaNaTela | null>(null);
  const pessoa = user?.id ?? null;

  useEffect(() => { definirPessoaDaConquista(pessoa); }, [pessoa]);

  // Chegou outra com uma na tela: fica a de maior peso (a mais rara).
  useEffect(() => ouvirConquistas((c) => setAtual((a) => (a && a.peso > c.peso ? a : c))), []);

  const id = atual?.id;
  useEffect(() => {
    if (id === undefined) return;
    const t = window.setTimeout(() => setAtual((a) => (a?.id === id ? null : a)), TETO_MS);
    return () => window.clearTimeout(t);
  }, [id]);

  const fim = useCallback(() => setAtual(null), []);

  if (!atual) return null;
  return (
    <Suspense fallback={null}>
      <CartaoConquista key={atual.id} c={atual} onFim={fim} />
    </Suspense>
  );
}
