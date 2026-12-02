import { createRoot } from "react-dom/client";
import { MotionConfig } from "framer-motion";
import { ThemeProvider } from "./contexts/ThemeContext";
import { I18nProvider } from "./lib/i18n";
import App from "./App.tsx";
import "./index.css";
import { installGlobalErrorLogging } from "./lib/logError";
import { iniciarTema, applyHero } from "./lib/applyTheme";
import { ligarEscalaDoTexto } from "./lib/escalaTexto";
import { ligarCorrecaoDoTecladoIos } from "./lib/tecladoIos";
import { applySidebarColor } from "./lib/sidebarTheme";
import { estaInstalado } from "./lib/pwa";
import { ehAppNativo } from "./lib/nativo";
import { carregarFontesDoTema } from "./lib/fontesSobDemanda";
import { guardarPedidoDeBoasVindas } from "./lib/tours/boasVindas";

/* Link com ?boasvindas=1 (Walter, 30/11/2026): guarda o pedido antes de qualquer
   redirecionamento. A tela de entrada e o /app trocam o endereço e o parâmetro
   se perdia no caminho. Quem lê e apaga é o TourProvider. */
guardarPedidoDeBoasVindas(window.location.search);

/* App instalado (tela de início): liga a faixa laranja da barra de status e o
   recuo do topo. No navegador a classe não existe e nada muda.
   O app de loja (Capacitor) também entra (Walter, 25/11/2026): sem a classe, o
   topo fixo parava abaixo do relógio mas a página começava atrás dele, e o
   começo do card do Início ficava coberto. */
if (estaInstalado() || ehAppNativo()) document.documentElement.classList.add("pwa");

// Sentry: monitoramento de erros. Convive com o app_logs (o Admin → Logs continua
// funcionando); o Sentry agrupa/alerta/mostra a linha real via source map. Só liga
// em produção pra não poluir com erros de desenvolvimento local.
// O DSN é público por design (vai no bundle do client, igual à VAPID public key).
// CARGA ADIADA (pente fino 23/09/2026): o SDK (~80 KB gzip) saía do caminho
// crítico do primeiro paint. Ele entra na ociosidade; erros dos primeiros
// segundos continuam indo pro app_logs pelo installGlobalErrorLogging.
if (import.meta.env.PROD) {
  const ligarSentry = () => {
    void import("./lib/sentry").then((m) => m.ligarSentry()).catch(() => { /* sem Sentry, segue */ });
  };
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(ligarSentry, { timeout: 4000 });
  else setTimeout(ligarSentry, 2000);
}

installGlobalErrorLogging();

// Tema salvo aplicado IMEDIATAMENTE (antes do React montar), pra não ter o flash
// do laranja padrão trocando pra cor do usuário só quando o perfil chega.
try {
  const savedPreset = localStorage.getItem("theme_preset");
  const savedAccent = localStorage.getItem("theme_accent");
  // Modo (sistema, claro, escuro) + paleta, pelo dono único do tema.
  iniciarTema(savedPreset, savedAccent || "#EA4918");
  const savedSidebar = localStorage.getItem("theme_sidebar");
  if (savedSidebar) applySidebarColor(savedSidebar);
  applyHero(localStorage.getItem("theme_hero"));
} catch { /* localStorage indisponível: segue com o padrão */ }

// Apply saved font immediately to avoid flash of unstyled text.
// try/catch OBRIGATÓRIO: em navegador/webview com storage bloqueado (cookies
// desabilitados, modo restrito), localStorage.getItem LANÇA SecurityError. Como
// isto roda no load do módulo, antes do React e de qualquer ErrorBoundary, sem
// o guard o bundle inteiro quebrava → tela branca em TODAS as rotas (inclusive
// os links públicos de aprovação do cliente).
try {
  const savedFont = localStorage.getItem("theme_font");
  if (savedFont) {
    carregarFontesDoTema(savedFont);
    const FONT_MAP: Record<string, { display: string; body: string }> = {
      moderno: { display: "'Plus Jakarta Sans', sans-serif", body: "'Nunito Sans', sans-serif" },
      elegante: { display: "'DM Serif Display', serif", body: "'DM Sans', sans-serif" },
      criativo: { display: "'Space Grotesk', sans-serif", body: "'Outfit', sans-serif" },
      suave: { display: "'Quicksand', sans-serif", body: "'Nunito', sans-serif" },
      bold: { display: "'Sora', sans-serif", body: "'Inter', sans-serif" },
    };
    const opt = FONT_MAP[savedFont];
    if (opt) {
      document.documentElement.style.setProperty("--active-font-display", opt.display);
      document.documentElement.style.setProperty("--active-font-body", opt.body);
    }
  }
} catch { /* localStorage indisponível: segue com a fonte padrão */ }

// Letra base segue o texto grande do iPhone e do iPad (29/11/2026).
ligarEscalaDoTexto();
ligarCorrecaoDoTecladoIos();

createRoot(document.getElementById("root")!).render(
  <I18nProvider>
    <ThemeProvider>
      {/* Menos movimento (Ajustes do celular): as animações do framer-motion
          viram troca simples no app todo (29/11/2026). O CSS já respeitava. */}
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </ThemeProvider>
  </I18nProvider>
);
