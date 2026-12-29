import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Ban, Bot, Check, Globe, Loader2, PencilLine, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Logo } from "@/components/shared/Logo";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useForceLightTheme } from "@/hooks/useForceLightTheme";
import { toast } from "sonner";
import { ListaIAsConectadas } from "@/components/conector/ConectarIA";

/* TELA DE CONSENTIMENTO DO CONECTOR (Walter, 24/12/2026): é pra cá que o
   Claude, o ChatGPT e as outras IAs mandam a pessoa quando ela conecta o Cria.
   O servidor de OAuth é o do Supabase; esta tela só mostra quem está pedindo,
   deixa escolher se a IA pode SALVAR (ler é sempre) e aprova ou recusa.

   O Supabase não tem escopo próprio por app, então o "pode salvar" mora na
   tabela mcp_autorizacoes (uma linha por pessoa e IA, protegida por RLS).

   Sem authorization_id na URL, a mesma rota vira "IAs conectadas": lista o que
   a pessoa já conectou, liga e desliga o "pode salvar" e desconecta. É o
   endereço que o conector manda quando a IA tenta salvar sem permissão. */

// Chave lida pelo RootRedirect: depois do login, volta pra esta tela.
export const VOLTA_OAUTH = "cria_volta_oauth";

const sbFrom = supabase.from.bind(supabase) as unknown as (t: string) => ReturnType<typeof supabase.from>;

type Detalhes = {
  authorization_id: string;
  redirect_uri: string;
  client: { id: string; name: string; uri?: string; logo_uri?: string };
  user: { id: string; email: string };
};

/* PRA ONDE O ACESSO VAI (Walter, 29/12/2026, auditoria do conector, achado A2).
   A tela mostrava só o nome que o próprio app declara, e qualquer um registra
   um app chamado "Claude". O que não dá pra inventar é o endereço que recebe o
   acesso (redirect_uri), então ele aparece em destaque. Endereço das IAs
   conhecidas ganha selo; qualquer outro ganha aviso forte, começa com o
   "Salvar" desligado e só conecta depois de a pessoa marcar que conhece. */
const DOMINIOS_CONHECIDOS = ["claude.ai", "claude.com", "chatgpt.com", "openai.com", "perplexity.ai", "gemini.google.com"];

function destinoDe(redirectUri: string): { dominio: string; conhecido: boolean } {
  try {
    const u = new URL(redirectUri);
    const dominio = u.hostname.toLowerCase();
    const conhecido = u.protocol === "https:" &&
      DOMINIOS_CONHECIDOS.some((d) => dominio === d || dominio.endsWith(`.${d}`));
    return { dominio: dominio || redirectUri, conhecido };
  } catch {
    return { dominio: redirectUri || "endereço não informado", conhecido: false };
  }
}

function irPara(url: string) {
  window.location.assign(url);
}

export default function OauthConsent() {
  useForceLightTheme();
  const [params] = useSearchParams();
  const authorizationId = params.get("authorization_id");
  const { user, loading } = useAuth();

  // Já logada aqui: a volta pós-login cumpriu o papel, não pode prender a raiz.
  useEffect(() => {
    if (user) sessionStorage.removeItem(VOLTA_OAUTH);
  }, [user]);

  // Sem sessão: guarda o caminho e manda pro login (o RootRedirect traz de volta).
  useEffect(() => {
    if (loading || user) return;
    sessionStorage.setItem(VOLTA_OAUTH, window.location.pathname + window.location.search);
    window.location.replace("/login");
  }, [loading, user]);

  if (loading || !user) return <Tela><Carregando /></Tela>;
  return <Tela>{authorizationId ? <Pedido authorizationId={authorizationId} /> : <Conectadas />}</Tela>;
}

function Tela({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center px-5 py-8">
      <Logo className="h-8 w-auto mb-8" />
      <main className="w-full max-w-sm">{children}</main>
    </div>
  );
}

