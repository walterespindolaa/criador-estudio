import type { CSSProperties } from "react";

/* VISUAL CRIADOR NA SOCIAL MÍDIA (Walter, 01/12/2026, mockup aprovado).
   A social mídia ganha a cara do criador: faixa de cor cheia, quadradinho
   colorido, número em bloco de cor, etiqueta colorida. Cada tom tem três
   versões: forte (faixa cheia), claro (fundo de etiqueta e de ícone) e texto
   (letra legível em cima do claro). As cores vêm da LP; não invente tons.
   No escuro, o claro vira a cor forte bem transparente (classe .tom-claro
   no index.css), então nada fica um bloco pastel aceso na tela escura. */

export type Tom = "laranja" | "rosa" | "azul" | "verde" | "amarelo" | "lilas" | "areia";

type CoresDoTom = { forte: string; claro: string; texto: string; sobre: string };

/** As cores do Cria por área, em hex. Use quando a cor tem SIGNIFICADO (status,
 *  coluna do quadro, plano) ou quando precisa de hex de verdade (conta, PDF). */
export const TOM_CRIA: Record<Tom, CoresDoTom> = {
  laranja: { forte: "#EA4918", claro: "#FFF1EB", texto: "#C93A0F", sobre: "#FFFFFF" },
  rosa: { forte: "#FF77B9", claro: "#FFE3EF", texto: "#B3246A", sobre: "#0A0A0A" },
  azul: { forte: "#0061EE", claro: "#EAF1FF", texto: "#0047B3", sobre: "#FFFFFF" },
  verde: { forte: "#01A652", claro: "#E6F7EE", texto: "#017A3D", sobre: "#FFFFFF" },
  amarelo: { forte: "#FFCF03", claro: "#FFF7D6", texto: "#6E5300", sobre: "#0A0A0A" },
  lilas: { forte: "#8D93F2", claro: "#EEEDFF", texto: "#4B3FA8", sobre: "#0A0A0A" },
  areia: { forte: "#A0A0AA", claro: "#F0F0F4", texto: "#4A4A52", sobre: "#0A0A0A" },
};

/* CORES DAS TELAS (Walter, 29/12/2026: "a pessoa tem q ter a opcao de ter a cor
   q ela selecionou ou a padrao do sistema em todas as telas"). O tom de área
   deixou de ser um hex fixo: virou var(--minha-x, #corDoCria). Com a opção
   "Minha cor" (padrão), o lib/coresDasTelas.ts escreve --minha-* no <html> e
   toda tela pega a cor da pessoa; com "Cores do Cria" a variável não existe e
   vale a cor de reserva, que é a de antes. O areia é cinza neutro (rascunho,
   inativo, Configurações) e fica cinza nos dois modos.
   Atenção: isto é texto de CSS, não hex. Não dá pra somar transparência no
   fim ("...8c") nem fazer conta: pra isso use TOM_CRIA ou color-mix. */
const segue = (t: Tom) => t !== "areia";
const ref = (nome: string, hex: string) => `var(--minha-${nome}, ${hex})`;

export const TOM: Record<Tom, CoresDoTom> = Object.fromEntries(
  (Object.keys(TOM_CRIA) as Tom[]).map((t) => {
    const c = TOM_CRIA[t];
    return [t, segue(t) ? { forte: ref("forte", c.forte), claro: ref("claro", c.claro), texto: ref("texto", c.texto), sobre: ref("sobre", c.sobre) } : c];
  }),
) as Record<Tom, CoresDoTom>;

/** Cor das bolas decorativas da faixa. Na "Minha cor" a bola teria a mesma cor
 *  da faixa e sumiria, então usa um tom vizinho calculado (--minha-bola). */
export function corDaBola(t: Tom): string {
  return segue(t) ? ref("bola", TOM_CRIA[t].forte) : TOM_CRIA[t].forte;
}

function vars(c: CoresDoTom, textoEscuro: string): CSSProperties {
  return {
    ["--tom-forte" as string]: c.forte,
    ["--tom-claro" as string]: c.claro,
    ["--tom-texto" as string]: c.texto,
    ["--tom-sobre" as string]: c.sobre,
    // Lida pelo .dark .tom-claro (index.css). Vai sempre junto porque variável
    // CSS herda: sem ela, uma etiqueta fixa dentro de uma tela pegaria a do pai.
    ["--tom-texto-escuro" as string]: textoEscuro,
  };
}

/** Variáveis CSS do tom da ÁREA (segue a opção Cores das telas). Use junto das
 *  classes .tom-claro / .tom-forte. */
export function tomVars(t: Tom): CSSProperties {
  const noEscuro = `color-mix(in srgb, ${TOM_CRIA[t].forte} 65%, white)`;
  return vars(TOM[t], segue(t) ? `var(--minha-texto-escuro, ${noEscuro})` : noEscuro);
}

/** Igual ao tomVars, mas com a cor do Cria SEMPRE. Só pra cor que quer dizer
 *  alguma coisa: verde de gravado, amarelo de esperando, coluna do quadro. */
export function tomVarsFixo(t: Tom): CSSProperties {
  return vars(TOM_CRIA[t], `color-mix(in srgb, ${TOM_CRIA[t].forte} 65%, white)`);
}

/** Aro dos stories do Instagram, pra avatar de cliente com pendência. */
export const ARO_INSTA = "conic-gradient(#FFCF03, #EA4918, #FF77B9, #0061EE, #FFCF03)";

/** Cor de cada área da social mídia, pelo pedaço da rota. Mesma cor no menu,
 *  na faixa do topo e no cartão do Início que leva pra lá. */
export const TOM_DA_ROTA: Record<string, Tom> = {
  dashboard: "laranja",
  clientes: "rosa",
  agenda: "azul",
  aprovacoes: "amarelo",
  criakut: "areia",
  mensagens: "lilas",
  criapost: "laranja",
  criacrm: "rosa",
  criacaixa: "azul",
  captacao: "verde",
  hubcria: "amarelo",
  equipe: "lilas",
  // Walter, 29/12/2026: no menu da social mídia esta tela é lilás, mas a faixa caía no laranja padrão.
  "conectar-ia": "lilas",
  relatorio: "verde",
  parceria: "amarelo",
  comissoes: "amarelo",
  contas: "areia",
  configuracoes: "areia",
  tutoriais: "areia",
  lixeira: "areia",
};

/** Tom do módulo pelo código do catálogo (menu lateral e Seus módulos). */
export const TOM_DO_MODULO: Record<string, Tom> = {
  aprovapost_externo: "laranja",
  crm: "rosa",
  financeiro: "azul",
  cria_captacao: "verde",
  hub_cria: "amarelo",
};

export function tomDaRota(pathname: string): Tom {
  for (const s of pathname.split("/").filter(Boolean)) {
    const t = TOM_DA_ROTA[s];
    if (t) return t;
  }
  return "laranja";
}
