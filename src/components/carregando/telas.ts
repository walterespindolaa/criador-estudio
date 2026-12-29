import { lazy, type ComponentType } from "react";

/* TELAS QUE CHEGAM ANTES DO TOQUE (Walter, 29/12/2026: "precisa ser todo
   aplicativo RÁPIDO e FLUIDO, sem travas e gargalos e demoras").

   Toda página do Cria é um arquivo separado, baixado na primeira visita. Quem
   baixa só no clique faz a pessoa esperar olhando a tela antiga. Aqui cada
   tela é registrada junto com o endereço dela, e o arquivo começa a chegar em
   três momentos, todos ANTES do clique terminar:
   1. na abertura, a casca e a tela do endereço em que o app está abrindo, em
      paralelo com a sessão (antes era uma fila: sessão, depois casca, depois tela);
   2. quando o dedo encosta (ou o mouse passa) num link;
   3. na ociosidade, as telas dos links que estão visíveis (menu, barra de baixo).

   É genérico de propósito: escuta os links da página inteira, então menu,
   barra, cards e atalhos ganham o mesmo comportamento sem ninguém lembrar. */

type Carregar = () => Promise<unknown>;
type Registro = { caminho: string; exato: boolean; carregar: Carregar };

const telas: Registro[] = [];
const cascas: Registro[] = [];
const pedidos = new Set<Carregar>();

function registrar(lista: Registro[], carregar: Carregar, caminhos: string[]) {
  for (const c of caminhos) {
    const exato = c.endsWith("$");
    lista.push({ caminho: exato ? c.slice(0, -1) : c, exato, carregar });
  }
}

/** lazy() + registro do endereço. "$" no fim = só o endereço exato;
 *  sem "$" vale também pros endereços que começam com ele. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function tela<T extends ComponentType<any>>(carregar: () => Promise<{ default: T }>, ...caminhos: string[]) {
  registrar(telas, carregar, caminhos);
  return lazy(carregar);
}

/** Igual a tela(), pra casca (menu, topo, barra) que envolve várias telas. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function casca<T extends ComponentType<any>>(carregar: () => Promise<{ default: T }>, ...caminhos: string[]) {
  registrar(cascas, carregar, caminhos);
  return lazy(carregar);
}

function achar(lista: Registro[], caminho: string): Registro | undefined {
  let melhor: Registro | undefined;
  for (const r of lista) {
    const bate = r.exato ? caminho === r.caminho : caminho === r.caminho || caminho.startsWith(`${r.caminho}/`);
    // O endereço mais comprido ganha: /socialmidia/clientes$ antes de /socialmidia/clientes.
    if (bate && (!melhor || r.caminho.length > melhor.caminho.length || (r.exato && !melhor.exato && r.caminho.length === melhor.caminho.length))) melhor = r;
  }
  return melhor;
}

function pedir(r: Registro | undefined): Promise<unknown> | undefined {
  if (!r || pedidos.has(r.carregar)) return undefined;
  pedidos.add(r.carregar);
  // Falhou (sem internet)? Sai da lista pra próxima tentativa valer.
  return r.carregar().catch(() => { pedidos.delete(r.carregar); });
}

/** Começa a baixar a casca e a tela de um endereço. Chamar de novo não custa nada. */
export function aquecer(caminho: string): Promise<unknown> {
  const limpo = caminho.length > 1 ? caminho.replace(/\/+$/, "") : caminho;
  return Promise.all([pedir(achar(cascas, limpo)), pedir(achar(telas, limpo))]);
}

function caminhoDoLink(alvo: EventTarget | null): string | null {
  if (!(alvo instanceof Element)) return null;
  const a = alvo.closest("a[href]");
  if (!(a instanceof HTMLAnchorElement)) return null;
  if (a.origin !== window.location.origin || a.target === "_blank" || a.hasAttribute("download")) return null;
  return a.pathname;
}

function economizando(): boolean {
  const con = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!con && (con.saveData === true || con.effectiveType === "2g" || con.effectiveType === "slow-2g");
}

type JanelaOciosa = Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
function naOciosidade(fazer: () => void) {
  const w = window as JanelaOciosa;
  if (w.requestIdleCallback) w.requestIdleCallback(fazer, { timeout: 4000 });
  else setTimeout(fazer, 1500);
}

let varredura: ReturnType<typeof setTimeout> | undefined;
/** Baixa, uma por vez e só na ociosidade, as telas dos links visíveis agora. */
function aquecerLinksVisiveis() {
  if (economizando()) return;
  const vistos = new Set<string>();
  document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]').forEach((a) => {
    if (a.target !== "_blank" && vistos.size < 24) vistos.add(a.pathname);
  });
  const fila = [...vistos];
  const proximo = () => {
    const caminho = fila.shift();
    if (caminho === undefined) return;
    // Em série: várias de uma vez disputariam a rede com o dado da tela aberta.
    void aquecer(caminho).then(() => naOciosidade(proximo));
  };
  naOciosidade(proximo);
}

/** Agenda a varredura dos links depois que a tela nova assentou. */
export function telaTrocou() {
  if (varredura) clearTimeout(varredura);
  varredura = setTimeout(aquecerLinksVisiveis, 1200);
}

let ligado = false;
/** Liga os ouvintes da página inteira. Chamado uma vez, no main.tsx. */
export function ligarPrecarga() {
  if (ligado || typeof window === "undefined") return;
  ligado = true;
  const aoEncostar = (e: Event) => {
    const caminho = caminhoDoLink(e.target);
    if (caminho) void aquecer(caminho);
  };
  // touchstart chega uns 100 ms antes do clique; mouseover, bem antes disso.
  document.addEventListener("touchstart", aoEncostar, { passive: true, capture: true });
  document.addEventListener("mouseover", aoEncostar, { passive: true, capture: true });
  document.addEventListener("focusin", aoEncostar, { passive: true, capture: true });
  telaTrocou();
}
