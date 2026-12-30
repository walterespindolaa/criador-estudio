/* GERA AS ARTES DAS PRÉVIAS DE LINK (public/og) · Walter, 30/12/2026
   "melhore as imagens quando enviar o link do cria no whatsapp"

   Rodar:  node scripts/gerar-previas.mjs
   Saída:  public/og/<arte>.png        arte pronta (1200x630)
           public/og/base/<arte>.png   base sem linha de apoio (a função api/og
                                       escreve por cima quem enviou, cliente e mês)
           CRIA/lp-cria/og.png         a mesma arte "cria", pro site
           CRIA/previas-link/          galeria de conferência (não vai pro ar):
                                       as artes de link de cliente com a logo do
                                       Cria, só pra olhar o desenho
   Depois:  npx vite-node scripts/galeria-previas.ts  (exemplos com nome e mês)

   Por que imagem pronta e não desenho na hora: a Fleur Porta (fonte oficial)
   é paga e não pode ficar em public/fonts pra qualquer um baixar. Aqui ela é
   lida do disco só pra pintar o PNG. O desenho é HTML tirado em foto pelo
   Chromium do Playwright, que já é dependência do projeto.

   As fontes e as logos oficiais ficam fora do git (pasta CRIA/, material da
   marca). Sem elas o script para e diz qual arquivo faltou. */
import { chromium } from "playwright";
import { readFileSync, mkdirSync, existsSync, copyFileSync, statSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ARTES, PALETA, MEDIDAS, tintaDoFundo } from "../src/lib/previa-temas.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const MARCA = join(RAIZ, "CRIA/loja-app/prints/molde");
const FONTES = join(RAIZ, "CRIA/criativos/ads-motion/a");
const ARQ = {
  fleur: join(MARCA, "FleurPorta-Regular.otf"),
  grand: join(FONTES, "grand-hotel-latin-400-normal.woff2"),
  r500: join(FONTES, "roboto-latin-500-normal.woff2"),
  r700: join(FONTES, "roboto-latin-700-normal.woff2"),
  logoLaranja: join(MARCA, "logo-oficial-laranja.png"),
  logoBranco: join(MARCA, "logo-oficial-branco.png"),
};
for (const [k, v] of Object.entries(ARQ)) {
  if (!existsSync(v)) { console.error(`Falta o arquivo da marca (${k}): ${v}`); process.exit(1); }
}
const b64 = (p) => readFileSync(p).toString("base64");
const dado = (p, mime) => `data:${mime};base64,${b64(p)}`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Tom sobre tom: a cor do fundo um pouco mais clara (mesma conta do molde da loja). */
function clarear(hex, p) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * p));
  return `rgb(${c.join(",")})`;
}
/** No creme o tom sobre tom some se clarear: ali ele escurece um fio. */
function tom(fundo) {
  if (fundo !== "creme") return clarear(PALETA[fundo], 0.14);
  return "#ECE8D6";
}

const CSS = `
@font-face{font-family:"Fleur Porta";src:url(${dado(ARQ.fleur, "font/otf")})}
@font-face{font-family:"Grand Hotel";src:url(${dado(ARQ.grand, "font/woff2")})}
@font-face{font-family:"Roboto";font-weight:500;src:url(${dado(ARQ.r500, "font/woff2")})}
@font-face{font-family:"Roboto";font-weight:700;src:url(${dado(ARQ.r700, "font/woff2")})}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${MEDIDAS.largura}px;height:${MEDIDAS.altura}px;overflow:hidden}
body{position:relative;font-family:Roboto,sans-serif;background:var(--bg);color:var(--txt)}
.tom{position:absolute;border-radius:50%;background:var(--tom)}
.logo{position:absolute;left:50%;transform:translateX(-50%);top:${MEDIDAS.topoY}px;height:${MEDIDAS.topoAltura}px}
.frase{position:absolute;left:312px;width:576px;top:124px;height:${MEDIDAS.linhaY - 124 - 34}px;display:flex;align-items:flex-end;justify-content:center;text-align:center}
.frase span{font-family:"Fleur Porta",serif;line-height:1.0;letter-spacing:-1px;display:block}
.frase em{font-family:"Grand Hotel",cursive;font-style:normal;font-size:1.24em;color:var(--acento);line-height:.8;padding:0 .04em;white-space:nowrap}
.sub{position:absolute;left:150px;right:150px;top:${MEDIDAS.linhaY}px;height:${MEDIDAS.linhaAltura}px;display:flex;align-items:center;justify-content:center;font-size:31px;font-weight:500;white-space:nowrap}
.pil{position:absolute;left:50%;transform:translateX(-50%);bottom:44px;white-space:nowrap;font-weight:700;font-size:24px;letter-spacing:1.2px;text-transform:uppercase;padding:14px 30px;border-radius:999px;border:4px solid ${PALETA.preto};background:var(--pil);color:${PALETA.preto};box-shadow:6px 6px 0 ${PALETA.preto}}
.stk{position:absolute;left:44px;top:192px;width:196px;height:196px;border:9px solid ${PALETA.creme};border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:31px;letter-spacing:.5px;text-transform:uppercase;text-align:center;line-height:1.02;box-shadow:7px 7px 0 ${PALETA.preto};transform:rotate(-9deg)}
.selo{position:absolute}
.conf{position:absolute;border-radius:50%}
`;

