import { useState } from "react";
import { Ban, Check, Languages, MessageSquare, MessageSquareText, Paintbrush, Plus, Sparkles, Target, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import type { BrandItem } from "@/hooks/useBrandItems";
import { corDoItem } from "@/lib/brandbook-resumo";
import { tomVars } from "@/lib/visualCriador";
import { cn } from "@/lib/utils";

/* AS LISTAS CURTAS DA MARCA (Walter, 29/12/2026: "melhore a página do media
   kit e biblioteca e talvez o brandbook, tudo na pegada do Refero").

   Antes cada lista era uma fila de pílulas iguais: cor era uma bolinha de 16px
   ao lado do nome, fonte era o nome da fonte escrito na fonte do app, e pra
   adicionar a pessoa abria um formulário de dois campos ("Nome" e um segundo
   que só fazia sentido pra cor). Agora:
     - cor é amostra de verdade, com o hex embaixo; tocar copia o hex;
     - fonte é um "Aa" na própria fonte; tocar copia o nome;
     - o resto são etiquetas (o que uso em verde, o que evito em vermelho);
     - o campo de adicionar fica sempre à vista: escreve e dá Enter;
     - remover fica atrás do "Editar", pra tocar numa cor nunca apagar a cor.
   Cada lista diz, numa linha, onde o Cria usa aquilo. */

type TipoDeItem = "cor" | "fonte" | "tom" | "expressao" | "objetivo" | "evitar";

const LISTAS: Record<TipoDeItem, { label: string; ajuda: string; usadoEm: string; icon: LucideIcon; placeholder: string; vazio: string }> = {
  cor: { label: "Cores da marca", ajuda: "Toque numa cor pra copiar o código.", usadoEm: "Usado nas artes, na foto com frase e no PDF.", icon: Paintbrush, placeholder: "Nome ou #C4622D", vazio: "Nenhuma cor ainda. Escolha a primeira aqui embaixo." },
  fonte: { label: "Fontes", ajuda: "As famílias que você usa nas artes. Toque pra copiar o nome.", usadoEm: "Usado nos pedidos de arte e no PDF.", icon: Languages, placeholder: "Ex: Playfair Display", vazio: "Nenhuma fonte ainda. Escreva o nome da primeira." },
  tom: { label: "Tom de voz em poucas palavras", ajuda: "Etiquetas curtas, tipo \"acolhedor e direto\".", usadoEm: "A Cria IA lê primeiro: vale pra toda legenda e roteiro.", icon: MessageSquareText, placeholder: "Ex: Acolhedor e direto", vazio: "Sem etiqueta de tom. Uma já muda o jeito que a IA escreve." },
  expressao: { label: "Palavras que uso", ajuda: "Gírias, bordões, jeitos de falar que são seus.", usadoEm: "Usado nas legendas, pra soar como você.", icon: MessageSquare, placeholder: "Ex: Bora!", vazio: "Nenhuma expressão sua ainda." },
  objetivo: { label: "Objetivos com o conteúdo", ajuda: "O que você quer que o conteúdo traga. Vem do começo do app.", usadoEm: "Usado nas ideias e no Cria Plano, pra montar pautas.", icon: Target, placeholder: "Ex: Vender meu serviço", vazio: "Nenhum objetivo ainda." },
  evitar: { label: "Palavras que evito", ajuda: "O que não pode aparecer numa legenda sua.", usadoEm: "A Cria IA corta isto de legendas e roteiros.", icon: Ban, placeholder: "Ex: tom de vendedor", vazio: "Nada na lista do que evitar." },
};

type Props = {
  brandItems: BrandItem[];
  /** Quais listas mostrar. Cores e fontes moram na Identidade; tom, palavras
   *  que uso e que evito moram no Tom de voz; objetivos em Quem você é. */
  tipos: ReadonlyArray<TipoDeItem>;
  /** Devolve true quando gravou, pra lista limpar o campo. */
  onAdicionar: (type: string, name: string, value: string | null) => Promise<boolean>;
  onRemover: (item: BrandItem) => void;
};

const HEX_COMPLETO = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(`Copiado: ${texto}`);
  } catch {
    // Dentro do app de loja o sistema pode negar a área de transferência.
    toast.error("Não consegui copiar. Segure o texto pra copiar na mão.");
  }
}

