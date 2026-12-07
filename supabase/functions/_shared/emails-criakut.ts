/* ═══════════════════════════════════════════════════════════════════════════
   E-MAILS DO CRIAKUT (Walter, 07/12/2026: "5 dias antes de vencer ja avisar via
   email a pessoa ... para tentar puxar o publico de volta a cada X tempo")

   Três e-mails, todos na moldura do Cria (enviarEmail):
     criakut_vence   5 dias antes da vitrine sair da busca, com "renovar"
     criakut_venceu  no dia em que saiu da busca
     re_criakut      volta periódica pra quem deixou vencer (desligado até o
                     Walter aprovar o intervalo: criakut_config.reengajamento_dias)
   O botão de renovar abre o Criakut com ?renovar=1: logado, renova na hora.
   Ficam aqui (e não dentro do lifecycle-emails) pra prévia e teste usarem o
   mesmo texto que o robô manda.
   ═══════════════════════════════════════════════════════════════════════════ */

import type { EmailCria } from "./enviar-email.ts";

export type VitrineCriakut = {
  nome: string | null;
  funcao: string;
  base: string;
  publicado_ate: string | null;
  visitas_30d: number;
  pedidos_abertos: number;
};

const FUNCAO_PLURAL: Record<string, string> = {
  social_media: "social mídia", agencia: "agência", designer: "designer", editor_video: "editor de vídeo",
  filmmaker: "filmmaker", copy: "copywriter", criadora: "criadora de conteúdo",
};

const dataBR = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }) : "";

const visitasTexto = (n: number) =>
  n > 0 ? `Nos últimos 30 dias, ${n} ${n === 1 ? "pessoa visitou" : "pessoas visitaram"} a sua página.` : null;

type SemPara = Omit<EmailCria, "para">;

/** 5 dias antes de vencer. */
export function emailCriakutVence(v: VitrineCriakut, app: string): SemPara {
  const quem = FUNCAO_PLURAL[v.funcao] ?? "gente como você";
  return {
    nome: v.nome,
    etiqueta: "criakut_vence",
    assunto: "Sua vitrine no Criakut sai da busca em 5 dias",
    titulo: "Sua vitrine sai da busca em 5 dias",
    tag: "Criakut", tema: "laranja",
    paragrafos: [
      `Sua página no Criakut fica na busca até ${dataBR(v.publicado_ate)}. Depois disso ela continua salva, mas quem procura ${quem} para de te achar.`,
      ...(visitasTexto(v.visitas_30d) ? [visitasTexto(v.visitas_30d)!] : []),
      "Renovar é um clique e vale mais 30 dias. Se der, põe uma peça nova no portfólio: página mexida há pouco aparece antes na busca.",
    ],
    botao: { texto: "Renovar por mais 30 dias", url: `${app}${v.base}?renovar=1` },
    rodape: "Você recebe este aviso porque sua página está publicada no Criakut.",
  };
}

/** No dia em que saiu da busca. */
export function emailCriakutVenceu(v: VitrineCriakut, app: string): SemPara {
  return {
    nome: v.nome,
    etiqueta: "criakut_venceu",
    assunto: "Sua vitrine saiu da busca do Criakut",
    titulo: "Sua vitrine saiu da busca",
    tag: "Criakut", tema: "laranja",
    paragrafos: [
      "Os 30 dias da sua página no Criakut acabaram e ela saiu da busca. Nada foi apagado: portfólio, serviços e recados estão do jeito que você deixou.",
      "Pra voltar pra vitrine, é um clique. Ela fica mais 30 dias no ar e a gente avisa antes de vencer de novo.",
    ],
    botao: { texto: "Voltar pra vitrine", url: `${app}${v.base}?renovar=1` },
    rodape: "Você recebe este aviso porque tinha uma página publicada no Criakut.",
  };
}

/** Volta periódica pra quem deixou vencer. Assinado por gente (remetente pessoal). */
export function emailCriakutVolta(v: VitrineCriakut, app: string): SemPara {
  const quem = FUNCAO_PLURAL[v.funcao] ?? "gente como você";
  const mural = v.pedidos_abertos > 0
    ? `Agora mesmo tem ${v.pedidos_abertos} ${v.pedidos_abertos === 1 ? "trabalho aberto" : "trabalhos abertos"} no mural do Criakut esperando proposta.`
    : "Toda semana entra trabalho novo no mural do Criakut, de social mídia e criadora procurando quem faça junto.";
  return {
    nome: v.nome,
    etiqueta: "re_criakut",
    assunto: `Tem gente procurando ${quem} no Criakut`,
    titulo: "Sua vitrine está guardada",
    tag: "Criakut", tema: "amarelo",
    paragrafos: [
      `Sua página no Criakut está fora da busca desde que venceu. ${mural}`,
      "Ela continua salva. Um clique e ela volta pra vitrine por mais 30 dias.",
    ],
    botao: { texto: "Voltar pra vitrine", url: `${app}${v.base}?renovar=1` },
  };
}
