import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, MapPin, MessageCircle, Navigation, Play } from "lucide-react";
import {
  bool, embedDeSpotify, embedDeVideo, faltaAte, linkAppleMaps, linkGoogleMaps,
  linkSeguro, linkWaze, linkWhatsapp, lista, txt, corDoTitulo, type DadosBloco,
} from "@/lib/bioBlocks";
import { urlMapaEmbutido, videoDaCapa } from "@/lib/bioEspecialista";
import { MapaEmbutido } from "@/components/bio/SiteEspecialista";
import { iconeLucide } from "@/lib/bioIcones";
import { TextoRico } from "@/lib/textoRico";
import { classeDaForma } from "@/lib/bioFoto";
import { cn } from "@/lib/utils";
import { copiarTexto } from "@/lib/copiarECompartilhar";

/* ═══════════════════════════════════════════════════════════════════════════
   COMO CADA BLOCO APARECE NA PÁGINA

   Um componente só, usado pela página pública E pela prévia do editor. Se
   fossem dois desenhos, a prévia mentiria na primeira alteração, que é o
   problema que a gente acabou de corrigir no "Sobre mim".

   MOBILE PRIMEIRO, de verdade: quase todo mundo abre este link pelo Instagram,
   no celular, com uma mão. Então nada aqui depende de largura grande, os alvos
   de toque têm no mínimo 44px, e o que cresce em tela grande é o espaço em
   volta, nunca a quantidade de coisa por linha.
   ═══════════════════════════════════════════════════════════════════════════ */

export type VisualBio = {
  buttonColor: string;
  buttonTextColor: string;
  cardColor?: string;
  cardTextColor?: string;
  /** classe de arredondamento já resolvida pelo estilo do botão */
  radius: string;
  isOutline: boolean;
  /** Cor automática do Título de seção, já calculada pela página conforme o
   *  fundo. Sem ela, o título herda a cor da página, como era antes. */
  tituloAuto?: string;
};

type Props = {
  kind: string;
  data: DadosBloco;
  visual: VisualBio;
  /** Chamado quando o visitante toca em algo que leva pra fora. */
  onClique?: () => void;
  /** O formulário de captura é o único bloco com estado próprio; a página
   *  pública passa o dela, e a prévia do editor passa nada (fica só desenho). */
  captura?: React.ReactNode;
};

function CartaoBase({ visual, className, children }: { visual: VisualBio; className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn("w-full rounded-2xl shadow-md overflow-hidden", visual.cardColor ? "" : "bg-white/90 backdrop-blur-sm", className)}
      style={visual.cardColor ? { backgroundColor: visual.cardColor, color: visual.cardTextColor || undefined } : undefined}
    >
      {children}
    </div>
  );
}

function TituloCartao({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <h3 className="font-display font-bold text-[15px] leading-snug mb-2.5">{children}</h3>;
}

/** Botão grande, mesma casca pro link, pro WhatsApp e pra rota. */
function BotaoGrande({
  visual, href, onClique, capa, children,
}: {
  visual: VisualBio; href: string; onClique?: () => void; capa?: string; children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClique}
      className={cn(
        /* Walter, 30/12/2026: resposta leve ao passar o mouse e ao tocar, só pra
           quem não pediu menos movimento no aparelho (motion-safe). */
        "block w-full font-body font-semibold text-[15px] shadow-md overflow-hidden transition duration-200",
        "hover:shadow-lg motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[.985]",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current",
        /* Walter, 30/12/2026: botão com foto de capa e formato pílula virava um
           oval que cortava a foto nos cantos. Com capa, o canto é de cartão. */
        capa && visual.radius === "rounded-full" ? "rounded-3xl" : visual.radius,
        visual.isOutline && "border-2 bg-transparent",
      )}
      style={{
        backgroundColor: visual.isOutline ? "transparent" : visual.buttonColor,
        color: visual.buttonTextColor,
        borderColor: visual.isOutline ? visual.buttonTextColor : undefined,
      }}
    >
      {capa && (
        <span className="block w-full aspect-video overflow-hidden">
          <img src={capa} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
        </span>
      )}
      {/* min-h-[52px]: alvo de toque confortável mesmo com rótulo de uma linha.
          text-balance: quebra a frase em pedaços parecidos em vez de deixar
          uma palavra órfã na segunda linha. */}
      <span className="flex items-center justify-center gap-2 px-5 py-3.5 min-h-[52px] text-center whitespace-pre-line [text-wrap:balance]">
        {children}
      </span>
    </a>
  );
}

