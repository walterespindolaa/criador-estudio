import { useState, type MouseEvent, type ReactNode } from "react";
import { Info } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ehAppNativo } from "@/lib/nativo";
import { abrirNoNavegadorDoAparelho, abrirPaginaDoSite } from "@/lib/oauthNativo";

/* ═══════════════════════════════════════════════════════════════════════════
   AVISO DA REDE (termos e privacidade de cada rede conectada).

   Walter, 29/12/2026: "nao tem como tirar esse disclaimer ou se for
   obrigatório botar só um botao pra aparecer esse texto e ficar padrao no
   sistema?". O parágrafo do YouTube ficava sempre aberto embaixo da conta.

   Não dá pra tirar: as Políticas do Desenvolvedor dos Serviços de API do
   YouTube (III.A.1 e III.A.2) pedem o link dos Termos de Serviço do YouTube
   na tela, o aviso de que usamos os Serviços de API do YouTube, o link da
   Política de Privacidade do Google e como revogar o acesso. Dá pra mostrar
   de forma enxuta, e é o que este componente faz, igual pra toda rede:
   - ANTES de conectar: uma linha curta junto do botão de conectar (só nas
     redes que exigem o aceite, hoje o YouTube) e o botão "Termos e privacidade";
   - DEPOIS de conectar: só o botão "Termos e privacidade".
   O botão abre uma janela no centro com o texto inteiro e todos os links, a
   um toque da mesma tela (o avaliador do Google precisa achar ali).

   As frases do YouTube são as mesmas que estavam na tela desde 30/11/2026:
   não reescrever o sentido sem conferir a política de novo.
   ═══════════════════════════════════════════════════════════════════════════ */

export type RedeDoAviso = "youtube" | "tiktok" | "linkedin" | "instagram";

const ESTILO_LINK = "font-semibold text-primary underline underline-offset-2";

/* Link pra fora. No site abre em aba nova. Dentro do app de loja abre na folha
   do navegador por cima do app (a pessoa não sai do Cria), e o caminho do
   próprio app ("/privacidade") vira o endereço do site, porque "aba nova" de
   um caminho interno não abre nada lá (motivo de recusa na Apple). */
function LinkFora({ href, children }: { href: string; children: ReactNode }) {
  const interno = href.startsWith("/");
  const aoClicar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (interno) { abrirPaginaDoSite(e, href); return; }
    if (!ehAppNativo()) return;
    e.preventDefault();
    void abrirNoNavegadorDoAparelho(href);
  };
  return <a href={href} target="_blank" rel="noopener noreferrer" className={ESTILO_LINK} onClick={aoClicar}>{children}</a>;
}

const NOSSA_POLITICA = <LinkFora href="/privacidade">Política de Privacidade</LinkFora>;

type Aviso = {
  nome: string;
  /** Linha de aceite que fica ao lado do botão de conectar. Só onde a rede exige. */
  antesDeConectar?: ReactNode;
  /** Texto inteiro, mostrado na janela. */
  completo: ReactNode;
};

const AVISOS: Record<RedeDoAviso, Aviso> = {
  youtube: {
    nome: "YouTube",
    antesDeConectar: (
      <>Ao conectar, você concorda com os <LinkFora href="https://www.youtube.com/t/terms">Termos de Serviço do YouTube</LinkFora>.</>
    ),
    completo: (
      <>
        <p>
          A publicação no YouTube usa os Serviços de API do YouTube. Ao conectar, você concorda com os{" "}
          <LinkFora href="https://www.youtube.com/t/terms">Termos de Serviço do YouTube</LinkFora>.
        </p>
        <p>
          Veja como tratamos seus dados na nossa {NOSSA_POLITICA} e na{" "}
          <LinkFora href="https://policies.google.com/privacy">Política de Privacidade do Google</LinkFora>.
        </p>
        <p>
          {/* Endereço exato que a política do YouTube manda citar (III.A.2.h). */}
          Você pode revogar o acesso em{" "}
          <LinkFora href="https://security.google.com/settings/security/permissions">permissões da Conta Google</LinkFora>.
        </p>
      </>
    ),
  },
  /* TikTok, LinkedIn e Instagram não tinham texto na tela de conexão. Entram
     aqui só com os links oficiais e o caminho pra revogar, sem frase de aceite
     nova, pra janela ser a mesma em toda rede. */
  tiktok: {
    nome: "TikTok",
    completo: (
      <>
        <p>
          A publicação no TikTok usa a API do TikTok. Veja os{" "}
          <LinkFora href="https://www.tiktok.com/legal/page/row/terms-of-service/pt-BR">Termos de Serviço do TikTok</LinkFora> e a{" "}
          <LinkFora href="https://www.tiktok.com/legal/page/row/privacy-policy/pt-BR">Política de Privacidade do TikTok</LinkFora>.
        </p>
        <p>Veja como tratamos seus dados na nossa {NOSSA_POLITICA}.</p>
        <p>Você pode revogar o acesso no app do TikTok, em Configurações e privacidade, Segurança e permissões, Permissões de apps.</p>
      </>
    ),
  },
  linkedin: {
    nome: "LinkedIn",
    completo: (
      <>
        <p>
          A publicação no LinkedIn usa a API do LinkedIn. Veja o{" "}
          <LinkFora href="https://www.linkedin.com/legal/user-agreement">Contrato do Usuário do LinkedIn</LinkFora> e a{" "}
          <LinkFora href="https://www.linkedin.com/legal/privacy-policy">Política de Privacidade do LinkedIn</LinkFora>.
        </p>
        <p>Veja como tratamos seus dados na nossa {NOSSA_POLITICA}.</p>
        <p>
          Você pode revogar o acesso em{" "}
          <LinkFora href="https://www.linkedin.com/psettings/permitted-services">serviços permitidos do LinkedIn</LinkFora>.
        </p>
      </>
    ),
  },
  instagram: {
    nome: "Instagram",
    completo: (
      <>
        <p>
          A conexão com o Instagram usa a API do Instagram, da Meta. Veja os{" "}
          <LinkFora href="https://help.instagram.com/581066165581870">Termos de Uso do Instagram</LinkFora> e a{" "}
          <LinkFora href="https://privacycenter.instagram.com/policy">Política de Privacidade da Meta</LinkFora>.
        </p>
        <p>Veja como tratamos seus dados na nossa {NOSSA_POLITICA}.</p>
        <p>
          Você pode revogar o acesso em{" "}
          <LinkFora href="https://www.instagram.com/accounts/manage_access/">apps e sites do Instagram</LinkFora>.
        </p>
      </>
    ),
  },
};

export function AvisoDaRede({ rede, conectada, className }: {
  rede: RedeDoAviso;
  /** true: só o botão. false: a linha de aceite (se a rede tiver) e o botão. */
  conectada: boolean;
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const aviso = AVISOS[rede];
  const linha = !conectada ? aviso.antesDeConectar : null;

  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 font-body", className)}>
      {linha && <p className="min-w-0 text-xs leading-snug text-muted-foreground">{linha}</p>}
      {/* Alvo de 44px de altura, com letra pequena pra não disputar com a conta. */}
      <button type="button" onClick={() => setAberto(true)} aria-haspopup="dialog"
        aria-label={`Termos e privacidade do ${aviso.nome}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-xs font-semibold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Termos e privacidade
      </button>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display pr-8">Termos e privacidade do {aviso.nome}</DialogTitle>
            <DialogDescription className="sr-only">Termos de uso, privacidade e como revogar o acesso do {aviso.nome}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm font-body leading-relaxed text-muted-foreground">{aviso.completo}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
