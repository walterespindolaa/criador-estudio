/* MINI TUTORIAL DE BOAS-VINDAS (Walter, 29/11/2026: "poderia ter um mini
   tutorial tanto no de criadores de conteudo quanto no de social media logo
   apos o onboarding (ou a falta dele) destacando as vantagens que o cria pode
   oferecer pra brilhar os olhos"). Mockup aprovado em 29/11.

   Por que estas telas: quem abre 5 ou mais telas no primeiro dia volta em 44%
   dos casos, contra 0% de quem não abre nenhuma (análise de 29/11). O criador
   que chega ao Brandbook e ao Insights é o que mais volta; a social mídia que
   cadastra o primeiro cliente volta 29%, contra 6% sem cliente. Por isso o
   botão final leva pra uma ação, não só fecha.

   As imagens são prints da conta de demonstração, fixos em
   public/tutorial/boas-vindas. A tela da própria pessoa estaria vazia no
   primeiro dia. */

export type VarianteBoasVindas = "criador" | "social";

export type TelaBoasVindas = { imagem: string; etiqueta: string; titulo: string; texto: string };

export type RoteiroBoasVindas = {
  id: string;
  telas: TelaBoasVindas[];
  botaoFinal: string;
  /** Pra onde o botão final leva. */
  destino: string;
};

const PASTA = "/tutorial/boas-vindas";

export const BOAS_VINDAS: Record<VarianteBoasVindas, RoteiroBoasVindas> = {
  criador: {
    id: "boas-vindas-criador",
    botaoFinal: "Começar a criar",
    destino: "/app/tendencias",
    telas: [
      { imagem: `${PASTA}/criador-1-tendencias.jpg`, etiqueta: "Toda segunda", titulo: "As tendências do seu nicho",
        texto: "O que está em alta essa semana, com o passo a passo de como fazer. Chega de procurar trend." },
      { imagem: `${PASTA}/criador-2-cria-ia.jpg`, etiqueta: "Cria IA", titulo: "Uma IA que escreve do seu jeito",
        texto: "Você conta quem é no Brandbook e ela para de escrever igual robô." },
      { imagem: `${PASTA}/criador-3-plano.jpg`, etiqueta: "Cria Plano", titulo: "O mês inteiro planejado",
        texto: "Cada post já vem com dia, hora e gancho. Um toque manda os 12 pro Criando." },
      { imagem: `${PASTA}/criador-4-stories.jpg`, etiqueta: "Cria Stories", titulo: "A semana de stories montada",
        texto: "Escolhe até 3 tendências, escreve a ideia e a semana sai pronta pra gravar." },
      { imagem: `${PASTA}/criador-5-insights.jpg`, etiqueta: "Insights", titulo: "Saiba o que deu certo",
        texto: "Conecta o Instagram e vê o que funcionou, sem planilha." },
    ],
  },
  social: {
    id: "boas-vindas-social",
    botaoFinal: "Cadastrar meu primeiro cliente",
    destino: "/socialmidia/clientes",
    telas: [
      { imagem: `${PASTA}/social-1-inicio.jpg`, etiqueta: "De manhã", titulo: "Abre o dia sabendo o que fazer",
        texto: "O que precisa de você hoje, o que é urgente e o que está parado no cliente. Sem abrir cinco conversas." },
      { imagem: `${PASTA}/social-2-aprovacao.jpg`, etiqueta: "Na hora de aprovar", titulo: "Chega de cobrar aprovação no WhatsApp",
        texto: "O cliente abre um link com a marca dele, aprova ou escreve o ajuste em cima da arte. Sem áudio de 4 minutos." },
      { imagem: `${PASTA}/social-3-agendar.jpg`, etiqueta: "Na hora de postar", titulo: "O post sai sozinho na hora marcada",
        texto: "Aprovou, agendou. Você vê o que sai hoje e o que falta conferir, de todos os clientes." },
      { imagem: `${PASTA}/social-4-agenda.jpg`, etiqueta: "Durante a semana", titulo: "Todos os clientes numa agenda só",
        texto: "Posts, captações, reuniões e datas comemorativas de cada cliente, na mesma semana." },
      { imagem: `${PASTA}/social-5-caixa.jpg`, etiqueta: "No fim do mês", titulo: "Sabe quanto entrou e quanto sobra",
        texto: "O que já recebeu, o que falta receber e o líquido do mês, sem planilha." },
    ],
  },
};

/** Rotas em que o tutorial não abre: a pessoa está resolvendo outra coisa. */
const SEM_BOAS_VINDAS = ["/assinar", "/obrigado", "/trocar-senha", "/tutoriais"];

/** Qual roteiro vale pra esta rota (null = nenhum). */
export function varianteDaRota(pathname: string): VarianteBoasVindas | null {
  if (SEM_BOAS_VINDAS.some((p) => pathname.includes(p))) return null;
  if (pathname === "/socialmidia" || pathname.startsWith("/socialmidia/")) return "social";
  if (pathname === "/app" || pathname.startsWith("/app/")) return "criador";
  return null;
}

/* Só pra quem ainda não explorou. Conta antiga que já viu três ou mais tours
   conhece o app e não precisa ser interrompida; quem viu menos que isso é
   conta nova ou alguém que entrou e saiu, e é justamente quem a gente quer
   trazer de volta. */
export const LIMITE_TOURS_VISTOS = 3;

export function deveMostrarBoasVindas(vistos: Set<string>, variante: VarianteBoasVindas): boolean {
  return !vistos.has(BOAS_VINDAS[variante].id) && vistos.size < LIMITE_TOURS_VISTOS;
}

/* Chave do pedido "abre as boas-vindas" que atravessa a tela de entrada. O
   main.tsx grava quando o app abre com ?boasvindas=1; o TourProvider lê e apaga. */
export const PEDIDO_BOAS_VINDAS = "cria.boasvindas-pedido";

/** Roda uma vez, na abertura do app, antes de qualquer redirecionamento. */
export function guardarPedidoDeBoasVindas(search: string): void {
  try {
    if (new URLSearchParams(search).get("boasvindas") === "1") sessionStorage.setItem(PEDIDO_BOAS_VINDAS, "1");
  } catch { /* navegador sem sessionStorage: o link só funciona pra quem já está logado */ }
}
