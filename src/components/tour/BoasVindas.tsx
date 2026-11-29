/**
 * BoasVindas, o mini tutorial que abre uma vez depois do cadastro inicial.
 * Cinco telas com print real do app e uma última apontando pro "?" da barra.
 * Roteiro e regras em src/lib/tours/boasVindas.ts.
 *
 * Fluido e com a cara do Cria (Walter, 29/11/2026: "ajuste pra ser fluido por
 * favor isso q vc ta fazendo, com a cara do cria tbm"): cada tela tem uma cor
 * da marca, as formas do fundo trocam de cor e de lugar devagar, o conteúdo
 * desliza pro lado certo (avançar ou voltar), dá pra arrastar com o dedo, e o
 * tutorial entra e sai com um fade em vez de piscar.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { BOAS_VINDAS, type VarianteBoasVindas } from "@/lib/tours/boasVindas";

type Caixa = { top: number; left: number; width: number; height: number };

/* As cinco cores do Cria, uma por tela. `tinta` é a cor do texto em cima dela. */
const CORES = [
  { fundo: "#EA4918", tinta: "#FFFFFF", par: "#FFCF03" },
  { fundo: "#FF77B9", tinta: "#0A0A0A", par: "#0061EE" },
  { fundo: "#0061EE", tinta: "#FFFFFF", par: "#FF77B9" },
  { fundo: "#01A652", tinta: "#FFFFFF", par: "#FFCF03" },
  { fundo: "#FFCF03", tinta: "#0A0A0A", par: "#EA4918" },
];
/* Forma orgânica dos boards do Cria (a mesma dos stories e dos anúncios). */
const FORMA = "M70 60C150-10 300 0 350 90c50 90 20 160-40 210-60 50-170 70-240 20S-10 140 70 60z";
/* Onde as duas formas ficam em cada tela: elas passeiam em vez de ficar paradas. */
/* A de baixo fica quase toda fora da tela: mais alta, passava por trás do
   texto e atrapalhava a leitura (visto na prévia de 29/11). */
const LUGARES = [
  ["translate(46%,-38%) rotate(0deg)", "translate(-52%,64%) rotate(20deg)"],
  ["translate(52%,-30%) rotate(28deg)", "translate(-46%,68%) rotate(-12deg)"],
  ["translate(40%,-42%) rotate(-18deg)", "translate(-56%,62%) rotate(34deg)"],
  ["translate(54%,-34%) rotate(40deg)", "translate(-48%,66%) rotate(8deg)"],
  ["translate(44%,-40%) rotate(12deg)", "translate(-54%,63%) rotate(-24deg)"],
];
const SAIDA_MS = 200;

/** O "?" visível agora (o layout tem um no celular e outro no computador). */
function caixaDaAjuda(): Caixa | null {
  const botoes = Array.from(document.querySelectorAll<HTMLElement>("[data-ajuda-botao]"));
  for (const b of botoes) {
    const r = b.getBoundingClientRect();
    if (r.width >= 8 && r.height >= 8 && r.bottom > 0 && r.top < window.innerHeight) {
      return { top: r.top, left: r.left, width: r.width, height: r.height };
    }
  }
  return null;
}

