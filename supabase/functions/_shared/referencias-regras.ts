/* ═══════════════════════════════════════════════════════════════════════════
   REGRAS DAS REFERÊNCIAS (Walter, 30/11/2026: "Aprovo, constrói").

   Conta pura, sem rede e sem Deno: a edge `referencias` usa, a tela usa (pra
   entender o @ colado) e o vitest testa. Fonte única: mudar aqui muda nos três.

   - "Passou da média" é conta, não IA: views do post contra a média do perfil.
   - O "O que bombou" só busca de novo quando a última busca tem mais de 7 dias.
   - Limites do mês por conta: 10 atualizações (Studio), 5 profundas (Studio).
   ═══════════════════════════════════════════════════════════════════════════ */

export type Rede = "instagram" | "youtube" | "tiktok";
export type Tier = "none" | "essencial" | "pro" | "studio";

const ORDEM: Tier[] = ["none", "essencial", "pro", "studio"];
export const tierAlcanca = (t: Tier, minimo: Tier) => ORDEM.indexOf(t) >= ORDEM.indexOf(minimo);

/** Mesma regra do deriveTier do front (src/hooks/useTier.ts), do lado do servidor. */
export function tierDaConta(
  p: { role?: string | null; plan?: string | null; subscription_status?: string | null; trial_ends_at?: string | null } | null,
  adminDaSessao: boolean,
  agora: Date = new Date(),
): Tier {
  if (adminDaSessao || p?.role === "admin") return "studio";
  if (!p) return "none";
  const s = p.subscription_status;
  const temAssinatura = s === "active" || s === "trialing" || s === "past_due" || s === "unpaid";
  if (temAssinatura && (p.plan === "studio" || p.plan === "pro" || p.plan === "essencial")) return p.plan as Tier;
  if (p.trial_ends_at && new Date(p.trial_ends_at) > agora) return "studio";
  return "none";
}

/* O que cada nível pede. "Com o áudio" a partir do Pro; bombou e profunda no
   Studio. O limite do áudio (20/mês) foi sugestão do Claude: o Walter só
   decidiu o das profundas (5) e o das atualizações (10). */
export const LIMITES_MES = { bombou: 10, profunda: 5, audio: 20 } as const;
/* "roteiro" (29/12/2026): o roteiro adaptado pro criador entra no Pro, que é
   o plano em que o Cria escreve junto. Degrau sugerido pelo Claude; o Walter
   pode mudar aqui e vale na edge e na tela. Teto de 10 por dia por pessoa. */
export const PLANO_MINIMO = { rapida: "none", audio: "pro", profunda: "studio", bombou: "studio", ideias: "studio", roteiro: "pro" } as const;
export const ROTEIROS_POR_DIA = 10;
export const DIAS_CACHE_PERFIL = 7;
/* ATUALIZAR NA MÃO (Walter, 30/11/2026: "a cada quanto tempo a pessoa pode
   atualizar o que ta em alta... nao tem uma engrenagem"). Sozinho o Cria
   busca de novo com 7 dias. Na mão, a pessoa pode pedir quando a leitura tem
   3 dias ou mais: gasta 1 das atualizações do mês e vale pra todo mundo que
   acompanha o perfil. Menos que 3 dias quase nada muda e só gastaria. */
export const DIAS_MIN_ATUALIZAR = 3;
/* PERFIS POR PLANO (Walter, 30/11/2026: "limitar o uso tambem no Pro pra nao
   colocarem 50 perfis"). Números sugeridos pelo Claude; o banco confere no
   insert (trigger em creator_refs). */
export const LIMITE_PERFIS = { none: 5, essencial: 5, pro: 15, studio: 40 } as const;
export function podeAtualizarNaMao(fetchedAt: string | null | undefined, agora: Date = new Date()): boolean {
  if (!fetchedAt) return true;
  return agora.getTime() - new Date(fetchedAt).getTime() >= DIAS_MIN_ATUALIZAR * 86_400_000;
}

