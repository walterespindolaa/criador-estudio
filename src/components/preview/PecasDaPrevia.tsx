import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Clapperboard, Copy, LayoutGrid } from "lucide-react";
import { corteDaLegenda, pedacosDaLegenda, type LugarDaLegenda } from "./legenda";

/* ═══════════════════════════════════════════════════════════════════════════
   PEÇAS DA PRÉVIA DO POST (Walter, 29/12/2026)

   Walter, 29/12/2026: "se a parte de preview do post no instagram ou outras
   plataformas pelo app pode ser melhorado". A regra da casa é a tela seguir o
   Instagram, o TikTok e o YouTube, e a prévia é o que o criador e o cliente
   olham antes de aprovar. Estas peças cobrem o que faltava pra ela bater com
   os apps: legenda com "mais", corte da grade do perfil, área que a interface
   da rede cobre, vídeo que toca mudo e imagem com esqueleto enquanto carrega.
   Ficam fora do PostPreviewModal pra cada uma guardar o próprio estado.
   ═══════════════════════════════════════════════════════════════════════════ */

/* LEGENDA COM "mais". Mostra só o começo, como a rede faz, e abre no toque.
   O parágrafo inteiro é o alvo do toque: o "mais" sozinho tem menos de 44px. */
export function LegendaComMais({ texto, lugar, nome, sobreVideo = false, className = "" }: {
  texto: string;
  lugar: LugarDaLegenda;
  /** Nome em negrito antes da legenda (feed do Instagram). */
  nome?: string;
  /** Texto branco por cima do vídeo (Reels e TikTok). */
  sobreVideo?: boolean;
  className?: string;
}) {
  const [aberta, setAberta] = useState(false);
  const t = texto.trim();
  const corte = corteDaLegenda(t, lugar);
  const visivel = aberta || corte === null ? t : t.slice(0, corte).trimEnd();
  const corDestaque = sobreVideo ? "font-semibold text-white" : "text-[#00376B] dark:text-[#E0F1FF]";
  const conteudo = (
    <>
      {nome && <><span className="font-semibold">{nome}</span>{" "}</>}
      {pedacosDaLegenda(visivel).map((p, i) => p.destaque ? <span key={i} className={corDestaque}>{p.texto}</span> : p.texto)}
      {corte !== null && (
        <span className={sobreVideo ? "font-semibold text-white/70" : "text-muted-foreground"}>
          {aberta ? " menos" : "... mais"}
        </span>
      )}
    </>
  );
  if (corte === null) return <p className={`whitespace-pre-line break-words ${className}`}>{conteudo}</p>;
  return (
    <button type="button" onClick={() => setAberta((a) => !a)} aria-expanded={aberta}
      aria-label={aberta ? "Recolher a legenda" : "Ver a legenda inteira"}
      className={`block w-full text-left whitespace-pre-line break-words ${aberta && sobreVideo ? "max-h-40 overflow-y-auto" : ""} ${className}`}>
      {conteudo}
    </button>
  );
}

/* IMAGEM COM ESQUELETO. A moldura já tem a proporção certa; enquanto a imagem
   não chega, pulsa no lugar dela em vez de ficar um buraco ou pular a tela. */
export function ImagemDaPrevia({ src, alt, className = "", onError }: {
  src: string;
  alt: string;
  className?: string;
  onError?: (e: React.SyntheticEvent<HTMLImageElement>) => void;
}) {
  const [chegou, setChegou] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // Imagem que já estava no cache termina antes do onLoad ser ligado.
  useEffect(() => { if (img.current?.complete) setChegou(true); }, [src]);
  return (
    <>
      {!chegou && <span aria-hidden className="absolute inset-0 animate-pulse bg-muted" />}
      <img ref={img} src={src} alt={alt} loading="lazy"
        className={`${className} transition-opacity duration-200 ${chegou ? "opacity-100" : "opacity-0"}`}
        onLoad={() => setChegou(true)}
        onError={(e) => { setChegou(true); onError?.(e); }} />
    </>
  );
}

/* PROPORÇÃO DO FEED. O Instagram mostra a foto na proporção dela, entre 1,91:1
   (deitada) e 3:4 (em pé), e corta o que passa disso. A prévia forçava tudo em
   4:5, então arte quadrada aparecia cortada dos lados sem estar. Sem imagem
   lida, fica em 4:5, que é o formato mais usado. */
