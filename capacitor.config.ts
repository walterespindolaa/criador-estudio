import type { CapacitorConfig } from "@capacitor/cli";

// Walter, 25/11/2026: app de loja (iPhone e Android) é o mesmo site embrulhado
// pelo Capacitor, no ramo app-nativo. Não é um segundo sistema: o app carrega o
// build do Vite (dist/) e fala com o mesmo Supabase. Nada aqui muda o site.
const config: CapacitorConfig = {
  // Identificador nas lojas. Pode trocar até o primeiro envio; depois fica fixo.
  appId: "br.com.criasocialclub.app",
  appName: "Cria",
  webDir: "dist",
  ios: {
    // Cor de fundo enquanto a página carrega, igual ao manifest do PWA.
    backgroundColor: "#FFFFFF",
    contentInset: "never",
  },
  plugins: {
    // Push do app (04/12/2026): com o app aberto, o aviso aparece como banner e
    // fica na central, igual ao que acontece com ele fechado.
    PushNotifications: {
      presentationOptions: ["badge", "sound", "banner", "list"],
    },
  },
};

export default config;
