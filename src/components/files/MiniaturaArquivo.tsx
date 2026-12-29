import { useEffect, useRef, useState } from "react";
import { FileText, ImageIcon, Play } from "lucide-react";
import { enderecoAssinado, miniaturaFalhou, type Ficha } from "@/hooks/useArquivos";
import { getThumbnailUrl, miniaturaLeve } from "@/lib/driveMedia";
import { COR_DO_TIPO } from "@/lib/arquivos";
import { cn } from "@/lib/utils";

/* MINIATURA DE UM ARQUIVO (Walter, 29/12/2026). Três regras, as três por
   velocidade:
   1. a caixa tem proporção fixa (quem usa define, ex.: aspect-square), então
      nada pula quando a imagem chega;
   2. o endereço só é pedido quando a ficha chega perto da tela (300px antes);
   3. vem a versão pequena (360px), nunca a foto inteira.
   Sem miniatura (vídeo de upload, PDF, arquivo solto) aparece um desenho do
   tipo, nunca um quadrado vazio. */

function usePertoDaTela<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [perto, setPerto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || perto) return;
    if (typeof IntersectionObserver === "undefined") { setPerto(true); return; }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { setPerto(true); io.disconnect(); }
    }, { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [perto]);
  return [ref, perto] as const;
}

export function MiniaturaArquivo({ f, className }: { f: Ficha; className?: string }) {
  const [ref, perto] = usePertoDaTela<HTMLDivElement>();
  const [url, setUrl] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [falhou, setFalhou] = useState(false);
  const [carregou, setCarregou] = useState(false);

  const caminho = f.upload && f.tipo === "imagem" ? f.upload.storage_path : null;
  const daRef = f.ref ? miniaturaLeve(getThumbnailUrl(f.ref, 480), 360) : null;

  useEffect(() => {
    if (!perto || !caminho) return;
    let vivo = true;
    void enderecoAssinado(caminho, true).then((u) => { if (vivo) { if (u) setUrl(u); else setFalhou(true); } });
    return () => { vivo = false; };
  }, [perto, caminho, tentativa]);

  const src = caminho ? url : perto ? daRef : null;
  const aoFalhar = () => {
    // Upload: a versão pequena falhou uma vez, tenta o arquivo inteiro. Depois desiste.
    if (caminho && tentativa === 0) { miniaturaFalhou(); setUrl(null); setTentativa(1); return; }
    setFalhou(true);
  };

  return (
    <div ref={ref} className={cn("relative grid place-items-center overflow-hidden", className)}
      style={{ background: src && !falhou ? undefined : COR_DO_TIPO[f.tipo] }}>
      {src && !falhou ? (
        <img src={src} alt="" loading="lazy" decoding="async" draggable={false} onLoad={() => setCarregou(true)} onError={aoFalhar}
          className={cn("h-full w-full object-cover transition-opacity duration-200", carregou ? "opacity-100" : "opacity-0")} />
      ) : f.tipo === "pdf" ? (
        <span className="grid place-items-center gap-1 text-[#1d1b18]"><FileText className="h-7 w-7" strokeWidth={1.8} /><span className="text-[0.6875rem] font-body font-extrabold">PDF</span></span>
      ) : f.tipo === "imagem" ? (
        <ImageIcon className="h-7 w-7 text-[#1d1b18]/70" strokeWidth={1.8} />
      ) : f.tipo === "video" ? null : (
        <FileText className="h-7 w-7 text-[#1d1b18]/70" strokeWidth={1.8} />
      )}
      {f.tipo === "video" && (
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/90 shadow-sm"><Play className="ml-0.5 h-4 w-4 text-[#1d1b18]" fill="currentColor" /></span>
        </span>
      )}
    </div>
  );
}
