/* ═══════════════════════════════════════════════════════════════════════════
   CONTAS DA PÁGINA PÚBLICA DO LINK NA BIO (Walter, 30/12/2026: "revise 100% e
   melhore a parte do link in bio e todos os templates")

   Parte pura, sem tela, pra página pública e a prévia do editor fazerem a mesma
   conta e pra dar pra testar: cor do topo, descrição pro Google e telefone
   escrito do jeito que a pessoa lê.
   ═══════════════════════════════════════════════════════════════════════════ */
import { corAutoDoTitulo, mascaraTelefone, txt, type DadosBloco } from "@/lib/bioBlocks";

/** Cor do nome, da frase e das redes no topo do Clássico. A escolhida pela
 *  pessoa vale sempre; sem escolha, mede a superfície onde o texto pousa
 *  (cartão, cor de fundo ou degradê). Antes, sem cartão, era um cinza escuro
 *  fixo: em página de fundo escuro o topo inteiro sumia. */
export function corDoTopo(s: {
  headerColor?: string | null; columnColor?: string | null; bgType?: string | null;
  bgColor?: string | null; bgGradient?: string | null;
}): string {
  const escolhida = (s.headerColor ?? "").trim();
  if (escolhida) return escolhida;
  return corAutoDoTitulo(s) ?? "#1A2420";
}

/** Descrição da página pro Google e pra aba: o primeiro texto que existir
 *  entre os candidatos (resumo do item, frase do perfil); no modo Site a frase
 *  mora na capa, então cai nela. Uma linha só, no máximo 160 caracteres. */
export function descricaoDaPagina(
  candidatos: (string | null | undefined)[],
  blocos: { kind: string; data?: DadosBloco | null }[],
): string {
  const limpa = (t: string) => t.replace(/\s+/g, " ").trim();
  for (const c of candidatos) {
    const t = limpa(c ?? "");
    if (t) return t.slice(0, 160);
  }
  for (const b of blocos) {
    if (b.kind !== "capa" && b.kind !== "perfil_criadora" && b.kind !== "apresentacao") continue;
    const d = b.data ?? {};
    const t = limpa(txt(d, "frase") || txt(d, "profissao"));
    if (t) return t.slice(0, 160);
  }
  return "";
}

/** Telefone do rodapé como a pessoa lê: (47) 99999-0000. Número com 55 na
 *  frente perde o 55; o que não parece telefone brasileiro sai como foi escrito. */
export function telefoneLegivel(v: string): string {
  const bruto = (v ?? "").trim();
  let d = bruto.replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return bruto;
  return mascaraTelefone(d);
}

const luz = (h: string): number | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec((h ?? "").trim());
  if (!m) return null;
  const c = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

/** Cores do botão de enviar DENTRO do cartão do formulário. Quando o botão tem
 *  a mesma cor do cartão (modelo de botão branco com cartão branco) ele sumia:
 *  ficava um texto solto sem cara de botão. Nesse caso inverte fundo e letra. */
export function botaoNoCartao(buttonColor: string, buttonTextColor: string, cardColor?: string | null): { backgroundColor: string; color: string } {
  const a = luz(buttonColor), b = luz(cardColor || "#FFFFFF");
  if (a !== null && b !== null) {
    const [x, y] = a > b ? [a, b] : [b, a];
    if ((x + 0.05) / (y + 0.05) < 1.6) return { backgroundColor: buttonTextColor, color: buttonColor };
  }
  return { backgroundColor: buttonColor, color: buttonTextColor };
}

/** Colunas de uma grade de cartões conforme a quantidade: um cartão sozinho
 *  numa grade de três deixava dois terços da tela vazios no computador. */
export function colunasPorQuantidade(n: number): string {
  if (n <= 1) return "max-w-[620px]";
  if (n === 2) return "cq-sm:grid-cols-2 max-w-[860px]";
  return "cq-sm:grid-cols-2 cq-lg:grid-cols-3";
}
