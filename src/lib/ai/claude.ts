import { supabase } from "@/integrations/supabase/client";
import { contaAtivaAtual } from "@/lib/conta-ativa";

export type AIOperation = 'ideia-falada' | 'tag-suggestion' | 'reference-filter' | 'archive-summary' | 'daily-insight' | 'idea-suggestions' | 'generate-caption' | 'suggest-hashtags' | 'onboarding-setup' | 'cria-chat' | 'repurpose-content' | 'refine-caption' | 'score-caption' | 'client-report-insight' | 'insights-reading' | 'autopilot-cronograma' | 'trend-bank-refresh' | 'admin-system-insight' | 'story-trend-refresh' | 'story-plan-generate' | 'art-prompt' | 'art-brief' | 'brandbook-read' | 'relatorio-read' | 'hot-news' | 'carousel-script' | 'capture-scenes' | 'story-escrever' | 'autopilot-conceitos' | 'youtube-meta' | 'volta-ideias' | 'volta-post-rapido';

export interface AutopilotPost {
  titulo: string;
  formato: string;
  plataforma: string;
  pilar: string;
  legenda: string;
  porque: string;
  /** Cria Plano v2 (28/10/2026): primeira frase pronta, conceito e semana. */
  gancho?: string;
  conceito?: string;
  semana?: number;
}

/** Conceito do Cria Plano: o fio do plano, a partir das tendências e da marca. */
export interface ConceitoPlano {
  nome: string;
  lead: string;
  agora: string;
  usa: string[];
  mix: string;
  exemplos: string[];
}

export const generateAutopilot = async (
  params: {
    nicho?: string; plataformas?: string; pilares?: string; foco?: string;
    qtd?: number; periodo?: string; performou?: string; recentes?: string;
    tendencias?: string; brandContext?: string; contexto?: string; publico?: string;
    conceitos?: string; semanas?: number;
    trocar?: { formato?: string; conceito?: string; titulo?: string; outros?: string };
  },
  userId?: string
): Promise<{ posts: AutopilotPost[]; resumo?: { titulo?: string; fio?: string } }> => {
  return callAIContextBuilder({ userId, operation: 'autopilot-cronograma', data: params });
};

export interface InsightsReading {
  leituras: string[];
  acoes: string[];
}

export const insightsReading = async (
  params: {
    periodo?: string; followers?: number | null; followersDelta?: number;
    reach?: number; interactions?: number; profileViews?: number | null;
    mediaCount?: number; bestFormat?: string; worstFormat?: string;
    topPost?: string; topSaved?: string; nicho?: string;
  },
  userId?: string
): Promise<InsightsReading> => {
  return callAIContextBuilder({ userId, operation: 'insights-reading', data: params });
};

export interface CaptionScore {
  nota: number;
  veredito: string;
  melhorias: string[];
  variacoes: string[];
}

export interface ClientReportInsight {
  resumo: string;
  recomendacoes: string[];
}

export const clientReportInsight = async (
  params: {
    cliente: string; mes: string; total: number;
    formatos: string; plataformas: string;
    // Funil completo do kanban (as cinco colunas). `publicados` é o número que
    // prova a entrega pro cliente, por isso vem separado.
    publicados?: number;
    aprovados: number; aguardando: number; ajustes: number; emProducao?: number;
    titulos: string;
    segmento?: string; servicos?: string; persona?: string;
    igPosts?: number; igReach?: number; igViews?: number; igLikes?: number;
    igComments?: number; igInteractions?: number; igDestaques?: string;
    igSalvos?: number; taxaEngajamento?: number;
    // Cruzamento com o período anterior, já calculado e em texto pronto.
    periodoAnterior?: string; comparativo?: string;
    // Leitura do período: o que se destacou e o que travou.
    destaque?: string; piorDesempenho?: string; formatoCampeao?: string;
    consistencia?: string; seguidores?: string; tempoAprovacao?: string;
    pendencias?: string; stories?: string;
  },
  userId?: string
): Promise<ClientReportInsight> => {
  return callAIContextBuilder({ userId, operation: 'client-report-insight', data: params });
};

interface AIRequest {
  userId?: string;
  operation: AIOperation;
  /* Cada operação manda um payload diferente (título, tom, métricas, cenas...),
     então aqui é um saco de chaves mesmo. Era `any`, que desligava a checagem
     inteira; `unknown` no valor mantém o saco aberto sem abrir mão do tipo. */
  data: Record<string, unknown>;
}

export async function callAIContextBuilder(payload: AIRequest) {
  // A IA trabalha pra CONTA ABERTA (plano, cota e brandbook dela). O servidor
  // confere se a sessão pode agir por ela; userId do payload é ignorado lá.
  const { data, error } = await supabase.functions.invoke('ai-context-builder', {
    body: { ...payload, accountId: contaAtivaAtual() ?? undefined },
  });

  if (error) {
    // Extrai a mensagem real que a edge function retornou no corpo (usa clone+text pra não dar "body consumed").
    let detail = error.message;
    let mensagemServidor: string | undefined;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.text === "function") {
        const raw = await ctx.clone().text();
        if (raw) {
          try {
            const body = JSON.parse(raw) as { error?: string; message?: string };
            detail = body?.error || body?.message || raw.slice(0, 200);
            // Walter, 29/12/2026 (leitor de PDF): o erro continua saindo com o
            // código (quem chama casa por ele), mas a frase em português que
            // o servidor escreveu vai junto em `mensagem`. Antes ela se perdia
            // e a tela mostrava "leitura_falhou" cru pra pessoa.
            if (typeof body?.message === "string" && body.message) mensagemServidor = body.message;
          } catch {
            detail = raw.slice(0, 200);
          }
        }
      }
    } catch { /* ignore */ }
    console.error('AI Operation error:', detail, error);
    throw Object.assign(new Error(detail || 'AI Operation error'), { mensagem: mensagemServidor });
  }

  return data?.result;
}

