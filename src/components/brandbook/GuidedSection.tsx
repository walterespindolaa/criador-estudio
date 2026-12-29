import { useEffect, useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from "react";
import { Check, ChevronDown, Loader2, Sparkles, type LucideIcon } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton } from "@/components/shared/CopyButton";
import { VoiceInput } from "@/components/shared/VoiceInput";
import { cn } from "@/lib/utils";
import { idDaPergunta } from "@/lib/brandbook-perguntas";

type Question = {
  key: string;
  label: string;
  placeholder: string;
};

type Props = {
  sectionKey: string;
  title: string;
  /** Uma frase dizendo pra que serve este grupo. É o que transforma o
   *  formulário em conversa: a pessoa entende por que está respondendo. */
  descricao?: string;
  questions: ReadonlyArray<Question>;
  answers: Record<string, string>;
  onAnswerChange: (questionKey: string, value: string) => void;
  /** Chamado quando a pessoa sai do campo. É o gatilho do salvar sozinho. */
  onBlur: (questionKey: string) => void;
  /** Texto que chegou pelo microfone. Precisa salvar sozinho: tocar no
   *  microfone já tirou o foco do campo, então o onBlur não vem depois. */
  onDitado?: (questionKey: string, value: string) => void;
  chatPrompt?: string | null;
  /** Ícone do grupo. A cor é a do grupo "Minha marca" no menu (amarelo), que
   *  a tela inteira herda pelas classes .tom-claro / .tom-forte. */
  icone?: LucideIcon;
  /** Uma linha dizendo onde o Cria usa estas respostas. */
  usadoEm?: string;
  /** O retorno do salvar sozinho, embaixo do campo que acabou de gravar. */
  feedback?: { chave: string; estado: "salvando" | "salvo" | "erro"; podeDesfazer: boolean } | null;
  onDesfazer?: (questionKey: string) => void;
  /** Muda de valor quando alguém de fora (o "Próximo que falta") quer este
   *  grupo aberto. */
  abrirSinal?: number;
};

/* O campo cresce com o texto. Antes havia um "abrir" que jogava a resposta
   num popup: a pessoa saía do lugar onde estava pra ler o que já via, e voltava.
   Se o campo tem o tamanho do texto, não existe nada pra abrir. */
