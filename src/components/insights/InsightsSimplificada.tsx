import { useMemo } from "react";
import { Clock, ExternalLink, Eye, Heart, Magnet, Users } from "lucide-react";
import type { MediaInsight } from "@/hooks/useSocialInsights";
import { formatMediaLabel, interacoesDe } from "@/components/insights/insightsUtils";
import { TOM, tomVars } from "@/lib/visualCriador";

/* INSIGHTS SIMPLIFICADA (Walter, 28/12/2026: "gostei das duas versões de
   insights, poderíamos até fazer versão completa e versão simplificada";
   mockup aprovado). Quem só quer saber "como foi meu mês" abre e lê em 10
   segundos: a capa escura com o resumo, os 3 posts que mais alcançaram,
   quando postar e o gancho que mais segura. O resto (cruzamentos, público,
   stories, tabela) continua na Completa, a um toque.
   Tudo aqui sai dos mesmos dados da Completa, sem chamada nova. */

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const fmt = (n: number | null | undefined) => (n == null ? "-" : n.toLocaleString("pt-BR"));
const alcance = (mi: MediaInsight) => Number(mi.metrics?.reach ?? 0);

/** Média de alcance por grupo, só com grupos de 2 posts ou mais (1 post sozinho mente). */
function melhorGrupo(lista: MediaInsight[], chave: (d: Date) => number): number | null {
  const g = new Map<number, { soma: number; n: number }>();
  for (const mi of lista) {
    if (!mi.posted_at) continue;
    const k = chave(new Date(mi.posted_at));
    const v = g.get(k) ?? { soma: 0, n: 0 };
    g.set(k, { soma: v.soma + alcance(mi), n: v.n + 1 });
  }
  let melhor: number | null = null;
  let media = -1;
  for (const [k, v] of g) {
    if (v.n < 2) continue;
    if (v.soma / v.n > media) { media = v.soma / v.n; melhor = k; }
  }
  return melhor;
}