function Carregando() {
  return (
    <div className="flex justify-center py-16">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

function Pedido({ authorizationId }: { authorizationId: string }) {
  const [det, setDet] = useState<Detalhes | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [podeSalvar, setPodeSalvar] = useState(true);
  const [enviando, setEnviando] = useState<"sim" | "nao" | null>(null);
  const [conheco, setConheco] = useState(false);

  useEffect(() => {
    let vivo = true;
    supabase.auth.oauth.getAuthorizationDetails(authorizationId).then(({ data, error }) => {
      if (!vivo) return;
      if (error || !data) { setErro("Este pedido de conexão venceu ou não existe. Volte na IA e conecte de novo."); return; }
      // Já autorizado antes: o Supabase devolve direto o endereço de volta.
      if ("redirect_url" in data) { irPara(data.redirect_url); return; }
      const d = data as Detalhes;
      // Endereço desconhecido começa só lendo: salvar tem que ser escolha da pessoa.
      if (!destinoDe(d.redirect_uri).conhecido) setPodeSalvar(false);
      setDet(d);
    });
    return () => { vivo = false; };
  }, [authorizationId]);

  const aprovar = async () => {
    if (!det) return;
    setEnviando("sim");
    // Grava a escolha ANTES de aprovar: o primeiro uso da IA já respeita o "pode salvar".
    const { error: e1 } = await sbFrom("mcp_autorizacoes").upsert(
      {
        user_id: det.user.id,
        client_id: det.client.id,
        client_nome: det.client.name,
        pode_escrever: podeSalvar,
        revogado_em: null,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: "user_id,client_id" },
    );
    if (e1) { setEnviando(null); toast.error("Não consegui salvar sua escolha. Tente de novo."); return; }
    const { data, error } = await supabase.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true });
    if (error || !data) { setEnviando(null); toast.error("Não consegui concluir a conexão. Tente de novo."); return; }
    irPara(data.redirect_url);
  };

  const recusar = async () => {
    setEnviando("nao");
    const { data, error } = await supabase.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });
    if (error || !data) { setEnviando(null); toast.error("Não consegui recusar agora. Pode fechar esta aba."); return; }
    irPara(data.redirect_url);
  };

  if (erro) return <p className="text-center text-sm text-muted-foreground py-10">{erro}</p>;
  if (!det) return <Carregando />;

  const destino = destinoDe(det.redirect_uri);

  return (
    <div className="space-y-6">
      <div className="text-center space-y-3">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-muted flex items-center justify-center overflow-hidden">
          {det.client.logo_uri
            ? <img src={det.client.logo_uri} alt="" className="h-full w-full object-cover" />
            : <Bot className="h-7 w-7 text-muted-foreground" />}
        </div>
        <h1 className="text-xl font-display font-bold text-foreground leading-tight">
          {det.client.name} quer acessar seu Cria
        </h1>
        <p className="text-sm text-muted-foreground">
          Conta: <span className="text-foreground">{det.user.email}</span>
        </p>
      </div>

      <div className={destino.conhecido
        ? "rounded-2xl border border-border p-4"
        : "rounded-2xl border-2 border-destructive bg-destructive/5 p-4"}>
        <div className="flex gap-3">
          {destino.conhecido
            ? <Globe className="h-5 w-5 shrink-0 text-primary mt-0.5" />
            : <AlertTriangle className="h-5 w-5 shrink-0 text-destructive mt-0.5" />}
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">O acesso vai ser entregue para</p>
            <p className="text-base font-bold text-foreground break-all leading-snug">{destino.dominio}</p>
            {destino.conhecido ? (
              <p className="text-xs text-muted-foreground mt-1">Endereço conhecido de uma IA.</p>
            ) : (
              <p className="text-xs text-destructive mt-1 leading-relaxed">
                O Cria não conhece este endereço. O nome "{det.client.name}" é escolhido por quem criou o app e pode ser
                falso. Só conecte se foi você que começou esta conexão agora e confia neste endereço. Na dúvida, toque em
                "Agora não".
              </p>
            )}
          </div>
        </div>
        {!destino.conhecido && (
          <label className="mt-3 flex items-start gap-3 cursor-pointer min-h-11">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0 accent-[hsl(var(--destructive))]"
              checked={conheco}
              onChange={(e) => setConheco(e.target.checked)}
            />
            <span className="text-sm text-foreground">Eu conheço {destino.dominio} e quero conectar mesmo assim.</span>
          </label>
        )}
      </div>

      <div className="rounded-2xl border border-border divide-y divide-border">
        <div className="flex gap-3 p-4">
          <ShieldCheck className="h-5 w-5 shrink-0 text-primary mt-0.5" />
          <div>
            <p className="text-sm font-medium text-foreground">Ler o que você já vê no app</p>
            <p className="text-xs text-muted-foreground mt-0.5">Posts, agenda, ideias, clientes e métricas, conforme seu plano.</p>
          </div>
        </div>
        <label className="flex gap-3 p-4 cursor-pointer">
          <PencilLine className="h-5 w-5 shrink-0 text-primary mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-foreground">Salvar ideias e rascunhos</p>
            <p className="text-xs text-muted-foreground mt-0.5">Cria ideia e rascunho de post, até 20 por hora. Você pode desligar depois.</p>
          </div>
          <Switch checked={podeSalvar} onCheckedChange={setPodeSalvar} aria-label="Permitir salvar ideias e rascunhos" />
        </label>
        <div className="flex gap-3 p-4">
          <Ban className="h-5 w-5 shrink-0 text-muted-foreground mt-0.5" />
          <div>
            <p className="text-sm font-medium text-foreground">O que ela nunca faz</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Não publica, não agenda, não apaga, não mexe em cobrança, senha ou equipe e não vê a senha das suas redes.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Button className="w-full h-12" onClick={aprovar} disabled={enviando !== null || (!destino.conhecido && !conheco)}>
          {enviando === "sim" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          {destino.conhecido ? "Conectar" : "Conectar mesmo assim"}
        </Button>
        <Button variant="ghost" className="w-full h-11" onClick={recusar} disabled={enviando !== null}>
          {enviando === "nao" && <Loader2 className="h-4 w-4 animate-spin" />}
          Agora não
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Dá pra desconectar quando quiser em app.criasocialclub.com.br/oauth/consent
      </p>
    </div>
  );
}

function Conectadas() {
  return (
    <div className="space-y-5">
      <div className="text-center space-y-2">
        <h1 className="text-xl font-display font-bold text-foreground">IAs conectadas ao seu Cria</h1>
        <p className="text-sm text-muted-foreground">Elas leem o que você vê no app. Salvar é só com a chave ligada.</p>
      </div>
      <ListaIAsConectadas />
    </div>
  );
}
