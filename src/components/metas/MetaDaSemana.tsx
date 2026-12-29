import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Flame, Minus, Plus, Target } from "lucide-react";
import type { Sequencia } from "@/lib/sequencia";
import { segundaDaSemana } from "@/lib/sequencia";
import {
  MARCOS_SEQUENCIA, fraseDaSemana, proximoMarco,
  type ProximaAcao, type ResumoSemana, type SugestaoMeta,
} from "@/lib/calendarioMetas";
import { tomVars } from "@/lib/visualCriador";
import { cn } from "@/lib/utils";

/* ═══════════════════════════════════════════════════════════════════════════
   META DA SEMANA E SEQUÊNCIA (Walter, 29/12/2026: "ajuste a página de
   calendários e metas pra ser mais útil").

   A pergunta que a pessoa traz pra esta tela é "estou em dia esta semana?".
   Antes a resposta morava só no Início; aqui havia metas de longo prazo e um
   calendário, sem ligar uma coisa na outra. Agora:
     · EstaSemana: quanto já saiu, quanto falta até domingo, os sete dias (o
       livre fica tracejado e leva pro dia no calendário) e UM próximo passo;
     · SequenciaERitmo: semanas seguidas com os marcos de 3, 7, 14 e 30, as
       últimas 8 semanas em barras contra a meta, e a meta ajustável com um
       toque, com sugestão que só aparece quando o histórico sustenta.
   A conta é a mesma da sequência do Início (lib/sequencia): semana de segunda
   a domingo no fuso de São Paulo. Nada novo no banco.
   ═══════════════════════════════════════════════════════════════════════════ */

const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const CARTAO = "rounded-[22px] border border-border bg-card p-4";

/* COMEMORAÇÃO CURTA E DISCRETA: oito pontinhos saem do ícone e somem em 0,7 s,
   uma vez por semana e por aparelho. Quem pediu menos movimento no sistema
   (prefers-reduced-motion) vê só o check, sem animação. Sem canvas nem confete
   de tela cheia: a Gabriela já reclamou que confete deixa o app lento. */
function useFestaDaSemana(conta: string, batida: boolean, hoje: string): boolean {
  const [festa, setFesta] = useState(false);
  useEffect(() => {
    if (!batida || !conta) return;
    const chave = `cria_meta_batida:${conta}`;
    const semana = segundaDaSemana(hoje);
    try {
      if (localStorage.getItem(chave) === semana) return;
      localStorage.setItem(chave, semana);
    } catch { return; }
    setFesta(true);
    const t = window.setTimeout(() => setFesta(false), 900);
    return () => window.clearTimeout(t);
  }, [batida, conta, hoje]);
  return festa;
}

const CORES_FESTA = ["#FFCF03", "#FF77B9", "#01A652", "#EA4918"];

