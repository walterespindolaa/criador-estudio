import { Link } from "react-router-dom";
import { Logo } from "@/components/shared/Logo";

/* SUPORTE (Walter, 07/12/2026: "pode fazer as pendencias"). A Apple pede uma
   URL de suporte onde dê pra falar com alguém; o site não tinha (/suporte
   dava 404). Página pública e curta: como falar com a gente, as dúvidas que
   mais chegam e como excluir a conta (a Apple confere isso também).
   O e-mail contato@ só recebe depois que o roteamento de e-mail da
   Cloudflare estiver ligado pro Gmail do Walter. */

const EMAIL = "contato@criasocialclub.com.br";

const DUVIDAS: { p: string; r: string }[] = [
  {
    p: "Esqueci minha senha",
    r: "Na tela de entrar, toque em \"Esqueci minha senha\". O link chega no seu e-mail em até alguns minutos; confira o spam.",
  },
  {
    p: "Como cancelo minha assinatura?",
    r: "Assinou pelo iPhone: Ajustes do iPhone > seu nome > Assinaturas > Cria. Assinou pelo site: Configurações > Gerenciar assinatura. O acesso continua até o fim do período pago.",
  },
  {
    p: "Como excluo minha conta?",
    r: "No app ou no site, Configurações > Conta > Excluir conta. Seus dados são apagados em até 30 dias, menos o que a lei manda guardar (como dados fiscais de pagamento).",
  },
  {
    p: "Como mando um post do Instagram, TikTok ou LinkedIn pro Cria?",
    r: "No post, toque em Compartilhar e escolha o Cria (no navegador, copie o link e cole em Ideias > Salvos). O link vira referência com capa e legenda.",
  },
  {
    p: "Meu cliente não recebeu o link de aprovação",
    r: "No cronograma do cliente, toque em Enviar pra aprovação: o link é copiado de novo pra você mandar. Ele abre sem o cliente ter conta.",
  },
];

export default function Suporte() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center">
            <Logo className="h-8" />
          </Link>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            Voltar
          </Link>
        </div>
      </header>

      <article className="max-w-3xl mx-auto px-6 py-12 font-body">
        <h1 className="text-3xl font-display font-bold text-foreground mb-2">Suporte</h1>
        <p className="text-muted-foreground mb-10">
          Ficou com dúvida ou algo não funcionou? Fala com a gente.
        </p>

        <section className="rounded-2xl border border-border bg-card p-5 mb-12">
          <h2 className="text-lg font-display font-semibold mb-2">Fale com o Cria</h2>
          <p className="text-muted-foreground leading-relaxed mb-4">
            Respondemos em até 2 dias úteis. Conte o que aconteceu e, se der, mande um print.
          </p>
          <a
            href={`mailto:${EMAIL}?subject=${encodeURIComponent("Suporte Cria")}`}
            className="inline-flex w-full sm:w-auto items-center justify-center rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground"
          >
            {EMAIL}
          </a>
        </section>

        <section className="space-y-6">
          <h2 className="text-xl font-display font-semibold">Dúvidas que mais chegam</h2>
          {DUVIDAS.map((d) => (
            <div key={d.p}>
              <h3 className="font-semibold text-foreground mb-1">{d.p}</h3>
              <p className="text-muted-foreground leading-relaxed">{d.r}</p>
            </div>
          ))}
        </section>

        <p className="text-sm text-muted-foreground mt-12">
          Cria Social Club, operado por WG Business &amp; Branding Ltda. - EPP, CNPJ 59.816.277/0001-30, Itajaí/SC.{" "}
          <Link to="/privacidade" className="text-primary hover:underline">Política de Privacidade</Link>
          {" · "}
          <Link to="/termos" className="text-primary hover:underline">Termos de Uso</Link>
        </p>
      </article>
    </div>
  );
}
