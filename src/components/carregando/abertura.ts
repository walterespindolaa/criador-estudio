/* ABERTURA DO APP (Walter, 29/12/2026: "precisa ser todo aplicativo RÁPIDO e
   FLUIDO, sem travas e gargalos e demoras").

   O index.html já nasce com a logo desenhada (#cria-abertura), em HTML e CSS
   puros, por cima de tudo. Aqui mora só a regra de QUANDO ela sai: quando o
   React já montou, nenhuma tela cheia de carregando está na tela e nenhuma
   troca de endereço está pendente. Antes, a abertura era uma fila de telas de
   carregando (sessão, papel, plano, casca, página) e a logo reiniciava a
   animação a cada uma; agora é uma só, contínua, do toque no ícone até o app. */

let cheias = 0;
let montou = false;
let trocaPendente = false;
let saiu = false;
let relogio: ReturnType<typeof setTimeout> | undefined;

function tirar() {
  if (saiu) return;
  saiu = true;
  const el = document.getElementById("cria-abertura");
  if (!el) return;
  el.classList.add("cc-sai");
  // 260 ms: o tempo do esmaecer (220 ms no CSS do index.html) e uma folga.
  setTimeout(() => el.remove(), 260);
}

function conferir() {
  if (saiu) return;
  if (relogio) clearTimeout(relogio);
  // 60 ms de folga: entre uma tela de carregando sair e a próxima entrar passa
  // um quadro ou dois, e a abertura não pode piscar nesse intervalo.
  relogio = setTimeout(() => {
    if (montou && cheias === 0 && !trocaPendente) tirar();
  }, 60);
}

/** O React pintou a primeira árvore. Chamado por um efeito na raiz do App. */
export function reactMontou() {
  montou = true;
  conferir();
}

/** Uma tela cheia de carregando entrou. Devolve a função de avisar que saiu. */
export function telaCheiaEntrou(): () => void {
  cheias += 1;
  let avisou = false;
  return () => {
    if (avisou) return;
    avisou = true;
    cheias = Math.max(0, cheias - 1);
    conferir();
  };
}

/** O endereço mudou e a tela nova ainda não pintou (ou já pintou). */
export function definirTrocaPendente(pendente: boolean) {
  trocaPendente = pendente;
  if (!pendente) conferir();
}

/* Rede de segurança: aconteça o que acontecer (erro na raiz, chunk que não
   chega), a abertura nunca fica presa por cima do app. 8 s é mais que a pior
   abertura medida (6 s no simulador, antes desta mudança). */
if (typeof window !== "undefined" && import.meta.env.MODE !== "test") setTimeout(tirar, 8000);
