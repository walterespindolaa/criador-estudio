import { useEffect, useMemo } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";
import { AutoMediaKit } from "@/components/mediakit/AutoMediaKit";
import { AssinaturaCria } from "@/components/publico/AssinaturaCria";
import { buscarKitPublico } from "@/hooks/useMediaKit";
import { linkDoContato } from "@/lib/mediaKitCapas";

/* LINK DO MEDIA KIT (Walter, 06/11/2026; mockup aprovado):
   criaclub.bio/nome/kit e criaclub.bio/nome/kit/versao. A marca abre no
   celular e vê os números do dia (a RPC calcula na hora a partir do que o
   robô do Instagram grava). Só aparece o que a pessoa deixou visível. A
   abertura conta uma vez por sessão do navegador. */

export default function MediaKitPublico() {
  const { slug = "", versao = null } = useParams<{ slug: string; versao?: string }>();
  useForceLightTheme();
  const chave = `mk-aberto:${slug}/${versao ?? ""}`;
  const contar = useMemo(() => {
    try { if (sessionStorage.getItem(chave)) return false; sessionStorage.setItem(chave, "1"); return true; } catch { return true; }
  }, [chave]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["media-kit-publico", slug, versao],
    queryFn: () => buscarKitPublico(slug, versao, contar),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  useEffect(() => {
    if (data?.nome) document.title = `${data.nome} · Media kit`;
  }, [data?.nome]);

  const atualizado = data?.atualizado_em
    ? new Date(`${data.atualizado_em}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
    : null;

  /* BOTÃO DE CONTATO SEMPRE À MÃO (Walter, 29/12/2026, na pegada de Beacons e
     Passionfroot): no celular a marca rola o kit e o "Quero fechar uma publi"
     fica preso embaixo. Só quando o contato vira link de verdade (e-mail ou
     WhatsApp); no computador o botão do rodapé do kit já aparece. */
  const contato = data ? linkDoContato(data.contato, data.nome) : null;

  return (
    <div className={`min-h-[100dvh] bg-[#F5F3E7] text-[#0A0A0A] px-3 sm:px-6 py-6 sm:py-10 ${contato ? "pb-28 sm:pb-10" : ""}`}>
      <div className="mx-auto max-w-[880px]">
        {isLoading ? (
          /* Esqueleto no formato do kit: a página não pula quando os dados chegam. */
          <div aria-busy="true" aria-label="Carregando o media kit" className="overflow-hidden rounded-[22px] border-2 border-[#0A0A0A] bg-white">
            <div className="h-44 animate-pulse bg-[#0A0A0A]/10" />
            <div className="grid grid-cols-2 gap-3 p-4">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-[#0A0A0A]/[.06]" />)}
            </div>
            <div className="mx-4 mb-4 h-40 animate-pulse rounded-2xl bg-[#0A0A0A]/[.06]" />
          </div>
        ) : isError || !data ? (
          <div className="py-24 text-center">
            <p className="font-display font-extrabold text-2xl">Esse media kit não está no ar</p>
            <p className="mt-2 text-sm font-body text-[#6E675A]">Confira o endereço com quem te mandou o link.</p>
            <div className="mt-8 flex justify-center"><AssinaturaCria variante="rodape" tom="claro" altura={22} /></div>
          </div>
        ) : (
          <AutoMediaKit
            name={data.nome}
            handle={data.handle ?? ""}
            niche={data.niche}
            bio={data.bio}
            avatarUrl={data.avatar_url}
            kit={{ audience: data.audiencia, gender: data.genero, cities: data.cidades, services: data.servicos, contact: data.contato, accent: data.accent }}
            stats={data.stats ? { ...data.stats, ...(data.desempenho ?? {}) } : data.desempenho ? { followers: 0, reachMonth: 0, engagementPct: 0, saves: 0, ...data.desempenho } : null}
            posts={data.posts ?? []}
            updatedAt={atualizado}
            capa={data.capa}
            /* A RPC já tirou o que está desligado; aqui só não mostra bloco vazio. */
            mostrar={{ numeros: !!data.stats, audiencia: !!data.audiencia, desempenho: !!data.desempenho, conteudos: (data.posts ?? []).length > 0, valores: !!data.servicos, marcas: (data.marcas ?? []).length > 0 }}
            contatoClicavel
            marcas={data.marcas ?? null}
            ordem={data.ordem ?? null}
          />
        )}
      </div>
      {contato && (
        <div className="sm:hidden fixed inset-x-0 bottom-0 z-20 border-t-2 border-[#0A0A0A] bg-[#F5F3E7]/95 px-3 pt-2.5 backdrop-blur" style={{ paddingBottom: "calc(10px + env(safe-area-inset-bottom))" }}>
          <a href={contato} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center rounded-full border-2 border-[#0A0A0A] bg-[#0A0A0A] font-body text-[0.9375rem] font-extrabold text-white">
            Quero fechar uma publi
          </a>
        </div>
      )}
    </div>
  );
}