export const FEED_MAIS_EM_PE = 3 / 4;
export const FEED_MAIS_DEITADO = 1.91;
export function proporcaoNoFeed(largura: number, altura: number): number {
  if (!(largura > 0) || !(altura > 0)) return 4 / 5;
  return Math.min(FEED_MAIS_DEITADO, Math.max(FEED_MAIS_EM_PE, largura / altura));
}
export function useProporcaoNoFeed(url: string | null | undefined): number {
  const [p, setP] = useState(4 / 5);
  useEffect(() => {
    if (!url) { setP(4 / 5); return; }
    let vivo = true;
    const im = new window.Image();
    im.onload = () => { if (vivo) setP(proporcaoNoFeed(im.naturalWidth, im.naturalHeight)); };
    im.src = url;
    return () => { vivo = false; };
  }, [url]);
  return p;
}

/* VÍDEO QUE TOCA MUDO. Nas redes o vídeo já roda sem som e o toque liga o som.
   A prévia abria com os controles do navegador por cima, que não existem no
   app e escondiam a legenda. Só vale pra vídeo de endereço direto: o player do
   Bunny e o do Drive seguem com os controles deles. */
export function VideoMudo({ src, comSom = false, className = "" }: { src: string; comSom?: boolean; className?: string }) {
  const [mudo, setMudo] = useState(!comSom);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.muted = mudo;
    // O navegador barra tocar com som sem toque: nesse caso volta pro mudo e toca.
    const tocando = v.play();
    if (tocando && typeof tocando.catch === "function") tocando.catch(() => { if (!v.muted) { v.muted = true; setMudo(true); } });
  }, [mudo, src]);
  return (
    <button type="button" onClick={() => setMudo((m) => !m)} aria-label={mudo ? "Ligar o som" : "Tirar o som"}
      className={`block overflow-hidden bg-black ${className}`}>
      <video ref={video} src={src} muted={mudo} autoPlay loop playsInline className="absolute inset-0 h-full w-full object-cover" />
      <span className="absolute right-2.5 top-12 z-[11] grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white">
        {mudo ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </span>
    </button>
  );
}

/* ZONAS SEGURAS. Onde a interface da rede cobre o vídeo em pé. Texto e rosto
   fora da área tracejada somem atrás do nome, da legenda e dos botões.
   Instagram: recomendação da Meta (14% em cima, 35% embaixo no Reels e 20% no
   story, 6% dos lados). TikTok e Shorts não publicam um número único: são os
   gabaritos que o mercado usa, por isso a tela avisa que é aproximado. */
export type RedeDaZona = "reels" | "story" | "tiktok" | "shorts";
export const ZONA_SEGURA: Record<RedeDaZona, { cima: number; baixo: number; esquerda: number; direita: number; nome: string }> = {
  reels: { cima: 14, baixo: 35, esquerda: 6, direita: 6, nome: "Instagram" },
  story: { cima: 14, baixo: 20, esquerda: 6, direita: 6, nome: "Instagram" },
  tiktok: { cima: 9, baixo: 25, esquerda: 4, direita: 13, nome: "TikTok" },
  shorts: { cima: 15, baixo: 35, esquerda: 4, direita: 18, nome: "YouTube" },
};
const RISCADO = "repeating-linear-gradient(135deg, rgba(255,119,185,0.42) 0 6px, rgba(255,119,185,0.18) 6px 12px)";
export function ZonasSeguras({ rede }: { rede: RedeDaZona }) {
  const z = ZONA_SEGURA[rede];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[12]">
      <div className="absolute inset-x-0 top-0" style={{ height: `${z.cima}%`, background: RISCADO }} />
      <div className="absolute inset-x-0 bottom-0" style={{ height: `${z.baixo}%`, background: RISCADO }} />
      <div className="absolute left-0" style={{ top: `${z.cima}%`, bottom: `${z.baixo}%`, width: `${z.esquerda}%`, background: RISCADO }} />
      <div className="absolute right-0" style={{ top: `${z.cima}%`, bottom: `${z.baixo}%`, width: `${z.direita}%`, background: RISCADO }} />
      <div className="absolute rounded-md border-2 border-dashed border-white/90"
        style={{ top: `${z.cima}%`, bottom: `${z.baixo}%`, left: `${z.esquerda}%`, right: `${z.direita}%` }}>
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-black/60 px-2 py-0.5 text-[0.6875rem] font-bold text-white">área livre</span>
      </div>
    </div>
  );
}

/* GRADE DO PERFIL. Desde 2025 a grade do Instagram é 3:4 e corta pelo centro:
   capa de Reels (9:16) perde em cima e embaixo, foto quadrada perde dos lados.
   Título encostado na borda some na grade, e é lá que o perfil é julgado. */
