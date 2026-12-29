import { useEffect } from "react";
import type { Sequencia } from "@/lib/sequencia";
import { celebrarSemanaBatida } from "./celebrar";

/* A SEMANA BATEU A META (Walter, 29/12/2026). O Início e a tela de Metas já
   calculam a sequência (lib/sequencia); aqui só se olha o resultado. Nada de
   rastreio novo: quando a semana aberta chega na meta, comemora uma vez por
   semana e por conta. Com os posts ainda carregando a conta dá zero e nada
   dispara. */
export function useSemanaBatida(seq: Sequencia, temMeta: boolean, conta: string | null | undefined, ativo = true): void {
  const bateu = ativo && temMeta && seq.faltamSemana === 0 && seq.feitosSemana > 0;
  const seguidas = seq.atual;
  useEffect(() => {
    if (bateu) celebrarSemanaBatida(seguidas, conta);
  }, [bateu, seguidas, conta]);
}
