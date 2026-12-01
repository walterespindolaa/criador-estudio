import { AroInsta, Etiqueta } from "@/components/visual/Criador";
import { ArrowRight, Loader2, Plus } from "lucide-react";
import { useActiveAccount } from "@/contexts/AccountContext";
import { useAbrirMeuPerfil, useCriarMeuPerfil, rotuloPlanoMeuPerfil } from "@/hooks/useMeuPerfil";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { useProfile } from "@/hooks/useProfile";
import { deriveTier } from "@/hooks/useTier";

/* O PRIMEIRO CARD DA CARTEIRA (mockup "Meu perfil", telas 2 e 2b, 18/10/2026)
   Quem atende clientes e também cria conteúdo tem o próprio Cria aqui, fixo
   no começo, aberto do mesmo jeito que o Cria de uma cliente. Ainda sem
   perfil, o card tracejado oferece criar (7 dias grátis, sem outro e-mail).
   Não aparece pra colaboradora atuando no time de outra agência: o perfil é
   da pessoa, não da agência. */
export function MeuPerfilCard() {
  const { meuPerfil, meuPerfilLoading, actingAsTeam, setActiveAccount } = useActiveAccount();
  const { profile: sessao } = useProfile();
  const navigate = useNavigate();
  const abrir = useAbrirMeuPerfil();
  const criar = useCriarMeuPerfil();

  if (actingAsTeam || meuPerfilLoading) return null;

  /* PARCEIRO QUE NÃO É CONTA DE SOCIAL MÍDIA (18/10/2026). A designer que
     entrou como criadora ou parceiro já TEM o lado criador: é a própria conta
     (/app). Ela não cria um segundo perfil (a edge recusa quem não é manager),
     o card só leva pro Cria dela. Sem plano, o /app devolve pra bancada, então
     o card avisa em vez de mostrar um botão que não abre nada. */
  if (sessao && sessao.account_type !== "manager") {
    const temPlano = deriveTier(sessao) !== "none";
    return (
      <div className="relative flex flex-col items-center text-center bg-card border-2 border-primary rounded-3xl p-4 sm:p-5 pt-6">
        <span className="absolute top-2 left-1/2 -translate-x-1/2 text-[0.625rem] font-body font-extrabold uppercase tracking-wider bg-primary text-primary-foreground rounded-full px-2.5 py-0.5">
          Meu perfil
        </span>
        <p className="font-display font-bold text-foreground mt-5 truncate w-full">{sessao.name || "Meu perfil"}</p>
        <p className="text-xs text-muted-foreground font-body">o seu próprio Cria</p>
        {temPlano ? (
          <Button size="sm" className="h-8 rounded-xl px-3 text-xs mt-3" onClick={() => { setActiveAccount(null); navigate("/app"); }}>
            Abrir meu Cria <ArrowRight className="h-3.5 w-3.5 ml-1" />
          </Button>
        ) : (
          <p className="text-[0.6875rem] text-muted-foreground font-body mt-2 leading-snug">
            O seu Cria de criadora abre com um plano. Fale com o suporte pra liberar.
          </p>
        )}
      </div>
    );
  }

  if (!meuPerfil) {
    return (
      <div className="relative flex flex-col items-center text-center rounded-3xl border-2 border-dashed border-primary/40 bg-primary/[0.04] p-4 sm:p-5 pt-6">
        <span className="w-16 h-16 rounded-full grid place-items-center bg-primary/10 text-primary mb-3">
          <Plus className="h-7 w-7" />
        </span>
        <p className="font-display font-bold text-foreground">Meu perfil</p>
        <p className="text-xs text-muted-foreground font-body">o seu próprio Cria</p>
        <p className="text-[0.6875rem] text-muted-foreground font-body mt-2 leading-snug">
          Organize o seu conteúdo no mesmo lugar dos seus clientes. 7 dias grátis, depois o plano que você escolher.
        </p>
        <Button size="sm" className="h-8 rounded-xl px-3 text-xs mt-3" disabled={criar.isPending} onClick={() => criar.mutate(undefined)}>
          {criar.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
          Criar meu perfil
        </Button>
      </div>
    );
  }

  const handle = meuPerfil.instagram_handle?.replace(/^@/, "");
  const plano = rotuloPlanoMeuPerfil(meuPerfil);

  return <CartaoMeuPerfil nome={meuPerfil.name || "Meu perfil"} handle={handle ?? null} plano={plano} avatar={meuPerfil.avatar_url ?? null} onAbrir={abrir} />;
}

/* "MEU PERFIL" NO MESMO MOLDE DOS CLIENTES (Gabriela, 01/12/2026: "ficou
   desconfigurado os primeiros"). Ele era centralizado e mais alto, e esticava
   a primeira fileira inteira. Agora tem capa, foto, linhas e botão nas mesmas
   alturas do CartaoCliente. Mesmo conteúdo de antes: nome, @, plano, o aviso
   de que não conta nos clientes e o Abrir meu Cria. */
export function CartaoMeuPerfil({ nome, handle, plano, avatar, onAbrir }: {
  nome: string; handle: string | null; plano: string | null; avatar: string | null; onAbrir: () => void;
}) {
  return (
    <div role="button" tabIndex={0} onClick={onAbrir} onKeyDown={(e) => { if (e.key === "Enter") onAbrir(); }}
      className="cartao-criador group flex cursor-pointer flex-col !border-primary transition-transform hover:-translate-y-0.5">
      <span aria-hidden className="relative block h-[40px] rounded-t-[23px] bg-gradient-to-r from-primary via-purple-600 to-pink-500">
        <span className="absolute right-2.5 top-2 rounded-full bg-card px-2 py-0.5 text-[0.59375rem] font-body font-extrabold uppercase tracking-wider text-primary">Meu perfil</span>
        <AroInsta ativo tamanho={52} className="absolute -bottom-6 left-3">
          <span className="relative grid h-full w-full place-items-center bg-gradient-to-br from-primary via-purple-600 to-pink-500 text-[1.0625rem] text-white">
            {(nome.trim().charAt(0) || "?").toUpperCase()}
            {avatar && <img src={avatar} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute inset-0 w-full h-full object-cover" />}
          </span>
        </AroInsta>
      </span>
      <div className="flex flex-1 flex-col gap-1 px-3 pb-3 pt-8">
        <p className="font-display text-[0.9375rem] font-extrabold leading-tight text-foreground truncate w-full">{nome}</p>
        <p className="-mt-0.5 text-[0.71875rem] text-muted-foreground font-body truncate w-full">{[handle ? `@${handle}` : "sem @", plano].filter(Boolean).join(" · ")}</p>
        <div className="flex min-w-0 flex-col items-start gap-1">
          <Etiqueta tom="laranja" className="px-2 py-0.5 text-[0.6875rem]">O seu próprio Cria</Etiqueta>
          <Etiqueta tom="areia" className="max-w-full whitespace-nowrap px-2 py-0.5 text-[0.625rem] sm:text-[0.6875rem]">Não conta nos seus clientes</Etiqueta>
        </div>
        <div className="mt-auto flex items-center pt-1.5">
          <Button size="sm" className="h-8 min-w-0 flex-1 rounded-full px-2 text-xs font-extrabold" onClick={(e) => { e.stopPropagation(); onAbrir(); }}>
            Abrir meu Cria <ArrowRight className="h-3.5 w-3.5 ml-1" />
          </Button>
        </div>
      </div>
    </div>
  );
}
