import { THEME_PRESETS } from "./themes";

/* ═══════════════════════════════════════════════════════════════════════════
   DONO ÚNICO DO TEMA (Walter, 29/11/2026, plano do app, fase 4: "modo escuro
   de verdade"; decisão: segue o celular por padrão, com escolha manual Claro,
   Escuro ou Sistema).

   Antes, dois sistemas brigavam pelo <html>: o ThemeProvider punha a classe do
   sistema e o applyTheme forçava o modo do tema escolhido (quase sempre claro).
   Ninguém chamava o setTheme e o profiles.theme_mode era gravado, nunca lido.

   Agora são duas coisas separadas, e só este arquivo mexe na classe do <html>:
     · MODO: sistema, claro ou escuro. É da pessoa (vale em qualquer conta que
       ela abrir), fica no aparelho e no profiles.theme_mode.
     · PALETA: o tema (preset) e a cor de destaque. Pode ser da conta ativa.
   A paleta pinta o fundo só quando combina com o modo da tela: um tema claro
   no modo escuro usa o fundo escuro do Cria (index.css, .dark) e mantém a cor
   de destaque. Páginas públicas continuam sempre claras (forcarClaro).
   ═══════════════════════════════════════════════════════════════════════════ */

export type ModoTema = "system" | "light" | "dark";
export type ModoResolvido = "light" | "dark";

export const CHAVE_MODO = "cria-modo-tema";
/** Marca que a pessoa escolheu o modo nas Configurações (não é o padrão). */
export const CHAVE_ESCOLHIDO = "cria-modo-escolhido";
const CHAVE_ANTIGA = "criadores-theme";

/* Cor da barra de status e da barra do navegador (meta theme-color), igual ao
   fundo base de cada modo em index.css. */
const COR_DA_BARRA: Record<ModoResolvido, string> = { light: "#FDFBF5", dark: "#161512" };

// Variáveis que a paleta escreve direto no <html>. No modo que não é o dela,
// saem todas, senão o estilo inline venceria o .dark do index.css.
const VARS_DA_PALETA = [
  "--background", "--card", "--card-foreground", "--foreground", "--popover",
  "--popover-foreground", "--muted", "--accent", "--accent-foreground",
  "--muted-foreground", "--border", "--input", "--sidebar-background",
  "--sidebar-foreground", "--sidebar-accent", "--sidebar-accent-foreground", "--sidebar-border",
];

type Estado = {
  modo: ModoTema;
  preset: string | null;
  claroForcado: number;
  pintarPaleta: ((presetId: string, resolvido: ModoResolvido) => void) | null;
  depoisDoModo: (() => void) | null;
};

const estado: Estado = {
  modo: lerModoSalvo(),
  preset: lerLocal("theme_preset"),
  claroForcado: 0,
  pintarPaleta: null,
  depoisDoModo: null,
};

const ouvintes = new Set<() => void>();

function lerLocal(chave: string): string | null {
  try { return localStorage.getItem(chave); } catch { return null; }
}

function valido(m: unknown): m is ModoTema {
  return m === "system" || m === "light" || m === "dark";
}

export function lerModoSalvo(): ModoTema {
  const salvo = lerLocal(CHAVE_MODO) ?? lerLocal(CHAVE_ANTIGA);
  // Padrão CLARO (Walter, 02/12/2026: escuro só se a pessoa escolher). Antes
  // era "system", e o celular escurecia o app sozinho à noite.
  return valido(salvo) ? salvo : "light";
}

function sistemaEscuro(): boolean {
  try { return window.matchMedia("(prefers-color-scheme: dark)").matches; } catch { return false; }
}

export function modoAtual(): ModoTema {
  return estado.modo;
}

/* Só a área logada escurece. Link público (aprovação, bio, proposta...),
   login e cadastro são desenhados claros e são vistos por quem nunca escolheu
   tema. Mesma lista do script do index.html, que pinta antes do CSS. */
const AREAS_INTERNAS = /^\/(app|socialmidia|parceiro)(\/|$)/;

function rotaInterna(): boolean {
  try { return AREAS_INTERNAS.test(window.location.pathname); } catch { return true; }
}

/** O que a tela mostra agora (sistema já resolvido, página pública forçada clara). */
export function modoResolvido(): ModoResolvido {
  if (estado.claroForcado > 0 || !rotaInterna()) return "light";
  if (estado.modo === "system") return sistemaEscuro() ? "dark" : "light";
  return estado.modo;
}

