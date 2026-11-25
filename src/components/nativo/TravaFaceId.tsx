import { useCallback, useEffect, useRef, useState } from "react";
import { ScanFace, LockKeyhole } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { ehAppNativo } from "@/lib/nativo";

/* TRAVA COM FACE ID (Walter, 25/11/2026: "colocar no sistema também é face ID
   para entrar"). O app já continua logado ao fechar; o Face ID não troca a
   senha, ele trava a tela. A senha nunca fica guardada no aparelho: o rosto só
   libera a sessão que já existe.

   Regras:
   - Só existe no app de loja. No navegador e no PWA este componente não faz nada.
   - Depois do primeiro login no app, um pop up pergunta se a pessoa quer usar.
     A resposta fica no aparelho ("on" ou "off"); sem resposta, pergunta de novo.
   - Com a trava ligada, pede o rosto ao abrir o app e ao voltar depois de 5
     minutos fora (Walter escolheu 5 minutos, pra proteger sem ficar chato).
   - Se o rosto falhar, o próprio iPhone oferece o código do aparelho. Se nem
     assim, "Entrar com a senha" sai da conta e volta pro login. */

const CHAVE = "cria-faceid";
const FORA_MAX_MS = 5 * 60 * 1000;

type Biometria = { disponivel: boolean; nome: string };

const lerPref = (): string | null => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
const gravarPref = (v: "on" | "off") => { try { localStorage.setItem(CHAVE, v); } catch { /* sem armazenamento: pergunta de novo */ } };

// Import sob demanda: o plugin só é baixado dentro do app, nunca no site.
// O plugin volta EMBRULHADO num objeto de propósito: ele é um Proxy do
// Capacitor, e uma promessa que devolve o Proxy direto faz o JavaScript chamar
// `.then` nele, o que vira uma chamada ao iPhone que nunca responde (a trava
// ficava muda pra sempre; achado no simulador em 25/11/2026).
const plugin = () => import("@aparajita/capacitor-biometric-auth").then((m) => ({ bio: m.BiometricAuth }));

async function lerBiometria(): Promise<Biometria> {
  try {
    const { bio: b } = await plugin();
    const r = await b.checkBiometry();
    // biometryType: 1 Touch ID, 2 Face ID (enum do plugin).
    const nome = r.biometryType === 1 ? "Touch ID" : "Face ID";
    return { disponivel: r.isAvailable, nome };
  } catch {
    return { disponivel: false, nome: "Face ID" };
  }
}