function CampoQueCresce(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, 72)}px`;
  }, [props.value]);
  return <Textarea ref={ref} {...props} />;
}

/* ═══════════════════════════════════════════════════════════════════════════
   UM GRUPO DE PERGUNTAS (Walter, 20/09/2026: "essa parte de visualização do
   brandbook é muito esquisita e confusa")

   O grupo é UM card (título com ícone, contador no canto, campo embaixo de
   campo). Não tem botão Salvar: a resposta grava sozinha.

   Walter, 29/12/2026 ("melhore... o brandbook, na pegada do Refero"): no
   celular uma aba com três grupos passava de quatro telas de rolagem, tudo
   aberto, inclusive o que já estava respondido. Agora o grupo abre e fecha no
   toque do título. Grupo completo já nasce fechado, mostrando o começo da
   primeira resposta; grupo com pergunta em branco nasce aberto. O "Salvo"
   aparece embaixo do campo que gravou, com o Desfazer ao lado, e uma linha
   diz onde o Cria usa aquelas respostas.
   ═══════════════════════════════════════════════════════════════════════════ */
export function GuidedSection({
  sectionKey,
  title,
  descricao,
  questions,
  answers,
  onAnswerChange,
  onBlur,
  onDitado,
  chatPrompt,
  icone: Icone,
  usadoEm,
  feedback,
  onDesfazer,
  abrirSinal,
}: Props) {
  const [promptAberto, setPromptAberto] = useState(false);

  const feitas = questions.filter((q) => (answers[q.key] ?? "").trim()).length;
  const completo = feitas === questions.length;
  /* Só decide na montagem: se fechasse quando a última resposta entra, o card
     sumiria debaixo do dedo de quem ainda está digitando. */
  const [aberta, setAberta] = useState(() => !completo);
  useEffect(() => { if (abrirSinal) setAberta(true); }, [abrirSinal]);

  const previa = questions.map((q) => (answers[q.key] ?? "").trim()).find(Boolean);
  const idCorpo = `grupo-${sectionKey}`;

  return (
    <section className="rounded-[22px] bg-card border border-border min-w-0">
      <button
        type="button"
        onClick={() => setAberta((v) => !v)}
        aria-expanded={aberta}
        aria-controls={idCorpo}
        className="flex w-full min-h-11 items-start gap-3 p-4 sm:p-5 text-left"
      >
        {Icone && (
          <span className="tom-claro grid h-10 w-10 shrink-0 place-items-center rounded-[13px]">
            <Icone className="h-[18px] w-[18px]" strokeWidth={2} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-display font-bold text-base leading-tight text-foreground">{title}</span>
          {descricao && (
            <span className="block text-[0.75rem] font-body text-muted-foreground mt-0.5 leading-snug">{descricao}</span>
          )}
          {!aberta && previa && (
            /* Sem "block": o line-clamp precisa do próprio display pra cortar em duas linhas. */
            <span className="mt-1.5 text-[0.8125rem] font-body leading-snug text-foreground/80 line-clamp-2 [overflow-wrap:anywhere]">{previa}</span>
          )}
        </span>
        <span className={cn(
          "shrink-0 inline-flex items-center gap-1 text-[0.6875rem] font-body font-bold tabular-nums rounded-full px-2 py-1",
          completo ? "tom-forte" : "bg-muted text-muted-foreground",
        )}>
          {completo && <Check className="h-3 w-3" strokeWidth={3} />}
          {feitas}/{questions.length}
        </span>
        <ChevronDown className={cn("mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform", aberta && "rotate-180")} />
      </button>

      {aberta && (
        <div id={idCorpo} className="px-4 pb-4 sm:px-5 sm:pb-5">
          <div className="space-y-4">
            {questions.map((q) => {
              const valor = answers[q.key] ?? "";
              const vazia = !valor.trim();
              const meu = feedback?.chave === q.key ? feedback : null;
              return (
                <div key={q.key}>
                  <label
                    htmlFor={idDaPergunta(sectionKey, q.key)}
                    className="block text-[0.8125rem] font-body font-semibold text-foreground leading-snug mb-1.5"
                  >
                    {q.label}
                  </label>
                  <div className="relative">
                    {/* text-base no celular: abaixo de 16px o iPhone dá zoom na
                        tela inteira ao focar o campo, e a pessoa perde o lugar. */}
                    <CampoQueCresce
                      id={idDaPergunta(sectionKey, q.key)}
                      value={valor}
                      onChange={(e) => onAnswerChange(q.key, e.target.value)}
                      onBlur={() => onBlur(q.key)}
                      placeholder={q.placeholder}
                      className={cn(
                        "min-h-[72px] resize-none overflow-hidden font-body text-base md:text-sm rounded-2xl pr-12 leading-relaxed [overflow-wrap:anywhere]",
                        vazia ? "border-dashed border-border" : "border-border",
                      )}
                    />
                    <VoiceInput
                      onTranscript={(txt) => (onDitado ?? onAnswerChange)(q.key, (valor.trim() ? valor + " " : "") + txt)}
                      className="absolute bottom-2 right-2"
                    />
                  </div>
                  {/* Altura reservada: o "Salvo" entra e sai sem empurrar o resto. */}
                  <div className="mt-1 flex min-h-5 items-center gap-2 text-[0.75rem] font-body text-muted-foreground" aria-live="polite">
                    {meu?.estado === "salvando" && (<><Loader2 className="h-3 w-3 animate-spin" /> Salvando</>)}
                    {meu?.estado === "salvo" && (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" strokeWidth={3} /> Salvo
                        {meu.podeDesfazer && onDesfazer && (
                          <button type="button" onClick={() => onDesfazer(q.key)} className="-my-3 inline-flex min-h-11 items-center px-1 font-bold text-primary">
                            Desfazer
                          </button>
                        )}
                      </>
                    )}
                    {meu?.estado === "erro" && (
                      <>
                        <span className="text-destructive">Não salvou.</span>
                        <button type="button" onClick={() => onBlur(q.key)} className="-my-3 inline-flex min-h-11 items-center px-1 font-bold text-primary">
                          Tentar de novo
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {usadoEm && (
            <p className="mt-2 flex items-start gap-1.5 text-[0.75rem] font-body leading-snug text-muted-foreground">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
              {usadoEm}
            </p>
          )}

          {/* O prompt pra IA externa ficava aberto, com pré de 200px, embaixo de
              cada grupo. Virou uma linha que abre: quem quer, acha; quem está
              respondendo, não tropeça nele. */}
          {chatPrompt && (
            <div className="mt-4 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setPromptAberto((v) => !v)}
                aria-expanded={promptAberto}
                className="w-full min-h-11 flex items-center gap-2 text-left text-[0.78125rem] font-body text-muted-foreground hover:text-foreground transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="flex-1">Quer um guia a partir dessas respostas? Copie o prompt e cole no ChatGPT ou Claude.</span>
                <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", promptAberto && "rotate-180")} />
              </button>
              {promptAberto && (
                <div className="mt-3 space-y-3">
                  <div className="bg-muted/30 rounded-xl p-4 border border-border max-h-48 overflow-y-auto">
                    <pre className="text-xs font-body text-foreground whitespace-pre-wrap [overflow-wrap:anywhere]">{chatPrompt}</pre>
                  </div>
                  <p className="text-[0.71875rem] font-body text-muted-foreground leading-relaxed">
                    O guia é ponto de partida, não roteiro fechado. A sua essência e a sua experiência são o que a Cria IA não tem.
                  </p>
                  <CopyButton text={chatPrompt} />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