function pintarBarra(resolvido: ModoResolvido) {
  if (typeof document === "undefined") return;
  const cor = COR_DA_BARRA[resolvido];
  // As duas metas do index.html (uma por prefers-color-scheme) viram uma só,
  // com a cor do modo que a tela mostra de fato (o manual vence o sistema).
  const metas = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
  if (metas.length === 0) {
    const m = document.createElement("meta");
    m.name = "theme-color";
    document.head.appendChild(m);
    metas.push(m);
  }
  metas.forEach((m, i) => {
    if (i === 0) { m.removeAttribute("media"); m.content = cor; }
    else m.remove();
  });
  // Barra de status do app de loja (plugin @capacitor/status-bar, quando o app
  // tiver). Style "DARK" = texto claro, pra fundo escuro.
  const plugins = (window as Window & {
    Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { StatusBar?: { setStyle?: (o: { style: string }) => Promise<void> } } };
  }).Capacitor;
  try {
    // Walter, 29/12/2026: mesmo motivo do salvarArquivo. Sem importar o
    // módulo, `Plugins.StatusBar` vinha vazio e o relógio ficava escuro em
    // fundo escuro quando o tema do Cria era diferente do tema do aparelho.
    if (plugins?.isNativePlatform?.()) {
      void import("@capacitor/status-bar")
        .then(({ StatusBar, Style }) => StatusBar.setStyle({ style: resolvido === "dark" ? Style.Dark : Style.Light }))
        .catch(() => {});
    }
  } catch { /* sem plugin, segue */ }
}

/** Reaplica tudo: classe do <html>, color-scheme, paleta e barra. */
export function aplicarModo(): void {
  if (typeof document === "undefined") return;
  const resolvido = modoResolvido();
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(resolvido);
  root.style.colorScheme = resolvido;
  const preset = estado.preset ? THEME_PRESETS.find((p) => p.id === estado.preset) : null;
  if (preset && preset.mode === resolvido && estado.pintarPaleta) {
    estado.pintarPaleta(preset.id, resolvido);
  } else {
    VARS_DA_PALETA.forEach((v) => root.style.removeProperty(v));
  }
  estado.depoisDoModo?.();
  pintarBarra(resolvido);
  ouvintes.forEach((f) => f());
}

/** Troca o modo (Configurações). Grava no aparelho; o perfil grava quem chamou. */
export function definirModo(m: ModoTema): void {
  estado.modo = valido(m) ? m : "system";
  try {
    localStorage.setItem(CHAVE_MODO, estado.modo);
    localStorage.removeItem(CHAVE_ANTIGA);
  } catch { /* storage bloqueado */ }
  aplicarModo();
}

/** Modo que veio do perfil no servidor (outro aparelho pode ter trocado). */
export function receberModoDoPerfil(m: string | null | undefined): void {
  if (!valido(m) || m === estado.modo) return;
  /* "system" no perfil era o PADRÃO da coluna, não uma escolha (157 de 158
     perfis em 02/12/2026). Só vale se a pessoa escolheu nas Configurações
     deste aparelho; senão o app fica claro (Walter, 02/12/2026). */
  if (m === "system" && lerLocal(CHAVE_ESCOLHIDO) !== "1") return;
  definirModo(m);
}

/** Guardado pelo applyTheme: qual paleta está ativa e como pintá-la. */
export function registrarPaleta(
  presetId: string | null,
  pintar: (presetId: string, resolvido: ModoResolvido) => void,
  depois: () => void,
): void {
  estado.preset = presetId;
  estado.pintarPaleta = pintar;
  estado.depoisDoModo = depois;
}

/** Página pública: fica clara enquanto montada. Devolve a função que solta. */
export function forcarClaro(): () => void {
  estado.claroForcado++;
  aplicarModo();
  let solto = false;
  return () => {
    if (solto) return;
    solto = true;
    estado.claroForcado = Math.max(0, estado.claroForcado - 1);
    aplicarModo();
  };
}

export function ouvirModo(f: () => void): () => void {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
}

// Celular trocou de claro pra escuro (ou o horário automático virou): segue.
if (typeof window !== "undefined") {
  try {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (estado.modo === "system") aplicarModo();
    });
  } catch { /* navegador antigo */ }
  // Outra aba trocou o modo: esta acompanha.
  window.addEventListener("storage", (e) => {
    if (e.key === CHAVE_MODO && valido(e.newValue) && e.newValue !== estado.modo) {
      estado.modo = e.newValue;
      aplicarModo();
    }
  });
}
