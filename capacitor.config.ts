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
    /* Walter, 29/12/2026 ("precisa ser todo aplicativo RÁPIDO e FLUIDO"): era
       branco, e entre a tela de abertura do iPhone (laranja) e a primeira tela
       do app aparecia um clarão branco. Agora é o mesmo laranja da abertura
       nativa (#EA4918, medido no Splash.imageset) e da abertura do index.html:
       laranja nativo, laranja da página, app. Só aparece antes da página pintar:
       depois o fundo do <html> cobre tudo e o Capacitor já desliga o elástico
       da rolagem, então o laranja não vaza por trás do app. */
    backgroundColor: "#EA4918",
    contentInset: "never",
  },
  android: {
    // Mesmo motivo do iOS: sem clarão entre a abertura nativa e a página.
    backgroundColor: "#EA4918",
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