/* ── Contagem regressiva ── */
function Contagem({ data, visual }: { data: DadosBloco; visual: VisualBio }) {
  const ate = txt(data, "ate");
  const [agora, setAgora] = useState(() => Date.now());
  const f = faltaAte(ate, agora);
  /* O relógio só bate enquanto tem o que contar. Sem essa guarda ele acordava
     o componente uma vez por segundo PARA SEMPRE mesmo com a contagem já
     vencida ou sem data nenhuma, o que não aparece na tela mas aparece na
     bateria de quem deixou a aba aberta. */
  const parado = !ate || f.acabou;
  useEffect(() => {
    if (parado) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [parado]);
  if (!ate) return null;
  // Acabou: some da página em vez de mostrar zero, que passa a impressão de
  // página abandonada.
  if (f.acabou) return null;

  const caixa = (v: number, r: string) => (
    <div className="rounded-xl px-3 py-2.5 text-center min-w-[64px]" style={{ backgroundColor: visual.buttonColor, color: visual.buttonTextColor }}>
      <b className="block font-display text-[1.35rem] leading-none tabular-nums">{String(v).padStart(2, "0")}</b>
      {/* Walter, 30/12/2026: era 9px; nada de letra abaixo de 11px na página. */}
      <span className="block text-[11px] uppercase tracking-wider opacity-90 mt-1">{r}</span>
    </div>
  );
  return (
    <CartaoBase visual={visual} className="p-4 text-center">
      <TituloCartao>{txt(data, "titulo")}</TituloCartao>
      <div className="flex gap-2 justify-center">
        {f.d > 0 && caixa(f.d, "dias")}
        {caixa(f.h, "horas")}
        {caixa(f.m, "min")}
        {f.d === 0 && caixa(f.s, "seg")}
      </div>
    </CartaoBase>
  );
}

/* ── Perguntas frequentes ── */
function Faq({ data, visual }: { data: DadosBloco; visual: VisualBio }) {
  const itens = lista<{ p?: string; r?: string }>(data, "itens").filter((i) => (i.p || "").trim());
  const [aberto, setAberto] = useState<number | null>(null);
  const idBase = useId();
  if (itens.length === 0) return null;
  return (
    <CartaoBase visual={visual} className="p-4">
      <TituloCartao>{txt(data, "titulo")}</TituloCartao>
      <div>
        {itens.map((i, n) => (
          /* Walter, 30/12/2026: "border-current/15" não existe no Tailwind e a
             linha saía na cor cheia do texto (branca forte em cartão escuro).
             Agora é a cor do texto a 16%. Pergunta sem resposta não finge que
             abre: fica como linha simples, sem o sinal de mais. */
          <div key={n} className={cn("border-t first:border-t-0", visual.cardColor ? "border-[color:color-mix(in_srgb,currentColor_16%,transparent)]" : "border-gray-200")}>
            {(i.r || "").trim() ? (
              <button
                type="button"
                onClick={() => setAberto(aberto === n ? null : n)}
                aria-expanded={aberto === n}
                aria-controls={`${idBase}-${n}`}
                className="w-full flex items-start justify-between gap-3 text-left py-3 min-h-[44px]"
              >
                <span className="text-[14px] font-medium leading-snug">{i.p}</span>
                <span className={cn("text-lg leading-none shrink-0 opacity-60 motion-safe:transition-transform", aberto === n && "rotate-45")} aria-hidden>+</span>
              </button>
            ) : (
              <p className="py-3 min-h-[44px] flex items-center text-[14px] font-medium leading-snug">{i.p}</p>
            )}
            {aberto === n && (i.r || "").trim() && (
              <p id={`${idBase}-${n}`} className={cn("text-[13.5px] leading-relaxed pb-3 whitespace-pre-line", visual.cardColor ? "opacity-85" : "text-gray-600")}>
                {i.r}
              </p>
            )}
          </div>
        ))}
      </div>
    </CartaoBase>
  );
}

/* ── Endereço e rota ── */
function Mapa({ data, visual, onClique }: { data: DadosBloco; visual: VisualBio; onClique?: () => void }) {
  const endereco = txt(data, "endereco").trim();
  const [copiado, setCopiado] = useState(false);
  if (!endereco) return null;

  const copiar = async () => {
    // Walter, 30/12/2026: copiarTexto também funciona em navegador de dentro do
    // Instagram e em WebView antigo, onde o navigator.clipboard falha calado.
    if (!(await copiarTexto(endereco))) return;
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  // Três apps porque o celular de cada pessoa tem o seu. Abrir tudo em aba
  // nova deixa o app decidir: no celular o link do Waze e do Maps é capturado
  // pelo aplicativo instalado; no computador cai no site, que também serve.
  const chip = "flex items-center justify-center gap-1.5 h-11 rounded-xl text-[12.5px] font-body font-semibold border transition active:scale-[.98]";
  const chipNeutro = visual.cardColor ? "border-[color:color-mix(in_srgb,currentColor_28%,transparent)]" : "border-gray-200 text-gray-800";

  /* REDESENHO (pedido do Walter, 01/09: "feio e esticado"). O que era uma torre
     de botões cheios de altura virou UM cartão enxuto: endereço em cima, uma
     linha de atalhos embaixo. A "faixa do mapa" (o embed sem chave que o Google
     fechou) virou um mapinha DESENHADO: linhas de rua em SVG na cor do texto e
     o alfinete na cor do botão. Nunca quebra, e parece feito de propósito. */
  return (
    <CartaoBase visual={visual} className="overflow-hidden">
      {bool(data, "mostrarMapa", true) && urlMapaEmbutido(endereco) ? (
        <MapaEmbutido endereco={endereco} className="h-[160px]" />
      ) : bool(data, "mostrarMapa", true) && (
        <a href={linkGoogleMaps(endereco)} target="_blank" rel="noopener noreferrer" onClick={onClique}
          aria-label="Ver no mapa" className="block relative h-[88px] overflow-hidden bg-black/[.05]">
          {/* Ruas estilizadas: decoração, não dado. aria-hidden pra leitor de tela. */}
          <svg aria-hidden viewBox="0 0 400 88" preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full opacity-[.16]">
            <g stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round">
              <path d="M-10 24 H410" />
              <path d="M-10 62 H410" />
              <path d="M70 -10 V98" />
              <path d="M210 -10 V98" />
              <path d="M330 -10 V98" />
              <path d="M-10 44 Q 120 30 210 44 T 410 40" strokeWidth="5" />
            </g>
          </svg>
          <span className="absolute inset-0 grid place-items-center">
            <span className="w-9 h-9 rounded-full grid place-items-center shadow-md"
              style={{ backgroundColor: visual.buttonColor, color: visual.buttonTextColor }}>
              <MapPin className="h-[18px] w-[18px]" />
            </span>
          </span>
        </a>
      )}
      <div className="p-4">
        <TituloCartao>{txt(data, "titulo")}</TituloCartao>
        <p className="flex items-start gap-2 text-[13.5px] leading-snug">
          <MapPin className="h-4 w-4 shrink-0 mt-0.5 opacity-70" />
          <span className="whitespace-pre-line">{endereco}</span>
        </p>
        {txt(data, "horario").trim() && (
          <p className={cn("text-[12.5px] mt-1.5 whitespace-pre-line", visual.cardColor ? "opacity-80" : "text-gray-600")}>
            {txt(data, "horario")}
          </p>
        )}

        <a href={linkGoogleMaps(endereco)} target="_blank" rel="noopener noreferrer" onClick={onClique}
          className={cn(chip, "w-full mt-3.5 h-11 text-[13.5px] border-transparent shadow-sm")}
          style={{ backgroundColor: visual.buttonColor, color: visual.buttonTextColor }}>
          <Navigation className="h-4 w-4" /> Como chegar
        </a>

        {/* Uma linha só de atalhos secundários: era isso que esticava o card. */}
        <div className="grid grid-cols-3 gap-1.5 mt-1.5">
          <a href={linkWaze(endereco)} target="_blank" rel="noopener noreferrer" onClick={onClique}
            className={cn(chip, chipNeutro)}>
            Waze
          </a>
          <a href={linkAppleMaps(endereco)} target="_blank" rel="noopener noreferrer" onClick={onClique}
            className={cn(chip, chipNeutro)}>
            Apple Maps
          </a>
          <button type="button" onClick={copiar} aria-live="polite" className={cn(chip, chipNeutro)}>
            {copiado ? <><Check className="h-3.5 w-3.5" /> Copiado</> : <><Copy className="h-3.5 w-3.5" /> Copiar</>}
          </button>
        </div>
      </div>
    </CartaoBase>
  );
}

export function BlocoPublico({ kind, data, visual, onClique, captura }: Props) {
  switch (kind) {
    case "titulo": {
      const t = txt(data, "titulo");
      if (!t.trim()) return null;
      const cor = corDoTitulo(data, visual.tituloAuto, visual.buttonColor);
      // h2 de verdade: leitor de tela navega pelos títulos da página.
      return <h2 className="w-full text-center font-display font-bold text-[17px] leading-snug pt-4 pb-1 [text-wrap:balance]" style={cor ? { color: cor } : undefined}>{t}</h2>;
    }

    case "link": {
      // Endereço que não passa na checagem não vira botão: melhor o bloco
      // sumir do que existir um botão que abre um "javascript:".
      const url = linkSeguro(txt(data, "url"));
      if (!url) return null;
      const icone = txt(data, "icone");
      const capa = txt(data, "capa");
      // Ícone do catálogo (lucide:id) desenha o componente; emoji antigo
      // continua saindo como texto. Sem ícone, o botão fica só com o rótulo.
      const IconeL = iconeLucide(icone);
      return (
        <BotaoGrande visual={visual} href={url} onClique={onClique} capa={capa || undefined}>
          {!capa && IconeL && <IconeL className="h-[18px] w-[18px] shrink-0" aria-hidden />}
          {!capa && !IconeL && icone && <span aria-hidden>{icone}</span>}
          {txt(data, "titulo") || "Abrir"}
        </BotaoGrande>
      );
    }

    case "whatsapp": {
      const tel = txt(data, "telefone");
      if (tel.replace(/\D/g, "").length < 10) return null;
      return (
        <BotaoGrande visual={visual} href={linkWhatsapp(tel, txt(data, "mensagem"))} onClique={onClique}>
          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden />{txt(data, "titulo") || "Falar no WhatsApp"}
        </BotaoGrande>
      );
    }

    case "texto": {
      const t = txt(data, "texto");
      const foto = txt(data, "imagem");
      if (!t.trim() && !foto) return null;
      /* A foto entra colada no topo, sem respiro em volta: é o desenho que o
         "Sobre mim" antigo tinha, e é de lá que a maioria destes blocos veio. */
      return (
        <CartaoBase visual={visual} className={foto ? "overflow-hidden" : "p-4"}>
          {/* Proporção fixa em vez de max-h: sem ela, o espaço só aparecia
              quando a foto chegava, e todo o resto da página pulava pra baixo
              na frente do visitante.
              A proporção agora é a QUE A PESSOA ESCOLHEU no editor (Walter,
              20/09/2026). Antes era 16:9 fixo aqui e 3:4 fixo no recorte: a
              foto era cortada duas vezes, em direções opostas. Bloco antigo,
              sem escolha gravada, continua em 16:9 como sempre esteve. */}
          {foto && <img src={foto} alt="" loading="lazy" decoding="async"
            className={cn("w-full object-cover", classeDaForma(txt(data, "imagem_forma")))} />}
          <div className={foto ? "p-4" : ""}>
            <TituloCartao>{txt(data, "titulo")}</TituloCartao>
            {/* font-normal + leading-normal (pedidos da Gabi, 31/08): o corpo
               saía pesado e com entrelinha larga demais, cansando a leitura. */}
            <TextoRico texto={t} className={cn("text-[14px] font-normal leading-normal", visual.cardColor ? "opacity-90" : "text-gray-700")} />
          </div>
        </CartaoBase>
      );
    }

    case "spotify": {
      const e = embedDeSpotify(txt(data, "url"));
      if (!e) return null;
      return (
        <CartaoBase visual={visual} className="p-3">
          <TituloCartao>{txt(data, "titulo")}</TituloCartao>
          <iframe
            title={txt(data, "titulo") || "Spotify"}
            src={e.src}
            loading="lazy"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            className={cn("w-full border-0 rounded-xl", e.compacto ? "h-[152px]" : "h-[352px]")}
          />
        </CartaoBase>
      );
    }

    case "video": {
      /* Vídeo enviado (05/11/2026) vem antes do link: toca direto do Bunny em
         MP4, com o player do navegador. Só baixa quando a pessoa aperta play. */
      const arquivo = videoDaCapa(data.video_guid);
      if (arquivo) {
        /* 480p no celular, 720p no computador (Walter, 05/11/2026: o Bunny
           cobra por MB entregue). Na tela do celular a diferença não aparece
           e o arquivo cai pela metade. As outras ficam de reserva. */
        const celular = typeof window !== "undefined" && window.matchMedia?.("(max-width: 768px)").matches;
        const [f720, f480, f360] = arquivo.fontes;
        const fontes = celular ? [f480, f720, f360] : [f720, f480, f360];
        return (
          <CartaoBase visual={visual} className="p-3">
            <TituloCartao>{txt(data, "titulo")}</TituloCartao>
            <VideoDoBloco poster={arquivo.poster} fontes={fontes} />
          </CartaoBase>
        );
      }
      const e = embedDeVideo(txt(data, "url"));
      if (!e) return null;
      return (
        <CartaoBase visual={visual} className="p-3">
          <TituloCartao>{txt(data, "titulo")}</TituloCartao>
          {/* Proporção fixa em vez de altura fixa: no celular estreito o vídeo
              acompanha a largura e não sobra faixa preta. */}
          <div className={cn("w-full overflow-hidden rounded-xl bg-black", e.alto ? "aspect-[9/16]" : "aspect-video")}>
            <iframe
              title={txt(data, "titulo") || "Vídeo"}
              src={e.src}
              loading="lazy"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        </CartaoBase>
      );
    }

    case "galeria": {
      const fotos = lista<string>(data, "imagens").filter((x) => typeof x === "string" && x.trim());
      if (fotos.length === 0) return null;
      return (
        <CartaoBase visual={visual} className="p-3">
          <TituloCartao>{txt(data, "titulo")}</TituloCartao>
          {/* Duas colunas no celular e três a partir do tablet: três quadradinhos
              numa tela de 390px viram miniaturas ilegíveis.
              FORMATO (mockup aprovado 29/10/2026): quadrada (padrão) ou
              retangular em pé (4:5). Uma foto sozinha ocupa a largura toda,
              em vez de ficar pequena em meia coluna.
              DEITADA 16:9 (Gabriela, 01/12/2026): uma por linha no celular, pra
              um painel de logos ou um banner ficar legível; duas no tablet. */}
          <div className={fotos.length === 1 ? "grid grid-cols-1"
            : txt(data, "formato") === "deitada" ? "grid grid-cols-1 cq-sm:grid-cols-2 gap-1.5"
            : "grid grid-cols-2 cq-sm:grid-cols-3 gap-1.5"}>
            {fotos.map((src, i) => (
              <img key={i} src={src} alt="" loading="lazy" decoding="async"
                className={`w-full object-cover rounded-lg ${txt(data, "formato") === "retangular" ? "aspect-[4/5]" : txt(data, "formato") === "deitada" ? "aspect-video" : "aspect-square"}`} />
            ))}
          </div>
        </CartaoBase>
      );
    }

    case "faq": return <Faq data={data} visual={visual} />;
    case "contagem": return <Contagem data={data} visual={visual} />;
    case "mapa": return <Mapa data={data} visual={visual} onClique={onClique} />;
    case "captura": return <>{captura}</>;
    // A proposta de parceria também tem estado próprio: a página manda pronta.
    case "parceria": return <>{captura}</>;
    default: return null;
  }
}

/* VÍDEO ENVIADO NO BLOCO (Walter, 06/11/2026: "dá pra ficar bem enquadrado sem
   essa borda preta, com um play mais centralizado e bonito?"). O quadro pega a
   proporção real do vídeo (em pé, deitado ou quadrado) assim que o navegador
   lê o cabeçalho, então não sobra faixa preta. Antes do play: a capa inteira e
   um botão redondo no meio. Os controles do navegador só aparecem depois. */
function VideoDoBloco({ poster, fontes }: { poster: string; fontes: string[] }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [proporcao, setProporcao] = useState<number>(9 / 16);
  const [tocando, setTocando] = useState(false);
  // A capa (thumbnail do Bunny) já diz a proporção antes de baixar qualquer vídeo.
  useEffect(() => {
    const img = new Image();
    img.onload = () => { if (img.naturalWidth && img.naturalHeight) setProporcao(img.naturalWidth / img.naturalHeight); };
    img.src = poster;
  }, [poster]);
  const play = () => { setTocando(true); void ref.current?.play().catch(() => { /* o usuário toca de novo */ }); };
  return (
    /* Largura = o menor entre o cartão e 80% da altura da tela vezes a
       proporção. Assim um vídeo em pé num computador encolhe na largura em vez
       de ser cortado em cima e embaixo; a proporção do quadro é sempre a do vídeo. */
    <div className="relative overflow-hidden rounded-xl bg-black mx-auto"
      style={{ aspectRatio: String(proporcao), width: `min(100%, calc(80vh * ${proporcao.toFixed(4)}))` }}>
      <video ref={ref} playsInline preload="none" poster={poster} controls={tocando}
        onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth && v.videoHeight) setProporcao(v.videoWidth / v.videoHeight); }}
        onPause={(e) => { if (e.currentTarget.currentTime === 0) setTocando(false); }}
        className="absolute inset-0 h-full w-full object-cover">
        {fontes.map((src) => <source key={src} src={src} type="video/mp4" />)}
      </video>
      {!tocando && (
        <button type="button" onClick={play} aria-label="Tocar o vídeo"
          className="absolute inset-0 grid place-items-center bg-black/10 transition-colors hover:bg-black/20">
          <span className="grid place-items-center h-16 w-16 rounded-full bg-white/90 shadow-lg backdrop-blur-sm transition-transform hover:scale-105">
            <Play className="h-7 w-7 translate-x-0.5 text-neutral-900" fill="currentColor" />
          </span>
        </button>
      )}
    </div>
  );
}