export function GradeDoPerfil({ imagem, tipo, semImagem, onErroDaImagem, vizinhos = [] }: {
  /** Capas dos outros posts do perfil (publicados e agendados), do mais novo pro mais antigo. */
  vizinhos?: string[];
  imagem: string | null;
  tipo: "reels" | "carrossel" | "foto";
  /** Frase do quadro vazio (ex.: vídeo sem capa escolhida). */
  semImagem: string;
  onErroDaImagem?: (e: React.SyntheticEvent<HTMLImageElement>) => void;
}) {
  /* Walter, 29/12/2026: sem mídia e sem nenhum vizinho, a grade era um quadro
     escuro perdido no canto e cinco vazios. Aí não tem o que conferir: a tela
     diz isso de propósito, ocupando a área inteira. */
  if (!imagem && vizinhos.length === 0) {
    return (
      <div className="bg-card px-3 pb-3">
        <div className="grid min-h-[280px] place-items-center rounded-[22px] border border-dashed border-border bg-muted/40 px-6 py-10 text-center">
          <div>
            <LayoutGrid aria-hidden className="mx-auto h-7 w-7 text-muted-foreground" />
            <p className="mt-3 font-display text-[1rem] font-extrabold text-foreground">Ainda não dá pra ver na grade</p>
            <p className="mx-auto mt-1 max-w-[17rem] text-[0.8125rem] leading-snug text-muted-foreground">{semImagem}. Coloque a foto, o vídeo ou a capa e a grade do perfil aparece aqui, em 3:4.</p>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="bg-card px-0.5 pb-3">
      <div className="grid grid-cols-3 gap-0.5">
        <div className="relative aspect-[3/4] overflow-hidden bg-neutral-900">
          {imagem
            ? <ImagemDaPrevia key={imagem} src={imagem} alt="Como fica na grade do perfil" className="absolute inset-0 h-full w-full object-cover" onError={onErroDaImagem} />
            : <span className="absolute inset-0 grid place-items-center px-2 text-center text-[0.6875rem] leading-tight text-white/70">{semImagem}</span>}
          {tipo === "reels" && <Clapperboard className="absolute right-1.5 top-1.5 h-4 w-4 text-white drop-shadow" />}
          {tipo === "carrossel" && <Copy className="absolute right-1.5 top-1.5 h-4 w-4 text-white drop-shadow" />}
        </div>
        {/* Vizinhos: as capas dos outros posts da conta, quando quem chama conhece
            (useVizinhosDaGrade). O que faltar pra fechar as duas fileiras fica neutro. */}
        {Array.from({ length: 5 }).map((_, i) => vizinhos[i]
          ? <div key={i} aria-hidden className="relative aspect-[3/4] overflow-hidden bg-muted"><img src={vizinhos[i]} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} /></div>
          : <div key={i} aria-hidden className="aspect-[3/4] bg-muted" />)}
      </div>
      <p className="px-2.5 pt-2 text-[0.6875rem] leading-snug text-muted-foreground">
        A grade do perfil mostra em 3:4 e corta pelo centro. Confira se o título da capa continua inteiro.
      </p>
    </div>
  );
}

/* PONTOS DO CARROSSEL, como no Instagram: no máximo 5 à vista, e os da ponta
   encolhem quando ainda tem lâmina pra aquele lado. Com 20 lâminas os pontos
   antigos passavam por cima das setas. */
export function PontosDoCarrossel({ total, atual }: { total: number; atual: number }) {
  if (total < 2) return null;
  const visiveis = Math.min(5, total);
  const inicio = Math.max(0, Math.min(atual - 2, total - visiveis));
  return (
    <div className="flex items-center gap-1" role="img" aria-label={`Lâmina ${atual + 1} de ${total}`}>
      {Array.from({ length: visiveis }, (_, k) => inicio + k).map((i) => {
        const ponta = (i === inicio && inicio > 0) || (i === inicio + visiveis - 1 && i < total - 1);
        return <span key={i} className={`rounded-full transition-all ${ponta ? "h-1 w-1" : "h-1.5 w-1.5"} ${i === atual ? "bg-[#0095F6]" : "bg-foreground/25"}`} />;
      })}
    </div>
  );
}

/* ARRASTAR PRO LADO troca a lâmina, como no app. Só conta o gesto deitado, pra
   rolar a tela pra baixo em cima da imagem não virar a lâmina sem querer. */
export function useArrastarProLado(aoMudar: (passo: 1 | -1) => void) {
  const inicio = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => { inicio.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; },
    onTouchEnd: (e: React.TouchEvent) => {
      const i = inicio.current;
      inicio.current = null;
      if (!i) return;
      const dx = e.changedTouches[0].clientX - i.x;
      const dy = e.changedTouches[0].clientY - i.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) aoMudar(dx < 0 ? 1 : -1);
    },
  };
}
