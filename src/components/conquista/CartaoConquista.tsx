import { useEffect, type CSSProperties } from "react";
import { CheckCheck, Flame, Palette, Send, Sparkles, Target, type LucideIcon } from "lucide-react";
import type { Momento } from "@/lib/conquista";
import { tomVars } from "@/lib/visualCriador";
import type { ConquistaNaTela } from "./celebrar";
import "./conquista.css";

/* O CARTÃO DA CONQUISTA (Walter, 29/12/2026). Desce do topo, fica uns 3 s e
   some sozinho. Não recebe toque (pointer-events-none na camada inteira): o que
   está embaixo continua clicável, e por ser `fixed` não empurra nada na tela.
   Os grãos são 14 quadradinhos animados só com CSS, sem canvas nem biblioteca:
   a Gabriela já reclamou (09/10/2026) que o confete de tela cheia deixava o app
   lento. Quem pediu menos movimento no aparelho vê só o cartão, parado. */

const ICONE: Record<Momento, LucideIcon> = {
  meta_semana: Target,
  sequencia_cresceu: Flame,
  post_publicado: Send,
  primeiro_post: Sparkles,
  tarefas_do_dia: CheckCheck,
  brandbook_completo: Palette,
};

const CORES = ["#FFCF03", "#FF77B9", "#01A652", "#EA4918", "#0061EE"];
const TOTAL = 14;
/* Posições fixas (sem sorteio a cada festa): um leque em volta do ícone, mais
   aberto pros lados e pra baixo, porque o cartão fica colado no topo. */
const GRAOS = Array.from({ length: TOTAL }, (_, i) => {
  const ang = (i / TOTAL) * Math.PI * 2 + 0.3;
  const raio = 46 + (i % 3) * 16;
  return {
    cor: CORES[i % CORES.length],
    redondo: i % 2 === 0,
    estilo: {
      "--dx": `${Math.round(Math.cos(ang) * raio * 1.25)}px`,
      "--dy": `${Math.round(Math.sin(ang) * raio * 0.8 + 18)}px`,
      "--giro": `${i % 2 === 0 ? 160 : -200}deg`,
    } as CSSProperties,
  };
});

/* Com menos movimento o index.css zera a duração de toda animação, então o
   cartão não usa animação nenhuma e sai por tempo. */
const TEMPO_PARADO_MS = 2800;

function pediuMenosMovimento(): boolean {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

export default function CartaoConquista({ c, onFim }: { c: ConquistaNaTela; onFim: () => void }) {
  const calmo = pediuMenosMovimento();
  const Icone = ICONE[c.momento];

  useEffect(() => {
    if (!calmo) return;
    const t = window.setTimeout(onFim, TEMPO_PARADO_MS);
    return () => window.clearTimeout(t);
  }, [calmo, onFim]);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[130] flex justify-center px-4"
      style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 12px)" }}>
      <div role="status" aria-live="polite" style={tomVars(c.tom)}
        onAnimationEnd={(e) => { if (e.target === e.currentTarget) onFim(); }}
        className={`flex w-full max-w-[358px] items-center gap-3 rounded-[22px] border border-border bg-card px-4 py-3 shadow-[0_10px_30px_rgba(0,0,0,0.14)] ${calmo ? "" : "conquista-cartao"}`}>
        <span className="relative shrink-0">
          <span className={`tom-forte grid h-11 w-11 place-items-center rounded-2xl ${calmo ? "" : "conquista-icone"}`}>
            <Icone className="h-5 w-5" strokeWidth={2.4} aria-hidden />
          </span>
          {!calmo && GRAOS.map((g, i) => (
            <i key={i} aria-hidden className="conquista-grao"
              style={{ ...g.estilo, background: g.cor, borderRadius: g.redondo ? 9999 : 2 }} />
          ))}
        </span>
        <span className="relative z-[1] min-w-0">
          <span className="block font-display text-[1.0625rem] font-extrabold leading-tight text-foreground">{c.titulo}</span>
          <span className="block text-[0.8125rem] font-body leading-snug text-muted-foreground">{c.linha}</span>
        </span>
      </div>
    </div>
  );
}