export interface SugestaoIdeiaFalada { titulo: string; formato: string; pilar: string; pergunta: string }
/** Ideia por voz: a pessoa falou solto e a Cria IA devolve título, formato, pilar e uma pergunta. */
export const sugerirIdeiaFalada = async (ideiaTexto: string, pilares: string[]): Promise<SugestaoIdeiaFalada> => {
  return callAIContextBuilder({ operation: 'ideia-falada', data: { ideiaTexto, pilares } });
};

export const suggestTag = async (ideaTitle: string, pillars: { name: string }[], userId?: string) => {
  return callAIContextBuilder({
    userId,
    operation: 'tag-suggestion',
    data: { ideaTitle, pillars }
  });
};

export const filterReferences = async (params: { platform: string; format: string; pillar: string; title: string }, userId?: string) => {
  return callAIContextBuilder({
    userId,
    operation: 'reference-filter',
    data: params
  });
};

export const generateArchiveSummary = async (params: { title: string; platform: string; format: string; pillar: string }, userId?: string) => {
  return callAIContextBuilder({
    userId,
    operation: 'archive-summary',
    data: params
  });
};

export const getDailyInsight = async (params: { postsThisWeek: number; weeklyGoal: number; topPillar: string; lastPublished: string }, userId?: string) => {
  return callAIContextBuilder({
    userId,
    operation: 'daily-insight',
    data: params
  });
};

export const getIdeaSuggestions = async (
  params: {
    ideiaTexto: string;
    platform?: string;
    /** estatico | carrossel | reels | story | youtube: cada um tem regra de construção própria no edge. */
    formato?: string;
    /** "tendencias" cruza a ideia com o banco de tendências do nicho (content_trends). */
    modo?: "padrao" | "tendencias";
    pilar?: string;
    objetivo?: string;
    niche?: string;
    /** Brandbook resumido (useBrandContext): sem ele a IA inventa quem é a pessoa. */
    brandContext?: string;
    /** O que performou no Instagram (useResumoDesempenho), ciclo 4 dos dados. */
    desempenho?: string;
  },
  userId?: string
) => {
  return callAIContextBuilder({
    userId,
    operation: 'idea-suggestions',
    data: params,
  });
};

/* "O QUE TRAVOU?" (Walter, 27/11/2026): as duas gerações de quem volta depois
   de dias fora. Não contam na cota mensal (o edge tem um teto por dia). */
export const getVoltaIdeias = (params: { formato: string; platform: string; niche?: string; brandContext?: string }) =>
  callAIContextBuilder({
    operation: 'volta-ideias',
    data: { ...params, ideiaTexto: "A pessoa ficou uns dias sem postar porque não sabia o que postar. Traga 3 ideias pro nicho dela, fáceis de começar hoje.", modo: "padrao", objetivo: "engajamento" },
  });

export type PostRapido = { titulo: string; roteiro: string[]; legenda: string };
export const getPostRapido = async (params: { formato: string; platform: string; niche?: string; brandContext?: string }): Promise<PostRapido | null> => {
  const r = (await callAIContextBuilder({ operation: 'volta-post-rapido', data: params })) as Partial<PostRapido> | null;
  if (!r || typeof r.titulo !== "string") return null;
  const roteiro = Array.isArray(r.roteiro) ? r.roteiro.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 3) : [];
  return { titulo: r.titulo, roteiro, legenda: typeof r.legenda === "string" ? r.legenda : "" };
};

export const generateCaption = async (
  params: {
    titulo: string;
    conteudo?: string;
    roteiro?: string;
    pilar?: string;
    nicho?: string;
    tom?: string;
    tamanho?: 'curto' | 'medio' | 'longo';
    formato?: string;
    plataforma?: string;
  },
  userId?: string
) => {
  return callAIContextBuilder({
    userId,
    operation: 'generate-caption',
    data: params,
  });
};

export const scoreCaption = async (
  params: {
    legenda: string;
    formato?: string;
    plataforma?: string;
    nicho?: string;
  },
  userId?: string
): Promise<CaptionScore> => {
  return callAIContextBuilder({
    userId,
    operation: 'score-caption',
    data: params,
  });
};

export const suggestHashtags = async (
  params: {
    titulo?: string;
    formato?: string;
    plataforma?: string;
    pilar?: string;
    nicho?: string;
    legenda?: string;
  },
  userId?: string
) => {
  return callAIContextBuilder({
    userId,
    operation: 'suggest-hashtags',
    data: params,
  });
};
