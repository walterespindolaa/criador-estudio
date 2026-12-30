import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Instagram, Mail, MapPin, Menu, Phone, Quote, X } from "lucide-react";
import { BlocoPublico, type VisualBio } from "@/components/bio/BlocoPublico";
import {
  alvoDoLink, bool, faltaNoBloco, metaDoBloco, linkDoBotao, linkSeguro, lista, linkWhatsapp, precoVisivel, txt, type DadosBloco,
} from "@/lib/bioBlocks";
import { TextoRico } from "@/lib/textoRico";
import { Rotulo, Secao, type MarcaSite } from "@/components/bio/SecaoSite";
import { AssinaturaCria } from "@/components/publico/AssinaturaCria";
import { BarraAcaoFixa, SecaoApresentacao, SecaoAtendimento, SecaoNumeros } from "@/components/bio/SiteEspecialista";
import { CapaVitrine, FaixaVantagens, SecaoCardapio, SecaoDestaque, SecaoHorarios, useStatusDaLoja } from "@/components/bio/SiteLoja";
import { telefoneDaPagina, type LinhaPedido } from "@/lib/bioLoja";
import {
  CapaEditorial, DepoimentoGrande, SecaoChamada, SecaoEtapas, SecaoPerguntas, SecaoPraQuem, SecaoServicos,
} from "@/components/bio/SiteConsultoria";
import { CapaCriadora, SecaoBotoes, SecaoCupons, SecaoMidiaKit, SecaoVideos } from "@/components/bio/SiteCriadora";
import type { SocialPublico } from "@/lib/bioCriadora";
import { atendimentoPublico, resumoAtendimento } from "@/lib/bioEspecialista";
import { cn } from "@/lib/utils";
import { colunasPorQuantidade, telefoneLegivel } from "@/lib/bioPublico";

/* ═══════════════════════════════════════════════════════════════════════════
   O MODO SITE

   Aqui os blocos deixam de ser botões numa coluna e viram SEÇÕES de largura
   cheia, com menu no topo e rodapé embaixo.

   O CELULAR MANDA, e não o contrário. A regra que segui em cada seção: no
   telefone tudo vira uma coluna, sempre. Nada de duas colunas espremidas, nada
   de texto ao lado de imagem em 390px, nada de grade de três. O que muda em
   tela grande é a quantidade de coisa por linha; o que nunca muda é a ORDEM em
   que a pessoa lê. Menu vira gaveta, grade de produtos vira lista de um por
   linha, e o rodapé empilha.

   E "tela grande" aqui é o ESPAÇO DISPONÍVEL, não a janela: cq-sm, cq-md e
   cq-lg no lugar de sm, md e lg. Com sm/md/lg, a prévia do celular no editor
   (uma moldura de 300px num monitor de 1440px) montava o menu de computador e
   a grade de três colunas dentro da moldura, cortando tudo. Quem montava a
   página via um desenho que nenhum visitante ia ver.
   ═══════════════════════════════════════════════════════════════════════════ */

export type ItemLite = {
  id: string; tipo: string; slug: string; titulo: string;
  resumo: string | null; capa: string | null;
  preco: number | null; preco_texto: string | null; publicado_em: string;
};

export type BlocoLite = { id: string; kind: string; data: DadosBloco; position: number };

export type { MarcaSite } from "@/components/bio/SecaoSite";

/** Data que não dá pra ler vira nada. `toLocaleDateString` de uma data inválida
 *  não lança: imprime "Invalid Date" em inglês no card que o cliente vai ver. */
const dataBR = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
};


/** Foto que não carrega vira nada, em vez de virar quadro quebrado.
 *  Link do Drive que expirou e arquivo apagado do bucket acontecem, e o ícone
 *  de imagem partida numa página que a pessoa mandou pro cliente dela é pior
 *  do que simplesmente não ter foto.
 *
 *  O estado é do React e não `style.display` na mão: mexendo no DOM direto, o
 *  React reaproveita o mesmo <img> ao navegar de um item pro outro e a foto
 *  BOA do item seguinte herdava o display:none da foto quebrada do anterior.
 *  A `key` amarra o estado ao endereço, então trocar de foto zera sozinho. */
function Foto({ src, alt = "", className, prioritaria }: {
  src: string; alt?: string; className?: string; prioritaria?: boolean;
}) {
  const [quebrou, setQuebrou] = useState(false);
  if (quebrou) return null;
  return (
    <img
      key={src}
      src={src}
      alt={alt}
      decoding="async"
      loading={prioritaria ? "eager" : "lazy"}
      fetchPriority={prioritaria ? "high" : undefined}
      onError={() => setQuebrou(true)}
      className={className}
    />
  );
}

