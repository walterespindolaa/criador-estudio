import { ArrowRight, Check, Copy, Download, Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/* A MARCA EM UMA FOLHA (Walter, 29/12/2026: "melhore a página do media kit e
   biblioteca e talvez o brandbook, tudo na pegada do Refero").

   O Brandbook abria direto num formulário: contador "12/30 respondidas", a
   barra de importar e as abas. A pessoa respondia trinta perguntas e não via
   em lugar nenhum o resultado, nem o motivo de responder. Este cartão é a
   resposta: a marca lida como uma folha só (nome, nicho, a promessa em uma
   linha, o tom em etiquetas, as cores em amostras), o quanto falta, e o
   próximo item que falta a um toque. O que está vazio aparece tracejado e
   leva direto ao campo, em vez de sumir.

   Fica pronto quando tudo foi preenchido: o medidor vira o selo "Marca
   pronta" na cor cheia. É o momento de entrega que a tela não tinha. */

export type CorDoResumo = { id: string; hex: string; nome: string };

type Props = {
  nome: string;
  nicho: string | null;
  avatarUrl: string | null;
  promessa: string;
  tons: string[];
  cores: CorDoResumo[];
  fontes: string[];
  feitas: number;
  total: number;
  porcento: number;
  /** O próximo item em branco, já em palavras. Null quando não falta nada. */
  proximo: string | null;
  onProximo: () => void;
  /** Leva ao campo que preenche um pedaço vazio do cartão. */
  onPreencher: (pedaco: "promessa" | "tom" | "cor") => void;
  onCopiarCor: (hex: string) => void;
  onCopiarResumo: () => void;
  onPdf: () => void;
  exportando: boolean;
  /** Acabou de completar nesta visita: o selo entra com um pulo curto. */
  acabouDeCompletar: boolean;
};

const VAZIO = "inline-flex min-h-11 items-center rounded-2xl border border-dashed border-border px-3 text-left text-[0.8125rem] font-body font-semibold text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors";

export function ResumoDaMarca({
  nome, nicho, avatarUrl, promessa, tons, cores, fontes, feitas, total, porcento, proximo,
  onProximo, onPreencher, onCopiarCor, onCopiarResumo, onPdf, exportando, acabouDeCompletar,
}: Props) {
  const pronta = total > 0 && feitas >= total;
  const inicial = (nome.trim()[0] ?? "C").toUpperCase();

  return (
    <section data-tour="brandbook-hub" className="rounded-[22px] bg-card border border-border p-4 sm:p-5 min-w-0">
      <div className="flex items-center gap-3">
        {avatarUrl ? (
          <img src={avatarUrl} alt="" loading="lazy" decoding="async" className="h-12 w-12 shrink-0 rounded-2xl border border-border object-cover" />
        ) : (
          <span className="tom-forte grid h-12 w-12 shrink-0 place-items-center rounded-2xl font-display text-xl font-extrabold">{inicial}</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-extrabold leading-tight text-foreground">{nome || "Sua marca"}</p>
          <p className="truncate text-[0.8125rem] font-body text-muted-foreground">{nicho?.trim() || "Nicho ainda não definido"}</p>
        </div>
        {pronta && (
          <span className={cn(
            "tom-forte inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[0.75rem] font-body font-extrabold",
            acabouDeCompletar && "animate-in zoom-in-50 duration-500",
          )}>
            <Check className="h-3.5 w-3.5" strokeWidth={3} /> Marca pronta
          </span>
        )}
      </div>

      <div className="mt-3.5">
        {promessa ? (
          <p className="font-display text-[1.0625rem] font-bold leading-snug text-foreground line-clamp-4 [overflow-wrap:anywhere]">{promessa}</p>
        ) : (
          <button type="button" onClick={() => onPreencher("promessa")} className={cn(VAZIO, "w-full")}>
            Escreva sua promessa em uma linha
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {tons.length > 0 ? tons.map((t) => (
          <span key={t} className="tom-claro inline-flex max-w-full items-center rounded-full px-3 py-1.5 text-[0.8125rem] font-body font-bold [overflow-wrap:anywhere]">{t}</span>
        )) : (
          <button type="button" onClick={() => onPreencher("tom")} className={VAZIO}>Dê o tom em poucas palavras</button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {cores.length > 0 ? cores.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onCopiarCor(c.hex)}
            aria-label={`Copiar ${c.hex}`}
            title={c.nome}
            className="grid h-11 w-11 place-items-center"
          >
            <span className="block h-9 w-9 rounded-full border border-border" style={{ backgroundColor: c.hex }} />
          </button>
        )) : (
          <button type="button" onClick={() => onPreencher("cor")} className={VAZIO}>Escolha as cores da marca</button>
        )}
        {fontes.length > 0 && (
          <span className="min-w-0 truncate pl-1 text-[0.8125rem] font-body text-muted-foreground">{fontes.join(" · ")}</span>
        )}
      </div>

      {/* O medidor some quando a marca fica pronta: o selo do topo já diz isso. */}
      {!pronta && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-base font-extrabold tabular-nums text-foreground">{porcento}% pronta</span>
            <span className="text-[0.75rem] font-body tabular-nums text-muted-foreground">{feitas} de {total}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcento}>
            <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${porcento}%`, background: "var(--tom-forte)" }} />
          </div>
          {proximo && (
            <button type="button" onClick={onProximo} className="tom-forte mt-3 flex min-h-11 w-full items-center gap-2 rounded-2xl px-3.5 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block text-[0.6875rem] font-body font-extrabold uppercase tracking-wide opacity-80">Próximo que falta</span>
                <span className="block truncate text-[0.875rem] font-body font-bold">{proximo}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.5} />
            </button>
          )}
        </div>
      )}

      <p className="mt-3 flex items-start gap-1.5 text-[0.75rem] font-body leading-snug text-muted-foreground">
        <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
        A Cria IA lê esta folha em toda ideia, legenda, roteiro e no Cria Plano. O conector de IA também.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={onCopiarResumo} className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-border bg-background px-3 text-[0.8125rem] font-body font-bold text-foreground">
          <Copy className="h-4 w-4 shrink-0" /> <span className="truncate">Copiar resumo</span>
        </button>
        <button type="button" onClick={onPdf} disabled={exportando} aria-label="Baixar PDF do brandbook" className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-border bg-background px-3 text-[0.8125rem] font-body font-bold text-foreground disabled:opacity-50">
          {exportando ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />}
          <span className="truncate">{exportando ? "Gerando" : "Baixar PDF"}</span>
        </button>
      </div>
    </section>
  );
}
