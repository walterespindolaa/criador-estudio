import { useState } from "react";
import { ChevronDown, Share2 } from "lucide-react";
import { cn } from "@/lib/utils";

/* COMO MANDAR UM LINK PRO CRIA (Walter, 07/12/2026: "validar a parte de enviar
   links do instagram, do linkedin, do tiktok para o sistema na parte de
   compartilhar ... e também instruir isso lá na parte de ideias").
   O caminho muda conforme onde a pessoa está:
   - app de loja (iPhone e Android): o Cria aparece no menu Compartilhar;
   - Android com o site instalado: o Cria também aparece (share_target do manifest);
   - iPhone pelo site ou navegador: o iPhone não deixa site receber compartilhamento,
     então o caminho é copiar o link e colar aqui. */

type Onde = "app" | "android" | "web";

function ondeEsta(): Onde {
  if (typeof window === "undefined") return "web";
  try {
    const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.() === true) return "app";
  } catch { /* segue */ }
  return /android/i.test(navigator.userAgent) ? "android" : "web";
}

const PASSOS: Record<Onde, string[]> = {
  app: [
    "No Instagram, no TikTok ou no LinkedIn, toque em Compartilhar (o aviãozinho ou a seta).",
    "Toque em Mais e escolha Cria. Na primeira vez, toque em Editar e deixe o Cria nos favoritos: ele passa a aparecer na primeira fila.",
    "O Cria abre com o link pronto. Toque em Salvar nas referências e a capa e a legenda chegam sozinhas.",
  ],
  android: [
    "No Instagram, no TikTok ou no LinkedIn, toque em Compartilhar.",
    "Escolha Cria na lista. Se não aparecer, instale o Cria na tela inicial pelo menu do navegador.",
    "O Cria abre com o link pronto pra salvar.",
  ],
  web: [
    "No Instagram, no TikTok ou no LinkedIn, toque em Compartilhar e depois em Copiar link.",
    "Volte aqui e cole o link no campo acima.",
    "Com o app do Cria instalado, dá pra mandar direto pelo Compartilhar, sem copiar.",
  ],
};

export function ComoCompartilhar() {
  const [aberto, setAberto] = useState(false);
  const onde = ondeEsta();
  return (
    <div className="rounded-xl border border-border bg-muted/40">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
      >
        <Share2 className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span className="flex-1 text-[0.75rem] font-body font-semibold text-foreground">
          Como mandar do Instagram, TikTok e LinkedIn
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", aberto && "rotate-180")} />
      </button>
      {aberto && (
        <ol className="space-y-1.5 px-3 pb-3">
          {PASSOS[onde].map((p, i) => (
            <li key={i} className="flex gap-2 text-[0.75rem] font-body leading-relaxed text-muted-foreground">
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground mt-0.5">
                {i + 1}
              </span>
              <span>{p}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
