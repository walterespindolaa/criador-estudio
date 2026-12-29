import { useMemo } from "react";
import { usePosts } from "@/hooks/usePosts";
import { usePreviasDosPosts } from "@/components/kanban/CartaoQuadro";
import { saiu } from "@/lib/oQueTrava";

/* VIZINHOS DA GRADE (Walter, 29/12/2026). A prévia "Na grade" mostrava o post
   sozinho no meio de cinco quadros vazios. A grade do perfil só faz sentido
   com os vizinhos: aqui saem as capas dos posts da conta que já saíram ou
   estão agendados, do mais novo pro mais antigo, sem o post aberto.
   Reaproveita o que já está em memória (usePosts) e a mesma leitura de
   miniaturas do quadro; só busca quando a prévia está aberta. */
type PostDaGrade = {
  id: string;
  status: string | null;
  platform?: string | null;
  format?: string | null;
  scheduled_date: string | null;
  published_at?: string | null;
  publish_status?: string | null;
  cover_url?: string | null;
};

const MAX = 5;

export function useVizinhosDaGrade(postAbertoId: string | null | undefined, ligado: boolean): string[] {
  const { posts } = usePosts({ enabled: ligado });
  const candidatos = useMemo(() => {
    if (!ligado) return [] as PostDaGrade[];
    const dia = (p: PostDaGrade) => (p.published_at ?? p.scheduled_date ?? "").slice(0, 10);
    return ((posts ?? []) as unknown as PostDaGrade[])
      .filter((p) => p.id !== postAbertoId)
      // Story não entra na grade do perfil; outras redes também não.
      .filter((p) => !/stor/i.test(p.format ?? "") && (!p.platform || /insta/i.test(p.platform)))
      .filter((p) => saiu(p) || (p.status === "agendado" && !!p.scheduled_date))
      .sort((a, b) => (dia(a) < dia(b) ? 1 : -1))
      // Folga: nem todo post tem imagem pra mostrar.
      .slice(0, MAX * 3);
  }, [posts, postAbertoId, ligado]);
  const semCapa = useMemo(() => candidatos.filter((p) => !p.cover_url).map((p) => p.id), [candidatos]);
  const { data: previas } = usePreviasDosPosts(semCapa, true);
  return useMemo(
    () => candidatos.map((p) => p.cover_url || previas?.get(p.id) || "").filter(Boolean).slice(0, MAX),
    [candidatos, previas],
  );
}
