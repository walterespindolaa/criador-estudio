import { AroInsta, Etiqueta } from "@/components/visual/Criador";
import type { Tom } from "@/lib/visualCriador";
import { cn } from "@/lib/utils";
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
  const { meuPerfil, meuPerfilLoading, actingAsTeam, setActiveAccount, contasProprias } = useActiveAccount();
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
  /* As três versões no mesmo molde do cartão de cliente (Walter e Gabriela,
     01/12/2026: "tem q arrumar a disposição do meu perfil"): a tracejada de
     criar e a do parceiro eram centralizadas e mais altas e esticavam a
     primeira fileira inteira, deixando buraco nos cartões ao lado. */
  if (sessao && sessao.account_type !== "manager") {
    const temPlano = deriveTier(sessao) !== "none";
    return (
      <MoldeMeuPerfil nome={sessao.name || "Meu perfil"} linha="o seu próprio Cria" avatar={null}
        etiquetas={temPlano ? [["laranja", "O seu próprio Cria"]] : [["areia", "Abre com um plano"], ["areia", "Fale com o suporte"]]}
        titulo={temPlano ? undefined : "O seu Cria de criadora abre com um plano. Fale com o suporte pra liberar."}
        botao={temPlano ? { texto: "Abrir meu Cria", onClick: () => { setActiveAccount(null); navigate("/app"); } } : undefined} />
    );
  }

  /* Conta de criadora em outro login, já ligada (Walter, 29/12/2026): o
     primeiro card abre ela, em vez de oferecer criar um Meu perfil novo. */
  if (!meuPerfil && contasProprias[0]) {
    const c = contasProprias[0];
    return <CartaoMeuPerfil nome={c.name || "Minha conta de criadora"} handle={c.instagram_handle?.replace(/^@/, "") ?? null}
      plano={rotuloPlanoMeuPerfil(c)} avatar={c.avatar_url ?? null}
      onAbrir={() => { setActiveAccount(c.owner_id); navigate("/app"); }} />;
  }

  if (!meuPerfil) {
    return (
      <MoldeMeuPerfil tracejado nome="Meu perfil" linha="seu conteúdo junto dos clientes" avatar={null} vazio
        titulo="Organize o seu conteúdo no mesmo lugar dos seus clientes. 7 dias grátis, depois o plano que você escolher."
        etiquetas={[["laranja", "7 dias grátis"], ["areia", "Depois, o plano que escolher"]]}
        botao={{ texto: "Criar meu perfil", onClick: () => criar.mutate(undefined), carregando: criar.isPending }} />
    );
  }

  const handle = meuPerfil.instagram_handle?.replace(/^@/, "");
  const plano = rotuloPlanoMeuPerfil(meuPerfil);

  return <CartaoMeuPerfil nome={meuPerfil.name || "Meu perfil"} handle={handle ?? null} plano={plano} avatar={meuPerfil.avatar_url ?? null} onAbrir={abrir} />;
}

/* "MEU PERFIL" NO MESMO MOLDE DOS CLIENTES (Gabriela, 01/12/2026: "ficou
   desconfigurado os primeiros"). Capa, foto, duas linhas de selo e botão nas
   mesmas alturas do CartaoCliente, pra fileira não esticar. */
export function CartaoMeuPerfil({ nome, handle, plano, avatar, onAbrir }: {
  nome: string; handle: string | null; plano: string | null; avatar: string | null; onAbrir: () => void;
}) {
  return (
    <MoldeMeuPerfil nome={nome} linha={[handle ? `@${handle}` : "sem @", plano].filter(Boolean).join(" · ")} avatar={avatar}
      etiquetas={[["laranja", "O seu próprio Cria"], ["areia", "Não conta nos seus clientes"]]}
      botao={{ texto: "Abrir meu Cria", onClick: onAbrir }} onCartao={onAbrir} />
  );
}

function MoldeMeuPerfil({ nome, linha, avatar, etiquetas, botao, titulo, tracejado = false, vazio = false, onCartao }: {
  nome: string; linha: string; avatar: string | null;
  etiquetas: [Tom, string][];
  botao?: { texto: string; onClick: () => void; carregando?: boolean };
  /** Texto completo (o que não cabe nas etiquetas), no passar o mouse. */
  titulo?: string;
  tracejado?: boolean; vazio?: boolean; onCartao?: () => void;
}) {
  return (
    <div role={onCartao ? "button" : undefined} tabIndex={onCartao ? 0 : undefined} title={titulo}
      onClick={onCartao} onKeyDown={onCartao ? (e) => { if (e.key === "Enter") onCartao(); } : undefined}
      className={cn("cartao-criador group flex flex-col transition-transform", onCartao && "cursor-pointer hover:-translate-y-0.5",
        tracejado ? "!border-2 !border-dashed !border-primary/40" : "!border-primary")}>
      <span aria-hidden className={cn("relative block h-[40px] rounded-t-[23px]", tracejado ? "bg-primary/10" : "bg-gradient-to-r from-primary via-purple-600 to-pink-500")}>
        <span className="absolute right-2.5 top-2 rounded-full bg-card px-2 py-0.5 text-[0.59375rem] font-body font-extrabold uppercase tracking-wider text-primary">Meu perfil</span>
        <AroInsta ativo={!vazio} tamanho={52} className={cn("absolute -bottom-6 left-3", vazio && "!bg-[var(--borda-criador)]")}>
          <span className={cn("relative grid h-full w-full place-items-center text-[1.0625rem]", vazio ? "bg-primary/10 text-primary" : "bg-gradient-to-br from-primary via-purple-600 to-pink-500 text-white")}>
            {vazio ? <Plus className="h-5 w-5" /> : (nome.trim().charAt(0) || "?").toUpperCase()}
            {avatar && <img src={avatar} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute inset-0 w-full h-full object-cover" />}
          </span>
        </AroInsta>
      </span>
      <div className="flex flex-1 flex-col gap-1 px-3 pb-3 pt-8">
        <p className="font-display text-[0.9375rem] font-extrabold leading-tight text-foreground truncate w-full">{nome}</p>
        <p className="-mt-0.5 text-[0.71875rem] text-muted-foreground font-body truncate w-full">{linha}</p>
        <div className="flex min-w-0 flex-col items-start gap-1">
          {etiquetas.map(([t, txt]) => (
            <Etiqueta key={txt} tom={t} className="max-w-full whitespace-nowrap px-2 py-0.5 text-[0.625rem] sm:text-[0.6875rem]">{txt}</Etiqueta>
          ))}
        </div>
        <div className="mt-auto flex items-center pt-1.5">
          {botao ? (
            <Button size="sm" className="h-8 min-w-0 flex-1 rounded-full px-2 text-xs font-extrabold" disabled={botao.carregando}
              onClick={(e) => { e.stopPropagation(); botao.onClick(); }}>
              {botao.carregando ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
              {botao.texto} {!botao.carregando && <ArrowRight className="h-3.5 w-3.5 ml-1" />}
            </Button>
          ) : <span className="h-8" aria-hidden />}
        </div>
      </div>
    </div>
  );
}
