import { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, PenLine, Repeat2, RotateCcw } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PlatformIcon } from "@/components/shared/PlatformIcon";
import { Capa } from "@/components/historico/Capa";
import type { PostHistorico } from "@/hooks/useHistorico";
import { FORMAT_LABELS } from "@/lib/constants";
import { FORMAT_CHIP_SOLID_CLASS, formatColorVars } from "@/lib/format-colors";
import { compacto, temNumeros, type Numeros } from "@/lib/historico";
import { cn } from "@/lib/utils";
import { tomVars } from "@/lib/visualCriador";

/* O POST E OS NÚMEROS DELE (Walter, 29/12/2026: o Histórico como memória de
   tudo que foi publicado). Antes o item da lista só tinha "Reaproveitar" e
   "Ver no Instagram": pra lembrar o gancho ou a legenda de um post antigo era
   preciso ir até o quadro. Aqui abre tudo num toque: números, gancho, legenda
   e as saídas (reaproveitar noutra rede, repostar com gancho novo, abrir).
   A ficha abre num portal, fora da tela, então leva as cores do tom junto. */

type Props = {
  post: PostHistorico | null;
  numeros: Numeros | null;
  capa: string | null;
  link: string | null;
  pilar: string | null;
  /** Uma linha sobre o resultado do post; `bom` pinta de verde (acima da média). */
  motivo: { texto: string; bom: boolean } | null;
  onFechar: () => void;
  onReaproveitar: (modo: "repurpose" | "recycle") => void;
};

const quando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "sem data";

export function DetalheDoPost({ post, numeros, capa, link, pilar, motivo, onFechar, onReaproveitar }: Props) {
  const [tudo, setTudo] = useState(false);
  const n = numeros;
  const lista: [string, string][] = n ? ([
    ["alcance", n.alcance != null ? compacto(n.alcance) : null],
    ["visualizações", n.views != null ? compacto(n.views) : null],
    ["salvos", n.salvos != null ? compacto(n.salvos) : null],
    ["compart.", n.compart != null ? compacto(n.compart) : null],
    ["curtidas", n.curtidas != null ? compacto(n.curtidas) : null],
    ["comentários", n.coment != null ? compacto(n.coment) : null],
    ["seguidores", n.seguidores != null ? `${n.seguidores > 0 ? "+" : ""}${n.seguidores.toLocaleString("pt-BR")}` : null],
    ["tempo médio", n.tempoMedio != null ? `${n.tempoMedio.toLocaleString("pt-BR")} s` : null],
    ["pularam no começo", n.pularam != null ? `${Math.round(n.pularam)}%` : null],
  ] as [string, string | null][]).filter((x): x is [string, string] => x[1] != null) : [];

  return (
    <Sheet open={!!post} onOpenChange={(o) => { if (!o) { setTudo(false); onFechar(); } }}>
      <SheetContent side="bottom" className="mx-auto max-h-[90dvh] w-full overflow-y-auto rounded-t-[28px] p-0 md:max-w-xl">
        {post && (
          <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" style={tomVars("verde")}>
            <SheetHeader className="space-y-0 pr-10 text-left">
              <div className="flex items-start gap-3">
                <Capa src={capa} formato={post.format} className="w-20" />
                <div className="min-w-0 flex-1">
                  <SheetTitle className="font-display text-[1.25rem] font-extrabold leading-tight text-foreground">{post.title || "Sem título"}</SheetTitle>
                  <SheetDescription className="mt-1 text-[0.8125rem] font-body text-muted-foreground">{quando(post.published_at)}</SheetDescription>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2.5 py-1 text-[0.6875rem] font-body font-extrabold ${FORMAT_CHIP_SOLID_CLASS}`} style={formatColorVars(post.format)}>{FORMAT_LABELS[post.format ?? ""] ?? post.format ?? "Post"}</span>
                    <PlatformIcon platform={post.platform ?? "instagram"} size="sm" />
                    {pilar && <span className="truncate rounded-full bg-muted px-2.5 py-1 text-[0.6875rem] font-body font-bold text-foreground">{pilar}</span>}
                  </div>
                </div>
              </div>
            </SheetHeader>

            {n && temNumeros(n) && lista.length > 0 ? (
              <>
                {motivo && <p className={cn("mt-4 font-display text-[1rem] font-extrabold leading-tight", motivo.bom ? "text-[color:var(--tom-texto)] dark:text-emerald-400" : "text-muted-foreground")}>{motivo.texto}</p>}
                <dl className="mt-3 grid grid-cols-3 gap-2">
                  {lista.map(([rot, val]) => (
                    <div key={rot} className="rounded-2xl bg-muted/60 p-2.5">
                      <dd className="font-display text-[1.125rem] font-extrabold leading-none tabular-nums text-foreground">{val}</dd>
                      <dt className="mt-1 text-[0.6875rem] font-body leading-tight text-muted-foreground">{rot}</dt>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="mt-4 rounded-2xl border border-dashed border-border p-3 text-[0.8125rem] font-body leading-snug text-muted-foreground">
                Este post ainda não tem números. Ligue ele ao Instagram em <Link to="/app/insights" className="-my-3.5 inline-block py-3.5 font-extrabold text-foreground underline">Insights</Link> ou preencha o resultado no post.
              </p>
            )}

            {post.hook && (
              <div className="mt-4">
                <p className="text-[0.6875rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">Gancho</p>
                <p className="mt-1 text-[0.9375rem] font-body font-semibold leading-snug text-foreground">{post.hook}</p>
              </div>
            )}
            {post.caption && (
              <div className="mt-4">
                <p className="text-[0.6875rem] font-body font-extrabold uppercase tracking-wider text-muted-foreground">Legenda</p>
                <p className={`mt-1 whitespace-pre-line text-[0.875rem] font-body leading-relaxed text-foreground/90 ${tudo ? "" : "line-clamp-5"}`}>{post.caption}</p>
                {post.caption.length > 260 && (
                  <button type="button" onClick={() => setTudo((v) => !v)} className="mt-1 inline-flex h-11 items-center text-[0.8125rem] font-body font-extrabold text-foreground underline">
                    {tudo ? "Mostrar menos" : "Ler a legenda inteira"}
                  </button>
                )}
              </div>
            )}

            <div className="mt-5 grid gap-2">
              <button type="button" onClick={() => onReaproveitar("repurpose")} className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-foreground px-4 text-[0.9375rem] font-body font-extrabold text-background">
                <Repeat2 className="h-4 w-4" /> Reaproveitar em outra rede
              </button>
              <button type="button" onClick={() => onReaproveitar("recycle")} className="tom-claro inline-flex h-11 items-center justify-center gap-2 rounded-2xl px-4 text-[0.8125rem] font-body font-extrabold">
                <RotateCcw className="h-4 w-4" /> Repostar com gancho novo
              </button>
              <div className={link ? "grid grid-cols-2 gap-2" : "grid gap-2"}>
                {link && (
                  <a href={link} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-border px-3 text-[0.8125rem] font-body font-extrabold text-foreground">
                    <ExternalLink className="h-4 w-4" /> Ver no Instagram
                  </a>
                )}
                <Link to={`/app/criando?post=${post.id}`} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-border px-3 text-[0.8125rem] font-body font-extrabold text-foreground">
                  <PenLine className="h-4 w-4" /> Abrir o post
                </Link>
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
