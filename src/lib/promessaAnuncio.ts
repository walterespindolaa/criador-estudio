/* O APP ENTREGA O QUE O ANÚNCIO PROMETEU (Walter, 30/11/2026: "2 - ok").
   Quem clica no anúncio "chuta quanto sobra" criava a conta e caía no Início
   genérico; quem clica no "3 posts pra essa semana" também. O custo por conta
   estava bom (R$ 10) e quase ninguém voltava: de 14 contas do fim de semana de
   28 e 29/11, 1 voltou. Agora a primeira coisa que a pessoa vê é o que o
   anúncio mostrou.

   O código do anúncio (utm_content) já vai pros metadados da conta no cadastro
   (ver Signup.tsx). Aqui ele vira um destino, uma única vez por conta.
   Anúncio novo com promessa clara entra nesta lista. */

export type Promessa = "conta" | "tendencias";

/** utm_content de cada anúncio que promete algo que o app tem pra mostrar. */
const POR_ANUNCIO: Record<string, Promessa> = {
  "v1-chuta": "conta",            // "Esse cliente te paga R$ 1.200. Chuta quanto sobra."
  "caixa-recibo-video": "conta",  // o recibo do Cria Caixa
  "v5-tendencias": "tendencias",  // "3 posts pra essa semana"
  "v7-tempo": "tendencias",       // quanto tempo as tendências economizam
  "cr2-o-que-postar": "tendencias",
  // Variações na pegada do CR2 (02/12/2026). Os outros (Referências, Cria IA,
  // Cria Post, Radar) ainda não têm destino próprio e caem no Início.
  "cr5-tendencias": "tendencias",
  "sm3-quanto-sobra": "conta",
  // Vídeos pra quem quer criar e trava (Walter, 03/12/2026: "Sim, sobe").
  // Os três prometem ideias da semana, que moram nas Tendências. O do roteiro
  // (in2) e o das Referências (in4) ainda não têm destino e caem no Início.
  "in1-o-que-postar": "tendencias",
  "in3-ideia-genial": "tendencias",
  "in5-constancia": "tendencias",
};

/** Só vale no começo: depois de 7 dias (o teste) a pessoa já conhece o app, e
 *  as Tendências podem estar trancadas pra quem não assinou. */
const DIAS = 7;

type Conta = { id?: string; created_at?: string; user_metadata?: Record<string, unknown> | null } | null | undefined;

const chave = (uid: string) => `cria.promessa-anuncio:${uid}`;
const SESSAO = "cria.promessa-anuncio-sessao";

export function promessaDoAnuncio(utmContent: unknown): Promessa | null {
  if (typeof utmContent !== "string") return null;
  // hasOwnProperty: o código vem da URL, e "constructor" não pode virar destino.
  const k = utmContent.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(POR_ANUNCIO, k) ? POR_ANUNCIO[k] : null;
}

/** A promessa que esta conta ainda não recebeu (null = nenhuma). */
export function promessaPendente(conta: Conta, agora: number = Date.now()): Promessa | null {
  if (!conta?.id) return null;
  const p = promessaDoAnuncio(conta.user_metadata?.utm_content);
  if (!p) return null;
  const criada = conta.created_at ? new Date(conta.created_at).getTime() : NaN;
  if (!Number.isFinite(criada) || agora - criada > DIAS * 86_400_000) return null;
  try { if (localStorage.getItem(chave(conta.id))) return null; } catch { return null; }
  return p;
}

/** Marca como entregue. A sessão fica marcada pra as boas-vindas não abrirem
 *  por cima: elas aparecem na visita seguinte. */
export function cumprirPromessa(uid: string | undefined): void {
  if (!uid) return;
  try { localStorage.setItem(chave(uid), "1"); } catch { /* ok */ }
  try { sessionStorage.setItem(SESSAO, "1"); } catch { /* ok */ }
}

export function sessaoDePromessa(): boolean {
  try { return sessionStorage.getItem(SESSAO) === "1"; } catch { return false; }
}

/** Em que tela cada promessa é entregue. */
export const ROTA_DA_PROMESSA: Record<Promessa, string> = {
  conta: "/socialmidia/dashboard",
  tendencias: "/app/tendencias",
};