export function EstaSemana({ resumo, temMeta, conta, hoje, acao, onAcao, onDia, onEscolherMeta, salvando }: {
  resumo: ResumoSemana;
  temMeta: boolean;
  /** Dona dos posts, pra comemorar uma vez por semana em cada conta. */
  conta: string;
  hoje: string;
  acao: ProximaAcao;
  onAcao: () => void;
  onDia: (dia: string) => void;
  onEscolherMeta: (n: number) => void;
  salvando: boolean;
}) {
  const semMovimento = useReducedMotion();
  const batida = temMeta && resumo.faltam === 0;
  const festa = useFestaDaSemana(conta, batida, hoje);

  if (!temMeta) {
    return (
      <section className={cn(CARTAO, "space-y-3")} style={tomVars("azul")} data-tour="metas-semana">
        <div className="flex items-center gap-3">
          <span className="tom-claro grid h-11 w-11 shrink-0 place-items-center rounded-2xl"><Target className="h-5 w-5" strokeWidth={2.4} /></span>
          <div className="min-w-0">
            <p className="font-display text-[1.1875rem] font-extrabold leading-tight">Quantos posts por semana?</p>
            <p className="text-[0.8125rem] font-body text-muted-foreground">Escolha e a gente mostra o que falta até domingo.</p>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-2" role="group" aria-label="Meta de posts por semana">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" disabled={salvando} onClick={() => onEscolherMeta(n)}
              className="tom-claro h-12 rounded-2xl font-display text-[1.125rem] font-extrabold tabular-nums active:scale-95 transition-transform disabled:opacity-50">{n}</button>
          ))}
        </div>
      </section>
    );
  }

  const pct = Math.min(100, Math.round((resumo.publicados / resumo.meta) * 100));
  return (
    <section className={cn(CARTAO, "space-y-3")} style={tomVars("azul")} data-tour="metas-semana">
      <div className="flex items-center gap-3">
        <span className={cn("relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl", batida ? "bg-[#01A652] text-white" : "tom-forte")}>
          {batida ? <Check className="h-6 w-6" strokeWidth={3} /> : <Target className="h-6 w-6" strokeWidth={2.4} />}
          {festa && !semMovimento && CORES_FESTA.concat(CORES_FESTA).map((cor, i) => {
            const ang = (i / 8) * Math.PI * 2;
            return (
              <motion.i key={i} aria-hidden className="pointer-events-none absolute h-2 w-2 rounded-full" style={{ background: cor }}
                initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                animate={{ x: Math.cos(ang) * 34, y: Math.sin(ang) * 34, opacity: 0, scale: 0.4 }}
                transition={{ duration: 0.7, ease: "easeOut" }} />
            );
          })}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.6875rem] font-body font-extrabold uppercase tracking-wide text-muted-foreground">Esta semana</p>
          <p className="font-display text-[1.75rem] font-extrabold leading-none tabular-nums">
            {resumo.publicados} <span className="text-[1rem] text-muted-foreground">de {plural(resumo.meta, "post", "posts")}</span>
          </p>
        </div>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={resumo.meta} aria-valuenow={Math.min(resumo.publicados, resumo.meta)}
        aria-label={`${resumo.publicados} de ${resumo.meta} posts publicados nesta semana`}>
        <i className={cn("block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none", batida ? "bg-[#01A652]" : "bg-[#0061EE]")} style={{ width: `${pct}%` }} />
      </div>

      <p className="text-[0.9375rem] font-body font-bold leading-snug" aria-live="polite">{fraseDaSemana(resumo)}</p>

      {/* Sete dias. Em 390px: 358 do cartão, menos 32 de respiro e 2 de linha
          = 324; seis vãos de 2px: (324 - 12) / 7 = 44,5px por dia. */}
      <ol className="grid grid-cols-7 gap-0.5" aria-label="Dias desta semana">
        {resumo.dias.map((d, i) => {
          const estado = d.publicados > 0 ? "saiu" : d.marcados > 0 ? "marcado" : d.buraco ? "livre" : "vazio";
          const leitura = estado === "saiu" ? plural(d.publicados, "publicado", "publicados") : estado === "marcado" ? plural(d.marcados, "marcado", "marcados") : estado === "livre" ? "dia livre" : "nada";
          return (
            <li key={d.dia}>
              <button type="button" onClick={() => onDia(d.dia)} aria-label={`${DIAS[i]}, ${leitura}`}
                className="flex h-14 w-full flex-col items-center justify-center gap-1 rounded-xl">
                <span className={cn("text-[0.6875rem] font-body font-extrabold leading-none", d.hoje ? "text-[#0047B3] dark:text-blue-300" : "text-muted-foreground")}>{d.hoje ? "hoje" : DIAS[i]}</span>
                <span className={cn("grid h-8 w-8 place-items-center rounded-full text-[0.75rem] font-body font-extrabold tabular-nums",
                  estado === "saiu" && "bg-[#01A652] text-white",
                  estado === "marcado" && "tom-claro",
                  estado === "livre" && "border-[1.5px] border-dashed border-[#0061EE] text-[#0047B3] dark:text-blue-300",
                  estado === "vazio" && "border border-border text-muted-foreground")}>
                  {estado === "saiu" ? <Check className="h-4 w-4" strokeWidth={3} /> : estado === "marcado" ? d.marcados : estado === "livre" ? <Plus className="h-4 w-4" strokeWidth={2.5} /> : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <button type="button" onClick={onAcao}
        className="tom-forte flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-[0.9375rem] font-body font-extrabold active:scale-[0.98] transition-transform">
        <span className="truncate">{acao.rotulo}</span> <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.5} />
      </button>
    </section>
  );
}

export function SequenciaERitmo({ seq, sugestao, onMeta, salvando }: {
  seq: Sequencia;
  sugestao: SugestaoMeta | null;
  onMeta: (n: number) => void;
  salvando: boolean;
}) {
  const { marco, faltam } = proximoMarco(seq.atual);
  const teto = Math.max(seq.meta, ...seq.semanas.map((s) => s.total), 1);
  return (
    <section className={cn(CARTAO, "space-y-4")} style={tomVars("azul")} data-tour="metas-sequencia">
      <div className="flex items-center gap-3">
        <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-2xl", seq.atual > 0 ? "bg-[#EA4918] text-white" : "border-2 border-dashed border-[#EA4918] text-[#EA4918]")}>
          <Flame className="h-6 w-6" strokeWidth={2.4} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[1.375rem] font-extrabold leading-tight tabular-nums">
            {seq.atual > 0 ? `${plural(seq.atual, "semana", "semanas")} ${seq.atual === 1 ? "na meta" : "seguidas"}` : "Comece sua sequência"}
          </p>
          <p className="text-[0.8125rem] font-body text-muted-foreground">
            {marco ? `${plural(faltam, "semana", "semanas")} pro marco de ${marco}.` : "Você passou de todos os marcos."} Maior: {seq.maior}.
          </p>
        </div>
      </div>

      <ol className="grid grid-cols-4 gap-2" aria-label="Marcos da sequência">
        {MARCOS_SEQUENCIA.map((m) => {
          const feito = seq.atual >= m;
          return (
            <li key={m} className={cn("flex h-12 flex-col items-center justify-center rounded-2xl text-[0.6875rem] font-body font-bold leading-none",
              feito ? "tom-forte" : m === marco ? "tom-claro" : "border border-dashed border-border text-muted-foreground")}>
              <span className="flex items-center gap-1 font-display text-[1.0625rem] font-extrabold tabular-nums">{feito && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{m}</span>
              <span className="mt-0.5">semanas</span>
            </li>
          );
        })}
      </ol>

      <div>
        <p className="mb-2 font-display text-[0.9375rem] font-extrabold">Últimas 8 semanas <span className="text-[0.75rem] font-body font-semibold text-muted-foreground">posts publicados</span></p>
        <div className="relative">
          {/* Linha da meta: quem passa dela bateu a semana. */}
          <span aria-hidden className="absolute inset-x-0 z-[1] border-t-2 border-dashed border-foreground/40" style={{ bottom: `${(seq.meta / teto) * 80}px` }} />
          <ol className="grid h-[100px] grid-cols-8 items-end gap-1.5" aria-label="Posts publicados nas últimas 8 semanas">
            {seq.semanas.map((s) => (
              <li key={s.inicio} className="flex h-full min-w-0 flex-col items-center justify-end" aria-label={`Semana de ${s.inicio.slice(8)}/${s.inicio.slice(5, 7)}: ${plural(s.total, "post", "posts")}`}>
                <span className="mb-0.5 text-[0.6875rem] font-body font-extrabold leading-none tabular-nums">{s.total > 0 ? s.total : ""}</span>
                <span className={cn("w-full max-w-[30px] rounded-t-md", s.batida ? "bg-[#01A652]" : s.atual ? "border-2 border-b-0 border-dashed border-[#0061EE] bg-[#EAF1FF] dark:bg-blue-500/20" : "bg-muted-foreground/30")}
                  style={{ height: s.total > 0 ? `${Math.max(6, (s.total / teto) * 80)}px` : "3px" }} />
              </li>
            ))}
          </ol>
        </div>
        <ol aria-hidden className="mt-1 grid grid-cols-8 gap-1.5 text-center text-[0.6875rem] font-body font-semibold text-muted-foreground">
          {seq.semanas.map((s, i) => {
            const mes = s.inicio.slice(5, 7);
            const mudou = i === 0 || seq.semanas[i - 1].inicio.slice(5, 7) !== mes;
            return <li key={s.inicio} className="truncate">{s.atual ? "esta" : mudou ? MESES[Number(mes) - 1] : ""}</li>;
          })}
        </ol>
        <p className="mt-1 text-[0.75rem] font-body text-muted-foreground">Verde bateu a meta. A linha tracejada é a meta de {plural(seq.meta, "post", "posts")}.</p>
      </div>

      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-[0.875rem] font-body font-bold">Meta por semana</p>
        <button type="button" onClick={() => onMeta(seq.meta - 1)} disabled={salvando || seq.meta <= 1} aria-label="Diminuir a meta"
          className="tom-claro grid h-11 w-11 shrink-0 place-items-center rounded-2xl disabled:opacity-40"><Minus className="h-4 w-4" strokeWidth={2.5} /></button>
        <span className="w-9 text-center font-display text-[1.375rem] font-extrabold tabular-nums" aria-live="polite" aria-label={`${plural(seq.meta, "post", "posts")} por semana`}>{seq.meta}</span>
        <button type="button" onClick={() => onMeta(seq.meta + 1)} disabled={salvando || seq.meta >= 7} aria-label="Aumentar a meta"
          className="tom-claro grid h-11 w-11 shrink-0 place-items-center rounded-2xl disabled:opacity-40"><Plus className="h-4 w-4" strokeWidth={2.5} /></button>
      </div>

      {sugestao && (
        <div className="rounded-2xl border border-dashed border-border p-3">
          <p className="text-[0.8125rem] font-body">
            {sugestao.motivo === "baixar"
              ? <>Nas últimas 4 semanas saíram em média <b>{String(sugestao.media).replace(".", ",")} por semana</b> e a meta de {seq.meta} não foi batida. Uma meta que você bate mantém a sequência viva.</>
              : <>Você bateu a meta com folga nas últimas 4 semanas (média de <b>{String(sugestao.media).replace(".", ",")} por semana</b>). Dá pra subir.</>}
          </p>
          <button type="button" onClick={() => onMeta(sugestao.nova)} disabled={salvando}
            className="tom-claro mt-2 h-11 w-full rounded-2xl text-[0.8125rem] font-body font-extrabold disabled:opacity-50">
            Mudar a meta pra {plural(sugestao.nova, "post", "posts")} por semana
          </button>
        </div>
      )}
    </section>
  );
}
