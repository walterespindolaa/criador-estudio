/* Face ID do app de loja (Walter, 25/11/2026). Funções usadas pela trava
   (components/nativo/TravaFaceId) e pelo interruptor das Configurações.
   A escolha da pessoa fica só no aparelho: "on", "off" ou nada (ainda não
   respondeu ao convite). Nada disso roda fora do app. */

const CHAVE = "cria-faceid";

export type Biometria = { disponivel: boolean; nome: string };

export const lerPrefFaceId = (): string | null => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
export const gravarPrefFaceId = (v: "on" | "off") => { try { localStorage.setItem(CHAVE, v); } catch { /* sem armazenamento: o convite volta */ } };

// Import sob demanda: o plugin só é baixado dentro do app, nunca no site.
// O plugin volta EMBRULHADO num objeto de propósito: ele é um Proxy do
// Capacitor, e uma promessa que devolve o Proxy direto faz o JavaScript chamar
// `.then` nele, o que vira uma chamada ao iPhone que nunca responde (a trava
// ficava muda pra sempre; achado no simulador em 25/11/2026).
const plugin = () => import("@aparajita/capacitor-biometric-auth").then((m) => ({ bio: m.BiometricAuth }));

export async function lerBiometria(): Promise<Biometria> {
  try {
    const { bio: b } = await plugin();
    const r = await b.checkBiometry();
    // biometryType: 1 Touch ID, 2 Face ID (enum do plugin). No Android os
    // valores são outros (digital, rosto, íris) e o aparelho não tem "Face
    // ID": a tela dizia Face ID num Samsung (Walter, 29/12/2026).
    const android = (window as Window & { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.() === "android";
    const nome = android ? "biometria" : r.biometryType === 1 ? "Touch ID" : "Face ID";
    return { disponivel: r.isAvailable, nome };
  } catch {
    return { disponivel: false, nome: "Face ID" };
  }
}

export async function pedirRosto(motivo: string): Promise<boolean> {
  try {
    const { bio: b } = await plugin();
    await b.authenticate({
      reason: motivo,
      cancelTitle: "Cancelar",
      allowDeviceCredential: true,
      iosFallbackTitle: "Usar código do iPhone",
    });
    return true;
  } catch {
    return false;
  }
}
