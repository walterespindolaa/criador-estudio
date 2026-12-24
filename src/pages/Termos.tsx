import { Link } from "react-router-dom";
import { Logo } from "@/components/shared/Logo";

export default function Termos() {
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
          Termos de Uso
        </h1>
        <p className="text-muted-foreground text-sm mb-12">
          Última atualização: 24 de dezembro de 2026 · Versão 1.5
        </p>

        <section className="prose prose-sm max-w-none space-y-8 text-foreground">
          <div>
            <h2 className="text-xl font-display font-semibold mb-3">1. Aceitação dos termos</h2>
            <p className="text-muted-foreground leading-relaxed">
              Ao criar uma conta ou utilizar o Cria Social Club (criasocialclub.com.br), você
              concorda integralmente com estes Termos de Uso e com a nossa Política
              de Privacidade. Se você não concorda com qualquer dispositivo, não
              utilize a plataforma.
            </p>
            {/* IDENTIFICAÇÃO DO PRESTADOR (LGPD/CDC, 23/09/2026). Termo sem razão
                social e CNPJ não vale como contrato de consumo.
                Walter, 24/12/2026: razão social nova, igual ao cartão CNPJ (mesmo
                número). Tem que bater com o D-U-N-S e com o vendedor nas lojas. */}
            <p className="text-muted-foreground leading-relaxed mt-2">
              O serviço é prestado por <strong className="text-foreground">CRIA TECNOLOGIA &amp; MIDIAS LTDA</strong>,
              inscrita no CNPJ sob o nº <strong className="text-foreground">59.816.277/0001-30</strong>,
              com sede em <strong className="text-foreground">Itajaí/SC</strong>, doravante "Cria Social Club".
              Contato: <a href="mailto:contato@criasocialclub.com.br" className="text-primary underline">contato@criasocialclub.com.br</a>.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Estes termos podem ser atualizados periodicamente. Mudanças
              materiais serão comunicadas com antecedência razoável, e o uso
              continuado da plataforma após a alteração implica aceitação dos
              novos termos.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">2. O que é o Cria Social Club</h2>
            <p className="text-muted-foreground leading-relaxed">
              O Cria Social Club é uma plataforma de organização e gestão de conteúdo para
              criadores nas redes sociais. Oferecemos ferramentas para
              planejamento, ideação, produção, agendamento e análise de conteúdo,
              incluindo recursos baseados em inteligência artificial para apoiar
              o processo criativo.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">3. Cadastro e conta</h2>
            <p className="text-muted-foreground leading-relaxed">
              Para usar o Cria Social Club, você precisa criar uma conta fornecendo email
              válido e senha. Você é responsável por manter a confidencialidade
              de suas credenciais e por todas as atividades realizadas em sua
              conta.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              O Cria Social Club é destinado a maiores de 18 anos, ou maiores de 16 anos
              com assistência dos responsáveis legais, conforme o Marco Civil
              da Internet e a LGPD.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              4. Inteligência Artificial, natureza orientativa
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              O Cria Social Club utiliza modelos de inteligência artificial para gerar
              sugestões de legendas, roteiros, ideias, ganchos e outros conteúdos
              criativos.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              <strong className="text-foreground">
                Os resultados gerados por IA são orientativos e não substituem o
                julgamento profissional do criador.
              </strong>{" "}
              Você é responsável por revisar, adaptar e validar todo conteúdo
              antes de publicá-lo em suas redes ou utilizá-lo de qualquer outra
              forma.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              O Cria Social Club não se responsabiliza por consequências decorrentes do uso
              direto de sugestões geradas por IA, incluindo, mas não se limitando
              a: reações do público, sanções de plataformas, questões de direitos
              autorais, imprecisões factuais ou qualquer outro impacto reputacional
              ou financeiro.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              5. Conteúdo do usuário
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Você mantém todos os direitos sobre o conteúdo que produz, armazena
              ou organiza no Cria Social Club (ideias, posts, mídias, brandbook etc). Não
              reivindicamos propriedade sobre seu conteúdo.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Você concede ao Cria Social Club apenas a licença técnica necessária para
              operar o serviço, armazenar, processar e exibir seu conteúdo
              para você mesmo, dentro da plataforma.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              <strong className="text-foreground">Publicação nas redes.</strong>{" "}
              Se você conectar o Instagram e autorizar a publicação, o Cria Social Club envia
              à sua conta, em seu nome, só os posts que você (ou a social mídia
              que você autorizou) mandou publicar ou agendou, com a mídia e a
              legenda revisadas no app. Você continua responsável pelo conteúdo
              publicado e pode desconectar a conta a qualquer momento em
              Configurações → Integrações.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Você se compromete a não utilizar a plataforma para criar,
              armazenar ou organizar conteúdo que: (a) viole direitos de
              terceiros (autorais, imagem, marca); (b) seja ilegal, difamatório,
              discriminatório ou pornográfico; (c) infrinja as regras das
              plataformas onde será publicado (Instagram, TikTok, YouTube etc).
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              6. Planos, pagamento e cancelamento
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              O Cria Social Club oferece ao criador de conteúdo um período de teste gratuito
              de 7 dias no plano escolhido. O meio de pagamento é informado no
              início do teste e a primeira cobrança acontece ao fim dele, salvo
              cancelamento antes disso; avisamos por e-mail dois dias antes e na
              véspera. Após o período de teste, o uso continuado exige assinatura
              paga.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Atualmente oferecemos dois planos mensais (Pro e Studio),
              com valores divulgados na página de assinatura. Os pagamentos são
              processados pela Stripe, com cobrança recorrente automática no
              cartão informado.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              <strong className="text-foreground">Cancelamento:</strong> você
              pode cancelar a assinatura a qualquer momento pelo painel do
              cliente (acessível dentro do app). O cancelamento é efetivado no
              fim do período já pago, mantendo o acesso até a próxima data de
              cobrança.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              <strong className="text-foreground">Reembolso:</strong> conforme o
              Código de Defesa do Consumidor (art. 49), você tem direito a
              arrependimento em até 7 dias da contratação, com reembolso
              integral. Após esse prazo, não realizamos reembolsos proporcionais
             , o cancelamento simplesmente impede a próxima cobrança.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              6.1. Propriedade do Cria Social Club e usos proibidos
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              O software, o código, o banco de dados, os textos, os prompts, os
              modelos, o método, o layout, os fluxos, as marcas e a identidade
              visual do Cria Social Club pertencem à CRIA TECNOLOGIA &amp; MIDIAS LTDA e são
              protegidos pela Lei de Software (Lei nº 9.609/1998), pela Lei de
              Direitos Autorais (Lei nº 9.610/1998) e pela Lei de Propriedade
              Industrial (Lei nº 9.279/1996). A assinatura dá a você uma licença
              de uso pessoal, não exclusiva e intransferível, enquanto ela estiver
              ativa. Nada destes Termos transfere a você qualquer direito sobre o
              Cria Social Club além desse uso.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              É proibido, sem autorização por escrito: (a) copiar, reproduzir,
              descompilar, desmontar ou fazer engenharia reversa do Cria Social Club ou de
              qualquer parte dele, inclusive com ferramentas automatizadas ou de
              inteligência artificial; (b) usar o Cria Social Club, suas telas, seus dados ou
              seus textos para criar, treinar ou alimentar produto ou serviço
              concorrente; (c) extrair dados em massa por robôs, scrapers ou
              chamadas automatizadas fora do uso normal do app; (d) tentar acessar
              dados de outros usuários, burlar limites, cotas, pagamentos ou
              medidas de segurança; (e) revender, sublicenciar ou compartilhar o
              acesso da sua conta.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              O descumprimento permite a suspensão imediata da conta, sem
              reembolso, além das medidas judiciais cabíveis, inclusive indenização
              pelos prejuízos causados.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              6.2. Criakut: o Cria Social Club aproxima, quem contrata e quem presta combinam entre si
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              O Criakut é um espaço dentro do Cria Social Club onde criadores, social mídias e
              prestadores de serviço (designers, editores, filmmakers, copywriters e
              outros) criam uma página, se encontram, trocam recados, participam de
              comunidades e enviam propostas. O Cria Social Club apenas oferece a ferramenta: não
              é parte, intermediário, agente, empregador nem garantidor de nenhum
              acordo feito entre usuários.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Preço, prazo, escopo, entrega, pagamento, nota fiscal, direitos sobre o
              material e qualquer outra condição são combinados diretamente entre
              as partes, que respondem sozinhas por eles. O Cria Social Club não recebe nem
              repassa valores entre usuários, não confere a qualidade dos serviços
              e não responde por atraso, não entrega, inadimplência ou prejuízo
              causado por outro usuário. Avaliações, depoimentos, números e
              informações das páginas são de responsabilidade de quem publicou.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              É proibido usar o Criakut para spam, golpe, assédio, discriminação,
              conteúdo ilegal ou para tirar a conversa do Cria Social Club com o objetivo de
              enganar a outra parte. Podemos ocultar conteúdo denunciado, suspender
              páginas e encerrar contas que descumpram estas regras. O selo de
              Destaque, quando contratado, só aumenta a visibilidade da página: não
              é recomendação nem garantia do Cria Social Club sobre quem o contratou.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              7. Limitação de responsabilidade
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              O Cria Social Club é oferecido "no estado em que se encontra". Embora nos
              esforcemos para garantir disponibilidade e qualidade, não
              garantimos operação ininterrupta ou livre de erros.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Em nenhuma hipótese a responsabilidade total do Cria Social Club por danos
              relacionados ao serviço excederá o valor pago pelo usuário nos 12
              meses anteriores ao evento que originou a controvérsia.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Não nos responsabilizamos por: perda de seguidores, queda de
              engajamento, suspensão de contas em redes sociais, prejuízos
              comerciais decorrentes do uso da plataforma, ou qualquer dano
              indireto ou lucros cessantes.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              8. Privacidade e dados pessoais
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              O tratamento dos seus dados pessoais é regido pela nossa{" "}
              <Link to="/privacidade" className="text-primary hover:underline">
                Política de Privacidade
              </Link>
              , que é parte integrante destes Termos. O Cria Social Club está em conformidade
              com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).
            </p>
            {/* Exigência dos Serviços de API do YouTube (Walter, 30/11/2026,
                auditoria da API): os Termos citam os Termos do YouTube e a
                Política de Privacidade do Google. */}
            <p className="text-muted-foreground leading-relaxed mt-3">
              <strong className="text-foreground">YouTube.</strong> A publicação no YouTube pelo Cria Social Club usa
              os Serviços de API do YouTube. Ao conectar seu canal e usar esse recurso, você concorda com os{" "}
              <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Termos de Serviço do YouTube
              </a>{" "}
              e reconhece que os dados tratados pelo Google seguem a{" "}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Política de Privacidade do Google
              </a>
              . Você pode desconectar o canal a qualquer momento nas Configurações do Cria ou revogar o acesso nas{" "}
              <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                permissões da Conta Google
              </a>
              .
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              8.1. Dados dos seus clientes (operador)
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Quando você cadastra clientes, colaboradores ou leads na plataforma,
              você é o controlador desses dados e o Cria Social Club atua como operador, nos
              termos do art. 39 da LGPD: tratamos esses dados apenas conforme as
              suas instruções e para a prestação do serviço, mantemos medidas
              técnicas de segurança, comunicamos incidentes que afetem esses dados
              e apagamos ou devolvemos as informações ao fim do contrato, salvo
              obrigação legal de guarda. Você se compromete a ter base legal para
              tratar os dados que insere.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Você pode baixar uma cópia de todos os seus dados a qualquer momento
              em Configurações, na seção "Seus dados".
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              9. Suspensão e encerramento
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Podemos suspender ou encerrar sua conta a qualquer momento em caso
              de violação destes termos, fraude, ou uso abusivo da plataforma.
            </p>
            <p className="text-muted-foreground leading-relaxed mt-2">
              Você pode encerrar sua conta a qualquer momento dentro do app
              (Configurações → Excluir conta). A exclusão remove permanentemente
              seus dados, e, se houver assinatura ativa, ela é cancelada
              automaticamente no Stripe.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">
              10. Lei aplicável e foro
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Estes Termos são regidos pela legislação brasileira. Para dirimir
              qualquer controvérsia, fica eleito o foro da comarca de Itajaí,
              Santa Catarina, salvo disposição legal específica em contrário.
            </p>
          </div>

          <div>
            <h2 className="text-xl font-display font-semibold mb-3">11. Contato</h2>
            <p className="text-muted-foreground leading-relaxed">
              Dúvidas ou solicitações relacionadas a estes Termos podem ser
              enviadas para{" "}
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