/* ── Menu do topo ── */
function Topo({ marca, secoes, aoIr }: { marca: MarcaSite; secoes: { id: string; nome: string }[]; aoIr: (id: string) => void }) {
  const [aberto, setAberto] = useState(false);
  // Fecha a gaveta ao trocar de seção, senão ela cobre o que a pessoa acabou de
  // pedir pra ver.
  const ir = (id: string) => { setAberto(false); aoIr(id); };

  return (
    /* Branco sólido, não translúcido: com backdrop-blur o texto da seção
       passava por trás e a barra parecia estar em cima do conteúdo. */
    <header className="sticky top-0 z-30 bg-white border-b border-black/[0.07]">
      <div className="mx-auto max-w-5xl px-4 cq-md:px-5 h-[52px] flex items-center justify-between gap-2">
        <button type="button" onClick={() => ir("topo")} className="flex items-center gap-2 min-w-0 flex-1">
          {marca.logo
            ? <Foto src={marca.logo} className="w-7 h-7 rounded-full object-cover shrink-0" />
            : <span className="w-7 h-7 rounded-full grid place-items-center text-[11px] font-bold shrink-0"
                style={{ backgroundColor: marca.cor, color: marca.corTexto }}>{marca.nome.slice(0, 1).toUpperCase()}</span>}
          <span className="font-display font-bold text-[14px] tracking-tight truncate">{marca.nome}</span>
        </button>

        <nav className="hidden cq-md:flex items-center gap-6 shrink-0">
          {secoes.map((s) => (
            <button key={s.id} type="button" onClick={() => ir(s.id)}
              className="text-[13px] text-gray-600 hover:text-gray-900 transition-colors">{s.nome}</button>
          ))}
        </nav>

        {secoes.length > 0 && (
          <button type="button" aria-label={aberto ? "Fechar menu" : "Abrir menu"} aria-expanded={aberto}
            onClick={() => setAberto((v) => !v)}
            className="cq-md:hidden w-11 h-11 -mr-2.5 shrink-0 grid place-items-center text-gray-800">
            {aberto ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        )}
      </div>

      {/* Gaveta do celular: cada item com 48px de altura, dedo cabe. */}
      {aberto && (
        <nav className="cq-md:hidden border-t border-black/[0.07] bg-white">
          {secoes.map((s) => (
            <button key={s.id} type="button" onClick={() => ir(s.id)}
              className="w-full text-left px-5 h-12 flex items-center text-[15px] text-gray-800 border-b border-black/[0.05] last:border-0">
              {s.nome}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}

/* ── As seções ── */
function SecaoCapa({ d, marca, visual, aoClicar }: { d: DadosBloco; marca: MarcaSite; visual: VisualBio; aoClicar?: () => void }) {
  const img = txt(d, "imagem");
  // Botão só existe se o endereço passar na checagem: um "javascript:" salvo
  // aqui rodaria no navegador de todo seguidor que clicasse.
  const b1 = txt(d, "botao1"), u1 = linkDoBotao(txt(d, "url1"));
  const b2 = txt(d, "botao2"), u2 = linkDoBotao(txt(d, "url2"));
  return (
    <section id="topo" className="px-5 pt-11 pb-12 cq-md:py-24 scroll-mt-[52px]" style={{ background: `linear-gradient(160deg, ${marca.cor}14, transparent)` }}>
      {/* Uma coluna no celular, duas só a partir de 768px. A imagem vem DEPOIS
          do texto no telefone, pra a pessoa ler a proposta antes de rolar. */}
      <div className="mx-auto max-w-5xl grid cq-md:grid-cols-[1.1fr_.9fr] gap-7 cq-md:gap-12 items-center">
        <div>
          {/* tracking apertado: título grande com espaçamento de corpo parece
              inchado, e é o primeiro sinal de página amadora. */}
          <h1 className="font-display font-extrabold text-[1.55rem] cq-md:text-[2.7rem] leading-[1.08] tracking-[-0.02em] text-gray-900 [text-wrap:balance]">
            {txt(d, "titulo")}
          </h1>
          {txt(d, "frase") && (
            <p className="text-[14.5px] cq-md:text-[17px] text-gray-600 leading-[1.55] mt-3.5 whitespace-pre-line [text-wrap:pretty]">{txt(d, "frase")}</p>
          )}
          {(b1 || b2) && (
            <div className="flex flex-col cq-sm:flex-row gap-2.5 mt-6">
              {b1 && u1 && (
                <a href={u1} {...alvoDoLink(u1)} onClick={aoClicar}
                  className={cn("px-6 h-12 inline-flex items-center justify-center font-display font-bold text-[14.5px] shadow-sm transition active:scale-[.98]", visual.radius)}
                  style={visual.isOutline
                    ? { border: `2px solid ${marca.cor}`, color: marca.cor, background: "transparent" }
                    : { backgroundColor: marca.cor, color: marca.corTexto }}>{b1}</a>
              )}
              {b2 && u2 && (
                <a href={u2} {...alvoDoLink(u2)} onClick={aoClicar}
                  className={cn("px-6 h-12 inline-flex items-center justify-center font-display font-bold text-[14.5px] border border-gray-900/25 text-gray-900 transition active:scale-[.98] hover:border-gray-900/50", visual.radius)}>{b2}</a>
              )}
            </div>
          )}
        </div>
        {/* A foto era quadrada e do tamanho da coluna: no celular ela empurrava
            os botões pra fora da primeira tela, e quem abre um link na bio
            decide nos primeiros três segundos. Retrato 3:4 com teto de largura
            deixa o título, a frase e os botões visíveis antes de rolar. */}
        {/* 150px no celular. A foto aqui é apoio, não é o conteúdo: quem abre
            um link na bio quer ler a proposta e achar o botão. Retrato pequeno
            e centrado dá rosto à página sem comer a primeira tela. */}
        {img && (
          <Foto src={img} prioritaria
            className="w-[150px] cq-sm:w-[170px] cq-md:w-full cq-md:max-w-[320px] mx-auto rounded-2xl cq-md:rounded-3xl object-cover aspect-[4/5] shadow-md cq-md:shadow-lg" />
        )}
      </div>
    </section>
  );
}

function SecaoSobre({ d, marca }: { d: DadosBloco; marca: MarcaSite }) {
  const img = txt(d, "imagem");
  return (
    <Secao id="sobre" fundo={txt(d, "fundo", "claro")} marca={marca}>
      <Rotulo cor={marca.cor} herda={txt(d, "fundo") === "escuro" || txt(d, "fundo") === "marca"}>{txt(d, "rotulo")}</Rotulo>
      {txt(d, "titulo") && <h2 className="font-display font-extrabold text-[1.28rem] cq-md:text-[1.8rem] leading-[1.15] tracking-[-0.015em] [text-wrap:balance]">{txt(d, "titulo")}</h2>}
      <div className={cn("mt-4 gap-6 cq-md:gap-9", img ? "grid cq-md:grid-cols-[240px_1fr] items-start" : "")}>
        {img && <Foto src={img} className="w-full max-w-[240px] rounded-2xl object-cover aspect-square" />}
        {/* max-w de leitura: linha longa demais cansa e ninguém termina. */}
        <TextoRico texto={txt(d, "texto")} className="text-[14.5px] cq-md:text-[15.5px] leading-[1.68] opacity-85 max-w-[62ch]" />
      </div>
    </Secao>
  );
}


/* ── O CARD DE UM ITEM (serviço ou post) ──
   Card sem imagem é o que mais estraga uma página destas: o quadro fica só
   com um título solto e três quartos de vazio, e a página inteira parece
   inacabada. Aqui SEMPRE existe um topo visual: a foto quando tem, e um
   bloco na cor da marca com a inicial quando não tem.

   O "ver mais" era uma pílula preenchida. Num card estreito o texto quebrava
   em duas linhas dentro dela e virava uma bolha colorida no meio do preço.
   Agora é texto na cor da marca com uma seta, numa linha só, que é como
   Linktree, Stan e Beacons resolvem. */
function CapaDoItem({ src, titulo, marca, proporcao }: {
  src: string | null; titulo: string; marca: MarcaSite; proporcao: string;
}) {
  const [quebrou, setQuebrou] = useState(false);
  if (src && !quebrou) {
    /* Se a capa quebrar, o card cai no bloco da marca em vez de ficar com um
       buraco: a grade continua alinhada e ninguém percebe o problema. */
    return <img key={src} src={src} alt="" loading="lazy" decoding="async"
      onError={() => setQuebrou(true)}
      className={cn("w-full object-cover", proporcao)} />;
  }
  return (
    <span className={cn("w-full grid place-items-center", proporcao)}
      style={{ background: `linear-gradient(140deg, ${marca.cor}26, ${marca.cor}08)` }}>
      <span className="font-display font-black text-[2.4rem] leading-none opacity-30" style={{ color: marca.cor }}>
        {(titulo || "?").slice(0, 1).toUpperCase()}
      </span>
    </span>
  );
}

function VerMais({ marca, texto = "ver mais" }: { marca: MarcaSite; texto?: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-display font-bold whitespace-nowrap shrink-0"
      style={{ color: marca.cor }}>
      {texto} <ArrowRight className="h-3.5 w-3.5" />
    </span>
  );
}

function CartaoItem({ item, marca, visual, proporcao, rodape, aoAbrir }: {
  visual: VisualBio;
  item: ItemLite; marca: MarcaSite; proporcao: string;
  rodape: React.ReactNode; aoAbrir: () => void;
}) {
  return (
    <button type="button" onClick={aoAbrir}
      className="text-left rounded-2xl border border-black/[0.07] overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.05)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.09)] hover:-translate-y-0.5 transition-all duration-200 active:scale-[.99]"
      style={{ backgroundColor: visual.cardColor || "#fff", color: visual.cardTextColor || undefined }}>
      <CapaDoItem src={item.capa} titulo={item.titulo} marca={marca} proporcao={proporcao} />
      <span className="block p-3.5 cq-md:p-4">
        <span className="block font-display font-bold text-[14.5px] leading-[1.25] text-gray-900 [text-wrap:pretty]">{item.titulo}</span>
        {item.resumo && (
          <span className="block text-[12.5px] text-gray-500 leading-[1.45] mt-1.5 line-clamp-2">{item.resumo}</span>
        )}
        <span className="flex items-center justify-between gap-2 mt-3">{rodape}</span>
      </span>
    </button>
  );
}

function SecaoProdutos({ d, marca, visual, itens, aoAbrir, aoClicar }: {
  visual: VisualBio;
  d: DadosBloco; marca: MarcaSite; itens: ItemLite[]; aoAbrir: (slug: string) => void; aoClicar?: () => void;
}) {
  if (itens.length === 0) return null;
  return (
    <Secao id="servicos" fundo={txt(d, "fundo", "creme")} marca={marca}>
      <Rotulo cor={marca.cor} herda={txt(d, "fundo", "creme") === "escuro" || txt(d, "fundo") === "marca"}>{txt(d, "rotulo")}</Rotulo>
      <h2 className="font-display font-extrabold text-[1.28rem] cq-md:text-[1.8rem] leading-[1.15] tracking-[-0.015em] [text-wrap:balance]">{txt(d, "titulo") || "Serviços"}</h2>
      {txt(d, "subtitulo") && <p className="text-[13.5px] opacity-70 leading-[1.5] mt-2 max-w-[54ch]">{txt(d, "subtitulo")}</p>}
      {/* Um por linha no celular. Duas colunas em 390px viraria card de 170px
          com foto de 90px, que não vende nada. */}
      <div className="grid gap-3 cq-sm:grid-cols-2 cq-lg:grid-cols-3 mt-5">
        {itens.map((i) => (
          <CartaoItem key={i.id} item={i} marca={marca} visual={visual} proporcao="aspect-[16/10]"
            aoAbrir={() => { aoClicar?.(); aoAbrir(i.slug); }}
            rodape={<>
              <span className="font-display font-extrabold text-[15px] text-gray-900 truncate">
                {precoVisivel(i.preco, i.preco_texto) || "Sob consulta"}
              </span>
              <VerMais marca={marca} />
            </>} />
        ))}
      </div>
    </Secao>
  );
}

function SecaoBlog({ d, marca, visual, itens, aoAbrir, aoClicar }: {
  visual: VisualBio;
  d: DadosBloco; marca: MarcaSite; itens: ItemLite[]; aoAbrir: (slug: string) => void; aoClicar?: () => void;
}) {
  if (itens.length === 0) return null;
  // Clampado: 0 esconderia o blog inteiro sem explicação, e NaN passa no
  // typeof mas faz `slice(0, NaN)` devolver lista vazia.
  const q = typeof d.quantos === "number" && Number.isFinite(d.quantos) ? Math.trunc(d.quantos) : 6;
  const quantos = Math.min(Math.max(q, 1), 50);
  return (
    <Secao id="blog" fundo={txt(d, "fundo", "claro")} marca={marca}>
      <Rotulo cor={marca.cor} herda={txt(d, "fundo") === "escuro" || txt(d, "fundo") === "marca"}>{txt(d, "rotulo")}</Rotulo>
      <h2 className="font-display font-extrabold text-[1.28rem] cq-md:text-[1.8rem] leading-[1.15] tracking-[-0.015em] [text-wrap:balance]">{txt(d, "titulo") || "Blog"}</h2>
      <div className="grid gap-3 cq-sm:grid-cols-2 cq-lg:grid-cols-3 mt-5">
        {itens.slice(0, quantos).map((i) => (
          <CartaoItem key={i.id} item={i} marca={marca} visual={visual} proporcao="aspect-[16/9]"
            aoAbrir={() => { aoClicar?.(); aoAbrir(i.slug); }}
            rodape={<>
              <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-gray-400 truncate">
                {dataBR(i.publicado_em)}
              </span>
              <VerMais marca={marca} texto="ler" />
            </>} />
        ))}
      </div>
    </Secao>
  );
}

function SecaoDepoimentos({ d, marca, visual }: { d: DadosBloco; marca: MarcaSite; visual: VisualBio }) {
  const itens = lista<{ texto?: string; autor?: string }>(d, "itens").filter((i) => (i.texto || "").trim());
  if (itens.length === 0) return null;
  return (
    <Secao id="depoimentos" fundo={txt(d, "fundo", "creme")} marca={marca}>
      <Rotulo cor={marca.cor} herda={txt(d, "fundo", "creme") === "escuro" || txt(d, "fundo") === "marca"}>{txt(d, "rotulo")}</Rotulo>
      <h2 className="font-display font-extrabold text-[1.28rem] cq-md:text-[1.8rem] leading-[1.15] tracking-[-0.015em] [text-wrap:balance]">{txt(d, "titulo") || "Depoimentos"}</h2>
      {/* Walter, 30/12/2026: um depoimento sozinho numa grade de três deixava
          dois terços da tela vazios no computador. A grade segue a quantidade. */}
      <div className={cn("grid gap-3 mt-5", colunasPorQuantidade(itens.length))}>
        {itens.map((i, n) => (
          <figure key={n} className="rounded-2xl border border-black/[0.07] p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
            style={{ backgroundColor: visual.cardColor || "#fff", color: visual.cardTextColor || undefined }}>
            <Quote className="h-4 w-4 mb-2 opacity-40" style={{ color: marca.cor }} />
            <blockquote className="text-[13.5px] text-gray-700 leading-[1.6]">{i.texto}</blockquote>
            {i.autor && (
              <figcaption className="font-display font-bold text-[12.5px] text-gray-900 mt-3 pt-3 border-t border-black/[0.06]">
                {i.autor}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
    </Secao>
  );
}

function Rodape({ d, marca, aoClicar, comSelo }: { d: DadosBloco; marca: MarcaSite; aoClicar?: () => void; comSelo?: boolean }) {
  const tel = txt(d, "telefone"), mail = txt(d, "email"), end = txt(d, "endereco"), ig = txt(d, "instagram");
  return (
    /* Sem mt: a margem abria uma faixa da cor da seção anterior entre ela e o
       rodapé, e o rodapé preto parecia um cartão solto no fim da página. */
    <footer id="contato" className="px-5 py-10 cq-md:py-14 scroll-mt-[52px]" style={{ backgroundColor: "#101014", color: "#F5F3E7" }}>
      {/* No celular isto virava uma coluna com 44px de alvo em cada linha, e o
          rodapé sozinho ocupava uma tela inteira de rolagem. Alvo de toque
          continua existindo (o padding da linha resolve), sem o espaço morto. */}
      <div className="mx-auto max-w-5xl grid gap-4 cq-sm:gap-7 cq-sm:grid-cols-2 cq-lg:grid-cols-3">
        <div>
          <p className="font-display font-extrabold text-[15px] tracking-tight">{txt(d, "titulo") || marca.nome}</p>
          {txt(d, "assinatura") && <p className="text-[13px] opacity-70 leading-[1.55] mt-1.5 whitespace-pre-line">{txt(d, "assinatura")}</p>}
        </div>
        {/* Walter, 29/12/2026: telefone, e-mail, endereço e Instagram tinham 28px de
            altura no celular (medido em 390px); agora cada um tem 44px de toque. */}
        {(tel || mail) && (
          <div className="space-y-px">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] opacity-55 mb-1.5">Fale comigo</p>
            {tel && (
              <a href={linkWhatsapp(tel)} target="_blank" rel="noopener noreferrer" onClick={aoClicar}
                className="flex items-center gap-2.5 text-[13.5px] opacity-85 py-1 min-h-[44px] -mx-1 px-1 rounded-lg hover:opacity-100 hover:bg-white/5 transition-colors">
                {/* Walter, 30/12/2026: o número saía cru (47999990000). */}
                <Phone className="h-3.5 w-3.5 shrink-0 opacity-70" /> {telefoneLegivel(tel)}
              </a>
            )}
            {mail && (
              <a href={`mailto:${mail}`} onClick={aoClicar}
                className="flex items-center gap-2.5 text-[13.5px] opacity-85 py-1 min-h-[44px] -mx-1 px-1 rounded-lg break-all hover:opacity-100 hover:bg-white/5 transition-colors">
                <Mail className="h-3.5 w-3.5 shrink-0 opacity-70" /> {mail}
              </a>
            )}
          </div>
        )}
        {(end || ig) && (
          <div className="space-y-px">
            {end && (
              /* O endereço vira link pro mapa: quem lê endereço no celular quer
                 traçar rota, não decorar a rua. */
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(end)}`}
                target="_blank" rel="noopener noreferrer" onClick={aoClicar}
                className="flex items-start gap-2.5 text-[13.5px] opacity-85 py-1 min-h-[44px] -mx-1 px-1 rounded-lg hover:opacity-100 hover:bg-white/5 transition-colors">
                <MapPin className="h-3.5 w-3.5 shrink-0 mt-[3px] opacity-70" />
                <span className="whitespace-pre-line">{end}</span>
              </a>
            )}
            {ig && (
              /* Com o ícone, o @ se lê como Instagram de longe. Sem ele era só
                 uma palavra solta com arroba na frente. */
              <a href={`https://instagram.com/${encodeURIComponent(ig.replace(/^@/, ""))}`} target="_blank" rel="noopener noreferrer" onClick={aoClicar}
                className="flex items-center gap-2.5 text-[13.5px] opacity-85 py-1 min-h-[44px] -mx-1 px-1 rounded-lg hover:opacity-100 hover:bg-white/5 transition-colors">
                <Instagram className="h-3.5 w-3.5 shrink-0 opacity-70" /> @{ig.replace(/^@/, "")}
              </a>
            )}
          </div>
        )}
      </div>
      {/* O mapa fecha o rodapé quando o negócio é de rua. Sem borda arredondada
          por cima do fundo escuro, senão vira um cartão flutuando sem motivo. */}
      {/* Discreto de propósito: o endereço logo acima já é clicável, e isto é
          só o atalho pra quem procura o botão. Faixa grande no rodapé preto
          roubava a atenção do que importa, que é o contato. */}
      {end && bool(d, "mostrarMapa", false) && (
        <div className="mx-auto max-w-5xl mt-4">
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(end)}`}
            target="_blank" rel="noopener noreferrer" onClick={aoClicar}
            className="inline-flex items-center gap-1.5 min-h-[44px] text-[12.5px] font-body font-semibold opacity-70 hover:opacity-100 underline underline-offset-4 decoration-white/25 transition-opacity">
            <MapPin className="h-3.5 w-3.5" /> Ver no mapa
          </a>
        </div>
      )}
      {comSelo && (
        <div className="mx-auto max-w-5xl mt-8 pt-6 border-t border-white/10">
          <SeloCria escuro />
        </div>
      )}
    </footer>
  );
}


/* ── A ASSINATURA DO CRIA ──
   Toda página pública que sai daqui carrega a marca no rodapé. É o canal de
   aquisição mais barato que existe: quem clica já é exatamente o público que
   a gente quer, porque acabou de ver o produto funcionando.

   Discreto de propósito. Quem entrega o trabalho é a social mídia, e a marca
   do topo é a do cliente dela. O Cria assina embaixo, como gráfica assina
   livro: presente, sem disputar a capa. */
function SeloCria({ escuro }: { escuro?: boolean }) {
  return (
    <div className={cn("w-full flex justify-center", escuro ? "" : "border-t border-black/[0.07]")}>
      <AssinaturaCria variante="rodape" tom={escuro ? "escuro" : "claro"} className="py-5" />
    </div>
  );
}

/* ── A HOME DO SITE ── */
export function SiteBio({
  blocos, marca, produtos, posts, visual, aoAbrirProduto, aoAbrirPost, onClique, capturaDoBloco,
  alturaCheia, aoPedir, social, aoEditar, destacado,
}: {
  /** Pedido da sacola: a página registra o "pedido iniciado" pro dono. */
  aoPedir?: (blocoId: string, linhas: LinhaPedido[]) => void;
  /** Números e vídeos do Instagram conectado, já conferidos (lerSocial). */
  social?: SocialPublico | null;
  /** Só no editor: tocar numa seção da prévia abre o formulário dela. */
  aoEditar?: (blocoId: string) => void;
  /** Só no editor: a seção aberta fica marcada na prévia. */
  destacado?: string | null;
  blocos: BlocoLite[];
  marca: MarcaSite;
  produtos: ItemLite[];
  posts: ItemLite[];
  visual: VisualBio;
  aoAbrirProduto: (slug: string) => void;
  aoAbrirPost: (slug: string) => void;
  onClique?: (blocoId: string) => void;
  capturaDoBloco?: (b: BlocoLite) => React.ReactNode;
  /** Na página pública o site ocupa a altura da tela, pra não sobrar fundo
   *  cinza embaixo numa página curta. Dentro da prévia isso viraria um vazio
   *  branco enorme depois da última seção, então lá vai desligado. */
  alturaCheia?: boolean;
}) {
  // O menu lista só as seções que existem de verdade na página montada.
  const secoes = useMemo(() => {
    const m: { id: string; nome: string }[] = [];
    for (const b of blocos) {
      if (b.kind === "sobre") m.push({ id: "sobre", nome: "Sobre" });
      if (b.kind === "galeria" && !faltaNoBloco({ kind: b.kind, data: b.data })) m.push({ id: "galeria", nome: txt(b.data, "titulo").slice(0, 22) || "Galeria" });
      if (b.kind === "cardapio") m.push({ id: "cardapio", nome: txt(b.data, "titulo") || "Cardápio" });
      if (b.kind === "horarios") m.push({ id: "horarios", nome: "Horários" });
      if (b.kind === "produtos" && produtos.length > 0) m.push({ id: "servicos", nome: txt(b.data, "titulo") || "Serviços" });
      if (b.kind === "blog" && posts.length > 0) m.push({ id: "blog", nome: "Blog" });
      if (b.kind === "depoimentos") m.push({ id: "depoimentos", nome: "Depoimentos" });
      if (b.kind === "atendimento") m.push({ id: "atendimento", nome: "Onde atendo" });
      if (b.kind === "servicos") m.push({ id: "servicos", nome: txt(b.data, "rotulo") || "Serviços" });
      if (b.kind === "faq") m.push({ id: "perguntas", nome: "Perguntas" });
      if (b.kind === "videos") m.push({ id: "conteudo", nome: "Vídeos" });
      if (b.kind === "midiakit") m.push({ id: "midiakit", nome: "Pra marcas" });
      if (b.kind === "parceria") m.push({ id: "parceria", nome: "Parceria" });
      if (b.kind === "contato") m.push({ id: "contato", nome: "Contato" });
    }
    return m;
  }, [blocos, produtos.length, posts.length]);

  /* Quando o último bloco já é o rodapé escuro, o selo vai dentro dele. Solto
     embaixo viraria uma faixa branca depois de um bloco preto, que é o tipo de
     costura que faz a página parecer montada às pressas. */
  const terminaNoRodape = (() => {
    /* Último bloco VISÍVEL, não último da lista: um bloco vazio no fim não
       desenha nada, e olhando só o último a gente achava que a página não
       terminava no rodapé preto e colava o selo branco embaixo dele. */
    for (let i = blocos.length - 1; i >= 0; i--) {
      const b = blocos[i];
      // O botão fixo não ocupa lugar na página: não é ele que fecha o fim.
      if (b.kind === "acao_fixa") continue;
      if (b.kind === "contato") return true;
      if (!faltaNoBloco({ kind: b.kind, data: b.data })) return false;
    }
    return false;
  })();

  /* Movimento suave é agradável pra maioria e passa mal pra quem tem
     sensibilidade vestibular. O sistema operacional já sabe disso: se a pessoa
     pediu menos movimento, o salto é seco. */
  const irPara = (id: string) => {
    const seco = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = seco ? "auto" : "smooth";
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior, block: "start" });
    else window.scrollTo({ top: 0, behavior });
  };

  /* [container-type:inline-size] é o que faz cq-sm/cq-md/cq-lg funcionarem:
     a partir daqui, "grande" e "pequeno" passam a ser sobre a largura DESTA
     caixa, não sobre a largura do monitor. É por isso que a prévia de 300px
     no editor mostra a mesma página que o celular de verdade mostra. */
  /* Página de especialista: quando a primeira coisa é a capa com vídeo e
     assinatura, ela ocupa a tela desde o topo. O menu branco em cima cortaria
     a pessoa no meio da testa e repetiria o nome que a assinatura já mostra. */
  // O botão fixo não ocupa lugar: se ele estiver em primeiro na lista, quem
  // define o topo é a seção logo depois dele.
  const topoKind = blocos.find((b) => b.kind !== "acao_fixa")?.kind;
  const capaImersiva = topoKind === "apresentacao" || topoKind === "perfil_criadora";
  const temChamada = blocos.some((b) => b.kind === "chamada");
  const sf = social ?? null;
  // Um botão fixo só. Dois presos no pé da tela, um em cima do outro, é ruído.
  const acaoFixa = blocos.find((b) => b.kind === "acao_fixa");
  // A linha "onde atende" embaixo dos números sai do bloco Onde atende.
  const blocoAtendimento = blocos.find((b) => b.kind === "atendimento");
  const resumoOnde = blocoAtendimento ? resumoAtendimento(atendimentoPublico(blocoAtendimento.data)) : "";
  // Loja: o selo "Aberto agora" da capa sai do bloco de horários, e o
  // WhatsApp do pedido vem do primeiro lugar da página que tiver um.
  const statusLoja = useStatusDaLoja(blocos.find((b) => b.kind === "horarios")?.data);
  const telefonePagina = telefoneDaPagina(blocos);

  return (
    /* Walter, 30/12/2026: o botão fixo é o último elemento e ocupa uma faixa
       depois do rodapé; como a página é branca, sobrava uma tira branca embaixo
       do rodapé preto. Quando a página termina no rodapé e tem botão fixo, o
       fim do fundo acompanha a cor do rodapé. */
    <div className={cn("[container-type:inline-size]", alturaCheia !== false && "min-h-[100dvh]")}
      style={{ background: terminaNoRodape && acaoFixa ? "linear-gradient(#fff, #fff calc(100% - 140px), #101014 calc(100% - 140px))" : "#fff" }}>
      {!capaImersiva && <Topo marca={marca} secoes={secoes} aoIr={irPara} />}
      {blocos.map((b) => {
        const el = (() => {
        switch (b.kind) {
          case "apresentacao": return <SecaoApresentacao key={b.id} d={b.data} nomePadrao={marca.nome} />;
          case "numeros": return <SecaoNumeros key={b.id} d={b.data} localAuto={resumoOnde} />;
          case "atendimento": return <SecaoAtendimento key={b.id} d={b.data} aoClicar={() => onClique?.(b.id)} />;
          case "acao_fixa": return null;
          case "capa": {
            const layout = txt(b.data, "layout");
            if (layout === "foto_cheia") return <CapaVitrine key={b.id} d={b.data} marca={marca} status={statusLoja} aoClicar={() => onClique?.(b.id)} />;
            if (layout === "editorial") return <CapaEditorial key={b.id} d={b.data} marca={marca} aoClicar={() => onClique?.(b.id)} />;
            return <SecaoCapa key={b.id} d={b.data} marca={marca} visual={visual} aoClicar={() => onClique?.(b.id)} />;
          }
          case "praquem": return <SecaoPraQuem key={b.id} d={b.data} marca={marca} />;
          case "servicos": return <SecaoServicos key={b.id} d={b.data} marca={marca} telefonePadrao={telefonePagina} temChamada={temChamada} aoClicar={() => onClique?.(b.id)} />;
          case "etapas": return <SecaoEtapas key={b.id} d={b.data} marca={marca} />;
          case "chamada": return <SecaoChamada key={b.id} d={b.data} marca={marca} telefonePadrao={telefonePagina} aoClicar={() => onClique?.(b.id)} />;
          case "faq": return <SecaoPerguntas key={b.id} d={b.data} marca={marca} />;
          case "perfil_criadora": return <CapaCriadora key={b.id} d={b.data} marca={marca} social={sf} aoClicar={() => onClique?.(b.id)} />;
          case "botoes": return <SecaoBotoes key={b.id} d={b.data} marca={marca} aoClicar={() => onClique?.(b.id)} />;
          case "videos": return <SecaoVideos key={b.id} d={b.data} social={sf} aoClicar={() => onClique?.(b.id)} />;
          case "cupons": return <SecaoCupons key={b.id} d={b.data} aoClicar={() => onClique?.(b.id)} />;
          case "midiakit": return <SecaoMidiaKit key={b.id} d={b.data} marca={marca} social={sf} aoClicar={() => onClique?.(b.id)} />;
          case "vantagens": return <FaixaVantagens key={b.id} d={b.data} />;
          case "cardapio": return <SecaoCardapio key={b.id} d={b.data} marca={marca} telefonePadrao={telefonePagina}
            aoPedir={(l) => { onClique?.(b.id); aoPedir?.(b.id, l); }} />;
          case "destaque": return <SecaoDestaque key={b.id} d={b.data} telefonePadrao={telefonePagina} aoClicar={() => onClique?.(b.id)} />;
          case "horarios": return <SecaoHorarios key={b.id} d={b.data} />;
          case "sobre": return <SecaoSobre key={b.id} d={b.data} marca={marca} />;
          case "produtos": return <SecaoProdutos key={b.id} d={b.data} marca={marca} visual={visual} itens={produtos} aoAbrir={aoAbrirProduto} aoClicar={() => onClique?.(b.id)} />;
          case "blog": return <SecaoBlog key={b.id} d={b.data} marca={marca} visual={visual} itens={posts} aoAbrir={aoAbrirPost} aoClicar={() => onClique?.(b.id)} />;
          case "depoimentos": return txt(b.data, "layout") === "destaque"
            ? <DepoimentoGrande key={b.id} d={b.data} marca={marca} />
            : <SecaoDepoimentos key={b.id} d={b.data} marca={marca} visual={visual} />;
          case "contato": return <Rodape key={b.id} d={b.data} marca={marca} aoClicar={() => onClique?.(b.id)} comSelo={terminaNoRodape} />;
          default: {
            // Bloco pela metade não vira seção. Antes, um bloco de texto ainda
            // sem texto desenhava um <Secao> com o espaçamento inteiro e o
            // conteúdo nulo dentro: uma faixa branca de 80px no meio da página,
            // que na prévia parecia um erro de montagem.
            if (faltaNoBloco({ kind: b.kind, data: b.data })) return null;
            // Os blocos comuns (vídeo, FAQ, mapa, captura) também servem no
            // Site: entram centralizados numa coluna de leitura confortável.
            return (
              <Secao key={b.id} id={b.kind === "parceria" ? "parceria" : b.kind === "galeria" ? "galeria" : undefined} marca={marca} fundo={txt(b.data, "fundo", "claro")}>
                {/* Walter, 30/12/2026: galeria numa coluna de 620px ficava miúda no
                    computador; foto de trabalho pede a largura do site. */}
                <div className={cn("mx-auto", b.kind === "galeria" ? "max-w-[960px]" : "max-w-[620px]")}>
                  <BlocoPublico kind={b.kind} data={b.data} visual={visual}
                    onClique={() => onClique?.(b.id)} captura={capturaDoBloco?.(b)} />
                </div>
              </Secao>
            );
          }
        }
        })();
        if (!aoEditar || !el) return el;
        // Prévia do editor: tocar numa seção abre o formulário dela. O clique
        // é engolido aqui pra nada dentro (link, botão) disparar na prévia.
        const ativa = destacado === b.id;
        return (
          <div key={b.id} data-bloco={b.id} role="button" tabIndex={0}
            aria-label={`Editar ${metaDoBloco(b.kind).nome}`}
            onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); aoEditar(b.id); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); aoEditar(b.id); } }}
            className="group relative cursor-pointer">
            {el}
            {/* A marca vai por cima: a sombra no próprio invólucro ficaria
                escondida atrás do fundo da seção. */}
            <span aria-hidden className={cn("pointer-events-none absolute inset-0 z-[5] transition-opacity",
              ativa ? "shadow-[inset_0_0_0_3px_#DB4E8F]" : "opacity-0 group-hover:opacity-100 shadow-[inset_0_0_0_2px_rgba(219,78,143,.6)]")} />
          </div>
        );
      })}
      {!terminaNoRodape && <SeloCria />}
      {acaoFixa && (
        <BarraAcaoFixa d={acaoFixa.data} cor={marca.cor} corTexto={marca.corTexto} telefonePadrao={telefonePagina}
          aoClicar={() => onClique?.(acaoFixa.id)}
          aoEditar={aoEditar ? () => aoEditar(acaoFixa.id) : undefined} destacado={destacado === acaoFixa.id} />
      )}
    </div>
  );
}

/* ── A PÁGINA DE UM ITEM ── */
export function PaginaItem({
  item, marca, voltarRotulo, aoVoltar, whatsapp,
}: {
  item: {
    tipo: string; slug: string; titulo: string; resumo: string | null; capa: string | null;
    preco: number | null; preco_texto: string | null; conteudo: string | null;
    galeria: string[]; cta_texto: string | null; cta_url: string | null; publicado_em: string;
  };
  marca: MarcaSite;
  voltarRotulo: string;
  aoVoltar: () => void;
  whatsapp?: string;
}) {
  // Abrir uma página interna e cair no meio dela é desorientador.
  useEffect(() => { window.scrollTo({ top: 0 }); }, [item.slug]);

  const preco = precoVisivel(item.preco, item.preco_texto);
  const ehPost = item.tipo === "post";
  const cta = linkSeguro(item.cta_url) || (whatsapp ? linkWhatsapp(whatsapp, `Oi! Vi "${item.titulo}" no site e quero saber mais.`) : "");

  return (
    <div className="min-h-[100dvh] bg-white [container-type:inline-size]">
      <Topo marca={marca} secoes={[]} aoIr={aoVoltar} />
      {item.capa && <Foto src={item.capa} prioritaria className="w-full aspect-[16/9] cq-md:aspect-[21/9] object-cover" />}

      <article className="px-5 py-8 cq-md:py-12">
        <div className="mx-auto max-w-[680px]">
          <button type="button" onClick={aoVoltar}
            className="inline-flex items-center gap-1.5 text-[13px] text-gray-500 hover:text-gray-800 min-h-[44px]">
            <ArrowLeft className="h-3.5 w-3.5" /> {voltarRotulo}
          </button>

          {ehPost && (
            <p className="text-[11px] font-bold uppercase tracking-[0.13em] mt-2" style={{ color: marca.cor }}>
              {dataBR(item.publicado_em)}
            </p>
          )}
          <h1 className="font-display font-extrabold text-[1.6rem] cq-md:text-[2.1rem] leading-[1.15] text-gray-900 mt-1.5 [text-wrap:balance]">
            {item.titulo}
          </h1>
          {!ehPost && preco && (
            <p className="font-display font-bold text-[1.4rem] mt-1.5" style={{ color: marca.cor }}>{preco}</p>
          )}
          {item.resumo && <p className="text-[15px] text-gray-600 leading-relaxed mt-3">{item.resumo}</p>}

          {item.conteudo && (
            // whitespace-pre-line em vez de HTML: o que a pessoa digitou é o
            // que aparece, sem risco de colar markup estranho na página.
            <TextoRico texto={item.conteudo} className="text-[15.5px] leading-[1.75] text-gray-700 mt-5 space-y-4" />
          )}

          {item.galeria.length > 0 && (
            <div className="grid grid-cols-2 cq-sm:grid-cols-3 gap-2 mt-6">
              {item.galeria.map((g, i) => (
                <Foto key={i} src={g} className="w-full aspect-square object-cover rounded-xl" />
              ))}
            </div>
          )}

          {cta && (
            <a href={cta} target="_blank" rel="noopener noreferrer"
              className="mt-8 w-full rounded-2xl h-14 flex items-center justify-center font-display font-bold text-[15px] transition active:scale-[.99]"
              style={{ backgroundColor: marca.cor, color: marca.corTexto }}>
              {item.cta_texto || (ehPost ? "Quero conversar sobre isso" : "Quero saber mais")}
            </a>
          )}
        </div>
      </article>
      <SeloCria />
    </div>
  );
}