/** Confete da marca: as cores de apoio juntas, fora a cor do próprio fundo. */
function confete(fundo) {
  const cores = ["rosa", "verde", "azul", "amarelo", "laranja"].filter((c) => c !== fundo);
  const pontos = [[196, 62, 22], [182, 520, 30], [936, 438, 20], [1010, 560, 34], [92, 150, 16], [1150, 478, 18]];
  return pontos.map(([x, y, t], i) =>
    `<i class="conf" style="left:${x}px;top:${y}px;width:${t}px;height:${t}px;background:${PALETA[cores[i % cores.length]]}"></i>`).join("");
}

function html(nome, a, base) {
  const t = tintaDoFundo(a.fundo);
  const corAdesivo = PALETA[a.adesivo.cor];
  const textoAdesivo = a.adesivo.cor === "azul" || a.adesivo.cor === "verde" ? PALETA.creme : PALETA.preto;
  const frase = esc(a.frase).replace(/\*([^*]+)\*/g, "<em>$1</em>");
  const selo = dado(join(RAIZ, "public/stickers", a.selo), "image/png");
  const seloLargo = a.selo.includes("ideia-ao-post");
  // A pílula nunca some no fundo: amarela em tudo, creme no amarelo.
  const pil = a.fundo === "amarelo" ? PALETA.creme : PALETA.amarelo;
  const semLogo = base && a.marcaDeQuemEnvia;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${CSS}</style></head>
<body style="--bg:${PALETA[a.fundo]};--tom:${tom(a.fundo)};--txt:${t.texto};--acento:${t.acento};--pil:${pil}">
<div class="tom" style="width:620px;height:620px;left:-250px;top:330px"></div>
<div class="tom" style="width:460px;height:460px;right:-170px;top:-190px"></div>
${confete(a.fundo)}
<img class="selo" src="${selo}" style="${seloLargo ? "width:292px;right:-14px;top:206px;transform:rotate(-12deg)" : "width:232px;right:24px;top:150px;transform:rotate(11deg)"}">
<div class="stk" style="background:${corAdesivo};color:${textoAdesivo}">${esc(a.adesivo.texto).replace(/\|/g, "<br>")}</div>
${semLogo ? "" : `<img class="logo" src="${dado(t.logo === "laranja" ? ARQ.logoLaranja : ARQ.logoBranco, "image/png")}">`}
<div class="frase"><span id="f">${frase}</span></div>
${base ? "" : `<div class="sub">${esc(a.sub)}</div>`}
<div class="pil">${esc(a.pilula)}</div>
</body></html>`;
}

const saida = join(RAIZ, "public/og");
const galeria = join(RAIZ, "CRIA/previas-link");
mkdirSync(join(saida, "base"), { recursive: true });
mkdirSync(galeria, { recursive: true });
/* O Chromium que o Playwright do projeto pede pode não estar baixado nesta
   máquina. Em vez de baixar outro, usa o que já existe: o do cache do
   Playwright (qualquer versão) ou o Chrome instalado. */
function chromiumDaMaquina() {
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  if (existsSync(cache)) {
    for (const d of readdirSync(cache).filter((x) => x.startsWith("chromium_headless_shell-")).sort().reverse()) {
      for (const sub of readdirSync(join(cache, d))) {
        const exe = join(cache, d, sub, "chrome-headless-shell");
        if (existsSync(exe)) return { executablePath: exe };
      }
    }
  }
  return existsSync("/Applications/Google Chrome.app") ? { channel: "chrome" } : {};
}
const navegador = await chromium.launch(chromiumDaMaquina());
const pagina = await navegador.newPage({ viewport: { width: MEDIDAS.largura, height: MEDIDAS.altura }, deviceScaleFactor: 1 });
const pesos = [];

for (const [nome, a] of Object.entries(ARTES)) {
  for (const base of a.comBase ? [false, true] : [false]) {
    await pagina.setContent(html(nome, a, base), { waitUntil: "load" });
    await pagina.evaluate(() => document.fonts.ready);
    // A frase cabe em até duas linhas na caixa: começa grande e desce até caber.
    await pagina.evaluate(() => {
      const f = document.getElementById("f"); const caixa = f.parentElement;
      for (let tam = 104; tam >= 56; tam -= 2) {
        f.style.fontSize = `${tam}px`;
        if (f.scrollHeight <= caixa.clientHeight && f.scrollWidth <= caixa.clientWidth && f.getClientRects().length && f.offsetHeight <= tam * 2.3) break;
      }
    });
    // Link de cliente só vai pro ar como base (o topo é de quem enviou). A
    // versão com a logo do Cria fica na galeria, pra conferir o desenho.
    const soGaleria = !base && a.marcaDeQuemEnvia;
    const arquivo = soGaleria ? join(galeria, `desenho-${nome}.png`) : join(saida, base ? "base" : "", `${nome}.png`);
    await pagina.screenshot({ path: arquivo, type: "png" });
    pesos.push([arquivo.replace(`${RAIZ}/`, ""), statSync(arquivo).size]);
  }
}
await navegador.close();

// O site (criasocialclub.com.br) usa a mesma arte da marca.
copyFileSync(join(saida, "cria.png"), join(RAIZ, "CRIA/lp-cria/og.png"));

let estourou = false;
for (const [arq, n] of pesos) {
  const kb = Math.round(n / 1024);
  if (kb >= 300) estourou = true;
  console.log(`${String(kb).padStart(4)} KB  ${arq}`);
}
if (estourou) { console.error("Alguma arte passou de 300 KB: o WhatsApp ignora imagem pesada."); process.exit(1); }
