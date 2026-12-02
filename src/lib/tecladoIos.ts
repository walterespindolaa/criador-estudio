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

/* BARRA DE BAIXO PARADA NO MEIO DA TELA (Walter, 02/12/2026, print do Admin no
   iPhone: a barra ficou na altura onde o teclado estava, com ele já fechado).
   Com o teclado aberto a barra some (classe no <html>, regra no index.css) e
   volta quando ele fecha: sumir e voltar faz o iOS calcular a posição de novo.
   O empurrão de 1px acorda a rolagem, que é quem segura a posição antiga. */
const CLASSE = "teclado-aberto";
function marcarTeclado(aberto: boolean): void {
  const h = document.documentElement;
  if (h.classList.contains(CLASSE) === aberto) return;
  h.classList.toggle(CLASSE, aberto);
  if (aberto || temJanelaAberta()) return;
  const y = window.scrollY;
  window.scrollTo(window.scrollX, y > 0 ? y - 1 : 1);
  requestAnimationFrame(() => window.scrollTo(window.scrollX, y));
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
    if (vv) marcarTeclado(campoComFoco() && vv.scale < 1.05 && window.innerHeight - vv.height > 150);
    if (vv && vv.height >= window.innerHeight - 80) setTimeout(devolver, 50);
  });
  // Saiu de um campo sem entrar em outro (o foco troca de campo no mesmo instante).
  document.addEventListener("focusout", () => setTimeout(() => {
    devolver();
    if (!campoComFoco()) marcarTeclado(false);
  }, 120));
}
