/* BORDA BRANCA DE ADESIVO, OPCIONAL (Walter, 31/12/2026: "nao pode ter essa borda branca em
   todas... tem q ser opcional").
   A figurinha pintada agora é guardada SEM o anel branco (scripts/figurinhas/recortar-pintadas.py
   tira o anel no recorte). Quando a pessoa liga a borda, ela é desenhada aqui, por código:
     na tela:   sombras brancas sem desfoque em volta da imagem (filter: drop-shadow);
     no canvas: cópias brancas da silhueta em volta, e a imagem por cima.
   Os dois usam a MESMA espessura, em fração do lado maior da figurinha, pra o que a pessoa vê
   ser o que sai no story exportado e na figurinha copiada.
   Por que não guardar duas imagens (com e sem borda): dobrava o peso da pasta (11 MB viram 22). */

/** Espessura da borda em fração do lado maior da figurinha. O anel das folhas originais tinha uns
    13 px numa peça de 330 px (4%); 3,6% fica igual à vista sem engrossar as peças finas. */
export const ESPESSURA_BORDA = 0.036;

/* Patch bordado e papelaria (alfinete, clipe, fita, papel) nunca têm borda de adesivo: o patch já
   tem a beirada de linha e a papelaria serve pra "prender" coisa no story, com borda ela vira
   adesivo de clipe. Pra essas o interruptor nem aparece. */
const SEM_BORDA = /^(patch|papelaria)-/;
/** `arq` é o nome do arquivo da pintada (sem pasta e sem extensão). */
export const podeTerBorda = (arq: string | undefined | null): boolean => !!arq && !SEM_BORDA.test(arq);

/** As oito direções do contorno. Em cadeia, as sombras somam: o resultado é um octógono, que a olho
    é um círculo nessa espessura. */
const DIRECOES: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];

/** Valor de `filter` (CSS) que desenha a borda numa imagem cujo lado maior mede `ladoPx` na tela.
    A cadeia de sombras SOMA os deslocamentos: com as oito direções, a soma dá 2,4 passos pra
    qualquer lado, então cada passo leva a espessura dividida por 2,4.
    `leve`: só quatro sombras (a miniatura da gaveta é pequena e são dezenas na tela; o canto
    quadrado não se nota em 3 px e o celular agradece). */
export function filtroBorda(ladoPx: number, leve = false): string {
  const r = Math.max(1, ladoPx * ESPESSURA_BORDA);
  const passo = leve ? r * 0.85 : r / 2.4;
  const n = (v: number) => `${(v * passo).toFixed(2)}px`;
  return (leve ? DIRECOES.slice(0, 4) : DIRECOES).map(([x, y]) => `drop-shadow(${n(x)} ${n(y)} 0 #fff)`).join(" ");
}

type Fonte = CanvasImageSource & { width: number; height: number };

/** Silhueta branca da imagem (mesma opacidade, cor branca). */
function silhueta(img: Fonte, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, c.width, c.height);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Desenha a imagem com a borda branca em volta, na caixa (x, y, w, h) do canvas. A borda sai pra
    fora da caixa, como na tela (a sombra do CSS também não muda o tamanho da imagem). */
export function desenharComBorda(g: CanvasRenderingContext2D, img: Fonte, x: number, y: number, w: number, h: number) {
  const r = Math.max(1, Math.max(w, h) * ESPESSURA_BORDA);
  const s = silhueta(img, w, h);
  // dois anéis de cópias (raio cheio e meio raio) fecham a borda sem deixar fresta em peça fina
  for (const raio of [r, r / 2]) {
    const passos = raio === r ? 24 : 12;
    for (let i = 0; i < passos; i++) {
      const a = (i / passos) * Math.PI * 2;
      g.drawImage(s, x + Math.cos(a) * raio, y + Math.sin(a) * raio, w, h);
    }
  }
  g.drawImage(img, x, y, w, h);
}

/** Canvas novo com a imagem e a borda (pra copiar a figurinha com borda). */
export function comBorda(img: Fonte): HTMLCanvasElement {
  const w = img.width, h = img.height, m = Math.ceil(Math.max(w, h) * ESPESSURA_BORDA) + 2;
  const c = document.createElement("canvas");
  c.width = w + m * 2; c.height = h + m * 2;
  desenharComBorda(c.getContext("2d")!, img, m, m, w, h);
  return c;
}