export function BoasVindas({ variante, onFechar }: {
  variante: VarianteBoasVindas;
  /** concluiu = chegou ao fim; destino = rota do botão final (só quando concluiu). */
  onFechar: (concluiu: boolean, passo: number, destino?: string) => void;
}) {
  const roteiro = BOAS_VINDAS[variante];
  const total = roteiro.telas.length + 1;
  const [passo, setPasso] = useState(0);
  /** 1 = avançou, -1 = voltou: decide de que lado o conteúdo entra. */
  const [sentido, setSentido] = useState<1 | -1>(1);
  const [saindo, setSaindo] = useState(false);
  const ultimo = passo === total - 1;
  const [ajuda, setAjuda] = useState<Caixa | null>(null);
  const fechou = useRef(false);

  /* Sai com um fade curto e só então avisa quem abriu. A trava evita fechar
     duas vezes com toque duplo no botão. */
  const fechar = useCallback((concluiu: boolean, destino?: string) => {
    if (fechou.current) return;
    fechou.current = true;
    setSaindo(true);
    window.setTimeout(() => onFechar(concluiu, passo, destino), SAIDA_MS);
  }, [onFechar, passo]);

  const pular = useCallback(() => fechar(false), [fechar]);
  const avancar = useCallback(() => {
    if (ultimo) { fechar(true, roteiro.destino); return; }
    setSentido(1);
    setPasso((p) => Math.min(p + 1, total - 1));
  }, [ultimo, fechar, roteiro.destino, total]);
  const voltar = useCallback(() => {
    setSentido(-1);
    setPasso((p) => Math.max(0, p - 1));
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      // Enter fica de fora de propósito: com o foco no botão ele já clica, e
      // tratar aqui também avançava duas telas de uma vez.
      if (e.key === "Escape") pular();
      else if (e.key === "ArrowRight") avancar();
      else if (e.key === "ArrowLeft") voltar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [pular, avancar, voltar]);

  // Baixa a imagem da próxima tela antes, pra moldura não aparecer vazia.
  useEffect(() => {
    const proxima = roteiro.telas[passo + 1]?.imagem;
    if (proxima) { const im = new Image(); im.src = proxima; }
  }, [passo, roteiro.telas]);

  // Trava a rolagem da página por baixo enquanto o tutorial está aberto.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, []);

  // Na última tela, acha o "?" e acompanha se a janela mudar de tamanho.
  useLayoutEffect(() => {
    if (!ultimo) return;
    const medir = () => setAjuda(caixaDaAjuda());
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [ultimo]);

  /* Arrastar com o dedo: pra esquerda avança, pra direita volta. Só conta
     gesto claramente horizontal, pra não brigar com um toque torto. */
  const toque = useRef<{ x: number; y: number } | null>(null);
  const aoTocar = (e: React.TouchEvent) => { toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const aoSoltar = (e: React.TouchEvent) => {
    const ini = toque.current; toque.current = null;
    if (!ini) return;
    const dx = e.changedTouches[0].clientX - ini.x;
    const dy = e.changedTouches[0].clientY - ini.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0) avancar(); else voltar();
  };

  const raiz = cn(
    "pointer-events-auto fixed inset-0 z-[1000] transition-opacity ease-out motion-reduce:transition-none",
    saindo ? "opacity-0" : "animate-in fade-in-0 duration-300 motion-reduce:animate-none",
  );
  const estiloRaiz = { transitionDuration: `${SAIDA_MS}ms` };

  if (ultimo) {
    // Fura o véu em volta do "?" com uma sombra gigante. Sem "?" na tela
    // (não deveria acontecer), o cartão vai pro meio e o véu cobre tudo.
    const cx = ajuda ? ajuda.left + ajuda.width / 2 : 0;
    const lado = Math.min(window.innerWidth - 32, 380);
    const esquerda = ajuda ? Math.min(Math.max(cx - lado / 2, 16), window.innerWidth - lado - 16) : (window.innerWidth - lado) / 2;
    return createPortal(
      <div className={raiz} style={estiloRaiz} role="dialog" aria-modal="true" aria-label="Onde ficam os tutoriais">
        {ajuda ? (
          <>
            <div
              className="pointer-events-none fixed rounded-full"
              style={{
                top: ajuda.top - 4, left: ajuda.left - 4, width: ajuda.width + 8, height: ajuda.height + 8,
                // O anel amarelo vai na mesma sombra do véu: a classe ring do Tailwind
                // também é box-shadow e sumia por baixo desta.
                boxShadow: "0 0 0 4px #FFCF03, 0 0 0 9999px rgba(10,10,10,.66)",
              }}
            />
            {/* Um segundo anel que pulsa, pra puxar o olho pro "?". */}
            <div
              aria-hidden
              className="pointer-events-none fixed animate-ping rounded-full border-2 border-[#FFCF03] motion-reduce:hidden"
              style={{ top: ajuda.top - 4, left: ajuda.left - 4, width: ajuda.width + 8, height: ajuda.height + 8, animationDuration: "1.6s" }}
            />
          </>
        ) : (
          <div className="fixed inset-0 bg-[rgba(10,10,10,.66)]" />
        )}
        <div
          className="fixed animate-in zoom-in-95 fade-in-0 rounded-3xl border-2 border-foreground bg-card px-5 pb-5 pt-6 text-card-foreground shadow-[6px_6px_0_#FFCF03] duration-300 motion-reduce:animate-none"
          style={ajuda ? { top: ajuda.top + ajuda.height + 18, left: esquerda, width: lado, transformOrigin: `${cx - esquerda}px top` } : { top: "30%", left: esquerda, width: lado }}
        >
          {ajuda && (
            <span
              aria-hidden
              className="absolute h-4 w-4 rotate-45 border-l-2 border-t-2 border-foreground bg-card"
              // top no estilo: a classe com valor negativo não entrava e a seta
              // caía em cima do título (visto na prévia de 29/11).
              style={{ top: -10, left: Math.min(Math.max(cx - esquerda - 8, 22), lado - 38) }}
            />
          )}
          <h2 className="relative font-display text-[1.625rem] font-extrabold leading-[1.1]">Todos os tutoriais ficam aqui</h2>
          <p className="mt-2 font-body text-[1rem] leading-[1.42] text-muted-foreground">
            Quer ver o passo a passo de alguma tela? Toca no (?) e escolhe. Ele não abre mais sozinho.
          </p>
        </div>
        <div
          className="fixed inset-x-0 bottom-0 mx-auto w-full max-w-[420px] animate-in fade-in-0 slide-in-from-bottom-4 px-6 duration-500 motion-reduce:animate-none"
          style={{ paddingBottom: "max(env(safe-area-inset-bottom), 20px)" }}
        >
          <button
            type="button" onClick={avancar} autoFocus
            className="flex h-[54px] w-full items-center justify-center rounded-full bg-primary px-4 font-display text-[1.1875rem] font-bold text-primary-foreground shadow-[4px_4px_0_hsl(var(--foreground))] transition-transform duration-150 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_hsl(var(--foreground))]"
          >
            {roteiro.botaoFinal}
          </button>
          <button
            type="button" onClick={() => fechar(true)}
            className="mt-2 w-full rounded-full py-2 font-body text-[0.9375rem] font-bold text-white/85 hover:text-white"
          >
            Ficar nesta tela
          </button>
        </div>
      </div>,
      document.body,
    );
  }

  const tela = roteiro.telas[passo];
  const cor = CORES[passo % CORES.length];
  const lugar = LUGARES[passo % LUGARES.length];
  const entra = sentido === 1 ? "slide-in-from-right-8" : "slide-in-from-left-8";
  return createPortal(
    <div className={cn(raiz, "flex items-center justify-center bg-background sm:bg-black/60")} style={estiloRaiz} role="dialog" aria-modal="true" aria-label="Conheça o Cria">
      <div
        className="relative flex h-full w-full max-w-[420px] flex-col overflow-hidden bg-background px-6 sm:h-[min(820px,92vh)] sm:rounded-[32px] sm:shadow-2xl"
        // No estilo, não em classe: o Tailwind não gerava o max() com env() e o
        // botão ficava colado na borda de baixo (visto na prévia de 29/11).
        style={{ paddingTop: "max(env(safe-area-inset-top), 22px)", paddingBottom: "max(env(safe-area-inset-bottom), 28px)" }}
        onTouchStart={aoTocar} onTouchEnd={aoSoltar}
      >
        {/* Formas da marca: trocam de cor e passeiam a cada tela. */}
        <svg aria-hidden viewBox="0 0 400 400" className="pointer-events-none absolute right-0 top-0 w-[330px] transition-transform duration-700 ease-out motion-reduce:transition-none" style={{ transform: lugar[0] }}>
          <path d={FORMA} style={{ fill: cor.fundo, transition: "fill 500ms ease" }} />
        </svg>
        <svg aria-hidden viewBox="0 0 400 400" className="pointer-events-none absolute bottom-0 left-0 w-[300px] transition-transform duration-700 ease-out motion-reduce:transition-none" style={{ transform: lugar[1] }}>
          <path d={FORMA} style={{ fill: cor.par, transition: "fill 500ms ease" }} />
        </svg>

        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-1.5" aria-hidden>
            {Array.from({ length: total }).map((_, i) => (
              <span
                key={i}
                className={cn("h-[6px] rounded-full transition-all duration-300 ease-out", i === passo ? "w-[30px]" : "w-[14px]", i > passo && "bg-black/15 dark:bg-white/25")}
                style={i <= passo ? { background: "#0A0A0A" } : undefined}
              />
            ))}
          </div>
          <button type="button" onClick={pular} className="-mr-2 rounded-full bg-background/80 px-3 py-1 font-body text-[0.9375rem] font-bold text-foreground/70 backdrop-blur-sm hover:text-foreground">
            Pular
          </button>
        </div>

        {/* A chave troca a cada tela e refaz a animação de entrada. */}
        <div key={passo} className={cn("relative flex min-h-0 flex-1 flex-col animate-in fade-in-0 duration-300 ease-out motion-reduce:animate-none", entra)}>
          <div
            className="mt-4 min-h-0 w-full shrink overflow-hidden rounded-[26px] border-2 border-foreground bg-card shadow-[6px_6px_0_hsl(var(--foreground))]"
            // Moldura na proporção do desenho aprovado. Em tela baixa ela encolhe
            // e corta o print embaixo; em tela alta o que sobra vai pra cima do botão.
            style={{ aspectRatio: "318 / 400" }}
          >
            <img src={tela.imagem} alt="" draggable={false} className="block h-auto w-full select-none" />
          </div>
          <div className="mt-6 shrink-0">
            <span
              className="inline-block -rotate-2 rounded-full border-2 border-foreground px-3 py-[3px] font-body text-[0.78125rem] font-extrabold uppercase tracking-[.06em]"
              style={{ background: cor.fundo, color: cor.tinta }}
            >
              {tela.etiqueta}
            </span>
            <h2 className="mt-2.5 font-display text-[1.875rem] font-extrabold leading-[1.08] text-foreground">{tela.titulo}</h2>
            <p className="mt-2 min-h-[72px] font-body text-[1.03125rem] leading-[1.42] text-foreground/75">{tela.texto}</p>
          </div>
          <div className="min-h-0 flex-1" />
        </div>

        <button
          type="button" onClick={avancar}
          className="relative mt-5 flex h-[54px] w-full shrink-0 items-center justify-center rounded-full border-2 border-foreground bg-primary font-display text-[1.25rem] font-bold text-primary-foreground shadow-[4px_4px_0_hsl(var(--foreground))] transition-transform duration-150 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_hsl(var(--foreground))]"
        >
          Próximo
        </button>
      </div>
    </div>,
    document.body,
  );
}
