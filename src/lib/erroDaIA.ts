/* ERRO DA CRIA IA EM PORTUGUÊS (Walter, 29/12/2026, lapidada do Cria Plano e do
   Cria Stories). A função da IA responde o erro com um código ("quota_exceeded",
   "rate_limited", "ai_timeout") e uma frase. O leitor comum (lib/ai/claude.ts)
   devolve o código primeiro, então a tela mostrava "Erro: quota_exceeded" pra
   pessoa. Aqui o código vira frase, e o que não for conhecido cai na frase
   padrão de quem chamou. */

const FRASES: Array<[RegExp, string]> = [
  [/quota_exceeded/i, "Você usou todas as gerações da Cria IA deste mês. Elas voltam no mês que vem, ou mude de plano pra ter mais."],
  [/rate_limited|rate limit/i, "Muitos pedidos seguidos. Espere um minuto e tente de novo."],
  [/ai_timeout|timeout|demorou/i, "A Cria IA demorou demais. Tente de novo."],
  [/no_access|subscription_required|trial/i, "Seu acesso não inclui a Cria IA. Veja os planos pra continuar."],
  [/cr[eé]ditos de ia/i, "A Cria IA está fora do ar agora. Tente de novo mais tarde."],
  [/forbidden|unauthorized|jwt/i, "Sua sessão venceu. Saia e entre de novo."],
  [/failed to fetch|network|load failed/i, "Sem conexão. Confira a internet e tente de novo."],
];

/** `upgrade`: frase pra quando o plano não cobre a função (erro upgrade_required). */
export function erroDaIA(e: unknown, padrao: string, upgrade?: string): string {
  const m = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  if (/upgrade/i.test(m)) return upgrade ?? "Essa função não está no seu plano.";
  for (const [re, frase] of FRASES) if (re.test(m)) return frase;
  /* Frase já escrita pra pessoa (tem espaço e não é código com sublinhado) passa
     direto; código cru, "non-2xx" e afins viram a frase padrão. */
  if (m && /\s/.test(m) && !/non-2xx|_|internal|invalid json|vazio/i.test(m)) return m;
  return padrao;
}
