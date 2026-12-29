import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, RotateCw, Square, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  ditadoNativoConfiavel, erroDeServico, gravacaoDisponivel, passarPraNuvem, relogio, useGravadorNuvem,
} from "@/lib/falaNaNuvem";
import { acabando, mensagemErroMicrofone, ondeRoda } from "@/lib/falaLogica";
import { ehAppNativo } from "@/lib/nativo";

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
};

type SRWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

/**
 * Botão de ditar por voz. No Chrome/Edge de computador usa o reconhecimento
 * do navegador; no celular e nos outros navegadores grava o áudio e transcreve
 * pela nuvem (src/lib/falaNaNuvem.ts). Erro agora aparece em vez de sumir.
 *
 * Walter, 29/12/2026 (validação do microfone, iPhone e Android): o desenho do
 * botão continua o mesmo, mas a área de toque passou a ter 44px (o botão de
 * 32px era difícil de acertar com o dedo); gravando, aparece o relógio e um
 * X pra descartar; se a internet cair no envio, o áudio fica guardado e o
 * botão vira "tentar de novo" em vez de a pessoa ter que falar tudo outra vez.
 */
export function VoiceInput({
  onTranscript,
  lang = "pt-BR",
  className,
  title = "Falar e transcrever",
  comRotulo = false,
  autoIniciar = false,
}: {
  onTranscript: (text: string) => void;
  lang?: string;
  className?: string;
  title?: string;
  /** Botão em pílula com o texto "Falar" ao lado do microfone (Nova ideia). */
  comRotulo?: boolean;
  /** Começa a ouvir sozinho quando vira true (ideia por voz pela Siri ou atalho). */
  autoIniciar?: boolean;
}) {
  const [listening, setListening] = useState(false);
  const [nativo, setNativo] = useState(false);
  const [disponivel, setDisponivel] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const nuvemRef = useRef<{ tentarDeNovo: () => void; cancelar: () => void } | null>(null);
  const nuvem = useGravadorNuvem({
    onTexto: onTranscript,
    onErro: (m, extra) => {
      if (extra?.podeTentar) {
        toast.error(m, {
          duration: 15000,
          action: { label: "Tentar de novo", onClick: () => nuvemRef.current?.tentarDeNovo() },
          cancel: { label: "Descartar", onClick: () => nuvemRef.current?.cancelar() },
        });
      } else toast.error(m);
    },
    onAviso: (m) => toast(m),
  });
  nuvemRef.current = nuvem;

  useEffect(() => {
    setNativo(ditadoNativoConfiavel());
    setDisponivel(ditadoNativoConfiavel() || gravacaoDisponivel());
    return () => { try { recRef.current?.stop(); } catch { /* noop */ } };
  }, []);

  const toggleNativo = () => {
    const w = window as SRWindow;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) return;
    if (listening) { recRef.current?.stop(); setListening(false); return; }

    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      const trimmed = text.trim();
      if (trimmed) onTranscript(trimmed);
    };
    rec.onend = () => setListening(false);
    rec.onerror = (e) => {
      setListening(false);
      if (e?.error === "not-allowed") toast.error(mensagemErroMicrofone("NotAllowedError", ondeRoda(navigator.userAgent, ehAppNativo(), navigator.maxTouchPoints)));
      else if (erroDeServico(e?.error)) {
        passarPraNuvem(); setNativo(false);
        toast("O ditado deste navegador falhou. Toca de novo: agora vai gravar e transcrever pela nuvem.");
      }
    };
    recRef.current = rec;
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  };

  // Liga uma vez por abertura, quando o atalho pede (26/11/2026).
  const jaLigou = useRef(false);
  useEffect(() => {
    if (!autoIniciar) { jaLigou.current = false; return; }
    if (!disponivel || jaLigou.current) return;
    jaLigou.current = true;
    if (nativo) toggleNativo(); else void nuvem.iniciar();
  }, [autoIniciar, disponivel]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!disponivel) return null;

  const ativo = nativo ? listening : nuvem.gravando;
  const tentar = !nativo && nuvem.temPendente && nuvem.fase === "erro";
  const noFim = nuvem.gravando && acabando(nuvem.segundos, nuvem.maxSegundos);
  const rotulo = nuvem.transcrevendo ? "Transcrevendo..."
    : nuvem.pedindo ? "Libera o microfone pra eu te ouvir"
    : tentar ? "Tentar enviar de novo o que você falou"
    : ativo ? (nativo ? "Parar de ouvir" : `Parar (${relogio(nuvem.segundos)})`)
    : title;
  // Só o que muda de fase é lido em voz alta; o relógio não, senão o leitor
  // de tela falaria a cada segundo.
  const paraLeitor = nuvem.transcrevendo ? "Transcrevendo o que você falou"
    : nuvem.pedindo ? "Pedindo o microfone"
    : tentar ? "O envio falhou. O áudio está guardado."
    : ativo ? "Ouvindo. Toque de novo pra parar."
    : "";
  const aoTocar = nativo ? toggleNativo
    : tentar ? nuvem.tentarDeNovo
    : nuvem.gravando || nuvem.pedindo ? nuvem.parar
    : nuvem.iniciar;
  // Área de toque de 44px sem mexer no tamanho do desenho.
  const toque = "relative before:absolute before:-inset-1.5 before:content-['']";

  return (
    <span className={cn("inline-flex shrink-0 items-center justify-end gap-3", className)}>
      <span role="status" aria-live="polite" className="sr-only">{paraLeitor}</span>
      {nuvem.gravando && (
        <button
          type="button"
          onClick={nuvem.cancelar}
          title="Descartar a gravação"
          aria-label="Descartar a gravação"
          className={cn(toque, "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground")}
        >
          <X className="h-4 w-4" strokeWidth={2} />
        </button>
      )}
      <button
        type="button"
        onClick={aoTocar}
        disabled={nuvem.transcrevendo}
        title={rotulo}
        aria-label={rotulo}
        aria-pressed={ativo}
        aria-busy={nuvem.transcrevendo || nuvem.pedindo}
        className={cn(
          toque,
          "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors",
          ativo
            ? "border-red-300 bg-red-50 text-red-600 animate-pulse motion-reduce:animate-none"
            : tentar
              ? "border-amber-300 bg-amber-50 text-amber-700"
              : "border-border bg-card text-muted-foreground hover:text-primary hover:border-primary/40",
          // Gravando pela nuvem o botão abre espaço pro relógio.
          !comRotulo && nuvem.gravando && "w-auto gap-1 px-2",
          comRotulo && "h-[30px] w-auto gap-1.5 rounded-full border border-border px-3 font-body text-[0.78125rem] font-bold hover:border-foreground before:-inset-y-[7px] before:inset-x-0",
          comRotulo && (ativo ? "animate-none bg-[#EB4918] text-white" : tentar ? "bg-[#FFCF03] text-[#1D1B18]" : "bg-[#FFCF03] text-[#1D1B18] hover:text-[#1D1B18]"),
        )}
      >
        {nuvem.transcrevendo || nuvem.pedindo
          ? <Loader2 className="h-4 w-4 animate-spin" />
          : tentar
            ? <RotateCw className="h-4 w-4" strokeWidth={2} />
            : nuvem.gravando
              ? <Square className="h-3.5 w-3.5" fill="currentColor" strokeWidth={0} />
              : <Mic className="h-4 w-4" strokeWidth={comRotulo ? 2.2 : 1.75} />}
        {!comRotulo && nuvem.gravando && (
          <span className={cn("font-body text-xs font-bold tabular-nums", noFim && "text-red-700")}>{relogio(nuvem.segundos)}</span>
        )}
        {comRotulo && (
          <span className="tabular-nums">
            {nuvem.transcrevendo ? "Escrevendo..."
              : nuvem.pedindo ? "Libera o microfone"
              : tentar ? "Tentar de novo"
              : nuvem.gravando ? `Ouvindo ${relogio(nuvem.segundos)}, toque pra parar`
              : ativo ? "Ouvindo... toque pra parar"
              : "Falar"}
          </span>
        )}
      </button>
    </span>
  );
}
