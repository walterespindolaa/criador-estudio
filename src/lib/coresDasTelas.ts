/* CORES DAS TELAS (Walter, 29/12/2026: "os detalhes sobre a cor precisam ser
   dadas pelo usuario, nao da pra ficar uma tela toda rosa pra um usuario homem
   por exemplo e vice versa... a pessoa tem q ter a opcao de ter a cor q ela
   selecionou ou a padrao do sistema em todas as telas").

   Substitui a decisão de 01/12/2026 de uma cor fixa por área. Duas opções:
     · "minha": toda tela usa a cor de destaque da pessoa (laranja do Cria se
       ela nunca escolheu). É o PADRÃO de todo mundo.
     · "cria": as cores por área de antes (Mundo CRIA rosa, Planejar azul...).

   Como funciona: o visualCriador.ts entrega cada tom como
   var(--minha-forte, #corDoCria). No modo "minha" este arquivo escreve as
   variáveis --minha-* no <html>, já com contraste calculado; no modo "cria"
   elas saem e vale a cor de reserva. Nenhuma tela precisa saber do modo.

   Fica só no aparelho (localStorage), igual ao modo claro/escuro antes de ir
   pro perfil: não existe coluna pra isso e a regra foi não criar tabela nem
   migration agora. */

export type CoresDasTelas = "minha" | "cria";
export const CHAVE_CORES = "cria-cores-das-telas";

export function lerCoresDasTelas(): CoresDasTelas {
  try {
    return localStorage.getItem(CHAVE_CORES) === "cria" ? "cria" : "minha";
  } catch {
    return "minha";
  }
}

export function salvarCoresDasTelas(m: CoresDasTelas): void {
  try { localStorage.setItem(CHAVE_CORES, m); } catch { /* storage bloqueado: vale só nesta visita */ }
}

/* ── Conta de cor (pura, testada em coresDasTelas.test.ts) ─────────────── */

const BRANCO = "#FFFFFF";
/** Texto claro e escuro do botão principal (os mesmos do applyTheme). */
export const SOBRE_CLARO = "#F9F7F3";
export const SOBRE_ESCURO = "#1D1B18";
/** Cartão do modo escuro (index.css, .dark --card: 45 8% 12%). É o fundo mais
 *  claro em que uma etiqueta aparece no escuro, então é o pior caso do contraste. */
export const CARTAO_ESCURO = "#211F1C";

const canal = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);

export function luminanciaDe(hex: string): number {
  const ch = [1, 3, 5].map((i) => {
    const v = canal(hex, i) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrasteEntre(a: string, b: string): number {
  const la = luminanciaDe(a), lb = luminanciaDe(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Mistura a com b: t = 0 devolve a, t = 1 devolve b. */
export function misturarCores(a: string, b: string, t: number): string {
  const c = [1, 3, 5].map((i) => Math.round(canal(a, i) + (canal(b, i) - canal(a, i)) * t));
  return `#${c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

/** Anda de `de` até `ate` em passos de 2% e para no primeiro que passa no teste. */
function andarAte(de: string, ate: string, passa: (cor: string) => boolean): string {
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const cor = misturarCores(de, ate, Math.min(1, t));
    if (passa(cor)) return cor;
  }
  return ate;
}

export type TonsDaMinhaCor = {
  /** Faixa cheia, quadradinho do ícone, botão. */
  forte: string;
  /** Texto e ícone em cima do forte. */
  sobre: string;
  /** Fundo de etiqueta e de bloco de número. */
  claro: string;
  /** Texto em cima do claro. */
  texto: string;
  /** Bolas decorativas da faixa: a mesma cor um pouco puxada pro texto, pra aparecer. */
  bola: string;
};

const hexOk = (h: string) => /^#[0-9a-fA-F]{6}$/.test(h);

/** Os tons de uma tela a partir da cor da pessoa.
 *  `forteBase` e `sobreBase` são a cor e o texto do botão principal (o que o
 *  applyAccent já resolveu), pra faixa e botão saírem iguais. Mínimos: texto
 *  no claro 4,5:1; texto no forte 3:1 (é sempre título ou ícone, grande e em
 *  negrito); no escuro, o forte tem 3:1 contra o cartão pra não sumir. */
export function tonsDaMinhaCor(forteBase: string, sobreBase: string, modo: "light" | "dark"): TonsDaMinhaCor {
  const base = hexOk(forteBase) ? forteBase : "#EA4918";
  const sobreIni = hexOk(sobreBase) ? sobreBase : SOBRE_CLARO;

  if (modo === "dark") {
    const forte = andarAte(base, BRANCO, (c) => contrasteEntre(c, CARTAO_ESCURO) >= 3);
    const sobre = melhorSobre(forte, sobreIni);
    // Mesmo desenho do .dark .tom-claro (20% da cor em cima do cartão), só que sólido.
    const claro = misturarCores(CARTAO_ESCURO, forte, 0.2);
    const texto = andarAte(misturarCores(forte, BRANCO, 0.35), BRANCO, (c) => contrasteEntre(c, claro) >= 4.5);
    return { forte, sobre, claro, texto, bola: misturarCores(forte, sobre, 0.22) };
  }

  const forte = base;
  const sobre = melhorSobre(forte, sobreIni);
  const claro = misturarCores(BRANCO, forte, 0.14);
  const texto = andarAte(forte, "#000000", (c) => contrasteEntre(c, claro) >= 4.5);
  return { forte, sobre, claro, texto, bola: misturarCores(forte, sobre, 0.22) };
}

/** Fica com o texto do botão se ele dá 3:1; senão pega o que contrasta mais. */
function melhorSobre(forte: string, preferido: string): string {
  if (contrasteEntre(forte, preferido) >= 3) return preferido;
  return contrasteEntre(forte, SOBRE_CLARO) >= contrasteEntre(forte, SOBRE_ESCURO) ? SOBRE_CLARO : SOBRE_ESCURO;
}

/* ── Pintura no <html> ─────────────────────────────────────────────────── */

const VARS = ["--minha-forte", "--minha-sobre", "--minha-claro", "--minha-texto", "--minha-texto-escuro", "--minha-bola"];

/** Chamado pelo applyAccent toda vez que a cor de destaque ou o modo muda. */
export function pintarCoresDasTelas(forteBase: string, sobreBase: string, escuro: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const modo = lerCoresDasTelas();
  root.setAttribute("data-cores", modo);
  if (modo === "cria") {
    VARS.forEach((v) => root.style.removeProperty(v));
    return;
  }
  const t = tonsDaMinhaCor(forteBase, sobreBase, escuro ? "dark" : "light");
  root.style.setProperty("--minha-forte", t.forte);
  root.style.setProperty("--minha-sobre", t.sobre);
  root.style.setProperty("--minha-claro", t.claro);
  root.style.setProperty("--minha-texto", t.texto);
  // O .dark .tom-claro lê esta; no claro ela fica igual ao texto e ninguém usa.
  root.style.setProperty("--minha-texto-escuro", t.texto);
  root.style.setProperty("--minha-bola", t.bola);
}
