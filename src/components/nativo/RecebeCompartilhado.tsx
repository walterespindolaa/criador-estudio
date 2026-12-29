import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bookmark, Radar, Share2 } from "lucide-react";
import { toast } from "sonner";
import { ehAppNativo } from "@/lib/nativo";
import { buscarCompartilhado, espiarPacote, ouvirCompartilhado, primeiroLink, temPacote, tirarPacote } from "@/lib/compartilhadoNativo";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { useSouParceiro } from "@/hooks/useParceiro";

/* Confere se chegou algo pelo Compartilhar (26/11/2026): ao abrir o app, ao
   voltar pra ele, quando a extensão do iPhone reabre o Cria e quando o Android
   avisa. Deslogada, espera o login. Fora do app não faz nada.

   PRA ONDE LEVAR (Walter, 29/12/2026). Antes todo mundo caía em /app/ideias,
   que é a tela do criador: a social mídia e o parceiro iam parar num app que
   não é o deles. Agora:
   - criador: vai direto pra Ideias, onde o link vira Salvo sozinho;
   - social mídia: escolhe entre guardar nos Salvos ou analisar no Cria Radar
     (o Radar ainda não recebe o link pronto: ele vai copiado pra colar lá);
   - parceiro sem lado criador: o link fica copiado, com o aviso do que fazer. */
export function RecebeCompartilhado() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { profile, isLoading: perfilCarregando } = useProfile();
  const { data: souParceiro, isLoading: parceiroCarregando } = useSouParceiro();
  const [chegou, setChegou] = useState(0);
  const [escolha, setEscolha] = useState<{ link: string | null } | null>(null);

  const nativo = ehAppNativo();
  const gestor = profile?.account_type === "manager";
  const sabePapel = !!user && !perfilCarregando && !parceiroCarregando && !!profile;

  const conferir = useCallback(() => {
    void buscarCompartilhado().then((tem) => { if (tem) setChegou((n) => n + 1); });
  }, []);

  useEffect(() => {
    if (!nativo) return;
    conferir();
    const tirar: (() => void)[] = [];
    let vivo = true;
    void ouvirCompartilhado(conferir).then((t) => { if (vivo) tirar.push(t); else t(); });
    import("@capacitor/app").then(({ App }) => {
      const a = App.addListener("resume", conferir);
      const b = App.addListener("appUrlOpen", ({ url }) => { if (/\/\/compartilhar/.test(url)) conferir(); });
      tirar.push(() => { void a.then((h) => h.remove()); void b.then((h) => h.remove()); });
    }).catch(() => {});
    return () => { vivo = false; tirar.forEach((t) => t()); };
  }, [nativo, conferir]);

  // Chegou algo (ou a pessoa acabou de entrar com um pacote esperando): decide o destino.
  useEffect(() => {
    if (!nativo || !sabePapel || !temPacote()) return;
    const parceiroPuro = !!souParceiro && !gestor;
    // Criador, ou quem já está na tela de Ideias: o cartão de lá resolve.
    if ((!gestor && !parceiroPuro) || pathname.startsWith("/app/ideias")) {
      if (!pathname.startsWith("/app/ideias")) navigate("/app/ideias?compartilhado=1");
      return;
    }
    setEscolha({ link: primeiroLink(espiarPacote()?.texto ?? "") });
  }, [nativo, sabePapel, chegou, gestor, souParceiro, pathname, navigate]);

  if (!escolha) return null;

  const copiar = async (link: string) => {
    try { await navigator.clipboard.writeText(link); return true; } catch { return false; }
  };
  const fechar = () => { tirarPacote(); setEscolha(null); };
  const guardar = () => { setEscolha(null); navigate("/app/ideias?compartilhado=1"); };
  const radar = async () => {
    const link = escolha.link;
    const copiou = link ? await copiar(link) : false;
    fechar();
    // O ?link= já vai no endereço pra quando o Radar passar a ler o link pronto.
    navigate(link ? `/socialmidia/hubcria?link=${encodeURIComponent(link)}` : "/socialmidia/hubcria");
    toast(copiou ? "Link copiado. Cole em Analisar um vídeo por link." : "Abra Analisar um vídeo por link e cole o link.");
  };
  const soCopiar = async () => {
    const copiou = escolha.link ? await copiar(escolha.link) : false;
    fechar();
    toast(copiou ? "Link copiado." : "Não deu pra copiar o link.");
  };
  const parceiroPuro = !!souParceiro && !gestor;

  return (
    /* Pop up centralizado, nunca grudado na borda (gosto do Walter). */
    <div role="dialog" aria-modal="true" aria-label="Chegou um link"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-foreground/25 px-6 backdrop-blur-sm">
      <div className="w-full max-w-[340px] rounded-[28px] border border-border bg-card p-5 text-center">
        <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-[20px] bg-primary/10 text-primary">
          <Share2 className="h-6 w-6" strokeWidth={1.8} />
        </div>
        <h2 className="font-display text-[1.25rem] font-extrabold leading-tight text-foreground">
          {escolha.link ? "Chegou um link" : "Chegou um arquivo"}
        </h2>
        {escolha.link && <p className="mt-1 line-clamp-2 break-all text-[0.8125rem] font-body text-muted-foreground">{escolha.link}</p>}
        <p className="mt-2 text-[0.875rem] font-body leading-snug text-muted-foreground">
          {parceiroPuro ? "O compartilhar guarda referências na conta de criador. Na sua área de parceiro dá pra copiar o link." : "O que você quer fazer com ele?"}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          {!parceiroPuro && (
            <button type="button" onClick={guardar}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary font-display text-[0.9375rem] font-extrabold text-primary-foreground">
              <Bookmark className="h-4 w-4" /> Guardar nos Salvos
            </button>
          )}
          {gestor && escolha.link && (
            <button type="button" onClick={() => void radar()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border bg-card font-display text-[0.9375rem] font-extrabold text-foreground">
              <Radar className="h-4 w-4" /> Analisar no Cria Radar
            </button>
          )}
          {parceiroPuro && escolha.link && (
            <button type="button" onClick={() => void soCopiar()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary font-display text-[0.9375rem] font-extrabold text-primary-foreground">
              Copiar o link
            </button>
          )}
          <button type="button" onClick={fechar} className="h-11 w-full text-[0.875rem] font-body font-semibold text-muted-foreground">
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}