async function pedirRosto(motivo: string): Promise<boolean> {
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

export function TravaFaceId() {
  const nativo = ehAppNativo();
  const { user, signOut } = useAuth();
  const [bio, setBio] = useState<Biometria | null>(null);
  const [travado, setTravado] = useState(false);
  const [convite, setConvite] = useState(false);
  const [pedindo, setPedindo] = useState(false);
  const jaAbriu = useRef(false);
  const saiuEm = useRef<number | null>(null);

  useEffect(() => { if (nativo) lerBiometria().then(setBio); }, [nativo]);

  const desbloquear = useCallback(async () => {
    if (pedindo) return;
    setPedindo(true);
    const ok = await pedirRosto("Desbloquear o Cria");
    setPedindo(false);
    if (ok) setTravado(false);
  }, [pedindo]);

  // Primeira vez com sessão nesta abertura do app: trava ou convida.
  useEffect(() => {
    if (!nativo || !user || !bio?.disponivel || jaAbriu.current) return;
    jaAbriu.current = true;
    const pref = lerPref();
    if (pref === "on") setTravado(true);
    else if (pref === null) setConvite(true);
  }, [nativo, user, bio]);

  // Pede o rosto sozinho assim que trava, sem esperar o toque no botão.
  useEffect(() => { if (travado) void desbloquear(); }, [travado]); // eslint-disable-line react-hooks/exhaustive-deps

  // Volta depois de 5 minutos fora: trava de novo.
  useEffect(() => {
    if (!nativo) return;
    let tirar: (() => void) | undefined;
    import("@capacitor/app").then(({ App }) => {
      const a = App.addListener("pause", () => { saiuEm.current = Date.now(); });
      const b = App.addListener("resume", () => {
        const fora = saiuEm.current ? Date.now() - saiuEm.current : 0;
        saiuEm.current = null;
        if (fora >= FORA_MAX_MS && lerPref() === "on" && user) setTravado(true);
      });
      tirar = () => { void a.then((h) => h.remove()); void b.then((h) => h.remove()); };
    }).catch(() => { /* fora do app o plugin não existe */ });
    return () => tirar?.();
  }, [nativo, user]);

  // Saiu da conta: some a trava (a próxima pessoa decide por ela).
  useEffect(() => { if (!user) { setTravado(false); setConvite(false); jaAbriu.current = false; } }, [user]);

  if (!nativo || !bio) return null;

  if (travado) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background px-8 text-center"
           style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <img src="/logo-cria.png" alt="Cria" className="mb-10 h-10 w-auto" draggable={false} />
        <div className="mb-5 grid h-20 w-20 place-items-center rounded-[28px] bg-primary/10 text-primary">
          <LockKeyhole className="h-9 w-9" strokeWidth={1.8} />
        </div>
        <h1 className="font-display text-[26px] font-extrabold leading-tight text-foreground">O Cria está travado</h1>
        <p className="mt-2 max-w-[280px] text-[15px] font-body text-muted-foreground">Use o {bio.nome} pra abrir.</p>
        <button type="button" onClick={() => void desbloquear()} disabled={pedindo}
          className="dock-mola mt-8 flex h-14 w-full max-w-[320px] items-center justify-center gap-2.5 rounded-full bg-primary font-display text-[17px] font-extrabold text-primary-foreground shadow-lg shadow-primary/25 disabled:opacity-70">
          <ScanFace className="h-5 w-5" strokeWidth={2} />
          {pedindo ? "Olhando..." : `Abrir com ${bio.nome}`}
        </button>
        <button type="button" onClick={() => { gravarPref("on"); setTravado(false); void signOut(); }}
          className="mt-4 h-11 px-4 text-[14.5px] font-body font-semibold text-muted-foreground underline underline-offset-4">
          Entrar com a senha
        </button>
      </div>
    );
  }

  if (convite) {
    const responder = async (usar: boolean) => {
      if (!usar) { gravarPref("off"); setConvite(false); return; }
      // Confirma com o próprio rosto antes de ligar: se o Face ID não passar, não liga.
      const ok = await pedirRosto(`Ligar o ${bio.nome} no Cria`);
      if (ok) { gravarPref("on"); setConvite(false); }
    };
    return (
      /* Pop up centralizado, nunca grudado na borda (gosto do Walter). */
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-foreground/25 px-6 backdrop-blur-sm">
        <div className="w-full max-w-[340px] rounded-[28px] bg-card p-6 text-center shadow-warm-lg">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-[22px] bg-primary/10 text-primary">
            <ScanFace className="h-8 w-8" strokeWidth={1.8} />
          </div>
          <h2 className="font-display text-[22px] font-extrabold leading-tight text-foreground">Abrir o Cria com {bio.nome}?</h2>
          <p className="mt-2 text-[14.5px] font-body leading-snug text-muted-foreground">
            Ninguém mexe nos seus posts e clientes se pegar seu celular. A senha continua só com você.
          </p>
          <button type="button" onClick={() => void responder(true)}
            className="dock-mola mt-6 h-12 w-full rounded-full bg-primary font-display text-[16px] font-extrabold text-primary-foreground">
            Usar {bio.nome}
          </button>
          <button type="button" onClick={() => void responder(false)}
            className="mt-2 h-11 w-full text-[14.5px] font-body font-semibold text-muted-foreground">
            Agora não
          </button>
        </div>
      </div>
    );
  }

  return null;
}
