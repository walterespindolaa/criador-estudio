import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Post } from "@/hooks/usePosts";
import { hojeBR, parseDateOnly } from "@/lib/date-br";
import { FORMAT_DOT_CLASS, formatColorVars } from "@/lib/format-colors";
import { cn } from "@/lib/utils";

/* CALENDÁRIO EM CADERNINHO (Walter, 28/12/2026: "o calendário acho que dá pra
   pegar mais do que temos hoje... eu curto a pegada de ser caderninho";
   mockup aprovado). A página "Calendário & Metas" não tinha calendário: agora
   abre com o mês num caderno de espiral, uma bolinha por post na cor do
   formato e, ao tocar no dia, a folha pautada com o que sai nele. Só leitura:
   mudar data continua no Criando, que é onde o post mora. */

const SEMANA = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const chaveDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function Espiral({ argolas = 12 }: { argolas?: number }) {
  return (
    <div aria-hidden className="relative z-[1] -mb-[9px] flex h-[18px] justify-around px-4">
      {Array.from({ length: argolas }, (_, i) => (
        <span key={i} className="h-[18px] w-[9px] rounded-[5px] bg-[#C9C2B2] shadow-[inset_0_-3px_0_rgba(0,0,0,.12)] dark:bg-[#5b564c]" />
      ))}
    </div>
  );
}

/** Fundo de folha pautada com a margem vermelha, pra repetir em cada folha. */
export const PAUTA = {
  backgroundImage: "linear-gradient(90deg, transparent 30px, #F3B7B0 30px 31.5px, transparent 31.5px), repeating-linear-gradient(transparent 0 27px, rgba(201,182,150,.35) 27px 28px)",
};

export function CalendarioCaderno({ posts }: { posts: Post[] }) {
  const navigate = useNavigate();
  const hoje = hojeBR();
  const [mes, setMes] = useState(() => { const d = parseDateOnly(hoje); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [dia, setDia] = useState(hoje);

  const porDia = useMemo(() => {
    const m = new Map<string, Post[]>();
    for (const p of posts) {
      if (!p.scheduled_date) continue;
      const k = p.scheduled_date.slice(0, 10);
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  }, [posts]);

  // Grade começando na segunda, como o calendário do celular no Brasil.
  const casas = useMemo(() => {
    const vazio = (mes.getDay() + 6) % 7;
    const total = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    return [...Array(vazio).fill(null), ...Array.from({ length: total }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), i + 1))] as (Date | null)[];
  }, [mes]);

  const doDia = porDia.get(dia) ?? [];
  const dDia = parseDateOnly(dia);
  const nomeDia = dDia.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const mudarMes = (n: number) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1));

  return (
    <div className="space-y-4">
      <div>
        <Espiral />
        <section className="rounded-[22px] border border-border bg-card px-3.5 pb-3.5 pt-6">
          <div className="mb-2.5 flex items-center gap-2">
            <button type="button" onClick={() => mudarMes(-1)} aria-label="Mês anterior"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border"><ChevronLeft className="h-4 w-4" /></button>
            <p className="flex-1 text-center font-display text-[1.1875rem] font-extrabold">{MESES[mes.getMonth()]} de {mes.getFullYear()}</p>
            <button type="button" onClick={() => mudarMes(1)} aria-label="Próximo mês"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <div className="mb-1 grid grid-cols-7 text-center text-[0.6875rem] font-body font-extrabold text-muted-foreground">
            {SEMANA.map((s) => <span key={s}>{s}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {casas.map((d, i) => {
              if (!d) return <span key={`v${i}`} className="h-11" />;
              const k = chaveDia(d);
              const lista = porDia.get(k) ?? [];
              const ehHoje = k === hoje;
              const escolhido = k === dia;
              return (
                <button key={k} type="button" onClick={() => setDia(k)} aria-pressed={escolhido}
                  aria-label={`${d.getDate()}, ${lista.length} ${lista.length === 1 ? "post" : "posts"}`}
                  className={cn("flex h-11 flex-col items-center justify-center gap-[3px] rounded-xl text-[0.8125rem] font-body font-extrabold transition-colors",
                    ehHoje ? "bg-[#0061EE] text-white" : escolhido ? "bg-[#EAF1FF] text-[#0047B3] dark:bg-blue-500/20 dark:text-blue-200" : "text-foreground")}>
                  {d.getDate()}
                  <span className="flex h-[7px] gap-[2px]">
                    {lista.slice(0, 3).map((p) => (
                      <span key={p.id} className={cn("h-[6px] w-[6px] rounded-full", ehHoje ? "bg-white" : FORMAT_DOT_CLASS)} style={formatColorVars(p.format)} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <section className="rounded-[22px] border border-border bg-card py-3.5 pl-11 pr-4" style={PAUTA}>
        <p className="font-display text-[1.0625rem] font-extrabold leading-7 first-letter:uppercase">
          {nomeDia} {dia === hoje && <span className="text-[0.75rem] text-[#0047B3] dark:text-blue-300">hoje</span>}
        </p>
        {doDia.length === 0 ? (
          <p className="text-[0.875rem] font-body leading-7 text-muted-foreground">Nada marcado.</p>
        ) : (
          <ul>
            {doDia.map((p) => (
              <li key={p.id} className="flex items-center gap-2 text-[0.875rem] font-body font-bold leading-7">
                <span className={cn("h-2 w-2 shrink-0 rounded-full", FORMAT_DOT_CLASS)} style={formatColorVars(p.format)} />
                <span className="truncate">{p.title || "Sem título"}</span>
                {p.scheduled_time && <span className="ml-auto shrink-0 text-[0.75rem] font-semibold text-muted-foreground">{p.scheduled_time.slice(0, 5)}</span>}
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => navigate("/app/criando")}
          className="inline-flex items-center gap-1 text-[0.8125rem] font-body font-extrabold leading-7 text-[#0047B3] dark:text-blue-300">
          <Plus className="h-3.5 w-3.5" /> marcar post no Criando
        </button>
      </section>
    </div>
  );
}