function Lista({ tipo, itens, onAdicionar, onRemover }: { tipo: TipoDeItem; itens: BrandItem[]; onAdicionar: Props["onAdicionar"]; onRemover: Props["onRemover"] }) {
  const cfg = LISTAS[tipo];
  const [texto, setTexto] = useState("");
  const [corNova, setCorNova] = useState("#FFCF03");
  const [editando, setEditando] = useState(false);
  const [gravando, setGravando] = useState(false);

  /* Cor aceita três jeitos de digitar: só o seletor, um hex colado, ou um nome
     (aí o hex vem do seletor). Sempre grava o hex, que é o que as artes leem. */
  const adicionar = async () => {
    if (gravando) return;
    const t = texto.trim();
    let nome = t;
    let valor: string | null = null;
    if (tipo === "cor") {
      const colado = t.match(HEX_COMPLETO);
      const hex = (colado ? `#${colado[1]}` : corNova).toUpperCase();
      nome = colado || !t ? hex : t;
      valor = hex;
    }
    if (!nome) return;
    if (itens.some((i) => i.name.trim().toLowerCase() === nome.toLowerCase())) {
      toast.message("Isso já está na lista.");
      return;
    }
    setGravando(true);
    const ok = await onAdicionar(tipo, nome, valor);
    setGravando(false);
    if (ok) setTexto("");
  };

  const semItens = itens.length === 0;
  const etiqueta = tipo === "evitar"
    ? "bg-destructive/10 text-destructive"
    : tipo === "expressao" ? "tom-claro" : "bg-muted text-foreground";

  return (
    <section id={`brandbook-itens-${tipo}`} className="scroll-mt-36 rounded-[22px] bg-card border border-border p-4 sm:p-5 min-w-0">
      <div className="flex items-start gap-3">
        <span className="tom-claro grid h-10 w-10 shrink-0 place-items-center rounded-[13px]">
          <cfg.icon className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display font-bold text-base leading-tight text-foreground">{cfg.label}</h3>
          <p className="text-[0.75rem] font-body text-muted-foreground mt-0.5 leading-snug">{cfg.ajuda}</p>
        </div>
        {!semItens && (
          <button
            type="button"
            onClick={() => setEditando((v) => !v)}
            aria-pressed={editando}
            className="-my-1.5 -mr-1 inline-flex min-h-11 shrink-0 items-center px-2 text-[0.8125rem] font-body font-bold text-primary"
          >
            {editando ? "Pronto" : "Editar"}
          </button>
        )}
      </div>

      <div className="mt-3">
        {semItens ? (
          <p className="rounded-2xl border border-dashed border-border px-3 py-4 text-center text-[0.8125rem] font-body text-muted-foreground">{cfg.vazio}</p>
        ) : tipo === "cor" ? (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {itens.map((item) => {
              const hex = corDoItem(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => (editando ? onRemover(item) : void copiar(hex ?? item.name))}
                  aria-label={editando ? `Remover ${item.name}` : `Copiar ${hex ?? item.name}`}
                  className="group flex min-w-0 flex-col items-stretch gap-1 text-left"
                >
                  <span
                    className={cn("relative block h-14 rounded-2xl border border-border", !hex && "bg-muted")}
                    style={hex ? { backgroundColor: hex } : undefined}
                  >
                    {editando && (
                      <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-destructive text-destructive-foreground">
                        <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </span>
                  <span className="truncate text-[0.6875rem] font-body font-semibold leading-tight text-foreground">{hex ?? item.name}</span>
                  {hex && item.name.trim().toUpperCase() !== hex && (
                    <span className="-mt-1 truncate text-[0.6875rem] font-body leading-tight text-muted-foreground">{item.name}</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : tipo === "fonte" ? (
          <div className="grid grid-cols-2 gap-2">
            {itens.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => (editando ? onRemover(item) : void copiar(item.name))}
                aria-label={editando ? `Remover ${item.name}` : `Copiar ${item.name}`}
                className="relative min-w-0 rounded-2xl border border-border bg-background px-3 py-2.5 text-left"
              >
                {/* Só aparece na fonte certa se ela estiver instalada no aparelho;
                    sem ela cai na fonte do app, e o nome embaixo continua valendo. */}
                <span className="block truncate text-[1.75rem] leading-none text-foreground" style={{ fontFamily: `"${item.name.replace(/"/g, "")}", var(--font-display, inherit)` }}>Aa</span>
                <span className="mt-1.5 block truncate text-[0.75rem] font-body font-semibold text-foreground">{item.name}</span>
                {editando && (
                  <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-destructive text-destructive-foreground">
                    <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2" style={tipo === "expressao" ? tomVars("verde") : undefined}>
            {itens.map((item) => (
              editando ? (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onRemover(item)}
                  aria-label={`Remover ${item.name}`}
                  className={cn("inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-2xl px-3 py-2 text-left text-[0.8125rem] font-body font-semibold [overflow-wrap:anywhere]", etiqueta)}
                >
                  {item.name}
                  <X className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                </button>
              ) : (
                <span key={item.id} className={cn("inline-flex max-w-full items-center rounded-2xl px-3 py-2 text-[0.8125rem] font-body font-semibold [overflow-wrap:anywhere]", etiqueta)}>
                  {item.name}
                </span>
              )
            ))}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        {tipo === "cor" && (
          <label className="relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-border" style={{ backgroundColor: corNova }} title="Escolher a cor">
            <input type="color" value={corNova} onChange={(e) => setCorNova(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Escolher a cor" />
          </label>
        )}
        <Input
          id={`brandbook-novo-${tipo}`}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void adicionar(); } }}
          placeholder={cfg.placeholder}
          enterKeyHint="done"
          className="h-11 min-w-0 flex-1 rounded-2xl text-base md:text-sm"
        />
        <button
          type="button"
          onClick={() => void adicionar()}
          disabled={gravando || (tipo !== "cor" && !texto.trim())}
          aria-label={`Adicionar em ${cfg.label}`}
          className="tom-forte grid h-11 w-11 shrink-0 place-items-center rounded-2xl disabled:opacity-40"
        >
          {gravando ? <Check className="h-4 w-4" /> : <Plus className="h-5 w-5" strokeWidth={2.4} />}
        </button>
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-[0.75rem] font-body leading-snug text-muted-foreground">
        <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
        {cfg.usadoEm}
      </p>
    </section>
  );
}

export function BrandValuesSection({ brandItems, tipos, onAdicionar, onRemover }: Props) {
  return (
    <div className="flex flex-col gap-3">
      {tipos.map((tipo) => (
        <Lista key={tipo} tipo={tipo} itens={brandItems.filter((i) => i.type === tipo)} onAdicionar={onAdicionar} onRemover={onRemover} />
      ))}
    </div>
  );
}