export const MOTIVOS = [
  { id: "tom", label: "Tom", dica: "o jeito de falar" },
  { id: "formato", label: "Formato", dica: "como monta o post" },
  { id: "estetica", label: "Estética", dica: "cor, luz, edição" },
  { id: "nicho", label: "Nicho", dica: "fala do mesmo assunto" },
  { id: "quero", label: "Faz o que eu quero", dica: "é onde quero chegar" },
] as const;

const HANDLE_OK = /^[a-z0-9._-]{1,60}$/;

/** Entende "@fulano", "fulano", ou o link do perfil. Devolve null se não der. */
export function lerPerfil(entrada: string, redePadrao: Rede = "instagram"): { network: Rede; handle: string } | null {
  const t = (entrada ?? "").trim();
  if (!t) return null;
  let rede: Rede = redePadrao;
  let h = t;
  if (/^https?:\/\//i.test(t) || /^(www\.)?(instagram|youtube|tiktok)\.com\//i.test(t) || /^youtu\.be\//i.test(t)) {
    let u: URL;
    try { u = new URL(/^https?:/i.test(t) ? t : `https://${t}`); } catch { return null; }
    const host = u.hostname.replace(/^www\.|^m\./, "").toLowerCase();
    const partes = u.pathname.split("/").filter(Boolean);
    if (host === "instagram.com") {
      rede = "instagram";
      if (!partes[0] || ["p", "reel", "reels", "tv", "stories", "explore"].includes(partes[0].toLowerCase())) return null;
      h = partes[0];
    } else if (host === "tiktok.com") {
      rede = "tiktok";
      if (!partes[0]?.startsWith("@")) return null;
      h = partes[0];
    } else if (host === "youtube.com") {
      rede = "youtube";
      if (partes[0]?.startsWith("@")) h = partes[0];
      else if (partes[0] === "channel" && partes[1]) return { network: "youtube", handle: partes[1] };
      else if ((partes[0] === "c" || partes[0] === "user") && partes[1]) h = partes[1];
      else return null;
    } else return null;
  }
  const handle = h.replace(/^@+/, "").replace(/\/+$/, "").toLowerCase();
  if (!HANDLE_OK.test(handle)) return null;
  return { network: rede, handle };
}

/* LINKS QUE CHEGAM PELO COMPARTILHAR (Walter, 29/12/2026). O TikTok manda
   link curto (vm.tiktok.com, vt.tiktok.com, tiktok.com/t/...), o Instagram
   manda /share/reel/... e o LinkedIn manda lnkd.in. Nenhum deles traz o id da
   publicação: o servidor segue o redirecionamento antes de ler. Aqui fica só
   a conta (sem rede), pra edge, a tela e o vitest usarem a mesma regra. */
export type RedeLink = Rede | "linkedin";

