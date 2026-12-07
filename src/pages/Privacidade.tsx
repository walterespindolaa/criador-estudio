import { Link } from "react-router-dom";
import { Logo } from "@/components/shared/Logo";

export default function Privacidade() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center">
            <Logo className="h-8" />
          </Link>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            ← Voltar
          </Link>
        </div>
      </header>

      <article className="max-w-3xl mx-auto px-6 py-12 font-body">
        <h1 className="text-3xl font-display font-bold text-foreground mb-2">
          Política de Privacidade
        </h1>
        <p className="text-muted-foreground text-sm mb-12">
          Última atualização: 7 de dezembro de 2026 · Versão 1.5
        </p>

        <section className="prose prose-sm max-w-none space-y-8 text-foreground">
          <div>
            <h2 className="text-xl font-display font-semibold mb-3">1. Quem somos</h2>
            <p className="text-muted-foreground leading-relaxed">
              O Cria Social Club é uma plataforma operada por{" "}
              <strong className="text-foreground">WG Business &amp; Branding Ltda. - EPP</strong>,
              inscrita no CNPJ sob o nº <strong className="text-foreground">59.816.277/0001-30</strong>,
              com sede em <strong className="text-foreground">Itajaí/SC</strong>, que é a
              controladora dos seus dados pessoais. Esta Política de Privacidade
              explica como coletamos, usamos, armazenamos e protegemos seus
              dados pessoais, em conformidade com a Lei Geral de Proteção de
              Dados (LGPD, Lei nº 13.709/2018).
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              2. Dados que coletamos
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-2">
              <strong className="text-foreground">Dados de cadastro:</strong> nome,
              email, senha (armazenada com hash criptográfico).
            </p>
            <p className="text-muted-foreground leading-relaxed mb-2">
              <strong className="text-foreground">Dados de uso:</strong> conteúdo
              que você cria na plataforma (ideias, posts, brandbook, tarefas,
              metas), preferências de tema, configurações.
            </p>
            <p className="text-muted-foreground leading-relaxed mb-2">
              <strong className="text-foreground">Dados de pagamento:</strong>{" "}
              no site, processados pela Stripe; no app do iPhone, pela Apple
              (compra pela App Store). Não armazenamos números de cartão.
              Recebemos apenas identificadores não-sensíveis (da Stripe, os ids
              de cliente e assinatura; da Apple, o recibo assinado da compra,
              que diz o plano e a validade).
            </p>
            {/* Versão 1.5 (Walter, 07/12/2026, pendência da ficha da App
                Store): entram telefone, Pix, cidade, entrar com Apple e
                Google, notificação no aparelho e Face ID. */}
            <p className="text-muted-foreground leading-relaxed mb-2">
              <strong className="text-foreground">Dados opcionais de perfil:</strong>{" "}
              número de WhatsApp (no cadastro ou no perfil de prestador; só
              entra na comunidade do Cria no WhatsApp se você aceitar), cidade
              que você digita no perfil (não usamos GPS) e chave Pix, se você
              participa do programa de indicação e quer receber a comissão.
            </p>
            <p className="text-muted-foreground leading-relaxed mb-2">
              <strong className="text-foreground">Entrar com Google ou com a Apple:</strong>{" "}
              recebemos o nome e o e-mail que o Google ou a Apple liberam. Com a
              Apple você pode esconder seu e-mail; aí recebemos um endereço de
              encaminhamento da própria Apple.
            </p>
            <p className="text-muted-foreground leading-relaxed mb-2">
              <strong className="text-foreground">Notificações no aparelho:</strong>{" "}
              se você permitir os avisos no app, guardamos o código de
              notificação do seu aparelho (token) pra mandar os lembretes. Ele é
              apagado quando você sai da conta.
            </p>
            <p className="text-muted-foreground leading-relaxed mb-2">
              <strong className="text-foreground">Face ID e Touch ID:</strong>{" "}
              a trava do app usa a biometria do próprio iPhone. Ela fica no
              aparelho; o Cria nunca recebe nem guarda seu rosto ou digital.
            </p>
            <p className="text-muted-foreground leading-relaxed mb-2">
              <strong className="text-foreground">Dados técnicos:</strong>{" "}
              endereço IP (registrado apenas em momentos específicos, como
              aceitação dos termos), navegador, sistema operacional, logs de
              acesso.
            </p>
            <p className="text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Dados de redes sociais (opcional):</strong>{" "}
              se você conectar sua conta profissional do Instagram, coletamos métricas
              (alcance, interações, salvos, visualizações), informações básicas do perfil
              (nome de usuário, número de seguidores) e dados das suas publicações (legenda,
              tipo de mídia, miniatura, data). Se você ativar a publicação pelo Cria Social Club, também
              enviamos ao Instagram a mídia e a legenda dos posts que você mandar publicar.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              3. Para que usamos seus dados (finalidades)
            </h2>
            <ul className="text-muted-foreground leading-relaxed space-y-1 list-disc list-inside">
              <li>Operar a plataforma e prestar o serviço contratado</li>
              <li>Autenticar você, manter sua sessão e proteger sua conta</li>
              <li>Processar pagamentos e gerenciar sua assinatura</li>
              <li>
                Enviar emails transacionais (confirmação, recuperação de senha,
                alertas)
              </li>
              <li>
                Gerar sugestões personalizadas via IA com base no seu próprio
                conteúdo
              </li>
              <li>Cumprir obrigações legais e fiscais</li>
              <li>
                Melhorar a plataforma com base em dados agregados e anônimos
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              4. Base legal (LGPD)
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Tratamos seus dados com base em: (i) execução de contrato (art. 7º,
              V); (ii) cumprimento de obrigação legal (art. 7º, II); (iii)
              consentimento (art. 7º, I) para o aceite dos termos; e (iv)
              legítimo interesse para melhoria do serviço (art. 7º, IX), sempre
              respeitando seus direitos fundamentais.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              5. Compartilhamento com terceiros
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              Compartilhamos dados estritamente com os subprocessadores
              necessários pra operação do serviço:
            </p>
            <ul className="text-muted-foreground leading-relaxed space-y-1 list-disc list-inside">
              <li>
                <strong className="text-foreground">Supabase:</strong>{" "}
                banco de dados, autenticação e armazenamento de arquivos
              </li>
              <li>
                <strong className="text-foreground">Vercel:</strong> hospedagem
                do aplicativo
              </li>
              <li>
                <strong className="text-foreground">Stripe:</strong> processamento
                de pagamentos no site (dados de cobrança)
              </li>
              <li>
                <strong className="text-foreground">Apple:</strong> assinatura
                pela App Store, Entrar com a Apple e entrega das notificações no
                iPhone
              </li>
              <li>
                <strong className="text-foreground">Google:</strong> Entrar com o
                Google
              </li>
              <li>
                <strong className="text-foreground">WhatsApp (Meta):</strong>{" "}
                comunidade do Cria, só se você entrar
              </li>
              <li>
                <strong className="text-foreground">Google Gemini:</strong>{" "}
                processamento de requisições de IA (apenas o prompt enviado,
                sem dados de cadastro)
              </li>
              <li>
                <strong className="text-foreground">Cloudflare:</strong> DNS e
                proteção de infraestrutura
              </li>
              <li>
                <strong className="text-foreground">Meta (Facebook/Instagram):</strong>{" "}
                conexão da sua conta do Instagram para métricas e publicação (só com a sua autorização) e,
                se você aceitar no aviso de cookies, medição de anúncios via Pixel
                e API de Conversões
              </li>
              <li>
                <strong className="text-foreground">Perplexity e TwelveLabs:</strong>{" "}
                pesquisa de tendências e análise de vídeo (recebem só o conteúdo
                que você pede pra analisar)
              </li>
              <li>
                <strong className="text-foreground">Apify:</strong> coleta de
                dados públicos de perfis e posts que você indica como referência
                ou concorrência
              </li>
              <li>
                <strong className="text-foreground">Bunny.net:</strong> armazenamento
                e entrega de vídeos enviados por você
              </li>
              <li>
                <strong className="text-foreground">Higgsfield:</strong> geração
                de imagens por IA a partir do briefing que você escreve
              </li>
              <li>
                <strong className="text-foreground">Sentry:</strong> registro de
                erros técnicos do app (sem conteúdo dos seus posts)
              </li>
              <li>
                <strong className="text-foreground">Resend:</strong> envio dos
                e-mails do sistema (acesso, senha, avisos)
              </li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-3">
              <strong className="text-foreground">Dados de terceiros que você cadastra.</strong>{" "}
              Se você é social mídia ou agência, os dados dos seus clientes que
              você registra no Cria Social Club (nome, contato, marca, posts) são tratados
              por nós como operador, em seu nome. Você é responsável por ter base
              legal pra tratá-los e por atender pedidos desses titulares; nós
              garantimos a segurança e a exclusão quando você excluir a conta.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-3">
              Não vendemos, alugamos ou comercializamos seus dados pessoais a
              terceiros pra fins de marketing.
            </p>

            <h3 className="text-base font-display font-semibold text-foreground mt-5 mb-2">
              Acesso aos seus dados do Google (Drive e YouTube)
            </h3>
            <p className="text-muted-foreground leading-relaxed mb-3">
              Ao conectar sua conta Google, o CRIA solicita acesso estritamente
              aos escopos abaixo, sempre mediante seu consentimento explícito na
              tela do Google. Você pode revogar esse acesso a qualquer momento em{" "}
              <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                myaccount.google.com/permissions
              </a>.
            </p>
            <ul className="text-muted-foreground leading-relaxed space-y-1 list-disc list-inside">
              <li>
                <strong className="text-foreground">Google Drive (drive.file):</strong>{" "}
                acessamos apenas os arquivos que você seleciona ou cria através do
                app (via Google Picker), para anexar e pré-visualizar mídias nos
                seus posts. Não acessamos nem listamos os demais arquivos do seu Drive.
              </li>
              <li>
                <strong className="text-foreground">Perfil básico (email, profile):</strong>{" "}
                identificar a conta Google conectada.
              </li>
              {/* YouTube na política (Walter, 27/11/2026): a verificação do Google
                  confere se cada escopo pedido aparece aqui, e a política da API
                  do YouTube exige os links dos Termos do YouTube e da Política de
                  Privacidade do Google. */}
              <li>
                <strong className="text-foreground">YouTube, envio de vídeos (youtube.upload):</strong>{" "}
                enviar pro seu próprio canal o vídeo de um post que você criou no CRIA,
                só quando você clica em Publicar ou agenda a publicação. Não editamos nem
                excluímos vídeos que já estão no seu canal.
              </li>
              <li>
                <strong className="text-foreground">YouTube, leitura da conta (youtube.readonly):</strong>{" "}
                mostrar o nome e a foto do canal conectado, pra você saber qual canal vai
                receber o vídeo, e o link e os números públicos do vídeo que o CRIA enviou.
              </li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-3">
              <strong className="text-foreground">Serviços de API do YouTube:</strong> a
              publicação no YouTube usa os Serviços de API do YouTube. Ao conectar seu canal,
              você concorda com os{" "}
              <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Termos de Serviço do YouTube
              </a>{" "}
              e o tratamento feito pelo Google segue a{" "}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Política de Privacidade do Google
              </a>
              . Guardamos o token de acesso do canal de forma protegida, só enquanto ele
              estiver conectado. Ao desconectar no CRIA ou excluir sua conta, o token e os
              dados do canal são apagados na hora. Você também pode revogar o acesso em{" "}
              <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                security.google.com/settings/security/permissions
              </a>
              , e a partir daí o CRIA não consegue mais usar o token.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-3">
              <strong className="text-foreground">Uso limitado:</strong> o uso que o
              CRIA faz das informações recebidas das APIs do Google adere à{" "}
              <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Política de Dados do Usuário dos Serviços de API do Google
              </a>
              , incluindo os requisitos de Uso Limitado. Os dados obtidos do Google
              não são usados para publicidade, não são vendidos a terceiros e não
              são usados para treinar modelos de IA; o acesso se restringe às
              funcionalidades descritas acima.
            </p>

            <h3 className="text-base font-display font-semibold text-foreground mt-5 mb-2">
              Acesso aos seus dados do Instagram
            </h3>
            <p className="text-muted-foreground leading-relaxed mb-3">
              Ao conectar sua conta profissional (Business ou Creator) do Instagram, o CRIA
              solicita acesso estritamente aos escopos abaixo, sempre mediante seu
              consentimento explícito na tela do Instagram. Você pode revogar esse acesso a
              qualquer momento em{" "}
              <a href="https://www.instagram.com/accounts/manage_access/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                instagram.com/accounts/manage_access
              </a>{" "}
              ou em Configurações → Integrações no app.
            </p>
            <ul className="text-muted-foreground leading-relaxed space-y-1 list-disc list-inside">
              <li>
                <strong className="text-foreground">instagram_business_basic:</strong>{" "}
                ler o perfil e a lista de mídias da sua própria conta, para exibir seu
                conteúdo e informações básicas no seu painel.
              </li>
              <li>
                <strong className="text-foreground">instagram_business_manage_insights:</strong>{" "}
                ler as métricas (alcance, interações, salvos, visualizações) da sua conta e
                das suas publicações, para mostrar sua análise de desempenho no painel.
              </li>
              <li>
                <strong className="text-foreground">instagram_business_content_publish:</strong>{" "}
                publicar na sua conta as fotos, carrosséis, reels e stories que você (ou a
                social mídia que você autorizou) preparou no Cria Social Club, na hora em que você clica
                em Publicar ou no horário que você agendou.
              </li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-3">
              O CRIA <strong className="text-foreground">só publica o que você mandou publicar</strong>,
              com a mídia e a legenda que você revisou, e nunca edita nem exclui conteúdo que
              já está no seu Instagram. Sem a permissão de publicação, o acesso é somente
              leitura. Os dados do Instagram não são usados para publicidade, não são vendidos
              a terceiros e não são usados para treinar modelos de IA; o acesso se restringe
              às funcionalidades de análise e publicação descritas acima.
            </p>

            <h3 className="text-base font-display font-semibold text-foreground mt-5 mb-2">
              Acesso aos seus dados do TikTok
            </h3>
            <p className="text-muted-foreground leading-relaxed mb-3">
              Ao conectar sua conta do TikTok (Login Kit), o CRIA solicita acesso só aos
              escopos abaixo, com o seu consentimento na tela do TikTok. Você pode
              desconectar no CRIA ou remover o acesso no app do TikTok, em Configurações e
              privacidade, Segurança e permissões, Permissões de apps.
            </p>
            <ul className="text-muted-foreground leading-relaxed space-y-1 list-disc list-inside">
              <li>
                <strong className="text-foreground">Perfil básico (user.info.basic):</strong>{" "}
                mostrar o nome de exibição e a foto da conta conectada.
              </li>
              <li>
                <strong className="text-foreground">Publicação (video.publish, Content Posting API):</strong>{" "}
                publicar na sua conta o vídeo de um post que você criou no CRIA, com a
                privacidade, as interações e a divulgação de conteúdo comercial que você
                escolher, só quando você clica em Publicar.
              </li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-3">
              Os dados do TikTok não são usados para publicidade, não são vendidos a
              terceiros e não são usados para treinar modelos de IA. Ao desconectar no CRIA
              ou excluir sua conta, o token e os dados da conta são apagados na hora.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              6. Seus direitos (LGPD)
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-2">
              Você tem direito a:
            </p>
            <ul className="text-muted-foreground leading-relaxed space-y-1 list-disc list-inside">
              <li>Acessar seus dados (Configurações → Exportar dados)</li>
              <li>Corrigir dados inexatos ou desatualizados</li>
              <li>Solicitar exclusão (Configurações → Excluir conta)</li>
              <li>Revogar consentimento (impedindo uso futuro)</li>
              <li>Solicitar portabilidade dos dados</li>
              <li>
                Informações sobre compartilhamento (essa Política já cumpre
                essa função)
              </li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-3">
              Pra exercer qualquer direito, entre em contato pelo email{" "}
              <a
                href="mailto:contato@criasocialclub.com.br"
                className="text-primary hover:underline"
              >
                contato@criasocialclub.com.br
              </a>
              .
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              7. Segurança
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Adotamos medidas técnicas e organizacionais pra proteger seus
              dados: criptografia em trânsito (HTTPS/TLS), criptografia em
              repouso, autenticação por JWT, Row Level Security no banco de
              dados, segregação de chaves de API.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Apesar dos esforços, nenhum sistema é 100% inviolável. Em caso de
              incidente que comprometa seus dados, comunicaremos você e a ANPD
              (Autoridade Nacional de Proteção de Dados) conforme exigido pela
              LGPD.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              <strong>Pedidos de autoridades públicas.</strong> Só entregamos
              dados pessoais a uma autoridade pública quando houver ordem
              judicial ou obrigação legal válida. Todo pedido passa por análise
              de legitimidade antes de qualquer resposta; pedidos que
              considerarmos ilegais, excessivos ou sem base legal serão
              contestados pelos meios cabíveis. Quando a entrega for obrigatória,
              fornecemos apenas o mínimo necessário para cumprir o pedido. Cada
              pedido fica registrado, com a resposta dada, a base legal e as
              pessoas envolvidas na decisão. Sempre que a lei permitir,
              avisamos o titular dos dados antes da entrega.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              8. Retenção de dados
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Mantemos seus dados pelo período em que sua conta está ativa.
              Após exclusão da conta, os dados são removidos no prazo de até
              30 dias, exceto quando houver obrigação legal de retenção (ex:
              dados fiscais de pagamentos, retidos por 5 anos conforme
              legislação tributária).
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              9. Cookies e tecnologias similares
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Usamos cookies essenciais pra manter sua sessão autenticada e
              cookies funcionais pra lembrar preferências (tema, idioma). Não
              usamos cookies de publicidade ou rastreamento de terceiros.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              10. Alterações nesta Política
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Esta Política pode ser atualizada periodicamente. Mudanças
              materiais serão comunicadas por email ou banner no app, com
              antecedência mínima de 15 dias antes da entrada em vigor.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              11. Contato e DPO
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Pra qualquer questão sobre privacidade ou seus dados, entre em
              contato com nosso encarregado de proteção de dados (DPO):{" "}
              <a
                href="mailto:contato@criasocialclub.com.br"
                className="text-primary hover:underline"
              >
                contato@criasocialclub.com.br
              </a>
              .
            </p>
          </div>
        </section>
      </article>
    </div>
  );
}
