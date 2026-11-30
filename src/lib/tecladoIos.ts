/* TECLADO DO IPHONE DESLOCANDO A JANELA (Gabriela, 30/11/2026: "apertei em
   novo stories e ficou assim", print com o editor cortado no topo e o fundo
   escuro só até a metade). No iPhone, quando um campo dentro de uma janela fixa
   (Dialog do Radix) ganha foco, o Safari rola a página inteira pra cima pra
   mostrar o campo acima do teclado. Ao fechar o teclado, com a rolagem do fundo
   travada pela janela, ele nem sempre devolve: a janela fica deslocada pra cima
   e a parte de baixo da tela fica sem o fundo escuro. Aqui, quando o teclado
   fecha e tem janela aberta (body com data-scroll-locked), a página volta pro
   lugar. Fora disso nada muda. */

function temJanelaAberta(): boolean {
  return document.body.hasAttribute("data-scroll-locked") || document.body.style.overflow === "hidden";
}

function campoComFoco(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

export function ligarCorrecaoDoTecladoIos(): void {
  if (typeof window === "undefined") return;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!ios) return;
  const devolver = () => {
    if (!temJanelaAberta() || campoComFoco()) return;
    if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
  };
  // Teclado fechou: a área visível volta a ter a altura da janela.
  window.visualViewport?.addEventListener("resize", () => {
    const vv = window.visualViewport;
    if (vv && vv.height >= window.innerHeight - 80) setTimeout(devolver, 50);
  });
  // Saiu de um campo sem entrar em outro (o foco troca de campo no mesmo instante).
  document.addEventListener("focusout", () => setTimeout(devolver, 120));
}