function partesDoLink(url: string): { host: string; partes: string[]; u: URL } | null {
  let u: URL;
  try { u = new URL((url ?? "").trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  return { host: u.hostname.replace(/^www\.|^m\./, "").toLowerCase(), partes: u.pathname.split("/").filter(Boolean), u };
}

/** De qual rede é o host (ou null). Aceita subdomínio: br.linkedin.com, vm.tiktok.com. */
export function redeDoHost(host: string): RedeLink | null {
  const h = (host ?? "").toLowerCase();
  const eh = (d: string) => h === d || h.endsWith("." + d);
  if (eh("instagram.com")) return "instagram";
  if (eh("tiktok.com")) return "tiktok";
  if (eh("youtube.com") || h === "youtu.be") return "youtube";
  if (eh("linkedin.com") || h === "lnkd.in") return "linkedin";
  return null;
}

/** Link curto ou de compartilhar: o id só aparece depois de seguir o redirecionamento. */
export function precisaResolver(url: string): boolean {
  const p = partesDoLink(url);
  if (!p) return false;
  if (p.host === "vm.tiktok.com" || p.host === "vt.tiktok.com" || p.host === "lnkd.in") return true;
  if (p.host === "tiktok.com" && p.partes[0] === "t") return true;
  if (p.host === "instagram.com" && p.partes[0]?.toLowerCase() === "share") return true;
  return false;
}

/** O destino de um link curto só vale se continuar na MESMA rede do link
 *  original. Sem isso, quem cola o link escolheria o endereço que o servidor visita. */
export function destinoPermitido(original: string, destino: string): boolean {
  const a = partesDoLink(original), b = partesDoLink(destino);
  if (!a || !b || b.u.protocol !== "https:") return false;
  const ra = redeDoHost(a.u.hostname), rb = redeDoHost(b.u.hostname);
  return !!ra && ra === rb;
}

/** O link como fica guardado: sem rastreio (?igsh=, ?utm=...) e sem "#".
 *  O YouTube é a exceção, porque o vídeo mora no "?v=". */
export function limparLink(url: string): string {
  const p = partesDoLink(url);
  if (!p) return (url ?? "").trim();
  const v = p.host === "youtube.com" ? p.u.searchParams.get("v") : null;
  return `${p.u.origin}${p.u.pathname}${v ? `?v=${encodeURIComponent(v)}` : ""}`;
}

/** Chave do cache por link: mesma publicação = mesma chave, venha como vier. */
export function lerLink(url: string): { network: RedeLink; key: string; id: string } | null {
  const p = partesDoLink(url);
  if (!p) return null;
  const { host, partes, u } = p;
  if (host === "instagram.com") {
    // /share/reel/XYZ não traz o id do post (XYZ é só o código do compartilhar).
    // Antes virava a chave "ig:XYZ" e a leitura ia pro post errado ou pra nenhum.
    if (partes[0]?.toLowerCase() === "share") return null;
    // /p/ID, /reel/ID, /reels/ID, /tv/ID e também /usuario/reel/ID
    const i = partes.findIndex((x) => ["p", "reel", "reels", "tv"].includes(x.toLowerCase()));
    const id = i >= 0 ? partes[i + 1] : undefined;
    return id ? { network: "instagram", key: `ig:${id}`, id } : null;
  }
  if (host === "youtu.be" && partes[0]) return { network: "youtube", key: `yt:${partes[0]}`, id: partes[0] };
  if (host === "youtube.com" || host === "music.youtube.com") {
    const v = u.searchParams.get("v") || (["shorts", "live", "embed"].includes(partes[0]) ? partes[1] : null);
    return v ? { network: "youtube", key: `yt:${v}`, id: v } : null;
  }
  if (host === "tiktok.com") {
    // /@perfil/video/ID e /@perfil/photo/ID (carrossel de fotos). Link curto: null.
    const i = partes.findIndex((x) => x === "video" || x === "photo");
    const id = i >= 0 ? partes[i + 1] : undefined;
    return id && /^\d+$/.test(id) ? { network: "tiktok", key: `tt:${id}`, id } : null;
  }
  if (redeDoHost(u.hostname) === "linkedin" && host !== "lnkd.in") {
    // /posts/nome_texto-activity-7123-abcd, /feed/update/urn:li:activity:7123 (ou ugcPost, share)
    const m = decodeURIComponent(u.pathname).match(/(?:activity|ugcPost|share)[-:](\d{8,})/i);
    return m ? { network: "linkedin", key: `li:${m[1]}`, id: m[1] } : null;
  }
  return null;
}

/** Chave pra saber se dois salvos são o mesmo link (sem depender da rede). */
export function chaveDoSalvo(url: string): string {
  const l = lerLink(url);
  if (l) return l.key;
  const p = partesDoLink(url);
  if (!p) return (url ?? "").trim();
  // Host sem maiúscula; o caminho fica como veio (encurtador diferencia AbC de abc).
  return `${p.host}/${p.partes.join("/")}`;
}

export type PostPerfil = {
  url: string;
  thumb: string | null;
  caption: string;
  views: number | null;
  likes: number;
  comments: number;
  formato: string;
  duracao: number | null;
  data: string | null;
};
export type PostComMedia = PostPerfil & { valor: number; multiplo: number | null };

/* "PASSOU DA MÉDIA" (conta, sem IA). Se a maioria dos posts tem views (vídeo),
   a régua é views; senão (perfil de foto e carrossel, que não mostram views)
   a régua é curtidas mais comentários. A média é de todos os posts lidos. */
export function calcularMedia(posts: PostPerfil[]): { metrica: "views" | "engajamento"; media: number | null; posts: PostComMedia[] } {
  const comViews = posts.filter((p) => p.views != null && p.views > 0).length;
  const metrica: "views" | "engajamento" = posts.length > 0 && comViews >= posts.length / 2 ? "views" : "engajamento";
  const valorDe = (p: PostPerfil) => (metrica === "views" ? p.views ?? 0 : p.likes + p.comments);
  const contam = posts.filter((p) => metrica === "engajamento" || (p.views != null && p.views > 0));
  const media = contam.length ? contam.reduce((s, p) => s + valorDe(p), 0) / contam.length : null;
  const lista = posts.map((p) => {
    const valor = valorDe(p);
    const conta = metrica === "engajamento" || (p.views != null && p.views > 0);
    return { ...p, valor, multiplo: conta && media && media > 0 ? Math.round((valor / media) * 10) / 10 : null };
  });
  lista.sort((a, b) => (b.multiplo ?? -1) - (a.multiplo ?? -1));
  return { metrica, media: media == null ? null : Math.round(media), posts: lista };
}

/** Passou da média de verdade (1,5x pra cima). Abaixo disso não ganha selo. */
export const passouDaMedia = (m: number | null) => m != null && m >= 1.5;

/** A busca do perfil ainda vale? (7 dias) */
export function cacheFresco(fetchedAt: string | null | undefined, agora: Date = new Date(), dias = DIAS_CACHE_PERFIL): boolean {
  if (!fetchedAt) return false;
  const t = new Date(fetchedAt).getTime();
  return Number.isFinite(t) && agora.getTime() - t < dias * 86_400_000;
}

/** Outra busca já está rodando pra esse perfil/link? (trava some depois de 3 min) */
export function buscaEmAndamento(desde: string | null | undefined, agora: Date = new Date(), minutos = 3): boolean {
  if (!desde) return false;
  return agora.getTime() - new Date(desde).getTime() < minutos * 60_000;
}

/* O que fazer quando alguém abre o perfil. Abrir perfil em cache não conta;
   só a busca nova debita, e sem saldo mostra a última leitura (se houver). */
export type DecisaoPerfil = "usar_cache" | "buscar" | "aguardar" | "sem_saldo" | "sem_leitura";
/* SÓ NO TOQUE (Walter, 30/11/2026: "nao é pra atualizar a cada 7 dias, é
   para ser somente sob demanda pra nao gastarmos atoa"). Abrir o perfil nunca
   busca: mostra a última leitura (de qualquer pessoa) ou "ainda sem leitura".
   A busca paga só acontece quando a pessoa toca em "Ler" ou "Atualizar", e
   mesmo assim só se a leitura tiver 3 dias ou mais. */
export function decidirBusca(a: {
  fetchedAt: string | null | undefined;
  fetchingSince: string | null | undefined;
  usadosNoMes: number;
  agora?: Date;
  forcar?: boolean;
}): DecisaoPerfil {
  const agora = a.agora ?? new Date();
  if (buscaEmAndamento(a.fetchingSince, agora)) return "aguardar";
  if (!a.forcar) return a.fetchedAt ? "usar_cache" : "sem_leitura";
  if (a.fetchedAt && !podeAtualizarNaMao(a.fetchedAt, agora)) return "usar_cache";
  if (a.usadosNoMes >= LIMITES_MES.bombou) return "sem_saldo";
  return "buscar";
}

/** "1,9 mi", "740 mil", "980". */
export function numeroCurto(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  const fmt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  if (n >= 1_000_000) return `${fmt(n / 1_000_000)} mi`;
  if (n >= 1_000) return `${fmt(Math.round(n / 100) / 10)} mil`;
  return String(Math.round(n));
}