export function InsightsSimplificada({ media, seguidores, deltaSeguidores, alcance30, interacoes30, frase, onCompleta }: {
  media: MediaInsight[];
  seguidores: number | null;
  deltaSeguidores: number | null;
  alcance30: number;
  interacoes30: number;
  frase?: string | null;
  onCompleta: () => void;
}) {
  const r = useMemo(() => {
    const agora = Date.now();
    const doMes = media.filter((mi) => mi.posted_at && new Date(mi.posted_at).getTime() >= agora - 30 * 86400000);
    const base = doMes.length >= 3 ? doMes : media;
    const top3 = [...base].sort((a, b) => alcance(b) - alcance(a)).slice(0, 3);
    // Quando postar: olha os últimos 90 dias, que dá amostra sem misturar fases antigas.
    const recentes = media.filter((mi) => mi.posted_at && new Date(mi.posted_at).getTime() >= agora - 90 * 86400000);
    const dia = melhorGrupo(recentes, (d) => d.getDay());
    const faixa = melhorGrupo(recentes, (d) => Math.floor(d.getHours() / 2) * 2);
    // Gancho que mais prende: o reel com maior tempo médio assistido.
    const reels = media.filter((mi) => Number(mi.metrics?.ig_reels_avg_watch_time ?? 0) > 0);
    const gancho = reels.sort((a, b) => Number(b.metrics?.ig_reels_avg_watch_time ?? 0) - Number(a.metrics?.ig_reels_avg_watch_time ?? 0))[0] ?? null;
    return { top3, dia, faixa, gancho, postsMes: doMes.length };
  }, [media]);

  const segundos = r.gancho ? Math.round(Number(r.gancho.metrics?.ig_reels_avg_watch_time ?? 0) / 1000) : 0;
  const textoGancho = r.gancho ? (r.gancho.posts?.hook || r.gancho.caption || "").split("\n")[0].slice(0, 90) : "";
  const mes = new Date().toLocaleDateString("pt-BR", { month: "long" });

  return (
    <div className="mt-4 space-y-4">
      {/* CAPA: o mês em uma olhada. */}
      <section className="relative overflow-hidden rounded-[26px] bg-[#141210] p-5 text-white sm:p-6">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-[#EA4918]" />
        <span aria-hidden className="pointer-events-none absolute right-14 top-20 h-10 w-10 rotate-12 rounded-xl bg-[#FFCF03]" />
        <p className="relative text-[0.6875rem] font-body font-extrabold uppercase tracking-wide text-white/60">Seu mês até agora</p>
        <p className="relative mt-1 max-w-[80%] font-display text-[1.5rem] font-extrabold leading-tight first-letter:uppercase">
          {frase || `${mes}: ${r.postsMes} ${r.postsMes === 1 ? "post" : "posts"} e ${fmt(alcance30)} de alcance.`}
        </p>
        <div className="relative mt-4 grid grid-cols-3 gap-2">
          {[
            { Icone: Users, rotulo: "seguidores", valor: fmt(seguidores), extra: deltaSeguidores != null ? `${deltaSeguidores >= 0 ? "+" : ""}${fmt(deltaSeguidores)} em 30 dias` : null, tom: "rosa" as const },
            { Icone: Eye, rotulo: "alcance", valor: fmt(alcance30), extra: "30 dias", tom: "azul" as const },
            { Icone: Heart, rotulo: "interações", valor: fmt(interacoes30), extra: "30 dias", tom: "amarelo" as const },
          ].map(({ Icone, rotulo, valor, extra, tom }) => (
            <div key={rotulo} className="tom-claro min-w-0 rounded-2xl p-2.5" style={tomVars(tom)}>
              <Icone className="h-4 w-4" strokeWidth={2.2} />
              <p className="mt-1 truncate font-display text-[1.25rem] font-extrabold leading-none tabular-nums">{valor}</p>
              <p className="mt-0.5 text-[0.6875rem] font-body font-bold opacity-80">{rotulo}</p>
              {extra && <p className="truncate text-[0.625rem] font-body font-semibold opacity-65">{extra}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* TOP 3: mesmo jeito de grade do perfil do Instagram. */}
      {r.top3.length > 0 && (
        <section className="overflow-hidden rounded-[22px] border border-border bg-card" style={tomVars("laranja")}>
          <p className="tom-forte flex h-12 items-center px-4 font-display text-[1rem] font-extrabold">Os 3 que mais alcançaram</p>
          <div className="grid grid-cols-3 gap-2 p-3">
            {r.top3.map((mi, i) => (
              <a key={mi.id} href={mi.permalink ?? undefined} target="_blank" rel="noreferrer" className="group min-w-0">
                <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-muted">
                  {mi.thumbnail_url && <img src={mi.thumbnail_url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
                  <span className="absolute left-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full font-display text-[0.8125rem] font-extrabold"
                    style={{ background: TOM.laranja.forte, color: TOM.laranja.sobre }}>{i + 1}</span>
                  {mi.permalink && <ExternalLink className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-white drop-shadow" />}
                </div>
                <p className="mt-1.5 font-display text-[0.9375rem] font-extrabold leading-none tabular-nums">{fmt(alcance(mi))}</p>
                <p className="truncate text-[0.6875rem] font-body text-muted-foreground">{formatMediaLabel(mi.media_type)} · {fmt(interacoesDe(mi.metrics))} interações</p>
              </a>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {/* QUANDO POSTAR */}
        <section className="overflow-hidden rounded-[22px] border border-border bg-card" style={tomVars("verde")}>
          <p className="tom-forte flex h-12 items-center gap-2 px-4 font-display text-[1rem] font-extrabold"><Clock className="h-4 w-4" /> Quando postar</p>
          <div className="p-4">
            {r.dia != null || r.faixa != null ? (
              <>
                <p className="font-display text-[1.25rem] font-extrabold leading-tight first-letter:uppercase">
                  {r.dia != null ? DIAS[r.dia] : "Qualquer dia"}{r.faixa != null ? `, entre ${r.faixa}h e ${r.faixa + 2}h` : ""}
                </p>
                <p className="mt-1 text-[0.8125rem] font-body text-muted-foreground">Foi onde seus posts dos últimos 90 dias alcançaram mais, em média.</p>
              </>
            ) : (
              <p className="text-[0.8125rem] font-body text-muted-foreground">Precisa de mais posts pra dizer com segurança. Continua postando que aparece aqui.</p>
            )}
          </div>
        </section>

        {/* GANCHO QUE MAIS PRENDE */}
        <section className="overflow-hidden rounded-[22px] border border-border bg-card" style={tomVars("lilas")}>
          <p className="tom-forte flex h-12 items-center gap-2 px-4 font-display text-[1rem] font-extrabold"><Magnet className="h-4 w-4" /> O gancho que mais prende</p>
          <div className="p-4">
            {r.gancho ? (
              <>
                <p className="line-clamp-2 font-display text-[1.0625rem] font-extrabold leading-snug">“{textoGancho || "Reel sem legenda"}”</p>
                <p className="mt-1 text-[0.8125rem] font-body text-muted-foreground">Segura as pessoas {segundos}s em média. Repete a primeira frase nesse formato.</p>
              </>
            ) : (
              <p className="text-[0.8125rem] font-body text-muted-foreground">Aparece quando você tiver reels com tempo assistido no Instagram.</p>
            )}
          </div>
        </section>
      </div>

      <button type="button" onClick={onCompleta}
        className="flex h-12 w-full items-center justify-center rounded-2xl border border-border bg-card text-[0.875rem] font-body font-extrabold active:scale-[0.99] transition-transform">
        Ver a versão completa
      </button>
    </div>
  );
}
